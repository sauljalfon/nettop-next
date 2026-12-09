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

func addDevice(rev string, in planning.EquipmentInput) planning.Command {
	c := cmd("add_equipment", rev)
	c.Equipment = &in
	return c
}

func device(name, deviceType string, unit int) planning.EquipmentInput {
	in := planning.EquipmentInput{Name: name, Kind: "switch", DeviceType: deviceType, RackID: "rack-a03", Unit: unit, Height: 1, PortCount: 4}
	switch deviceType {
	case "router", "firewall":
		in.Role = "backbone"
	default:
		in.Role = "access"
	}
	return in
}

func halfServer(name, half string, unit int) planning.EquipmentInput {
	in := device(name, "server", unit)
	in.NetworkID, in.Half = "net-a", half
	return in
}

func addedEquipment(t *testing.T, p planning.Plan, id string) topology.Equipment {
	t.Helper()
	snap, err := planning.Apply(acceptance.Installed(), p)
	if err != nil {
		t.Fatal(err)
	}
	for _, e := range snap.Equipment {
		if e.ID == id {
			return e
		}
	}
	t.Fatalf("%s is not in the proposed topology", id)
	return topology.Equipment{}
}

// AD-02: a router takes networkIds in any order; NetworkID is the first by the network order.
func TestAD02RouterTakesSeveralNetworks(t *testing.T) {
	in := device("RTR-01", "router", 3)
	in.NetworkIDs = []string{"net-b", "net-a"}
	p := must(t, v2Plan(), addDevice("1", in), "rtr-01")
	e := addedEquipment(t, p, "rtr-01")
	if e.NetworkID != "net-a" || e.DeviceType != "router" || e.Role != "backbone" {
		t.Fatalf("router = %+v", e)
	}
	if !reflect.DeepEqual(p.EquipmentNetworks, []topology.EquipmentNetwork{{EquipmentID: "rtr-01", NetworkID: "net-b"}}) {
		t.Fatalf("extra networks = %+v", p.EquipmentNetworks)
	}
	snap, err := planning.Apply(acceptance.Installed(), p)
	if err != nil {
		t.Fatal(err)
	}
	if got := topology.NetworksOf(snap, "rtr-01"); !reflect.DeepEqual(got, []string{"net-a", "net-b"}) {
		t.Fatalf("NetworksOf = %v", got)
	}
	if p.Labels["rtr-01"] != "RTR-01" {
		t.Fatalf("labels = %v", p.Labels)
	}
	// a firewall with one network, given as networkId, has no extras
	fw := device("FW-01", "firewall", 4)
	fw.NetworkID = "net-b"
	q := must(t, p, addDevice("2", fw), "fw-01")
	if e := addedEquipment(t, q, "fw-01"); e.NetworkID != "net-b" || e.DeviceType != "firewall" || len(q.EquipmentNetworks) != 1 {
		t.Fatalf("firewall = %+v, extras %+v", e, q.EquipmentNetworks)
	}
}

func TestAD02NetworkRules(t *testing.T) {
	two := device("SRV-01", "server", 3)
	two.NetworkIDs = []string{"net-a", "net-b"}
	one := device("SRV-02", "server", 4)
	one.NetworkIDs = []string{"net-b"}
	none := device("RTR-01", "router", 5)
	unknown := device("RTR-02", "router", 6)
	unknown.NetworkIDs = []string{"net-zzz"}
	disagree := device("SRV-09", "server", 3)
	disagree.NetworkID, disagree.NetworkIDs = "net-a", []string{"net-b"}
	for name, c := range map[string]struct {
		in   planning.EquipmentInput
		want string
	}{
		"a router with no network":  {none, "Tick at least one network."},
		"a server with two":         {two, "SRV-01"},
		"a router, unknown network": {unknown, "net-zzz"},
		"networkId and networkIds":  {disagree, "SRV-09"},
	} {
		t.Run(name, func(t *testing.T) {
			_, err := run(t, v2Plan(), addDevice("1", c.in), "x")
			if err == nil || !strings.Contains(err.Error(), c.want) {
				t.Fatalf("err = %v, want %q", err, c.want)
			}
		})
	}
	p := must(t, v2Plan(), addDevice("1", one), "srv-02")
	if e := addedEquipment(t, p, "srv-02"); e.NetworkID != "net-b" || len(p.EquipmentNetworks) != 0 {
		t.Fatalf("a server with networkIds of one: %+v %+v", e, p.EquipmentNetworks)
	}
}

func TestAD02TypeAndTextRules(t *testing.T) {
	other := device("WLC-01", "other", 3)
	other.NetworkID = "net-a"
	srv := device("SRV-01", "server", 4)
	srv.NetworkID = "net-a"
	srv.DeviceText = "File server"
	badRole := device("SRV-02", "server", 5)
	badRole.NetworkID = "net-a"
	badRole.Role = "backbone"
	badType := device("X-1", "toaster", 6)
	badType.NetworkID = "net-a"
	for name, in := range map[string]planning.EquipmentInput{"other without text": other, "text on a server": srv, "server with a backbone role": badRole, "unknown type": badType} {
		t.Run(name, func(t *testing.T) {
			if _, err := run(t, v2Plan(), addDevice("1", in), "x"); err == nil {
				t.Fatal("must fail")
			}
		})
	}
	other.DeviceText = "Wireless controller"
	p := must(t, v2Plan(), addDevice("1", other), "wlc-01")
	if e := addedEquipment(t, p, "wlc-01"); e.DeviceType != "other" || e.DeviceText != "Wireless controller" || e.Role != "access" {
		t.Fatalf("other = %+v", e)
	}
	// a role left out comes from the type
	srv.DeviceText, srv.Role = "", ""
	p = must(t, v2Plan(), addDevice("1", srv), "srv-01")
	if e := addedEquipment(t, p, "srv-01"); e.Role != "access" {
		t.Fatalf("server role = %q", e.Role)
	}
}

// Review focus 2: halves and collisions are named errors.
func TestAD02HalvesAndCollisionsAreNamed(t *testing.T) {
	p := must(t, v2Plan(), addDevice("1", halfServer("SRV-01", "left", 7)), "srv-01")
	p = must(t, p, addDevice("2", halfServer("WLC-01", "right", 7)), "wlc-01")
	for _, e := range []string{"srv-01", "wlc-01"} {
		if got := addedEquipment(t, p, e); got.Height != 1 || got.Half == "" {
			t.Fatalf("%s = %+v", e, got)
		}
	}
	twoU := halfServer("SRV-03", "left", 5)
	twoU.Height = 2
	for name, c := range map[string]struct {
		in   planning.EquipmentInput
		want string
	}{
		"a third device":            {halfServer("SRV-03", "left", 7), "invalid plan command: U7 of Rack A03 has SRV-01 and WLC-01"},
		"a full device":             {halfServer("SRV-03", "", 7), "invalid plan command: U7 of Rack A03 has SRV-01 and WLC-01"},
		"a half onto a full device": {halfServer("SRV-03", "left", 8), "invalid plan command: U8 in Rack A03 is taken by EDGE-17"},
		"a 2U device with a half":   {twoU, "invalid plan command: SRV-03: only a 1U device can be on half a unit"},
		"a half that is not a half": {halfServer("SRV-03", "middle", 5), "invalid plan command: SRV-03: half must be left or right"},
	} {
		t.Run(name, func(t *testing.T) {
			_, err := run(t, p, addDevice("3", c.in), "x")
			if err == nil || err.Error() != c.want {
				t.Fatalf("err = %v, want %q", err, c.want)
			}
		})
	}
	// one half taken: the other half takes a device, the same half does not
	q := must(t, v2Plan(), addDevice("1", halfServer("SRV-01", "left", 7)), "srv-01")
	const want = "invalid plan command: U7 of Rack A03 has SRV-01 on its left half"
	if _, err := run(t, q, addDevice("2", halfServer("SRV-02", "left", 7)), "x"); err == nil || err.Error() != want {
		t.Fatalf("same half: %v", err)
	}
	if _, err := run(t, q, addDevice("2", halfServer("SRV-02", "", 7)), "x"); err == nil || err.Error() != want {
		t.Fatalf("full into a half: %v", err)
	}
	must(t, q, addDevice("2", halfServer("SRV-02", "right", 7)), "srv-02")
}

func moveTo(rev, id, rack string, unit int, half string) planning.Command {
	c := cmd("move_equipment", rev)
	c.Placement = &planning.PlacementInput{EquipmentID: id, RackID: rack, Unit: unit, Half: half}
	return c
}

func TestAD02MoveOntoAHalf(t *testing.T) {
	p := must(t, v2Plan(), addDevice("1", halfServer("SRV-01", "left", 7)), "srv-01")
	p = must(t, p, addDevice("2", halfServer("SRV-02", "left", 6)), "srv-02")
	if _, err := run(t, p, moveTo("3", "srv-02", "rack-a03", 7, "left"), "x"); err == nil || !strings.Contains(err.Error(), "U7 of Rack A03 has SRV-01 on its left half") {
		t.Fatalf("move onto a taken half: %v", err)
	}
	// a full-width move of a half device into a unit with a half taken is a collision too
	if _, err := run(t, p, moveTo("3", "srv-02", "rack-a03", 7, ""), "x"); err == nil || !strings.Contains(err.Error(), "U7 of Rack A03 has SRV-01 on its left half") {
		t.Fatalf("full-width move onto a half: %v", err)
	}
	q := must(t, p, moveTo("3", "srv-02", "rack-a03", 7, "right"), "x")
	if e := addedEquipment(t, q, "srv-02"); e.Unit != 7 || e.Half != "right" {
		t.Fatalf("moved plan-added device = %+v", e)
	}
	// installed equipment: a placement carries its half
	r := must(t, v2Plan(), moveTo("1", "edge-17", "rack-a03", 7, "left"), "x")
	if e := addedEquipment(t, r, "edge-17"); e.Unit != 7 || e.Half != "left" {
		t.Fatalf("moved installed device = %+v", e)
	}
	if _, err := run(t, v2Plan(), moveTo("1", "hdf-01", "rack-sm01", 4, "left"), "x"); err == nil {
		t.Fatal("an HDF cannot be on a half")
	}
	if _, err := run(t, v2Plan(), moveTo("1", "ups-a03", "rack-a03", 1, "left"), "x"); err == nil {
		t.Fatal("a 2U item cannot be on a half")
	}
}

func TestAD02LancastHasPositionsAndBridges(t *testing.T) {
	lc := planning.EquipmentInput{Name: "LC-01", Kind: "panel", DeviceType: "lancast", Role: "passive", RackID: "rack-a03", Unit: 5, Height: 1, PortCount: 2}
	p := must(t, v2Plan(), addDevice("1", lc), "lc-01")
	e := addedEquipment(t, p, "lc-01")
	if e.DeviceType != "lancast" || e.Kind != "panel" || e.Role != "passive" {
		t.Fatalf("lancast = %+v", e)
	}
	var ends, bridges int
	for _, x := range p.Endpoints {
		if x.EquipmentID == "lc-01" {
			ends++
		}
	}
	for _, l := range p.Links {
		if l.Kind == "internal" {
			bridges++
		}
	}
	if ends != 4 || bridges != 2 || len(p.EquipmentNetworks) != 0 {
		t.Fatalf("endpoints %d bridges %d", ends, bridges)
	}
	lc.Role, lc.Name, lc.Unit = "", "LC-02", 6 // a role left out comes from the type
	must(t, p, addDevice("2", lc), "lc-02")
	for name, mod := range map[string]func(*planning.EquipmentInput){
		"17 converters": func(in *planning.EquipmentInput) { in.PortCount = 17 },
		"a network":     func(in *planning.EquipmentInput) { in.NetworkID = "net-a" },
		"a device text": func(in *planning.EquipmentInput) { in.DeviceText = "x" },
		"a switch type": func(in *planning.EquipmentInput) { in.DeviceType = "switch" },
	} {
		t.Run(name, func(t *testing.T) {
			bad := lc
			bad.Name, bad.Unit = "LC-X", 7
			mod(&bad)
			if _, err := run(t, v2Plan(), addDevice("1", bad), "x"); err == nil {
				t.Fatal("must fail")
			}
		})
	}
}

// Review focus 1: a plan stored before 2b, with none of the new fields, applies unchanged.
func TestAD02PlanJSONFromBefore2bApplies(t *testing.T) {
	const stored = `{"id":"old","name":"Old","baseRevision":"acceptance-1","revision":"1",
	 "equipment":[{"id":"old-sw","name":"OLD-SW","kind":"switch","role":"access","networkId":"net-a","rackId":"rack-a03","unit":5,"height":1},
	              {"id":"old-pnl","name":"OLD-PNL","kind":"panel","role":"passive","rackId":"rack-a03","unit":6,"height":1}],
	 "updates":[],"removals":{},"subpanels":[],
	 "endpoints":[{"id":"old-sw:p1","equipmentId":"old-sw","label":"Port 1"},
	              {"id":"old-pnl:p1:front","equipmentId":"old-pnl","label":"1 · front","position":1,"side":"front"},
	              {"id":"old-pnl:p1:rear","equipmentId":"old-pnl","label":"1 · rear","position":1,"side":"rear"}],
	 "links":[{"id":"old-pnl:p1:bridge","a":"old-pnl:p1:front","b":"old-pnl:p1:rear","kind":"internal"}]}`
	var p planning.Plan
	if err := json.Unmarshal([]byte(stored), &p); err != nil {
		t.Fatal(err)
	}
	base := acceptance.Installed()
	if c := planning.Check(base, p); len(c) != 0 {
		t.Fatalf("conflicts: %+v", c)
	}
	snap, err := planning.Apply(base, p)
	if err != nil {
		t.Fatal(err)
	}
	for _, e := range snap.Equipment {
		switch e.ID {
		case "old-sw":
			if e.DeviceType != "switch" || e.Half != "" {
				t.Fatalf("old-sw = %+v", e)
			}
		case "old-pnl":
			if e.DeviceType != "panel" || e.Half != "" {
				t.Fatalf("old-pnl = %+v", e)
			}
		}
	}
	d, err := planning.Diff(base, snap)
	if err != nil || len(d.AddedEquipment) != 2 || len(d.AddedEquipmentNetworks) != 0 {
		t.Fatalf("diff = %+v, %v", d, err)
	}
	// and it is still editable: a new command on it keeps the old equipment
	srv := device("SRV-01", "server", 7)
	srv.NetworkID = "net-a"
	q := must(t, p, addDevice("1", srv), "srv-01")
	if len(q.Equipment) != 3 {
		t.Fatalf("equipment = %d", len(q.Equipment))
	}
}

// Deleting a router removes its extra networks, in the plan that added it and for an installed one.
func TestAD02DeletingARouterRemovesItsExtraNetworks(t *testing.T) {
	in := device("RTR-01", "router", 3)
	in.NetworkIDs = []string{"net-a", "net-b"}
	p := must(t, v2Plan(), addDevice("1", in), "rtr-01")
	del := target("delete_equipment", "rtr-01")
	del.ExpectedRevision = "2"
	q := must(t, p, del, "x")
	if len(q.EquipmentNetworks) != 0 || len(q.Equipment) != 0 {
		t.Fatalf("plan keeps the router: %+v %+v", q.Equipment, q.EquipmentNetworks)
	}
	rc := cmd("remove_change", "2")
	rc.Change = &planning.ChangeInput{Key: "add_equipment:rtr-01"}
	r := must(t, p, rc, "x")
	if len(r.EquipmentNetworks) != 0 || len(r.Equipment) != 0 {
		t.Fatalf("remove_change keeps extras: %+v", r.EquipmentNetworks)
	}
	// an installed router
	base := acceptance.Installed()
	base.Equipment = append(base.Equipment, topology.Equipment{ID: "rtr-i", Name: "RTR-I", Kind: "switch", DeviceType: "router", Role: "backbone", NetworkID: "net-a", RackID: "rack-a03", Unit: 3, Height: 1})
	base.EquipmentNetworks = []topology.EquipmentNetwork{{EquipmentID: "rtr-i", NetworkID: "net-b"}}
	deleted, err := planning.Execute(base, v2Plan(), target("delete_equipment", "rtr-i"), "x")
	if err != nil {
		t.Fatal(err)
	}
	proposed, err := planning.Apply(base, deleted)
	if err != nil {
		t.Fatal(err)
	}
	if len(proposed.EquipmentNetworks) != 0 {
		t.Fatalf("extras left: %+v", proposed.EquipmentNetworks)
	}
	d, err := planning.Diff(base, proposed)
	if err != nil || !reflect.DeepEqual(d.RemovedEquipmentNetworks, []topology.EquipmentNetwork{{EquipmentID: "rtr-i", NetworkID: "net-b"}}) {
		t.Fatalf("diff = %+v, %v", d, err)
	}
	if c := planning.Check(base, deleted); len(c) != 0 {
		t.Fatalf("conflicts: %+v", c)
	}
}

func TestAD02DiffSeesHalvesAndExtraNetworks(t *testing.T) {
	base := acceptance.Installed()
	edit := func(f func(e *topology.Equipment)) topology.Snapshot {
		s := acceptance.Installed()
		s.Equipment = append([]topology.Equipment{}, s.Equipment...)
		for i := range s.Equipment {
			if s.Equipment[i].ID == "edge-17" {
				f(&s.Equipment[i])
			}
		}
		return s
	}
	// a half is a placement change of installed equipment
	d, err := planning.Diff(base, edit(func(e *topology.Equipment) { e.Half = "right" }))
	if err != nil || len(d.Moved) != 1 || d.Moved[0].Half != "right" {
		t.Fatalf("a half change: %+v, %v", d, err)
	}
	// a changed device type is not
	if _, err := planning.Diff(base, edit(func(e *topology.Equipment) { e.DeviceType = "server" })); err == nil {
		t.Fatal("a type change must be refused")
	}
	// extra networks of equipment present in both must not change
	with := acceptance.Installed()
	with.EquipmentNetworks = []topology.EquipmentNetwork{{EquipmentID: "edge-17", NetworkID: "net-b"}}
	if _, err := planning.Diff(base, with); err == nil || !strings.Contains(err.Error(), "edge-17") {
		t.Fatalf("a changed set of networks must be refused: %v", err)
	}
}

func TestAD02BatchAddsDevicesOnHalves(t *testing.T) {
	asCommand := func(in planning.EquipmentInput) planning.Command {
		c := cmd("add_equipment", "")
		c.Equipment = &in
		return c
	}
	rtr := device("RTR-01", "router", 3)
	rtr.NetworkIDs = []string{"net-a", "net-b"}
	b := cmd("batch", "1")
	b.Batch = &planning.BatchInput{Commands: []planning.Command{asCommand(rtr), asCommand(halfServer("SRV-01", "left", 7)), asCommand(halfServer("WLC-01", "right", 7))}}
	p, err := planning.ExecuteBatch(acceptance.Installed(), v2Plan(), b, []string{"rtr-01", "srv-01", "wlc-01"})
	if err != nil {
		t.Fatal(err)
	}
	if len(p.EquipmentNetworks) != 1 || p.EquipmentNetworks[0].EquipmentID != "rtr-01" {
		t.Fatalf("extras = %+v", p.EquipmentNetworks)
	}
	b.Batch = &planning.BatchInput{Commands: []planning.Command{asCommand(halfServer("SRV-01", "left", 7)), asCommand(halfServer("SRV-02", "left", 7))}}
	if _, err := planning.ExecuteBatch(acceptance.Installed(), v2Plan(), b, []string{"a", "b"}); err == nil || !strings.Contains(err.Error(), "U7 of Rack A03 has SRV-01 on its left half") {
		t.Fatalf("a batch must see its own halves: %v", err)
	}
}

// The owner, 2026-12-09 (Task 2 review): a move says where it lands. A half device
// moved without a half takes the whole unit (both slots); the screens send
// the device's current half to keep it.
func TestAD02MoveWithoutHalfTakesTheWholeUnit(t *testing.T) {
	p := must(t, v2Plan(), addDevice("1", halfServer("SRV-01", "left", 5)), "srv-01")
	q := must(t, p, moveTo("2", "srv-01", "rack-a03", 6, ""), "x")
	if e := addedEquipment(t, q, "srv-01"); e.Unit != 6 || e.Half != "" {
		t.Fatalf("moved without a half = %+v", e)
	}
	// U6 is now full: neither half is free
	for _, half := range []string{"left", "right"} {
		if _, err := run(t, q, addDevice("3", halfServer("SRV-02", half, 6)), "x"); err == nil {
			t.Fatalf("a %s half on a full unit must fail", half)
		}
	}
	// the same move with its half keeps it, and the other half stays free
	r := must(t, p, moveTo("2", "srv-01", "rack-a03", 6, "left"), "x")
	if e := addedEquipment(t, r, "srv-01"); e.Unit != 6 || e.Half != "left" {
		t.Fatalf("moved with its half = %+v", e)
	}
	must(t, r, addDevice("3", halfServer("SRV-02", "right", 6)), "srv-02")
}

// A 1U Lancast may sit on a half like any 1U device.
func TestAD02LancastOnAHalf(t *testing.T) {
	lc := planning.EquipmentInput{Name: "LC-01", Kind: "panel", DeviceType: "lancast", RackID: "rack-a03", Unit: 5, Height: 1, PortCount: 1, Half: "right"}
	p := must(t, v2Plan(), addDevice("1", lc), "lc-01")
	if e := addedEquipment(t, p, "lc-01"); e.Half != "right" {
		t.Fatalf("lancast = %+v", e)
	}
	must(t, p, addDevice("2", halfServer("SRV-01", "left", 5)), "srv-01")
}
