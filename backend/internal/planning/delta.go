package planning

import (
	"fmt"
	"slices"

	"nettop.local/backend/internal/topology"
)

// Delta is the difference between the installed snapshot and a proposed one,
// found by object ID. Recording writes exactly this; it never replays plan
// fields, so Apply stays the single source of truth.
type Delta struct {
	// RemovedCables are the removed links of kind "cable" (a subset of
	// RemovedLinks; bridges go with their equipment and are not listed).
	RemovedCables []string

	RemovedLinks, RemovedEndpoints, RemovedSubpanels, RemovedEquipment, RemovedRacks, RemovedNodes, RemovedSites []string

	AddedSites     []topology.Site
	AddedNodes     []topology.LocationNode
	AddedRacks     []topology.Rack
	AddedEquipment []topology.Equipment
	AddedSubpanels []topology.Subpanel
	AddedEndpoints []topology.Endpoint
	AddedLinks     []topology.Link
	// Moved holds the new rack, unit and half of equipment present in both.
	Moved []topology.Equipment
	// The extra networks of the routers and firewalls added and removed (those of
	// removed equipment go with it in the database too).
	AddedEquipmentNetworks, RemovedEquipmentNetworks []topology.EquipmentNetwork
	// Renetworked holds, as proposed, the routers and firewalls present in both
	// whose NetworkID or extra networks changed (their rows are in the two lists above).
	Renetworked []topology.Equipment
}

// Diff compares installed with proposed. Any change to an existing object other
// than an equipment placement (rack, unit and half) is a bug in the plan or in Apply,
// so it returns an error instead of silently ignoring it.
func Diff(installed, proposed topology.Snapshot) (Delta, error) {
	var d Delta
	if !slices.Equal(installed.Networks, proposed.Networks) {
		return d, fmt.Errorf("networks changed between installed and proposed")
	}
	var err error
	d.RemovedSites, d.AddedSites, err = byID("site", installed.Sites, proposed.Sites, func(s topology.Site) string { return s.ID }, func(a, b topology.Site) bool { return a == b })
	if err != nil {
		return d, err
	}
	d.RemovedNodes, d.AddedNodes, err = byID("node", installed.Nodes, proposed.Nodes, func(n topology.LocationNode) string { return n.ID }, func(a, b topology.LocationNode) bool { return a == b })
	if err != nil {
		return d, err
	}
	d.RemovedRacks, d.AddedRacks, err = byID("rack", installed.Racks, proposed.Racks, func(r topology.Rack) string { return r.ID }, func(a, b topology.Rack) bool { return a == b })
	if err != nil {
		return d, err
	}
	d.RemovedEquipment, d.AddedEquipment, err = byID("equipment", installed.Equipment, proposed.Equipment, func(e topology.Equipment) string { return e.ID }, func(a, b topology.Equipment) bool {
		a, b = topology.Normalize(a), topology.Normalize(b)
		if a != b {
			a.RackID, a.Unit, a.Half = b.RackID, b.Unit, b.Half // a placement is allowed
			if a.DeviceType == "router" || a.DeviceType == "firewall" {
				a.NetworkID = b.NetworkID // so is the networks change of a router or firewall
			}
			return a == b
		}
		return true
	})
	if err != nil {
		return d, err
	}
	was := map[string]topology.Equipment{}
	for _, e := range installed.Equipment {
		was[e.ID] = e
	}
	for _, e := range proposed.Equipment {
		if old, ok := was[e.ID]; ok && (old.RackID != e.RackID || old.Unit != e.Unit || old.Half != e.Half) {
			d.Moved = append(d.Moved, e)
		}
	}
	if d.AddedEquipmentNetworks, d.RemovedEquipmentNetworks, err = diffEquipmentNetworks(installed, proposed); err != nil {
		return d, err
	}
	rows := map[string]bool{} // routers and firewalls in both whose extra networks changed
	for _, x := range append(slices.Clone(d.AddedEquipmentNetworks), d.RemovedEquipmentNetworks...) {
		rows[x.EquipmentID] = true
	}
	for _, e := range proposed.Equipment {
		if old, ok := was[e.ID]; ok && (old.NetworkID != e.NetworkID || rows[e.ID]) {
			d.Renetworked = append(d.Renetworked, e)
		}
	}
	d.RemovedSubpanels, d.AddedSubpanels, err = byID("subpanel", installed.Subpanels, proposed.Subpanels, func(s topology.Subpanel) string { return s.ID }, func(a, b topology.Subpanel) bool { return a == b })
	if err != nil {
		return d, err
	}
	d.RemovedEndpoints, d.AddedEndpoints, err = byID("endpoint", installed.Endpoints, proposed.Endpoints, func(e topology.Endpoint) string { return e.ID }, func(a, b topology.Endpoint) bool { return a == b })
	if err != nil {
		return d, err
	}
	d.RemovedLinks, d.AddedLinks, err = byID("link", installed.Links, proposed.Links, func(l topology.Link) string { return l.ID }, func(a, b topology.Link) bool { return a == b })
	if err != nil {
		return d, err
	}
	kind := map[string]string{}
	for _, l := range installed.Links {
		kind[l.ID] = l.Kind
	}
	for _, id := range d.RemovedLinks {
		if kind[id] == "cable" {
			d.RemovedCables = append(d.RemovedCables, id)
		}
	}
	return d, nil
}

// byID returns the IDs only in old, the items only in new, and an error when an
// item in both differs (according to same).
func byID[T any](kind string, old, new []T, id func(T) string, same func(a, b T) bool) (removed []string, added []T, err error) {
	was := make(map[string]T, len(old))
	for _, item := range old {
		was[id(item)] = item
	}
	now := make(map[string]bool, len(new))
	for _, item := range new {
		now[id(item)] = true
		prev, ok := was[id(item)]
		if !ok {
			added = append(added, item)
		} else if !same(prev, item) {
			return nil, nil, fmt.Errorf("%s %s changed in place; only placements may change", kind, id(item))
		}
	}
	for _, item := range old {
		if !now[id(item)] {
			removed = append(removed, id(item))
		}
	}
	return removed, added, nil
}

// diffEquipmentNetworks finds the extra networks of added and removed equipment,
// and of a router or firewall present in both: its added and removed rows (its
// NetworkID is compared by Diff). Any other equipment in both must keep its
// networks: changing them is not a placement.
func diffEquipmentNetworks(installed, proposed topology.Snapshot) (added, removed []topology.EquipmentNetwork, err error) {
	was, now := map[string]bool{}, map[string]bool{}
	for _, e := range installed.Equipment {
		was[e.ID] = true
	}
	renetworkable := map[string]bool{}
	for _, e := range proposed.Equipment {
		now[e.ID] = true
		if t := topology.Normalize(e).DeviceType; t == "router" || t == "firewall" {
			renetworkable[e.ID] = true
		}
	}
	had := map[topology.EquipmentNetwork]bool{}
	has := map[topology.EquipmentNetwork]bool{}
	for _, x := range installed.EquipmentNetworks {
		had[x] = true
	}
	for _, x := range proposed.EquipmentNetworks {
		has[x] = true
	}
	for _, x := range installed.EquipmentNetworks {
		switch {
		case !now[x.EquipmentID]:
			removed = append(removed, x)
		case !has[x]:
			if !renetworkable[x.EquipmentID] {
				return nil, nil, fmt.Errorf("equipment %s changed in place; only placements may change (its network %s was taken away)", x.EquipmentID, x.NetworkID)
			}
			removed = append(removed, x)
		}
	}
	for _, x := range proposed.EquipmentNetworks {
		switch {
		case !was[x.EquipmentID]:
			added = append(added, x)
		case !had[x]:
			if !renetworkable[x.EquipmentID] {
				return nil, nil, fmt.Errorf("equipment %s changed in place; only placements may change (it gained network %s)", x.EquipmentID, x.NetworkID)
			}
			added = append(added, x)
		}
	}
	return added, removed, nil
}
