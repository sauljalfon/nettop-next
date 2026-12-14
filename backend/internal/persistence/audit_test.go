package persistence

import (
	"context"
	"errors"
	"testing"

	"nettop.local/backend/internal/identity"
)

func writeAuditOnce(t *testing.T, s *Store, ctx context.Context, e AuditEntry) error {
	t.Helper()
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback(ctx)
	if err := writeAudit(ctx, tx, e); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func TestAuditWriterNeedsAnActor(t *testing.T) {
	s, _ := testStore(t)
	ctx := context.Background()
	if _, err := s.pool.Exec(ctx, `INSERT INTO users(id,username,display_name,role,password_hash) VALUES ('u-ruth','ruth.k','Ruth Katz','admin','x')`); err != nil {
		t.Fatal(err)
	}
	entry := AuditEntry{Kind: "user", Action: "create_admin", ObjectKind: "user", ObjectID: "u-ruth", ObjectLabel: "Ruth Katz", Details: map[string]any{"first": true}}

	if err := writeAuditOnce(t, s, ctx, entry); !errors.Is(err, identity.ErrNoActor) {
		t.Fatalf("without an actor: %v", err)
	}
	if err := writeAuditOnce(t, s, identity.WithActor(ctx, identity.ServerCommand), entry); err != nil {
		t.Fatal(err)
	}
	ruth := identity.Actor{ID: "u-ruth", Username: "ruth.k", DisplayName: "Ruth Katz", Role: identity.Admin}
	entry.Action, entry.Details = "role", map[string]any{"from": "viewer", "to": "planner"}
	if err := writeAuditOnce(t, s, identity.WithActor(ctx, ruth), entry); err != nil {
		t.Fatal(err)
	}
	entry.Kind, entry.Action, entry.Details = "network", "create", nil // no details: {}
	if err := writeAuditOnce(t, s, identity.WithActor(ctx, ruth), entry); err != nil {
		t.Fatal(err)
	}

	rows, err := s.pool.Query(ctx, `SELECT coalesce(actor_id,'<null>'), kind, action, object_label, details::text FROM audit_log ORDER BY id`)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var got [][5]string
	for rows.Next() {
		var r [5]string
		if err := rows.Scan(&r[0], &r[1], &r[2], &r[3], &r[4]); err != nil {
			t.Fatal(err)
		}
		got = append(got, r)
	}
	want := [][5]string{
		{"<null>", "user", "create_admin", "Ruth Katz", `{"first": true}`},
		{"u-ruth", "user", "role", "Ruth Katz", `{"to": "planner", "from": "viewer"}`},
		{"u-ruth", "network", "create", "Ruth Katz", `{}`},
	}
	if len(got) != len(want) {
		t.Fatalf("rows: %v", got)
	}
	for i := range want {
		if got[i] != want[i] {
			t.Errorf("row %d: %v, want %v", i, got[i], want[i])
		}
	}
}
