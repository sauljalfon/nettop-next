package persistence

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"reflect"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"nettop.local/backend/internal/fixes"
	"nettop.local/backend/internal/governance"
	"nettop.local/backend/internal/identity"
	"nettop.local/backend/internal/planning"
	"nettop.local/backend/internal/topology"
)

var userSeq atomic.Int64

// asUser creates an account with the role in the test's schema and returns a
// context carrying it as the actor. The display name is the optional name, or
// one made from the role.
func asUser(t *testing.T, s *Store, role identity.Role, name ...string) (context.Context, identity.Actor) {
	t.Helper()
	n := userSeq.Add(1)
	a := identity.Actor{ID: fmt.Sprintf("u-%s-%d", role, n), Username: fmt.Sprintf("%s.%d", role, n), DisplayName: fmt.Sprintf("%s %d", role.Label(), n), Role: role}
	if len(name) > 0 {
		a.DisplayName = name[0]
	}
	if _, err := s.pool.Exec(context.Background(), `INSERT INTO users(id,username,display_name,role,password_hash) VALUES ($1,$2,$3,$4,'x')`, a.ID, a.Username, a.DisplayName, string(a.Role)); err != nil {
		t.Fatal(err)
	}
	return identity.WithActor(context.Background(), a), a
}

// serverCtx is the context of tests about something else: the server command.
func serverCtx() context.Context {
	return identity.WithActor(context.Background(), identity.ServerCommand)
}

// own makes the actor the owner of a seeded draft.
func own(t *testing.T, s *Store, planID string, a identity.Actor) {
	t.Helper()
	if _, err := s.pool.Exec(context.Background(), `UPDATE plans SET created_by=$2 WHERE id=$1`, planID, a.ID); err != nil {
		t.Fatal(err)
	}
}

type auditRow struct {
	Actor, Kind, Action, ObjectKind, ObjectID, Label string
	Details                                          map[string]any
}

func auditRows(t *testing.T, s *Store) []auditRow {
	t.Helper()
	rows, err := s.pool.Query(context.Background(), `SELECT coalesce(actor_id,''),kind,action,object_kind,object_id,object_label,details FROM audit_log ORDER BY id`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	out := []auditRow{}
	for rows.Next() {
		var r auditRow
		var body []byte
		if err = rows.Scan(&r.Actor, &r.Kind, &r.Action, &r.ObjectKind, &r.ObjectID, &r.Label, &body); err != nil {
			t.Fatal(err)
		}
		if err = json.Unmarshal(body, &r.Details); err != nil {
			t.Fatal(err)
		}
		out = append(out, r)
	}
	return out
}

func wantRefusal(t *testing.T, err error, code string) {
	t.Helper()
	var r *governance.Refusal
	if !errors.As(err, &r) || r.Code != code {
		t.Fatalf("want refusal %s, got %v", code, err)
	}
}

func addSite(name, revision string) planning.Command {
	return planning.Command{Type: "add_site", ExpectedRevision: revision, Site: &planning.SiteInput{Name: name}}
}

// AP-01: a Planner requests approval of her draft; the request is for the
// revision she saw, and an empty, stale or another's draft is refused.
func TestAP01RequestApproval(t *testing.T) {
	s, _ := seeded(t, expansionDraft(), otherDraft())
	ruthCtx, ruth := asUser(t, s, identity.Planner, "Ruth Katz")
	danCtx, _ := asUser(t, s, identity.Planner, "Dan Levi")
	own(t, s, "expansion", ruth)

	if _, err := s.RequestApproval(ruthCtx, "expansion", "7", ""); !errors.Is(err, planning.ErrConflict) {
		t.Fatalf("wrong revision: %v", err)
	}
	_, err := s.RequestApproval(danCtx, "expansion", "1", "")
	wantRefusal(t, err, "draft_owner")
	if r := (*governance.Refusal)(nil); errors.As(err, &r) && r.Fields["owner"] != "Ruth Katz" {
		t.Fatalf("owner field: %v", r.Fields)
	}
	empty, err := s.CreatePlan(ruthCtx, "Empty", "acceptance-1")
	if err != nil {
		t.Fatal(err)
	}
	if empty.CreatedBy == nil || empty.CreatedBy.ID != ruth.ID || empty.CreatedBy.DisplayName != "Ruth Katz" {
		t.Fatalf("created by: %+v", empty.CreatedBy)
	}
	_, err = s.RequestApproval(ruthCtx, empty.ID, empty.Revision, "")
	wantRefusal(t, err, "draft_empty")

	p, err := s.RequestApproval(ruthCtx, "expansion", "1", "  Please look  ")
	if err != nil {
		t.Fatal(err)
	}
	if p.Approval == nil || p.Approval.State != "requested" || p.Approval.RequestNote != "Please look" || p.Approval.RequestedAt == nil ||
		p.RequestedBy == nil || p.RequestedBy.ID != ruth.ID || p.Revision != "1" {
		t.Fatalf("requested plan: %+v %+v", p.Approval, p.RequestedBy)
	}
	_, err = s.RequestApproval(ruthCtx, "expansion", "1", "")
	wantRefusal(t, err, "already_requested")
	audit := auditRows(t, s)
	if len(audit) != 1 || audit[0].Actor != ruth.ID || audit[0].Kind != "approval" || audit[0].Action != "request" ||
		audit[0].ObjectID != "expansion" || audit[0].Label != "Expansion" || audit[0].Details["changes"] != float64(2) || audit[0].Details["note"] != "Please look" {
		t.Fatalf("audit: %+v", audit)
	}

	// Stale: Installed moves on (an Editor records the other draft).
	edCtx, _ := asUser(t, s, identity.Editor)
	if _, _, err = s.Record(edCtx, "other", "1", "done"); err != nil {
		t.Fatal(err)
	}
	own(t, s, "expansion", ruth)
	if _, err = s.WithdrawRequest(ruthCtx, "expansion"); err != nil {
		t.Fatal(err)
	}
	_, err = s.RequestApproval(ruthCtx, "expansion", "1", "")
	wantRefusal(t, err, "draft_stale")
}

// AP-02: on a requested draft another Planner's command is refused and changes
// nothing; the owner's command withdraws the request in its own transaction.
func TestAP02EditingARequestedDraft(t *testing.T) {
	s, _ := seeded(t, expansionDraft())
	ruthCtx, ruth := asUser(t, s, identity.Planner, "Ruth Katz")
	danCtx, _ := asUser(t, s, identity.Planner, "Dan Levi")
	edCtx, _ := asUser(t, s, identity.Editor)
	own(t, s, "expansion", ruth)
	if _, err := s.RequestApproval(ruthCtx, "expansion", "1", ""); err != nil {
		t.Fatal(err)
	}
	before, _ := s.Plan(ruthCtx, "expansion")
	for _, ctx := range []context.Context{danCtx, edCtx} {
		_, err := s.Command(ctx, "expansion", addSite("New site", "1"))
		wantRefusal(t, err, "draft_waiting")
		err = s.DeletePlan(ctx, "expansion")
		wantRefusal(t, err, "draft_waiting")
	}
	// A command of the owner that fails leaves the request standing: one
	// refused by the domain before any write, and one that fails at the commit,
	// after the additions update, the withdrawal and its audit row are written
	// (a deferred trigger on audit_log raises then), so the rollback of all
	// three is proved.
	if _, err := s.Command(ruthCtx, "expansion", addSite("", "1")); err == nil {
		t.Fatal("an empty site name should fail")
	}
	bg := context.Background()
	if _, err := s.pool.Exec(bg, `CREATE FUNCTION ap02_fail() RETURNS trigger LANGUAGE plpgsql AS $$
		BEGIN RAISE EXCEPTION 'ap02: forced failure at commit'; END $$;
		CREATE CONSTRAINT TRIGGER ap02_fail AFTER INSERT ON audit_log DEFERRABLE INITIALLY DEFERRED
		FOR EACH ROW EXECUTE FUNCTION ap02_fail()`); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Command(ruthCtx, "expansion", addSite("New site", "1")); err == nil || !strings.Contains(err.Error(), "ap02: forced failure") {
		t.Fatalf("the forced failure at commit: %v", err)
	}
	if _, err := s.pool.Exec(bg, `DROP TRIGGER ap02_fail ON audit_log; DROP FUNCTION ap02_fail()`); err != nil {
		t.Fatal(err)
	}
	if after, _ := s.Plan(ruthCtx, "expansion"); !reflect.DeepEqual(before, after) {
		t.Fatal("a failed command changed the draft")
	}
	if n := len(auditRows(t, s)); n != 1 {
		t.Fatalf("audit rows after refusals and failures: %d", n)
	}
	p, err := s.Command(ruthCtx, "expansion", addSite("New site", "1"))
	if err != nil {
		t.Fatal(err)
	}
	if p.Approval != nil || p.RequestedBy != nil || p.CreatedBy == nil || p.CreatedBy.ID != ruth.ID {
		t.Fatalf("after the owner's edit: %+v %+v %+v", p.Approval, p.RequestedBy, p.CreatedBy)
	}
	if loaded, _ := s.Plan(ruthCtx, "expansion"); loaded.Approval != nil || loaded.RequestedBy != nil {
		t.Fatalf("stored approval: %+v", loaded.Approval)
	}
	audit := auditRows(t, s)
	if len(audit) != 2 || audit[1].Action != "withdraw" || audit[1].Actor != ruth.ID || audit[1].Details["edited"] != true {
		t.Fatalf("audit: %+v", audit)
	}
	// Plain again: any Planner edits it.
	if _, err = s.Command(danCtx, "expansion", addSite("Dan's site", p.Revision)); err != nil {
		t.Fatal(err)
	}
}

// AP-03: an Editor sends a requested draft back with a note; the owner's first
// edit makes it plain (no audit row), and she requests again.
func TestAP03SendBackThenRequestAgain(t *testing.T) {
	s, _ := seeded(t, expansionDraft())
	ruthCtx, ruth := asUser(t, s, identity.Planner, "Ruth Katz")
	edCtx, eli := asUser(t, s, identity.Editor, "Eli Editor")
	own(t, s, "expansion", ruth)
	if _, err := s.RequestApproval(ruthCtx, "expansion", "1", "first"); err != nil {
		t.Fatal(err)
	}
	_, err := s.SendBack(edCtx, "expansion", "   ")
	wantRefusal(t, err, "note_required")
	_, err = s.SendBack(ruthCtx, "expansion", "x")
	wantRefusal(t, err, "role")
	p, err := s.SendBack(edCtx, "expansion", " Cable it to AGG-08 ")
	if err != nil {
		t.Fatal(err)
	}
	if p.Approval == nil || p.Approval.State != "sent_back" || p.Approval.SentBackBy == nil || p.Approval.SentBackBy.ID != eli.ID ||
		p.Approval.SentBackNote != "Cable it to AGG-08" || p.Approval.SentBackAt == nil {
		t.Fatalf("sent back: %+v", p.Approval)
	}
	_, err = s.SendBack(edCtx, "expansion", "again")
	wantRefusal(t, err, "not_requested")
	audit := auditRows(t, s)
	if len(audit) != 2 || audit[1].Action != "send_back" || audit[1].Actor != eli.ID || audit[1].Details["to"] != ruth.ID ||
		audit[1].Details["toName"] != "Ruth Katz" || audit[1].Details["note"] != "Cable it to AGG-08" {
		t.Fatalf("audit: %+v", audit)
	}
	p, err = s.Command(ruthCtx, "expansion", addSite("New site", "1"))
	if err != nil {
		t.Fatal(err)
	}
	if p.Approval != nil {
		t.Fatalf("still %+v", p.Approval)
	}
	if n := len(auditRows(t, s)); n != 2 {
		t.Fatalf("an edit of a sent-back draft wrote an audit row: %d", n)
	}
	if p, err = s.RequestApproval(ruthCtx, "expansion", p.Revision, ""); err != nil || p.Approval.State != "requested" {
		t.Fatalf("request again: %v", err)
	}
}

// AP-03b (owner answer 1B): only the owner's own edit clears a sent-back
// note. Another Planner's edit, an Editor's, or the server command's keeps the
// draft sent back with the Editor's note; the owner's first edit makes it plain.
func TestAP03bOnlyTheOwnersEditClearsASendBack(t *testing.T) {
	s, _ := seeded(t, expansionDraft())
	ruthCtx, ruth := asUser(t, s, identity.Planner, "Ruth Katz")
	paulCtx, _ := asUser(t, s, identity.Planner, "Paul Planner")
	edCtx, eli := asUser(t, s, identity.Editor, "Eli Editor")
	own(t, s, "expansion", ruth)
	if _, err := s.RequestApproval(ruthCtx, "expansion", "1", "first"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.SendBack(edCtx, "expansion", "Cable it to AGG-08"); err != nil {
		t.Fatal(err)
	}
	stillSentBack := func(who string, p planning.Plan) {
		t.Helper()
		for _, q := range []planning.Plan{p, mustPlan(t, s, "expansion")} {
			if q.Approval == nil || q.Approval.State != "sent_back" || q.Approval.SentBackBy == nil || q.Approval.SentBackBy.ID != eli.ID ||
				q.Approval.SentBackNote != "Cable it to AGG-08" || q.Approval.SentBackAt == nil {
				t.Fatalf("after %s's edit: %+v", who, q.Approval)
			}
		}
	}
	rev := "1"
	for i, edit := range []struct {
		who string
		ctx context.Context
	}{{"another Planner", paulCtx}, {"an Editor", edCtx}, {"the server command", serverCtx()}} {
		p, err := s.Command(edit.ctx, "expansion", addSite(fmt.Sprintf("Site %d", i), rev))
		if err != nil {
			t.Fatalf("%s: %v", edit.who, err)
		}
		stillSentBack(edit.who, p)
		rev = p.Revision
	}
	p, err := s.Command(ruthCtx, "expansion", addSite("Ruth's site", rev))
	if err != nil {
		t.Fatal(err)
	}
	if q := mustPlan(t, s, "expansion"); p.Approval != nil || q.Approval != nil {
		t.Fatalf("the owner's edit kept %+v / %+v", p.Approval, q.Approval)
	}
	var note *string
	if err := s.pool.QueryRow(context.Background(), `SELECT send_back_note FROM plans WHERE id='expansion'`).Scan(&note); err != nil || note != nil {
		t.Fatalf("note not cleared: %v %v", note, err)
	}
	if n := len(auditRows(t, s)); n != 2 {
		t.Fatalf("edits of a sent-back draft wrote audit rows: %d", n)
	}
}

// AP-04: an Editor records a requested draft: the account is Recorded by, the
// requester is kept, and one record audit row is written.
func TestAP04RecordARequestedDraft(t *testing.T) {
	s, url := seeded(t, expansionDraft())
	ruthCtx, ruth := asUser(t, s, identity.Planner, "Ruth Katz")
	edCtx, eli := asUser(t, s, identity.Editor, "Eli Editor")
	own(t, s, "expansion", ruth)
	if _, err := s.RequestApproval(ruthCtx, "expansion", "1", ""); err != nil {
		t.Fatal(err)
	}
	_, _, err := s.Record(ruthCtx, "expansion", "1", "done")
	wantRefusal(t, err, "role")
	p, revision, err := s.Record(edCtx, "expansion", "1", "Installed on site")
	if err != nil {
		t.Fatal(err)
	}
	if p.RecordedBy != "Eli Editor" || p.RecordedByUser == nil || p.RecordedByUser.ID != eli.ID ||
		p.RequestedBy == nil || p.RequestedBy.ID != ruth.ID || p.Approval != nil {
		t.Fatalf("recorded: by %q %+v requested %+v approval %+v", p.RecordedBy, p.RecordedByUser, p.RequestedBy, p.Approval)
	}
	if n := countRows(t, url, `SELECT count(*) FROM plans WHERE id='expansion' AND approval IS NULL AND recorded_by='Eli Editor' AND recorded_by_user=$1 AND requested_by=$2`, eli.ID, ruth.ID); n != 1 {
		t.Fatal("stored columns")
	}
	audit := auditRows(t, s)
	last := audit[len(audit)-1]
	if len(audit) != 2 || last.Kind != "record" || last.Action != "record" || last.Actor != eli.ID || last.Details["revision"] != revision ||
		last.Details["requestedBy"] != ruth.ID || last.Details["requestedByName"] != "Ruth Katz" || last.Details["note"] != "Installed on site" {
		t.Fatalf("audit: %+v", audit)
	}
	// History lists it with both accounts.
	plans, err := s.RecordedPlansChanging(edCtx, "edge-18")
	if err != nil || len(plans) != 1 || plans[0].RecordedByUser == nil || plans[0].RequestedBy == nil {
		t.Fatalf("history: %v %+v", err, plans)
	}
}

// AP-05: an Editor records her own unrequested draft, not another's; and the
// server command still records with a typed name.
func TestAP05RecordOwnNotOthers(t *testing.T) {
	s, _ := seeded(t, expansionDraft(), otherDraft())
	edCtx, eli := asUser(t, s, identity.Editor, "Eli Editor")
	_, dan := asUser(t, s, identity.Planner, "Dan Levi")
	own(t, s, "expansion", eli)
	own(t, s, "other", dan)
	_, _, err := s.Record(edCtx, "other", "1", "done")
	wantRefusal(t, err, "record_not_requested")
	p, _, err := s.Record(edCtx, "expansion", "1", "done")
	if err != nil {
		t.Fatal(err)
	}
	if p.RecordedBy != "Eli Editor" || p.RequestedBy != nil {
		t.Fatalf("own record: %q %+v", p.RecordedBy, p.RequestedBy)
	}
	if last := auditRows(t, s)[0]; last.Details["requestedBy"] != nil || last.Details["requestedByName"] != nil {
		t.Fatalf("own record names a requester: %+v", last)
	}
}

// AP-06 (answer 3): a draft from before accounts has no owner; a Planner who
// requests it becomes its owner, and an Editor records one directly.
func TestAP06OwnerlessDrafts(t *testing.T) {
	s, _ := seeded(t, expansionDraft(), otherDraft())
	danCtx, dan := asUser(t, s, identity.Planner, "Dan Levi")
	edCtx, _ := asUser(t, s, identity.Editor)
	p, err := s.Plan(danCtx, "expansion")
	if err != nil || p.CreatedBy != nil {
		t.Fatalf("seeded owner: %+v", p.CreatedBy)
	}
	if p, err = s.RequestApproval(danCtx, "expansion", "1", ""); err != nil {
		t.Fatal(err)
	}
	if p.CreatedBy == nil || p.CreatedBy.ID != dan.ID {
		t.Fatalf("owner after request: %+v", p.CreatedBy)
	}
	if _, _, err = s.Record(edCtx, "other", "1", "done"); err != nil {
		t.Fatal(err)
	}
}

// AP-07 (answer 4): Update draft on a requested draft, by its owner or an
// Editor, keeps the request; another Planner is refused.
func TestAP07UpdateDraftKeepsTheRequest(t *testing.T) {
	s, _ := seeded(t, expansionDraft(), otherDraft())
	ruthCtx, ruth := asUser(t, s, identity.Planner, "Ruth Katz")
	danCtx, _ := asUser(t, s, identity.Planner)
	edCtx, _ := asUser(t, s, identity.Editor)
	own(t, s, "expansion", ruth)
	if _, err := s.RequestApproval(ruthCtx, "expansion", "1", ""); err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.Record(edCtx, "other", "1", "done"); err != nil {
		t.Fatal(err)
	}
	_, err := s.Rebase(danCtx, "expansion", "1")
	wantRefusal(t, err, "draft_waiting")
	p, err := s.Rebase(edCtx, "expansion", "1")
	if err != nil {
		t.Fatal(err)
	}
	if p.Approval == nil || p.Approval.State != "requested" || p.Revision != "2" {
		t.Fatalf("after update: %+v rev %s", p.Approval, p.Revision)
	}
	if p, err = s.Rebase(ruthCtx, "expansion", "2"); err != nil || p.Approval == nil {
		t.Fatalf("owner's update: %v", err)
	}
	for _, a := range auditRows(t, s) {
		if a.Action == "withdraw" {
			t.Fatal("Update draft withdrew the request")
		}
	}
}

// AP-08: approval fields come only from the plan's columns: keys forged into
// the stored additions are ignored, and a command never stores them.
func TestAP08ApprovalIsNeverReadFromAdditions(t *testing.T) {
	s, url := seeded(t, expansionDraft())
	ctx, _ := asUser(t, s, identity.Planner)
	forged := `{"approval":{"state":"requested"},"createdBy":{"id":"u-x","displayName":"X"},"requestedBy":{"id":"u-x","displayName":"X"},"recordedByUser":{"id":"u-x","displayName":"X"}}`
	if _, err := s.pool.Exec(ctx, `UPDATE plans SET additions = additions || $1::jsonb WHERE id='expansion'`, forged); err != nil {
		t.Fatal(err)
	}
	p, err := s.Plan(ctx, "expansion")
	if err != nil {
		t.Fatal(err)
	}
	if p.Approval != nil || p.CreatedBy != nil || p.RequestedBy != nil || p.RecordedByUser != nil {
		t.Fatalf("read from additions: %+v %+v", p.Approval, p.CreatedBy)
	}
	if _, err = s.Command(ctx, "expansion", addSite("New site", "1")); err != nil {
		t.Fatal(err)
	}
	if n := countRows(t, url, `SELECT count(*) FROM plans WHERE id='expansion' AND (additions ? 'approval' OR additions ? 'createdBy' OR additions ? 'requestedBy' OR additions ? 'recordedByUser')`); n != 0 {
		t.Fatal("a command stored approval fields in the additions")
	}
	created, err := s.CreatePlan(ctx, "New", "acceptance-1")
	if err != nil {
		t.Fatal(err)
	}
	if n := countRows(t, url, `SELECT count(*) FROM plans WHERE id=$1 AND (additions ? 'createdBy')`, created.ID); n != 0 {
		t.Fatal("CreatePlan stored createdBy in the additions")
	}
}

// AP-09: deleting needs a Planner, a requested draft only its owner; audited.
func TestAP09DeleteDraft(t *testing.T) {
	s, _ := seeded(t, expansionDraft())
	ruthCtx, ruth := asUser(t, s, identity.Planner, "Ruth Katz")
	viewCtx, _ := asUser(t, s, identity.Viewer)
	own(t, s, "expansion", ruth)
	wantRefusal(t, s.DeletePlan(viewCtx, "expansion"), "role")
	if err := s.DeletePlan(ruthCtx, "expansion"); err != nil {
		t.Fatal(err)
	}
	audit := auditRows(t, s)
	if len(audit) != 1 || audit[0].Kind != "approval" || audit[0].Action != "delete_draft" || audit[0].Actor != ruth.ID || audit[0].Label != "Expansion" {
		t.Fatalf("audit: %+v", audit)
	}
}

// raceUnderLock forces two writes to overlap: a third transaction holds the
// plan's row lock while a and b start, and is released only once both are
// blocked behind it (directly, or behind each other on installed). A check made
// outside the lock would then see the state from before the other write.
func raceUnderLock(t *testing.T, s *Store, planID string, a, b func() error) (error, error) {
	t.Helper()
	return raceUnderRowLock(t, s, `SELECT 1 FROM plans WHERE id=$1 FOR UPDATE`, planID, a, b)
}

// raceUnderRowLock is raceUnderLock with another row held: lockSQL takes it.
func raceUnderRowLock(t *testing.T, s *Store, lockSQL, id string, a, b func() error) (error, error) {
	t.Helper()
	ctx := context.Background()
	holder, err := s.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer holder.Rollback(ctx)
	var pid int
	if err = holder.QueryRow(ctx, `SELECT pg_backend_pid()`).Scan(&pid); err != nil {
		t.Fatal(err)
	}
	if _, err = holder.Exec(ctx, lockSQL, id); err != nil {
		t.Fatal(err)
	}
	var wg sync.WaitGroup
	var ea, eb error
	wg.Add(2)
	go func() { defer wg.Done(); ea = a() }()
	go func() { defer wg.Done(); eb = b() }()
	deadline := time.Now().Add(20 * time.Second)
	for {
		var waiting int
		if err = s.pool.QueryRow(ctx, `WITH RECURSIVE w(pid) AS (
				SELECT pid FROM pg_stat_activity WHERE $1::int = ANY(pg_blocking_pids(pid))
				UNION
				SELECT a.pid FROM pg_stat_activity a JOIN w ON w.pid = ANY(pg_blocking_pids(a.pid)))
			SELECT count(*) FROM w`, pid).Scan(&waiting); err != nil {
			holder.Rollback(ctx)
			wg.Wait()
			t.Fatal(err)
		}
		if waiting >= 2 {
			break
		}
		if time.Now().After(deadline) {
			holder.Rollback(ctx)
			wg.Wait()
			t.Fatalf("the two writes never both waited on the held lock (%d waiting): %v, %v", waiting, ea, eb)
		}
		time.Sleep(2 * time.Millisecond)
	}
	if err = holder.Commit(ctx); err != nil {
		t.Fatal(err)
	}
	wg.Wait()
	return ea, eb
}

// requestedExpansion is a store whose expansion draft Ruth (a Planner) has
// requested, with two Editors.
func requestedExpansion(t *testing.T) (s *Store, url string, ruthCtx, ed1Ctx, ed2Ctx context.Context) {
	t.Helper()
	s, url = seeded(t, expansionDraft())
	ruthCtx, ruth := asUser(t, s, identity.Planner, "Ruth Katz")
	ed1Ctx, _ = asUser(t, s, identity.Editor)
	ed2Ctx, _ = asUser(t, s, identity.Editor)
	own(t, s, "expansion", ruth)
	if _, err := s.RequestApproval(ruthCtx, "expansion", "1", ""); err != nil {
		t.Fatal(err)
	}
	return
}

// lapsedExpansion is requestedExpansion with Ruth deactivated: her requested
// draft may be taken over.
func lapsedExpansion(t *testing.T) (s *Store, url string, ruthCtx, ed1Ctx, ed2Ctx context.Context) {
	t.Helper()
	s, url, ruthCtx, ed1Ctx, ed2Ctx = requestedExpansion(t)
	if _, err := s.pool.Exec(context.Background(), `UPDATE users SET active=false WHERE display_name='Ruth Katz'`); err != nil {
		t.Fatal(err)
	}
	return
}

// ownerID is the expansion draft's owner.
func ownerID(t *testing.T, s *Store) string {
	t.Helper()
	var id string
	if err := s.pool.QueryRow(context.Background(), `SELECT coalesce(created_by,'') FROM plans WHERE id='expansion'`).Scan(&id); err != nil {
		t.Fatal(err)
	}
	return id
}

func isRefusal(err error, code string) bool {
	var r *governance.Refusal
	return errors.As(err, &r) && r.Code == code
}

// planStatus is the stored status of the expansion draft.
func planStatus(t *testing.T, url string) string {
	t.Helper()
	if countRows(t, url, `SELECT count(*) FROM plans WHERE id='expansion' AND status='recorded'`) == 1 {
		return "recorded"
	}
	return "draft"
}

// AP-10 (Review focus 2): the draft rules hold under concurrency. Each pair is
// forced to overlap (raceUnderLock); exactly one wins, whichever it is, and the
// loser is refused for the state the winner left.
func TestAP10Races(t *testing.T) {
	record := func(s *Store, ctx context.Context) func() error {
		return func() error { _, _, err := s.Record(ctx, "expansion", "1", "done"); return err }
	}
	recordFirst := func(t *testing.T, url string, recErr, otherErr error, otherLoses, recLoses func(error) bool) {
		t.Helper()
		switch {
		case recErr == nil && otherLoses(otherErr):
			if planStatus(t, url) != "recorded" {
				t.Fatal("the record won but the plan is not recorded")
			}
		case otherErr == nil && recLoses(recErr):
			if planStatus(t, url) != "draft" {
				t.Fatal("the record lost but the plan is recorded")
			}
		default:
			t.Fatalf("record %v, other %v", recErr, otherErr)
		}
	}
	recorded := func(err error) bool { return errors.Is(err, planning.ErrRecorded) }
	notRequested := func(err error) bool { return isRefusal(err, "record_not_requested") }

	for i := 0; i < 2; i++ {
		t.Run("record vs the owner's edit", func(t *testing.T) {
			s, url, ruthCtx, edCtx, _ := requestedExpansion(t)
			recErr, editErr := raceUnderLock(t, s, "expansion", record(s, edCtx),
				func() error { _, err := s.Command(ruthCtx, "expansion", addSite("New site", "1")); return err })
			recordFirst(t, url, recErr, editErr, recorded, func(err error) bool { return errors.Is(err, planning.ErrConflict) })
			if recErr == nil && countRows(t, url, `SELECT count(*) FROM audit_log WHERE action='withdraw'`) != 0 {
				t.Fatal("a recorded plan's request was withdrawn")
			}
		})
		t.Run("record vs withdraw", func(t *testing.T) {
			s, url, ruthCtx, edCtx, _ := requestedExpansion(t)
			recErr, wErr := raceUnderLock(t, s, "expansion", record(s, edCtx),
				func() error { _, err := s.WithdrawRequest(ruthCtx, "expansion"); return err })
			recordFirst(t, url, recErr, wErr, recorded, notRequested)
		})
		t.Run("record vs send back", func(t *testing.T) {
			s, url, _, ed1Ctx, ed2Ctx := requestedExpansion(t)
			recErr, sErr := raceUnderLock(t, s, "expansion", record(s, ed1Ctx),
				func() error { _, err := s.SendBack(ed2Ctx, "expansion", "No"); return err })
			recordFirst(t, url, recErr, sErr, recorded, notRequested)
		})
		t.Run("two records", func(t *testing.T) {
			s, url, _, ed1Ctx, ed2Ctx := requestedExpansion(t)
			e1, e2 := raceUnderLock(t, s, "expansion", record(s, ed1Ctx), record(s, ed2Ctx))
			if (e1 == nil) == (e2 == nil) || !(recorded(e1) || recorded(e2)) {
				t.Fatalf("two records: %v, %v", e1, e2)
			}
			if planStatus(t, url) != "recorded" || countRows(t, url, `SELECT count(*) FROM audit_log WHERE action='record'`) != 1 {
				t.Fatal("not recorded exactly once")
			}
		})
		t.Run("two take-overs", func(t *testing.T) {
			s, url, _, ed1Ctx, ed2Ctx := lapsedExpansion(t)
			take := func(ctx context.Context) func() error {
				return func() error { _, err := s.TakeOver(ctx, "expansion"); return err }
			}
			e1, e2 := raceUnderLock(t, s, "expansion", take(ed1Ctx), take(ed2Ctx))
			if (e1 == nil) == (e2 == nil) {
				t.Fatalf("two take-overs: %v, %v", e1, e2)
			}
			winner, loser := ed1Ctx, e2
			if e1 != nil {
				winner, loser = ed2Ctx, e1
			}
			w, _ := identity.ActorFrom(winner)
			var r *governance.Refusal
			if !errors.As(loser, &r) || r.Code != "owner_active" || r.Fields["owner"] != w.DisplayName {
				t.Fatalf("the loser: %v (winner %s)", loser, w.DisplayName)
			}
			if countRows(t, url, `SELECT count(*) FROM audit_log WHERE action='take_over'`) != 1 ||
				countRows(t, url, `SELECT count(*) FROM plans WHERE id='expansion' AND created_by=$1`, w.ID) != 1 {
				t.Fatal("not taken over exactly once, by the winner")
			}
		})
		t.Run("take-over vs the owner's reactivation", func(t *testing.T) {
			s, url, _, edCtx, _ := lapsedExpansion(t)
			adminCtx, _ := asUser(t, s, identity.Admin)
			ruthID := ownerID(t, s)
			active := true
			takeErr, reErr := raceUnderRowLock(t, s, `SELECT 1 FROM users WHERE id=$1 FOR UPDATE`, ruthID,
				func() error { _, err := s.TakeOver(edCtx, "expansion"); return err },
				func() error { _, err := s.UpdateUser(adminCtx, ruthID, UserChange{Active: &active}); return err })
			if reErr != nil {
				t.Fatalf("reactivation: %v", reErr)
			}
			// Either order is a valid history; the audit trail tells it as it
			// happened: never "reactivated" before a take-over that succeeded.
			order := countRows(t, url, `SELECT count(*) FROM audit_log t JOIN audit_log r ON r.action='reactivate' AND t.action='take_over' AND t.id < r.id`)
			switch {
			case takeErr == nil:
				if order != 1 || ownerID(t, s) == ruthID {
					t.Fatalf("taken over: audit order %d, owner %s", order, ownerID(t, s))
				}
			case isRefusal(takeErr, "owner_active"):
				if ownerID(t, s) != ruthID || countRows(t, url, `SELECT count(*) FROM audit_log WHERE action='take_over'`) != 0 {
					t.Fatal("refused, yet the draft changed hands")
				}
			default:
				t.Fatalf("take-over: %v", takeErr)
			}
		})
		t.Run("send back vs withdraw", func(t *testing.T) {
			s, _, ruthCtx, edCtx, _ := requestedExpansion(t)
			sendErr, withdrawErr := raceUnderLock(t, s, "expansion",
				func() error { _, err := s.SendBack(edCtx, "expansion", "No"); return err },
				func() error { _, err := s.WithdrawRequest(ruthCtx, "expansion"); return err })
			if (sendErr == nil) == (withdrawErr == nil) {
				t.Fatalf("send back %v, withdraw %v", sendErr, withdrawErr)
			}
			loser := sendErr
			if loser == nil {
				loser = withdrawErr
			}
			wantRefusal(t, loser, "not_requested")
		})
	}
}

// The server command on a requested draft, pinned as it behaves today: it may
// not edit or delete it (draft_waiting), may update it (no-op when current),
// and records it with the typed Recorded by, keeping the requester.
func TestServerCommandOnARequestedDraft(t *testing.T) {
	s, url := seeded(t, expansionDraft())
	ruthCtx, ruth := asUser(t, s, identity.Planner, "Ruth Katz")
	own(t, s, "expansion", ruth)
	if _, err := s.RequestApproval(ruthCtx, "expansion", "1", ""); err != nil {
		t.Fatal(err)
	}
	sc := serverCtx()
	_, err := s.Command(sc, "expansion", addSite("New site", "1"))
	wantRefusal(t, err, "draft_waiting")
	wantRefusal(t, s.DeletePlan(sc, "expansion"), "draft_waiting")
	if p, err := s.Rebase(sc, "expansion", "1"); err != nil || p.Approval == nil || p.Approval.State != planning.ApprovalRequested {
		t.Fatalf("update draft: %v %+v", err, p.Approval)
	}
	p, _, err := s.Record(sc, "expansion", "1", "done")
	if err != nil {
		t.Fatal(err)
	}
	if p.RecordedBy != "Server command" || p.RecordedByUser != nil || p.RequestedBy == nil || p.RequestedBy.ID != ruth.ID {
		t.Fatalf("recorded: %q %+v %+v", p.RecordedBy, p.RecordedByUser, p.RequestedBy)
	}
	if n := countRows(t, url, `SELECT count(*) FROM audit_log WHERE action='record' AND actor_id IS NULL`); n != 1 {
		t.Fatal("the record audit row of the server command")
	}
}

// AP-11: every write refuses a context without an actor, and one whose actor
// has no ID but is not exactly identity.ServerCommand (a zero Actor, or one
// with a role), and writes nothing.
func TestAP11EveryWriteNeedsAnActor(t *testing.T) {
	s, url := seeded(t, expansionDraft())
	bg := context.Background()
	// A saved position, so a refused reset has something it must not remove.
	if err := s.SaveNodePosition(serverCtx(), mainCampus, northSub, 10, 20); err != nil {
		t.Fatal(err)
	}
	for _, bare := range []context.Context{
		bg,
		identity.WithActor(bg, identity.Actor{}),
		identity.WithActor(bg, identity.Actor{Role: identity.Admin}),
		identity.WithActor(bg, identity.Actor{DisplayName: "Server command", Role: identity.Admin}),
	} {
		ap11(t, s, url, bare)
	}
}

func ap11(t *testing.T, s *Store, url string, bare context.Context) {
	t.Helper()
	counts := func() string {
		return fmt.Sprint(
			countRows(t, url, `SELECT count(*) FROM plans`),
			countRows(t, url, `SELECT count(*) FROM plans WHERE revision=1 AND status='draft'`),
			countRows(t, url, `SELECT count(*) FROM networks`),
			countRows(t, url, `SELECT count(*) FROM switch_models`),
			countRows(t, url, `SELECT count(*) FROM change_log`),
			countRows(t, url, `SELECT count(*) FROM audit_log`),
			countRows(t, url, `SELECT count(*) FROM node_layouts WHERE x=10 AND y=20`),
			countRows(t, url, `SELECT count(*) FROM node_rack_places`),
			installedRevision(t, s),
		)
	}
	before := counts()
	name, color := "Renamed", "#2f6fdb"
	writes := map[string]func() error{
		"CreatePlan": func() error { _, err := s.CreatePlan(bare, "X", "acceptance-1"); return err },
		"Command":    func() error { _, err := s.Command(bare, "expansion", addSite("X", "1")); return err },
		"Batch": func() error {
			_, _, err := s.Batch(bare, "expansion", planning.Command{Type: "batch", ExpectedRevision: "1", Batch: &planning.BatchInput{Commands: []planning.Command{addSite("X", "")}}})
			return err
		},
		"RemoveChange": func() error {
			_, _, err := s.RemoveChange(bare, "expansion", planning.Command{Type: "remove_change", ExpectedRevision: "1", Change: &planning.ChangeInput{Key: "add_cable:planned-cable-18"}})
			return err
		},
		"Rebase":          func() error { _, err := s.Rebase(bare, "expansion", "1"); return err },
		"DeletePlan":      func() error { return s.DeletePlan(bare, "expansion") },
		"Record":          func() error { _, _, err := s.Record(bare, "expansion", "1", "done"); return err },
		"RequestApproval": func() error { _, err := s.RequestApproval(bare, "expansion", "1", ""); return err },
		"WithdrawRequest": func() error { _, err := s.WithdrawRequest(bare, "expansion"); return err },
		"SendBack":        func() error { _, err := s.SendBack(bare, "expansion", "No"); return err },
		"TakeOver":        func() error { _, err := s.TakeOver(bare, "expansion"); return err },
		"Fix": func() error {
			_, err := s.Fix(bare, fixes.Fix{Kind: fixes.Equipment, ID: "agg-15", Name: &name})
			return err
		},
		"FixMany": func() error {
			_, err := s.FixMany(bare, []fixes.Fix{{Kind: fixes.Equipment, ID: "agg-15", Name: &name}}, "")
			return err
		},
		"CreateNetwork": func() error { _, err := s.CreateNetwork(bare, "Net X", ""); return err },
		"UpdateNetwork": func() error { _, err := s.UpdateNetwork(bare, "net-a", &name, &color); return err },
		"DeleteNetwork": func() error { return s.DeleteNetwork(bare, "net-a") },
		"CreateSwitchModel": func() error {
			_, err := s.CreateSwitchModel(bare, modelInput("M1"))
			return err
		},
		"UpdateSwitchModel": func() error { _, err := s.UpdateSwitchModel(bare, "model-x", modelInput("M2")); return err },
		"DeleteSwitchModel": func() error { return s.DeleteSwitchModel(bare, "model-x") },
		"SaveNodePosition":  func() error { return s.SaveNodePosition(bare, mainCampus, northSub, 1, 2) },
		"ResetSiteLayout":   func() error { return s.ResetSiteLayout(bare, mainCampus) },
		"SaveNodeRackLayout": func() error {
			return s.SaveNodeRackLayout(bare, mainDist, []topology.RackPlace{{RackID: "rack-core-01", Row: 1, Col: 1}})
		},
	}
	for name, write := range writes {
		if err := write(); !errors.Is(err, identity.ErrNoActor) {
			a, ok := identity.ActorFrom(bare)
			t.Errorf("%s with actor %+v (%v): %v", name, a, ok, err)
		}
	}
	if after := counts(); after != before {
		a, _ := identity.ActorFrom(bare)
		t.Fatalf("something was written with actor %+v: %s -> %s", a, before, after)
	}
}

// AU-01: network and device model writes each write one audit row with the
// name at the time.
func TestAU01NetworkAndModelWritesAreAudited(t *testing.T) {
	s, _ := seeded(t)
	ctx, ada := asUser(t, s, identity.Admin, "Ada Admin")
	n, err := s.CreateNetwork(ctx, "Cameras", "")
	if err != nil {
		t.Fatal(err)
	}
	name, color := "CCTV", "#d14b8f"
	if _, err = s.UpdateNetwork(ctx, n.ID, &name, &color); err != nil {
		t.Fatal(err)
	}
	if err = s.DeleteNetwork(ctx, n.ID); err != nil {
		t.Fatal(err)
	}
	m, err := s.CreateSwitchModel(ctx, modelInput("C9300-48"))
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.UpdateSwitchModel(ctx, m.ID, modelInput("C9300-48P")); err != nil {
		t.Fatal(err)
	}
	if err = s.DeleteSwitchModel(ctx, m.ID); err != nil {
		t.Fatal(err)
	}
	got := auditRows(t, s)
	want := []struct{ kind, action, label string }{
		{"network", "create", "Cameras"}, {"network", "rename", "CCTV"}, {"network", "recolour", "CCTV"}, {"network", "remove", "CCTV"},
		{"model", "create", "C9300-48"}, {"model", "update", "C9300-48P"}, {"model", "delete", "C9300-48P"},
	}
	if len(got) != len(want) {
		t.Fatalf("audit: %+v", got)
	}
	for i, w := range want {
		g := got[i]
		if g.Kind != w.kind || g.Action != w.action || g.Label != w.label || g.Actor != ada.ID {
			t.Errorf("row %d: %+v, want %+v", i, g, w)
		}
	}
	if got[1].Details["from"] != "Cameras" || got[1].Details["to"] != "CCTV" {
		t.Errorf("rename details: %v", got[1].Details)
	}
	if got[2].Details["to"] != "#d14b8f" {
		t.Errorf("recolour details: %v", got[2].Details)
	}
}

// AU-02: a direct fix names its user in change_log and writes one details
// audit row per fixed object; ChangeLog returns the user, none before accounts.
func TestAU02FixesNameTheirUser(t *testing.T) {
	s, url := seeded(t)
	ctx, ruth := asUser(t, s, identity.Planner, "Ruth Katz")
	if _, err := s.pool.Exec(ctx, `INSERT INTO change_log(entity_kind,entity_id,field,old_value,new_value,at) VALUES ('equipment','agg-15','model','','old', now() - interval '1 day')`); err != nil {
		t.Fatal(err)
	}
	name, serial := "AGG-15X", "FOC1"
	entries, err := s.Fix(ctx, fixes.Fix{Kind: fixes.Equipment, ID: "agg-15", Name: &name, Details: topology.Details{SerialNumber: &serial}})
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 2 || entries[0].User == nil || entries[0].User.ID != ruth.ID || entries[0].User.DisplayName != "Ruth Katz" {
		t.Fatalf("entries: %+v", entries)
	}
	if n := countRows(t, url, `SELECT count(*) FROM change_log WHERE user_id=$1`, ruth.ID); n != 2 {
		t.Fatalf("change_log rows with the user: %d", n)
	}
	audit := auditRows(t, s)
	if len(audit) != 1 || audit[0].Kind != "fix" || audit[0].Action != "details" || audit[0].ObjectKind != "equipment" ||
		audit[0].ObjectID != "agg-15" || audit[0].Label != "AGG-15X" || audit[0].Actor != ruth.ID {
		t.Fatalf("audit: %+v", audit)
	}
	fields, _ := audit[0].Details["fields"].([]any)
	if len(fields) != 2 {
		t.Fatalf("fields: %v", audit[0].Details)
	}
	first, _ := fields[0].(map[string]any)
	if first["field"] != "name" || first["old"] != "AGG-15" || first["new"] != "AGG-15X" {
		t.Fatalf("first field: %v", first)
	}
	log, err := s.ChangeLog(ctx, "equipment", "agg-15", false)
	if err != nil || len(log) != 3 {
		t.Fatalf("log: %v %+v", err, log)
	}
	if log[0].User == nil || log[0].User.DisplayName != "Ruth Katz" || log[2].User != nil {
		t.Fatalf("users: %+v %+v", log[0].User, log[2].User)
	}
	body, _ := json.Marshal(log[2])
	if containsKey(body, "user") {
		t.Fatalf("a row from before accounts has a user: %s", body)
	}

	// An endpoint's line names its equipment and port; FixMany writes one row per object.
	desc, serial2 := "Uplink", "FOC2"
	if _, err = s.FixMany(ctx, []fixes.Fix{{Kind: fixes.Endpoint, ID: "agg-15:p1", Details: topology.Details{Description: &desc}}, {Kind: fixes.Equipment, ID: "agg-08", Details: topology.Details{SerialNumber: &serial2}}}, "batch"); err != nil {
		t.Fatal(err)
	}
	audit = auditRows(t, s)
	if len(audit) != 3 || audit[1].ObjectKind != "endpoint" || audit[1].Label != "AGG-15X port Port 1" ||
		audit[1].Details["equipment"] != "AGG-15X" || audit[1].Details["port"] != "Port 1" || audit[2].ObjectID != "agg-08" {
		t.Fatalf("FixMany audit: %+v", audit)
	}
}

func containsKey(body []byte, key string) bool {
	var m map[string]any
	_ = json.Unmarshal(body, &m)
	_, ok := m[key]
	return ok
}

// AP-12 (answer 2B): an Editor takes over a draft whose owner was deactivated
// or demoted below Planner; the caller becomes the owner, the approval state
// is cleared, and the audit row names the previous owner. An active owner's
// draft, and an ownerless one, are refused; a Planner cannot take over.
func TestAP12TakeOver(t *testing.T) {
	s, url := seeded(t, expansionDraft(), otherDraft())
	ruthCtx, ruth := asUser(t, s, identity.Planner, "Ruth Katz")
	_, dan := asUser(t, s, identity.Planner, "Dan Levi")
	plannerCtx, _ := asUser(t, s, identity.Planner)
	edCtx, eli := asUser(t, s, identity.Editor, "Eli Editor")
	own(t, s, "expansion", ruth)
	own(t, s, "other", dan)
	if _, err := s.RequestApproval(ruthCtx, "expansion", "1", "please"); err != nil {
		t.Fatal(err)
	}
	if p, err := s.Plan(context.Background(), "expansion"); err != nil || p.OwnerLapsed {
		t.Fatalf("an active owner is not lapsed: %v %v", err, p.OwnerLapsed)
	}
	_, err := s.TakeOver(edCtx, "expansion")
	wantRefusal(t, err, "owner_active")
	_, err = s.TakeOver(edCtx, "missing")
	if !errors.Is(err, planning.ErrNotFound) {
		t.Fatalf("missing: %v", err)
	}

	// Ruth is deactivated; Dan is demoted to Viewer.
	if _, err = s.pool.Exec(context.Background(), `UPDATE users SET active=false WHERE id=$1`, ruth.ID); err != nil {
		t.Fatal(err)
	}
	if _, err = s.pool.Exec(context.Background(), `UPDATE users SET role='viewer' WHERE id=$1`, dan.ID); err != nil {
		t.Fatal(err)
	}
	if p, _ := s.Plan(context.Background(), "expansion"); !p.OwnerLapsed {
		t.Fatal("a deactivated owner is lapsed")
	}
	_, err = s.TakeOver(plannerCtx, "expansion")
	wantRefusal(t, err, "role")
	p, err := s.TakeOver(edCtx, "expansion")
	if err != nil {
		t.Fatal(err)
	}
	if p.CreatedBy == nil || p.CreatedBy.ID != eli.ID || p.Approval != nil || p.RequestedBy != nil || p.OwnerLapsed || p.Revision != "1" {
		t.Fatalf("taken over: %+v %+v %+v", p.CreatedBy, p.Approval, p.RequestedBy)
	}
	if _, err = s.TakeOver(edCtx, "other"); err != nil {
		t.Fatalf("a demoted owner's draft: %v", err)
	}
	var takes []auditRow
	for _, r := range auditRows(t, s) {
		if r.Action == "take_over" {
			takes = append(takes, r)
		}
	}
	if len(takes) != 2 || takes[0].Actor != eli.ID || takes[0].Kind != "approval" || takes[0].ObjectID != "expansion" ||
		takes[0].Details["from"] != ruth.ID || takes[0].Details["fromName"] != "Ruth Katz" || takes[1].Details["fromName"] != "Dan Levi" {
		t.Fatalf("audit: %+v", takes)
	}
	// What the take-over cleared is in its row (no withdraw row says it).
	if d := takes[0].Details; d["cleared"] != "requested" || d["requestedBy"] != ruth.ID || d["requestedByName"] != "Ruth Katz" || d["requestNote"] != "please" {
		t.Fatalf("cleared: %+v", d)
	}
	if _, ok := takes[1].Details["cleared"]; ok {
		t.Fatalf("a plain draft had nothing to clear: %+v", takes[1].Details)
	}
	// Ownerless: nothing to take over.
	if _, err = s.pool.Exec(context.Background(), `UPDATE plans SET created_by=NULL WHERE id='other'`); err != nil {
		t.Fatal(err)
	}
	_, err = s.TakeOver(edCtx, "other")
	wantRefusal(t, err, "no_owner")
	if n := countRows(t, url, `SELECT count(*) FROM audit_log WHERE action='take_over'`); n != 2 {
		t.Fatalf("a refused take-over was audited: %d", n)
	}
	if _, err = s.TakeOver(context.Background(), "expansion"); !errors.Is(err, identity.ErrNoActor) {
		t.Fatalf("no actor: %v", err)
	}
}

// AP-13: a recorded plan has no approval state, even when its row still says
// 'requested' (the previous version recorded it during a rollback): no list
// of requested drafts may count it.
func TestAP13ARecordedPlanIsNeverRequested(t *testing.T) {
	s, _ := seeded(t, expansionDraft())
	_, ruth := asUser(t, s, identity.Planner, "Ruth Katz")
	if _, err := s.pool.Exec(context.Background(), `UPDATE plans SET status='recorded', recorded_at=now(), record_note='x', recorded_by='Rina',
		approval='requested', requested_by=$1, requested_at=now() WHERE id='expansion'`, ruth.ID); err != nil {
		t.Fatal(err)
	}
	p, err := s.Plan(context.Background(), "expansion")
	if err != nil || p.Approval != nil || p.RequestedBy == nil {
		t.Fatalf("recorded: %v approval %+v requested by %+v", err, p.Approval, p.RequestedBy)
	}
	list, err := s.Plans(context.Background())
	if err != nil || len(list) != 1 || list[0].Approval != nil {
		t.Fatalf("list: %v %+v", err, list)
	}
}

// AP-14: a take-over and a user write (lockUsers: every user, in id order,
// FOR UPDATE) never deadlock, with the taking Editor's id sorting before the
// owner's. Both are forced to wait on the owner's row; both must finish.
func TestAP14TakeOverAndUserWritesNeverDeadlock(t *testing.T) {
	for i := 0; i < 6; i++ {
		s, url, _, edCtx, _ := lapsedExpansion(t)
		adminCtx, _ := asUser(t, s, identity.Admin)
		_, other := asUser(t, s, identity.Viewer)
		owner := ownerID(t, s)
		ed, _ := identity.ActorFrom(edCtx)
		if !(ed.ID < owner) {
			t.Fatalf("the test needs the actor's id (%s) before the owner's (%s)", ed.ID, owner)
		}
		name := fmt.Sprintf("Renamed %d", i)
		takeErr, userErr := raceUnderRowLock(t, s, `SELECT 1 FROM users WHERE id=$1 FOR UPDATE`, owner,
			func() error { _, err := s.TakeOver(edCtx, "expansion"); return err },
			func() error { _, err := s.UpdateUser(adminCtx, other.ID, UserChange{DisplayName: &name}); return err })
		if takeErr != nil || userErr != nil {
			t.Fatalf("round %d: take-over %v, user write %v", i, takeErr, userErr)
		}
		if ownerID(t, s) != ed.ID || countRows(t, url, `SELECT count(*) FROM users WHERE id=$1 AND display_name=$2`, other.ID, name) != 1 {
			t.Fatalf("round %d: not both applied", i)
		}
	}
}
