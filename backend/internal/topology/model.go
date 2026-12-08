package topology

import "encoding/json"

// The detail fields on the types below are flat, optional strings (empty
// means not set). They are descriptive data, never topology: nothing traverses
// them, and keeping the structs comparable lets Diff compare with ==. See
// details.go for the value sets and limits.
type Site struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	Location    string `json:"location,omitempty"`
	Description string `json:"description,omitempty"`
}
type LocationNode struct {
	ID          string `json:"id"`
	Name        string `json:"name"`
	SiteID      string `json:"siteId"`
	Location    string `json:"location,omitempty"`
	Description string `json:"description,omitempty"`
}

type Network struct {
	ID    string `json:"id"`
	Name  string `json:"name"`
	Color string `json:"color"`
}

type Equipment struct {
	ID        string `json:"id"`
	Name      string `json:"name"`
	Kind      string `json:"kind"`
	Role      string `json:"role"`
	NetworkID string `json:"networkId,omitempty"`
	RackID    string `json:"rackId"`
	Unit      int    `json:"unit"`
	Height    int    `json:"height"`

	Manufacturer string `json:"manufacturer,omitempty"`
	Model        string `json:"model,omitempty"`
	SerialNumber string `json:"serialNumber,omitempty"`
	IPAddress    string `json:"ipAddress,omitempty"`
	Status       string `json:"status,omitempty"`
	Description  string `json:"description,omitempty"`

	// ItemType and ItemText are only for a rack item (kind rack_item): its
	// type and, for an Other, what it is.
	ItemType string `json:"itemType,omitempty"`
	ItemText string `json:"itemText,omitempty"`

	// DeviceType is the type of an active device (kind switch: switch, router,
	// firewall, server or other) or of a panel (panel or lancast); an HDF and a
	// rack item have none. Empty on a stored row or plan from before 2b: see
	// Normalize. DeviceText says what an Other device is. Half is "left" or
	// "right" for a device on half a unit (height 1 only), empty for the whole
	// width. A router's or firewall's networks beyond NetworkID are in
	// Snapshot.EquipmentNetworks, so Equipment stays comparable.
	DeviceType string `json:"deviceType,omitempty"`
	DeviceText string `json:"deviceText,omitempty"`
	Half       string `json:"half,omitempty"`
}

type Rack struct {
	NodeID      string `json:"nodeId"`
	ID          string `json:"id"`
	Name        string `json:"name"`
	Units       int    `json:"units"`
	Location    string `json:"location,omitempty"`
	RackType    string `json:"rackType,omitempty"`
	Description string `json:"description,omitempty"`
}

type Endpoint struct {
	ID          string `json:"id"`
	EquipmentID string `json:"equipmentId"`
	Label       string `json:"label"`
	SubpanelID  string `json:"subpanelId,omitempty"`
	Position    int    `json:"position,omitempty"`
	Side        string `json:"side,omitempty"`
	// PortGroup is the 1-based group of a switch port made by add_equipment's
	// portGroups (0 for ports saved before groups, and for panels and HDFs).
	// Position orders a switch's ports (1…N in group order); 0 means saved
	// before positions, and such ports are ordered as before.
	PortGroup int `json:"portGroup,omitempty"`

	PortType    string `json:"portType,omitempty"`
	Connector   string `json:"connector,omitempty"`
	Speed       string `json:"speed,omitempty"`
	State       string `json:"state,omitempty"`
	Description string `json:"description,omitempty"`
}

// Subpanel is one row/column block of an HDF chassis. Row and Column are
// structured identity fields; labels are display text and are never parsed.
type Subpanel struct {
	ID          string `json:"id"`
	EquipmentID string `json:"equipmentId"`
	Row         int    `json:"row"`
	Column      string `json:"column"`
}

type Link struct {
	ID   string `json:"id"`
	A    string `json:"a"`
	B    string `json:"b"`
	Kind string `json:"kind"` // cable or internal

	// Cables only; a bridge carries none.
	Label  string `json:"label,omitempty"`
	Status string `json:"status,omitempty"`
	Notes  string `json:"notes,omitempty"`
}

type Snapshot struct {
	Networks  []Network      `json:"networks"`
	Subpanels []Subpanel     `json:"subpanels"`
	Sites     []Site         `json:"sites"`
	Nodes     []LocationNode `json:"nodes"`
	Context   string         `json:"context"`
	Revision  string         `json:"revision"`
	Site      string         `json:"site"`
	Room      string         `json:"room"`
	Racks     []Rack         `json:"racks"`
	Equipment []Equipment    `json:"equipment"`
	Endpoints []Endpoint     `json:"endpoints"`
	Links     []Link         `json:"links"`

	// EquipmentNetworks are the networks of a router or firewall beyond its
	// NetworkID (it has one or more, all equal). Never null in JSON.
	EquipmentNetworks []EquipmentNetwork `json:"equipmentNetworks"`
}

type EquipmentNetwork struct {
	EquipmentID string `json:"equipmentId"`
	NetworkID   string `json:"networkId"`
}

// MarshalJSON writes equipmentNetworks as [] when there are none.
func (s Snapshot) MarshalJSON() ([]byte, error) {
	type plain Snapshot
	if s.EquipmentNetworks == nil {
		s.EquipmentNetworks = []EquipmentNetwork{}
	}
	return json.Marshal(plain(s))
}
