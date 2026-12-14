package httpapi

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"nettop.local/backend/internal/persistence"
	"nettop.local/backend/internal/planning"
	"nettop.local/backend/internal/sample"
)

func TestSavedPlanAPI(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("requires TEST_DATABASE_URL")
	}
	ctx := context.Background()
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	schema := fmt.Sprintf("api_test_%d", time.Now().UnixNano())
	if _, err = pool.Exec(ctx, "CREATE SCHEMA "+schema); err != nil {
		t.Fatal(err)
	}
	defer pool.Exec(ctx, "DROP SCHEMA "+schema+" CASCADE")
	sep := "?"
	if strings.Contains(url, "?") {
		sep = "&"
	}
	store, err := persistence.Open(ctx, url+sep+"search_path="+schema)
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()
	if err = store.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	if err = store.Seed(ctx, sample.Installed(), sample.Expansion()); err != nil {
		t.Fatal(err)
	}
	h := storeAsAdmin(t, store, "dev")
	call := func(method, path, body string, status int) *httptest.ResponseRecorder {
		t.Helper()
		w := httptest.NewRecorder()
		h.ServeHTTP(w, httptest.NewRequest(method, path, strings.NewReader(body)))
		if w.Code != status {
			t.Fatalf("%s %s: %d %s", method, path, w.Code, w.Body.String())
		}
		return w
	}
	call("POST", "/api/plans", `{"name":" ","expectedBaseRevision":"sample-1"}`, 422)
	call("POST", "/api/plans", `{"name":"Install","expectedBaseRevision":"old"}`, 409)
	w := call("POST", "/api/plans", `{"name":"Install","expectedBaseRevision":"sample-1"}`, 201)
	var p planning.Plan
	if err = json.Unmarshal(w.Body.Bytes(), &p); err != nil {
		t.Fatal(err)
	}
	path := "/api/plans/" + p.ID + "/commands"
	body := `{"type":"add_equipment","expectedRevision":"1","equipment":{"name":"EDGE-03","kind":"switch","role":"access","networkId":"net-prototype","rackId":"rack-03","unit":4,"height":1,"portCount":2}}`
	call("POST", path, strings.Replace(body, "net-prototype", "missing", 1), 422)
	call("POST", path, strings.Replace(body, `"networkId":"net-prototype",`, "", 1), 422)
	w = call("POST", path, body, 200)
	if err = json.Unmarshal(w.Body.Bytes(), &p); err != nil {
		t.Fatal(err)
	}
	call("POST", path, body, 409)
	call("POST", path, `{"type":"add_cable","expectedRevision":"2","cable":{"a":"edge-01:p1","b":"agg-02:p2"}}`, 422)
	cable := fmt.Sprintf(`{"type":"add_cable","expectedRevision":"2","cable":{"a":%q,"b":"agg-02:p2"}}`, p.Endpoints[0].ID)
	call("POST", path, cable, 200)
	call("GET", "/api/plans/"+p.ID, "", 200)
	call("GET", "/api/plans", "", 200)
	w = call("GET", "/api/topology?context=planned&planId="+p.ID, "", 200)
	if !strings.Contains(w.Body.String(), `"networks":[{"id":"net-prototype","name":"Prototype network","color":"#2f6fdb"}]`) || !strings.Contains(w.Body.String(), `"networkId":"net-prototype"`) {
		t.Fatalf("topology JSON lacks networks/membership: %s", w.Body.String())
	}
	call(http.MethodPost, "/api/traces?context=planned&planId="+p.ID, fmt.Sprintf(`{"mode":"distribution","device":%q}`, p.Equipment[0].ID), 200)
	call(http.MethodPost, "/api/traces?context=installed", fmt.Sprintf(`{"mode":"distribution","device":%q}`, p.Equipment[0].ID), 422)
	call("POST", path, `{"type":"add_cable","expectedRevision":"3","extra":true}`, 400)
	call("POST", "/api/plans/missing/commands", `{"type":"add_cable","expectedRevision":"1"}`, 404)
}

// allowed: governance.For for the signed-in actor, on GET /api/plans and
// GET /api/plans/{id}, computed per request.
func TestPlansCarryAllowed(t *testing.T) {
	requested := govPlan("q", pat)
	requested.RequestedBy = pat
	requested.Approval = &planning.Approval{State: planning.ApprovalRequested}
	lapsed := govPlan("r", &planning.UserRef{ID: "user-gone", DisplayName: "Gil Gone"})
	lapsed.OwnerLapsed = true
	h := govServer(newGovRepo(govPlan("p", pat), requested, lapsed))
	get := func(id, tok string) map[string]any {
		t.Helper()
		return allowedOf(t, planOf(t, send(h, "GET", "/api/plans/"+id, "", tok, nil)))
	}
	want := func(name string, got map[string]any, on string, reason string) {
		t.Helper()
		for _, k := range []string{"edit", "rebase", "request", "withdraw", "sendBack", "record", "delete", "takeOver"} {
			if got[k] != strings.Contains(" "+on+" ", " "+k+" ") {
				t.Errorf("%s: %s = %v (all: %v)", name, k, got[k], got)
			}
		}
		if r, _ := got["reason"].(string); r != reason {
			t.Errorf("%s: reason %q, want %q", name, r, reason)
		}
	}
	want("a Viewer", get("p", "tok-viewer"), "", "role")
	want("the owner Planner, plain", get("p", "tok-planner"), "edit rebase request delete", "")
	want("another Planner, plain", get("p", "tok-planner2"), "edit rebase delete", "draft_owner")
	want("another Planner, requested", get("q", "tok-planner2"), "", "draft_waiting")
	want("the owner Planner, requested", get("q", "tok-planner"), "edit rebase withdraw delete", "already_requested")
	want("an Editor, requested", get("q", "tok-editor"), "rebase sendBack record", "draft_waiting")
	want("an Editor, another's plain draft", get("p", "tok-editor"), "edit rebase delete", "record_not_requested")

	var list []map[string]any
	a := send(h, "GET", "/api/plans", "", "tok-editor", nil)
	if err := json.Unmarshal([]byte(a.Raw), &list); err != nil || len(list) != 3 {
		t.Fatalf("list: %v %s", err, a.Raw)
	}
	want("the list, an Editor, requested", allowedOf(t, list[1]), "rebase sendBack record", "draft_waiting")
	want("the list, an Editor, a lapsed owner's draft", allowedOf(t, list[2]), "edit rebase delete takeOver", "record_not_requested")

	// reasons: one {code, message, fields?} per action that is off, none for
	// an allowed one.
	al := get("q", "tok-editor")
	reasons, _ := al["reasons"].(map[string]any)
	if len(reasons) != 5 {
		t.Fatalf("reasons: %v", reasons)
	}
	for _, k := range []string{"rebase", "sendBack", "record"} {
		if _, ok := reasons[k]; ok {
			t.Errorf("an allowed action has a reason: %s", k)
		}
	}
	edit, _ := reasons["edit"].(map[string]any)
	fields, _ := edit["fields"].(map[string]any)
	if edit["code"] != "draft_waiting" || edit["message"] != "Pat Planner's draft waits for approval. Only Pat Planner can change it now." || fields["owner"] != "Pat Planner" {
		t.Fatalf("edit reason: %v", edit)
	}
	take, _ := reasons["takeOver"].(map[string]any)
	if take["code"] != "owner_active" {
		t.Fatalf("takeOver reason: %v", take)
	}
	if r, _ := get("p", "tok-planner")["reasons"].(map[string]any); len(r) != 4 || r["edit"] != nil {
		t.Fatalf("the owner's reasons: %v", r)
	}
	// allowed is computed, never stored: the repository's plan has none.
	if p, _ := newGovRepo(govPlan("p", pat)).Plan(context.Background(), "p"); strings.Contains(fmt.Sprint(p), "allowed") {
		t.Fatal("stored")
	}
}

// An old client's record body with recordedBy is refused like any unknown field.
func TestRecordWithRecordedByIs400(t *testing.T) {
	h := govServer(newGovRepo(govPlan("p", eden)))
	a := send(h, "POST", "/api/plans/p/record", `{"expectedRevision":"1","note":"done","recordedBy":"Eden"}`, "tok-editor", app)
	if a.Code != 400 {
		t.Fatalf("%d %s", a.Code, a.Raw)
	}
}
