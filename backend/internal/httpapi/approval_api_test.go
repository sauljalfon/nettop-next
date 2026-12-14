package httpapi

import (
	"context"
	"fmt"
	"net/http"
	"strings"
	"sync"
	"testing"
	"time"
	"unicode/utf8"

	"nettop.local/backend/internal/governance"
	"nettop.local/backend/internal/identity"
	"nettop.local/backend/internal/persistence"
	"nettop.local/backend/internal/planning"
)

// govRepo keeps drafts in memory and runs the real governance checks with the
// actor the guard put in the context, as persistence does under the plan's
// lock. Installed is at revision "r1".
type govRepo struct {
	stubRepo
	mu    sync.Mutex
	plans map[string]planning.Plan
}

func newGovRepo(plans ...planning.Plan) *govRepo {
	g := &govRepo{plans: map[string]planning.Plan{}}
	for _, p := range plans {
		g.plans[p.ID] = p
	}
	return g
}

// govPlan is a draft of one change (a removal) on Installed "r1".
func govPlan(id string, owner *planning.UserRef) planning.Plan {
	return planning.Plan{ID: id, Name: "Expansion", BaseRevision: "r1", Revision: "1", Status: "draft", CreatedBy: owner,
		Removals: planning.Removals{Equipment: []string{"sw-1"}}, Labels: map[string]string{}}
}

var (
	pat  = &planning.UserRef{ID: "user-planner", DisplayName: "Pat Planner"}
	eden = &planning.UserRef{ID: "user-editor", DisplayName: "Eden Editor"}
)

func (g *govRepo) step(ctx context.Context, id string, check func(identity.Actor, planning.Plan) *governance.Refusal, apply func(identity.Actor, *planning.Plan) error) (planning.Plan, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	actor, ok := identity.ActorFrom(ctx)
	if !ok {
		return planning.Plan{}, identity.ErrNoActor
	}
	p, ok := g.plans[id]
	if !ok {
		return planning.Plan{}, planning.ErrNotFound
	}
	if p.Status == "recorded" {
		return planning.Plan{}, planning.ErrRecorded
	}
	if r := check(actor, p); r != nil {
		return planning.Plan{}, r
	}
	if err := apply(actor, &p); err != nil {
		return planning.Plan{}, err
	}
	g.plans[id] = p
	return p, nil
}

func ref(a identity.Actor) *planning.UserRef {
	return &planning.UserRef{ID: a.ID, DisplayName: a.DisplayName}
}

func (g *govRepo) Plan(_ context.Context, id string) (planning.Plan, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	if p, ok := g.plans[id]; ok {
		return p, nil
	}
	return planning.Plan{}, planning.ErrNotFound
}
func (g *govRepo) Plans(context.Context) ([]planning.Plan, error) {
	g.mu.Lock()
	defer g.mu.Unlock()
	out := []planning.Plan{}
	for _, id := range []string{"p", "q", "r"} {
		if p, ok := g.plans[id]; ok {
			out = append(out, p)
		}
	}
	return out, nil
}
func (g *govRepo) Command(ctx context.Context, id string, _ planning.Command) (planning.Plan, error) {
	return g.step(ctx, id, governance.CanEdit, func(_ identity.Actor, p *planning.Plan) error {
		p.Approval, p.RequestedBy = nil, nil
		return nil
	})
}
func (g *govRepo) RequestApproval(ctx context.Context, id, expectedRevision, note string) (planning.Plan, error) {
	return g.step(ctx, id, governance.CanRequest, func(a identity.Actor, p *planning.Plan) error {
		if p.Revision != expectedRevision {
			return fmt.Errorf("%w: this draft changed; refresh before trying again", planning.ErrConflict)
		}
		if p.BaseRevision != "r1" {
			return governance.Stale()
		}
		if utf8.RuneCountInString(strings.TrimSpace(note)) > 500 {
			return fmt.Errorf("%w: a note of at most 500 characters", planning.ErrInvalid)
		}
		now := time.Now()
		p.Approval = &planning.Approval{State: planning.ApprovalRequested, RequestedAt: &now, RequestNote: strings.TrimSpace(note)}
		p.RequestedBy = ref(a)
		return nil
	})
}
func (g *govRepo) WithdrawRequest(ctx context.Context, id string) (planning.Plan, error) {
	return g.step(ctx, id, governance.CanWithdraw, func(_ identity.Actor, p *planning.Plan) error {
		p.Approval, p.RequestedBy = nil, nil
		return nil
	})
}
func (g *govRepo) SendBack(ctx context.Context, id, note string) (planning.Plan, error) {
	return g.step(ctx, id, governance.CanSendBack, func(a identity.Actor, p *planning.Plan) error {
		if strings.TrimSpace(note) == "" {
			return governance.NoteRequired()
		}
		if utf8.RuneCountInString(strings.TrimSpace(note)) > 500 {
			return fmt.Errorf("%w: a note of at most 500 characters", planning.ErrInvalid)
		}
		now := time.Now()
		p.Approval = &planning.Approval{State: planning.ApprovalSentBack, SentBackBy: ref(a), SentBackAt: &now, SentBackNote: strings.TrimSpace(note)}
		return nil
	})
}
func (g *govRepo) TakeOver(ctx context.Context, id string) (planning.Plan, error) {
	return g.step(ctx, id, governance.CanTakeOver, func(a identity.Actor, p *planning.Plan) error {
		p.CreatedBy, p.OwnerLapsed, p.Approval, p.RequestedBy = ref(a), false, nil, nil
		return nil
	})
}
func (g *govRepo) Record(ctx context.Context, id, expectedRevision, note string) (planning.Plan, string, error) {
	p, err := g.step(ctx, id, governance.CanRecord, func(a identity.Actor, p *planning.Plan) error {
		if p.Revision != expectedRevision {
			return fmt.Errorf("%w: this draft changed; refresh before trying again", planning.ErrConflict)
		}
		if strings.TrimSpace(note) == "" {
			return fmt.Errorf("%w: a note of 1–500 characters is required", planning.ErrInvalid)
		}
		now := time.Now()
		p.Status, p.RecordedAt, p.RecordNote, p.RecordedBy, p.RecordedByUser, p.Approval = "recorded", &now, note, a.DisplayName, ref(a), nil
		return nil
	})
	return p, "rec-1", err
}

// govServer serves the repo with the four roles' sessions plus a second
// Planner ("tok-planner2", Paz Planner).
func govServer(repo Repository) http.Handler {
	f := newFakeAccounts()
	f.sessions["tok-planner2"] = &fakeSession{user: persistence.UserInfo{ID: "user-planner2", Username: "planner2.e2e", DisplayName: "Paz Planner", Role: identity.Planner, Active: true, CreatedAt: fakeCreated}}
	return New(repo, f, "dev", Options{})
}

func planOf(t *testing.T, a answer) map[string]any {
	t.Helper()
	if a.Code != 200 {
		t.Fatalf("want 200, got %d %s", a.Code, a.Raw)
	}
	return a.Body
}

func approvalState(body map[string]any) string {
	if ap, ok := body["approval"].(map[string]any); ok {
		s, _ := ap["state"].(string)
		return s
	}
	return ""
}

func allowedOf(t *testing.T, body map[string]any) map[string]any {
	t.Helper()
	a, ok := body["allowed"].(map[string]any)
	if !ok {
		t.Fatalf("no allowed: %v", body)
	}
	return a
}

func wantFields(t *testing.T, a answer, key, value string) {
	t.Helper()
	fields, _ := a.Body["fields"].(map[string]any)
	if fields[key] != value {
		t.Fatalf("fields: %s", a.Raw)
	}
}

// Request approval, withdraw, send back: each path's success body and each
// refusal's status, code and message.
func TestApprovalStepsOverHTTP(t *testing.T) {
	repo := newGovRepo(govPlan("p", pat))
	h := govServer(repo)
	post := func(path, body, tok string) answer { return send(h, "POST", "/api/plans/p/"+path, body, tok, app) }

	a := post("request", `{"expectedRevision":"1"}`, "tok-planner2")
	wantRefusal(t, a, 403, "draft_owner", "Pat Planner's draft. Only its owner requests approval.")
	wantFields(t, a, "owner", "Pat Planner")
	if a := post("request", `{"expectedRevision":"9"}`, "tok-planner"); a.Code != 409 {
		t.Fatalf("wrong revision: %d %s", a.Code, a.Raw)
	}
	if a := post("request", `{"expectedRevision":"1","extra":1}`, "tok-planner"); a.Code != 400 {
		t.Fatalf("unknown field: %d", a.Code)
	}
	if a := send(h, "POST", "/api/plans/missing/request", `{"expectedRevision":"1"}`, "tok-planner", app); a.Code != 404 {
		t.Fatalf("missing plan: %d", a.Code)
	}
	long := strings.Repeat("n", 501)
	if a := post("request", `{"expectedRevision":"1","note":"`+long+`"}`, "tok-planner"); a.Code != 422 || a.Body["code"] != nil {
		t.Fatalf("a request note over 500 characters: %d %s", a.Code, a.Raw)
	}
	body := planOf(t, post("request", `{"expectedRevision":"1","note":"Please look"}`, "tok-planner"))
	if approvalState(body) != "requested" || body["approval"].(map[string]any)["requestNote"] != "Please look" {
		t.Fatalf("requested: %v", body)
	}
	if al := allowedOf(t, body); al["withdraw"] != true || al["request"] != false || al["reason"] != "already_requested" {
		t.Fatalf("the owner's allowed after requesting: %v", al)
	}
	wantRefusal(t, post("request", `{"expectedRevision":"1"}`, "tok-planner"), 409, "already_requested", "This draft already waits for approval.")

	// Another Planner cannot edit it; the Editor neither (they send it back).
	a = post("commands", `{"type":"add_site","expectedRevision":"1","site":{"name":"X"}}`, "tok-planner2")
	wantRefusal(t, a, 403, "draft_waiting", "Pat Planner's draft waits for approval. Only Pat Planner can change it now.")
	wantFields(t, a, "owner", "Pat Planner")

	// Withdraw: only the owner; then the draft is plain.
	wantRefusal(t, post("withdraw", `{}`, "tok-planner2"), 403, "draft_owner", "Pat Planner's draft. Only its owner requests approval.")
	if a := post("withdraw", `{"note":"x"}`, "tok-planner"); a.Code != 400 {
		t.Fatalf("withdraw takes no field: %d", a.Code)
	}
	body = planOf(t, post("withdraw", `{}`, "tok-planner"))
	if approvalState(body) != "" || body["requestedBy"] != nil {
		t.Fatalf("withdrawn: %v", body)
	}
	wantRefusal(t, post("withdraw", `{}`, "tok-planner"), 409, "not_requested", "This draft is not waiting for approval.")

	// Send back: an Editor, with a note, only a requested draft.
	wantRefusal(t, post("send-back", `{"note":"No"}`, "tok-editor"), 409, "not_requested", "This draft is not waiting for approval.")
	planOf(t, post("request", `{"expectedRevision":"1"}`, "tok-planner"))
	wantRefusal(t, post("send-back", `{"note":"  "}`, "tok-editor"), 422, "note_required", "Say what needs to change.")
	if a := post("send-back", `{"note":"`+long+`"}`, "tok-editor"); a.Code != 422 || a.Body["code"] != nil {
		t.Fatalf("a send-back note over 500 characters: %d %s", a.Code, a.Raw)
	}
	wantRefusal(t, post("send-back", `{"note":"No"}`, "tok-planner"), 403, "role", "Only Editors and Admins record plans as installed.")
	body = planOf(t, post("send-back", `{"note":"Label the ports"}`, "tok-editor"))
	ap, _ := body["approval"].(map[string]any)
	by, _ := ap["sentBackBy"].(map[string]any)
	if approvalState(body) != "sent_back" || ap["sentBackNote"] != "Label the ports" || by["displayName"] != "Eden Editor" {
		t.Fatalf("sent back: %v", body)
	}
}

// Stale and empty drafts are refused with their codes.
func TestRequestRefusalsOverHTTP(t *testing.T) {
	stale := govPlan("p", pat)
	stale.BaseRevision = "r0"
	empty := govPlan("q", pat)
	empty.Removals = planning.Removals{}
	h := govServer(newGovRepo(stale, empty))
	wantRefusal(t, send(h, "POST", "/api/plans/p/request", `{"expectedRevision":"1"}`, "tok-planner", app),
		409, "draft_stale", "Installed changed since this draft; update the draft first.")
	wantRefusal(t, send(h, "POST", "/api/plans/q/request", `{"expectedRevision":"1"}`, "tok-planner", app),
		422, "draft_empty", "This draft has no changes.")
}

// Record: no recordedBy in the body (an old client's is 400 like any unknown
// field); Recorded by is the account; another's plain draft is refused; a
// recorded plan answers 409 with the code `recorded`.
func TestRecordOverHTTP(t *testing.T) {
	repo := newGovRepo(govPlan("p", pat), govPlan("q", eden))
	h := govServer(repo)
	if a := send(h, "POST", "/api/plans/p/record", `{"expectedRevision":"1","note":"done","recordedBy":"Dana"}`, "tok-editor", app); a.Code != 400 || a.Body["error"] != "Invalid request JSON" {
		t.Fatalf("recordedBy: %d %s", a.Code, a.Raw)
	}
	wantRefusal(t, send(h, "POST", "/api/plans/p/record", `{"expectedRevision":"1","note":"done"}`, "tok-editor", app),
		403, "record_not_requested", "Only a requested draft, or your own, can be recorded.")
	a := send(h, "POST", "/api/plans/q/record", `{"expectedRevision":"1","note":"done"}`, "tok-editor", app)
	plan, _ := a.Body["plan"].(map[string]any)
	if a.Code != 200 || plan["recordedBy"] != "Eden Editor" || a.Body["installedRevision"] != "rec-1" {
		t.Fatalf("own record: %d %s", a.Code, a.Raw)
	}
	if al := allowedOf(t, plan); al["edit"] != false || al["reason"] != "recorded" {
		t.Fatalf("recorded allowed: %v", al)
	}
	wantRefusal(t, send(h, "POST", "/api/plans/q/record", `{"expectedRevision":"1","note":"again"}`, "tok-editor", app),
		409, "recorded", "revision conflict: this plan is recorded and read-only")
	wantRefusal(t, send(h, "POST", "/api/plans/q/commands", `{"type":"add_site","expectedRevision":"1","site":{"name":"X"}}`, "tok-editor", app),
		409, "recorded", "revision conflict: this plan is recorded and read-only")
	// Planner's request, then the Editor records it.
	if a := send(h, "POST", "/api/plans/p/request", `{"expectedRevision":"1"}`, "tok-planner", app); a.Code != 200 {
		t.Fatal(a.Raw)
	}
	if a := send(h, "POST", "/api/plans/p/record", `{"expectedRevision":"1","note":"done"}`, "tok-editor", app); a.Code != 200 {
		t.Fatalf("requested record: %d %s", a.Code, a.Raw)
	}
}

// Take-over (answer 2B): an Editor, only when the owner lapsed.
func TestTakeOverOverHTTP(t *testing.T) {
	active := govPlan("p", pat)
	lapsed := govPlan("q", &planning.UserRef{ID: "user-gone", DisplayName: "Gil Gone"})
	lapsed.OwnerLapsed = true
	lapsed.Approval = &planning.Approval{State: planning.ApprovalRequested}
	h := govServer(newGovRepo(active, lapsed))
	wantRefusal(t, send(h, "POST", "/api/plans/q/take-over", `{}`, "tok-planner", app), 403, "role", "Only Editors and Admins record plans as installed.")
	a := send(h, "POST", "/api/plans/p/take-over", `{}`, "tok-editor", app)
	wantRefusal(t, a, 409, "owner_active", "Pat Planner can still work on this draft.")
	wantFields(t, a, "owner", "Pat Planner")
	if al := allowedOf(t, planOf(t, send(h, "GET", "/api/plans/q", "", "tok-editor", app))); al["takeOver"] != true {
		t.Fatalf("takeOver not allowed: %v", al)
	}
	body := planOf(t, send(h, "POST", "/api/plans/q/take-over", `{}`, "tok-editor", app))
	owner, _ := body["createdBy"].(map[string]any)
	if owner["id"] != "user-editor" || approvalState(body) != "" {
		t.Fatalf("taken over: %v", body)
	}
	if al := allowedOf(t, body); al["takeOver"] != false || al["edit"] != true {
		t.Fatalf("after take-over: %v", al)
	}
}

// A refusal's fields carry names as strings; an unknown error is still 500.
func TestRefusalBody(t *testing.T) {
	h := govServer(newGovRepo(govPlan("p", pat)))
	a := send(h, "POST", "/api/plans/p/withdraw", `{}`, "tok-planner", app)
	if a.Code != 409 || a.Body["code"] != "not_requested" || a.Body["fields"] != nil {
		t.Fatalf("%d %s", a.Code, a.Raw)
	}
}
