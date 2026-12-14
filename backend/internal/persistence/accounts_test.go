package persistence

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"nettop.local/backend/internal/identity"
)

const (
	pwRuth  = "ruth's long password"
	pwOther = "another long password"
)

// asUser is a context carrying the user as its actor, as the middleware makes.
func asUser(u UserInfo) context.Context {
	return identity.WithActor(context.Background(), identity.Actor{ID: u.ID, Username: u.Username, DisplayName: u.DisplayName, Role: u.Role})
}

// accountsStore is a migrated store with one Admin, Ruth, made by the server command.
func accountsStore(t *testing.T) (*Store, UserInfo) {
	t.Helper()
	s, _ := testStore(t)
	ruth, err := s.CreateAdmin(context.Background(), "ruth.k", "Ruth Katz", pwRuth)
	if err != nil {
		t.Fatal(err)
	}
	return s, ruth
}

func addUser(t *testing.T, s *Store, by UserInfo, username, name string, role identity.Role) UserInfo {
	t.Helper()
	u, err := s.CreateUser(asUser(by), NewUser{Username: username, DisplayName: name, Role: role, Password: pwOther})
	if err != nil {
		t.Fatal(err)
	}
	return u
}

func signIn(t *testing.T, s *Store, username, pw string) SignInResult {
	t.Helper()
	r, err := s.SignIn(context.Background(), username, pw)
	if err != nil {
		t.Fatalf("sign in %s: %v", username, err)
	}
	return r
}

func TestSignInRightWrongUnknownAndDeactivated(t *testing.T) {
	s, ruth := accountsStore(t)
	ctx := context.Background()
	first := signIn(t, s, " RUTH.K ", pwRuth)
	if first.Token == "" || first.User.ID != ruth.ID || first.User.Role != identity.Admin || first.PreviousSignInAt != nil {
		t.Fatalf("first sign-in: %+v", first)
	}
	second := signIn(t, s, "ruth.k", pwRuth)
	if second.PreviousSignInAt == nil || second.Token == first.Token {
		t.Fatalf("second sign-in carries the previous one: %+v", second)
	}
	var plain, hashed int
	if err := s.pool.QueryRow(ctx, `SELECT count(*) FILTER (WHERE token_hash=$1), count(*) FILTER (WHERE token_hash=$2) FROM sessions`, []byte(first.Token), identity.HashToken(first.Token)).Scan(&plain, &hashed); err != nil {
		t.Fatal(err)
	}
	if plain != 0 || hashed != 1 {
		t.Fatalf("only the token's hash is stored: %d plain, %d hashed", plain, hashed)
	}
	if _, err := s.SignIn(ctx, "ruth.k", "not the password"); !errors.Is(err, ErrBadCredentials) {
		t.Fatalf("wrong password: %v", err)
	}
	if _, err := s.SignIn(ctx, "nobody.here", pwRuth); !errors.Is(err, ErrBadCredentials) {
		t.Fatalf("unknown username: %v", err)
	}
	if _, err := s.SignIn(ctx, "no", pwRuth); !errors.Is(err, ErrBadCredentials) {
		t.Fatalf("invalid username: %v", err)
	}

	val := addUser(t, s, ruth, "val.v", "Val Viewer", identity.Viewer)
	if !val.MustChangePassword || !val.Active {
		t.Fatalf("a new user must choose a password first: %+v", val)
	}
	off := false
	if _, err := s.UpdateUser(asUser(ruth), val.ID, UserChange{Active: &off}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SignIn(ctx, "val.v", pwOther); !errors.Is(err, ErrDeactivated) {
		t.Fatalf("deactivated, right password: %v", err)
	}
	if _, err := s.SignIn(ctx, "val.v", "a wrong password"); !errors.Is(err, ErrBadCredentials) {
		t.Fatalf("deactivated, wrong password: %v", err)
	}
}

func TestSignInLockout(t *testing.T) {
	s, ruth := accountsStore(t)
	ctx := context.Background()
	for _, username := range []string{"ruth.k", "ghost.user"} {
		for i := 0; i < 5; i++ {
			if _, err := s.SignIn(ctx, username, "wrong password "+string(rune('a'+i))); !errors.Is(err, ErrBadCredentials) {
				t.Fatalf("%s failure %d: %v", username, i+1, err)
			}
		}
		var locked *LockedError
		_, err := s.SignIn(ctx, username, pwRuth)
		if !errors.As(err, &locked) {
			t.Fatalf("%s: the sixth try is locked, even with the right password: %v", username, err)
		}
		if d := time.Until(locked.Until); d < 14*time.Minute || d > 16*time.Minute {
			t.Errorf("%s: locked until %v", username, locked.Until)
		}
	}
	// A reset by another Admin lifts the lock at once.
	ada := addUser(t, s, ruth, "ada.a", "Ada Admin", identity.Admin)
	if err := s.ResetPassword(asUser(ada), ruth.ID, "a brand new password"); err != nil {
		t.Fatal(err)
	}
	r := signIn(t, s, "ruth.k", "a brand new password")
	if !r.User.MustChangePassword {
		t.Error("after a reset the password must be changed")
	}
}

func TestRightPasswordClearsTheFailures(t *testing.T) {
	s, _ := accountsStore(t)
	ctx := context.Background()
	for i := 0; i < 4; i++ {
		s.SignIn(ctx, "ruth.k", "wrong password!!")
	}
	signIn(t, s, "ruth.k", pwRuth)
	for i := 0; i < 4; i++ {
		s.SignIn(ctx, "ruth.k", "wrong password!!")
	}
	signIn(t, s, "ruth.k", pwRuth) // 8 failures, but never 5 in a row
}

func TestSessionIdleExpiryAndTouch(t *testing.T) {
	s, ruth := accountsStore(t)
	ctx := context.Background()
	r := signIn(t, s, "ruth.k", pwRuth)
	actor, info, err := s.SessionUser(ctx, r.Token, true)
	if err != nil || actor.ID != ruth.ID || actor.Role != identity.Admin || actor.DisplayName != "Ruth Katz" || info.Username != "ruth.k" {
		t.Fatalf("session user: %+v %+v %v", actor, info, err)
	}
	if _, _, err := s.SessionUser(ctx, "not-a-token", true); !errors.Is(err, ErrSignedOut) {
		t.Fatalf("unknown token: %v", err)
	}
	setSeen := func(ago string) {
		t.Helper()
		if _, err := s.pool.Exec(ctx, `UPDATE sessions SET last_seen_at = now() - $1::interval`, ago); err != nil {
			t.Fatal(err)
		}
	}
	seenAgo := func() time.Duration {
		t.Helper()
		var secs float64
		if err := s.pool.QueryRow(ctx, `SELECT extract(epoch FROM now() - last_seen_at) FROM sessions WHERE token_hash=$1`, identity.HashToken(r.Token)).Scan(&secs); err != nil {
			t.Fatal(err)
		}
		return time.Duration(secs * float64(time.Second))
	}
	setSeen("5 minutes")
	if _, _, err := s.SessionUser(ctx, r.Token, false); err != nil {
		t.Fatal(err)
	}
	if seenAgo() < 4*time.Minute {
		t.Fatal("a background request does not touch the session")
	}
	if _, _, err := s.SessionUser(ctx, r.Token, true); err != nil {
		t.Fatal(err)
	}
	if seenAgo() > time.Minute {
		t.Fatal("a request touches a session last seen over a minute ago")
	}
	setSeen("30 seconds")
	s.SessionUser(ctx, r.Token, true)
	if seenAgo() < 20*time.Second {
		t.Fatal("a session seen within the minute is not written again")
	}
	setSeen("11 hours 59 minutes")
	if _, _, err := s.SessionUser(ctx, r.Token, false); err != nil {
		t.Fatalf("11:59 idle is still valid: %v", err)
	}
	setSeen("12 hours")
	if _, _, err := s.SessionUser(ctx, r.Token, true); !errors.Is(err, ErrSessionExpired) {
		t.Fatalf("12 h idle expires: %v", err)
	}
	if _, _, err := s.SessionUser(ctx, r.Token, true); !errors.Is(err, ErrSignedOut) {
		t.Fatalf("an expired session is deleted when seen: %v", err)
	}

	// Sign-in deletes every session idle for more than 12 hours.
	old := signIn(t, s, "ruth.k", pwRuth)
	if _, err := s.pool.Exec(ctx, `UPDATE sessions SET last_seen_at = now() - interval '13 hours' WHERE token_hash=$1`, identity.HashToken(old.Token)); err != nil {
		t.Fatal(err)
	}
	signIn(t, s, "ruth.k", pwRuth)
	var n int
	s.pool.QueryRow(ctx, `SELECT count(*) FROM sessions WHERE token_hash=$1`, identity.HashToken(old.Token)).Scan(&n)
	if n != 0 {
		t.Fatal("sign-in removes idle sessions")
	}

	if err := s.SignOut(ctx, r.Token); err != nil {
		t.Fatal(err)
	}
}

func TestResetAndDeactivationEndSessions(t *testing.T) {
	s, ruth := accountsStore(t)
	ctx := context.Background()
	pat := addUser(t, s, ruth, "pat.p", "Pat Planner", identity.Planner)
	val := addUser(t, s, ruth, "val.v", "Val Viewer", identity.Viewer)
	p1, p2 := signIn(t, s, "pat.p", pwOther), signIn(t, s, "pat.p", pwOther)
	v1 := signIn(t, s, "val.v", pwOther)
	mine := signIn(t, s, "ruth.k", pwRuth)

	if err := s.ResetPassword(asUser(ruth), pat.ID, "pat's new password"); err != nil {
		t.Fatal(err)
	}
	for _, tok := range []string{p1.Token, p2.Token} {
		if _, _, err := s.SessionUser(ctx, tok, true); !errors.Is(err, ErrSignedOut) {
			t.Fatalf("a reset ends the sessions: %v", err)
		}
	}
	off := false
	if _, err := s.UpdateUser(asUser(ruth), val.ID, UserChange{Active: &off}); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.SessionUser(ctx, v1.Token, true); !errors.Is(err, ErrSignedOut) {
		t.Fatalf("a deactivation ends the sessions: %v", err)
	}
	if _, _, err := s.SessionUser(ctx, mine.Token, true); err != nil {
		t.Fatalf("the Admin's own session stays: %v", err)
	}
	if err := s.ResetPassword(asUser(ruth), "no-such-user", "pat's new password"); !errors.Is(err, ErrUserNotFound) {
		t.Fatalf("reset of an unknown user: %v", err)
	}
	if err := s.ResetPassword(asUser(ruth), pat.ID, "short"); !errors.Is(err, identity.ErrPasswordShort) {
		t.Fatalf("reset to a short password: %v", err)
	}
}

func TestChangeOwnPassword(t *testing.T) {
	s, ruth := accountsStore(t)
	ctx := context.Background()
	pat := addUser(t, s, ruth, "pat.p", "Pat Planner", identity.Planner)
	a := signIn(t, s, "pat.p", pwOther)
	b := signIn(t, s, "pat.p", pwOther)
	ctxPat := asUser(pat)

	// The first password must be replaced: the current one may be omitted.
	if err := s.ChangeOwnPassword(ctxPat, a.Token, nil, "short"); !errors.Is(err, identity.ErrPasswordShort) {
		t.Fatalf("short: %v", err)
	}
	if err := s.ChangeOwnPassword(ctxPat, a.Token, nil, pwOther); !errors.Is(err, ErrPasswordSame) {
		t.Fatalf("same: %v", err)
	}
	if err := s.ChangeOwnPassword(ctxPat, a.Token, nil, "pat's own password"); err != nil {
		t.Fatal(err)
	}
	if _, info, err := s.SessionUser(ctx, a.Token, true); err != nil || info.MustChangePassword {
		t.Fatalf("the current session stays and no change is required now: %+v %v", info, err)
	}
	if _, _, err := s.SessionUser(ctx, b.Token, true); !errors.Is(err, ErrSignedOut) {
		t.Fatalf("the other session ends: %v", err)
	}
	// Now the current password is needed, and must be right.
	if err := s.ChangeOwnPassword(ctxPat, a.Token, nil, "yet another password"); !errors.Is(err, ErrPasswordWrong) {
		t.Fatalf("no current: %v", err)
	}
	wrong := "not my password"
	if err := s.ChangeOwnPassword(ctxPat, a.Token, &wrong, "yet another password"); !errors.Is(err, ErrPasswordWrong) {
		t.Fatalf("wrong current: %v", err)
	}
	current := "pat's own password"
	if err := s.ChangeOwnPassword(ctxPat, a.Token, &current, "yet another password"); err != nil {
		t.Fatal(err)
	}
	signIn(t, s, "pat.p", "yet another password")

	var n int
	s.pool.QueryRow(ctx, `SELECT count(*) FROM audit_log WHERE action='change_password' AND actor_id=$1 AND object_id=$1`, pat.ID).Scan(&n)
	if n != 2 {
		t.Fatalf("two change_password audit rows by Pat, got %d", n)
	}
}

func TestSaveSettingsMerges(t *testing.T) {
	s, ruth := accountsStore(t)
	dark, he := "dark", "he"
	got, err := s.SaveSettings(asUser(ruth), identity.Settings{Theme: &dark})
	if err != nil || got.Theme == nil || *got.Theme != "dark" {
		t.Fatalf("%+v %v", got, err)
	}
	got, err = s.SaveSettings(asUser(ruth), identity.Settings{Language: &he})
	if err != nil || *got.Theme != "dark" || *got.Language != "he" {
		t.Fatalf("merged: %+v %v", got, err)
	}
	blue := "blue"
	if _, err := s.SaveSettings(asUser(ruth), identity.Settings{Theme: &blue}); !errors.Is(err, identity.ErrSettingsInvalid) {
		t.Fatalf("invalid: %v", err)
	}
	if r := signIn(t, s, "ruth.k", pwRuth); r.Settings.Theme == nil || *r.Settings.Theme != "dark" {
		t.Fatalf("sign-in returns the settings: %+v", r.Settings)
	}
	var n int
	s.pool.QueryRow(context.Background(), `SELECT count(*) FROM audit_log WHERE action <> 'create_admin'`).Scan(&n)
	if n != 0 {
		t.Fatal("settings are not audited")
	}
}

func TestCreateUserChecksAndUniqueUsername(t *testing.T) {
	s, ruth := accountsStore(t)
	ctx := asUser(ruth)
	addUser(t, s, ruth, "dana.l", "Dana Levi", identity.Editor)
	var taken *UsernameTakenError
	if _, err := s.CreateUser(ctx, NewUser{Username: "DANA.L", DisplayName: "Dana Two", Role: identity.Viewer, Password: pwOther}); !errors.As(err, &taken) || taken.Username != "dana.l" {
		t.Fatalf("a username is unique ignoring case: %v", err)
	}
	for _, tc := range []struct {
		u    NewUser
		want error
	}{
		{NewUser{Username: "a b", DisplayName: "X", Role: identity.Viewer, Password: pwOther}, identity.ErrUsernameInvalid},
		{NewUser{Username: "x.y", DisplayName: "  ", Role: identity.Viewer, Password: pwOther}, identity.ErrNameRequired},
		{NewUser{Username: "x.y", DisplayName: "X", Role: identity.Viewer, Password: "short"}, identity.ErrPasswordShort},
		{NewUser{Username: "x.y", DisplayName: "X", Role: identity.Role("root"), Password: pwOther}, ErrRoleInvalid},
	} {
		if _, err := s.CreateUser(ctx, tc.u); !errors.Is(err, tc.want) {
			t.Errorf("%+v: %v, want %v", tc.u, err, tc.want)
		}
	}
	long := make([]rune, 101)
	for i := range long {
		long[i] = 'a'
	}
	if _, err := s.CreateUser(ctx, NewUser{Username: "x.y", DisplayName: string(long), Role: identity.Viewer, Password: pwOther}); !errors.Is(err, identity.ErrDisplayNameLong) {
		t.Errorf("101 characters: %v", err)
	}
	if _, err := s.CreateUser(context.Background(), NewUser{Username: "x.y", DisplayName: "X", Role: identity.Viewer, Password: pwOther}); !errors.Is(err, identity.ErrNoActor) {
		t.Errorf("no actor: %v", err)
	}
	users, err := s.Users(ctx)
	if err != nil || len(users) != 2 {
		t.Fatalf("users: %+v %v", users, err)
	}
}

func TestUpdateUserAuditsEachChangedField(t *testing.T) {
	s, ruth := accountsStore(t)
	ctx := asUser(ruth)
	val := addUser(t, s, ruth, "val.v", "Val Viewer", identity.Viewer)
	name, role, off, on := "Val Planner", identity.Planner, false, true
	got, err := s.UpdateUser(ctx, val.ID, UserChange{DisplayName: &name, Role: &role})
	if err != nil || got.DisplayName != name || got.Role != identity.Planner {
		t.Fatalf("%+v %v", got, err)
	}
	if _, err := s.UpdateUser(ctx, val.ID, UserChange{Role: &role}); err != nil { // no change, no row
		t.Fatal(err)
	}
	if _, err := s.UpdateUser(ctx, val.ID, UserChange{Active: &off}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.UpdateUser(ctx, val.ID, UserChange{Active: &on}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.UpdateUser(ctx, "nobody", UserChange{Active: &on}); !errors.Is(err, ErrUserNotFound) {
		t.Fatalf("unknown: %v", err)
	}
	bad := "  "
	if _, err := s.UpdateUser(ctx, val.ID, UserChange{DisplayName: &bad}); !errors.Is(err, identity.ErrNameRequired) {
		t.Fatalf("blank: %v", err)
	}
	rows, err := s.pool.Query(context.Background(), `SELECT action, details::text, object_label FROM audit_log WHERE object_id=$1 AND actor_id=$2 ORDER BY id`, val.ID, ruth.ID)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var got3 [][3]string
	for rows.Next() {
		var r [3]string
		rows.Scan(&r[0], &r[1], &r[2])
		got3 = append(got3, r)
	}
	want := [][3]string{
		{"create", `{"role": "viewer"}`, "Val Viewer"},
		{"role", `{"to": "planner", "from": "viewer"}`, "Val Planner"},
		{"rename", `{"to": "Val Planner", "from": "Val Viewer"}`, "Val Planner"},
		{"deactivate", `{}`, "Val Planner"},
		{"reactivate", `{}`, "Val Planner"},
	}
	if len(got3) != len(want) {
		t.Fatalf("audit: %v", got3)
	}
	for i := range want {
		if got3[i] != want[i] {
			t.Errorf("row %d: %v, want %v", i, got3[i], want[i])
		}
	}
}

func TestTheLastActiveAdminStays(t *testing.T) {
	s, ruth := accountsStore(t)
	ctx := asUser(ruth)
	viewer, off := identity.Viewer, false
	if _, err := s.UpdateUser(ctx, ruth.ID, UserChange{Role: &viewer}); !errors.Is(err, ErrLastAdmin) {
		t.Fatalf("demoting the last Admin: %v", err)
	}
	if _, err := s.UpdateUser(ctx, ruth.ID, UserChange{Active: &off}); !errors.Is(err, ErrSelfDeactivate) {
		t.Fatalf("deactivating oneself: %v", err)
	}
	ada := addUser(t, s, ruth, "ada.a", "Ada Admin", identity.Admin)
	if _, err := s.UpdateUser(asUser(ada), ruth.ID, UserChange{Active: &off}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.UpdateUser(asUser(ada), ada.ID, UserChange{Role: &viewer}); !errors.Is(err, ErrLastAdmin) {
		t.Fatalf("an inactive Admin does not count: %v", err)
	}
	on := true
	if _, err := s.UpdateUser(asUser(ada), ruth.ID, UserChange{Active: &on}); err != nil {
		t.Fatal(err)
	}

	// Two Admins demote each other at the same moment: exactly one wins.
	for round := 0; round < 3; round++ {
		if round > 0 {
			if _, err := s.pool.Exec(context.Background(), `UPDATE users SET role='admin' WHERE id IN ($1,$2)`, ruth.ID, ada.ID); err != nil {
				t.Fatal(err)
			}
		}
		var wg sync.WaitGroup
		start := make(chan struct{})
		errs := make([]error, 2)
		for i, pair := range [][2]UserInfo{{ruth, ada}, {ada, ruth}} {
			wg.Add(1)
			go func() {
				defer wg.Done()
				<-start
				_, errs[i] = s.UpdateUser(asUser(pair[0]), pair[1].ID, UserChange{Role: &viewer})
			}()
		}
		close(start)
		wg.Wait()
		failed := 0
		for _, err := range errs {
			if errors.Is(err, ErrLastAdmin) {
				failed++
			} else if err != nil {
				t.Fatal(err)
			}
		}
		var admins int
		s.pool.QueryRow(context.Background(), `SELECT count(*) FROM users WHERE role='admin' AND active`).Scan(&admins)
		if failed != 1 || admins != 1 {
			t.Fatalf("round %d: %d refused, %d active Admins left", round, failed, admins)
		}
	}
}

func TestCreateAdminWritesTheServerCommandsRow(t *testing.T) {
	s, ruth := accountsStore(t)
	ctx := context.Background()
	if ruth.Role != identity.Admin || ruth.MustChangePassword || !ruth.Active {
		t.Fatalf("the first Admin chose their password: %+v", ruth)
	}
	if _, err := s.CreateAdmin(ctx, "eli.s", "Eli Shalom", "eli's long password"); err != nil {
		t.Fatal(err)
	}
	var taken *UsernameTakenError
	if _, err := s.CreateAdmin(ctx, "Ruth.K", "Ruth Again", pwRuth); !errors.As(err, &taken) || taken.Error() != "the username ruth.k is taken: choose another" {
		t.Fatalf("taken: %v", err)
	}
	if _, err := s.CreateAdmin(ctx, "zz.top", "ZZ", "short"); !errors.Is(err, identity.ErrPasswordShort) {
		t.Fatalf("short: %v", err)
	}
	rows, err := s.pool.Query(ctx, `SELECT coalesce(actor_id,'<null>'), object_label, details::text FROM audit_log WHERE action='create_admin' ORDER BY id`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var got [][3]string
	for rows.Next() {
		var r [3]string
		rows.Scan(&r[0], &r[1], &r[2])
		got = append(got, r)
	}
	want := [][3]string{{"<null>", "Ruth Katz", `{"first": true}`}, {"<null>", "Eli Shalom", `{"first": false}`}}
	if len(got) != 2 || got[0] != want[0] || got[1] != want[1] {
		t.Fatalf("create_admin rows: %v", got)
	}
}

func TestAuditFiltersPagesAndCounts(t *testing.T) {
	s, ruth := accountsStore(t) // one create_admin row by the server command
	ctx := context.Background()
	pat := addUser(t, s, ruth, "pat.p", "Pat Planner", identity.Planner) // a create row by Ruth
	_, err := s.pool.Exec(ctx, `INSERT INTO audit_log(at,actor_id,kind,action,object_kind,object_id,object_label,details) VALUES
		(now() - interval '10 days', $1, 'fix', 'details', 'equipment', 'edge-17', 'EDGE-17', '{"fields":[{"field":"serial","old":"FOC1234A0BC","new":"FOC2291J0QX"}]}'),
		(now() - interval '2 days', $1, 'network', 'create', 'network', 'net-x', 'Lab 50%', '{}'),
		(now() - interval '1 hour', $2, 'fix', 'details', 'endpoint', 'edge-17:p3', 'EDGE-17 port 3', '{"fields":[{"field":"description","old":"","new":"Printer, 2nd floor"}]}')`, pat.ID, ruth.ID)
	if err != nil {
		t.Fatal(err)
	}
	ids := func(p AuditPage) []string {
		out := []string{}
		for _, e := range p.Entries {
			out = append(out, e.ObjectLabel)
		}
		return out
	}
	// Newest first by id (the order rows were written; these backdated rows are
	// written last on purpose, only for the since filter).
	all, err := s.Audit(ctx, AuditQuery{})
	if err != nil {
		t.Fatal(err)
	}
	if all.Total != 5 || all.Matching != 5 || len(all.Entries) != 5 || all.Next != nil {
		t.Fatalf("all: %+v", all)
	}
	if all.Entries[0].Actor == nil || all.Entries[0].Actor.DisplayName != "Ruth Katz" || all.Entries[0].ObjectLabel != "EDGE-17 port 3" {
		t.Fatalf("newest first, with the actor: %+v", all.Entries[0])
	}
	if last := all.Entries[4]; last.Action != "create_admin" || last.Actor != nil {
		t.Fatalf("the server command has no actor: %+v", last)
	}
	if all.Entries[2].ObjectLabel != "EDGE-17" || all.Entries[2].Details["fields"] == nil || all.Entries[4].Details["first"] != true {
		t.Fatalf("details are decoded: %+v", all.Entries)
	}

	for name, tc := range map[string]struct {
		q    AuditQuery
		want []string
	}{
		"who":    {AuditQuery{Who: pat.ID}, []string{"Lab 50%", "EDGE-17"}},
		"kind":   {AuditQuery{Kind: "fix"}, []string{"EDGE-17 port 3", "EDGE-17"}},
		"since":  {AuditQuery{Since: ptrTime(time.Now().Add(-3 * 24 * time.Hour))}, []string{"EDGE-17 port 3", "Lab 50%", "Pat Planner", "Ruth Katz"}},
		"label":  {AuditQuery{Q: "edge-17"}, []string{"EDGE-17 port 3", "EDGE-17"}},
		"detail": {AuditQuery{Q: "printer"}, []string{"EDGE-17 port 3"}},
		"serial": {AuditQuery{Q: "foc2291"}, []string{"EDGE-17"}},
		"like":   {AuditQuery{Q: "50%"}, []string{"Lab 50%"}},
		"under":  {AuditQuery{Q: "_"}, []string{}},
		"both":   {AuditQuery{Who: pat.ID, Kind: "fix", Q: "EDGE"}, []string{"EDGE-17"}},
	} {
		got, err := s.Audit(ctx, tc.q)
		if err != nil {
			t.Fatal(err)
		}
		if g := ids(got); len(g) != len(tc.want) || got.Matching != len(tc.want) || got.Total != 5 {
			t.Errorf("%s: %v (matching %d, total %d), want %v", name, g, got.Matching, got.Total, tc.want)
		} else {
			for i := range g {
				if g[i] != tc.want[i] {
					t.Errorf("%s: %v, want %v", name, g, tc.want)
					break
				}
			}
		}
	}

	page1, err := s.Audit(ctx, AuditQuery{Limit: 2})
	if err != nil || len(page1.Entries) != 2 || page1.Next == nil || *page1.Next != page1.Entries[1].ID {
		t.Fatalf("page 1: %+v %v", page1, err)
	}
	page2, _ := s.Audit(ctx, AuditQuery{Limit: 2, Before: *page1.Next})
	page3, _ := s.Audit(ctx, AuditQuery{Limit: 2, Before: *page2.Next})
	if len(page2.Entries) != 2 || len(page3.Entries) != 1 || page3.Next != nil || page2.Matching != 5 {
		t.Fatalf("pages: %+v %+v", page2, page3)
	}
	if page2.Entries[0].ID >= page1.Entries[1].ID {
		t.Fatal("before is an exclusive id cursor")
	}
}

func ptrTime(t time.Time) *time.Time { return &t }

// A burst of parallel wrong passwords is answered at most five times: each
// attempt is recorded before its password is checked.
func TestParallelWrongPasswordsLockAfterFive(t *testing.T) {
	s, _ := accountsStore(t)
	for _, username := range []string{"ruth.k", "ghost.user"} {
		const n = 20
		var wg sync.WaitGroup
		start := make(chan struct{})
		errs := make([]error, n)
		for i := range n {
			wg.Add(1)
			go func() {
				defer wg.Done()
				<-start
				_, errs[i] = s.SignIn(context.Background(), username, "a wrong password")
			}()
		}
		close(start)
		wg.Wait()
		bad, locked := 0, 0
		for _, err := range errs {
			var l *LockedError
			switch {
			case errors.Is(err, ErrBadCredentials):
				bad++
			case errors.As(err, &l):
				locked++
			default:
				t.Fatalf("%s: %v", username, err)
			}
		}
		if bad > 5 || bad+locked != n {
			t.Fatalf("%s: %d answered, %d locked", username, bad, locked)
		}
	}
}

// The account writes refuse an actor without an ID unless it is exactly the
// server command.
func TestAccountWritesRefuseAnActorWithoutAnID(t *testing.T) {
	s, ruth := accountsStore(t)
	nobody := identity.WithActor(context.Background(), identity.Actor{Username: "ruth.k", DisplayName: "Ruth Katz", Role: identity.Admin})
	if _, err := s.CreateUser(nobody, NewUser{Username: "val.v", DisplayName: "Val", Role: identity.Viewer, Password: pwOther}); !errors.Is(err, identity.ErrNoActor) {
		t.Fatalf("create: %v", err)
	}
	name := "Ruth K."
	if _, err := s.UpdateUser(nobody, ruth.ID, UserChange{DisplayName: &name}); !errors.Is(err, identity.ErrNoActor) {
		t.Fatalf("update: %v", err)
	}
	if err := s.ResetPassword(nobody, ruth.ID, "a brand new password"); !errors.Is(err, identity.ErrNoActor) {
		t.Fatalf("reset: %v", err)
	}
	server := identity.WithActor(context.Background(), identity.ServerCommand)
	if _, err := s.CreateUser(server, NewUser{Username: "val.v", DisplayName: "Val", Role: identity.Viewer, Password: pwOther}); err != nil {
		t.Fatalf("the server command may create: %v", err)
	}
}

// The acting Admin is checked again under the users lock: an Admin demoted
// or deactivated since the request began changes nothing.
func TestTheActingAdminIsRecheckedUnderTheLock(t *testing.T) {
	s, ruth := accountsStore(t)
	ada := addUser(t, s, ruth, "ada.a", "Ada Admin", identity.Admin)
	eli := addUser(t, s, ruth, "eli.s", "Eli Shalom", identity.Admin)
	val := addUser(t, s, ruth, "val.v", "Val Viewer", identity.Viewer)
	viewer, off := identity.Viewer, false
	if _, err := s.UpdateUser(asUser(ruth), ada.ID, UserChange{Role: &viewer}); err != nil {
		t.Fatal(err)
	}
	if _, err := s.UpdateUser(asUser(ruth), eli.ID, UserChange{Active: &off}); err != nil {
		t.Fatal(err)
	}
	for _, stale := range []UserInfo{ada, eli} { // still Admin in their context
		ctx := asUser(stale)
		name := "Changed"
		if _, err := s.UpdateUser(ctx, val.ID, UserChange{DisplayName: &name}); !isNotAdmin(err) {
			t.Fatalf("%s update: %v", stale.Username, err)
		}
		if err := s.ResetPassword(ctx, val.ID, "a brand new password"); !isNotAdmin(err) {
			t.Fatalf("%s reset: %v", stale.Username, err)
		}
		if _, err := s.CreateUser(ctx, NewUser{Username: "new." + stale.Username, DisplayName: "New", Role: identity.Admin, Password: pwOther}); !isNotAdmin(err) {
			t.Fatalf("%s create: %v", stale.Username, err)
		}
	}
	var n int
	s.pool.QueryRow(context.Background(), `SELECT count(*) FROM users WHERE display_name='Changed' OR username LIKE 'new.%'`).Scan(&n)
	if n != 0 {
		t.Fatalf("%d changes by a former Admin went through", n)
	}
}

func isNotAdmin(err error) bool { return errors.Is(err, ErrNotAdmin) }

// A reset made while a sign-in compares the old password wins: that sign-in
// keeps no session.
func TestASignInRacingAResetKeepsNoSession(t *testing.T) {
	s, ruth := accountsStore(t)
	pat := addUser(t, s, ruth, "pat.p", "Pat Planner", identity.Planner)
	ctx := context.WithValue(context.Background(), afterPasswordCheckKey{}, func() {
		if err := s.ResetPassword(asUser(ruth), pat.ID, "pat's new password"); err != nil {
			t.Error(err)
		}
	})
	if _, err := s.SignIn(ctx, "pat.p", pwOther); !errors.Is(err, ErrBadCredentials) {
		t.Fatalf("sign-in with the replaced password: %v", err)
	}
	var sessions int
	s.pool.QueryRow(context.Background(), `SELECT count(*) FROM sessions WHERE user_id=$1`, pat.ID).Scan(&sessions)
	if sessions != 0 {
		t.Fatalf("%d sessions survived the reset", sessions)
	}
	signIn(t, s, "pat.p", "pat's new password")
}

// Owner answer 10B: a wrong current password in Change password counts as a
// sign-in failure, through the same lockout.
func TestWrongCurrentPasswordsLockLikeSignIn(t *testing.T) {
	s, ruth := accountsStore(t)
	ctx := context.Background()
	pat := addUser(t, s, ruth, "pat.p", "Pat Planner", identity.Planner)
	a := signIn(t, s, "pat.p", pwOther)
	ctxPat := asUser(pat)
	for i := 0; i < 5; i++ {
		wrong := "not my password " + string(rune('a'+i))
		if err := s.ChangeOwnPassword(ctxPat, a.Token, &wrong, "yet another password"); !errors.Is(err, ErrPasswordWrong) {
			t.Fatalf("wrong current %d: %v", i+1, err)
		}
	}
	right := pwOther
	var locked *LockedError
	if err := s.ChangeOwnPassword(ctxPat, a.Token, &right, "yet another password"); !errors.As(err, &locked) {
		t.Fatalf("the sixth try is locked, even with the right current password: %v", err)
	}
	if d := time.Until(locked.Until); d < 14*time.Minute || d > 16*time.Minute {
		t.Errorf("locked until %v", locked.Until)
	}
	if _, err := s.SignIn(ctx, "PAT.P", pwOther); !errors.As(err, &locked) {
		t.Fatalf("sign-in is locked too: %v", err)
	}
}

func TestARightCurrentPasswordClearsTheFailures(t *testing.T) {
	s, ruth := accountsStore(t)
	ctx := context.Background()
	pat := addUser(t, s, ruth, "pat.p", "Pat Planner", identity.Planner)
	a := signIn(t, s, "pat.p", pwOther)
	ctxPat := asUser(pat)
	wrong := "not my password"
	for i := 0; i < 4; i++ {
		if err := s.ChangeOwnPassword(ctxPat, a.Token, &wrong, "yet another password"); !errors.Is(err, ErrPasswordWrong) {
			t.Fatalf("wrong current %d: %v", i+1, err)
		}
	}
	right := pwOther
	if err := s.ChangeOwnPassword(ctxPat, a.Token, &right, "yet another password"); err != nil {
		t.Fatalf("the right current password before the fifth: %v", err)
	}
	for i := 0; i < 4; i++ {
		s.SignIn(ctx, "pat.p", "wrong password!!")
	}
	signIn(t, s, "pat.p", "yet another password") // 8 failures, but never 5 in a row
	// Omitting the current password while a change is required counts nothing.
	if err := s.ResetPassword(asUser(ruth), pat.ID, "a brand new password"); err != nil {
		t.Fatal(err)
	}
	b := signIn(t, s, "pat.p", "a brand new password")
	for i := 0; i < 6; i++ {
		s.ChangeOwnPassword(ctxPat, b.Token, nil, "short")
	}
	var n int
	s.pool.QueryRow(ctx, `SELECT count(*) FROM sign_in_failures WHERE username='pat.p'`).Scan(&n)
	if n != 0 {
		t.Fatalf("no failures counted without a current password, got %d", n)
	}
}
