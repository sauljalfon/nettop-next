package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"nettop.local/backend/internal/identity"
	"nettop.local/backend/internal/persistence"
)

// fakeSession is one signed-in session of the fake accounts.
type fakeSession struct {
	user    persistence.UserInfo
	expired bool
	emptyID bool // a broken store that returns an actor without an ID
}

// fakeAccounts holds one session per role ("tok-viewer" … "tok-admin"),
// plus whatever a test adds. It records what the handlers asked of it.
type fakeAccounts struct {
	mu       sync.Mutex
	sessions map[string]*fakeSession
	settings identity.Settings
	touched  []string
	calls    []string
	err      error // returned by the next write call, then cleared
	audit    persistence.AuditQuery
	users    []persistence.UserInfo
}

var fakeCreated = time.Date(2026, 12, 1, 9, 0, 0, 0, time.UTC)

func fakeUser(role identity.Role) persistence.UserInfo {
	names := map[identity.Role]string{identity.Viewer: "Val Viewer", identity.Planner: "Pat Planner", identity.Editor: "Eden Editor", identity.Admin: "Ada Admin"}
	return persistence.UserInfo{ID: "user-" + string(role), Username: string(role) + ".e2e", DisplayName: names[role], Role: role, Active: true, CreatedAt: fakeCreated}
}

func newFakeAccounts() *fakeAccounts {
	f := &fakeAccounts{sessions: map[string]*fakeSession{}}
	for _, role := range []identity.Role{identity.Viewer, identity.Planner, identity.Editor, identity.Admin} {
		f.sessions["tok-"+string(role)] = &fakeSession{user: fakeUser(role)}
	}
	return f
}

func (f *fakeAccounts) call(name string) error {
	f.mu.Lock()
	defer f.mu.Unlock()
	f.calls = append(f.calls, name)
	err := f.err
	f.err = nil
	return err
}

func (f *fakeAccounts) SignIn(_ context.Context, username, password string) (persistence.SignInResult, error) {
	if err := f.call("SignIn " + username); err != nil {
		return persistence.SignInResult{}, err
	}
	for tok, s := range f.sessions {
		if s.user.Username == username && password == "right password!" {
			prev := time.Date(2026, 12, 13, 8, 30, 0, 0, time.UTC)
			return persistence.SignInResult{Token: tok, User: s.user, Settings: f.settings, PreviousSignInAt: &prev}, nil
		}
	}
	return persistence.SignInResult{}, persistence.ErrBadCredentials
}

func (f *fakeAccounts) SessionUser(_ context.Context, token string, touch bool) (identity.Actor, persistence.UserInfo, error) {
	f.mu.Lock()
	defer f.mu.Unlock()
	s, ok := f.sessions[token]
	if !ok {
		return identity.Actor{}, persistence.UserInfo{}, persistence.ErrSignedOut
	}
	if s.expired {
		delete(f.sessions, token)
		return identity.Actor{}, persistence.UserInfo{}, persistence.ErrSessionExpired
	}
	if touch {
		f.touched = append(f.touched, token)
	}
	a := identity.Actor{ID: s.user.ID, Username: s.user.Username, DisplayName: s.user.DisplayName, Role: s.user.Role}
	if s.emptyID {
		a.ID = ""
	}
	return a, s.user, nil
}

func (f *fakeAccounts) SignOut(_ context.Context, token string) error {
	if err := f.call("SignOut"); err != nil {
		return err
	}
	f.mu.Lock()
	delete(f.sessions, token)
	f.mu.Unlock()
	return nil
}

func (f *fakeAccounts) ChangeOwnPassword(ctx context.Context, token string, current *string, next string) error {
	a, _ := identity.ActorFrom(ctx)
	c := "<nil>"
	if current != nil {
		c = *current
	}
	if err := f.call("ChangeOwnPassword " + a.ID + " " + c); err != nil {
		return err
	}
	return identity.CheckPassword(next)
}

func (f *fakeAccounts) Settings(ctx context.Context) (identity.Settings, error) {
	return f.settings, f.call("Settings")
}

func (f *fakeAccounts) SaveSettings(ctx context.Context, s identity.Settings) (identity.Settings, error) {
	if err := f.call("SaveSettings"); err != nil {
		return identity.Settings{}, err
	}
	if err := s.Validate(); err != nil {
		return identity.Settings{}, err
	}
	f.settings = f.settings.Merge(s)
	return f.settings, nil
}

func (f *fakeAccounts) Users(context.Context) ([]persistence.UserInfo, error) {
	if err := f.call("Users"); err != nil {
		return nil, err
	}
	if f.users != nil {
		return f.users, nil
	}
	out := []persistence.UserInfo{}
	for _, role := range []identity.Role{identity.Admin, identity.Editor, identity.Planner, identity.Viewer} {
		out = append(out, fakeUser(role))
	}
	return out, nil
}

func (f *fakeAccounts) CreateUser(ctx context.Context, n persistence.NewUser) (persistence.UserInfo, error) {
	if err := f.call("CreateUser " + n.Username); err != nil {
		return persistence.UserInfo{}, err
	}
	if _, err := identity.NormalizeUsername(n.Username); err != nil {
		return persistence.UserInfo{}, err
	}
	if _, err := identity.CheckDisplayName(n.DisplayName); err != nil {
		return persistence.UserInfo{}, err
	}
	if err := identity.CheckPassword(n.Password); err != nil {
		return persistence.UserInfo{}, err
	}
	return persistence.UserInfo{ID: "user-new", Username: n.Username, DisplayName: n.DisplayName, Role: n.Role, Active: true, MustChangePassword: true, CreatedAt: fakeCreated}, nil
}

func (f *fakeAccounts) UpdateUser(ctx context.Context, id string, c persistence.UserChange) (persistence.UserInfo, error) {
	if err := f.call("UpdateUser " + id); err != nil {
		return persistence.UserInfo{}, err
	}
	if c.DisplayName != nil {
		if _, err := identity.CheckDisplayName(*c.DisplayName); err != nil {
			return persistence.UserInfo{}, err
		}
	}
	u := fakeUser(identity.Viewer)
	if c.Role != nil {
		u.Role = *c.Role
	}
	if c.DisplayName != nil {
		u.DisplayName = *c.DisplayName
	}
	if c.Active != nil {
		u.Active = *c.Active
	}
	return u, nil
}

func (f *fakeAccounts) ResetPassword(ctx context.Context, id, password string) error {
	if err := f.call("ResetPassword " + id); err != nil {
		return err
	}
	return identity.CheckPassword(password)
}

func (f *fakeAccounts) Audit(ctx context.Context, q persistence.AuditQuery) (persistence.AuditPage, error) {
	if err := f.call("Audit"); err != nil {
		return persistence.AuditPage{}, err
	}
	f.audit = q
	next := int64(41)
	return persistence.AuditPage{Entries: []persistence.AuditRow{
		{ID: 42, At: fakeCreated, Actor: &persistence.AuditActor{ID: "user-admin", DisplayName: "Ada Admin"}, Kind: "user", Action: "create", ObjectKind: "user", ObjectID: "user-viewer", ObjectLabel: "Val Viewer", Details: map[string]any{"role": "viewer"}},
		{ID: 41, At: fakeCreated, Kind: "user", Action: "create_admin", ObjectKind: "user", ObjectID: "user-admin", ObjectLabel: "Ada Admin", Details: map[string]any{"first": true}},
	}, Next: &next, Matching: 2, Total: 7}, nil
}

// signedInAs sends every request with the role's session cookie and the
// X-Net-Top header, as the app does.
func signedInAs(token string, h http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		r = r.Clone(r.Context())
		r.AddCookie(&http.Cookie{Name: cookieName(false), Value: token})
		r.Header.Set("X-Net-Top", "1")
		h.ServeHTTP(w, r)
	})
}

// newTestServer is New with the fake accounts, signed in as an Admin: the
// existing API tests run through it unchanged.
func newTestServer(repo Repository, environment string) http.Handler {
	return signedInAs("tok-admin", New(repo, newFakeAccounts(), environment, Options{}))
}

// storeAsAdmin serves a real store signed in as a real Admin, for the
// database-backed API tests (their writes name an existing user).
func storeAsAdmin(t *testing.T, store *persistence.Store, environment string) http.Handler {
	t.Helper()
	ctx := context.Background()
	if _, err := store.CreateAdmin(ctx, "ada.test", "Ada Test", "ada's test password"); err != nil {
		t.Fatal(err)
	}
	r, err := store.SignIn(ctx, "ada.test", "ada's test password")
	if err != nil {
		t.Fatal(err)
	}
	return signedInAs(r.Token, New(store, store, environment, Options{}))
}

type answer struct {
	Code   int
	Header http.Header
	Body   map[string]any
	Raw    string
}

// send makes one request with the given cookie token ("" for none) and headers.
func send(h http.Handler, method, path, body, token string, headers map[string]string) answer {
	r := httptest.NewRequest(method, path, strings.NewReader(body))
	if token != "" {
		r.AddCookie(&http.Cookie{Name: cookieName(false), Value: token})
	}
	for k, v := range headers {
		r.Header.Set(k, v)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	a := answer{Code: w.Code, Header: w.Header(), Raw: w.Body.String()}
	_ = json.Unmarshal(w.Body.Bytes(), &a.Body)
	return a
}

var app = map[string]string{"X-Net-Top": "1"}

func wantRefusal(t *testing.T, a answer, status int, code, message string) {
	t.Helper()
	if a.Code != status || a.Body["code"] != code || a.Body["error"] != message {
		t.Fatalf("got %d %s, want %d %s %q", a.Code, a.Raw, status, code, message)
	}
}

func testHandler(f *fakeAccounts, o Options) http.Handler { return New(stubRepo{}, f, "dev", o) }

func TestCSRFHeaderAndOrigin(t *testing.T) {
	f := newFakeAccounts()
	h := testHandler(f, Options{})
	msg := "This request did not come from Net-Top."
	wantRefusal(t, send(h, "POST", "/api/plans", `{}`, "tok-admin", nil), 403, "csrf", msg)
	wantRefusal(t, send(h, "POST", "/api/plans", `{}`, "tok-admin", map[string]string{"X-Net-Top": "yes"}), 403, "csrf", msg)
	wantRefusal(t, send(h, "POST", "/api/session", `{"username":"admin.e2e","password":"right password!"}`, "", nil), 403, "csrf", msg)
	wantRefusal(t, send(h, "DELETE", "/api/session", ``, "tok-admin", nil), 403, "csrf", msg)
	wantRefusal(t, send(h, "PATCH", "/api/users/x", `{}`, "tok-admin", nil), 403, "csrf", msg)
	wantRefusal(t, send(h, "PUT", "/api/session/settings", `{}`, "tok-admin", nil), 403, "csrf", msg)
	foreign := map[string]string{"X-Net-Top": "1", "Origin": "https://evil.example"}
	wantRefusal(t, send(h, "POST", "/api/plans", `{}`, "tok-admin", foreign), 403, "csrf", msg)
	wantRefusal(t, send(h, "POST", "/api/session", `{}`, "", map[string]string{"X-Net-Top": "1", "Origin": "null"}), 403, "csrf", msg)
	// Its own origin passes (httptest's host is example.com, plain HTTP), also behind a TLS proxy.
	if a := send(h, "POST", "/api/session", `{"username":"admin.e2e","password":"right password!"}`, "", map[string]string{"X-Net-Top": "1", "Origin": "http://example.com"}); a.Code != 200 {
		t.Fatalf("own origin: %d %s", a.Code, a.Raw)
	}
	if a := send(h, "POST", "/api/session", `{"username":"admin.e2e","password":"right password!"}`, "", map[string]string{"X-Net-Top": "1", "Origin": "https://example.com", "X-Forwarded-Proto": "https"}); a.Code != 200 {
		t.Fatalf("own origin behind TLS: %d %s", a.Code, a.Raw)
	}
	wantRefusal(t, send(h, "POST", "/api/session", `{}`, "", map[string]string{"X-Net-Top": "1", "Origin": "https://example.com"}), 403, "csrf", msg)
	// Safe methods need neither.
	if a := send(h, "GET", "/api/topology", "", "tok-viewer", map[string]string{"Origin": "https://evil.example"}); a.Code == 403 || a.Code == 401 {
		t.Fatalf("a GET: %d %s", a.Code, a.Raw)
	}
	if len(f.calls) != 2 {
		t.Fatalf("refused requests never reach the accounts, the two allowed sign-ins do: %v", f.calls)
	}
}

func TestSessionErrorsAndSecurityHeaders(t *testing.T) {
	f := newFakeAccounts()
	f.sessions["tok-old"] = &fakeSession{user: fakeUser(identity.Planner), expired: true}
	f.sessions["tok-noid"] = &fakeSession{user: fakeUser(identity.Admin), emptyID: true}
	h := testHandler(f, Options{})
	wantRefusal(t, send(h, "GET", "/api/topology", "", "", nil), 401, "signed_out", "Sign in to go on.")
	wantRefusal(t, send(h, "GET", "/api/topology", "", "tok-unknown", nil), 401, "signed_out", "Sign in to go on.")
	a := send(h, "GET", "/api/topology", "", "tok-old", nil)
	wantRefusal(t, a, 401, "session_expired", "You were signed out after 12 hours without activity. Sign in again to go on where you were.")
	if c := a.Header.Get("Set-Cookie"); !strings.Contains(c, cookieName(false)+"=;") || !strings.Contains(c, "Max-Age=0") {
		t.Errorf("an expired session clears the cookie: %q", c)
	}
	// An actor without an ID would be written as the server command: never let one in.
	wantRefusal(t, send(h, "GET", "/api/topology", "", "tok-noid", nil), 401, "signed_out", "Sign in to go on.")
	wantRefusal(t, send(h, "POST", "/api/networks", `{"name":"X"}`, "tok-noid", app), 401, "signed_out", "Sign in to go on.")

	for _, path := range []string{"/api/health", "/api/topology", "/api/no-such-path"} {
		a := send(h, "GET", path, "", "tok-viewer", nil)
		if a.Header.Get("X-Content-Type-Options") != "nosniff" || a.Header.Get("Cache-Control") != "no-store" || a.Header.Get("Referrer-Policy") != "same-origin" {
			t.Errorf("%s: security headers %v", path, a.Header)
		}
	}
	a = send(h, "DELETE", "/api/networks/x", "", "tok-viewer", app)
	if a.Header.Get("Cache-Control") != "no-store" || a.Header.Get("X-Content-Type-Options") != "nosniff" {
		t.Errorf("a refusal has the headers too: %v", a.Header)
	}
}

func TestBackgroundRequestsDoNotTouch(t *testing.T) {
	f := newFakeAccounts()
	h := testHandler(f, Options{})
	send(h, "GET", "/api/plans", "", "tok-viewer", map[string]string{"X-Net-Top-Background": "1"})
	send(h, "GET", "/api/session", "", "tok-viewer", map[string]string{"X-Net-Top-Background": "1"})
	if len(f.touched) != 0 {
		t.Fatalf("background requests touched %v", f.touched)
	}
	send(h, "GET", "/api/plans", "", "tok-viewer", nil)
	if len(f.touched) != 1 {
		t.Fatalf("a request touches: %v", f.touched)
	}
}

func TestMustChangePasswordGate(t *testing.T) {
	f := newFakeAccounts()
	u := fakeUser(identity.Admin)
	u.MustChangePassword = true
	f.sessions["tok-new"] = &fakeSession{user: u}
	h := testHandler(f, Options{})
	msg := "Choose a new password first."
	wantRefusal(t, send(h, "GET", "/api/topology", "", "tok-new", nil), 403, "password_change_required", msg)
	wantRefusal(t, send(h, "GET", "/api/users", "", "tok-new", nil), 403, "password_change_required", msg)
	wantRefusal(t, send(h, "POST", "/api/plans", `{}`, "tok-new", app), 403, "password_change_required", msg)
	if a := send(h, "GET", "/api/session", "", "tok-new", nil); a.Code != 200 || a.Body["user"].(map[string]any)["mustChangePassword"] != true {
		t.Fatalf("the session is readable: %d %s", a.Code, a.Raw)
	}
	if a := send(h, "PUT", "/api/session/password", `{"password":"my own password"}`, "tok-new", app); a.Code != 204 {
		t.Fatalf("the new password is allowed: %d %s", a.Code, a.Raw)
	}
	if a := send(h, "DELETE", "/api/session", "", "tok-new", app); a.Code != 204 {
		t.Fatalf("sign out is allowed: %d %s", a.Code, a.Raw)
	}
}

func TestSessionCookieFlags(t *testing.T) {
	body := `{"username":"admin.e2e","password":"right password!"}`
	for _, secure := range []bool{true, false} {
		h := testHandler(newFakeAccounts(), Options{SecureCookie: secure})
		a := send(h, "POST", "/api/session", body, "", app)
		if a.Code != 200 {
			t.Fatalf("sign in: %d %s", a.Code, a.Raw)
		}
		cookies := (&http.Response{Header: a.Header}).Cookies()
		if len(cookies) != 1 {
			t.Fatalf("one cookie: %v", a.Header["Set-Cookie"])
		}
		c := cookies[0]
		wantName := "nettop_session"
		if secure {
			wantName = "__Host-nettop_session"
		}
		if c.Name != wantName || c.Value != "tok-admin" || c.Secure != secure || !c.HttpOnly || c.SameSite != http.SameSiteStrictMode || c.Path != "/" || c.Domain != "" || c.MaxAge != 0 || !c.Expires.IsZero() {
			t.Errorf("secure=%v: %+v (%s)", secure, c, a.Header.Get("Set-Cookie"))
		}
		// The cookie of the other kind is not read.
		other := cookieName(!secure)
		r := httptest.NewRequest("GET", "/api/topology", nil)
		r.AddCookie(&http.Cookie{Name: other, Value: "tok-admin"})
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if w.Code != 401 {
			t.Errorf("secure=%v: the %s cookie is not ours: %d", secure, other, w.Code)
		}
	}
}

func TestNoSecretsInTheLog(t *testing.T) {
	var buf bytes.Buffer
	old := slog.Default()
	slog.SetDefault(slog.New(slog.NewTextHandler(&buf, &slog.HandlerOptions{Level: slog.LevelDebug})))
	defer slog.SetDefault(old)

	f := newFakeAccounts()
	h := testHandler(f, Options{})
	secret := "s3cret-password-xyz"
	boom := errors.New("database is down")
	f.err = boom
	send(h, "POST", "/api/session", `{"username":"admin.e2e","password":"`+secret+`"}`, "", app)
	send(h, "POST", "/api/session", `{"username":"admin.e2e","password":"`+secret+`"}`, "", app)
	f.err = boom
	send(h, "POST", "/api/users/user-viewer/password", `{"password":"`+secret+`"}`, "tok-admin", app)
	f.err = boom
	send(h, "PUT", "/api/session/password", `{"current":"`+secret+`","password":"`+secret+`2"}`, "tok-admin", app)
	f.err = boom
	send(h, "POST", "/api/users", `{"username":"x.y","displayName":"X","role":"viewer","password":"`+secret+`"}`, "tok-admin", app)
	out := buf.String()
	if !strings.Contains(out, "database is down") {
		t.Fatalf("the failures are logged: %q", out)
	}
	for _, s := range []string{secret, "tok-admin", "Cookie", "nettop_session", "password\":"} {
		if strings.Contains(out, s) {
			t.Errorf("the log holds %q: %s", s, out)
		}
	}
}

func TestHealthReportsTLS(t *testing.T) {
	a := send(testHandler(newFakeAccounts(), Options{TLS: "self-signed"}), "GET", "/api/health", "", "", nil)
	if a.Code != 200 || a.Body["tls"] != "self-signed" || a.Body["environment"] != "dev" {
		t.Fatalf("%d %s", a.Code, a.Raw)
	}
	a = send(testHandler(newFakeAccounts(), Options{}), "GET", "/api/health", "", "", nil)
	if _, ok := a.Body["tls"]; ok {
		t.Fatalf("no tls note without one: %s", a.Raw)
	}
}
