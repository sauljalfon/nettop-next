package persistence

import (
	"context"
	"errors"
	"reflect"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
	"nettop.local/backend/internal/planning"
)

func countRows(t *testing.T, url, query string, args ...any) int {
	t.Helper()
	pool, err := pgxpool.New(context.Background(), url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	var n int
	if err = pool.QueryRow(context.Background(), query, args...).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

// DP-01: deleting a draft removes it and everything it holds; installed and
// other drafts do not change.
func TestDP01DeletingADraftRemovesItAndLeavesTheRest(t *testing.T) {
	s, url := seeded(t, expansionDraft(), otherDraft())
	ctx := context.Background()
	draft, err := s.Command(ctx, "expansion", planning.Command{Type: "add_site", ExpectedRevision: "1", Site: &planning.SiteInput{Name: "New site"}})
	if err != nil {
		t.Fatal(err)
	}
	if len(draft.Labels) == 0 {
		t.Fatal("the draft should hold labels")
	}
	revision := installedRevision(t, s)
	otherBefore, err := s.Plan(ctx, "other")
	if err != nil {
		t.Fatal(err)
	}
	if err = s.DeletePlan(ctx, "expansion"); err != nil {
		t.Fatal(err)
	}
	if _, err = s.Plan(ctx, "expansion"); !errors.Is(err, planning.ErrNotFound) {
		t.Fatalf("plan after delete: %v", err)
	}
	if n := countRows(t, url, `SELECT count(*) FROM plans WHERE id=$1`, "expansion"); n != 0 {
		t.Fatalf("plan rows left: %d", n)
	}
	if n := countRows(t, url, `SELECT count(*) FROM plan_objects WHERE plan_id=$1`, "expansion"); n != 0 {
		t.Fatalf("plan_objects left: %d", n)
	}
	if got := installedRevision(t, s); got != revision {
		t.Fatalf("installed revision changed: %s -> %s", revision, got)
	}
	if otherAfter, _ := s.Plan(ctx, "other"); !reflect.DeepEqual(otherBefore, otherAfter) {
		t.Fatal("another draft changed")
	}
	if err = s.DeletePlan(ctx, "expansion"); !errors.Is(err, planning.ErrNotFound) {
		t.Fatalf("second delete: %v", err)
	}
}

// DP-02: a recorded plan is history and is refused; its rows stay.
func TestDP02ARecordedPlanIsNeverDeleted(t *testing.T) {
	s, url := seeded(t, expansionDraft())
	ctx := context.Background()
	if _, _, err := s.Record(ctx, "expansion", "1", "done", "Tester"); err != nil {
		t.Fatal(err)
	}
	objects := countRows(t, url, `SELECT count(*) FROM plan_objects WHERE plan_id=$1`, "expansion")
	before, _ := s.Plan(ctx, "expansion")
	err := s.DeletePlan(ctx, "expansion")
	if !errors.Is(err, planning.ErrRecorded) {
		t.Fatalf("want ErrRecorded, got %v", err)
	}
	if after, _ := s.Plan(ctx, "expansion"); !reflect.DeepEqual(before, after) {
		t.Fatal("a recorded plan changed")
	}
	if n := countRows(t, url, `SELECT count(*) FROM plan_objects WHERE plan_id=$1`, "expansion"); n != objects || n == 0 {
		t.Fatalf("plan_objects: %d -> %d", objects, n)
	}
}

// DP-03: an unknown ID is not found.
func TestDP03UnknownPlanIsNotFound(t *testing.T) {
	s, _ := seeded(t)
	if err := s.DeletePlan(context.Background(), "nope"); !errors.Is(err, planning.ErrNotFound) {
		t.Fatalf("got %v", err)
	}
}

// DP-04: a stale draft can be deleted.
func TestDP04AStaleDraftCanBeDeleted(t *testing.T) {
	s, _ := seeded(t, expansionDraft(), otherDraft())
	ctx := context.Background()
	if _, _, err := s.Record(ctx, "other", "1", "done", "Tester"); err != nil {
		t.Fatal(err)
	}
	if err := s.DeletePlan(ctx, "expansion"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Plan(ctx, "expansion"); !errors.Is(err, planning.ErrNotFound) {
		t.Fatalf("got %v", err)
	}
}
