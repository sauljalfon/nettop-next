package httpapi

import (
	"context"
	"encoding/json"
	"strings"
	"testing"

	"nettop.local/backend/internal/identity"
	"nettop.local/backend/internal/topology"
)

// snapshotRepo answers an empty Installed, so a read that passes the guard is 200.
type snapshotRepo struct{ stubRepo }

func (snapshotRepo) Snapshot(context.Context, string) (topology.Snapshot, error) {
	return topology.Snapshot{}, nil
}

func guestServer(on bool) *server {
	return newServer(snapshotRepo{}, newFakeAccounts(), "dev", Options{GuestView: on})
}

func guestFlag(a answer) any {
	fields, _ := a.Body["fields"].(map[string]any)
	return fields["guest"]
}

// A request without a cookie reads the Viewer's routes when guests are on;
// off, it is 401 as in M7, and says nothing of guests.
func TestGuestReadsViewerRoutes(t *testing.T) {
	if a := send(guestServer(true), "GET", "/api/topology", "", "", nil); a.Code != 200 {
		t.Fatalf("on: %d %s", a.Code, a.Raw)
	}
	// Every viewer route of the table lets the guest through the guard (its
	// handler may still answer 404 from the stub repository).
	n := 0
	for _, r := range guestServer(true).routes() {
		if r.need != viewer {
			continue
		}
		n++
		method, path, _ := strings.Cut(r.pattern, " ")
		body := ""
		if method != "GET" {
			body = "{}"
		}
		if a := send(guestServer(true), method, concrete(path), body, "", app); a.Code == 401 || a.Code == 403 {
			t.Errorf("%s: %d %s", r.pattern, a.Code, a.Raw)
		}
	}
	if n < 10 {
		t.Fatalf("only %d viewer routes", n)
	}
	a := send(guestServer(false), "GET", "/api/topology", "", "", nil)
	wantRefusal(t, a, 401, "signed_out", msgSignedOut)
	if _, ok := a.Body["fields"]; ok {
		t.Fatalf("off: no fields: %s", a.Raw)
	}
}

// Review focus 2: a guest never writes. Every route above viewer, and every
// session route, is 401 signed_out with fields.guest without a cookie.
func TestGuestNeverWrites(t *testing.T) {
	s := guestServer(true)
	a := send(s, "POST", "/api/plans", `{"name":"X"}`, "", app)
	wantRefusal(t, a, 401, "signed_out", msgSignedOut)
	if guestFlag(a) != true {
		t.Fatalf("fields.guest: %s", a.Raw)
	}
	for _, r := range s.routes() {
		if r.need != session && r.need <= viewer {
			continue
		}
		method, path, _ := strings.Cut(r.pattern, " ")
		body := ""
		if method != "GET" {
			body = "{}"
		}
		a := send(guestServer(true), method, concrete(path), body, "", app)
		if a.Code != 401 || a.Body["code"] != "signed_out" || guestFlag(a) != true {
			t.Errorf("%s: %d %s", r.pattern, a.Code, a.Raw)
		}
	}
}

// CSRF is unchanged for a guest: a trace without the header is refused.
func TestGuestCSRFUnchanged(t *testing.T) {
	s := guestServer(true)
	wantRefusal(t, send(s, "POST", "/api/traces", `{}`, "", nil), 403, "csrf", msgCSRF)
	foreign := map[string]string{"X-Net-Top": "1", "Origin": "https://evil.example"}
	wantRefusal(t, send(s, "POST", "/api/plans/x/check", `{}`, "", foreign), 403, "csrf", msgCSRF)
}

// Review focus 3: a cookie is handled as in M7 even when guests are on.
func TestCookieBeatsGuest(t *testing.T) {
	f := newFakeAccounts()
	f.sessions["tok-old"] = &fakeSession{user: fakeUser(identity.Planner), expired: true}
	u := fakeUser(identity.Admin)
	u.MustChangePassword = true
	f.sessions["tok-new"] = &fakeSession{user: u}
	s := newServer(snapshotRepo{}, f, "dev", Options{GuestView: true})
	a := send(s, "GET", "/api/topology", "", "tok-old", nil)
	wantRefusal(t, a, 401, "session_expired", msgSessionExpired)
	if guestFlag(a) != true {
		t.Fatalf("expired: fields.guest: %s", a.Raw)
	}
	a = send(s, "GET", "/api/topology", "", "tok-unknown", nil)
	wantRefusal(t, a, 401, "signed_out", msgSignedOut)
	if guestFlag(a) != true {
		t.Fatalf("unknown: fields.guest: %s", a.Raw)
	}
	wantRefusal(t, send(s, "GET", "/api/topology", "", "tok-new", nil), 403, "password_change_required", msgMustChange)
}

// A guest's plans have every action off, each for the reason "guest".
func TestGuestPlanAllowedClosed(t *testing.T) {
	s := newServer(newGovRepo(govPlan("p", pat), govPlan("q", nil)), newFakeAccounts(), "dev", Options{GuestView: true})
	a := send(s, "GET", "/api/plans", "", "", nil)
	if a.Code != 200 {
		t.Fatalf("%d %s", a.Code, a.Raw)
	}
	var plans []struct {
		Allowed allowedBody `json:"allowed"`
	}
	if err := json.Unmarshal([]byte(a.Raw), &plans); err != nil {
		t.Fatal(err)
	}
	if len(plans) != 2 {
		t.Fatalf("plans: %s", a.Raw)
	}
	for i, p := range plans {
		al := p.Allowed
		if al.Edit || al.Rebase || al.Request || al.Withdraw || al.SendBack || al.Record || al.Delete || al.TakeOver {
			t.Errorf("plan %d: an action is on: %+v", i, al)
		}
		if al.Reason != "guest" || len(al.Reasons) != 8 {
			t.Errorf("plan %d: reasons %+v", i, al)
		}
		for name, r := range al.Reasons {
			if r.Code != "guest" || r.Message != "Sign in to change this." {
				t.Errorf("plan %d %s: %+v", i, name, r)
			}
		}
	}
}
