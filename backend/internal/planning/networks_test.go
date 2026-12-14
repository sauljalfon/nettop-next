package planning_test

import (
	"encoding/json"
	"reflect"
	"strings"
	"testing"

	"nettop.local/backend/internal/acceptance"
	"nettop.local/backend/internal/planning"
	"nettop.local/backend/internal/topology"
)

// networksBase is the acceptance fixture plus Network C and an installed RTR-01
// (a router on Networks A and B) in Rack A03 U3.
func networksBase() topology.Snapshot {
	s := acceptance.Installed()
	s.Networks = append(s.Networks, topology.Network{ID: "net-c", Name: "Network C", Color: "#1f9d6b"})
	s.Equipment = append(s.Equipment, topology.Equipment{ID: "rtr-01", Name: "RTR-01", Kind: "switch", DeviceType: "router", Role: "backbone", NetworkID: "net-a", RackID: "rack-a03", Unit: 3, Height: 1})
	s.EquipmentNetworks = []topology.EquipmentNetwork{{EquipmentID: "rtr-01", NetworkID: "net-b"}}
	return s
}

func setNetworks(rev, id string, networks ...string) planning.Command {
	c := cmd("set_networks", rev)
	c.Target = &planning.TargetInput{ID: id}
	c.NetworkIDs = networks
	return c
}

func execNetworks(base topology.Snapshot, p planning.Plan, c planning.Command) (planning.Plan, error) {
	return planning.Execute(base, p, c, "x")
}

func mustNetworks(t *testing.T, base topology.Snapshot, p planning.Plan, c planning.Command) planning.Plan {
	t.Helper()
	next, err := execNetworks(base, p, c)
	if err != nil {
		t.Fatalf("%s: %v", c.Type, err)
	}
	return next
}

func TestSetNetworksChangesAnInstalledRouter(t *testing.T) {
	base := networksBase()
	p := mustNetworks(t, base, v2Plan(), setNetworks("1", "rtr-01", "net-c", "net-a"))
	if !reflect.DeepEqual(p.NetworkChanges, []planning.NetworkChange{{EquipmentID: "rtr-01", NetworkIDs: []string{"net-a", "net-c"}}}) {
		t.Fatalf("network changes = %+v", p.NetworkChanges)
	}
	if p.Labels["rtr-01"] != "RTR-01" || p.Labels["net-a"] != "Network A" || p.Labels["net-c"] != "Network C" {
		t.Fatalf("labels = %v", p.Labels)
	}
	snap, err := planning.Apply(base, p)
	if err != nil {
		t.Fatal(err)
	}
	var e topology.Equipment
	for _, x := range snap.Equipment {
		if x.ID == "rtr-01" {
			e = x
		}
	}
	if e.NetworkID != "net-a" {
		t.Fatalf("NetworkID = %s", e.NetworkID)
	}
	if got := topology.NetworksOf(snap, "rtr-01"); !reflect.DeepEqual(got, []string{"net-a", "net-c"}) {
		t.Fatalf("NetworksOf = %v", got)
	}
	if !reflect.DeepEqual(snap.EquipmentNetworks, []topology.EquipmentNetwork{{EquipmentID: "rtr-01", NetworkID: "net-c"}}) {
		t.Fatalf("extras = %+v", snap.EquipmentNetworks)
	}
	// the installed snapshot is untouched
	if got := topology.NetworksOf(base, "rtr-01"); !reflect.DeepEqual(got, []string{"net-a", "net-b"}) {
		t.Fatalf("base changed: %v", got)
	}
	// a second command replaces the entry: Network C alone
	q := mustNetworks(t, base, p, setNetworks("2", "rtr-01", "net-c"))
	if snap, err := planning.Apply(base, q); err != nil || !reflect.DeepEqual(topology.NetworksOf(snap, "rtr-01"), []string{"net-c"}) || len(snap.EquipmentNetworks) != 0 {
		t.Fatalf("C alone: %v %+v %v", topology.NetworksOf(snap, "rtr-01"), snap.EquipmentNetworks, err)
	}
	if len(q.NetworkChanges) != 1 {
		t.Fatalf("one entry per router: %+v", q.NetworkChanges)
	}
}

func TestSetNetworksRefusals(t *testing.T) {
	base := networksBase()
	for name, tc := range map[string]struct {
		c    planning.Command
		want string
	}{
		"a switch":      {setNetworks("1", "edge-17", "net-a"), "Only a router's or firewall's networks can be changed here."},
		"none ticked":   {setNetworks("1", "rtr-01", []string{}...), "Tick at least one network."},
		"unknown net":   {setNetworks("1", "rtr-01", "net-a", "nowhere"), "unknown network nowhere"},
		"same set":      {setNetworks("1", "rtr-01", "net-b", "net-a"), "RTR-01 is already in Network A and Network B"},
		"unknown equip": {setNetworks("1", "ghost", "net-a"), "unknown equipment"},
	} {
		t.Run(name, func(t *testing.T) {
			_, err := execNetworks(base, v2Plan(), tc.c)
			if err == nil || !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("err = %v, want %q", err, tc.want)
			}
		})
	}
	named := setNetworks("1", "rtr-01", "net-a", "net-c")
	named.Name = new(string)
	if _, err := execNetworks(base, v2Plan(), named); err == nil {
		t.Fatal("a name on set_networks must be refused")
	}
	stray := cmd("add_site", "1")
	stray.Site = &planning.SiteInput{Name: "S"}
	stray.NetworkIDs = []string{"net-a"}
	if _, err := execNetworks(base, v2Plan(), stray); err == nil {
		t.Fatal("networkIds on another command must be refused")
	}
}

func TestSetNetworksBackToInstalledDropsTheEntry(t *testing.T) {
	base := networksBase()
	p := mustNetworks(t, base, v2Plan(), setNetworks("1", "rtr-01", "net-a", "net-c"))
	q := mustNetworks(t, base, p, setNetworks("2", "rtr-01", "net-b", "net-a"))
	if len(q.NetworkChanges) != 0 {
		t.Fatalf("entry kept: %+v", q.NetworkChanges)
	}
}

func TestSetNetworksOnARouterThePlanAddsRewritesItsAddition(t *testing.T) {
	base := networksBase()
	in := planning.EquipmentInput{Name: "RTR-02", Kind: "switch", DeviceType: "router", Role: "backbone", RackID: "rack-a03", Unit: 6, Height: 1, PortCount: 2, NetworkIDs: []string{"net-a", "net-b"}}
	add := cmd("add_equipment", "1")
	add.Equipment = &in
	p, err := planning.Execute(base, v2Plan(), add, "rtr-02")
	if err != nil {
		t.Fatal(err)
	}
	q := mustNetworks(t, base, p, setNetworks("2", "rtr-02", "net-c", "net-b"))
	if len(q.NetworkChanges) != 0 {
		t.Fatalf("an added router makes no entry: %+v", q.NetworkChanges)
	}
	if q.Equipment[0].NetworkID != "net-b" || !reflect.DeepEqual(q.EquipmentNetworks, []topology.EquipmentNetwork{{EquipmentID: "rtr-02", NetworkID: "net-c"}}) {
		t.Fatalf("addition = %+v extras %+v", q.Equipment[0], q.EquipmentNetworks)
	}
	snap, err := planning.Apply(base, q)
	if err != nil {
		t.Fatal(err)
	}
	if got := topology.NetworksOf(snap, "rtr-02"); !reflect.DeepEqual(got, []string{"net-b", "net-c"}) {
		t.Fatalf("NetworksOf = %v", got)
	}
	del := cmd("delete_equipment", "3")
	del.Target = &planning.TargetInput{ID: "rtr-02"}
	d := mustNetworks(t, base, q, del)
	if len(d.Equipment) != 0 || len(d.EquipmentNetworks) != 0 || len(d.NetworkChanges) != 0 {
		t.Fatalf("deleting the added router leaves %+v %+v %+v", d.Equipment, d.EquipmentNetworks, d.NetworkChanges)
	}
}

func TestSetNetworksOnAFirewallWithRepeatedIDs(t *testing.T) {
	base := networksBase()
	base.Equipment = append(base.Equipment, topology.Equipment{ID: "fw-01", Name: "FW-01", Kind: "switch", DeviceType: "firewall", Role: "backbone", NetworkID: "net-b", RackID: "rack-a03", Unit: 4, Height: 1})
	p := mustNetworks(t, base, v2Plan(), setNetworks("1", "fw-01", "net-c", "net-b", "net-c"))
	if !reflect.DeepEqual(p.NetworkChanges, []planning.NetworkChange{{EquipmentID: "fw-01", NetworkIDs: []string{"net-b", "net-c"}}}) {
		t.Fatalf("network changes = %+v", p.NetworkChanges)
	}
	snap, err := planning.Apply(base, p)
	if err != nil {
		t.Fatal(err)
	}
	if got := topology.NetworksOf(snap, "fw-01"); !reflect.DeepEqual(got, []string{"net-b", "net-c"}) {
		t.Fatalf("NetworksOf = %v", got)
	}
	d, err := planning.Diff(base, snap)
	if err != nil {
		t.Fatal(err)
	}
	if len(d.Renetworked) != 1 || d.Renetworked[0].ID != "fw-01" || !reflect.DeepEqual(d.AddedEquipmentNetworks, []topology.EquipmentNetwork{{EquipmentID: "fw-01", NetworkID: "net-c"}}) {
		t.Fatalf("delta = %+v added %+v", d.Renetworked, d.AddedEquipmentNetworks)
	}
	if _, err := execNetworks(base, v2Plan(), setNetworks("1", "fw-01", "net-b", "net-b")); err == nil || !strings.Contains(err.Error(), "FW-01 is already in Network B") {
		t.Fatalf("err = %v", err)
	}
}

func TestSetNetworksCheckNamesAChangeWhoseRouterIsGone(t *testing.T) {
	base := networksBase()
	p := mustNetworks(t, base, v2Plan(), setNetworks("1", "rtr-01", "net-a", "net-c"))
	without := acceptance.Installed() // the router was deleted by someone else
	without.Networks = base.Networks
	conflicts := planning.Check(without, p)
	if len(conflicts) != 1 || conflicts[0].Change != "set_networks:rtr-01" || !strings.Contains(conflicts[0].Reason, "RTR-01") {
		t.Fatalf("conflicts = %+v", conflicts)
	}
	// a network that no longer exists
	fewer := networksBase()
	fewer.Networks = fewer.Networks[:2]
	if conflicts := planning.Check(fewer, p); len(conflicts) != 1 || conflicts[0].Change != "set_networks:rtr-01" {
		t.Fatalf("missing network: %+v", conflicts)
	}
	if conflicts := planning.Check(base, p); len(conflicts) != 0 {
		t.Fatalf("a good draft conflicts: %+v", conflicts)
	}
}

// A network the change ticks was removed after the draft was made: Check keys
// the change by the router and names the network, and remove_change makes the
// draft good again.
func TestSetNetworksCheckNamesAChangeWhoseTickedNetworkIsGone(t *testing.T) {
	base := networksBase()
	p := mustNetworks(t, base, v2Plan(), setNetworks("1", "rtr-01", "net-a", "net-c"))
	gone := networksBase()
	gone.Networks = gone.Networks[:2] // Network C removed
	conflicts := planning.Check(gone, p)
	if len(conflicts) != 1 || conflicts[0].Change != "set_networks:rtr-01" {
		t.Fatalf("conflicts = %+v", conflicts)
	}
	// In names, from the plan's labels: the network is gone from the snapshot.
	if conflicts[0].Reason != "Network C no longer exists" {
		t.Fatalf("reason %q, want the missing network by name", conflicts[0].Reason)
	}
	q, _, err := planning.ExecuteRemoveChange(gone, p, removeChangeCommand("2", "set_networks:rtr-01"))
	if err != nil {
		t.Fatal(err)
	}
	if len(q.NetworkChanges) != 0 || len(planning.Check(gone, q)) != 0 {
		t.Fatalf("after remove_change: %+v, %+v", q.NetworkChanges, planning.Check(gone, q))
	}
}

func TestSetNetworksRemoveChangeAndDeletingTheRouterDropTheEntry(t *testing.T) {
	base := networksBase()
	p := mustNetworks(t, base, v2Plan(), setNetworks("1", "rtr-01", "net-a", "net-c"))
	got, removed, err := planning.ExecuteRemoveChange(base, p, removeChangeCommand("2", "set_networks:rtr-01"))
	if err != nil {
		t.Fatal(err)
	}
	if len(got.NetworkChanges) != 0 || !reflect.DeepEqual(removed, []string{"set_networks:rtr-01"}) {
		t.Fatalf("after remove_change: %+v %v", got.NetworkChanges, removed)
	}
	if _, _, err := planning.ExecuteRemoveChange(base, got, removeChangeCommand("3", "set_networks:rtr-01")); err == nil {
		t.Fatal("no such change any more")
	}
	del := cmd("delete_equipment", "2")
	del.Target = &planning.TargetInput{ID: "rtr-01"}
	d := mustNetworks(t, base, p, del)
	if len(d.NetworkChanges) != 0 || len(d.Removals.Equipment) != 1 {
		t.Fatalf("deleting the router: %+v %+v", d.NetworkChanges, d.Removals)
	}
}

func TestSetNetworksPlanFromPart1HasNoNetworkChanges(t *testing.T) {
	base := networksBase()
	const stored = `{"id":"p","name":"P","baseRevision":"acceptance-1","revision":"1","equipment":[],"updates":[],"removals":{},"subpanels":[],"endpoints":[],"links":[]}`
	var p planning.Plan
	if err := json.Unmarshal([]byte(stored), &p); err != nil {
		t.Fatal(err)
	}
	if _, err := planning.Apply(base, p); err != nil || len(planning.Check(base, p)) != 0 {
		t.Fatalf("apply: %v", err)
	}
	out, _ := json.Marshal(p)
	if strings.Contains(string(out), "networkChanges") {
		t.Fatalf("an empty list must be omitted: %s", out)
	}
	q := mustNetworks(t, base, p, setNetworks("1", "rtr-01", "net-c"))
	out, _ = json.Marshal(q)
	if !strings.Contains(string(out), `"networkChanges":[{"equipmentId":"rtr-01","networkIds":["net-c"]}]`) {
		t.Fatalf("json = %s", out)
	}
}
