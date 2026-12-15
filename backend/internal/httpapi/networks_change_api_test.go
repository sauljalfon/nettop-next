package httpapi

import (
	"encoding/json"
	"strings"
	"testing"

	"nettop.local/backend/internal/planning"
)

// set_networks over HTTP: the top-level networkIds decodes strictly and changes
// a router the plan adds; networkIds on another command, an unknown field and
// set_networks inside a batch are 422 and leave the draft unchanged.
func TestSetNetworksContractOverHTTP(t *testing.T) {
	repo := &memoryRepo{plan: planning.Plan{ID: "p", BaseRevision: "acceptance-1", Revision: "1"}}
	call := newCaller(t, newTestServer(repo, "dev"))
	path := "/api/plans/p/commands"
	call("POST", path, `{"type":"add_equipment","expectedRevision":"1","equipment":{"name":"RTR-01","kind":"switch","deviceType":"router","networkIds":["net-a","net-b"],"rackId":"rack-a03","unit":3,"height":1,"portCount":2}}`, 200)
	id := repo.plan.Equipment[0].ID

	w := call("POST", path, `{"type":"set_networks","expectedRevision":"2","target":{"id":"`+id+`"},"networkIds":["net-b"]}`, 200)
	var got planning.Plan
	if err := json.Unmarshal(w.Body.Bytes(), &got); err != nil {
		t.Fatal(err)
	}
	if got.Equipment[0].NetworkID != "net-b" || len(got.EquipmentNetworks) != 0 || len(got.NetworkChanges) != 0 {
		t.Fatalf("the added router's networks were not rewritten: %s", w.Body.String())
	}

	for _, c := range []struct{ name, body, message string }{
		{"networkIds on another command", `{"type":"add_site","expectedRevision":"3","site":{"name":"X"},"networkIds":["net-a"]}`, "add_site takes its networks inside its payload"},
		{"unknown field", `{"type":"set_networks","expectedRevision":"3","target":{"id":"` + id + `"},"networkIds":["net-a"],"networks":["net-a"]}`, ""},
		{"in a batch", `{"type":"batch","expectedRevision":"3","batch":{"commands":[{"type":"set_networks","target":{"id":"` + id + `"},"networkIds":["net-a"]}]}}`, "not allowed in a batch"},
		{"a switch", `{"type":"set_networks","expectedRevision":"3","target":{"id":"edge-17"},"networkIds":["net-a"]}`, "Only a router's or firewall's networks can be changed here."},
	} {
		t.Run(c.name, func(t *testing.T) {
			before, _ := json.Marshal(repo.plan)
			status := 422
			if c.message == "" {
				status = 400
			}
			w := call("POST", path, c.body, status)
			if !strings.Contains(w.Body.String(), c.message) {
				t.Fatalf("body %s, want %q", w.Body.String(), c.message)
			}
			if after, _ := json.Marshal(repo.plan); string(before) != string(after) {
				t.Fatal("a refused command changed the draft")
			}
		})
	}
}
