package persistence

import (
	"context"
	"encoding/json"

	"github.com/jackc/pgx/v5"
	"nettop.local/backend/internal/identity"
)

// AuditEntry is one line of the audit trail (audit_log, migration 015).
// Kind is one of fix, approval, record, network, model, user; Action names
// what was done within it (e.g. approval: request, withdraw, send_back,
// delete_draft; user: create, role, rename, reset_password, deactivate,
// reactivate, change_password, create_admin). ObjectLabel and Details keep the
// names as they are now, so the line still reads after a rename or removal.
type AuditEntry struct {
	Kind        string
	Action      string
	ObjectKind  string
	ObjectID    string
	ObjectLabel string
	Details     map[string]any
}

// writeAudit inserts one audit row in tx, by the actor in ctx: none is
// identity.ErrNoActor; identity.ServerCommand (no ID) writes actor_id NULL.
func writeAudit(ctx context.Context, tx pgx.Tx, e AuditEntry) error {
	actor, ok := identity.ActorFrom(ctx)
	if !ok {
		return identity.ErrNoActor
	}
	details := e.Details
	if details == nil {
		details = map[string]any{}
	}
	body, err := json.Marshal(details)
	if err != nil {
		return err
	}
	_, err = tx.Exec(ctx, `INSERT INTO audit_log(actor_id,kind,action,object_kind,object_id,object_label,details)
		VALUES (NULLIF($1,''),$2,$3,$4,$5,$6,$7::jsonb)`,
		actor.ID, e.Kind, e.Action, e.ObjectKind, e.ObjectID, e.ObjectLabel, body)
	return err
}
