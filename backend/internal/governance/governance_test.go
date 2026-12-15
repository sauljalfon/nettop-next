package governance

import (
	"strings"
	"testing"
	"time"

	"nettop.local/backend/internal/identity"
	"nettop.local/backend/internal/planning"
)

var (
	ruth = identity.Actor{ID: "u-ruth", Username: "ruth.k", DisplayName: "Ruth Katz"}
	dan  = identity.Actor{ID: "u-dan", Username: "dan.l", DisplayName: "Dan Levi"}
)

// plan builds a draft of one change in the given state, owned by Ruth unless ownerless.
func plan(state string) planning.Plan {
	p := planning.Plan{ID: "plan-1", Name: "Expansion", BaseRevision: "r1", Revision: "3",
		Removals: planning.Removals{Equipment: []string{"sw-1"}}}
	owner := &planning.UserRef{ID: ruth.ID, DisplayName: ruth.DisplayName}
	now := time.Now()
	switch state {
	case "plain":
		p.CreatedBy = owner
	case "requested":
		p.CreatedBy, p.RequestedBy = owner, owner
		p.Approval = &planning.Approval{State: planning.ApprovalRequested, RequestedAt: &now}
	case "sent_back":
		p.CreatedBy, p.RequestedBy = owner, owner
		p.Approval = &planning.Approval{State: planning.ApprovalSentBack, SentBackBy: &planning.UserRef{ID: "u-eli", DisplayName: "Eli"}, SentBackAt: &now, SentBackNote: "Fix it"}
	case "ownerless":
	case "recorded":
		p.CreatedBy = owner
		p.Status = "recorded"
	}
	return p
}

type check struct {
	name string
	fn   func(identity.Actor, planning.Plan) *Refusal
}

var checks = []check{
	{"edit", CanEdit}, {"rebase", CanRebase}, {"request", CanRequest}, {"withdraw", CanWithdraw},
	{"sendBack", CanSendBack}, {"record", CanRecord}, {"delete", CanDelete},
}

// The codes of the seven checks in the order of `checks`, "ok" for allowed.
func TestDraftRules(t *testing.T) {
	const (
		allRole     = "role role role role role role role"
		plannerRec  = "recorded recorded recorded recorded role role recorded"
		editorRec   = "recorded recorded recorded recorded recorded recorded recorded"
		plannerOwnP = "ok ok ok not_requested role role ok"
		plannerOthP = "ok ok draft_owner not_requested role role ok"
		editorOwnP  = "ok ok ok not_requested not_requested ok ok"
		editorOthP  = "ok ok draft_owner not_requested not_requested record_not_requested ok"
	)
	rows := []struct {
		role  identity.Role
		owner bool
		state string
		want  string
	}{
		// Viewers do nothing beyond reading, whatever the draft.
		{identity.Viewer, true, "plain", allRole},
		{identity.Viewer, false, "plain", allRole},
		{identity.Viewer, true, "requested", allRole},
		{identity.Viewer, false, "requested", allRole},
		{identity.Viewer, true, "sent_back", allRole},
		{identity.Viewer, false, "sent_back", allRole},
		{identity.Viewer, false, "ownerless", allRole},
		{identity.Viewer, true, "recorded", allRole},
		{identity.Viewer, false, "recorded", allRole},

		{identity.Planner, true, "plain", plannerOwnP},
		{identity.Planner, false, "plain", plannerOthP},
		{identity.Planner, true, "requested", "ok ok already_requested ok role role ok"},
		{identity.Planner, false, "requested", "draft_waiting draft_waiting draft_owner draft_owner role role draft_waiting"},
		{identity.Planner, true, "sent_back", plannerOwnP},
		{identity.Planner, false, "sent_back", plannerOthP},
		{identity.Planner, false, "ownerless", plannerOwnP}, // answer 3
		{identity.Planner, true, "recorded", plannerRec},
		{identity.Planner, false, "recorded", plannerRec},
	}
	for _, role := range []identity.Role{identity.Editor, identity.Admin} {
		rows = append(rows, []struct {
			role  identity.Role
			owner bool
			state string
			want  string
		}{
			{role, true, "plain", editorOwnP},
			{role, false, "plain", editorOthP},
			{role, true, "requested", "ok ok already_requested ok ok ok ok"},
			// Answer 4: Update draft is allowed; an Editor sends back, never edits.
			{role, false, "requested", "draft_waiting ok draft_owner draft_owner ok ok draft_waiting"},
			{role, true, "sent_back", editorOwnP},
			{role, false, "sent_back", editorOthP},
			{role, false, "ownerless", editorOwnP}, // answer 3: records it directly
			{role, true, "recorded", editorRec},
			{role, false, "recorded", editorRec},
		}...)
	}
	for _, r := range rows {
		actor := dan
		if r.owner {
			actor = ruth
		}
		actor.Role = r.role
		p := plan(r.state)
		want := strings.Fields(r.want)
		var got []string
		for _, c := range checks {
			if ref := c.fn(actor, p); ref == nil {
				got = append(got, "ok")
			} else {
				got = append(got, ref.Code)
			}
		}
		if strings.Join(got, " ") != strings.Join(want, " ") {
			t.Errorf("%s owner=%v %s:\n got %v\nwant %v", r.role, r.owner, r.state, got, want)
		}
		// For matches the single checks (its reason: TestForReason).
		a := For(actor, p)
		allowed := []bool{a.Edit, a.Rebase, a.Request, a.Withdraw, a.SendBack, a.Record, a.Delete}
		for i, code := range got {
			if allowed[i] != (code == "ok") {
				t.Errorf("%s owner=%v %s: For.%s = %v, check %s", r.role, r.owner, r.state, checks[i].name, allowed[i], code)
			}
			// Each off action has its own refusal; an allowed one has none.
			ref, has := a.Refusals[checks[i].name]
			if has != (code != "ok") || (has && ref.Code != code) {
				t.Errorf("%s owner=%v %s: Refusals[%s] = %+v, check %s", r.role, r.owner, r.state, checks[i].name, ref, code)
			}
		}
	}
}

// For's one reason is the refusal of the action that matters most to the
// actor: for a Viewer or a Planner, editing and then requesting approval; for
// an Editor, recording first, then editing and requesting. Withdraw and Send
// back being off on a plain draft needs no explaining, so they never give it.
func TestForReason(t *testing.T) {
	for _, c := range []struct {
		role  identity.Role
		owner bool
		state string
		want  string
	}{
		{identity.Viewer, false, "plain", "role"},
		{identity.Viewer, true, "requested", "role"},
		{identity.Viewer, false, "recorded", "role"},
		{identity.Planner, true, "plain", ""},
		{identity.Planner, false, "plain", "draft_owner"},
		{identity.Planner, true, "requested", "already_requested"},
		{identity.Planner, false, "requested", "draft_waiting"},
		{identity.Planner, true, "sent_back", ""},
		{identity.Planner, false, "sent_back", "draft_owner"},
		{identity.Planner, false, "ownerless", ""},
		{identity.Planner, true, "recorded", "recorded"},
		{identity.Editor, true, "plain", ""},
		{identity.Editor, false, "plain", "record_not_requested"},
		{identity.Editor, true, "requested", "already_requested"},
		{identity.Editor, false, "requested", "draft_waiting"},
		{identity.Editor, false, "sent_back", "record_not_requested"},
		{identity.Editor, false, "ownerless", ""},
		{identity.Admin, false, "plain", "record_not_requested"},
		{identity.Admin, false, "recorded", "recorded"},
	} {
		actor := dan
		if c.owner {
			actor = ruth
		}
		actor.Role = c.role
		if got := For(actor, plan(c.state)).Reason; got != c.want {
			t.Errorf("%s owner=%v %s: reason %q, want %q", c.role, c.owner, c.state, got, c.want)
		}
	}
	// An empty draft of one's own: Request approval is off because it is empty.
	empty := planning.Plan{CreatedBy: &planning.UserRef{ID: ruth.ID, DisplayName: ruth.DisplayName}}
	if got := For(withRole(ruth, identity.Planner), empty).Reason; got != "draft_empty" {
		t.Errorf("empty draft: %q", got)
	}
}

// Answer 2B: an Editor takes over a draft whose owner was deactivated or is
// no longer a Planner; never an ownerless one, nor one whose owner can still
// work on it.
func TestTakeOver(t *testing.T) {
	lapsed := func(state string) planning.Plan { p := plan(state); p.OwnerLapsed = true; return p }
	ed := withRole(dan, identity.Editor)
	for _, c := range []struct {
		name  string
		actor identity.Actor
		p     planning.Plan
		want  string
	}{
		{"editor, lapsed owner, plain", ed, lapsed("plain"), "ok"},
		{"editor, lapsed owner, requested", ed, lapsed("requested"), "ok"},
		{"admin, lapsed owner, sent back", withRole(dan, identity.Admin), lapsed("sent_back"), "ok"},
		{"editor, active owner", ed, plan("plain"), "owner_active"},
		{"editor, ownerless", ed, plan("ownerless"), "no_owner"},
		{"planner, lapsed owner", withRole(dan, identity.Planner), lapsed("plain"), "role"},
		{"editor, recorded", ed, lapsed("recorded"), "recorded"},
		{"server command", identity.ServerCommand, lapsed("plain"), "role"},
		{"zero actor (a guest)", identity.Actor{}, lapsed("plain"), "guest"},
	} {
		got := "ok"
		if r := CanTakeOver(c.actor, c.p); r != nil {
			got = r.Code
		}
		if got != c.want {
			t.Errorf("%s: %s, want %s", c.name, got, c.want)
		}
		if a := For(c.actor, c.p); a.TakeOver != (got == "ok") {
			t.Errorf("%s: For.TakeOver = %v", c.name, a.TakeOver)
		}
	}
	r := CanTakeOver(ed, plan("plain"))
	if r == nil || r.Status != 409 || r.Fields["owner"] != "Ruth Katz" ||
		r.Message != "Ruth Katz can still work on this draft." {
		t.Errorf("owner_active: %+v", r)
	}
	r = CanTakeOver(ed, plan("ownerless"))
	if r == nil || r.Status != 409 || r.Message != "This draft has no owner. Any Planner can request approval of it." {
		t.Errorf("no_owner: %+v", r)
	}
}

func TestRefusalWords(t *testing.T) {
	other := dan
	other.Role = identity.Planner
	cases := []struct {
		ref    *Refusal
		status int
		code   string
		msg    string
		fields map[string]string
	}{
		{CanEdit(other, plan("requested")), 403, "draft_waiting", "Ruth Katz's draft waits for approval. Only Ruth Katz can change it now.", map[string]string{"owner": "Ruth Katz"}},
		{CanRequest(other, plan("plain")), 403, "draft_owner", "Ruth Katz's draft. Only its owner requests approval.", map[string]string{"owner": "Ruth Katz"}},
		{CanSendBack(other, plan("requested")), 403, "role", "Only Editors and Admins record plans as installed.", map[string]string{"need": "editor"}},
		{CanEdit(identity.Actor{ID: "u-vic", DisplayName: "Vic", Role: identity.Viewer}, plan("plain")), 403, "role", "Viewers can look and trace; ask an Admin for Planner access.", map[string]string{"need": "planner"}},
		{CanRecord(identity.Actor{ID: "u-eli", DisplayName: "Eli", Role: identity.Editor}, plan("plain")), 403, "record_not_requested", "Only a requested draft, or your own, can be recorded.", nil},
		{CanWithdraw(withRole(ruth, identity.Planner), plan("plain")), 409, "not_requested", "This draft is not waiting for approval.", nil},
		{CanRequest(withRole(ruth, identity.Planner), plan("requested")), 409, "already_requested", "This draft already waits for approval.", nil},
		{CanRequest(withRole(ruth, identity.Planner), planning.Plan{CreatedBy: &planning.UserRef{ID: ruth.ID, DisplayName: ruth.DisplayName}}), 422, "draft_empty", "This draft has no changes.", nil},
		{Stale(), 409, "draft_stale", "Installed changed since this draft; update the draft first.", nil},
		{NoteRequired(), 422, "note_required", "Say what needs to change.", nil},
	}
	for _, c := range cases {
		if c.ref == nil {
			t.Errorf("%s: allowed", c.code)
			continue
		}
		if c.ref.Status != c.status || c.ref.Code != c.code || c.ref.Message != c.msg || c.ref.Error() != c.msg {
			t.Errorf("got %+v, want %d %s %q", c.ref, c.status, c.code, c.msg)
		}
		if len(c.ref.Fields) != len(c.fields) {
			t.Errorf("%s fields %v, want %v", c.code, c.ref.Fields, c.fields)
		}
		for k, v := range c.fields {
			if c.ref.Fields[k] != v {
				t.Errorf("%s fields %v, want %v", c.code, c.ref.Fields, c.fields)
			}
		}
	}
}

// The server command (cmd/db, tests) is not bound by roles, owns nothing, and
// cannot take part in approval, which needs an account.
func TestServerCommand(t *testing.T) {
	sc := identity.ServerCommand
	if r := CanEdit(sc, plan("plain")); r != nil {
		t.Errorf("edit plain: %v", r)
	}
	if r := CanRecord(sc, plan("ownerless")); r != nil {
		t.Errorf("record ownerless: %v", r)
	}
	if r := CanEdit(sc, plan("requested")); r == nil || r.Code != "draft_waiting" {
		t.Errorf("edit requested: %v", r)
	}
	for _, c := range []check{{"request", CanRequest}, {"withdraw", CanWithdraw}, {"sendBack", CanSendBack}} {
		if r := c.fn(sc, plan("ownerless")); r == nil {
			t.Errorf("%s: allowed for the server command", c.name)
		}
	}
	// Its edges as they are today: it records and updates a requested draft
	// but does not edit or delete it; it records no plain draft with an owner.
	for _, c := range []struct {
		name, state, want string
		fn                func(identity.Actor, planning.Plan) *Refusal
	}{
		{"record requested", "requested", "ok", CanRecord},
		{"record owned plain", "plain", "record_not_requested", CanRecord},
		{"record sent back", "sent_back", "record_not_requested", CanRecord},
		{"rebase requested", "requested", "ok", CanRebase},
		{"rebase plain", "plain", "ok", CanRebase},
		{"edit sent back", "sent_back", "ok", CanEdit},
		{"delete plain", "plain", "ok", CanDelete},
		{"delete ownerless", "ownerless", "ok", CanDelete},
		{"delete requested", "requested", "draft_waiting", CanDelete},
		{"edit recorded", "recorded", "recorded", CanEdit},
	} {
		got := "ok"
		if r := c.fn(sc, plan(c.state)); r != nil {
			got = r.Code
		}
		if got != c.want {
			t.Errorf("server command, %s: %s, want %s", c.name, got, c.want)
		}
	}
	// An unknown role is never allowed anything.
	if r := CanEdit(identity.Actor{ID: "u-x", Role: "boss"}, plan("plain")); r == nil || r.Code != "role" {
		t.Errorf("unknown role: %v", r)
	}
}

// Only identity.ServerCommand itself is the server command: an actor with no
// ID but anything else (a zero Actor, a role, another name) is refused
// everything, as a guest (code guest), so a session bug cannot fail open.
func TestEmptyIDIsNotTheServerCommand(t *testing.T) {
	for _, a := range []identity.Actor{
		{},
		{Role: identity.Admin},
		{DisplayName: "Server command", Role: identity.Admin},
		{Username: "ruth.k", DisplayName: "Ruth Katz", Role: identity.Editor},
	} {
		for _, state := range []string{"plain", "ownerless", "requested", "sent_back"} {
			for _, c := range checks {
				if r := c.fn(a, plan(state)); r == nil || r.Code != "guest" || r.Status != 401 || r.Message != "Sign in to change this." {
					t.Errorf("%+v, %s, %s: %v", a, state, c.name, r)
				}
			}
		}
		if got := For(a, plan("ownerless")); got.Edit || got.Rebase || got.Record || got.Delete || got.Reason != "guest" {
			t.Errorf("For %+v: %+v", a, got)
		}
	}
}

func withRole(a identity.Actor, r identity.Role) identity.Actor { a.Role = r; return a }
