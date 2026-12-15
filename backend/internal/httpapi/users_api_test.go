package httpapi

import (
	"fmt"
	"strings"
	"testing"
	"time"

	"nettop.local/backend/internal/identity"
	"nettop.local/backend/internal/persistence"
)

func TestListUsers(t *testing.T) {
	f := newFakeAccounts()
	seen := time.Date(2026, 12, 14, 7, 0, 0, 0, time.UTC)
	f.users = []persistence.UserInfo{
		{ID: "user-ruth", Username: "ruth.k", DisplayName: "Ruth Katz", Role: identity.Admin, Active: true, LastSignInAt: &seen, CreatedAt: fakeCreated},
		{ID: "user-val", Username: "val.v", DisplayName: "Val Viewer", Role: identity.Viewer, Active: false, MustChangePassword: true, CreatedAt: fakeCreated},
	}
	a := send(testHandler(f, Options{}), "GET", "/api/users", "", "tok-admin", nil)
	want := `[{"id":"user-ruth","username":"ruth.k","displayName":"Ruth Katz","role":"admin","active":true,"lastSignInAt":"2026-12-14T07:00:00Z","createdAt":"2026-12-01T09:00:00Z"},` +
		`{"id":"user-val","username":"val.v","displayName":"Val Viewer","role":"viewer","active":false,"createdAt":"2026-12-01T09:00:00Z"}]`
	if a.Code != 200 || strings.TrimSpace(a.Raw) != want {
		t.Fatalf("%d\n%s\nwant\n%s", a.Code, a.Raw, want)
	}
}

func TestCreateUserAPI(t *testing.T) {
	f := newFakeAccounts()
	h := testHandler(f, Options{})
	a := send(h, "POST", "/api/users", `{"username":"dana.l","displayName":"Dana Levi","role":"editor","password":"dana's first password"}`, "tok-admin", app)
	want := `{"id":"user-new","username":"dana.l","displayName":"Dana Levi","role":"editor","active":true,"createdAt":"2026-12-01T09:00:00Z"}`
	if a.Code != 201 || strings.TrimSpace(a.Raw) != want {
		t.Fatalf("%d %s", a.Code, a.Raw)
	}
	post := func(body string) answer { return send(h, "POST", "/api/users", body, "tok-admin", app) }
	wantRefusal(t, post(`{"username":"a b","displayName":"D","role":"viewer","password":"a long password"}`), 422, "username_invalid", "A username is 3–64 characters: letters a–z, digits, dots, dashes and underscores.")
	wantRefusal(t, post(`{"username":"  ","displayName":"D","role":"viewer","password":"a long password"}`), 422, "name_required", "A display name and a username are needed.")
	wantRefusal(t, post(`{"username":"dana.l","displayName":" ","role":"viewer","password":"a long password"}`), 422, "name_required", "A display name and a username are needed.")
	wantRefusal(t, post(`{"username":"dana.l","displayName":"`+strings.Repeat("ד", 101)+`","role":"viewer","password":"a long password"}`), 422, "name_long", "A display name is at most 100 characters.")
	wantRefusal(t, post(`{"username":"dana.l","displayName":"D","role":"viewer","password":"short"}`), 422, "password_short", "5 characters. At least 12.")
	if a := post(`{"username":"dana.l","displayName":"D","role":"owner","password":"a long password"}`); a.Code != 422 {
		t.Fatalf("unknown role: %d %s", a.Code, a.Raw)
	}
	f.err = &persistence.UsernameTakenError{Username: "dana.l"}
	a = post(`{"username":"Dana.L","displayName":"D","role":"viewer","password":"a long password"}`)
	wantRefusal(t, a, 409, "username_taken", "The username dana.l is taken.")
	if fields, _ := a.Body["fields"].(map[string]any); fields["username"] != "dana.l" {
		t.Fatalf("fields: %s", a.Raw)
	}
}

func TestUpdateUserAPI(t *testing.T) {
	f := newFakeAccounts()
	h := testHandler(f, Options{})
	patch := func(body string) answer { return send(h, "PATCH", "/api/users/user-viewer", body, "tok-admin", app) }
	a := patch(`{"role":"planner","displayName":"Val P"}`)
	if a.Code != 200 || a.Body["role"] != "planner" || a.Body["displayName"] != "Val P" {
		t.Fatalf("%d %s", a.Code, a.Raw)
	}
	if a := patch(`{"role":"root"}`); a.Code != 422 {
		t.Fatalf("unknown role: %d %s", a.Code, a.Raw)
	}
	wantRefusal(t, patch(`{"displayName":"  "}`), 422, "name_required", "A display name and a username are needed.")
	wantRefusal(t, patch(`{"displayName":"`+strings.Repeat("a", 101)+`"}`), 422, "name_long", "A display name is at most 100 characters.")
	if a := patch(`{"username":"new.name"}`); a.Code != 400 {
		t.Fatalf("a username never changes: %d %s", a.Code, a.Raw)
	}
	f.err = persistence.ErrLastAdmin
	wantRefusal(t, patch(`{"role":"viewer"}`), 409, "last_admin", "There must always be at least one active Admin.")
	f.err = persistence.ErrSelfDeactivate
	wantRefusal(t, patch(`{"active":false}`), 409, "self_deactivate", "You cannot deactivate yourself. Ask another Admin.")
	f.err = persistence.ErrNotAdmin // demoted since the request began
	if a := patch(`{"active":true}`); a.Code != 403 || a.Body["code"] != "role" || fmt.Sprint(a.Body["fields"]) != "map[group:users need:admin]" || a.Body["error"] != "Only Admins see and manage users. Ask an Admin to change your role." {
		t.Fatalf("a former Admin: %d %s", a.Code, a.Raw)
	}
	f.err = persistence.ErrUserNotFound
	if a := patch(`{"active":true}`); a.Code != 404 || a.Body["error"] != "User not found" {
		t.Fatalf("unknown user: %d %s", a.Code, a.Raw)
	}
}

func TestResetPasswordAPI(t *testing.T) {
	f := newFakeAccounts()
	h := testHandler(f, Options{})
	if a := send(h, "POST", "/api/users/user-viewer/password", `{"password":"a fresh long password"}`, "tok-admin", app); a.Code != 204 {
		t.Fatalf("%d %s", a.Code, a.Raw)
	}
	if got := f.calls[len(f.calls)-1]; got != "ResetPassword user-viewer" {
		t.Fatalf("call: %s", got)
	}
	wantRefusal(t, send(h, "POST", "/api/users/user-viewer/password", `{"password":"short"}`, "tok-admin", app), 422, "password_short", "5 characters. At least 12.")
	f.err = persistence.ErrUserNotFound
	if a := send(h, "POST", "/api/users/nobody/password", `{"password":"a fresh long password"}`, "tok-admin", app); a.Code != 404 {
		t.Fatalf("unknown: %d %s", a.Code, a.Raw)
	}
}
