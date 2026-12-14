package httpapi

import (
	"encoding/json"
	"strings"
	"testing"
	"time"

	"nettop.local/backend/internal/identity"
	"nettop.local/backend/internal/persistence"
)

func TestSignInAnswersTheSession(t *testing.T) {
	f := newFakeAccounts()
	dark := "dark"
	f.settings = identity.Settings{Theme: &dark}
	h := testHandler(f, Options{})
	a := send(h, "POST", "/api/session", `{"username":"planner.e2e","password":"right password!"}`, "", app)
	if a.Code != 200 {
		t.Fatalf("%d %s", a.Code, a.Raw)
	}
	want := `{"user":{"id":"user-planner","username":"planner.e2e","displayName":"Pat Planner","role":"planner","mustChangePassword":false},"settings":{"theme":"dark"},"can":["plan","fix"],"previousSignInAt":"2026-12-13T08:30:00Z"}`
	if strings.TrimSpace(a.Raw) != want {
		t.Fatalf("sign-in body:\n%s\nwant\n%s", a.Raw, want)
	}
	if strings.Contains(a.Raw, "tok-planner") {
		t.Fatal("the token goes only in the cookie")
	}
	// GET /api/session: the same, without previousSignInAt.
	a = send(h, "GET", "/api/session", "", "tok-viewer", nil)
	want = `{"user":{"id":"user-viewer","username":"viewer.e2e","displayName":"Val Viewer","role":"viewer","mustChangePassword":false},"settings":{"theme":"dark"},"can":[]}`
	if a.Code != 200 || strings.TrimSpace(a.Raw) != want {
		t.Fatalf("session: %d\n%s\nwant\n%s", a.Code, a.Raw, want)
	}
	if a := send(h, "GET", "/api/session", "", "tok-admin", nil); a.Body["can"].([]any)[3] != "admin" {
		t.Fatalf("an Admin can everything: %s", a.Raw)
	}
}

func TestSignInRefusals(t *testing.T) {
	f := newFakeAccounts()
	h := testHandler(f, Options{})
	wantRefusal(t, send(h, "POST", "/api/session", `{"username":"admin.e2e","password":"wrong"}`, "", app), 401, "bad_credentials", "The username or the password is wrong.")
	f.err = persistence.ErrDeactivated
	wantRefusal(t, send(h, "POST", "/api/session", `{"username":"admin.e2e","password":"right password!"}`, "", app), 403, "deactivated", "This account is deactivated. Ask an Admin.")
	f.err = &persistence.LockedError{Until: time.Now().Add(10 * time.Minute)}
	a := send(h, "POST", "/api/session", `{"username":"admin.e2e","password":"right password!"}`, "", app)
	wantRefusal(t, a, 429, "locked", "Too many wrong passwords. Try again in 15 minutes, or ask an Admin to reset the password.")
	if ra := a.Header.Get("Retry-After"); ra != "600" && ra != "599" {
		t.Errorf("Retry-After: %q", ra)
	}
	if a := send(h, "POST", "/api/session", `{"username":"x","password":"y","extra":1}`, "", app); a.Code != 400 {
		t.Errorf("unknown field: %d", a.Code)
	}
}

func TestSignOutClearsTheCookie(t *testing.T) {
	f := newFakeAccounts()
	h := testHandler(f, Options{SecureCookie: true})
	r := send(h, "DELETE", "/api/session", "", "", app)
	wantRefusal(t, r, 401, "signed_out", "Sign in to go on.")
	// With the secure name.
	req := map[string]string{"X-Net-Top": "1", "Cookie": "__Host-nettop_session=tok-editor"}
	a := send(h, "DELETE", "/api/session", "", "", req)
	if a.Code != 204 {
		t.Fatalf("%d %s", a.Code, a.Raw)
	}
	c := a.Header.Get("Set-Cookie")
	if !strings.HasPrefix(c, "__Host-nettop_session=;") || !strings.Contains(c, "Max-Age=0") || !strings.Contains(c, "Secure") || !strings.Contains(c, "Path=/") {
		t.Fatalf("expired cookie: %q", c)
	}
	if _, ok := f.sessions["tok-editor"]; ok {
		t.Fatal("the session is gone")
	}
}

func TestChangeOwnPasswordAPI(t *testing.T) {
	f := newFakeAccounts()
	h := testHandler(f, Options{})
	if a := send(h, "PUT", "/api/session/password", `{"current":"old one","password":"a long new password"}`, "tok-planner", app); a.Code != 204 {
		t.Fatalf("%d %s", a.Code, a.Raw)
	}
	if got := f.calls[len(f.calls)-1]; got != "ChangeOwnPassword user-planner old one" {
		t.Fatalf("call: %s", got)
	}
	send(h, "PUT", "/api/session/password", `{"password":"a long new password"}`, "tok-planner", app)
	if got := f.calls[len(f.calls)-1]; got != "ChangeOwnPassword user-planner <nil>" {
		t.Fatalf("no current: %s", got)
	}
	a := send(h, "PUT", "/api/session/password", `{"current":"x","password":"short pw"}`, "tok-planner", app)
	wantRefusal(t, a, 422, "password_short", "8 characters. At least 12.")
	if fields, _ := a.Body["fields"].(map[string]any); fields["count"] != float64(8) {
		t.Fatalf("fields: %s", a.Raw)
	}
	wantRefusal(t, send(h, "PUT", "/api/session/password", `{"current":"x","password":"`+strings.Repeat("ש", 37)+`"}`, "tok-planner", app),
		422, "password_long", "That password is too long: at most 72 bytes (fewer characters in Hebrew).")
	f.err = persistence.ErrPasswordWrong
	wantRefusal(t, send(h, "PUT", "/api/session/password", `{"current":"x","password":"a long new password"}`, "tok-planner", app), 422, "password_wrong", "The current password is wrong.")
	f.err = persistence.ErrPasswordSame
	wantRefusal(t, send(h, "PUT", "/api/session/password", `{"current":"x","password":"a long new password"}`, "tok-planner", app), 422, "password_same", "Choose a password other than the one you have now.")
}

func TestSaveSettingsAPI(t *testing.T) {
	f := newFakeAccounts()
	h := testHandler(f, Options{})
	a := send(h, "PUT", "/api/session/settings", `{"theme":"dark"}`, "tok-viewer", app)
	if a.Code != 200 || strings.TrimSpace(a.Raw) != `{"theme":"dark"}` {
		t.Fatalf("%d %s", a.Code, a.Raw)
	}
	a = send(h, "PUT", "/api/session/settings", `{"language":"he"}`, "tok-viewer", app)
	var got identity.Settings
	if json.Unmarshal([]byte(a.Raw), &got); a.Code != 200 || *got.Theme != "dark" || *got.Language != "he" {
		t.Fatalf("merged: %d %s", a.Code, a.Raw)
	}
	if a := send(h, "PUT", "/api/session/settings", `{"theme":"blue"}`, "tok-viewer", app); a.Code != 422 {
		t.Fatalf("invalid value: %d %s", a.Code, a.Raw)
	}
	if a := send(h, "PUT", "/api/session/settings", `{"colour":"blue"}`, "tok-viewer", app); a.Code != 400 {
		t.Fatalf("unknown field: %d %s", a.Code, a.Raw)
	}
}

func TestChangeOwnPasswordLockedAPI(t *testing.T) {
	f := newFakeAccounts()
	h := testHandler(f, Options{})
	f.err = &persistence.LockedError{Until: time.Now().Add(10 * time.Minute)}
	a := send(h, "PUT", "/api/session/password", `{"current":"right password!","password":"a long new password"}`, "tok-planner", app)
	wantRefusal(t, a, 429, "locked", "Too many wrong passwords. Try again in 15 minutes, or ask an Admin to reset the password.")
	if ra := a.Header.Get("Retry-After"); ra != "600" && ra != "599" {
		t.Errorf("Retry-After: %q", ra)
	}
}
