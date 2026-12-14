package httpapi

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"testing"

	"nettop.local/backend/internal/acceptance"
	"nettop.local/backend/internal/topology"
)

func decodeBody[T any](t *testing.T, w *httptest.ResponseRecorder) T {
	t.Helper()
	var v T
	if err := json.Unmarshal(w.Body.Bytes(), &v); err != nil {
		t.Fatalf("%v: %s", err, w.Body.String())
	}
	return v
}

func errorOf(t *testing.T, w *httptest.ResponseRecorder) string {
	t.Helper()
	return decodeBody[map[string]string](t, w)["error"]
}

// PHY-14 over HTTP: a saved position is returned by the next read.
func TestPHY14LayoutRoundTripOverHTTP(t *testing.T) {
	call := newCaller(t, handlerFor(t, acceptance.Installed()))
	empty := decodeBody[topology.SiteLayout](t, call("GET", "/api/sites/site-main-campus/layout", "", 200))
	if empty.SiteID != "site-main-campus" || empty.Positions == nil || len(empty.Positions) != 0 {
		t.Fatalf("an unsaved site has an empty list: %+v", empty)
	}
	w := call("PUT", "/api/sites/site-main-campus/layout/nodes/node-north-sub-main", `{"x":120.5,"y":-3}`, 200)
	if got := decodeBody[topology.NodePosition](t, w); got != (topology.NodePosition{NodeID: "node-north-sub-main", X: 120.5, Y: -3}) {
		t.Fatalf("PUT echoes the saved position: %+v", got)
	}
	call("PUT", "/api/sites/site-main-campus/layout/nodes/node-north-sub-main", `{"x":1,"y":2}`, 200) // last write wins
	got := decodeBody[topology.SiteLayout](t, call("GET", "/api/sites/site-main-campus/layout", "", 200))
	want := []topology.NodePosition{{NodeID: "node-north-sub-main", X: 1, Y: 2}}
	if !reflect.DeepEqual(got.Positions, want) {
		t.Fatalf("got %+v, want %+v", got.Positions, want)
	}
	if other := decodeBody[topology.SiteLayout](t, call("GET", "/api/sites/site-dr/layout", "", 200)); len(other.Positions) != 0 {
		t.Fatalf("another site is unaffected: %+v", other)
	}
}

// PHY-15 over HTTP: documented statuses, nothing persisted.
func TestPHY15LayoutRejectionsOverHTTP(t *testing.T) {
	call := newCaller(t, handlerFor(t, acceptance.Installed()))
	node := "/api/sites/site-main-campus/layout/nodes/node-north-sub-main"
	for _, c := range []struct{ method, path, body string }{
		{"GET", "/api/sites/site-gone/layout", ""},
		{"PUT", "/api/sites/site-gone/layout/nodes/node-north-sub-main", `{"x":1,"y":1}`},
		{"DELETE", "/api/sites/site-gone/layout", ""},
	} {
		if msg := errorOf(t, call(c.method, c.path, c.body, 404)); !strings.Contains(msg, "Site not found") {
			t.Errorf("%s %s: %q", c.method, c.path, msg)
		}
	}
	for name, c := range map[string]struct{ path, body string }{
		"node of another site": {"/api/sites/site-main-campus/layout/nodes/node-dr-access", `{"x":1,"y":1}`},
		"unknown node":         {"/api/sites/site-main-campus/layout/nodes/node-gone", `{"x":1,"y":1}`},
		"missing y":            {node, `{"x":1}`},
		"missing both":         {node, `{}`},
		"x not a number":       {node, `{"x":"5","y":1}`},
		"null":                 {node, `{"x":null,"y":1}`},
		"overflow":             {node, `{"x":1e999,"y":1}`},
		"above range":          {node, `{"x":1000001,"y":0}`},
		"below range":          {node, `{"x":0,"y":-1000001}`},
	} {
		call("PUT", c.path, c.body, 422)
		_ = name
	}
	call("PUT", node, `{"x":1,"y":1,"z":1}`, 400)
	call("PUT", node, `{"x":1,"y":`, 400)
	call("PUT", node, `{"x":1,"y":1} {}`, 400)
	call("PUT", node, `{"x":1000000,"y":-1000000}`, 200)
	got := decodeBody[topology.SiteLayout](t, call("GET", "/api/sites/site-main-campus/layout", "", 200))
	if !reflect.DeepEqual(got.Positions, []topology.NodePosition{{NodeID: "node-north-sub-main", X: 1_000_000, Y: -1_000_000}}) {
		t.Fatalf("rejected requests persisted something: %+v", got)
	}
}

// PHY-16 over HTTP: no revision or plan changes.
func TestPHY16LayoutAndNetworkWritesKeepRevisionsAndPlansOverHTTP(t *testing.T) {
	call := newCaller(t, handlerFor(t, acceptance.Installed()))
	plan := string(call("POST", "/api/plans", `{"name":"Draft","expectedBaseRevision":"acceptance-1"}`, 201).Body.Bytes())
	var p struct{ ID string }
	_ = json.Unmarshal([]byte(plan), &p)
	revisions := func() [3]string {
		installed := decodeBody[topology.Snapshot](t, call("GET", "/api/topology?context=installed", "", 200))
		planned := decodeBody[topology.Snapshot](t, call("GET", "/api/topology?context=planned&planId="+p.ID, "", 200))
		return [3]string{installed.Revision, planned.Revision, string(call("GET", "/api/plans", "", 200).Body.Bytes())}
	}
	before := revisions()
	call("PUT", "/api/sites/site-main-campus/layout/nodes/node-building-a", `{"x":5,"y":6}`, 200)
	call("DELETE", "/api/sites/site-main-campus/layout", "", 204)
	created := decodeBody[topology.Network](t, call("POST", "/api/networks", `{"name":"Network C"}`, 201))
	call("PATCH", "/api/networks/"+created.ID, `{"name":"Network Z"}`, 200)
	if after := revisions(); after != before {
		t.Fatalf("revisions or plans changed:\n%v\n%v", before, after)
	}
	// An older pinned trace revision still matches.
	call("POST", "/api/traces?expectedRevision=acceptance-1", `{"mode":"distribution","device":"edge-17"}`, 200)
}

// PHY-17 over HTTP.
func TestPHY17ResetOverHTTPRemovesOnlyThatSite(t *testing.T) {
	call := newCaller(t, handlerFor(t, acceptance.Installed()))
	call("PUT", "/api/sites/site-main-campus/layout/nodes/node-building-a", `{"x":5,"y":6}`, 200)
	call("PUT", "/api/sites/site-dr/layout/nodes/node-dr-access", `{"x":7,"y":8}`, 200)
	if w := call("DELETE", "/api/sites/site-main-campus/layout", "", 204); w.Body.Len() != 0 {
		t.Fatalf("204 has no body: %q", w.Body.String())
	}
	if got := decodeBody[topology.SiteLayout](t, call("GET", "/api/sites/site-main-campus/layout", "", 200)); len(got.Positions) != 0 {
		t.Fatalf("not reset: %+v", got)
	}
	if got := decodeBody[topology.SiteLayout](t, call("GET", "/api/sites/site-dr/layout", "", 200)); len(got.Positions) != 1 {
		t.Fatalf("DR lost its position: %+v", got)
	}
}

func TestNET01CreateNetworkOverHTTP(t *testing.T) {
	call := newCaller(t, handlerFor(t, acceptance.Installed()))
	created := decodeBody[topology.Network](t, call("POST", "/api/networks", `{"name":" Network C "}`, 201))
	if created.Name != "Network C" || !strings.HasPrefix(created.ID, "network-") {
		t.Fatalf("%+v", created)
	}
	s := decodeBody[topology.Snapshot](t, call("GET", "/api/topology?context=installed", "", 200))
	ids := []string{}
	for _, n := range s.Networks {
		ids = append(ids, n.ID)
	}
	if !reflect.DeepEqual(ids, []string{"net-a", "net-b", created.ID}) {
		t.Fatalf("snapshot networks in creation order: %v", ids)
	}
}

func TestNET02RenameNetworkOverHTTP(t *testing.T) {
	call := newCaller(t, handlerFor(t, acceptance.Installed()))
	got := decodeBody[topology.Network](t, call("PATCH", "/api/networks/net-a", `{"name":"Campus A"}`, 200))
	if got != (topology.Network{ID: "net-a", Name: "Campus A", Color: "#2f6fdb"}) {
		t.Fatalf("%+v", got)
	}
	s := decodeBody[topology.Snapshot](t, call("GET", "/api/topology?context=installed", "", 200))
	if s.Networks[0] != (topology.Network{ID: "net-a", Name: "Campus A", Color: "#2f6fdb"}) || s.Networks[1].ID != "net-b" {
		t.Fatalf("%+v", s.Networks)
	}
	for _, e := range s.Equipment {
		if e.ID == "edge-17" && e.NetworkID != "net-a" {
			t.Fatalf("membership changed: %+v", e)
		}
	}
}

func TestNET03NetworkRejectionsOverHTTP(t *testing.T) {
	call := newCaller(t, handlerFor(t, acceptance.Installed()))
	long := fmt.Sprintf(`{"name":%q}`, strings.Repeat("x", 65))
	for _, c := range []struct {
		method, path, body string
		status             int
	}{
		{"POST", "/api/networks", `{"name":""}`, 422},
		{"POST", "/api/networks", `{"name":"   "}`, 422},
		{"POST", "/api/networks", `{}`, 422},
		{"POST", "/api/networks", long, 422},
		{"POST", "/api/networks", `{"name":"network A"}`, 409},
		{"POST", "/api/networks", `{"name":"Network C","color":"red"}`, 422},
		{"PATCH", "/api/networks/net-b", `{}`, 422},
		{"PATCH", "/api/networks/net-b", `{"color":"#12"}`, 422},
		{"PATCH", "/api/networks/net-gone", `{"color":"#123456"}`, 404},
		{"POST", "/api/networks", `not json`, 400},
		{"PATCH", "/api/networks/net-b", `{"name":" NETWORK a "}`, 409},
		{"PATCH", "/api/networks/net-b", `{"name":""}`, 422},
		{"PATCH", "/api/networks/net-b", long, 422},
		{"PATCH", "/api/networks/net-b", `{"name":"B","id":"x"}`, 400},
		{"PATCH", "/api/networks/net-gone", `{"name":"Whatever"}`, 404},
	} {
		w := call(c.method, c.path, c.body, c.status)
		if msg := errorOf(t, w); msg == "" {
			t.Errorf("%s %s %s: no error message", c.method, c.path, c.body)
		}
	}
	s := decodeBody[topology.Snapshot](t, call("GET", "/api/topology?context=installed", "", 200))
	if len(s.Networks) != 2 || s.Networks[0].Name != "Network A" || s.Networks[1].Name != "Network B" {
		t.Fatalf("rejected requests changed networks: %+v", s.Networks)
	}
	// Delete is not part of this API.
	call("DELETE", "/api/networks/net-a", "", 409)
}

// layoutFake records what the handlers pass to the repository.
type layoutFake struct {
	Repository
	err                  error
	siteID, nodeID, name string
	x, y                 float64
	color                string
	namePtr, colorPtr    *string
	usage                topology.NetworkUsage
}

func (f *layoutFake) SiteLayout(_ context.Context, site string) (topology.SiteLayout, error) {
	f.siteID = site
	return topology.SiteLayout{SiteID: site, Positions: []topology.NodePosition{}}, f.err
}
func (f *layoutFake) SaveNodePosition(_ context.Context, site, node string, x, y float64) error {
	f.siteID, f.nodeID, f.x, f.y = site, node, x, y
	return f.err
}
func (f *layoutFake) ResetSiteLayout(_ context.Context, site string) error {
	f.siteID = site
	return f.err
}
func (f *layoutFake) CreateNetwork(_ context.Context, name, color string) (topology.Network, error) {
	f.name, f.color = name, color
	return topology.Network{ID: "network-x", Name: name, Color: color}, f.err
}
func (f *layoutFake) UpdateNetwork(_ context.Context, id string, name, color *string) (topology.Network, error) {
	f.nodeID, f.namePtr, f.colorPtr = id, name, color
	return topology.Network{ID: id}, f.err
}

func (f *layoutFake) NetworkUsage(_ context.Context, id string) (topology.NetworkUsage, error) {
	f.nodeID = id
	return f.usage, f.err
}
func (f *layoutFake) DeleteNetwork(_ context.Context, id string) error {
	f.nodeID = id
	return f.err
}

func TestNetworkUsageAndRemoveHandlersWithoutADatabase(t *testing.T) {
	f := &layoutFake{usage: topology.NetworkUsage{Installed: 12, Drafts: []topology.DraftUse{{PlanID: "p1", Name: "Expansion", Switches: 2}}}}
	call := newCaller(t, newTestServer(f, "dev"))
	w := call("GET", "/api/networks/net-b/usage", "", 200)
	if f.nodeID != "net-b" || w.Body.String() != `{"installed":12,"drafts":[{"planId":"p1","name":"Expansion","switches":2}]}`+"\n" {
		t.Fatalf("%q %q", f.nodeID, w.Body.String())
	}
	f.usage = topology.NetworkUsage{Drafts: []topology.DraftUse{}}
	if w = call("GET", "/api/networks/net-c/usage", "", 200); w.Body.String() != `{"installed":0,"drafts":[]}`+"\n" {
		t.Fatal(w.Body.String())
	}
	if w = call("DELETE", "/api/networks/net-c", "", 204); w.Body.Len() != 0 || f.nodeID != "net-c" {
		t.Fatalf("%q %q", w.Body.String(), f.nodeID)
	}
	f.err = &topology.NetworkInUseError{Network: topology.Network{ID: "net-b", Name: "Network B"}, Usage: topology.NetworkUsage{Installed: 12, Drafts: []topology.DraftUse{{PlanID: "p1", Name: "Expansion", Switches: 2}}}}
	w = call("DELETE", "/api/networks/net-b", "", 409)
	got := decodeBody[struct {
		Error string                `json:"error"`
		Usage topology.NetworkUsage `json:"usage"`
	}](t, w)
	if got.Error != "Network B is used by 12 devices and by 2 devices in the draft Expansion" || got.Usage.Installed != 12 || len(got.Usage.Drafts) != 1 || got.Usage.Drafts[0].PlanID != "p1" {
		t.Fatalf("%+v", got)
	}
	f.err = fmt.Errorf("%w: net-x", topology.ErrNetworkNotFound)
	call("GET", "/api/networks/net-x/usage", "", 404)
	call("DELETE", "/api/networks/net-x", "", 404)
}

func TestLayoutAndNetworkHandlersMapRepositoryErrorsWithoutADatabase(t *testing.T) {
	f := &layoutFake{}
	call := newCaller(t, newTestServer(f, "dev"))
	call("PUT", "/api/sites/s1/layout/nodes/n1", `{"x":1.5,"y":-2}`, 200)
	if f.siteID != "s1" || f.nodeID != "n1" || f.x != 1.5 || f.y != -2 {
		t.Fatalf("handler passed %+v", f)
	}
	call("PATCH", "/api/networks/n9", `{"name":"  X "}`, 200)
	if f.nodeID != "n9" || f.namePtr == nil || *f.namePtr != "  X " || f.colorPtr != nil {
		t.Fatalf("handler passed %+v", f)
	}
	call("PATCH", "/api/networks/n9", `{"color":"#ABCDEF"}`, 200)
	if f.namePtr != nil || f.colorPtr == nil || *f.colorPtr != "#ABCDEF" {
		t.Fatalf("handler passed %+v", f)
	}
	w := call("POST", "/api/networks", `{"name":"N","color":"#abcdef"}`, 201)
	if got := decodeBody[topology.Network](t, w); got.Color != "#abcdef" || f.color != "#abcdef" {
		t.Fatalf("%+v %q", got, f.color)
	}
	for _, c := range []struct {
		err    error
		status int
	}{
		{fmt.Errorf("%w: s", topology.ErrSiteNotFound), 404},
		{fmt.Errorf("%w: n", topology.ErrNetworkNotFound), 404},
		{fmt.Errorf("%w: dup", topology.ErrDuplicateName), 409},
		{fmt.Errorf("%w: bad", topology.ErrInvalidInput), 422},
		{fmt.Errorf("connection reset"), 500},
	} {
		f.err = c.err
		call("PUT", "/api/sites/s1/layout/nodes/n1", `{"x":1,"y":1}`, c.status)
		call("POST", "/api/networks", `{"name":"N"}`, c.status)
	}
	var _ http.Handler = newTestServer(f, "dev")
}

func TestRackLayoutRoundTripOverHTTP(t *testing.T) {
	call := newCaller(t, handlerFor(t, acceptance.Installed()))
	path := "/api/nodes/node-main-distribution/rack-layout"
	if w := call("GET", path, "", 200); w.Body.String() != `{"nodeId":"node-main-distribution","places":[]}`+"\n" {
		t.Fatalf("an unarranged node has an empty list: %s", w.Body.String())
	}
	if w := call("PUT", path, `{"nodeId":"node-main-distribution","places":[{"rackId":"rack-core-03","row":2,"col":1},{"rackId":"rack-core-01","row":1,"col":5}]}`, 204); w.Body.Len() != 0 {
		t.Fatalf("204 has no body: %q", w.Body.String())
	}
	got := decodeBody[topology.NodeRackLayout](t, call("GET", path, "", 200))
	want := topology.NodeRackLayout{NodeID: "node-main-distribution", Places: []topology.RackPlace{{RackID: "rack-core-01", Row: 1, Col: 5}, {RackID: "rack-core-03", Row: 2, Col: 1}}}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %+v, want %+v", got, want)
	}
	call("PUT", path, `{"places":[{"rackId":"rack-core-02","row":1,"col":1}]}`, 204) // the whole arrangement is replaced
	got = decodeBody[topology.NodeRackLayout](t, call("GET", path, "", 200))
	if !reflect.DeepEqual(got.Places, []topology.RackPlace{{RackID: "rack-core-02", Row: 1, Col: 1}}) {
		t.Fatalf("last write wins: %+v", got.Places)
	}
}

func TestRackLayoutRejectionsOverHTTP(t *testing.T) {
	call := newCaller(t, handlerFor(t, acceptance.Installed()))
	path := "/api/nodes/node-main-distribution/rack-layout"
	call("PUT", path, `{"places":[{"rackId":"rack-core-01","row":1,"col":1}]}`, 204)
	for _, c := range []struct{ method, path, body string }{
		{"GET", "/api/nodes/node-gone/rack-layout", ""},
		{"PUT", "/api/nodes/node-gone/rack-layout", `{"places":[]}`},
		{"PUT", "/api/nodes/node-gone/rack-layout", `{"places":[{"rackId":"rack-core-02","row":0,"col":9}]}`},
	} {
		if msg := errorOf(t, call(c.method, c.path, c.body, 404)); !strings.Contains(msg, "Node not found") {
			t.Errorf("%s %s: %q", c.method, c.path, msg)
		}
	}
	for name, body := range map[string]string{
		"col 0":                `{"places":[{"rackId":"rack-core-02","row":1,"col":0}]}`,
		"col 6":                `{"places":[{"rackId":"rack-core-02","row":1,"col":6}]}`,
		"row 0":                `{"places":[{"rackId":"rack-core-02","row":0,"col":1}]}`,
		"two racks in a place": `{"places":[{"rackId":"rack-core-02","row":1,"col":2},{"rackId":"rack-core-03","row":1,"col":2}]}`,
		"a rack twice":         `{"places":[{"rackId":"rack-core-02","row":1,"col":2},{"rackId":"rack-core-02","row":1,"col":3}]}`,
		"rack of another node": `{"places":[{"rackId":"rack-dr01","row":1,"col":2}]}`,
		"empty rackId":         `{"places":[{"rackId":"","row":1,"col":2}]}`,
		"places missing":       `{}`,
		"another node's id":    `{"nodeId":"node-dr-access","places":[]}`,
	} {
		if msg := errorOf(t, call("PUT", path, body, 422)); msg == "" {
			t.Errorf("%s: no error message", name)
		}
	}
	call("PUT", path, `{"places":[],"extra":1}`, 400)
	call("PUT", path, `{"places":[{"rackId":"rack-core-02","row":"1","col":1}]}`, 400)
	call("PUT", path, `{"places":[`, 400)
	got := decodeBody[topology.NodeRackLayout](t, call("GET", path, "", 200))
	if !reflect.DeepEqual(got.Places, []topology.RackPlace{{RackID: "rack-core-01", Row: 1, Col: 1}}) {
		t.Fatalf("rejected requests persisted something: %+v", got.Places)
	}
}
