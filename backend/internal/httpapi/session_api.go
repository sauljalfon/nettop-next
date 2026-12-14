package httpapi

import (
	"net/http"
	"time"

	"nettop.local/backend/internal/identity"
	"nettop.local/backend/internal/persistence"
)

// sessionUser is Session.user: who is signed in.
type sessionUser struct {
	ID                 string        `json:"id"`
	Username           string        `json:"username"`
	DisplayName        string        `json:"displayName"`
	Role               identity.Role `json:"role"`
	MustChangePassword bool          `json:"mustChangePassword"`
}

// sessionBody is GET /api/session and the sign-in's answer; only the sign-in
// carries previousSignInAt.
type sessionBody struct {
	User             sessionUser        `json:"user"`
	Settings         identity.Settings  `json:"settings"`
	Can              []identity.Ability `json:"can"`
	PreviousSignInAt *time.Time         `json:"previousSignInAt,omitempty"`
}

func newSessionBody(u persistence.UserInfo, settings identity.Settings) sessionBody {
	return sessionBody{
		User:     sessionUser{ID: u.ID, Username: u.Username, DisplayName: u.DisplayName, Role: u.Role, MustChangePassword: u.MustChangePassword},
		Settings: settings,
		Can:      identity.Abilities(u.Role),
	}
}

func (s *server) sessionRoutes() {
	s.handle("POST /api/session", public, func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			Username string `json:"username"`
			Password string `json:"password"`
		}
		if !decode(w, r, &input) {
			return
		}
		result, err := s.accounts.SignIn(r.Context(), input.Username, input.Password)
		if err != nil {
			accountError(w, err)
			return
		}
		// A session already in this browser ends: one cookie, one session.
		if old := s.sessionToken(r); old != "" && old != result.Token {
			_ = s.accounts.SignOut(r.Context(), old)
		}
		s.setSessionCookie(w, result.Token)
		body := newSessionBody(result.User, result.Settings)
		body.PreviousSignInAt = result.PreviousSignInAt
		respond(w, 200, body)
	})
	s.handle("GET /api/session", session, func(w http.ResponseWriter, r *http.Request) {
		signed, _ := sessionFrom(r.Context())
		settings, err := s.accounts.Settings(r.Context())
		if err != nil {
			accountError(w, err)
			return
		}
		respond(w, 200, newSessionBody(signed.user, settings))
	})
	s.handle("DELETE /api/session", session, func(w http.ResponseWriter, r *http.Request) {
		signed, _ := sessionFrom(r.Context())
		if err := s.accounts.SignOut(r.Context(), signed.token); err != nil {
			accountError(w, err)
			return
		}
		s.clearSessionCookie(w)
		w.WriteHeader(204)
	})
	s.handle("PUT /api/session/password", session, func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			Current  *string `json:"current"`
			Password string  `json:"password"`
		}
		if !decode(w, r, &input) {
			return
		}
		signed, _ := sessionFrom(r.Context())
		if err := s.accounts.ChangeOwnPassword(r.Context(), signed.token, input.Current, input.Password); err != nil {
			accountError(w, err)
			return
		}
		w.WriteHeader(204)
	})
	s.handle("PUT /api/session/settings", session, func(w http.ResponseWriter, r *http.Request) {
		var input identity.Settings
		if !decode(w, r, &input) {
			return
		}
		saved, err := s.accounts.SaveSettings(r.Context(), input)
		if err != nil {
			accountError(w, err)
			return
		}
		respond(w, 200, saved)
	})
}
