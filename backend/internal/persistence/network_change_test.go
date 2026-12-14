package persistence

import (
	"context"
	"reflect"
	"slices"
	"testing"

	"github.com/jackc/pgx/v5"

	"nettop.local/backend/internal/planning"
	"nettop.local/backend/internal/topology"
)

// withNetworkC is the active-devices fixture plus Networks C and D; RTR-01 is on
// Networks A, B and D (D is used by nothing else).
func withNetworkC() topology.Snapshot {
	s := withActiveDevices()
	s.Networks = append(s.Networks, topology.Network{ID: "net-c", Name: "Network C", Color: "#1f9d6b"}, topology.Network{ID: "net-d", Name: "Network D", Color: "#c77d1f"})
	s.EquipmentNetworks = append(s.EquipmentNetworks, topology.EquipmentNetwork{EquipmentID: "rtr-01", NetworkID: "net-d"})
	return s
}

func setNetworksCmd(id string, networks ...string) planning.Command {
	return planning.Command{Type: "set_networks", Target: &planning.TargetInput{ID: id}, NetworkIDs: networks}
}

// Review focus 1: a Networks… change on an installed router is recorded: the
// next snapshot has the new networks, plan_objects says "networks", History
// finds the plan, and the network the router left can be removed.
func TestNetworksChangeIsRecordedAndTheLeftNetworkCanGo(t *testing.T) {
	s := seededWith(t, withNetworkC())
	ctx := context.Background()
	p := newDraft(t, s, "Move the router")
	p = send(t, s, p, setNetworksCmd("rtr-01", "net-c", "net-a"))
	if !reflect.DeepEqual(p.NetworkChanges, []planning.NetworkChange{{EquipmentID: "rtr-01", NetworkIDs: []string{"net-a", "net-c"}}}) {
		t.Fatalf("network changes = %+v", p.NetworkChanges)
	}
	if again, err := s.Plan(ctx, p.ID); err != nil || !reflect.DeepEqual(again.NetworkChanges, p.NetworkChanges) {
		t.Fatalf("stored draft lost its network changes: %+v %v", again.NetworkChanges, err)
	}
	if stale, conflicts, err := s.CheckPlan(ctx, p.ID); err != nil || stale || len(conflicts) != 0 {
		t.Fatalf("check: %v %+v %v", stale, conflicts, err)
	}
	// While the draft ticks C, Network C is in use and the usage names the draft.
	if use := usageOf(t, s, "net-c"); len(use.Drafts) != 1 || use.Drafts[0].PlanID != p.ID || use.Drafts[0].Name != "Move the router" || use.Drafts[0].Switches != 1 {
		t.Fatalf("usage of net-c = %+v", use)
	}
	if err := s.DeleteNetwork(ctx, "net-c"); err == nil {
		t.Fatal("a network a draft ticks must not be removed")
	}
	beforeB := usageOf(t, s, "net-b").Installed
	if _, _, err := s.Record(ctx, p.ID, p.Revision, "router now in A and C", "Tester"); err != nil {
		t.Fatal(err)
	}
	got, err := s.Installed(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if n := topology.NetworksOf(got, "rtr-01"); !reflect.DeepEqual(n, []string{"net-a", "net-c"}) {
		t.Fatalf("NetworksOf after record = %v", n)
	}
	if want := []string{"equipment:rtr-01:networks"}; !reflect.DeepEqual(planObjectRows(t, s, p.ID), want) {
		t.Fatalf("plan_objects = %v", planObjectRows(t, s, p.ID))
	}
	plans, err := s.RecordedPlansChanging(ctx, "rtr-01")
	if err != nil || len(plans) != 1 || plans[0].ID != p.ID {
		t.Fatalf("history of RTR-01: %+v %v", plans, err)
	}
	if recorded, _ := s.Plan(ctx, p.ID); len(recorded.NetworkChanges) != 1 {
		t.Fatalf("a recorded plan keeps its network changes: %+v", recorded.NetworkChanges)
	}
	// RTR-01 left Networks B and D: B is still used by other equipment, D by nothing.
	if use := usageOf(t, s, "net-b"); use.Installed != beforeB-1 {
		t.Fatalf("net-b installed use = %d, want %d", use.Installed, beforeB-1)
	}
	if err := s.DeleteNetwork(ctx, "net-b"); err == nil {
		t.Fatal("Network B is still used by other equipment")
	}
	if err := s.DeleteNetwork(ctx, "net-d"); err != nil {
		t.Fatalf("Network D can go once the router left it: %v", err)
	}
	var left int
	if err := s.pool.QueryRow(ctx, `SELECT count(*) FROM equipment_networks WHERE network_id IN ('net-b','net-d')`).Scan(&left); err != nil || left != 0 {
		t.Fatalf("rows left on the networks the router left: %d %v", left, err)
	}
}

// The first network may change too (A and B to C alone), and moving the router
// in the same plan writes both changes (plan_objects keeps one row per object).
func TestNetworksChangeWithAMoveInTheSamePlan(t *testing.T) {
	s := seededWith(t, withNetworkC())
	ctx := context.Background()
	p := newDraft(t, s, "Both")
	p = send(t, s, p, setNetworksCmd("rtr-01", "net-c"))
	move := planning.Command{Type: "move_equipment", Placement: &planning.PlacementInput{EquipmentID: "rtr-01", RackID: "rack-a03", Unit: 10}}
	p = send(t, s, p, move)
	if _, _, err := s.Record(ctx, p.ID, p.Revision, "both", "Tester"); err != nil {
		t.Fatal(err)
	}
	got, err := s.Installed(ctx)
	if err != nil {
		t.Fatal(err)
	}
	if n := topology.NetworksOf(got, "rtr-01"); !reflect.DeepEqual(n, []string{"net-c"}) || len(got.EquipmentNetworks) != 0 {
		t.Fatalf("NetworksOf = %v extras %+v", n, got.EquipmentNetworks)
	}
	for _, e := range got.Equipment {
		if e.ID == "rtr-01" && (e.Unit != 10 || e.NetworkID != "net-c") {
			t.Fatalf("router = %+v", e)
		}
	}
	rows := planObjectRows(t, s, p.ID)
	if len(rows) != 1 || !slices.Contains([]string{"equipment:rtr-01:moved", "equipment:rtr-01:networks"}, rows[0]) {
		t.Fatalf("plan_objects = %v", rows)
	}
}

// Migration 014: plan_objects accepts the change "networks" and still refuses any other.
func TestPlanObjectsAcceptsNetworksAndNothingElse(t *testing.T) {
	s := seededWith(t, withNetworkC())
	ctx := context.Background()
	p := newDraft(t, s, "x")
	if _, err := s.pool.Exec(ctx, `INSERT INTO plan_objects(plan_id,object_kind,object_id,change) VALUES($1,'equipment','rtr-01','networks')`, p.ID); err != nil {
		t.Fatal(err)
	}
	refused(t, s, "an unknown change", "23514", "plan_objects_change_check", func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, `INSERT INTO plan_objects(plan_id,object_kind,object_id,change) VALUES($1,'equipment','rtr-01','renamed')`, p.ID)
		return err
	})
}
