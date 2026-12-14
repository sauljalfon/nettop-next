package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"maps"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"nettop.local/backend/internal/fixes"
	"nettop.local/backend/internal/governance"
	"nettop.local/backend/internal/identity"
	"nettop.local/backend/internal/pathfinding"
	"nettop.local/backend/internal/planning"
	"nettop.local/backend/internal/topology"
)

type Repository interface {
	Ping(context.Context) error
	Snapshot(context.Context, string) (topology.Snapshot, error)
	Plans(context.Context) ([]planning.Plan, error)
	Plan(context.Context, string) (planning.Plan, error)
	CreatePlan(context.Context, string, string) (planning.Plan, error)
	Command(context.Context, string, planning.Command) (planning.Plan, error)
	// Record installs a draft and returns it, recorded, with the new installed
	// revision; Recorded by is the signed-in account. Rebase ("Update draft")
	// moves a draft to the current installed revision or fails with a
	// *planning.ConflictsError.
	Record(ctx context.Context, id, expectedRevision, note string) (planning.Plan, string, error)
	// The approval steps (M7): each refuses with a *governance.Refusal.
	RequestApproval(ctx context.Context, id, expectedRevision, note string) (planning.Plan, error)
	WithdrawRequest(ctx context.Context, id string) (planning.Plan, error)
	SendBack(ctx context.Context, id, note string) (planning.Plan, error)
	// TakeOver makes the signed-in Editor the owner of a draft whose owner
	// lapsed (deactivated, or no longer a Planner; answer 2B).
	TakeOver(ctx context.Context, id string) (planning.Plan, error)
	// RemoveChange runs a remove_change command (the one command a stale draft
	// accepts) and returns the plan with the keys removed.
	RemoveChange(ctx context.Context, id string, command planning.Command) (planning.Plan, []string, error)
	// Batch runs a batch command (many commands, all or nothing, one revision
	// bump) and returns the plan with the IDs it allocated, in command order.
	Batch(ctx context.Context, id string, command planning.Command) (planning.Plan, []string, error)
	// CheckPlan is read-only: whether the draft's base is stale, and every
	// change that cannot apply to the current installed topology.
	CheckPlan(ctx context.Context, id string) (stale bool, conflicts []planning.Conflict, err error)
	// RecordedPlansChanging lists recorded plans that changed an object, newest first.
	RecordedPlansChanging(ctx context.Context, objectID string) ([]planning.Plan, error)
	Rebase(ctx context.Context, id, expectedRevision string) (planning.Plan, error)
	// DeletePlan removes a draft (stale or not) and everything it holds in one
	// transaction; a recorded plan fails with planning.ErrRecorded.
	DeletePlan(ctx context.Context, id string) error
	// Presentation and reference data: none of these changes a topology
	// revision or a saved plan.
	SiteLayout(context.Context, string) (topology.SiteLayout, error)
	SaveNodePosition(ctx context.Context, siteID, nodeID string, x, y float64) error
	ResetSiteLayout(context.Context, string) error
	// Rack places in a node's room (C2): read and replaced whole, last write wins.
	NodeRackLayout(ctx context.Context, nodeID string) ([]topology.RackPlace, error)
	SaveNodeRackLayout(ctx context.Context, nodeID string, places []topology.RackPlace) error
	CreateNetwork(ctx context.Context, name, color string) (topology.Network, error)
	UpdateNetwork(ctx context.Context, id string, name, color *string) (topology.Network, error)
	NetworkUsage(ctx context.Context, id string) (topology.NetworkUsage, error)
	DeleteNetwork(ctx context.Context, id string) error
	// Switch models (D51) are library data like networks: no revision, no draft.
	SwitchModels(context.Context) ([]planning.SwitchModel, error)
	CreateSwitchModel(context.Context, planning.SwitchModel) (planning.SwitchModel, error)
	UpdateSwitchModel(ctx context.Context, id string, m planning.SwitchModel) (planning.SwitchModel, error)
	DeleteSwitchModel(ctx context.Context, id string) error
	// Direct fixes of installed names and details (never topology): one
	// change_log row per changed field; the topology revision never changes.
	Fix(ctx context.Context, f fixes.Fix) ([]fixes.Entry, error)
	// FixMany applies up to 500 fixes in one transaction, all or nothing.
	FixMany(ctx context.Context, list []fixes.Fix, note string) ([]fixes.Entry, error)
	ChangeLog(ctx context.Context, entityKind, entityID string, withPorts bool) ([]fixes.Entry, error)
}

// maxFixes is the most fixes one POST /api/installed/fixes applies.
const maxFixes = 500

// fixKinds maps the PATCH path's plural to change_log's entity kind.
var fixKinds = map[string]string{
	"equipment": fixes.Equipment, "endpoints": fixes.Endpoint, "links": fixes.Link,
	"sites": fixes.Site, "nodes": fixes.Node, "racks": fixes.Rack,
}

// topologyFields are the fields a direct fix refuses with 422 (they change
// topology, so they go through a plan), as opposed to unknown fields (400).
var topologyFields = map[string]bool{
	"id": true, "kind": true, "role": true, "networkId": true, "rackId": true, "unit": true, "height": true,
	"siteId": true, "nodeId": true, "units": true, "equipmentId": true, "subpanelId": true,
	"position": true, "side": true, "a": true, "b": true,
}

// fixFields reads the fields of one fix's JSON object into f, as the single
// PATCH and each fix of POST /api/installed/fixes both need: a topology field
// is 422 (named first, in sorted order, so the answer never depends on map
// order), anything unknown 400, a JSON null means "not given" and "" clears.
// A note is read only when withNote is set. It returns the status and message
// of a refusal, or 0.
func fixFields(body map[string]json.RawMessage, f *fixes.Fix, withNote bool) (int, string) {
	keys := slices.Sorted(maps.Keys(body))
	for _, key := range keys {
		if topologyFields[key] {
			return 422, key + " changes the topology: use a plan"
		}
	}
	for _, key := range keys {
		raw := body[key]
		if string(bytes.TrimSpace(raw)) == "null" {
			continue
		}
		switch {
		case key == "name":
			var name string
			if json.Unmarshal(raw, &name) != nil {
				return 400, "Invalid request JSON"
			}
			f.Name = &name
		case key == "portGroup":
			var n int
			if json.Unmarshal(raw, &n) != nil {
				return 400, "Invalid request JSON"
			}
			f.PortGroup = &n
		case key == "note" && withNote:
			if json.Unmarshal(raw, &f.Note) != nil {
				return 400, "Invalid request JSON"
			}
		case key == "details":
			decoder := json.NewDecoder(bytes.NewReader(raw))
			decoder.DisallowUnknownFields()
			if decoder.Decode(&f.Details) != nil {
				return 400, "Invalid request JSON"
			}
		default:
			return 400, "Invalid request JSON"
		}
	}
	return 0, ""
}

func respond(w http.ResponseWriter, code int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	w.WriteHeader(code)
	_ = json.NewEncoder(w).Encode(value)
}
func problem(w http.ResponseWriter, code int, message string) {
	respond(w, code, map[string]string{"error": message})
}
func repositoryError(w http.ResponseWriter, err error) {
	var refusal *governance.Refusal
	switch {
	case errors.Is(err, context.Canceled):
		// Navigation aborts obsolete reads; the client has already disconnected.
		return
	case errors.As(err, &refusal):
		var fields map[string]any
		if len(refusal.Fields) > 0 {
			fields = map[string]any{}
			for k, v := range refusal.Fields {
				fields[k] = v
			}
		}
		refuse(w, refusal.Status, refusal.Code, refusal.Message, fields)
	case errors.Is(err, planning.ErrRecorded):
		// The same code as governance's refusal of a recorded plan.
		refuse(w, 409, "recorded", err.Error(), nil)
	case errors.Is(err, identity.ErrNoActor):
		// Never behind the guard; fail closed as signed out.
		refuse(w, 401, "signed_out", msgSignedOut, nil)
	case errors.As(err, new(*planning.ConflictsError)):
		var c *planning.ConflictsError
		errors.As(err, &c)
		respond(w, 409, map[string]any{"error": c.Error(), "conflicts": c.Conflicts})
	case errors.Is(err, planning.ErrConflict):
		problem(w, 409, err.Error())
	case errors.Is(err, planning.ErrNotFound):
		problem(w, 404, "Plan not found")
	case errors.Is(err, planning.ErrInvalid):
		problem(w, 422, err.Error())
	case errors.Is(err, topology.ErrSiteNotFound):
		problem(w, 404, "Site not found")
	case errors.Is(err, topology.ErrNodeNotFound):
		problem(w, 404, "Node not found")
	case errors.As(err, new(*topology.NetworkInUseError)):
		var u *topology.NetworkInUseError
		errors.As(err, &u)
		respond(w, 409, map[string]any{"error": u.Error(), "usage": u.Usage})
	case errors.Is(err, topology.ErrNetworkNotFound):
		problem(w, 404, "Network not found")
	case errors.Is(err, topology.ErrModelNotFound):
		problem(w, 404, "Device model not found")
	case errors.Is(err, fixes.ErrNotFound):
		var many *fixes.ManyError
		if errors.As(err, &many) {
			problem(w, 404, fmt.Sprintf("Not found: fix %d (%s): %s", many.Position, many.Object, strings.TrimPrefix(many.Err.Error(), "not found: ")))
			return
		}
		problem(w, 404, "Not found: "+strings.TrimPrefix(err.Error(), "not found: "))
	case errors.Is(err, topology.ErrDuplicateName):
		problem(w, 409, err.Error())
	case errors.Is(err, topology.ErrInvalidInput):
		problem(w, 422, err.Error())
	case answerAccountError(w, err):
		// An account error, answered with its code.
	default:
		slog.Error("repository operation failed", "error", err)
		problem(w, 500, "Database operation failed. Check the API logs.")
	}
}
func decode(w http.ResponseWriter, r *http.Request, value any) bool {
	return decodeUpTo(w, r, value, 16384)
}

// maxCommandBody leaves room for a batch of 500 commands.
const maxCommandBody = 1 << 20

func decodeUpTo(w http.ResponseWriter, r *http.Request, value any, limit int64) bool {
	decoder := json.NewDecoder(http.MaxBytesReader(w, r.Body, limit))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(value); err != nil {
		problem(w, 400, "Invalid request JSON")
		return false
	}
	if err := decoder.Decode(new(any)); err != io.EOF {
		problem(w, 400, "Expected a single JSON object")
		return false
	}
	return true
}

// decodeSwitchModel reads a model's body: unknown fields and the labels form of
// a port group (a model has Count and Names only) are 400.
func decodeSwitchModel(w http.ResponseWriter, r *http.Request) (planning.SwitchModel, bool) {
	var input struct {
		Name         string                    `json:"name"`
		Manufacturer string                    `json:"manufacturer"`
		Height       int                       `json:"height"`
		PortGroups   []planning.PortGroupInput `json:"portGroups"`
		DeviceType   string                    `json:"deviceType"`
		DeviceText   string                    `json:"deviceText"`
	}
	if !decodeUpTo(w, r, &input, 65536) {
		return planning.SwitchModel{}, false
	}
	for _, g := range input.PortGroups {
		if g.Labels != nil {
			problem(w, 400, "Invalid request JSON")
			return planning.SwitchModel{}, false
		}
	}
	return planning.SwitchModel{Name: input.Name, Manufacturer: input.Manufacturer, Height: input.Height, PortGroups: input.PortGroups, DeviceType: input.DeviceType, DeviceText: input.DeviceText}, true
}

func snapshot(w http.ResponseWriter, r *http.Request, repo Repository) (topology.Snapshot, bool) {
	contextName := r.URL.Query().Get("context")
	planID := r.URL.Query().Get("planId")
	if (contextName != "" && contextName != "installed" && contextName != "planned") || (contextName == "planned" && planID == "") || (contextName != "planned" && planID != "") {
		problem(w, 400, "Use context=installed, or context=planned with a planId")
		return topology.Snapshot{}, false
	}
	s, err := repo.Snapshot(r.Context(), planID)
	if err != nil {
		repositoryError(w, err)
		return s, false
	}
	return s, true
}

// New serves the API. `environment` (dev, test or prod) is reported by
// GET /api/health so the UI can label a non-production deployment, and so is
// options.TLS. Every route is registered through the route table (routes.go)
// with what it needs; there is no way to turn the sign-in off.
func New(repo Repository, accounts Accounts, environment string, options Options) http.Handler {
	return compress(newServer(repo, accounts, environment, options))
}

// newServer builds the routed server, without the gzip wrapper.
func newServer(repo Repository, accounts Accounts, environment string, options Options) *server {
	s := &server{mux: http.NewServeMux(), repo: repo, accounts: accounts, env: environment, options: options}
	s.handle("GET /api/health", public, func(w http.ResponseWriter, r *http.Request) {
		if err := repo.Ping(r.Context()); err != nil {
			problem(w, 503, "Database unavailable")
			return
		}
		health := map[string]string{"status": "ok", "storage": "postgresql", "environment": environment}
		if options.TLS != "" {
			health["tls"] = options.TLS
		}
		respond(w, 200, health)
	})
	s.sessionRoutes()
	s.handle("GET /api/topology", viewer, func(w http.ResponseWriter, r *http.Request) {
		if s, ok := snapshot(w, r, repo); ok {
			respond(w, 200, s)
		}
	})
	s.handle("POST /api/traces", viewer, func(w http.ResponseWriter, r *http.Request) {
		s, ok := snapshot(w, r, repo)
		if !ok {
			return
		}
		if revision := r.URL.Query().Get("expectedRevision"); revision != "" && revision != s.Revision {
			repositoryError(w, planning.ErrConflict)
			return
		}
		var req pathfinding.Request
		if !decode(w, r, &req) {
			return
		}
		result, err := pathfinding.Trace(s, req)
		if err != nil {
			problem(w, 422, err.Error())
			return
		}
		respond(w, 200, result)
	})
	s.handle("GET /api/plans", viewer, func(w http.ResponseWriter, r *http.Request) {
		var plans []planning.Plan
		var err error
		if r.URL.Query().Has("objectId") {
			objectID := r.URL.Query().Get("objectId")
			if objectID == "" {
				problem(w, 400, "objectId must not be empty")
				return
			}
			plans, err = repo.RecordedPlansChanging(r.Context(), objectID)
		} else {
			plans, err = repo.Plans(r.Context())
		}
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, withAllowedAll(r, plans))
	})
	s.handle("GET /api/plans/{id}", viewer, func(w http.ResponseWriter, r *http.Request) {
		p, err := repo.Plan(r.Context(), r.PathValue("id"))
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, withAllowed(r, p))
	})
	s.handle("DELETE /api/plans/{id}", planner, func(w http.ResponseWriter, r *http.Request) {
		if err := repo.DeletePlan(r.Context(), r.PathValue("id")); err != nil {
			if errors.Is(err, planning.ErrRecorded) {
				refuse(w, 409, "recorded", "A recorded plan is history and is never deleted", nil)
				return
			}
			repositoryError(w, err)
			return
		}
		w.Header().Set("Cache-Control", "no-store")
		w.WriteHeader(204)
	})
	s.handle("POST /api/plans", planner, func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			Name                 string `json:"name"`
			ExpectedBaseRevision string `json:"expectedBaseRevision"`
		}
		if !decode(w, r, &input) {
			return
		}
		p, err := repo.CreatePlan(r.Context(), input.Name, input.ExpectedBaseRevision)
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 201, withAllowed(r, p))
	})
	s.handle("POST /api/plans/{id}/commands", planner, func(w http.ResponseWriter, r *http.Request) {
		var command planning.Command
		if !decodeUpTo(w, r, &command, maxCommandBody) {
			return
		}
		if command.Type == "batch" {
			p, ids, err := repo.Batch(r.Context(), r.PathValue("id"), command)
			if err != nil {
				repositoryError(w, err)
				return
			}
			respond(w, 200, map[string]any{"plan": withAllowed(r, p), "ids": ids})
			return
		}
		if command.Type == "remove_change" {
			p, removed, err := repo.RemoveChange(r.Context(), r.PathValue("id"), command)
			if err != nil {
				repositoryError(w, err)
				return
			}
			respond(w, 200, map[string]any{"plan": withAllowed(r, p), "removed": removed})
			return
		}
		p, err := repo.Command(r.Context(), r.PathValue("id"), command)
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, withAllowed(r, p))
	})
	s.handle("POST /api/plans/{id}/record", editor, func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			ExpectedRevision string `json:"expectedRevision"`
			Note             string `json:"note"`
		}
		if !decode(w, r, &input) {
			return
		}
		p, revision, err := repo.Record(r.Context(), r.PathValue("id"), input.ExpectedRevision, input.Note)
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, map[string]any{"plan": withAllowed(r, p), "installedRevision": revision})
	})
	s.handle("POST /api/plans/{id}/check", viewer, func(w http.ResponseWriter, r *http.Request) {
		stale, conflicts, err := repo.CheckPlan(r.Context(), r.PathValue("id"))
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, map[string]any{"stale": stale, "conflicts": conflicts})
	})
	s.handle("POST /api/plans/{id}/rebase", planner, func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			ExpectedRevision string `json:"expectedRevision"`
		}
		if !decode(w, r, &input) {
			return
		}
		p, err := repo.Rebase(r.Context(), r.PathValue("id"), input.ExpectedRevision)
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, withAllowed(r, p))
	})
	s.handle("GET /api/sites/{siteId}/layout", viewer, func(w http.ResponseWriter, r *http.Request) {
		layout, err := repo.SiteLayout(r.Context(), r.PathValue("siteId"))
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, layout)
	})
	s.handle("PUT /api/sites/{siteId}/layout/nodes/{nodeId}", planner, func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			X *json.RawMessage `json:"x"`
			Y *json.RawMessage `json:"y"`
		}
		if !decode(w, r, &input) {
			return
		}
		x, xerr := coordinate(input.X)
		y, yerr := coordinate(input.Y)
		if err := errors.Join(xerr, yerr); err != nil {
			repositoryError(w, fmt.Errorf("%w: x and y are required finite numbers", topology.ErrInvalidInput))
			return
		}
		siteID, nodeID := r.PathValue("siteId"), r.PathValue("nodeId")
		if err := repo.SaveNodePosition(r.Context(), siteID, nodeID, x, y); err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, topology.NodePosition{NodeID: nodeID, X: x, Y: y})
	})
	s.handle("DELETE /api/sites/{siteId}/layout", planner, func(w http.ResponseWriter, r *http.Request) {
		if err := repo.ResetSiteLayout(r.Context(), r.PathValue("siteId")); err != nil {
			repositoryError(w, err)
			return
		}
		w.WriteHeader(204)
	})
	s.handle("GET /api/nodes/{nodeId}/rack-layout", viewer, func(w http.ResponseWriter, r *http.Request) {
		nodeID := r.PathValue("nodeId")
		places, err := repo.NodeRackLayout(r.Context(), nodeID)
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, topology.NodeRackLayout{NodeID: nodeID, Places: places})
	})
	s.handle("PUT /api/nodes/{nodeId}/rack-layout", planner, func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			NodeID *string               `json:"nodeId"`
			Places *[]topology.RackPlace `json:"places"`
		}
		if !decode(w, r, &input) {
			return
		}
		nodeID := r.PathValue("nodeId")
		if input.Places == nil {
			repositoryError(w, fmt.Errorf("%w: places is required", topology.ErrInvalidInput))
			return
		}
		if input.NodeID != nil && *input.NodeID != nodeID {
			repositoryError(w, fmt.Errorf("%w: nodeId must match the path", topology.ErrInvalidInput))
			return
		}
		if err := repo.SaveNodeRackLayout(r.Context(), nodeID, *input.Places); err != nil {
			repositoryError(w, err)
			return
		}
		w.WriteHeader(204)
	})
	s.handle("POST /api/networks", admin, func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			Name  string `json:"name"`
			Color string `json:"color"`
		}
		if !decode(w, r, &input) {
			return
		}
		n, err := repo.CreateNetwork(r.Context(), input.Name, input.Color)
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 201, n)
	})
	s.handle("PATCH /api/networks/{id}", admin, func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			Name  *string `json:"name"`
			Color *string `json:"color"`
		}
		if !decode(w, r, &input) {
			return
		}
		n, err := repo.UpdateNetwork(r.Context(), r.PathValue("id"), input.Name, input.Color)
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, n)
	})
	s.handle("GET /api/networks/{id}/usage", viewer, func(w http.ResponseWriter, r *http.Request) {
		usage, err := repo.NetworkUsage(r.Context(), r.PathValue("id"))
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, usage)
	})
	s.handle("DELETE /api/networks/{id}", admin, func(w http.ResponseWriter, r *http.Request) {
		if err := repo.DeleteNetwork(r.Context(), r.PathValue("id")); err != nil {
			repositoryError(w, err)
			return
		}
		w.WriteHeader(204)
	})
	s.handle("GET /api/switch-models", viewer, func(w http.ResponseWriter, r *http.Request) {
		list, err := repo.SwitchModels(r.Context())
		if err != nil {
			repositoryError(w, err)
			return
		}
		if list == nil {
			list = []planning.SwitchModel{}
		}
		respond(w, 200, list)
	})
	s.handle("POST /api/switch-models", admin, func(w http.ResponseWriter, r *http.Request) {
		m, ok := decodeSwitchModel(w, r)
		if !ok {
			return
		}
		created, err := repo.CreateSwitchModel(r.Context(), m)
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 201, created)
	})
	s.handle("PUT /api/switch-models/{id}", admin, func(w http.ResponseWriter, r *http.Request) {
		m, ok := decodeSwitchModel(w, r)
		if !ok {
			return
		}
		updated, err := repo.UpdateSwitchModel(r.Context(), r.PathValue("id"), m)
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, updated)
	})
	s.handle("DELETE /api/switch-models/{id}", admin, func(w http.ResponseWriter, r *http.Request) {
		if err := repo.DeleteSwitchModel(r.Context(), r.PathValue("id")); err != nil {
			repositoryError(w, err)
			return
		}
		w.WriteHeader(204)
	})
	// Direct fixes: names and details of installed objects, never topology.
	s.handle("PATCH /api/installed/{kind}/{id}", planner, func(w http.ResponseWriter, r *http.Request) {
		kind, ok := fixKinds[r.PathValue("kind")]
		if !ok {
			problem(w, 404, "Not found: "+r.PathValue("kind"))
			return
		}
		var body map[string]json.RawMessage
		if !decode(w, r, &body) {
			return
		}
		if body == nil {
			problem(w, 400, "Invalid request JSON")
			return
		}
		f := fixes.Fix{Kind: kind, ID: r.PathValue("id")}
		if code, msg := fixFields(body, &f, true); code != 0 {
			problem(w, code, msg)
			return
		}
		entries, err := repo.Fix(r.Context(), f)
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, map[string]any{"changes": entries})
	})
	// Many direct fixes in one request, all or nothing.
	s.handle("POST /api/installed/fixes", planner, func(w http.ResponseWriter, r *http.Request) {
		var body struct {
			Note  *string                      `json:"note"`
			Fixes []map[string]json.RawMessage `json:"fixes"`
		}
		if !decodeUpTo(w, r, &body, maxCommandBody) {
			return
		}
		if len(body.Fixes) < 1 || len(body.Fixes) > maxFixes {
			problem(w, 422, fmt.Sprintf("Send 1–%d fixes in one request", maxFixes))
			return
		}
		var note string
		if body.Note != nil {
			note = *body.Note
		}
		if utf8.RuneCountInString(strings.TrimSpace(note)) > fixes.MaxNote {
			problem(w, 422, fmt.Sprintf("A note has at most %d characters", fixes.MaxNote))
			return
		}
		list := make([]fixes.Fix, 0, len(body.Fixes))
		for i, fix := range body.Fixes {
			if fix == nil {
				problem(w, 400, "Invalid request JSON")
				return
			}
			var wire struct{ kind, id string }
			for key, dst := range map[string]*string{"kind": &wire.kind, "id": &wire.id} {
				if raw, ok := fix[key]; ok && json.Unmarshal(raw, dst) != nil {
					problem(w, 400, "Invalid request JSON")
					return
				}
				delete(fix, key)
			}
			kind, ok := fixKinds[wire.kind]
			if !ok {
				problem(w, 404, fmt.Sprintf("Not found: fix %d: kind %q", i+1, wire.kind))
				return
			}
			f := fixes.Fix{Kind: kind, ID: wire.id}
			if code, msg := fixFields(fix, &f, false); code != 0 {
				if code == 422 {
					msg = fmt.Sprintf("fix %d: %s", i+1, msg)
				}
				problem(w, code, msg)
				return
			}
			list = append(list, f)
		}
		entries, err := repo.FixMany(r.Context(), list, note)
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, map[string]any{"changes": entries})
	})
	s.handle("GET /api/change-log", viewer, func(w http.ResponseWriter, r *http.Request) {
		kind, id := r.URL.Query().Get("entityKind"), r.URL.Query().Get("entityId")
		if kind == "" || id == "" {
			problem(w, 400, "entityKind and entityId are required")
			return
		}
		withPorts := false
		switch r.URL.Query().Get("withPorts") {
		case "", "false":
		case "true":
			withPorts = true
		default:
			problem(w, 400, "withPorts must be true or false")
			return
		}
		if withPorts && kind != "equipment" {
			problem(w, 400, "withPorts applies to equipment only")
			return
		}
		entries, err := repo.ChangeLog(r.Context(), kind, id, withPorts)
		if err != nil {
			repositoryError(w, err)
			return
		}
		respond(w, 200, entries)
	})
	s.approvalRoutes()
	s.usersRoutes()
	s.auditRoutes()
	return s
}

// coordinate reads a JSON number only: a missing value, null, a string, or a
// number too large for a float64 is an error (reported as 422, not 400).
func coordinate(raw *json.RawMessage) (float64, error) {
	if raw == nil || len(*raw) == 0 {
		return 0, errors.New("missing")
	}
	if c := (*raw)[0]; c != '-' && (c < '0' || c > '9') {
		return 0, errors.New("not a number")
	}
	return strconv.ParseFloat(string(*raw), 64)
}
