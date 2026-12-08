package persistence

import (
	"context"
	"errors"
	"reflect"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"nettop.local/backend/internal/acceptance"
	"nettop.local/backend/internal/fixes"
	"nettop.local/backend/internal/topology"
)

// withActiveDevices is the acceptance fixture plus, in Rack A03: RTR-01 (a
// router on Networks A and B) on U3, SRV-01 left and WLC-01 right on U4.
func withActiveDevices() topology.Snapshot {
	s := acceptance.Installed()
	s.Equipment = append(s.Equipment,
		topology.Equipment{ID: "rtr-01", Name: "RTR-01", Kind: "switch", DeviceType: "router", Role: "backbone", NetworkID: "net-a", RackID: "rack-a03", Unit: 3, Height: 1},
		topology.Equipment{ID: "srv-01", Name: "SRV-01", Kind: "switch", DeviceType: "server", Role: "access", NetworkID: "net-a", RackID: "rack-a03", Unit: 4, Height: 1, Half: "left"},
		topology.Equipment{ID: "wlc-01", Name: "WLC-01", Kind: "switch", DeviceType: "other", DeviceText: "Wireless controller", Role: "access", NetworkID: "net-b", RackID: "rack-a03", Unit: 4, Height: 1, Half: "right"},
	)
	s.EquipmentNetworks = []topology.EquipmentNetwork{{EquipmentID: "rtr-01", NetworkID: "net-b"}}
	return s
}

func seededWith(t *testing.T, base topology.Snapshot) *Store {
	t.Helper()
	s, _ := testStore(t)
	if err := s.Seed(context.Background(), base); err != nil {
		t.Fatal(err)
	}
	return s
}

func slotsOfEquipment(t *testing.T, s *Store, id string) []string {
	t.Helper()
	rows, err := s.pool.Query(context.Background(), `SELECT unit||':'||slot FROM rack_occupancy WHERE equipment_id=$1 ORDER BY unit, slot`, id)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var out []string
	for rows.Next() {
		var v string
		if err := rows.Scan(&v); err != nil {
			t.Fatal(err)
		}
		out = append(out, v)
	}
	return out
}

// AD-01: a router with two networks and a half pair round-trip through the database.
func TestAD01RouterNetworksAndHalfPairRoundTrip(t *testing.T) {
	base := withActiveDevices()
	s := seededWith(t, base)
	got, err := s.Installed(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	byID := map[string]topology.Equipment{}
	for _, e := range got.Equipment {
		byID[e.ID] = e
	}
	if e := byID["rtr-01"]; e.DeviceType != "router" || e.Role != "backbone" || e.Half != "" {
		t.Fatalf("rtr-01 = %+v", e)
	}
	if e := byID["srv-01"]; e.DeviceType != "server" || e.Half != "left" {
		t.Fatalf("srv-01 = %+v", e)
	}
	if e := byID["wlc-01"]; e.DeviceType != "other" || e.DeviceText != "Wireless controller" || e.Half != "right" {
		t.Fatalf("wlc-01 = %+v", e)
	}
	if !reflect.DeepEqual(got.EquipmentNetworks, base.EquipmentNetworks) {
		t.Fatalf("equipment networks = %+v", got.EquipmentNetworks)
	}
	if n := topology.NetworksOf(got, "rtr-01"); !reflect.DeepEqual(n, []string{"net-a", "net-b"}) {
		t.Fatalf("NetworksOf = %v", n)
	}
	if n := topology.NetworksOf(got, "srv-01"); !reflect.DeepEqual(n, []string{"net-a"}) {
		t.Fatalf("NetworksOf = %v", n)
	}
	if got := slotsOfEquipment(t, s, "rtr-01"); !reflect.DeepEqual(got, []string{"3:left", "3:right"}) {
		t.Fatalf("a full device takes both slots: %v", got)
	}
	if got := slotsOfEquipment(t, s, "srv-01"); !reflect.DeepEqual(got, []string{"4:left"}) {
		t.Fatalf("a left half takes its slot: %v", got)
	}
	if got := slotsOfEquipment(t, s, "wlc-01"); !reflect.DeepEqual(got, []string{"4:right"}) {
		t.Fatalf("a right half takes its slot: %v", got)
	}
	occupancyIsConsistent(t, s)
}

// refused runs fn in a transaction that is always rolled back, and wants the
// database to refuse it with this SQLSTATE and constraint.
func refused(t *testing.T, s *Store, name, code, constraint string, fn func(tx pgx.Tx) error) {
	t.Helper()
	ctx := context.Background()
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	err = fn(tx)
	var pg *pgconn.PgError
	if !errors.As(err, &pg) {
		t.Fatalf("%s: want a database refusal, got %v", name, err)
	}
	if pg.Code != code || pg.ConstraintName != constraint {
		t.Fatalf("%s: refused with %s %q, want %s %q (%v)", name, pg.Code, pg.ConstraintName, code, constraint, err)
	}
}

// AD-01: the database itself rejects a third device in a shared unit, a half on
// a taller device, and extra networks on anything but a router or firewall.
func TestAD01DatabaseRejectsWhatValidateRejects(t *testing.T) {
	s := seededWith(t, withActiveDevices())
	ctx := context.Background()
	var before int
	if err := s.pool.QueryRow(ctx, `SELECT (SELECT count(*) FROM equipment)+(SELECT count(*) FROM rack_occupancy)+(SELECT count(*) FROM equipment_networks)`).Scan(&before); err != nil {
		t.Fatal(err)
	}
	server := func(id string, unit, height int, half string) topology.Equipment {
		return topology.Equipment{ID: id, Name: id, Kind: "switch", DeviceType: "server", Role: "access", NetworkID: "net-a", RackID: "rack-a03", Unit: unit, Height: height, Half: half}
	}
	insert := func(e topology.Equipment) func(pgx.Tx) error {
		return func(tx pgx.Tx) error { return insertEquipment(ctx, tx, e) }
	}
	refused(t, s, "a third device in a shared unit", "23505", "rack_occupancy_pkey", insert(server("srv-02", 4, 1, "left")))
	refused(t, s, "a full-width device in a shared unit", "23505", "rack_occupancy_pkey", insert(server("srv-03", 4, 1, "")))
	refused(t, s, "a half on a 2U device", "23514", "equipment_device_shape", insert(server("srv-04", 5, 2, "left")))
	refused(t, s, "extra networks on a server", "23514", "equipment_networks_device_type_check", func(tx pgx.Tx) error {
		return insertEquipmentNetworks(ctx, tx, topology.EquipmentNetwork{EquipmentID: "srv-01", NetworkID: "net-b"})
	})
	refused(t, s, "an extra network that does not exist", "23503", "equipment_networks_network_id_fkey", func(tx pgx.Tx) error {
		return insertEquipmentNetworks(ctx, tx, topology.EquipmentNetwork{EquipmentID: "rtr-01", NetworkID: "nowhere"})
	})
	exec := func(sql string) func(pgx.Tx) error {
		return func(tx pgx.Tx) error { _, err := tx.Exec(ctx, sql); return err }
	}
	refused(t, s, "a router with role access", "23514", "equipment_device_shape", exec(`UPDATE equipment SET role='access' WHERE id='rtr-01'`))
	refused(t, s, "an Other device without text", "23514", "equipment_device_shape", exec(`UPDATE equipment SET device_text=NULL WHERE id='wlc-01'`))
	refused(t, s, "a switch-kind row without a type", "23514", "equipment_device_shape", exec(`UPDATE equipment SET device_type=NULL WHERE id='srv-01'`))
	var after int
	if err := s.pool.QueryRow(ctx, `SELECT (SELECT count(*) FROM equipment)+(SELECT count(*) FROM rack_occupancy)+(SELECT count(*) FROM equipment_networks)`).Scan(&after); err != nil || after != before {
		t.Fatalf("rows left behind: %d -> %d (%v)", before, after, err)
	}
	occupancyIsConsistent(t, s)
}

// Writing the extra networks of equipment that is not there is an error, never a silent no-op.
func TestAD01InsertEquipmentNetworksNeedsTheEquipment(t *testing.T) {
	s := seededWith(t, withActiveDevices())
	err := insertEquipmentNetworks(context.Background(), s.pool, topology.EquipmentNetwork{EquipmentID: "ghost", NetworkID: "net-b"})
	if err == nil || !strings.Contains(err.Error(), "ghost") {
		t.Fatalf("err = %v", err)
	}
}

// AD-01: a network used only as a router's extra network is in use.
func TestAD01UsageCountsARoutersExtraNetwork(t *testing.T) {
	plain, _ := seeded(t)
	before := usageOf(t, plain, "net-b").Installed
	s := seededWith(t, withActiveDevices())
	// withActiveDevices adds WLC-01 on net-b and RTR-01's extra net-b.
	if got := usageOf(t, s, "net-b").Installed; got != before+2 {
		t.Fatalf("net-b installed use = %d, want %d (WLC-01 and RTR-01's extra)", got, before+2)
	}
	if got, want := usageOf(t, s, "net-a").Installed, usageOf(t, plain, "net-a").Installed+2; got != want {
		t.Fatalf("net-a installed use = %d, want %d (RTR-01 and SRV-01)", got, want)
	}
	err := s.DeleteNetwork(context.Background(), "net-b")
	if err == nil {
		t.Fatal("a network used by a router must not be removed")
	}
}

// rewindTo013 puts a migrated database back as it was before migration 013:
// no device columns, no extra networks, one occupancy row per unit.
func rewindTo013(t *testing.T, s *Store) {
	t.Helper()
	_, err := s.pool.Exec(context.Background(), `
		DROP TRIGGER equipment_default_device_type ON equipment;
		DROP FUNCTION equipment_default_device_type();
		DROP TABLE equipment_networks;
		ALTER TABLE switch_models DROP CONSTRAINT switch_models_device_text, DROP COLUMN device_type, DROP COLUMN device_text;
		DELETE FROM rack_occupancy WHERE slot='right';
		ALTER TABLE rack_occupancy DROP CONSTRAINT rack_occupancy_pkey, DROP COLUMN slot;
		ALTER TABLE rack_occupancy ADD PRIMARY KEY (rack_id, unit);
		ALTER TABLE equipment DROP CONSTRAINT equipment_device_shape, DROP CONSTRAINT equipment_id_device_type_key,
			DROP COLUMN device_type, DROP COLUMN device_text, DROP COLUMN half;
		DELETE FROM schema_migrations WHERE name='013_active_devices.sql'`)
	if err != nil {
		t.Fatal(err)
	}
}

// preDraft and preRecorded are plans as stored before 2b: a v2 overlay whose
// added equipment has no deviceType, and (in the draft) a legacy full-equipment
// "updates" entry.
const preDraft = `{"equipment":[{"id":"pre-sw","name":"PRE-SW","kind":"switch","role":"access","networkId":"net-a","rackId":"rack-core-03","unit":1,"height":1}],
	"updates":[{"id":"edge-17","name":"EDGE-17","kind":"switch","role":"access","networkId":"net-a","rackId":"rack-core-03","unit":2,"height":1}],
	"subpanels":[],"endpoints":[{"id":"pre-sw:p1","equipmentId":"pre-sw","label":"Port 1"}],"links":[]}`
const preRecorded = `{"equipment":[{"id":"old-sw","name":"OLD-SW","kind":"switch","role":"access","networkId":"net-a","rackId":"rack-core-03","unit":3,"height":1}],
	"updates":[],"subpanels":[],"endpoints":[],"links":[]}`

// AD-01: migration 013 on a copy of the acceptance data with every free unit of
// Rack A03 filled (including a 2U switch and a 2U panel), a switch model, and
// plans stored before 2b, keeps every row, reads today's rows as switch/panel
// full width, and gives each full device both slots of each of its units.
func TestAD01MigrationOnAcceptanceDataWithEveryUnitFull(t *testing.T) {
	s, _ := seededAcceptance(t)
	ctx := context.Background()
	rewindTo013(t, s)
	exec := func(sql string, args ...any) {
		t.Helper()
		if _, err := s.pool.Exec(ctx, sql, args...); err != nil {
			t.Fatal(err)
		}
	}
	filler := func(id, kind, role string, unit, height int) {
		network := any("net-a")
		if kind == "panel" {
			network = nil
		}
		exec(`INSERT INTO equipment(id,name,kind,role,rack_id,unit,height,network_id) VALUES ($1,$1,$2,$3,'rack-a03',$4,$5,$6)`, id, kind, role, unit, height, network)
		for u := unit; u < unit+height; u++ {
			exec(`INSERT INTO rack_occupancy(equipment_id,rack_id,unit) VALUES ($1,'rack-a03',$2)`, id, u)
		}
	}
	filler("filler-sw2u", "switch", "access", 3, 2) // U3-4
	filler("filler-pn2u", "panel", "passive", 5, 2) // U5-6
	for _, u := range []int{7, 9, 10} {
		filler("filler-"+string(rune('a'+u)), "switch", "access", u, 1)
	}
	exec(`INSERT INTO switch_models(id,name,height,port_groups) VALUES ('m1','Model One',1,'[]')`)
	exec(`INSERT INTO plans(id,name,base_revision,revision,additions) VALUES ('pre-draft','Pre-2b draft','acceptance-1',1,$1::jsonb)`, preDraft)
	exec(`INSERT INTO plans(id,name,base_revision,revision,additions,status,recorded_at,record_note,recorded_by) VALUES ('pre-recorded','Pre-2b recorded','acceptance-1',2,$1::jsonb,'recorded',now(),'Done','Tester')`, preRecorded)

	var equipmentBefore, occupancyBefore, unitsFull int
	if err := s.pool.QueryRow(ctx, `SELECT (SELECT count(*) FROM equipment), (SELECT count(*) FROM rack_occupancy),
		(SELECT count(*) FROM rack_occupancy WHERE rack_id='rack-a03')`).Scan(&equipmentBefore, &occupancyBefore, &unitsFull); err != nil {
		t.Fatal(err)
	}
	if unitsFull != 12 {
		t.Fatalf("Rack A03 should be full: %d of 12 units", unitsFull)
	}
	if err := s.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	var equipmentAfter, occupancyAfter, mismatched int
	if err := s.pool.QueryRow(ctx, `SELECT (SELECT count(*) FROM equipment), (SELECT count(*) FROM rack_occupancy),
		(SELECT count(*) FROM equipment e WHERE (SELECT count(*) FROM rack_occupancy o WHERE o.equipment_id=e.id AND o.slot='left') <> e.height
			OR (SELECT count(*) FROM rack_occupancy o WHERE o.equipment_id=e.id AND o.slot='right') <> e.height)`).Scan(&equipmentAfter, &occupancyAfter, &mismatched); err != nil {
		t.Fatal(err)
	}
	if equipmentAfter != equipmentBefore || occupancyAfter != 2*occupancyBefore || mismatched != 0 {
		t.Fatalf("equipment %d->%d, occupancy %d->%d, %d without both slots", equipmentBefore, equipmentAfter, occupancyBefore, occupancyAfter, mismatched)
	}
	got, err := s.Installed(ctx)
	if err != nil {
		t.Fatal(err)
	}
	tall := 0
	for _, e := range got.Equipment {
		want := map[string]string{"switch": "switch", "panel": "panel"}[e.Kind]
		if e.DeviceType != want || e.Half != "" || e.DeviceText != "" {
			t.Fatalf("%s read as %+v", e.ID, e)
		}
		if e.Height == 2 && (e.Kind == "switch" || e.Kind == "panel") {
			tall++
		}
	}
	if tall != 2 {
		t.Fatalf("expected the 2U switch and the 2U panel, found %d", tall)
	}
	if len(got.EquipmentNetworks) != 0 {
		t.Fatalf("no extra networks: %+v", got.EquipmentNetworks)
	}
	var modelType string
	var modelText *string
	if err := s.pool.QueryRow(ctx, `SELECT device_type, device_text FROM switch_models WHERE id='m1'`).Scan(&modelType, &modelText); err != nil || modelType != "switch" || modelText != nil {
		t.Fatalf("model reads as %q %v (%v)", modelType, modelText, err)
	}
	occupancyIsConsistent(t, s)

	// The draft saved before 2b opens, checks clean, and its added switch reads as a switch.
	stale, conflicts, err := s.CheckPlan(ctx, "pre-draft")
	if err != nil || stale || len(conflicts) != 0 {
		t.Fatalf("pre-2b draft: stale %v, conflicts %+v, err %v", stale, conflicts, err)
	}
	proposed, err := s.Snapshot(ctx, "pre-draft")
	if err != nil {
		t.Fatal(err)
	}
	found := false
	for _, e := range proposed.Equipment {
		if e.ID == "pre-sw" {
			found = e.DeviceType == "switch" && e.Half == ""
		}
		if e.ID == "edge-17" && (e.RackID != "rack-core-03" || e.Unit != 2) {
			t.Fatalf("the legacy update did not move EDGE-17: %+v", e)
		}
	}
	if !found {
		t.Fatal("the added equipment does not read as a full-width switch")
	}
	if p, err := s.Plan(ctx, "pre-recorded"); err != nil || p.Status != "recorded" || len(p.Equipment) != 1 {
		t.Fatalf("pre-2b recorded plan: %+v %v", p, err)
	}
	// The new key now holds: a half device cannot join a full-width unit.
	if err := insertEquipment(ctx, s.pool, topology.Equipment{ID: "x", Name: "X", Kind: "switch", DeviceType: "server", Role: "access", NetworkID: "net-a", RackID: "rack-a03", Unit: 3, Height: 1, Half: "left"}); err == nil {
		t.Fatal("a half into a full unit must be refused")
	}
}

// AD-01: a switch with a role 013 cannot type stops the migration before anything
// changes, naming the equipment.
func TestAD01MigrationPreflightRefusesABadRoleAndChangesNothing(t *testing.T) {
	s, _ := seededAcceptance(t)
	ctx := context.Background()
	rewindTo013(t, s)
	if _, err := s.pool.Exec(ctx, `UPDATE equipment SET role='bogus' WHERE id='edge-17'; UPDATE equipment SET role='access' WHERE id='panel-a'`); err != nil {
		t.Fatal(err)
	}
	err := s.Migrate(ctx)
	if err == nil || !strings.Contains(err.Error(), "migration 013 cannot type this equipment: edge-17, panel-a") {
		t.Fatalf("expected the preflight message naming edge-17 and panel-a, got %v", err)
	}
	var networks bool
	var columns, applied, slots int
	if err := s.pool.QueryRow(ctx, `SELECT to_regclass('equipment_networks') IS NOT NULL,
		(SELECT count(*) FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='equipment' AND column_name IN ('device_type','half')),
		(SELECT count(*) FROM schema_migrations WHERE name='013_active_devices.sql'),
		(SELECT count(*) FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='rack_occupancy' AND column_name='slot')`).Scan(&networks, &columns, &applied, &slots); err != nil {
		t.Fatal(err)
	}
	if networks || columns != 0 || applied != 0 || slots != 0 {
		t.Fatalf("a refused migration changed the database: networks %v, columns %d, applied %d, slot %d", networks, columns, applied, slots)
	}
}

// AD-01: what it is of an Other device is fixed directly like a rack item's text.
func TestAD01DeviceTextFixWritesChangeLog(t *testing.T) {
	s := seededWith(t, withActiveDevices())
	ctx := context.Background()
	revision := installedRevision(t, s)
	entries, err := s.Fix(ctx, fixes.Fix{Kind: fixes.Equipment, ID: "wlc-01", Details: topology.Details{DeviceText: ptr("Access controller")}})
	if err != nil {
		t.Fatal(err)
	}
	if len(entries) != 1 || entries[0].Field != "deviceText" || entries[0].OldValue != "Wireless controller" || entries[0].NewValue != "Access controller" {
		t.Fatalf("entries = %+v", entries)
	}
	if e := installedEquipment(t, s, "wlc-01"); e.DeviceText != "Access controller" {
		t.Fatalf("%+v", e)
	}
	if _, err = s.Fix(ctx, fixes.Fix{Kind: fixes.Equipment, ID: "wlc-01", Details: topology.Details{DeviceText: ptr("")}}); err == nil {
		t.Fatal("clearing the text of an Other device must be refused")
	}
	if _, err = s.Fix(ctx, fixes.Fix{Kind: fixes.Equipment, ID: "srv-01", Details: topology.Details{DeviceText: ptr("x")}}); err == nil {
		t.Fatal("a text on a server must be refused")
	}
	if got := installedRevision(t, s); got != revision {
		t.Fatalf("revision changed: %s -> %s", revision, got)
	}
}
