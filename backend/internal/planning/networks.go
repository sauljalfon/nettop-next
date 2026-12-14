package planning

import (
	"slices"
	"strings"

	"nettop.local/backend/internal/topology"
)

// onlyRouterNetworks is why the networks of any other equipment cannot be changed.
const onlyRouterNetworks = "Only a router's or firewall's networks can be changed here."

// networkOrder lists the IDs once each, in the snapshot's network order (an ID
// the snapshot does not know goes last, in the order given).
func networkOrder(networks []topology.Network, ids []string) []string {
	order := map[string]int{}
	for i, n := range networks {
		order[n.ID] = i + 1
	}
	out := []string{}
	for _, id := range ids {
		if !slices.Contains(out, id) {
			out = append(out, id)
		}
	}
	slices.SortStableFunc(out, func(a, b string) int {
		oa, ob := order[a], order[b]
		if oa == 0 {
			oa = 1 << 30
		}
		if ob == 0 {
			ob = 1 << 30
		}
		return oa - ob
	})
	return out
}

// joinNames is "A", "A and B", "A, B and C".
func joinNames(names []string) string {
	if len(names) < 2 {
		return strings.Join(names, "")
	}
	return strings.Join(names[:len(names)-1], ", ") + " and " + names[len(names)-1]
}

// setNetworks is the set_networks command: the networks of a router or firewall
// after the plan, judged against the proposed topology `current`. A router the
// plan adds has its addition rewritten (NetworkID and its extra rows, like a
// move of added equipment); an installed one gets an entry in NetworkChanges,
// or none when the new set is its installed set.
func setNetworks(next *Plan, base, current topology.Snapshot, id string, ids []string, delta *Plan) error {
	i := slices.IndexFunc(current.Equipment, func(e topology.Equipment) bool { return e.ID == id })
	if i < 0 {
		return invalidf("%s", gone(next.Labels, id, "unknown equipment "+id))
	}
	e := topology.Normalize(current.Equipment[i])
	if e.DeviceType != "router" && e.DeviceType != "firewall" {
		return invalidf(onlyRouterNetworks)
	}
	if len(ids) == 0 {
		return invalidf("Tick at least one network.")
	}
	known := map[string]string{}
	for _, n := range current.Networks {
		known[n.ID] = n.Name
	}
	for _, nid := range ids {
		if _, ok := known[nid]; !ok {
			return invalidf("unknown network %s", nid)
		}
	}
	ordered := networkOrder(current.Networks, ids)
	if now := topology.NetworksOf(current, id); slices.Equal(now, ordered) {
		names := make([]string, len(now))
		for k, nid := range now {
			names[k] = known[nid]
		}
		return invalidf("%s is already in %s", e.Name, joinNames(names))
	}
	// A router the plan adds: its addition carries the networks.
	if j := slices.IndexFunc(next.Equipment, func(x topology.Equipment) bool { return x.ID == id }); j >= 0 {
		next.Equipment[j].NetworkID = ordered[0]
		next.EquipmentNetworks = slices.DeleteFunc(next.EquipmentNetworks, func(x topology.EquipmentNetwork) bool { return x.EquipmentID == id })
		for _, nid := range ordered[1:] {
			next.EquipmentNetworks = append(next.EquipmentNetworks, topology.EquipmentNetwork{EquipmentID: id, NetworkID: nid})
		}
		return nil
	}
	next.NetworkChanges = dropNetworkChanges(next.NetworkChanges, id)
	change := NetworkChange{EquipmentID: id, NetworkIDs: ordered}
	if !slices.Equal(topology.NetworksOf(base, id), ordered) {
		next.NetworkChanges = append(next.NetworkChanges, change)
	}
	delta.NetworkChanges = []NetworkChange{change}
	return nil
}

// networksStep is the Apply/Check step of one Networks… change: the equipment's
// NetworkID becomes the first of its networks in the snapshot's network order
// and its extra rows become the rest.
func networksStep(plan Plan, nc NetworkChange) step {
	return step{"set_networks:" + nc.EquipmentID, func(s *topology.Snapshot) error {
		i := slices.IndexFunc(s.Equipment, func(e topology.Equipment) bool { return e.ID == nc.EquipmentID })
		if i < 0 {
			return invalidf("%s", gone(plan.Labels, nc.EquipmentID, "cannot change the networks of unknown equipment "+nc.EquipmentID))
		}
		if t := topology.Normalize(s.Equipment[i]).DeviceType; t != "router" && t != "firewall" {
			return invalidf(onlyRouterNetworks)
		}
		for _, nid := range nc.NetworkIDs {
			if !slices.ContainsFunc(s.Networks, func(n topology.Network) bool { return n.ID == nid }) {
				return invalidf("%s", gone(plan.Labels, nid, "unknown network "+nid))
			}
		}
		ordered := networkOrder(s.Networks, nc.NetworkIDs)
		if len(ordered) == 0 {
			return invalidf("Tick at least one network.")
		}
		s.Equipment[i].NetworkID = ordered[0]
		s.EquipmentNetworks = slices.DeleteFunc(s.EquipmentNetworks, func(x topology.EquipmentNetwork) bool { return x.EquipmentID == nc.EquipmentID })
		for _, nid := range ordered[1:] {
			s.EquipmentNetworks = append(s.EquipmentNetworks, topology.EquipmentNetwork{EquipmentID: nc.EquipmentID, NetworkID: nid})
		}
		return nil
	}}
}

// dropNetworkChanges removes the entry of the equipment (nil when none is left).
func dropNetworkChanges(list []NetworkChange, id string) []NetworkChange {
	list = slices.DeleteFunc(list, func(n NetworkChange) bool { return n.EquipmentID == id })
	if len(list) == 0 {
		return nil
	}
	return list
}
