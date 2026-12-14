package planning

import (
	"fmt"
	"testing"

	"nettop.local/backend/internal/acceptance"
	"nettop.local/backend/internal/topology"
)

// scanCableProblem is cableProblem as it was before the index: whole-snapshot
// scans per call. The index must answer every pair the same way.
func scanCableProblem(s topology.Snapshot, a, b string, labels map[string]string) string {
	names := map[string]string{}
	owners := map[string]string{}
	equipmentOf := map[string]string{}
	for _, e := range s.Equipment {
		owners[e.ID] = e.Name
	}
	for _, p := range s.Endpoints {
		if p.ID == a || p.ID == b {
			names[p.ID] = owners[p.EquipmentID] + " · " + p.Label
			equipmentOf[p.ID] = p.EquipmentID
		}
	}
	for _, id := range []string{a, b} {
		if _, ok := names[id]; !ok {
			return gone(labels, id, "endpoint "+id+" does not exist")
		}
	}
	if a == b {
		return names[a] + " cannot be cabled to itself"
	}
	if equipmentOf[a] == equipmentOf[b] {
		return names[a] + " and " + names[b] + " are on the same equipment"
	}
	for _, l := range s.Links {
		if l.Kind != "cable" {
			continue
		}
		for _, id := range []string{a, b} {
			if l.A == id || l.B == id {
				return fmt.Sprintf("%s is already cabled (%s)", names[id], l.ID)
			}
		}
	}
	return ""
}

func TestCableIndexAnswersAsTheScan(t *testing.T) {
	s := acceptance.Installed()
	ids := []string{"missing", "gone-one"}
	for _, p := range s.Endpoints {
		ids = append(ids, p.ID)
	}
	labels := map[string]string{"gone-one": "OLD-SW · Port 1"}
	ix := &cableIndex{}
	pairs := 0
	for i, a := range ids {
		for j, b := range ids {
			if (i*31+j*17)%29 != 0 && i > 3 && j > 3 { // a sample, plus every pair with a missing end
				continue
			}
			pairs++
			if want, got := scanCableProblem(s, a, b, labels), cableProblem(s, a, b, labels, ix); got != want {
				t.Fatalf("%s – %s: got %q, want %q", a, b, got, want)
			}
		}
	}
	// A tie: one cable joins exactly a and b, both ways round.
	ties := 0
	for _, l := range s.Links {
		if l.Kind != "cable" {
			continue
		}
		for _, pair := range [][2]string{{l.A, l.B}, {l.B, l.A}} {
			ties++
			if want, got := scanCableProblem(s, pair[0], pair[1], nil), cableProblem(s, pair[0], pair[1], nil, ix); got != want {
				t.Fatalf("tie %s – %s: got %q, want %q", pair[0], pair[1], got, want)
			}
		}
	}
	if ties == 0 {
		t.Fatal("the fixture has no cable for the tie case")
	}
	var none *cableIndex
	none.added(topology.Link{ID: "x", A: "a", B: "b", Kind: "cable"}) // nil-safe
	// A cable added through the index is seen as the scan sees it, in link order.
	var free []topology.Endpoint
	for _, p := range s.Endpoints {
		if _, on := ix.cabled[p.ID]; !on {
			free = append(free, p)
		}
	}
	added := 0
	for i := 0; i < len(free)/2 && added < 20; i++ {
		a, b := free[i], free[len(free)-1-i]
		if a.EquipmentID == b.EquipmentID {
			continue
		}
		l := topology.Link{ID: fmt.Sprintf("cable-new-%d", i), A: a.ID, B: b.ID, Kind: "cable"}
		s.Links = append(s.Links, l)
		ix.added(l)
		added++
		for _, p := range free[:min(len(free), 40)] {
			if want, got := scanCableProblem(s, a.ID, p.ID, nil), cableProblem(s, a.ID, p.ID, nil, ix); got != want {
				t.Fatalf("after %s: %s – %s: got %q, want %q", l.ID, a.ID, p.ID, got, want)
			}
			if want, got := scanCableProblem(s, p.ID, b.ID, nil), cableProblem(s, p.ID, b.ID, nil, ix); got != want {
				t.Fatalf("after %s: %s – %s: got %q, want %q", l.ID, p.ID, b.ID, got, want)
			}
		}
	}
	if pairs < 1000 || added < 5 {
		t.Fatalf("too small a sample: %d pairs, %d cables added", pairs, added)
	}
}
