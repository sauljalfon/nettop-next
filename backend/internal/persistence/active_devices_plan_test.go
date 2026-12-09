package persistence

import (
	"context"
	"errors"
	"reflect"
	"testing"

	"nettop.local/backend/internal/planning"
	"nettop.local/backend/internal/topology"
)

func addCmd(rev string, in planning.EquipmentInput) planning.Command {
	return planning.Command{Type: "add_equipment", ExpectedRevision: rev, Equipment: &in}
}

func newDraft(t *testing.T, s *Store, name string) planning.Plan {
	t.Helper()
	p, err := s.CreatePlan(context.Background(), name, installedRevision(t, s))
	if err != nil {
		t.Fatal(err)
	}
	return p
}

func send(t *testing.T, s *Store, p planning.Plan, c planning.Command) planning.Plan {
	t.Helper()
	c.ExpectedRevision = p.Revision
	next, err := s.Command(context.Background(), p.ID, c)
	if err != nil {
		t.Fatalf("%s: %v", c.Type, err)
	}
	return next
}

// Review focus 1: an overlay stored today (no deviceType, no half, no extra networks) opens,
// checks, rebases and records after migration 013, full width, as switch and panel.
func TestAD02StoredOverlayFromBefore2bOpensChecksRebasesAndRecords(t *testing.T) {
	s, _ := seeded(t, otherDraft())
	ctx := context.Background()
	const stored = `{"id":"old","name":"Old","baseRevision":"acceptance-1","revision":"1",
	 "equipment":[{"id":"old-sw","name":"OLD-SW","kind":"switch","role":"access","networkId":"net-a","rackId":"rack-a03","unit":5,"height":1},
	              {"id":"old-pnl","name":"OLD-PNL","kind":"panel","role":"passive","rackId":"rack-a03","unit":6,"height":1}],
	 "updates":[],"removals":{},"subpanels":[],
	 "endpoints":[{"id":"old-sw:p1","equipmentId":"old-sw","label":"Port 1"},
	              {"id":"old-pnl:p1:front","equipmentId":"old-pnl","label":"1 · front","position":1,"side":"front"},
	              {"id":"old-pnl:p1:rear","equipmentId":"old-pnl","label":"1 · rear","position":1,"side":"rear"}],
	 "links":[{"id":"old-pnl:p1:bridge","a":"old-pnl:p1:front","b":"old-pnl:p1:rear","kind":"internal"}]}`
	if _, err := s.pool.Exec(ctx, `INSERT INTO plans(id,name,base_revision,revision,additions) VALUES('old','Old','acceptance-1',1,$1::jsonb)`, stored); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Plan(ctx, "old"); err != nil {
		t.Fatal(err)
	}
	if stale, conflicts, err := s.CheckPlan(ctx, "old"); err != nil || stale || len(conflicts) != 0 {
		t.Fatalf("check: stale %v conflicts %+v err %v", stale, conflicts, err)
	}
	// Record another draft first, so "old" is stale and must be rebased.
	if _, _, err := s.Record(ctx, "other", "1", "first", "Tester"); err != nil {
		t.Fatal(err)
	}
	if stale, conflicts, err := s.CheckPlan(ctx, "old"); err != nil || !stale || len(conflicts) != 0 {
		t.Fatalf("check after another record: stale %v conflicts %+v err %v", stale, conflicts, err)
	}
	rebased, err := s.Rebase(ctx, "old", "1")
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := s.Record(ctx, "old", rebased.Revision, "old draft", "Tester"); err != nil {
		t.Fatal(err)
	}
	got, err := s.Installed(ctx)
	if err != nil {
		t.Fatal(err)
	}
	seen := 0
	for _, e := range got.Equipment {
		switch e.ID {
		case "old-sw":
			seen++
			if e.DeviceType != "switch" || e.Half != "" || e.Kind != "switch" {
				t.Fatalf("old-sw = %+v", e)
			}
			if got := slotsOfEquipment(t, s, e.ID); !reflect.DeepEqual(got, []string{"5:left", "5:right"}) {
				t.Fatalf("old-sw slots = %v", got)
			}
		case "old-pnl":
			seen++
			if e.DeviceType != "panel" || e.Half != "" {
				t.Fatalf("old-pnl = %+v", e)
			}
			if got := slotsOfEquipment(t, s, e.ID); !reflect.DeepEqual(got, []string{"6:left", "6:right"}) {
				t.Fatalf("old-pnl slots = %v", got)
			}
		}
	}
	if seen != 2 {
		t.Fatalf("recorded equipment found: %d", seen)
	}
	occupancyIsConsistent(t, s)
}

// AD-02: a recorded router with two networks and a half pair reach the database and
// the next snapshot; a later draft that deletes the router takes its extra network with it.
func TestAD02RecordRouterNetworksAndHalfPair(t *testing.T) {
	s, _ := seeded(t)
	ctx := context.Background()
	p := newDraft(t, s, "Active devices")
	rtr := planning.EquipmentInput{Name: "RTR-01", Kind: "switch", DeviceType: "router", Role: "backbone", NetworkIDs: []string{"net-b", "net-a"}, RackID: "rack-a03", Unit: 3, Height: 1, PortCount: 4}
	srv := planning.EquipmentInput{Name: "SRV-01", Kind: "switch", DeviceType: "server", NetworkID: "net-a", Half: "left", RackID: "rack-a03", Unit: 4, Height: 1, PortCount: 2}
	wlc := planning.EquipmentInput{Name: "WLC-01", Kind: "switch", DeviceType: "other", DeviceText: "Wireless controller", NetworkID: "net-b", Half: "right", RackID: "rack-a03", Unit: 4, Height: 1, PortCount: 2}
	lc := planning.EquipmentInput{Name: "LC-01", Kind: "panel", DeviceType: "lancast", RackID: "rack-a03", Unit: 5, Height: 1, PortCount: 1}
	for _, in := range []planning.EquipmentInput{rtr, srv, wlc, lc} {
		p = send(t, s, p, addCmd(p.Revision, in))
	}
	proposed := snapshotOf(t, s, p.ID)
	if _, _, err := s.Record(ctx, p.ID, p.Revision, "router and halves", "Tester"); err != nil {
		t.Fatal(err)
	}
	got, err := s.Installed(ctx)
	if err != nil {
		t.Fatal(err)
	}
	byName := map[string]topology.Equipment{}
	for _, e := range got.Equipment {
		byName[e.Name] = e
	}
	r := byName["RTR-01"]
	if r.DeviceType != "router" || r.NetworkID != "net-a" || r.Role != "backbone" {
		t.Fatalf("router = %+v", r)
	}
	if !reflect.DeepEqual(got.EquipmentNetworks, []topology.EquipmentNetwork{{EquipmentID: r.ID, NetworkID: "net-b"}}) {
		t.Fatalf("extra networks = %+v", got.EquipmentNetworks)
	}
	if !reflect.DeepEqual(got.EquipmentNetworks, proposed.EquipmentNetworks) {
		t.Fatalf("installed extras differ from the proposal: %+v vs %+v", got.EquipmentNetworks, proposed.EquipmentNetworks)
	}
	if e := byName["SRV-01"]; e.Half != "left" || !reflect.DeepEqual(slotsOfEquipment(t, s, e.ID), []string{"4:left"}) {
		t.Fatalf("SRV-01 = %+v", e)
	}
	if e := byName["WLC-01"]; e.Half != "right" || e.DeviceText != "Wireless controller" || !reflect.DeepEqual(slotsOfEquipment(t, s, e.ID), []string{"4:right"}) {
		t.Fatalf("WLC-01 = %+v", e)
	}
	if e := byName["LC-01"]; e.DeviceType != "lancast" || e.Role != "passive" {
		t.Fatalf("LC-01 = %+v", e)
	}
	occupancyIsConsistent(t, s)

	// A draft moves WLC-01 onto the left half of U6 (free) and deletes the router.
	q2 := newDraft(t, s, "Move and delete")
	q2 = send(t, s, q2, planning.Command{Type: "move_equipment", Placement: &planning.PlacementInput{EquipmentID: byName["WLC-01"].ID, RackID: "rack-a03", Unit: 6, Half: "left"}})
	q2 = send(t, s, q2, planning.Command{Type: "delete_equipment", Target: &planning.TargetInput{ID: r.ID}})
	if _, _, err := s.Record(ctx, q2.ID, q2.Revision, "moved a half, deleted the router", "Tester"); err != nil {
		t.Fatal(err)
	}
	after, err := s.Installed(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if len(after.EquipmentNetworks) != 0 {
		t.Fatalf("the deleted router keeps networks: %+v", after.EquipmentNetworks)
	}
	for _, e := range after.Equipment {
		if e.ID == byName["WLC-01"].ID && (e.Unit != 6 || e.Half != "left") {
			t.Fatalf("WLC-01 after the move = %+v", e)
		}
	}
	if got := slotsOfEquipment(t, s, byName["WLC-01"].ID); !reflect.DeepEqual(got, []string{"6:left"}) {
		t.Fatalf("moved half slots = %v", got)
	}
	occupancyIsConsistent(t, s)
}

// Review focus 2: a move onto a taken half is a named error, never a database one.
func TestAD02MoveOntoATakenHalfIsANamedError(t *testing.T) {
	s, _ := seeded(t)
	ctx := context.Background()
	p := newDraft(t, s, "Halves")
	srv := planning.EquipmentInput{Name: "SRV-01", Kind: "switch", DeviceType: "server", NetworkID: "net-a", Half: "left", RackID: "rack-a03", Unit: 4, Height: 1, PortCount: 2}
	wlc := srv
	wlc.Name, wlc.Half = "SRV-02", "right"
	p = send(t, s, p, addCmd(p.Revision, srv))
	p = send(t, s, p, addCmd(p.Revision, wlc))
	if _, _, err := s.Record(ctx, p.ID, p.Revision, "halves", "Tester"); err != nil {
		t.Fatal(err)
	}
	snap, _ := s.Installed(ctx)
	var edge string
	for _, e := range snap.Equipment {
		if e.Name == "EDGE-17" {
			edge = e.ID
		}
	}
	q := newDraft(t, s, "Collide")
	_, err := s.Command(ctx, q.ID, planning.Command{Type: "move_equipment", ExpectedRevision: q.Revision, Placement: &planning.PlacementInput{EquipmentID: edge, RackID: "rack-a03", Unit: 4}})
	if !errors.Is(err, planning.ErrInvalid) || err.Error() != "invalid plan command: U4 of Rack A03 has SRV-01 and SRV-02" {
		t.Fatalf("err = %v", err)
	}
}

// Review focus 3: a draft that adds a router in Network B makes Network B's usage name that draft.
func TestAD02DraftWithARouterInNetworkBCountsInItsUsage(t *testing.T) {
	s, _ := seeded(t)
	ctx := context.Background()
	p := newDraft(t, s, "Router draft")
	rtr := planning.EquipmentInput{Name: "RTR-01", Kind: "switch", DeviceType: "router", Role: "backbone", NetworkIDs: []string{"net-a", "net-b"}, RackID: "rack-a03", Unit: 3, Height: 1, PortCount: 4}
	p = send(t, s, p, addCmd(p.Revision, rtr))
	before := usageOf(t, s, "net-b")
	if len(before.Drafts) != 1 || before.Drafts[0].PlanID != p.ID || before.Drafts[0].Name != "Router draft" {
		t.Fatalf("net-b usage = %+v", before)
	}
	// ... and also in Network A, where it is the router's own network.
	if a := usageOf(t, s, "net-a"); len(a.Drafts) != 1 || a.Drafts[0].PlanID != p.ID {
		t.Fatalf("net-a usage = %+v", a)
	}
	var inUse *topology.NetworkInUseError
	if err := s.DeleteNetwork(ctx, "net-b"); !errors.As(err, &inUse) || len(inUse.Usage.Drafts) != 1 {
		t.Fatalf("DeleteNetwork = %v", err)
	}
	// A network C the router does not tick is not used by it.
	c := newNet(t, s, "Network C")
	if u := usageOf(t, s, c.ID); len(u.Drafts) != 0 || u.Installed != 0 {
		t.Fatalf("network C usage = %+v", u)
	}
}
