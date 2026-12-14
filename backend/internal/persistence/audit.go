package persistence

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"time"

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

// The audit reader.

// AuditQuery filters the audit trail: Who an actor's ID, Kind one of the
// kinds, Since a time, Q text in the label or the details (ignoring case);
// Before an id cursor; Limit 1–500 (0: 100).
type AuditQuery struct {
	Who    string
	Kind   string
	Since  *time.Time
	Q      string
	Before int64
	Limit  int
}

// AuditActor is who made an audit entry; nil is the server command.
type AuditActor struct {
	ID          string `json:"id"`
	DisplayName string `json:"displayName"`
}

type AuditRow struct {
	ID          int64          `json:"id"`
	At          time.Time      `json:"at"`
	Actor       *AuditActor    `json:"actor"`
	Kind        string         `json:"kind"`
	Action      string         `json:"action"`
	ObjectKind  string         `json:"objectKind"`
	ObjectID    string         `json:"objectId"`
	ObjectLabel string         `json:"objectLabel"`
	Details     map[string]any `json:"details"`
}

// AuditPage: the entries, the cursor of the next page (nil at the end), how
// many entries match the filters and how many there are in all.
type AuditPage struct {
	Entries  []AuditRow `json:"entries"`
	Next     *int64     `json:"next,omitempty"`
	Matching int        `json:"matching"`
	Total    int        `json:"total"`
}

const (
	DefaultAuditLimit = 100
	MaxAuditLimit     = 500
)

// Audit reads the audit trail, newest first.
func (s *Store) Audit(ctx context.Context, q AuditQuery) (AuditPage, error) {
	limit := q.Limit
	if limit <= 0 {
		limit = DefaultAuditLimit
	}
	limit = min(limit, MaxAuditLimit)
	var where []string
	var args []any
	add := func(clause string, arg any) {
		args = append(args, arg)
		where = append(where, fmt.Sprintf(clause, len(args)))
	}
	if q.Who != "" {
		add("a.actor_id = $%d", q.Who)
	}
	if q.Kind != "" {
		add("a.kind = $%d", q.Kind)
	}
	if q.Since != nil {
		add("a.at >= $%d", *q.Since)
	}
	if text := strings.TrimSpace(q.Q); text != "" {
		escaped := strings.NewReplacer(`\`, `\\`, `%`, `\%`, `_`, `\_`).Replace(text)
		add("(a.object_label ILIKE '%%' || $%[1]d || '%%' OR a.details::text ILIKE '%%' || $%[1]d || '%%')", escaped)
	}
	filter := "true"
	if len(where) > 0 {
		filter = strings.Join(where, " AND ")
	}
	page := AuditPage{Entries: []AuditRow{}}
	tx, err := s.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.RepeatableRead, AccessMode: pgx.ReadOnly})
	if err != nil {
		return page, err
	}
	defer tx.Rollback(ctx)
	if err := tx.QueryRow(ctx, `SELECT count(*) FILTER (WHERE `+filter+`), count(*) FROM audit_log a`, args...).Scan(&page.Matching, &page.Total); err != nil {
		return page, err
	}
	pageFilter := filter
	if q.Before > 0 {
		args = append(args, q.Before)
		pageFilter += fmt.Sprintf(" AND a.id < $%d", len(args))
	}
	args = append(args, limit+1)
	rows, err := tx.Query(ctx, `SELECT a.id, a.at, a.actor_id, u.display_name, a.kind, a.action, a.object_kind, a.object_id, a.object_label, a.details
		FROM audit_log a LEFT JOIN users u ON u.id = a.actor_id
		WHERE `+pageFilter+fmt.Sprintf(` ORDER BY a.id DESC LIMIT $%d`, len(args)), args...)
	if err != nil {
		return page, err
	}
	defer rows.Close()
	for rows.Next() {
		var e AuditRow
		var actorID, actorName *string
		var details []byte
		if err := rows.Scan(&e.ID, &e.At, &actorID, &actorName, &e.Kind, &e.Action, &e.ObjectKind, &e.ObjectID, &e.ObjectLabel, &details); err != nil {
			return page, err
		}
		if actorID != nil {
			e.Actor = &AuditActor{ID: *actorID}
			if actorName != nil {
				e.Actor.DisplayName = *actorName
			}
		}
		if err := json.Unmarshal(details, &e.Details); err != nil {
			return page, err
		}
		page.Entries = append(page.Entries, e)
	}
	if err := rows.Err(); err != nil {
		return page, err
	}
	if len(page.Entries) > limit {
		page.Entries = page.Entries[:limit]
		next := page.Entries[limit-1].ID
		page.Next = &next
	}
	return page, tx.Commit(ctx)
}
