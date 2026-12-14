package planning

import (
	"fmt"

	"nettop.local/backend/internal/topology"
)

// cableIndex answers cableProblem without scanning the whole snapshot per
// cable: a batch of 500 cables on the campus (63 000 endpoints) used to scan it
// about 1 500 times. It is built lazily from the snapshot of its first check and
// stays true only while that snapshot changes through added: the cable steps of
// one run of steps (each run takes a fresh index), or a batch's add_cable
// commands (the batch calls reset after any other command). A nil index builds a
// fresh one per check.
type cableIndex struct {
	built     bool
	endpoints map[string]topology.Endpoint // the last endpoint with the ID, as a scan would keep it
	owners    map[string]string            // equipment ID → name, the last one
	cabled    map[string]cabledBy          // endpoint → the first cable on it, in link order
	links     int
}

type cabledBy struct {
	at int // position in the snapshot's links
	id string
}

func (ix *cableIndex) reset() { *ix = cableIndex{} }

func (ix *cableIndex) build(s topology.Snapshot) {
	ix.endpoints = make(map[string]topology.Endpoint, len(s.Endpoints))
	for _, p := range s.Endpoints {
		ix.endpoints[p.ID] = p
	}
	ix.owners = make(map[string]string, len(s.Equipment))
	for _, e := range s.Equipment {
		ix.owners[e.ID] = e.Name
	}
	ix.cabled = map[string]cabledBy{}
	ix.links = 0
	ix.built = true
	for _, l := range s.Links {
		ix.added(l)
	}
}

// added records a link appended to the snapshot. A nil or not yet built index
// has nothing to keep: it is built later from the snapshot, link included.
func (ix *cableIndex) added(l topology.Link) {
	if ix == nil || !ix.built {
		return
	}
	at := ix.links
	ix.links++
	if l.Kind != "cable" {
		return
	}
	for _, id := range []string{l.A, l.B} {
		if _, ok := ix.cabled[id]; !ok {
			ix.cabled[id] = cabledBy{at, l.ID}
		}
	}
}

// cableProblem says in names why a cable cannot join these two endpoints.
func cableProblem(s topology.Snapshot, a, b string, labels map[string]string, ix *cableIndex) string {
	if ix == nil {
		ix = &cableIndex{}
	}
	if !ix.built {
		ix.build(s)
	}
	names := map[string]string{}
	for _, id := range []string{a, b} {
		p, ok := ix.endpoints[id]
		if !ok {
			return gone(labels, id, "endpoint "+id+" does not exist")
		}
		names[id] = ix.owners[p.EquipmentID] + " · " + p.Label
	}
	if a == b {
		return names[a] + " cannot be cabled to itself"
	}
	if ix.endpoints[a].EquipmentID == ix.endpoints[b].EquipmentID {
		return names[a] + " and " + names[b] + " are on the same equipment"
	}
	// The first cable in link order on either end; on a tie the cable is on a.
	onA, cabledA := ix.cabled[a]
	onB, cabledB := ix.cabled[b]
	switch {
	case cabledA && (!cabledB || onA.at <= onB.at):
		return fmt.Sprintf("%s is already cabled (%s)", names[a], onA.id)
	case cabledB:
		return fmt.Sprintf("%s is already cabled (%s)", names[b], onB.id)
	}
	return ""
}
