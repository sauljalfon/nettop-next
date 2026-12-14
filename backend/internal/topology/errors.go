package topology

import (
	"errors"
	"fmt"
	"strings"
)

// Sentinel errors for presentation and reference data (node layout, networks).
// Repositories wrap them with a readable message; the HTTP layer maps them to
// 404, 409 and 422.
var (
	ErrSiteNotFound    = errors.New("site not found")
	ErrNodeNotFound    = errors.New("node not found")
	ErrNetworkNotFound = errors.New("network not found")
	ErrModelNotFound   = errors.New("device model not found")
	ErrDuplicateName   = errors.New("duplicate name")
	ErrInvalidInput    = errors.New("invalid input")
)

// NodePosition is where the user dropped a node card on its site's screen. It is
// an arrangement, never a physical coordinate.
type NodePosition struct {
	NodeID string  `json:"nodeId"`
	X      float64 `json:"x"`
	Y      float64 `json:"y"`
}

// SiteLayout lists only the nodes with a saved position.
type SiteLayout struct {
	SiteID    string         `json:"siteId"`
	Positions []NodePosition `json:"positions"`
}

// RackPlace is where a rack stands in its node's room: a row from 1 and a
// column from 1 to MaxRackPlacesPerRow. It is presentation data, never topology.
type RackPlace struct {
	RackID string `json:"rackId"`
	Row    int    `json:"row"`
	Col    int    `json:"col"`
}

// NodeRackLayout lists only the racks with a saved place, by row, then column.
type NodeRackLayout struct {
	NodeID string      `json:"nodeId"`
	Places []RackPlace `json:"places"`
}

// MaxRackPlacesPerRow is how many racks one row of a node's room holds.
const MaxRackPlacesPerRow = 5

// MaxLayoutCoordinate bounds saved positions in both axes.
const MaxLayoutCoordinate = 1_000_000

// MaxNetworkNameLength counts characters, not bytes.
const MaxNetworkNameLength = 64

// DraftUse is how many switches one open draft adds on a network.
type DraftUse struct {
	PlanID   string `json:"planId"`
	Name     string `json:"name"`
	Switches int    `json:"switches"`
}

// NetworkUsage is what keeps a network from being removed: installed switches
// and switches added by drafts (stale ones included), in plan creation order.
type NetworkUsage struct {
	Installed int        `json:"installed"`
	Drafts    []DraftUse `json:"drafts"`
}

// InUse reports whether anything uses the network.
func (u NetworkUsage) InUse() bool { return u.Installed > 0 || len(u.Drafts) > 0 }

// NetworkInUseError refuses removing a network that something still uses.
type NetworkInUseError struct {
	Network Network
	Usage   NetworkUsage
}

func deviceCount(n int) string {
	if n == 1 {
		return "1 device"
	}
	return fmt.Sprintf("%d devices", n)
}

func (e *NetworkInUseError) Error() string {
	var parts []string
	if e.Usage.Installed > 0 {
		parts = append(parts, deviceCount(e.Usage.Installed))
	}
	for _, d := range e.Usage.Drafts {
		parts = append(parts, deviceCount(d.Switches)+" in the draft "+d.Name)
	}
	return e.Network.Name + " is used by " + strings.Join(parts, " and by ")
}
