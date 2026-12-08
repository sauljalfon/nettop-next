package topology

import (
	"encoding/json"
	"strings"
	"testing"
)

// devSnapshot is validSnapshot with a second network and one device in unit 5.
func devSnapshot(e Equipment) Snapshot {
	s := validSnapshot()
	s.Networks = append(s.Networks, Network{ID: "net2", Name: "Network 2"})
	e.RackID, e.Height = "r", max(e.Height, 1)
	if e.Unit == 0 {
		e.Unit = 5
	}
	if e.Kind == "" {
		e.Kind = "switch"
	}
	s.Equipment = append(s.Equipment, e)
	return s
}

func TestAD01EveryTypeWithItsAllowedRolePasses(t *testing.T) {
	for _, e := range []Equipment{
		{ID: "d", Name: "SW", DeviceType: "switch", Role: "access", NetworkID: "net"},
		{ID: "d", Name: "SW", DeviceType: "switch", Role: "backbone", NetworkID: "net"},
		{ID: "d", Name: "RTR-01", DeviceType: "router", Role: "backbone", NetworkID: "net"},
		{ID: "d", Name: "FW-01", DeviceType: "firewall", Role: "backbone", NetworkID: "net"},
		{ID: "d", Name: "SRV-01", DeviceType: "server", Role: "access", NetworkID: "net"},
		{ID: "d", Name: "WLC-01", DeviceType: "other", DeviceText: "Wireless controller", Role: "access", NetworkID: "net"},
		{ID: "d", Name: "PP", Kind: "panel", DeviceType: "panel", Role: "passive"},
		{ID: "d", Name: "LC-01", Kind: "panel", DeviceType: "lancast", Role: "passive"},
		{ID: "d", Name: "old", Role: "access", NetworkID: "net"}, // before 2b: reads as a switch
		{ID: "d", Name: "old", Kind: "panel", Role: "passive"},   // before 2b: reads as a panel
		{ID: "d", Name: "SRV-01", DeviceType: "server", Role: "access", NetworkID: "net", Half: "left"},
	} {
		if err := Validate(devSnapshot(e)); err != nil {
			t.Errorf("%+v: %v", e, err)
		}
	}
}

func TestAD01WrongRoleOrTypeIsRefusedInNames(t *testing.T) {
	cases := []struct {
		name string
		e    Equipment
		want string
	}{
		{"router access", Equipment{ID: "d", Name: "RTR-01", DeviceType: "router", Role: "access", NetworkID: "net"}, "RTR-01: a router is at the top: role backbone"},
		{"firewall aggregation", Equipment{ID: "d", Name: "FW-01", DeviceType: "firewall", Role: "aggregation", NetworkID: "net"}, "FW-01: a firewall is at the top: role backbone"},
		{"server backbone", Equipment{ID: "d", Name: "SRV-01", DeviceType: "server", Role: "backbone", NetworkID: "net"}, "SRV-01: a server is an end device: role access"},
		{"other aggregation", Equipment{ID: "d", Name: "WLC-01", DeviceType: "other", DeviceText: "x", Role: "aggregation", NetworkID: "net"}, "WLC-01: an other device is an end device: role access"},
		{"lancast access", Equipment{ID: "d", Name: "LC-01", Kind: "panel", DeviceType: "lancast", Role: "access"}, "panel d must have role passive"},
		{"panel type on a switch", Equipment{ID: "d", Name: "X", DeviceType: "lancast", Role: "access", NetworkID: "net"}, "X: a switch cannot be a \"lancast\""},
		{"unknown type", Equipment{ID: "d", Name: "X", DeviceType: "toaster", Role: "access", NetworkID: "net"}, "X"},
		{"other without text", Equipment{ID: "d", Name: "WLC-01", DeviceType: "other", Role: "access", NetworkID: "net"}, "WLC-01: say what it is"},
		{"text on a server", Equipment{ID: "d", Name: "SRV-01", DeviceType: "server", DeviceText: "x", Role: "access", NetworkID: "net"}, "SRV-01: what it is is only for an Other device"},
		{"text too long", Equipment{ID: "d", Name: "WLC-01", DeviceType: "other", DeviceText: strings.Repeat("k", 101), Role: "access", NetworkID: "net"}, "WLC-01: what it is is longer than 100 characters"},
		{"half on 2U", Equipment{ID: "d", Name: "SRV-01", DeviceType: "server", Role: "access", NetworkID: "net", Half: "left", Height: 2}, "SRV-01: only a 1U device can be on half a unit"},
		{"half unknown", Equipment{ID: "d", Name: "SRV-01", DeviceType: "server", Role: "access", NetworkID: "net", Half: "middle"}, "SRV-01: half must be left or right"},
		{"device type on a rack item", Equipment{ID: "d", Name: "UPS", Kind: "rack_item", Role: "none", ItemType: "ups", DeviceType: "switch"}, "UPS: only a switch or a panel has a device type"},
	}
	for _, c := range cases {
		t.Run(c.name, func(t *testing.T) {
			err := Validate(devSnapshot(c.e))
			if err == nil || !strings.Contains(err.Error(), c.want) {
				t.Fatalf("err = %v, want %q", err, c.want)
			}
		})
	}
}

func TestAD01HalfOnAnHDFIsRefused(t *testing.T) {
	s := validSnapshot()
	s.Equipment = append(s.Equipment, Equipment{ID: "h", Name: "HDF-1", Kind: "hdf", Role: "passive", RackID: "r", Unit: 5, Height: 1, Half: "left"})
	err := Validate(s)
	if err == nil || !strings.Contains(err.Error(), "HDF-1: an HDF takes the whole unit") {
		t.Fatalf("err = %v", err)
	}
}

func TestAD01ExtraNetworks(t *testing.T) {
	router := Equipment{ID: "d", Name: "RTR-01", DeviceType: "router", Role: "backbone", NetworkID: "net"}
	with := func(e Equipment, extra ...string) Snapshot {
		s := devSnapshot(e)
		for _, n := range extra {
			s.EquipmentNetworks = append(s.EquipmentNetworks, EquipmentNetwork{EquipmentID: "d", NetworkID: n})
		}
		return s
	}
	if err := Validate(with(router, "net2")); err != nil {
		t.Fatalf("router with two networks: %v", err)
	}
	for name, c := range map[string]struct {
		s    Snapshot
		want string
	}{
		"unknown network": {with(router, "nowhere"), "RTR-01: network nowhere does not exist"},
		"its own network": {with(router, "net"), "RTR-01: lists network net twice"},
		"twice":           {with(router, "net2", "net2"), "RTR-01: lists network net2 twice"},
		"before its own":  {with(Equipment{ID: "d", Name: "RTR-02", DeviceType: "router", Role: "backbone", NetworkID: "net2"}, "net"), "RTR-02: its network must be the first of its networks in the networks' order, but net comes before it"},
		"on a server":     {with(Equipment{ID: "d", Name: "SRV-01", DeviceType: "server", Role: "access", NetworkID: "net"}, "net2"), "SRV-01: only a router or a firewall can be on more than one network"},
		"on a switch":     {with(Equipment{ID: "d", Name: "SW", Role: "access", NetworkID: "net"}, "net2"), "SW: only a router or a firewall"},
		"unknown equipment": {func() Snapshot {
			s := with(router)
			s.EquipmentNetworks = []EquipmentNetwork{{EquipmentID: "zz", NetworkID: "net2"}}
			return s
		}(), "unknown equipment zz"},
	} {
		t.Run(name, func(t *testing.T) {
			err := Validate(c.s)
			if err == nil || !strings.Contains(err.Error(), c.want) {
				t.Fatalf("err = %v, want %q", err, c.want)
			}
		})
	}
}

func TestAD01HalvesShareAUnitButNothingElseDoes(t *testing.T) {
	half := func(id, half string, unit, height int) Equipment {
		return Equipment{ID: id, Name: id, Kind: "switch", DeviceType: "server", Role: "access", NetworkID: "net", RackID: "r", Unit: unit, Height: height, Half: half}
	}
	build := func(es ...Equipment) Snapshot {
		s := validSnapshot()
		s.Equipment = append(s.Equipment, es...)
		return s
	}
	if err := Validate(build(half("l", "left", 5, 1), half("r", "right", 5, 1))); err != nil {
		t.Fatalf("one left and one right: %v", err)
	}
	for name, es := range map[string][]Equipment{
		"two left halves":   {half("l1", "left", 5, 1), half("l2", "left", 5, 1)},
		"full and half":     {half("f", "", 5, 1), half("l", "left", 5, 1)},
		"half and full":     {half("l", "right", 5, 1), half("f", "", 5, 1)},
		"third in a shared": {half("l", "left", 5, 1), half("r", "right", 5, 1), half("x", "right", 5, 1)},
		"switch over half":  {half("l", "left", 5, 1), {ID: "sw", Kind: "switch", Role: "access", NetworkID: "net", RackID: "r", Unit: 5, Height: 1}},
	} {
		t.Run(name, func(t *testing.T) {
			err := Validate(build(es...))
			if err == nil || !strings.Contains(err.Error(), "rack collision") {
				t.Fatalf("err = %v, want a rack collision", err)
			}
		})
	}
}

func TestAD01NormalizeAndNetworksOf(t *testing.T) {
	if got := Normalize(Equipment{Kind: "switch"}).DeviceType; got != "switch" {
		t.Fatal(got)
	}
	if got := Normalize(Equipment{Kind: "panel"}).DeviceType; got != "panel" {
		t.Fatal(got)
	}
	if got := Normalize(Equipment{Kind: "hdf"}).DeviceType; got != "" {
		t.Fatal(got)
	}
	if got := Normalize(Equipment{Kind: "switch", DeviceType: "router"}).DeviceType; got != "router" {
		t.Fatal(got)
	}
	s := Snapshot{
		Networks:          []Network{{ID: "n1"}, {ID: "n2"}, {ID: "n3"}},
		Equipment:         []Equipment{{ID: "r", NetworkID: "n1"}, {ID: "p"}},
		EquipmentNetworks: []EquipmentNetwork{{EquipmentID: "r", NetworkID: "n3"}, {EquipmentID: "r", NetworkID: "n2"}},
	}
	if got := strings.Join(NetworksOf(s, "r"), ","); got != "n1,n2,n3" {
		t.Fatalf("NetworksOf = %s", got)
	}
	if got := NetworksOf(s, "p"); len(got) != 0 {
		t.Fatalf("a passive has none: %v", got)
	}
}

func TestAD01SnapshotJSONNeverHasNullEquipmentNetworks(t *testing.T) {
	b, err := json.Marshal(Snapshot{})
	if err != nil || !strings.Contains(string(b), `"equipmentNetworks":[]`) {
		t.Fatalf("%s %v", b, err)
	}
	b, _ = json.Marshal(Equipment{ID: "x", DeviceType: "other", DeviceText: "t", Half: "left"})
	for _, want := range []string{`"deviceType":"other"`, `"deviceText":"t"`, `"half":"left"`} {
		if !strings.Contains(string(b), want) {
			t.Fatalf("%s lacks %s", b, want)
		}
	}
}
