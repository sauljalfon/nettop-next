package httpapi

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"

	"nettop.local/backend/internal/governance"
	"nettop.local/backend/internal/identity"
	"nettop.local/backend/internal/persistence"
)

// Accounts is the account side of the API (M7): sign-in, sessions, users and
// the audit trail. *persistence.Store implements it; tests use a fake.
type Accounts interface {
	// SignIn checks the lockout, then the password, then that the account is
	// active, and opens a session: persistence.ErrBadCredentials,
	// ErrDeactivated, *LockedError.
	SignIn(ctx context.Context, username, password string) (persistence.SignInResult, error)
	// SessionUser reads the session's user: ErrSignedOut, ErrSessionExpired.
	// touch refreshes the session's last activity.
	SessionUser(ctx context.Context, token string, touch bool) (identity.Actor, persistence.UserInfo, error)
	SignOut(ctx context.Context, token string) error
	ChangeOwnPassword(ctx context.Context, token string, current *string, next string) error
	// Settings reads the signed-in user's own settings; SaveSettings merges into them.
	Settings(ctx context.Context) (identity.Settings, error)
	SaveSettings(ctx context.Context, s identity.Settings) (identity.Settings, error)
	Users(ctx context.Context) ([]persistence.UserInfo, error)
	CreateUser(ctx context.Context, u persistence.NewUser) (persistence.UserInfo, error)
	UpdateUser(ctx context.Context, id string, c persistence.UserChange) (persistence.UserInfo, error)
	ResetPassword(ctx context.Context, id, password string) error
	Audit(ctx context.Context, q persistence.AuditQuery) (persistence.AuditPage, error)
}

// Options are the deployment's: SecureCookie (APP_ENV prod, or TLS_NOTE set) makes the
// session cookie Secure under the __Host- name; TLS is reported by
// GET /api/health (e.g. "self-signed"). GuestView (GUEST_VIEW=on) lets a
// request without a session cookie through the Viewer's routes as a guest,
// with no actor; every 401 then says fields.guest, so the app knows.
type Options struct {
	SecureCookie bool
	TLS          string
	GuestView    bool
}

// cookieName is the session cookie's name: __Host- (Secure, Path=/, no
// Domain) when the cookie is Secure.
func cookieName(secure bool) string {
	if secure {
		return "__Host-nettop_session"
	}
	return "nettop_session"
}

func (s *server) setSessionCookie(w http.ResponseWriter, token string) {
	http.SetCookie(w, &http.Cookie{Name: cookieName(s.options.SecureCookie), Value: token, Path: "/", HttpOnly: true, Secure: s.options.SecureCookie, SameSite: http.SameSiteStrictMode})
}

func (s *server) clearSessionCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{Name: cookieName(s.options.SecureCookie), Value: "", Path: "/", MaxAge: -1, HttpOnly: true, Secure: s.options.SecureCookie, SameSite: http.SameSiteStrictMode})
}

func (s *server) sessionToken(r *http.Request) string {
	c, err := r.Cookie(cookieName(s.options.SecureCookie))
	if err != nil {
		return ""
	}
	return c.Value
}

// refuse401 is the guard's 401: when the server lets guests read, it says so
// in fields.guest, which is how the app learns it may show the guest frame.
func (s *server) refuse401(w http.ResponseWriter, code, message string) {
	var fields map[string]any
	if s.options.GuestView {
		fields = map[string]any{"guest": true}
	}
	refuse(w, 401, code, message, fields)
}

// refuse answers a refusal with its stable code (D62), and the names and
// numbers its sentence names in fields.
func refuse(w http.ResponseWriter, status int, code, message string, fields map[string]any) {
	body := map[string]any{"error": message, "code": code}
	if len(fields) > 0 {
		body["fields"] = fields
	}
	respond(w, status, body)
}

const (
	msgSignedOut      = "Sign in to go on."
	msgSessionExpired = "You were signed out after 12 hours without activity. Sign in again to go on where you were."
	msgCSRF           = "This request did not come from Net-Top."
	msgMustChange     = "Choose a new password first."
)

// roleMessage says why a role is refused, by what the route needs and, for
// the Admin's routes, by their group.
func roleMessage(n need, group string) string {
	switch n {
	case planner:
		return governance.RoleMessage(identity.Planner)
	case editor:
		return governance.RoleMessage(identity.Editor)
	case admin:
		switch group {
		case "users":
			return "Only Admins see and manage users. Ask an Admin to change your role."
		case "audit":
			return "Only Admins read the audit trail. Your own changes are in each equipment's History."
		case "networks":
			return "Only Admins create, rename, recolour and remove networks."
		case "models":
			return "Only Admins add and edit device models. Everyone can add from them in a draft."
		}
		return "Only Admins can do this."
	}
	return "Your role cannot do this."
}

// sameOrigin tells whether an Origin header names this request's own scheme
// and host. Behind a TLS proxy the scheme is X-Forwarded-Proto: a cross-site
// page cannot set that header without a preflight the API never answers.
func sameOrigin(r *http.Request, origin string) bool {
	scheme := "http"
	if r.TLS != nil {
		scheme = "https"
	}
	if p := r.Header.Get("X-Forwarded-Proto"); p != "" {
		scheme = strings.ToLower(strings.TrimSpace(strings.Split(p, ",")[0]))
	}
	return strings.EqualFold(origin, scheme+"://"+r.Host)
}

func unsafeMethod(m string) bool {
	return m != http.MethodGet && m != http.MethodHead && m != http.MethodOptions
}

type sessionKey struct{}

// signedIn is what the guard found: the cookie's token and the user.
type signedIn struct {
	token string
	user  persistence.UserInfo
}

func sessionFrom(ctx context.Context) (signedIn, bool) {
	s, ok := ctx.Value(sessionKey{}).(signedIn)
	return s, ok
}

// guard wraps a route's handler with the rules every request passes, in
// order: the CSRF header and Origin on unsafe methods; for a non-public
// route the session, the must-change gate and the role; then the actor in
// the context. With GuestView, a request with no session cookie passes a
// Viewer's route as a guest: no actor, no session in the context.
func (s *server) guard(rt route, h http.HandlerFunc) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if unsafeMethod(r.Method) {
			if r.Header.Get("X-Net-Top") != "1" {
				refuse(w, 403, "csrf", msgCSRF, nil)
				return
			}
			if origin := r.Header.Get("Origin"); origin != "" && !sameOrigin(r, origin) {
				refuse(w, 403, "csrf", msgCSRF, nil)
				return
			}
		}
		if rt.need == public {
			h(w, r)
			return
		}
		token := s.sessionToken(r)
		if token == "" && s.options.GuestView && rt.need == viewer {
			h(w, r)
			return
		}
		if token == "" {
			s.refuse401(w, "signed_out", msgSignedOut)
			return
		}
		touch := r.Header.Get("X-Net-Top-Background") != "1"
		actor, user, err := s.accounts.SessionUser(r.Context(), token, touch)
		switch {
		case errors.Is(err, persistence.ErrSessionExpired):
			s.clearSessionCookie(w)
			s.refuse401(w, "session_expired", msgSessionExpired)
			return
		case errors.Is(err, persistence.ErrSignedOut):
			s.clearSessionCookie(w)
			s.refuse401(w, "signed_out", msgSignedOut)
			return
		case err != nil:
			accountError(w, err)
			return
		case actor.ID == "":
			// An actor without an ID would be written as the server command.
			s.refuse401(w, "signed_out", msgSignedOut)
			return
		}
		if user.MustChangePassword && rt.need != session {
			refuse(w, 403, "password_change_required", msgMustChange, nil)
			return
		}
		if rt.need > session && !actor.Role.AtLeast(rt.need.role()) {
			fields := map[string]any{"need": rt.need.String()}
			if rt.group != "" {
				fields["group"] = rt.group
			}
			refuse(w, 403, "role", roleMessage(rt.need, rt.group), fields)
			return
		}
		ctx := identity.WithActor(r.Context(), actor)
		ctx = context.WithValue(ctx, sessionKey{}, signedIn{token: token, user: user})
		h(w, r.WithContext(ctx))
	})
}

// accountError answers an account error with its code. It never logs a
// request body, a password or a token: unknown errors by their message only.
func accountError(w http.ResponseWriter, err error) {
	if !answerAccountError(w, err) {
		slog.Error("account operation failed", "error", err.Error())
		problem(w, 500, "Database operation failed. Check the API logs.")
	}
}

// answerAccountError answers err if it is an account error (the one list of
// them, also used by repositoryError) and tells whether it did.
func answerAccountError(w http.ResponseWriter, err error) bool {
	var short *identity.PasswordShortError
	var locked *persistence.LockedError
	var taken *persistence.UsernameTakenError
	switch {
	case errors.Is(err, context.Canceled):
		return true
	case errors.Is(err, persistence.ErrBadCredentials):
		refuse(w, 401, "bad_credentials", "The username or the password is wrong.", nil)
	case errors.Is(err, persistence.ErrDeactivated):
		refuse(w, 403, "deactivated", "This account is deactivated. Ask an Admin.", nil)
	case errors.As(err, &locked):
		w.Header().Set("Retry-After", strconv.Itoa(int(math.Ceil(time.Until(locked.Until).Seconds()))))
		refuse(w, 429, "locked", "Too many wrong passwords. Try again in 15 minutes, or ask an Admin to reset the password.", nil)
	case errors.Is(err, persistence.ErrSignedOut):
		refuse(w, 401, "signed_out", msgSignedOut, nil)
	case errors.Is(err, persistence.ErrSessionExpired):
		refuse(w, 401, "session_expired", msgSessionExpired, nil)
	case errors.Is(err, persistence.ErrLastAdmin):
		refuse(w, 409, "last_admin", "There must always be at least one active Admin.", nil)
	case errors.Is(err, persistence.ErrNotAdmin):
		// Demoted or deactivated while the request was on its way.
		refuse(w, 403, "role", roleMessage(admin, "users"), map[string]any{"need": admin.String(), "group": "users"})
	case errors.Is(err, persistence.ErrSelfDeactivate):
		refuse(w, 409, "self_deactivate", "You cannot deactivate yourself. Ask another Admin.", nil)
	case errors.As(err, &taken):
		refuse(w, 409, "username_taken", fmt.Sprintf("The username %s is taken.", taken.Username), map[string]any{"username": taken.Username})
	case errors.As(err, &short):
		refuse(w, 422, "password_short", fmt.Sprintf("%d characters. At least %d.", short.Count, identity.MinPasswordChars), map[string]any{"count": short.Count})
	case errors.Is(err, identity.ErrPasswordLong):
		refuse(w, 422, "password_long", "That password is too long: at most 72 bytes (fewer characters in Hebrew).", nil)
	case errors.Is(err, persistence.ErrPasswordWrong):
		refuse(w, 422, "password_wrong", "The current password is wrong.", nil)
	case errors.Is(err, persistence.ErrPasswordSame):
		refuse(w, 422, "password_same", "Choose a password other than the one you have now.", nil)
	case errors.Is(err, identity.ErrUsernameInvalid):
		refuse(w, 422, "username_invalid", "A username is 3–64 characters: letters a–z, digits, dots, dashes and underscores.", nil)
	case errors.Is(err, identity.ErrNameRequired):
		refuse(w, 422, "name_required", "A display name and a username are needed.", nil)
	case errors.Is(err, identity.ErrDisplayNameLong):
		refuse(w, 422, "name_long", "A display name is at most 100 characters.", nil)
	case errors.Is(err, persistence.ErrRoleInvalid):
		problem(w, 422, "Unknown role: use viewer, planner, editor or admin")
	case errors.Is(err, identity.ErrSettingsInvalid):
		problem(w, 422, err.Error())
	case errors.Is(err, persistence.ErrUserNotFound):
		problem(w, 404, "User not found")
	default:
		return false
	}
	return true
}
