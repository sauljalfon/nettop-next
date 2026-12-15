package persistence

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5"
	"nettop.local/backend/internal/governance"
	"nettop.local/backend/internal/identity"
	"nettop.local/backend/internal/planning"
)

// MaxApprovalNote is the longest request or send-back note, in characters.
const MaxApprovalNote = 500

// actorOf is the actor every write needs: the signed-in user or the server
// command. None, or an actor with no ID that is not exactly the server command
// (a zero Actor, say), is identity.ErrNoActor: the check fails closed.
func actorOf(ctx context.Context) (identity.Actor, error) {
	a, ok := identity.ActorFrom(ctx)
	if !ok || (a.ID == "" && !a.IsServerCommand()) {
		return identity.Actor{}, identity.ErrNoActor
	}
	return a, nil
}

// actorRef is the actor as a plan's account, nil for the server command.
func actorRef(a identity.Actor) *planning.UserRef {
	if a.ID == "" {
		return nil
	}
	return &planning.UserRef{ID: a.ID, DisplayName: a.DisplayName}
}

// clearApproval makes a draft plain: no approval state, no request, no send-back.
func clearApproval(ctx context.Context, tx pgx.Tx, id string) error {
	_, err := tx.Exec(ctx, `UPDATE plans SET approval=NULL, requested_by=NULL, requested_at=NULL, request_note=NULL,
		sent_back_by=NULL, sent_back_at=NULL, send_back_note=NULL WHERE id=$1`, id)
	return err
}

// lockDraft opens the transaction of an approval step: the actor, installed
// FOR SHARE then the plan FOR UPDATE (the lock order of command), and the
// plan, which must still be a draft. The caller commits or rolls back tx.
func (s *Store) lockDraft(ctx context.Context, id string) (pgx.Tx, identity.Actor, planning.Plan, string, error) {
	actor, err := actorOf(ctx)
	if err != nil {
		return nil, actor, planning.Plan{}, "", err
	}
	tx, err := s.pool.Begin(ctx)
	if err != nil {
		return nil, actor, planning.Plan{}, "", err
	}
	var installed string
	if err = tx.QueryRow(ctx, `SELECT revision FROM installed_topology WHERE singleton=true FOR SHARE`).Scan(&installed); err != nil {
		tx.Rollback(ctx)
		return nil, actor, planning.Plan{}, "", err
	}
	// The plan's row lock first, then the plan read in its own statement, so
	// every joined name (owner, requester) is the one after any write that
	// held the lock before us.
	var one int
	err = tx.QueryRow(ctx, `SELECT 1 FROM plans WHERE id=$1 FOR UPDATE`, id).Scan(&one)
	if errors.Is(err, pgx.ErrNoRows) {
		err = planning.ErrNotFound
	}
	var p planning.Plan
	if err == nil {
		p, err = loadPlan(ctx, tx, id, false)
	}
	if err == nil && p.Status == "recorded" {
		err = planning.ErrRecorded
	}
	if err != nil {
		tx.Rollback(ctx)
		return nil, actor, planning.Plan{}, "", err
	}
	return tx, actor, p, installed, nil
}

// RequestApproval asks the Editors to record the draft as it is at
// expectedRevision (what the owner saw). Only the owner requests (a draft from
// before accounts takes the requester as its owner, answer 3); an empty or
// stale draft is refused. The note is optional, at most 500 characters.
func (s *Store) RequestApproval(ctx context.Context, id, expectedRevision, note string) (planning.Plan, error) {
	note = strings.TrimSpace(note)
	tx, actor, p, installed, err := s.lockDraft(ctx, id)
	if err != nil {
		return planning.Plan{}, err
	}
	defer tx.Rollback(ctx)
	if p.Revision != expectedRevision {
		return planning.Plan{}, fmt.Errorf("%w: this draft changed; refresh before trying again", planning.ErrConflict)
	}
	if refusal := governance.CanRequest(actor, p); refusal != nil {
		return planning.Plan{}, refusal
	}
	if p.BaseRevision != installed {
		return planning.Plan{}, governance.Stale()
	}
	if utf8.RuneCountInString(note) > MaxApprovalNote {
		return planning.Plan{}, fmt.Errorf("%w: a note of at most %d characters", planning.ErrInvalid, MaxApprovalNote)
	}
	if _, err = tx.Exec(ctx, `UPDATE plans SET approval='requested', requested_by=$2, requested_at=now(), request_note=NULLIF($3,''),
		sent_back_by=NULL, sent_back_at=NULL, send_back_note=NULL, created_by=COALESCE(created_by,$2) WHERE id=$1`, id, actor.ID, note); err != nil {
		return planning.Plan{}, err
	}
	if err = writeAudit(ctx, tx, AuditEntry{Kind: "approval", Action: "request", ObjectKind: "plan", ObjectID: id, ObjectLabel: p.Name,
		Details: map[string]any{"changes": len(planning.ChangeKeys(p)), "note": note}}); err != nil {
		return planning.Plan{}, err
	}
	return s.reloadAndCommit(ctx, tx, id)
}

// WithdrawRequest takes the owner's request back; the draft is plain again.
func (s *Store) WithdrawRequest(ctx context.Context, id string) (planning.Plan, error) {
	tx, actor, p, _, err := s.lockDraft(ctx, id)
	if err != nil {
		return planning.Plan{}, err
	}
	defer tx.Rollback(ctx)
	if refusal := governance.CanWithdraw(actor, p); refusal != nil {
		return planning.Plan{}, refusal
	}
	if err = clearApproval(ctx, tx, id); err != nil {
		return planning.Plan{}, err
	}
	if err = writeAudit(ctx, tx, AuditEntry{Kind: "approval", Action: "withdraw", ObjectKind: "plan", ObjectID: id, ObjectLabel: p.Name,
		Details: map[string]any{"edited": false}}); err != nil {
		return planning.Plan{}, err
	}
	return s.reloadAndCommit(ctx, tx, id)
}

// SendBack returns a requested draft to its owner with a note (1–500
// characters, trimmed). Nothing is recorded.
func (s *Store) SendBack(ctx context.Context, id, note string) (planning.Plan, error) {
	note = strings.TrimSpace(note)
	tx, actor, p, _, err := s.lockDraft(ctx, id)
	if err != nil {
		return planning.Plan{}, err
	}
	defer tx.Rollback(ctx)
	if refusal := governance.CanSendBack(actor, p); refusal != nil {
		return planning.Plan{}, refusal
	}
	if note == "" {
		return planning.Plan{}, governance.NoteRequired()
	}
	if utf8.RuneCountInString(note) > MaxApprovalNote {
		return planning.Plan{}, fmt.Errorf("%w: a note of at most %d characters", planning.ErrInvalid, MaxApprovalNote)
	}
	if _, err = tx.Exec(ctx, `UPDATE plans SET approval='sent_back', sent_back_by=$2, sent_back_at=now(), send_back_note=$3 WHERE id=$1`, id, actor.ID, note); err != nil {
		return planning.Plan{}, err
	}
	to := p.RequestedBy
	if to == nil {
		to = p.CreatedBy
	}
	details := map[string]any{"note": note}
	if to != nil {
		details["to"], details["toName"] = to.ID, to.DisplayName
	}
	if err = writeAudit(ctx, tx, AuditEntry{Kind: "approval", Action: "send_back", ObjectKind: "plan", ObjectID: id, ObjectLabel: p.Name, Details: details}); err != nil {
		return planning.Plan{}, err
	}
	return s.reloadAndCommit(ctx, tx, id)
}

// TakeOver (answer 2B) makes the actor, an Editor, the owner of a draft whose
// owner's account was deactivated or is no longer a Planner. The draft becomes
// plain (any request or send-back of the previous owner is cleared); the
// audit row names the previous owner.
func (s *Store) TakeOver(ctx context.Context, id string) (planning.Plan, error) {
	tx, actor, p, _, err := s.lockDraft(ctx, id)
	if err != nil {
		return planning.Plan{}, err
	}
	defer tx.Rollback(ctx)
	if p.CreatedBy != nil && actor.ID != "" {
		// The owner's state, read again under a share lock. The owner's and
		// the actor's rows are locked together, in id order, before anything
		// else here touches users (the created_by update and the audit insert
		// key-share the actor's row): lockUsers takes every user FOR UPDATE in
		// that same order, so neither can wait on the other in a cycle. A
		// reactivation or a role change either commits before this check or
		// waits for the take-over to commit.
		rows, err := tx.Query(ctx, `SELECT id, active, role, display_name FROM users WHERE id = ANY($1) ORDER BY id FOR SHARE`,
			[]string{p.CreatedBy.ID, actor.ID})
		if err != nil {
			return planning.Plan{}, err
		}
		found := false
		for rows.Next() {
			var id, role, name string
			var active bool
			if err = rows.Scan(&id, &active, &role, &name); err != nil {
				rows.Close()
				return planning.Plan{}, err
			}
			if id == p.CreatedBy.ID {
				found = true
				p.CreatedBy.DisplayName = name
				p.OwnerLapsed = ownerLapsed(&active, &role)
			}
		}
		rows.Close()
		if err = rows.Err(); err != nil {
			return planning.Plan{}, err
		}
		if !found {
			p.OwnerLapsed = ownerLapsed(nil, nil)
		}
	}
	if refusal := governance.CanTakeOver(actor, p); refusal != nil {
		return planning.Plan{}, refusal
	}
	if err = clearApproval(ctx, tx, id); err != nil {
		return planning.Plan{}, err
	}
	if _, err = tx.Exec(ctx, `UPDATE plans SET created_by=$2 WHERE id=$1`, id, actor.ID); err != nil {
		return planning.Plan{}, err
	}
	// The audit row says what the take-over cleared, since no withdraw row does.
	details := map[string]any{"from": p.CreatedBy.ID, "fromName": p.CreatedBy.DisplayName}
	if p.Approval != nil {
		details["cleared"] = p.Approval.State
		if p.RequestedBy != nil {
			details["requestedBy"], details["requestedByName"] = p.RequestedBy.ID, p.RequestedBy.DisplayName
		}
		if p.Approval.RequestNote != "" {
			details["requestNote"] = p.Approval.RequestNote
		}
		if p.Approval.SentBackNote != "" {
			details["sentBackNote"] = p.Approval.SentBackNote
		}
	}
	if err = writeAudit(ctx, tx, AuditEntry{Kind: "approval", Action: "take_over", ObjectKind: "plan", ObjectID: id, ObjectLabel: p.Name,
		Details: details}); err != nil {
		return planning.Plan{}, err
	}
	return s.reloadAndCommit(ctx, tx, id)
}

func (s *Store) reloadAndCommit(ctx context.Context, tx pgx.Tx, id string) (planning.Plan, error) {
	p, err := loadPlan(ctx, tx, id, false)
	if err != nil {
		return planning.Plan{}, err
	}
	return p, tx.Commit(ctx)
}
