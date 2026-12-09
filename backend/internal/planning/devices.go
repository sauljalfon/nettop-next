package planning

import (
	"errors"
	"fmt"
	"slices"
	"strings"
	"unicode/utf8"

	"nettop.local/backend/internal/topology"
)

// MaxLancastConverters is the most converters (positions) one Lancast chassis has.
const MaxLancastConverters = 16

// device is what add_equipment makes of an input once its type, text, role,
// networks and half are settled. Roles come from the type, never from a name.
type device struct {
	Type, Text, Role, NetworkID, Half string
	Extras                            []string // a router's or firewall's networks beyond NetworkID
}

// resolveDevice settles the type, text, role, networks and half of an
// equipment input against the networks of s. The errors are the user's: they
// name the device. A switch (or panel) given none of the 2b fields resolves
// exactly as before 2b.
func resolveDevice(s topology.Snapshot, e EquipmentInput) (device, error) {
	d := device{Type: e.DeviceType, Text: strings.TrimSpace(e.DeviceText), Role: e.Role, Half: e.Half}
	switch e.Kind {
	case "switch":
		if d.Type == "" {
			d.Type = "switch"
		}
		if !slices.Contains(topology.ActiveDeviceTypes, d.Type) {
			return d, fmt.Errorf("%s: a switch-kind device is a switch, router, firewall, server or other, not %q", e.Name, d.Type)
		}
	case "panel":
		if d.Type == "" {
			d.Type = "panel"
		}
		if !slices.Contains(topology.PanelDeviceTypes, d.Type) {
			return d, fmt.Errorf("%s: a panel is a panel or a lancast, not %q", e.Name, d.Type)
		}
	default:
		if e.DeviceType != "" {
			return d, fmt.Errorf("%s: only a switch or a panel has a device type", e.Name)
		}
		d.Type = ""
	}

	// The role: set by the type for the new types, and checked for a switch, panel or rack item as before.
	want := map[string]string{"router": "backbone", "firewall": "backbone", "server": "access", "other": "access", "lancast": "passive"}[d.Type]
	if want != "" {
		if d.Role != "" && d.Role != want {
			return d, fmt.Errorf("%s: a %s has role %s, not %s", e.Name, d.Type, want, d.Role)
		}
		d.Role = want
	}

	if d.Type == "other" {
		if n := utf8.RuneCountInString(d.Text); n < 1 || n > topology.MaxDeviceText {
			return d, fmt.Errorf("%s: say what it is (1–%d characters)", e.Name, topology.MaxDeviceText)
		}
	} else if d.Text != "" {
		return d, fmt.Errorf("%s: what it is is only for an Other device", e.Name)
	}

	switch d.Half {
	case "":
	case "left", "right":
		if e.Height != 1 {
			return d, fmt.Errorf("%s: only a 1U device can be on half a unit", e.Name)
		}
	default:
		return d, fmt.Errorf("%s: half must be left or right", e.Name)
	}

	// The networks: the ones asked for, once each, in the snapshot's network order.
	asked := []string{}
	for _, id := range append([]string{e.NetworkID}, e.NetworkIDs...) {
		if id != "" && !slices.Contains(asked, id) {
			asked = append(asked, id)
		}
	}
	order := map[string]int{}
	for i, n := range s.Networks {
		order[n.ID] = i
	}
	for _, id := range asked {
		if _, ok := order[id]; !ok {
			return d, fmt.Errorf("%s: unknown network %s", e.Name, id)
		}
	}
	slices.SortStableFunc(asked, func(a, b string) int { return order[a] - order[b] })
	switch d.Type {
	case "router", "firewall":
		if len(asked) == 0 {
			return d, errors.New("Tick at least one network.")
		}
		d.NetworkID, d.Extras = asked[0], asked[1:]
	case "switch", "server", "other":
		switch {
		case len(asked) == 0 && d.Type == "switch":
			return d, errors.New("a switch requires networkId")
		case len(asked) == 0:
			return d, fmt.Errorf("%s: a %s is on exactly one network: choose it", e.Name, d.Type)
		case len(asked) > 1:
			return d, fmt.Errorf("%s: a %s is on exactly one network", e.Name, d.Type)
		}
		d.NetworkID = asked[0]
	default: // panel, lancast, rack item
		if len(asked) > 0 {
			switch {
			case e.Kind == "panel":
				return d, errors.New("passive panels are shared and cannot have a networkId")
			default:
				return d, errors.New("a rack item cannot have a networkId")
			}
		}
	}
	return d, nil
}
