package persistence

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math"
	"slices"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"nettop.local/backend/internal/topology"
)

// Node layout and networks are presentation and reference data. None of these
// methods touches installed_topology or plans, so no revision ever changes.
// Every network write needs an actor and writes one audit row per change (a
// rename and a recolour are two), with the name at the time.

func (s *Store) requireSite(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, siteID string) error {
	var found bool
	if err := q.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM sites WHERE id=$1)`, siteID).Scan(&found); err != nil {
		return err
	}
	if !found {
		return fmt.Errorf("%w: %s", topology.ErrSiteNotFound, siteID)
	}
	return nil
}

// SiteLayout returns the saved positions of the site's nodes; nodes never moved
// have none.
func (s *Store) SiteLayout(ctx context.Context, siteID string) (topology.SiteLayout, error) {
	layout := topology.SiteLayout{SiteID: siteID, Positions: []topology.NodePosition{}}
	if err := s.requireSite(ctx, s.pool, siteID); err != nil {
		return layout, err
	}
	rows, err := s.pool.Query(ctx, `SELECT l.node_id,l.x,l.y FROM node_layouts l JOIN location_nodes n ON n.id=l.node_id WHERE n.site_id=$1 ORDER BY l.node_id`, siteID)
	if err != nil {
		return layout, err
	}
	defer rows.Close()
	for rows.Next() {
		var p topology.NodePosition
		if err = rows.Scan(&p.NodeID, &p.X, &p.Y); err != nil {
			return layout, err
		}
		layout.Positions = append(layout.Positions, p)
	}
	return layout, rows.Err()
}

// SaveNodePosition upserts one node's position; the last write wins.
func (s *Store) SaveNodePosition(ctx context.Context, siteID, nodeID string, x, y float64) error {
	if _, err := actorOf(ctx); err != nil { // not audited, but never without an actor
		return err
	}
	if err := s.requireSite(ctx, s.pool, siteID); err != nil {
		return err
	}
	if math.IsNaN(x) || math.IsNaN(y) || math.Abs(x) > topology.MaxLayoutCoordinate || math.Abs(y) > topology.MaxLayoutCoordinate {
		return fmt.Errorf("%w: x and y must be numbers between -%d and %d", topology.ErrInvalidInput, topology.MaxLayoutCoordinate, topology.MaxLayoutCoordinate)
	}
	tag, err := s.pool.Exec(ctx, `INSERT INTO node_layouts(node_id,x,y) SELECT id,$3,$4 FROM location_nodes WHERE id=$2 AND site_id=$1
		ON CONFLICT (node_id) DO UPDATE SET x=EXCLUDED.x, y=EXCLUDED.y, updated_at=now()`, siteID, nodeID, x, y)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return fmt.Errorf("%w: node %s does not belong to site %s", topology.ErrInvalidInput, nodeID, siteID)
	}
	return nil
}

// ResetSiteLayout removes the saved positions of this site's nodes only.
func (s *Store) ResetSiteLayout(ctx context.Context, siteID string) error {
	if _, err := actorOf(ctx); err != nil { // not audited, but never without an actor
		return err
	}
	if err := s.requireSite(ctx, s.pool, siteID); err != nil {
		return err
	}
	_, err := s.pool.Exec(ctx, `DELETE FROM node_layouts WHERE node_id IN (SELECT id FROM location_nodes WHERE site_id=$1)`, siteID)
	return err
}

// requireNode fails with ErrNodeNotFound for an unknown node.
func requireNode(ctx context.Context, q interface {
	QueryRow(context.Context, string, ...any) pgx.Row
}, nodeID string) error {
	var found bool
	if err := q.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM location_nodes WHERE id=$1)`, nodeID).Scan(&found); err != nil {
		return err
	}
	if !found {
		return fmt.Errorf("%w: %s", topology.ErrNodeNotFound, nodeID)
	}
	return nil
}

// NodeRackLayout returns the saved places of the racks installed in the node,
// by row, then column. A place left by a rack since moved to another node is
// not returned; a deleted rack's place is gone with it.
func (s *Store) NodeRackLayout(ctx context.Context, nodeID string) ([]topology.RackPlace, error) {
	places := []topology.RackPlace{}
	if err := requireNode(ctx, s.pool, nodeID); err != nil {
		return places, err
	}
	rows, err := s.pool.Query(ctx, `SELECT p.rack_id,p.row,p.col FROM node_rack_places p JOIN racks r ON r.id=p.rack_id AND r.node_id=p.node_id
		WHERE p.node_id=$1 ORDER BY p.row,p.col`, nodeID)
	if err != nil {
		return places, err
	}
	defer rows.Close()
	for rows.Next() {
		var p topology.RackPlace
		if err = rows.Scan(&p.RackID, &p.Row, &p.Col); err != nil {
			return places, err
		}
		places = append(places, p)
	}
	return places, rows.Err()
}

// SaveNodeRackLayout replaces the node's rack places whole, in one
// transaction; the last write wins. Every place must name a rack, be in a row
// from 1 and a column from 1 to 5, hold one rack, and name each rack once, and
// that rack must be installed in this node.
//
// Locks, in the order every writer uses: the installed root FOR SHARE (so a
// Record, which takes it FOR UPDATE and may delete a rack or the node, runs
// wholly before or after the save; saves still share it), then the node row,
// which orders two saves of the same node. Neither changes a revision.
func (s *Store) SaveNodeRackLayout(ctx context.Context, nodeID string, places []topology.RackPlace) error {
	if _, err := actorOf(ctx); err != nil { // not audited, but never without an actor
		return err
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, `SELECT revision FROM installed_topology WHERE singleton=true FOR SHARE`); err != nil {
		return err
	}
	var locked string
	err = tx.QueryRow(ctx, `SELECT id FROM location_nodes WHERE id=$1 FOR NO KEY UPDATE`, nodeID).Scan(&locked)
	if errors.Is(err, pgx.ErrNoRows) {
		return fmt.Errorf("%w: %s", topology.ErrNodeNotFound, nodeID)
	}
	if err != nil {
		return err
	}
	racks := make([]string, 0, len(places))
	seenRack, seenPlace := map[string]bool{}, map[[2]int]bool{}
	for _, p := range places {
		if strings.TrimSpace(p.RackID) == "" {
			return fmt.Errorf("%w: every place needs a rackId", topology.ErrInvalidInput)
		}
		if p.Row < 1 || p.Col < 1 || p.Col > topology.MaxRackPlacesPerRow {
			return fmt.Errorf("%w: rack %s: the row must be 1 or more and the column 1 to %d", topology.ErrInvalidInput, p.RackID, topology.MaxRackPlacesPerRow)
		}
		if seenRack[p.RackID] {
			return fmt.Errorf("%w: rack %s has more than one place", topology.ErrInvalidInput, p.RackID)
		}
		if seenPlace[[2]int{p.Row, p.Col}] {
			return fmt.Errorf("%w: two racks in row %d, column %d", topology.ErrInvalidInput, p.Row, p.Col)
		}
		seenRack[p.RackID], seenPlace[[2]int{p.Row, p.Col}] = true, true
		racks = append(racks, p.RackID)
	}
	var missing []string
	if err = tx.QueryRow(ctx, `SELECT coalesce(array_agg(x ORDER BY x),'{}') FROM unnest($2::text[]) x WHERE NOT EXISTS (SELECT 1 FROM racks WHERE id=x AND node_id=$1)`, nodeID, racks).Scan(&missing); err != nil {
		return err
	}
	if len(missing) > 0 {
		return fmt.Errorf("%w: rack %s is not installed in node %s", topology.ErrInvalidInput, missing[0], nodeID)
	}
	// A rack moved here from another node may still hold its old place there.
	if _, err = tx.Exec(ctx, `DELETE FROM node_rack_places WHERE node_id=$1 OR rack_id=ANY($2)`, nodeID, racks); err != nil {
		return err
	}
	for _, p := range places {
		if _, err = tx.Exec(ctx, `INSERT INTO node_rack_places(node_id,rack_id,row,col) VALUES($1,$2,$3,$4)`, nodeID, p.RackID, p.Row, p.Col); err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

// networkName trims and validates a display name: 1–64 characters.
func networkName(name string) (string, error) {
	name = strings.TrimSpace(name)
	if n := utf8.RuneCountInString(name); n < 1 || n > topology.MaxNetworkNameLength {
		return "", fmt.Errorf("%w: a network name must be 1–%d characters", topology.ErrInvalidInput, topology.MaxNetworkNameLength)
	}
	return name, nil
}

func duplicateName(err error) error {
	var pg *pgconn.PgError
	if errors.As(err, &pg) && pg.Code == "23505" && pg.ConstraintName == "networks_name_unique" {
		return fmt.Errorf("%w: a network with this name already exists (ignoring case)", topology.ErrDuplicateName)
	}
	return err
}

// CreateNetwork adds a network with a server-generated, permanent ID. It takes
// the next place in the creation order. An empty color is the first default
// colour no network uses.
func (s *Store) CreateNetwork(ctx context.Context, name, color string) (topology.Network, error) {
	if _, err := actorOf(ctx); err != nil {
		return topology.Network{}, err
	}
	name, err := networkName(name)
	if err != nil {
		return topology.Network{}, err
	}
	if color != "" {
		if color, err = topology.NetworkColor(color); err != nil {
			return topology.Network{}, err
		}
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return topology.Network{}, err
	}
	defer tx.Rollback(ctx)
	if color == "" {
		// Serialise creators so two networks do not take the same default.
		if _, err = tx.Exec(ctx, `LOCK TABLE networks IN SHARE ROW EXCLUSIVE MODE`); err != nil {
			return topology.Network{}, err
		}
		rows, err := tx.Query(ctx, `SELECT color FROM networks`)
		if err != nil {
			return topology.Network{}, err
		}
		var existing []topology.Network
		for rows.Next() {
			var c string
			if err = rows.Scan(&c); err != nil {
				rows.Close()
				return topology.Network{}, err
			}
			existing = append(existing, topology.Network{Color: c})
		}
		rows.Close()
		if err = rows.Err(); err != nil {
			return topology.Network{}, err
		}
		color = topology.NextNetworkColor(existing)
	}
	n := topology.Network{ID: "network-" + rand.Text(), Name: name, Color: color}
	if _, err = tx.Exec(ctx, `INSERT INTO networks(id,name,color) VALUES($1,$2,$3)`, n.ID, n.Name, n.Color); err != nil {
		return topology.Network{}, duplicateName(err)
	}
	if err = writeAudit(ctx, tx, AuditEntry{Kind: "network", Action: "create", ObjectKind: "network", ObjectID: n.ID, ObjectLabel: n.Name, Details: map[string]any{"color": n.Color}}); err != nil {
		return topology.Network{}, err
	}
	if err = tx.Commit(ctx); err != nil {
		return topology.Network{}, err
	}
	return n, nil
}

// UpdateNetwork changes the display name and/or the colour; a nil field is
// left as it is. No revision, plan or draft is touched.
func (s *Store) UpdateNetwork(ctx context.Context, id string, name, color *string) (topology.Network, error) {
	if _, err := actorOf(ctx); err != nil {
		return topology.Network{}, err
	}
	if name == nil && color == nil {
		return topology.Network{}, fmt.Errorf("%w: nothing to change", topology.ErrInvalidInput)
	}
	var newName, newColor any
	if name != nil {
		v, err := networkName(*name)
		if err != nil {
			return topology.Network{}, err
		}
		newName = v
	}
	if color != nil {
		v, err := topology.NetworkColor(*color)
		if err != nil {
			return topology.Network{}, err
		}
		newColor = v
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return topology.Network{}, err
	}
	defer tx.Rollback(ctx)
	var old topology.Network
	err = tx.QueryRow(ctx, `SELECT id,name,color FROM networks WHERE id=$1 FOR UPDATE`, id).Scan(&old.ID, &old.Name, &old.Color)
	if errors.Is(err, pgx.ErrNoRows) {
		return topology.Network{}, fmt.Errorf("%w: %s", topology.ErrNetworkNotFound, id)
	}
	if err != nil {
		return topology.Network{}, err
	}
	var n topology.Network
	if err = tx.QueryRow(ctx, `UPDATE networks SET name=COALESCE($2,name), color=COALESCE($3,color) WHERE id=$1 RETURNING id,name,color`, id, newName, newColor).Scan(&n.ID, &n.Name, &n.Color); err != nil {
		return topology.Network{}, duplicateName(err)
	}
	if n.Name != old.Name {
		if err = writeAudit(ctx, tx, AuditEntry{Kind: "network", Action: "rename", ObjectKind: "network", ObjectID: id, ObjectLabel: n.Name, Details: map[string]any{"from": old.Name, "to": n.Name}}); err != nil {
			return topology.Network{}, err
		}
	}
	if n.Color != old.Color {
		if err = writeAudit(ctx, tx, AuditEntry{Kind: "network", Action: "recolour", ObjectKind: "network", ObjectID: id, ObjectLabel: n.Name, Details: map[string]any{"from": old.Color, "to": n.Color}}); err != nil {
			return topology.Network{}, err
		}
	}
	return n, tx.Commit(ctx)
}

// networkUsage is the one count behind NetworkUsage and DeleteNetwork: the
// installed equipment on the network (a router's or firewall's extra networks
// count too), plus the active devices each plan that is not
// recorded adds on it, by any of their networks (stale drafts included; placements never count).
func networkUsage(ctx context.Context, tx pgx.Tx, id string) (topology.Network, topology.NetworkUsage, error) {
	n := topology.Network{}
	usage := topology.NetworkUsage{Drafts: []topology.DraftUse{}}
	err := tx.QueryRow(ctx, `SELECT id,name,color FROM networks WHERE id=$1`, id).Scan(&n.ID, &n.Name, &n.Color)
	if errors.Is(err, pgx.ErrNoRows) {
		return n, usage, fmt.Errorf("%w: %s", topology.ErrNetworkNotFound, id)
	}
	if err != nil {
		return n, usage, err
	}
	if err = tx.QueryRow(ctx, `SELECT (SELECT count(*) FROM equipment WHERE network_id=$1) + (SELECT count(*) FROM equipment_networks WHERE network_id=$1)`, id).Scan(&usage.Installed); err != nil {
		return n, usage, err
	}
	rows, err := tx.Query(ctx, `SELECT id FROM plans WHERE status <> 'recorded' ORDER BY created_at,id`)
	if err != nil {
		return n, usage, err
	}
	var ids []string
	for rows.Next() {
		var pid string
		if err = rows.Scan(&pid); err != nil {
			rows.Close()
			return n, usage, err
		}
		ids = append(ids, pid)
	}
	rows.Close()
	if err = rows.Err(); err != nil {
		return n, usage, err
	}
	for _, pid := range ids {
		p, err := loadPlan(ctx, tx, pid, false)
		if err != nil {
			return n, usage, err
		}
		ticked := map[string]bool{} // the routers and firewalls that tick it as an extra network
		for _, x := range p.EquipmentNetworks {
			if x.NetworkID == id {
				ticked[x.EquipmentID] = true
			}
		}
		switches := 0 // active devices of the draft on the network, by any of their networks
		for _, e := range p.Equipment {
			if e.Kind == "switch" && (e.NetworkID == id || ticked[e.ID]) {
				switches++
			}
		}
		for _, nc := range p.NetworkChanges { // an installed router or firewall the draft puts on the network
			if slices.Contains(nc.NetworkIDs, id) {
				switches++
			}
		}
		if switches > 0 {
			usage.Drafts = append(usage.Drafts, topology.DraftUse{PlanID: p.ID, Name: p.Name, Switches: switches})
		}
	}
	return n, usage, nil
}

// NetworkUsage says what uses a network, without locking anything.
func (s *Store) NetworkUsage(ctx context.Context, id string) (topology.NetworkUsage, error) {
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return topology.NetworkUsage{}, err
	}
	defer tx.Rollback(ctx)
	_, usage, err := networkUsage(ctx, tx, id)
	return usage, err
}

// DeleteNetwork removes a network nothing uses. The installed root is locked
// first (the order every writer uses), so a plan edit or a Record cannot add a
// use between the count and the delete. No revision or plan changes.
func (s *Store) DeleteNetwork(ctx context.Context, id string) error {
	if _, err := actorOf(ctx); err != nil {
		return err
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx)
	if _, err = tx.Exec(ctx, `SELECT revision FROM installed_topology WHERE singleton=true FOR UPDATE`); err != nil {
		return err
	}
	n, usage, err := networkUsage(ctx, tx, id)
	if err != nil {
		return err
	}
	if usage.InUse() {
		return &topology.NetworkInUseError{Network: n, Usage: usage}
	}
	if _, err = tx.Exec(ctx, `DELETE FROM networks WHERE id=$1`, id); err != nil {
		return err
	}
	if err = writeAudit(ctx, tx, AuditEntry{Kind: "network", Action: "remove", ObjectKind: "network", ObjectID: id, ObjectLabel: n.Name}); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
