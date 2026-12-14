package httpapi

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"nettop.local/backend/internal/planning"
)

type deleteRepo struct {
	Repository
	err error
	got string
}

func (d *deleteRepo) DeletePlan(_ context.Context, id string) error { d.got = id; return d.err }

func deletePlan(t *testing.T, err error) (*httptest.ResponseRecorder, *deleteRepo) {
	t.Helper()
	repo := &deleteRepo{err: err}
	rec := httptest.NewRecorder()
	newTestServer(repo, "test").ServeHTTP(rec, httptest.NewRequest(http.MethodDelete, "/api/plans/p1", nil))
	return rec, repo
}

func TestDP05DeleteDraftIs204(t *testing.T) {
	rec, repo := deletePlan(t, nil)
	if rec.Code != 204 || rec.Body.Len() != 0 || repo.got != "p1" {
		t.Fatalf("%d %q %q", rec.Code, rec.Body.String(), repo.got)
	}
}

func TestDP06DeleteUnknownPlanIs404(t *testing.T) {
	rec, _ := deletePlan(t, planning.ErrNotFound)
	if rec.Code != 404 || !strings.Contains(rec.Body.String(), "Plan not found") {
		t.Fatalf("%d %s", rec.Code, rec.Body.String())
	}
}

func TestDP07DeleteRecordedPlanIs409WithTheMessage(t *testing.T) {
	rec, _ := deletePlan(t, planning.ErrRecorded)
	if rec.Code != 409 || !strings.Contains(rec.Body.String(), "A recorded plan is history and is never deleted") {
		t.Fatalf("%d %s", rec.Code, rec.Body.String())
	}
}
