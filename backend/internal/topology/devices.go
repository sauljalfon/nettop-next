package topology

import (
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"
)

// The device types. A switch-kind equipment is one of ActiveDeviceTypes and a
// panel-kind one of PanelDeviceTypes; an HDF and a rack item have none.
var (
	ActiveDeviceTypes = []string{"switch", "router", "firewall", "server", "other"}
	PanelDeviceTypes  = []string{"panel", "lancast"}
)

// MaxDeviceText is the longest "what it is" of an Other device, in characters.
const MaxDeviceText = 100

// Normalize reads a row or plan from before 2b: an empty DeviceType becomes
// switch (kind switch) or panel (kind panel). Nothing else changes.
func Normalize(e Equipment) Equipment {
	if e.DeviceType == "" {
		switch e.Kind {
		case "switch":
			e.DeviceType = "switch"
		case "panel":
			e.DeviceType = "panel"
		}
	}
	return e
}

// NetworksOf is the equipment's networks: NetworkID, then the extras of a
// router or firewall in the snapshot's network order. Passives have none.
func NetworksOf(s Snapshot, id string) []string {
	var own string
	for _, e := range s.Equipment {
		if e.ID == id {
			own = e.NetworkID
			break
		}
	}
	if own == "" {
		return nil
	}
	out := []string{own}
	extra := map[string]bool{}
	for _, x := range s.EquipmentNetworks {
		if x.EquipmentID == id {
			extra[x.NetworkID] = true
		}
	}
	for _, n := range s.Networks {
		if extra[n.ID] && n.ID != own {
			out = append(out, n.ID)
			delete(extra, n.ID)
		}
	}
	rest := make([]string, 0, len(extra))
	for n := range extra { // a network the snapshot does not list: kept, in a fixed order
		rest = append(rest, n)
	}
	slices.Sort(rest)
	return append(out, rest...)
}

func deviceWho(e Equipment) string {
	if e.Name != "" {
		return e.Name
	}
	return e.ID
}

// deviceProblem checks the device type, its role, its text and its half
// (never its networks: see networksProblem). e is normalized.
func deviceProblem(e Equipment) error {
	who := deviceWho(e)
	switch e.Kind {
	case "switch", "panel":
		types := ActiveDeviceTypes
		if e.Kind == "panel" {
			types = PanelDeviceTypes
		}
		if !slices.Contains(types, e.DeviceType) {
			return fmt.Errorf("%s: a %s cannot be a %q", who, e.Kind, e.DeviceType)
		}
	default:
		if e.DeviceType != "" {
			return fmt.Errorf("%s: only a switch or a panel has a device type", who)
		}
	}
	switch e.DeviceType {
	case "router", "firewall":
		if e.Role != "backbone" {
			return fmt.Errorf("%s: a %s is at the top: role backbone", who, e.DeviceType)
		}
	case "server":
		if e.Role != "access" {
			return fmt.Errorf("%s: a server is an end device: role access", who)
		}
	case "other":
		if e.Role != "access" {
			return fmt.Errorf("%s: an other device is an end device: role access", who)
		}
	case "lancast":
		if e.Role != "passive" {
			return fmt.Errorf("%s: a Lancast is passive: role passive", who)
		}
	}
	if e.DeviceType == "other" {
		if n := utf8.RuneCountInString(e.DeviceText); n < 1 || strings.TrimSpace(e.DeviceText) != e.DeviceText {
			return fmt.Errorf("%s: say what it is (an Other device needs a short text)", who)
		}
	} else if e.DeviceText != "" {
		return fmt.Errorf("%s: what it is is only for an Other device", who)
	}
	switch e.Half {
	case "":
	case "left", "right":
		if e.Kind == "hdf" {
			return fmt.Errorf("%s: an HDF takes the whole unit", who)
		}
		if e.Height != 1 {
			return fmt.Errorf("%s: only a 1U device can be on half a unit", who)
		}
	default:
		return fmt.Errorf("%s: half must be left or right, not %q", who, e.Half)
	}
	return nil
}

// networksProblem checks the extra networks of every device: only a router or
// firewall has any, each exists, none repeats the device's own or another extra.
func networksProblem(s Snapshot, equipment map[string]Equipment, networks map[string]bool) error {
	seen := map[string]bool{}
	order := map[string]int{}
	for i, n := range s.Networks {
		order[n.ID] = i
	}
	for _, x := range s.EquipmentNetworks {
		e, ok := equipment[x.EquipmentID]
		if !ok {
			return fmt.Errorf("networks of unknown equipment %s", x.EquipmentID)
		}
		who := deviceWho(e)
		if e.DeviceType != "router" && e.DeviceType != "firewall" {
			return fmt.Errorf("%s: only a router or a firewall can be on more than one network", who)
		}
		if !networks[x.NetworkID] {
			return fmt.Errorf("%s: network %s does not exist", who, x.NetworkID)
		}
		key := x.EquipmentID + "/" + x.NetworkID
		if x.NetworkID == e.NetworkID || seen[key] {
			return fmt.Errorf("%s: lists network %s twice", who, x.NetworkID)
		}
		if order[x.NetworkID] < order[e.NetworkID] {
			return fmt.Errorf("%s: its network must be the first of its networks in the networks' order, but %s comes before it", who, x.NetworkID)
		}
		seen[key] = true
	}
	return nil
}

// slotsOf are the halves of a unit the equipment takes: both for a full-width
// device, one for a half.
func slotsOf(e Equipment) []string {
	if e.Half == "" {
		return []string{"left", "right"}
	}
	return []string{e.Half}
}

// Slots is slotsOf for the persistence layer.
func Slots(e Equipment) []string { return slotsOf(e) }
