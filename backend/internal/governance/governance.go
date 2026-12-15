// Package governance holds the draft rules of M7 (D60, D63): who may edit,
// update, request approval of, withdraw, send back, record or delete a given
// plan, from the actor's role and the plan's owner and approval state. It is
// pure: persistence runs these checks under the plan's row lock, and the API
// reports For as each plan's allowed set.
//
// The rules: a plain draft (not requested, or sent back) may be changed by any
// Planner; a requested draft only by its owner (the change withdraws the
// request), and an Editor sends it back rather than editing it. Only the owner
// requests approval or withdraws it. Recording needs an Editor and either a
// requested draft or the Editor's own. Drafts from before accounts have no
// owner (answer 3): any Planner may request one, becoming its owner, and any
// Editor may record one directly. Update draft on a requested draft is allowed
// to its owner and to any Editor (answer 4). Deleting needs a Planner, and a
// requested draft only by its owner (answer 5). An Editor takes over a draft
// whose owner was deactivated or is no longer a Planner (answer 2B).
//
// The server command (identity.ServerCommand exactly; any other actor with no
// ID is refused everything) is not bound by roles but owns nothing, and cannot
// take part in approval, which needs an account.
package governance

import (
	"fmt"
	"net/http"

	"nettop.local/backend/internal/identity"
	"nettop.local/backend/internal/planning"
)

// Refusal is why a check refuses: the HTTP status, a stable code, the English
// message, and the names the message carries (owner, need).
type Refusal struct {
	Status  int
	Code    string
	Message string
	Fields  map[string]string
}

func (r *Refusal) Error() string { return r.Message }

// Allowed is what the actor may do with a plan.
//
// Refusals holds, for each action that is off, its refusal, keyed by the
// action's name (edit, rebase, request, withdraw, sendBack, record, delete,
// takeOver); an allowed action has none. Reason is the code of the first
// refused among the actions that matter most to the actor, in this order:
// for a Viewer or a Planner, edit then request; for an Editor or an Admin,
// record, then edit, then request. "" when none of those is refused. It is
// not necessarily the reason for the first button: an Editor on a requested
// draft may record, and gets draft_waiting, why Edit is off.
type Allowed struct {
	Edit, Rebase, Request, Withdraw, SendBack, Record, Delete, TakeOver bool
	Reason                                                              string
	Refusals                                                            map[string]*Refusal
}

// For runs every check.
func For(actor identity.Actor, p planning.Plan) Allowed {
	a := Allowed{Refusals: map[string]*Refusal{}}
	for _, c := range []struct {
		name  string
		ok    *bool
		check func(identity.Actor, planning.Plan) *Refusal
	}{
		{"edit", &a.Edit, CanEdit}, {"rebase", &a.Rebase, CanRebase}, {"request", &a.Request, CanRequest},
		{"withdraw", &a.Withdraw, CanWithdraw}, {"sendBack", &a.SendBack, CanSendBack}, {"record", &a.Record, CanRecord},
		{"delete", &a.Delete, CanDelete}, {"takeOver", &a.TakeOver, CanTakeOver},
	} {
		r := c.check(actor, p)
		*c.ok = r == nil
		if r != nil {
			a.Refusals[c.name] = r
		}
	}
	order := []string{"edit", "request"}
	if isEditor(actor) {
		order = []string{"record", "edit", "request"}
	}
	for _, name := range order {
		if r := a.Refusals[name]; r != nil {
			a.Reason = r.Code
			break
		}
	}
	return a
}

// CanEdit: commands, batches and remove_change.
func CanEdit(actor identity.Actor, p planning.Plan) *Refusal {
	if r := common(actor, p, identity.Planner); r != nil {
		return r
	}
	if requested(p) && !Owns(actor, p) {
		return waiting(p)
	}
	return nil
}

// CanRebase: Update draft (answer 4: an Editor may update a requested draft).
func CanRebase(actor identity.Actor, p planning.Plan) *Refusal {
	if r := common(actor, p, identity.Planner); r != nil {
		return r
	}
	if requested(p) && !Owns(actor, p) && !isEditor(actor) {
		return waiting(p)
	}
	return nil
}

// CanRequest: request approval. Staleness needs Installed and is checked by
// the caller (Stale).
func CanRequest(actor identity.Actor, p planning.Plan) *Refusal {
	if r := common(actor, p, identity.Planner); r != nil {
		return r
	}
	if actor.IsServerCommand() {
		return needsAccount()
	}
	if p.CreatedBy != nil && !Owns(actor, p) {
		return ownerOnly(p)
	}
	if requested(p) {
		return &Refusal{Status: http.StatusConflict, Code: "already_requested", Message: "This draft already waits for approval."}
	}
	if len(planning.ChangeKeys(p)) == 0 {
		return &Refusal{Status: http.StatusUnprocessableEntity, Code: "draft_empty", Message: "This draft has no changes."}
	}
	return nil
}

// CanWithdraw: withdraw one's own request.
func CanWithdraw(actor identity.Actor, p planning.Plan) *Refusal {
	if r := common(actor, p, identity.Planner); r != nil {
		return r
	}
	if actor.IsServerCommand() {
		return needsAccount()
	}
	if !requested(p) {
		return notRequested()
	}
	if !Owns(actor, p) {
		return ownerOnly(p)
	}
	return nil
}

// CanSendBack: an Editor sends a requested draft back to its owner.
func CanSendBack(actor identity.Actor, p planning.Plan) *Refusal {
	if r := common(actor, p, identity.Editor); r != nil {
		return r
	}
	if actor.IsServerCommand() {
		return needsAccount()
	}
	if !requested(p) {
		return notRequested()
	}
	return nil
}

// CanRecord: an Editor records a requested draft, their own, or one from
// before accounts.
func CanRecord(actor identity.Actor, p planning.Plan) *Refusal {
	if r := common(actor, p, identity.Editor); r != nil {
		return r
	}
	if requested(p) || p.CreatedBy == nil || Owns(actor, p) {
		return nil
	}
	return &Refusal{Status: http.StatusForbidden, Code: "record_not_requested", Message: "Only a requested draft, or your own, can be recorded."}
}

// CanDelete: any Planner deletes a draft; a requested one only its owner.
func CanDelete(actor identity.Actor, p planning.Plan) *Refusal {
	return CanEdit(actor, p)
}

// CanTakeOver (answer 2B): an Editor makes a draft their own when its owner's
// account was deactivated or is no longer a Planner (p.OwnerLapsed). A draft
// from before accounts needs no taking over (answer 3), and the server command
// owns nothing.
func CanTakeOver(actor identity.Actor, p planning.Plan) *Refusal {
	if r := common(actor, p, identity.Editor); r != nil {
		return r
	}
	if actor.IsServerCommand() {
		return needsAccount()
	}
	if p.CreatedBy == nil {
		return &Refusal{Status: http.StatusConflict, Code: "no_owner", Message: "This draft has no owner. Any Planner can request approval of it."}
	}
	if !p.OwnerLapsed || Owns(actor, p) {
		o := ownerName(p)
		return &Refusal{Status: http.StatusConflict, Code: "owner_active", Message: fmt.Sprintf("%s can still work on this draft.", o), Fields: map[string]string{"owner": o}}
	}
	return nil
}

// Stale is the refusal of a request on a draft whose base is not Installed.
func Stale() *Refusal {
	return &Refusal{Status: http.StatusConflict, Code: "draft_stale", Message: "Installed changed since this draft; update the draft first."}
}

// NoteRequired is the refusal of a send-back without a note.
func NoteRequired() *Refusal {
	return &Refusal{Status: http.StatusUnprocessableEntity, Code: "note_required", Message: "Say what needs to change."}
}

// common checks the role, then that the plan is still a draft.
// Only identity.ServerCommand itself skips the role; any other actor with no
// ID is refused whatever role it carries.
func common(actor identity.Actor, p planning.Plan, need identity.Role) *Refusal {
	if actor.ID == "" && !actor.IsServerCommand() {
		// A guest (no session, GUEST_VIEW on): signing in may help.
		return &Refusal{Status: http.StatusUnauthorized, Code: "guest", Message: "Sign in to change this."}
	}
	if !actor.IsServerCommand() && !actor.Role.AtLeast(need) {
		return roleRefusal(need)
	}
	if p.Status == "recorded" {
		return &Refusal{Status: http.StatusConflict, Code: "recorded", Message: "This plan is recorded and read-only."}
	}
	return nil
}

// RoleMessage is the one sentence of a refusal for want of a Planner's or an
// Editor's role; the route table's refusals use it too.
func RoleMessage(need identity.Role) string {
	if need == identity.Editor {
		return "Only Editors and Admins record plans as installed."
	}
	return "Viewers can look and trace; ask an Admin for Planner access."
}

func roleRefusal(need identity.Role) *Refusal {
	return &Refusal{Status: http.StatusForbidden, Code: "role", Message: RoleMessage(need), Fields: map[string]string{"need": string(need)}}
}

func needsAccount() *Refusal {
	return &Refusal{Status: http.StatusForbidden, Code: "role", Message: "Approval needs a signed-in account; the server command takes no part in it."}
}

func requested(p planning.Plan) bool {
	return p.Approval != nil && p.Approval.State == planning.ApprovalRequested
}

// Owns is true when the actor is the draft's owner (never the server command).
func Owns(actor identity.Actor, p planning.Plan) bool {
	return actor.ID != "" && p.CreatedBy != nil && p.CreatedBy.ID == actor.ID
}

func isEditor(actor identity.Actor) bool {
	return actor.IsServerCommand() || (actor.ID != "" && actor.Role.AtLeast(identity.Editor))
}

func ownerName(p planning.Plan) string {
	if p.CreatedBy == nil {
		return ""
	}
	return p.CreatedBy.DisplayName
}

func waiting(p planning.Plan) *Refusal {
	o := ownerName(p)
	return &Refusal{Status: http.StatusForbidden, Code: "draft_waiting", Message: fmt.Sprintf("%s's draft waits for approval. Only %s can change it now.", o, o), Fields: map[string]string{"owner": o}}
}

func ownerOnly(p planning.Plan) *Refusal {
	o := ownerName(p)
	return &Refusal{Status: http.StatusForbidden, Code: "draft_owner", Message: fmt.Sprintf("%s's draft. Only its owner requests approval.", o), Fields: map[string]string{"owner": o}}
}

func notRequested() *Refusal {
	return &Refusal{Status: http.StatusConflict, Code: "not_requested", Message: "This draft is not waiting for approval."}
}
