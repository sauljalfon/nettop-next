package pathfinding_test

import (
	"reflect"
	"testing"

	"nettop.local/backend/internal/pathfinding"
	"nettop.local/backend/internal/topology"
)

// routerBuilder is a router RTR (backbone, Network A, extra Network B) with a
// Network B, a Network A and a Network C access switch each cabled to it.
func routerBuilder() *builder {
	b := newBuilder()
	b.s.Networks = append(b.s.Networks, topology.Network{ID: "c", Name: "C"})
	b.sw("rtr", "backbone", "a", 3).sw("accb", "access", "b", 1).sw("acca", "access", "a", 1).sw("accc", "access", "c", 1).
		cable("accb:p1", "rtr:p1").cable("acca:p1", "rtr:p2").cable("accc:p1", "rtr:p3")
	return asRouter(b)
}

// asRouter makes "rtr" a router that is also on Network B.
func asRouter(b *builder) *builder {
	for i := range b.s.Equipment {
		if b.s.Equipment[i].ID == "rtr" {
			b.s.Equipment[i].DeviceType = "router"
		}
	}
	b.s.EquipmentNetworks = []topology.EquipmentNetwork{{EquipmentID: "rtr", NetworkID: "b"}}
	return b
}

func TestRouterOfSeveralNetworksIsARouteForEachOfThem(t *testing.T) {
	b := routerBuilder()

	// A Network B switch: a route, and the destination network is the source's.
	r := distribution(t, b.s, pathfinding.Request{Device: "accb"})
	if !reflect.DeepEqual(summary(r.Routes), []string{"backbone rtr:p1<-accb:p1"}) || len(r.Mismatches) != 0 {
		t.Fatalf("network B: routes %v mismatches %+v", summary(r.Routes), r.Mismatches)
	}
	if got := r.Routes[0]; got.DestinationNetworkID != "b" || got.SourceNetworkID != "b" {
		t.Fatalf("network B route: destination %q source %q", got.DestinationNetworkID, got.SourceNetworkID)
	}
	if outcomes(r)["accb:p1"] != pathfinding.OutcomeReached {
		t.Fatalf("outcome = %s", outcomes(r)["accb:p1"])
	}

	// Its own network A still works as before.
	a := distribution(t, b.s, pathfinding.Request{Device: "acca"})
	if len(a.Routes) != 1 || a.Routes[0].DestinationNetworkID != "a" || len(a.Mismatches) != 0 {
		t.Fatalf("network A: %+v", a)
	}

	// A Network C switch: a mismatch, carrying the router's own network.
	c := distribution(t, b.s, pathfinding.Request{Device: "accc"})
	if len(c.Routes) != 0 || len(c.Mismatches) != 1 {
		t.Fatalf("network C: routes %v mismatches %+v", summary(c.Routes), c.Mismatches)
	}
	if m := c.Mismatches[0]; m.DestinationNetworkID != "a" || m.SourceNetworkID != "c" {
		t.Fatalf("network C mismatch: %+v", m)
	}
	if outcomes(c)["accc:p1"] != pathfinding.OutcomeMismatch {
		t.Fatalf("outcome = %s", outcomes(c)["accc:p1"])
	}
}

// A router as the start counts every one of its networks.
func TestRouterAsTheStartCountsAllItsNetworks(t *testing.T) {
	b := newBuilder()
	b.s.Networks = append(b.s.Networks, topology.Network{ID: "c", Name: "C"})
	b.sw("rtr", "backbone", "a", 3).sw("bbb", "backbone", "b", 1).sw("bbc", "backbone", "c", 1).sw("bba", "backbone", "a", 1).
		cable("rtr:p1", "bbb:p1").cable("rtr:p2", "bbc:p1").cable("rtr:p3", "bba:p1")
	asRouter(b)

	single := distribution(t, b.s, pathfinding.Request{Start: "rtr:p1"})
	if len(single.Routes) != 1 || single.Routes[0].DestinationNetworkID != "b" || single.Routes[0].SourceNetworkID != "b" || len(single.Mismatches) != 0 {
		t.Fatalf("single port: %+v", single)
	}

	r := distribution(t, b.s, pathfinding.Request{Device: "rtr"})
	if len(r.Routes) != 2 || len(r.Mismatches) != 1 {
		t.Fatalf("device: routes %v mismatches %+v", summary(r.Routes), r.Mismatches)
	}
	for _, got := range r.Routes {
		want := map[string]string{"rtr:p1": "b", "rtr:p3": "a"}[got.Start]
		if got.DestinationNetworkID != want || got.SourceNetworkID != want {
			t.Fatalf("route %s: %+v", got.Start, got)
		}
	}
	if m := r.Mismatches[0]; m.Start != "rtr:p2" || m.SourceNetworkID != "a" || m.DestinationNetworkID != "c" {
		t.Fatalf("mismatch: %+v", m)
	}
}

func TestRouterOfSeveralNetworksThroughAPanelFromAPassiveStart(t *testing.T) {
	b := newBuilder()
	b.sw("rtr", "backbone", "a", 1).sw("accb", "access", "b", 1).panel("pnl", 1).
		cable("accb:p1", "pnl:1:f").cable("pnl:1:r", "rtr:p1")
	asRouter(b)
	r := distribution(t, b.s, pathfinding.Request{Start: "pnl:1:f"})
	if len(r.Routes) != 1 || len(r.Mismatches) != 0 || r.Routes[0].DestinationNetworkID != "b" || r.Routes[0].SourceNetworkID != "b" {
		t.Fatalf("passive start: %+v", r)
	}
}
