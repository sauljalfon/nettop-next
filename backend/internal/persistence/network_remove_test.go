package persistence

import (
	"context"
	"errors"
	"reflect"
	"testing"

	"nettop.local/backend/internal/planning"
	"nettop.local/backend/internal/topology"
)

func newNet(t *testing.T, s *Store, name string) topology.Network {
	t.Helper()
	n, err := s.CreateNetwork(context.Background(), name, "")
	if err != nil {
		t.Fatal(err)
	}
	return n
}

// draftWithSwitch creates a draft that adds a switch on the network.
func draftWithSwitch(t *testing.T, s *Store, draftName, netID, switchName string, unit int) planning.Plan {
	t.Helper()
	ctx := context.Background()
	rev := installedRevision(t, s)
	p, err := s.CreatePlan(ctx, draftName, rev)
	if err != nil {
		t.Fatal(err)
	}
	p, err = s.Command(ctx, p.ID, planning.Command{Type: "add_equipment", ExpectedRevision: p.Revision, Equipment: &planning.EquipmentInput{Name: switchName, Kind: "switch", Role: "access", NetworkID: netID, RackID: "rack-a03", Unit: unit, Height: 1, PortCount: 4}})
	if err != nil {
		t.Fatal(err)
	}
	return p
}

func usageOf(t *testing.T, s *Store, id string) topology.NetworkUsage {
	t.Helper()
	u, err := s.NetworkUsage(context.Background(), id)
	if err != nil {
		t.Fatal(err)
	}
	return u
}

func inUse(t *testing.T, err error) *topology.NetworkInUseError {
	t.Helper()
	var e *topology.NetworkInUseError
	if !errors.As(err, &e) {
		t.Fatalf("want *NetworkInUseError, got %v", err)
	}
	return e
}

func TestNetworkRemoveUnusedChangesNoRevision(t *testing.T) {
	s, _ := seededAcceptance(t)
	ctx := context.Background()
	plan, err := s.CreatePlan(ctx, "Draft", "acceptance-1")
	if err != nil {
		t.Fatal(err)
	}
	n := newNet(t, s, "Network C")
	rev := installedRevision(t, s)
	if u := usageOf(t, s, n.ID); u.Installed != 0 || u.Drafts == nil || len(u.Drafts) != 0 {
		t.Fatalf("%+v", u)
	}
	if err = s.DeleteNetwork(ctx, n.ID); err != nil {
		t.Fatal(err)
	}
	snap, _ := s.Installed(ctx)
	for _, x := range snap.Networks {
		if x.ID == n.ID {
			t.Fatal("network still in the snapshot")
		}
	}
	if installedRevision(t, s) != rev {
		t.Fatal("installed revision changed")
	}
	after, _ := s.Plan(ctx, plan.ID)
	if after.Revision != plan.Revision {
		t.Fatal("draft revision changed")
	}
	if err = s.DeleteNetwork(ctx, n.ID); !errors.Is(err, topology.ErrNetworkNotFound) {
		t.Fatalf("second delete: %v", err)
	}
}

func TestNetworkRemoveRefusedWhenInstalledSwitchesUseIt(t *testing.T) {
	s, _ := seededAcceptance(t)
	ctx := context.Background()
	snap, _ := s.Installed(ctx)
	want := 0
	for _, e := range snap.Equipment {
		if e.NetworkID == "net-a" {
			want++
		}
	}
	if want == 0 {
		t.Fatal("fixture has no Network A switches")
	}
	e := inUse(t, s.DeleteNetwork(ctx, "net-a"))
	if e.Usage.Installed != want || e.Network.Name != "Network A" || len(e.Usage.Drafts) != 0 || e.Usage.Drafts == nil {
		t.Fatalf("%+v", e)
	}
	if u := usageOf(t, s, "net-a"); !reflect.DeepEqual(u, e.Usage) {
		t.Fatalf("%+v vs %+v", u, e.Usage)
	}
}

func TestNetworkRemoveRefusedByADraftEvenStaleUntilDeleted(t *testing.T) {
	s, _ := seededAcceptance(t)
	ctx := context.Background()
	n := newNet(t, s, "Network C")
	draft := draftWithSwitch(t, s, "Expansion", n.ID, "NEW-1", 7)
	wantUse := topology.NetworkUsage{Drafts: []topology.DraftUse{{PlanID: draft.ID, Name: "Expansion", Switches: 1}}}
	e := inUse(t, s.DeleteNetwork(ctx, n.ID))
	if !reflect.DeepEqual(e.Usage, wantUse) {
		t.Fatalf("%+v", e.Usage)
	}
	if got := usageOf(t, s, n.ID); !reflect.DeepEqual(got, wantUse) {
		t.Fatalf("%+v", got)
	}
	// Make it stale: record another plan first.
	other, err := s.CreatePlan(ctx, "Other", installedRevision(t, s))
	if err != nil {
		t.Fatal(err)
	}
	other, err = s.Command(ctx, other.ID, planning.Command{Type: "add_site", ExpectedRevision: other.Revision, Site: &planning.SiteInput{Name: "Elsewhere"}})
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err = s.Record(ctx, other.ID, other.Revision, "done", "Tester"); err != nil {
		t.Fatal(err)
	}
	e = inUse(t, s.DeleteNetwork(ctx, n.ID))
	if !reflect.DeepEqual(e.Usage, wantUse) {
		t.Fatalf("stale: %+v", e.Usage)
	}
	if err = s.DeletePlan(ctx, draft.ID); err != nil {
		t.Fatal(err)
	}
	if err = s.DeleteNetwork(ctx, n.ID); err != nil {
		t.Fatal(err)
	}
}

func TestNetworkUsageCountsDraftsInCreationOrderAndNotPlacements(t *testing.T) {
	s, _ := seededAcceptance(t)
	ctx := context.Background()
	n := newNet(t, s, "Network C")
	first := draftWithSwitch(t, s, "First", n.ID, "NEW-1", 7)
	second := draftWithSwitch(t, s, "Second", n.ID, "NEW-2", 5)
	_, err := s.Command(ctx, second.ID, planning.Command{Type: "add_equipment", ExpectedRevision: second.Revision, Equipment: &planning.EquipmentInput{Name: "NEW-3", Kind: "switch", Role: "access", NetworkID: n.ID, RackID: "rack-a03", Unit: 4, Height: 1, PortCount: 4}})
	if err != nil {
		t.Fatal(err)
	}
	want := []topology.DraftUse{{PlanID: first.ID, Name: "First", Switches: 1}, {PlanID: second.ID, Name: "Second", Switches: 2}}
	if got := usageOf(t, s, n.ID); got.Installed != 0 || !reflect.DeepEqual(got.Drafts, want) {
		t.Fatalf("%+v", got)
	}
	// A draft that only moves an installed Network B switch does not count for Network C.
	snap, _ := s.Installed(ctx)
	var moved topology.Equipment
	for _, e := range snap.Equipment {
		if e.NetworkID == "net-b" {
			moved = e
			break
		}
	}
	mv, err := s.CreatePlan(ctx, "Mover", installedRevision(t, s))
	if err != nil {
		t.Fatal(err)
	}
	if _, err = s.Command(ctx, mv.ID, planning.Command{Type: "move_equipment", ExpectedRevision: mv.Revision, Placement: &planning.PlacementInput{EquipmentID: moved.ID, RackID: "rack-a03", Unit: 3}}); err != nil {
		t.Fatal(err)
	}
	if u := usageOf(t, s, "net-b"); len(u.Drafts) != 0 {
		t.Fatalf("a placement counted: %+v", u)
	}
}

func TestNetworkUsageUnknownIDIsNotFound(t *testing.T) {
	s, _ := seededAcceptance(t)
	if _, err := s.NetworkUsage(context.Background(), "nope"); !errors.Is(err, topology.ErrNetworkNotFound) {
		t.Fatalf("usage: %v", err)
	}
	if err := s.DeleteNetwork(context.Background(), "nope"); !errors.Is(err, topology.ErrNetworkNotFound) {
		t.Fatalf("delete: %v", err)
	}
}

func TestRecordedPlanAddingToARemovedNetworkStillLists(t *testing.T) {
	s, _ := seededAcceptance(t)
	ctx := context.Background()
	n := newNet(t, s, "Network C")
	p1 := draftWithSwitch(t, s, "Add", n.ID, "NEW-1", 7)
	if _, _, err := s.Record(ctx, p1.ID, p1.Revision, "added", "Tester"); err != nil {
		t.Fatal(err)
	}
	if e := inUse(t, s.DeleteNetwork(ctx, n.ID)); e.Usage.Installed != 1 || len(e.Usage.Drafts) != 0 {
		t.Fatalf("%+v", e.Usage)
	}
	snap, _ := s.Installed(ctx)
	var id string
	for _, e := range snap.Equipment {
		if e.NetworkID == n.ID {
			id = e.ID
		}
	}
	p2, err := s.CreatePlan(ctx, "Remove", installedRevision(t, s))
	if err != nil {
		t.Fatal(err)
	}
	p2, err = s.Command(ctx, p2.ID, planning.Command{Type: "delete_equipment", ExpectedRevision: p2.Revision, Target: &planning.TargetInput{ID: id}})
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err = s.Record(ctx, p2.ID, p2.Revision, "removed", "Tester"); err != nil {
		t.Fatal(err)
	}
	if err = s.DeleteNetwork(ctx, n.ID); err != nil {
		t.Fatalf("recorded plans must not count: %v", err)
	}
	plans, err := s.Plans(ctx)
	if err != nil || len(plans) != 2 {
		t.Fatalf("%d plans, %v", len(plans), err)
	}
	if _, err = s.Plan(ctx, p1.ID); err != nil {
		t.Fatal(err)
	}
}
