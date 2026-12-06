package persistence

import (
	"context"
	"errors"
	"reflect"
	"testing"

	"nettop.local/backend/internal/planning"
	"nettop.local/backend/internal/topology"
)

func networkColors(t *testing.T, s *Store) []string {
	t.Helper()
	snap, err := s.Installed(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	var out []string
	for _, n := range snap.Networks {
		out = append(out, n.Color)
	}
	return out
}

func TestMigration012FillsTodaysSixThenRepeatsInSeqOrder(t *testing.T) {
	s, _ := testStore(t)
	ctx := context.Background()
	if _, err := s.pool.Exec(ctx, `ALTER TABLE networks DROP COLUMN color; DELETE FROM schema_migrations WHERE name='012_network_colors.sql'`); err != nil {
		t.Fatal(err)
	}
	// Creation order is not ID order: seq decides.
	if _, err := s.pool.Exec(ctx, `INSERT INTO networks(id,name) VALUES('n7','S7'),('n6','S6'),('n5','S5'),('n4','S4'),('n3','S3'),('n2','S2'),('n1','S1')`); err != nil {
		t.Fatal(err)
	}
	if err := s.Migrate(ctx); err != nil {
		t.Fatal(err)
	}
	rows, err := s.pool.Query(ctx, `SELECT id,color FROM networks ORDER BY seq`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var got []string
	for rows.Next() {
		var id, c string
		if err = rows.Scan(&id, &c); err != nil {
			t.Fatal(err)
		}
		got = append(got, id+"="+c)
	}
	want := []string{"n7=#2f6fdb", "n6=#9a4fc7", "n5=#c2542d", "n4=#3a8f3a", "n3=#c0306b", "n2=#6b7a1f", "n1=#2f6fdb"}
	if !reflect.DeepEqual(got, want) {
		t.Fatalf("got %v want %v", got, want)
	}
	if _, err = s.pool.Exec(ctx, `INSERT INTO networks(id,name,color) VALUES('bad','Bad','red')`); err == nil {
		t.Fatal("the CHECK must refuse a bad colour")
	}
	if _, err = s.pool.Exec(ctx, `INSERT INTO networks(id,name) VALUES('none','None')`); err == nil {
		t.Fatal("colour is NOT NULL")
	}
}

func TestSeedGivesTodaysSixByPosition(t *testing.T) {
	s, _ := seededAcceptance(t)
	if got := networkColors(t, s); !reflect.DeepEqual(got, []string{"#2f6fdb", "#9a4fc7"}) {
		t.Fatal(got)
	}
}

func TestNetworkColorCreateAndUpdateChangeNoRevision(t *testing.T) {
	s, _ := seededAcceptance(t)
	ctx := context.Background()
	plan, err := s.CreatePlan(ctx, "Draft", "acceptance-1")
	if err != nil {
		t.Fatal(err)
	}
	plan, err = s.Command(ctx, plan.ID, planning.Command{Type: "add_equipment", ExpectedRevision: plan.Revision, Equipment: &planning.EquipmentInput{Name: "NEW-1", Kind: "switch", Role: "access", NetworkID: "net-a", RackID: "rack-a03", Unit: 7, Height: 1, PortCount: 4}})
	if err != nil {
		t.Fatal(err)
	}
	before, _ := s.Installed(ctx)
	plannedBefore, err := s.Snapshot(ctx, plan.ID)
	if err != nil {
		t.Fatal(err)
	}
	same := func(step string) {
		t.Helper()
		after, _ := s.Installed(ctx)
		if after.Revision != before.Revision {
			t.Fatalf("%s: installed revision changed", step)
		}
		pa, err := s.Snapshot(ctx, plan.ID)
		if err != nil || pa.Revision != plannedBefore.Revision {
			t.Fatalf("%s: draft revision changed %v", step, err)
		}
	}

	c, err := s.CreateNetwork(ctx, "Network C", "")
	if err != nil || c.Color != "#288520" {
		t.Fatalf("%+v %v", c, err)
	}
	same("create")
	d, err := s.CreateNetwork(ctx, "Network D", "#ABCDEF")
	if err != nil || d.Color != "#abcdef" {
		t.Fatalf("%+v %v", d, err)
	}
	same("create with colour")
	if _, err = s.CreateNetwork(ctx, "Network E", "red"); !errors.Is(err, topology.ErrInvalidInput) {
		t.Fatalf("bad colour: %v", err)
	}

	got, err := s.UpdateNetwork(ctx, "net-a", nil, ptr("#123ABC"))
	if err != nil || got.Name != "Network A" || got.Color != "#123abc" {
		t.Fatalf("colour only: %+v %v", got, err)
	}
	same("colour")
	got, err = s.UpdateNetwork(ctx, "net-a", ptr("Campus A"), nil)
	if err != nil || got.Name != "Campus A" || got.Color != "#123abc" {
		t.Fatalf("name only: %+v %v", got, err)
	}
	same("name")
	if _, err = s.UpdateNetwork(ctx, "net-a", nil, nil); !errors.Is(err, topology.ErrInvalidInput) {
		t.Fatalf("nothing to change: %v", err)
	}
	if _, err = s.UpdateNetwork(ctx, "net-a", nil, ptr("#12")); !errors.Is(err, topology.ErrInvalidInput) {
		t.Fatalf("bad colour: %v", err)
	}
	if _, err = s.UpdateNetwork(ctx, "net-gone", nil, ptr("#123abc")); !errors.Is(err, topology.ErrNetworkNotFound) {
		t.Fatalf("unknown: %v", err)
	}
}
