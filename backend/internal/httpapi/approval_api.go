package httpapi

import (
	"net/http"

	"nettop.local/backend/internal/governance"
	"nettop.local/backend/internal/identity"
	"nettop.local/backend/internal/planning"
)

// allowedBody is what the signed-in actor may do with a plan (governance.For),
// computed per request and never stored. Reasons holds each off action's
// refusal by the action's name; Reason is the code of the first refused of
// the actions that matter most to this actor (see governance.Allowed).
type allowedBody struct {
	Edit     bool                  `json:"edit"`
	Rebase   bool                  `json:"rebase"`
	Request  bool                  `json:"request"`
	Withdraw bool                  `json:"withdraw"`
	SendBack bool                  `json:"sendBack"`
	Record   bool                  `json:"record"`
	Delete   bool                  `json:"delete"`
	TakeOver bool                  `json:"takeOver"`
	Reason   string                `json:"reason,omitempty"`
	Reasons  map[string]reasonBody `json:"reasons"`
}

// reasonBody is one off action's refusal: its code, the English sentence and
// the names the sentence carries.
type reasonBody struct {
	Code    string            `json:"code"`
	Message string            `json:"message"`
	Fields  map[string]string `json:"fields,omitempty"`
}

// planBody is a Plan as the API answers it: the plan and its allowed set.
type planBody struct {
	planning.Plan
	Allowed allowedBody `json:"allowed"`
}

// withAllowed adds the request's actor's allowed set to a plan. With no actor
// (a guest) everything is off, each for the reason "guest".
func withAllowed(r *http.Request, p planning.Plan) planBody {
	actor, _ := identity.ActorFrom(r.Context())
	a := governance.For(actor, p)
	reasons := map[string]reasonBody{}
	for name, r := range a.Refusals {
		reasons[name] = reasonBody{Code: r.Code, Message: r.Message, Fields: r.Fields}
	}
	return planBody{Plan: p, Allowed: allowedBody{Edit: a.Edit, Rebase: a.Rebase, Request: a.Request, Withdraw: a.Withdraw,
		SendBack: a.SendBack, Record: a.Record, Delete: a.Delete, TakeOver: a.TakeOver, Reason: a.Reason, Reasons: reasons}}
}

func withAllowedAll(r *http.Request, plans []planning.Plan) []planBody {
	out := make([]planBody, 0, len(plans))
	for _, p := range plans {
		out = append(out, withAllowed(r, p))
	}
	return out
}

// approvalRoutes: request approval and withdraw it (the owner, a Planner),
// send back (an Editor) and take over (an Editor, answer 2B). Each answers the
// plan, or the governance refusal with its code.
func (s *server) approvalRoutes() {
	plan := func(w http.ResponseWriter, r *http.Request, p planning.Plan, err error) {
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, withAllowed(r, p))
	}
	s.handle("POST /api/plans/{id}/request", planner, func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			ExpectedRevision string `json:"expectedRevision"`
			Note             string `json:"note"`
		}
		if !decode(w, r, &input) {
			return
		}
		p, err := s.repo.RequestApproval(r.Context(), r.PathValue("id"), input.ExpectedRevision, input.Note)
		plan(w, r, p, err)
	})
	s.handle("POST /api/plans/{id}/withdraw", planner, func(w http.ResponseWriter, r *http.Request) {
		var input struct{}
		if !decode(w, r, &input) {
			return
		}
		p, err := s.repo.WithdrawRequest(r.Context(), r.PathValue("id"))
		plan(w, r, p, err)
	})
	s.handle("POST /api/plans/{id}/send-back", editor, func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			Note string `json:"note"`
		}
		if !decode(w, r, &input) {
			return
		}
		p, err := s.repo.SendBack(r.Context(), r.PathValue("id"), input.Note)
		plan(w, r, p, err)
	})
	s.handle("POST /api/plans/{id}/take-over", editor, func(w http.ResponseWriter, r *http.Request) {
		var input struct{}
		if !decode(w, r, &input) {
			return
		}
		p, err := s.repo.TakeOver(r.Context(), r.PathValue("id"))
		plan(w, r, p, err)
	})
}
