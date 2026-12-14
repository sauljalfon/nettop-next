package httpapi

import (
	"context"
	"encoding/json"
	"strings"
	"testing"
	"time"

	"nettop.local/backend/internal/acceptance"
	"nettop.local/backend/internal/fixes"
	"nettop.local/backend/internal/planning"
	"nettop.local/backend/internal/topology"
)

// FD-02 over HTTP: an unknown field name is 400; a field that does not apply,
// an invalid value and an installed target are 422, in names; nothing changes.
func TestFD02DetailsContractOverHTTP(t *testing.T) {
	repo := &memoryRepo{plan: planning.Plan{ID: "p", BaseRevision: "acceptance-1", Revision: "1"}}
	call := newCaller(t, newTestServer(repo, "dev"))
	path := "/api/plans/p/commands"
	add := `{"type":"add_equipment","expectedRevision":"1","equipment":{"name":"EDGE-30","kind":"switch","role":"access","networkId":"net-a","rackId":"rack-a03","unit":3,"height":1,"portCount":2,"details":%s}}`
	for _, c := range []struct {
		name, body string
		status     int
		message    string
	}{
		{"unknown detail field", strings.Replace(add, "%s", `{"colour":"red"}`, 1), 400, "Invalid request JSON"},
		{"unknown field in update_details", `{"type":"update_details","expectedRevision":"1","target":{"id":"edge-17"},"details":{"colour":"red"}}`, 400, "Invalid request JSON"},
		{"field of another kind", strings.Replace(add, "%s", `{"rackType":"standard"}`, 1), 422, "rack type does not apply to equipment EDGE-30"},
		{"invalid value", strings.Replace(add, "%s", `{"status":"broken"}`, 1), 422, "EDGE-30: status must be active, inactive or maintenance, not"},
		{"installed object", `{"type":"update_details","expectedRevision":"1","target":{"id":"agg-03"},"details":{"model":"x"}}`, 422, "Installed details are changed with a direct fix (M5b step 12), not in a plan"},
		{"details on another command", `{"type":"add_site","expectedRevision":"1","site":{"name":"X"},"details":{"location":"x"}}`, 422, "add_site takes its details inside its payload"},
	} {
		t.Run(c.name, func(t *testing.T) {
			before, _ := json.Marshal(repo.plan)
			w := call("POST", path, c.body, c.status)
			if !strings.Contains(w.Body.String(), c.message) {
				t.Fatalf("body %s, want %q", w.Body.String(), c.message)
			}
			if after, _ := json.Marshal(repo.plan); string(before) != string(after) {
				t.Fatal("a refused command changed the draft")
			}
		})
	}
	// A good one: the fields come back on the plan and on the proposed snapshot, camelCase.
	call("POST", path, strings.Replace(add, "%s", `{"serialNumber":" SN-0042 ","ipAddress":"10.0.0.9","description":"core"}`, 1), 200)
	w := call("GET", "/api/topology?context=planned&planId=p", "", 200)
	var snap topology.Snapshot
	if err := json.Unmarshal(w.Body.Bytes(), &snap); err != nil {
		t.Fatal(err)
	}
	found := false
	for _, e := range snap.Equipment {
		if e.Name == "EDGE-30" {
			found = e.SerialNumber == "SN-0042" && e.IPAddress == "10.0.0.9" && e.Description == "core"
		}
	}
	if !found || !strings.Contains(w.Body.String(), `"serialNumber":"SN-0042"`) {
		t.Fatalf("details missing from the snapshot: %s", w.Body.String()[:300])
	}
	// update_details on that new equipment, through a batch too.
	id := repo.plan.Equipment[0].ID
	call("POST", path, `{"type":"update_details","expectedRevision":"2","target":{"id":"`+id+`:p1"},"details":{"portType":"fiber","state":"reserved"}}`, 200)
	call("POST", path, `{"type":"batch","expectedRevision":"3","batch":{"commands":[{"type":"update_details","target":{"id":"`+id+`"},"details":{"model":"M-1"}}]}}`, 200)
	if len(repo.plan.Details) != 2 {
		t.Fatalf("details of the plan: %+v", repo.plan.Details)
	}
}

// FD-03 over HTTP: marking ports faulty or disabled changes no trace.
func TestFD03TraceIgnoresPortState(t *testing.T) {
	trace := func(repo *memoryRepo) string {
		call := newCaller(t, newTestServer(repo, "dev"))
		a := call("POST", "/api/traces?context=installed", `{"mode":"distribution","device":"edge-17"}`, 200).Body.String()
		b := call("POST", "/api/traces?context=installed", `{"mode":"point_to_point","start":"edge-17:p1","end":"agg-03:p1"}`, 200).Body.String()
		return a + b
	}
	want := trace(&memoryRepo{})
	marked := acceptance.Installed()
	for i := range marked.Endpoints {
		marked.Endpoints[i].State = []string{"faulty", "disabled"}[i%2]
	}
	if got := trace(&memoryRepo{installed: &marked}); got != want {
		t.Fatalf("port state changed a trace:\n%s\nvs\n%s", got, want)
	}
}

// changeLogRepo answers GET /api/change-log with one entry by a user and one
// from before accounts.
type changeLogRepo struct{ stubRepo }

func (changeLogRepo) ChangeLog(context.Context, string, string, bool) ([]fixes.Entry, error) {
	at := time.Date(2026, 12, 14, 9, 0, 0, 0, time.UTC)
	return []fixes.Entry{
		{ID: 2, At: at, EntityKind: "equipment", EntityID: "edge-17", Field: "name", OldValue: "A", NewValue: "B", User: &planning.UserRef{ID: "user-planner", DisplayName: "Pat Planner"}},
		{ID: 1, At: at, EntityKind: "equipment", EntityID: "edge-17", Field: "name", OldValue: "", NewValue: "A"},
	}, nil
}

// History entries name their user ({id, displayName}), or none before accounts.
func TestChangeLogNamesTheUser(t *testing.T) {
	w := newCaller(t, newTestServer(changeLogRepo{}, "dev"))("GET", "/api/change-log?entityKind=equipment&entityId=edge-17", "", 200)
	var entries []map[string]any
	if err := json.Unmarshal(w.Body.Bytes(), &entries); err != nil || len(entries) != 2 {
		t.Fatalf("%v %s", err, w.Body.String())
	}
	user, _ := entries[0]["user"].(map[string]any)
	if user["id"] != "user-planner" || user["displayName"] != "Pat Planner" {
		t.Fatalf("user: %v", entries[0])
	}
	if _, ok := entries[1]["user"]; ok {
		t.Fatalf("before accounts: %v", entries[1])
	}
}
