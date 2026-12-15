package httpapi

import (
	"context"
	"net/http"
	"os"
	"regexp"
	"slices"
	"strings"
	"testing"

	"nettop.local/backend/internal/fixes"
	"nettop.local/backend/internal/planning"
	"nettop.local/backend/internal/topology"
)

// stubRepo answers every read and write with "not found", so a request that
// passes the guard reaches its handler and ends there.
type stubRepo struct{}

var errStub = planning.ErrNotFound

func (stubRepo) Ping(context.Context) error { return nil }
func (stubRepo) Snapshot(context.Context, string) (topology.Snapshot, error) {
	return topology.Snapshot{}, errStub
}
func (stubRepo) Plans(context.Context) ([]planning.Plan, error)      { return nil, errStub }
func (stubRepo) Plan(context.Context, string) (planning.Plan, error) { return planning.Plan{}, errStub }
func (stubRepo) CreatePlan(context.Context, string, string) (planning.Plan, error) {
	return planning.Plan{}, errStub
}
func (stubRepo) Command(context.Context, string, planning.Command) (planning.Plan, error) {
	return planning.Plan{}, errStub
}
func (stubRepo) Record(context.Context, string, string, string) (planning.Plan, string, error) {
	return planning.Plan{}, "", errStub
}
func (stubRepo) RequestApproval(context.Context, string, string, string) (planning.Plan, error) {
	return planning.Plan{}, errStub
}
func (stubRepo) WithdrawRequest(context.Context, string) (planning.Plan, error) {
	return planning.Plan{}, errStub
}
func (stubRepo) SendBack(context.Context, string, string) (planning.Plan, error) {
	return planning.Plan{}, errStub
}
func (stubRepo) TakeOver(context.Context, string) (planning.Plan, error) {
	return planning.Plan{}, errStub
}
func (stubRepo) RemoveChange(context.Context, string, planning.Command) (planning.Plan, []string, error) {
	return planning.Plan{}, nil, errStub
}
func (stubRepo) Batch(context.Context, string, planning.Command) (planning.Plan, []string, error) {
	return planning.Plan{}, nil, errStub
}
func (stubRepo) CheckPlan(context.Context, string) (bool, []planning.Conflict, error) {
	return false, nil, errStub
}
func (stubRepo) RecordedPlansChanging(context.Context, string) ([]planning.Plan, error) {
	return nil, errStub
}
func (stubRepo) Rebase(context.Context, string, string) (planning.Plan, error) {
	return planning.Plan{}, errStub
}
func (stubRepo) DeletePlan(context.Context, string) error { return errStub }
func (stubRepo) SiteLayout(context.Context, string) (topology.SiteLayout, error) {
	return topology.SiteLayout{}, errStub
}
func (stubRepo) SaveNodePosition(context.Context, string, string, float64, float64) error {
	return errStub
}
func (stubRepo) ResetSiteLayout(context.Context, string) error { return errStub }
func (stubRepo) NodeRackLayout(context.Context, string) ([]topology.RackPlace, error) {
	return nil, errStub
}
func (stubRepo) SaveNodeRackLayout(context.Context, string, []topology.RackPlace) error {
	return errStub
}
func (stubRepo) CreateNetwork(context.Context, string, string) (topology.Network, error) {
	return topology.Network{}, errStub
}
func (stubRepo) UpdateNetwork(context.Context, string, *string, *string) (topology.Network, error) {
	return topology.Network{}, errStub
}
func (stubRepo) NetworkUsage(context.Context, string) (topology.NetworkUsage, error) {
	return topology.NetworkUsage{}, errStub
}
func (stubRepo) DeleteNetwork(context.Context, string) error { return errStub }
func (stubRepo) SwitchModels(context.Context) ([]planning.SwitchModel, error) {
	return nil, errStub
}
func (stubRepo) CreateSwitchModel(context.Context, planning.SwitchModel) (planning.SwitchModel, error) {
	return planning.SwitchModel{}, errStub
}
func (stubRepo) UpdateSwitchModel(context.Context, string, planning.SwitchModel) (planning.SwitchModel, error) {
	return planning.SwitchModel{}, errStub
}
func (stubRepo) DeleteSwitchModel(context.Context, string) error { return errStub }
func (stubRepo) Fix(context.Context, fixes.Fix) ([]fixes.Entry, error) {
	return nil, errStub
}
func (stubRepo) FixMany(context.Context, []fixes.Fix, string) ([]fixes.Entry, error) {
	return nil, errStub
}
func (stubRepo) ChangeLog(context.Context, string, string, bool) ([]fixes.Entry, error) {
	return nil, errStub
}

// wantNeeds is the route table as the plan sets it: the least a route needs.
var wantNeeds = map[string]need{
	"GET /api/health":                               public,
	"POST /api/session":                             public,
	"GET /api/session":                              session,
	"DELETE /api/session":                           session,
	"PUT /api/session/password":                     session,
	"PUT /api/session/settings":                     session,
	"GET /api/topology":                             viewer,
	"POST /api/traces":                              viewer,
	"GET /api/plans":                                viewer,
	"GET /api/plans/{id}":                           viewer,
	"POST /api/plans/{id}/check":                    viewer,
	"GET /api/sites/{siteId}/layout":                viewer,
	"GET /api/nodes/{nodeId}/rack-layout":           viewer,
	"GET /api/networks/{id}/usage":                  viewer,
	"GET /api/switch-models":                        viewer,
	"GET /api/change-log":                           viewer,
	"POST /api/plans":                               planner,
	"DELETE /api/plans/{id}":                        planner,
	"POST /api/plans/{id}/commands":                 planner,
	"POST /api/plans/{id}/rebase":                   planner,
	"PUT /api/sites/{siteId}/layout/nodes/{nodeId}": planner,
	"DELETE /api/sites/{siteId}/layout":             planner,
	"PUT /api/nodes/{nodeId}/rack-layout":           planner,
	"PATCH /api/installed/{kind}/{id}":              planner,
	"POST /api/installed/fixes":                     planner,
	"POST /api/plans/{id}/record":                   editor,
	"POST /api/plans/{id}/request":                  planner,
	"POST /api/plans/{id}/withdraw":                 planner,
	"POST /api/plans/{id}/send-back":                editor,
	"POST /api/plans/{id}/take-over":                editor,
	"POST /api/networks":                            admin,
	"PATCH /api/networks/{id}":                      admin,
	"DELETE /api/networks/{id}":                     admin,
	"POST /api/switch-models":                       admin,
	"PUT /api/switch-models/{id}":                   admin,
	"DELETE /api/switch-models/{id}":                admin,
	"GET /api/users":                                admin,
	"POST /api/users":                               admin,
	"PATCH /api/users/{id}":                         admin,
	"POST /api/users/{id}/password":                 admin,
	"GET /api/audit":                                admin,
}

var paramPattern = regexp.MustCompile(`\{[^}]+\}`)

// concrete fills a pattern's path parameters.
func concrete(path string) string {
	path = strings.Replace(path, "{kind}", "equipment", 1)
	return paramPattern.ReplaceAllString(path, "x")
}

func tableServer() (*server, *fakeAccounts) {
	f := newFakeAccounts()
	return newServer(stubRepo{}, f, "dev", Options{}), f
}

func TestEveryRouteHasItsRule(t *testing.T) {
	s, _ := tableServer()
	got := map[string]need{}
	for _, r := range s.routes() {
		if _, dup := got[r.pattern]; dup {
			t.Errorf("%s is registered twice", r.pattern)
		}
		got[r.pattern] = r.need
	}
	for pattern, n := range wantNeeds {
		if g, ok := got[pattern]; !ok {
			t.Errorf("%s is not registered", pattern)
		} else if g != n {
			t.Errorf("%s needs %v, want %v", pattern, g, n)
		}
	}
	for pattern := range got {
		if _, ok := wantNeeds[pattern]; !ok {
			t.Errorf("%s has no rule in this test: add it to wantNeeds", pattern)
		}
	}
}

// Review focus 1: with no cookie every route but two is 401; a Viewer is 403
// on every change but the session's own, a trace and a check; the role a route
// needs passes, and the role below it is refused with the route's message.
func TestRouteMatrix(t *testing.T) {
	routes, _ := tableServer()
	tokens := map[need]string{public: "tok-viewer", session: "tok-viewer", viewer: "tok-viewer", planner: "tok-planner", editor: "tok-editor", admin: "tok-admin"}
	below := map[need]string{planner: "tok-viewer", editor: "tok-planner", admin: "tok-editor"}
	// passed: the guard let the request through (a handler may still refuse
	// it, e.g. a sign-in with no password is 401 bad_credentials).
	passed := func(a answer) bool {
		return a.Code != 403 && a.Body["code"] != "signed_out" && a.Body["code"] != "session_expired"
	}
	for _, r := range routes.routes() {
		method, path, _ := strings.Cut(r.pattern, " ")
		path = concrete(path)
		body := ""
		if method != "GET" {
			body = "{}"
		}
		t.Run(r.pattern, func(t *testing.T) {
			s, _ := tableServer() // fresh sessions: a sign-out ends one
			a := send(s, method, path, body, "", app)
			if r.need == public {
				if !passed(a) {
					t.Fatalf("public: %d %s", a.Code, a.Raw)
				}
			} else {
				wantRefusal(t, a, 401, "signed_out", "Sign in to go on.")
			}
			if tok, ok := below[r.need]; ok {
				a := send(s, method, path, body, tok, app)
				if a.Code != 403 || a.Body["code"] != "role" || a.Body["error"] != roleMessage(r.need, r.group) {
					t.Fatalf("the role below: %d %s", a.Code, a.Raw)
				}
				fields, _ := a.Body["fields"].(map[string]any)
				if fields["need"] != r.need.String() || (r.group != "" && fields["group"] != r.group) {
					t.Fatalf("fields: %s", a.Raw)
				}
			}
			a = send(s, method, path, body, "tok-viewer", app)
			if r.need >= planner {
				if a.Code != 403 || a.Body["code"] != "role" {
					t.Fatalf("a Viewer: %d %s", a.Code, a.Raw)
				}
			} else if !passed(a) {
				t.Fatalf("a Viewer: %d %s", a.Code, a.Raw)
			}
			s, _ = tableServer()
			if a := send(s, method, path, body, tokens[r.need], app); !passed(a) {
				t.Fatalf("the role it needs: %d %s", a.Code, a.Raw)
			}
		})
	}
}

func TestRoleMessages(t *testing.T) {
	for _, c := range []struct {
		n     need
		group string
		want  string
	}{
		{planner, "", "Viewers can look and trace; ask an Admin for Planner access."},
		{planner, "networks", "Viewers can look and trace; ask an Admin for Planner access."},
		{editor, "", "Only Editors and Admins record plans as installed."},
		{admin, "users", "Only Admins see and manage users. Ask an Admin to change your role."},
		{admin, "audit", "Only Admins read the audit trail. Your own changes are in each equipment's History."},
		{admin, "networks", "Only Admins create, rename, recolour and remove networks."},
		{admin, "models", "Only Admins add and edit device models. Everyone can add from them in a draft."},
	} {
		if got := roleMessage(c.n, c.group); got != c.want {
			t.Errorf("%v %s: %q", c.n, c.group, got)
		}
	}
	s, _ := tableServer()
	for _, r := range s.routes() {
		if r.need == admin && r.group == "" {
			t.Errorf("%s needs an Admin but has no group for its message", r.pattern)
		}
	}
}

// A route registered on the mux without the table would answer a method the
// table does not list for its path; every such method must be 405.
func TestNoRouteOutsideTheTable(t *testing.T) {
	s, _ := tableServer()
	byPath := map[string][]string{}
	for _, r := range s.routes() {
		method, path, _ := strings.Cut(r.pattern, " ")
		byPath[path] = append(byPath[path], method)
	}
	for path, methods := range byPath {
		for _, m := range []string{"GET", "POST", "PUT", "PATCH", "DELETE"} {
			if slices.Contains(methods, m) {
				continue
			}
			if a := send(s, m, concrete(path), "{}", "tok-admin", app); a.Code != 405 {
				t.Errorf("%s %s answers %d: a route outside the table?", m, path, a.Code)
			}
		}
	}
}

// A path registered straight on the mux, bypassing handle and its guard, is
// never reached: anything not in the table answers 404.
func TestAStrayRouteIsUnreachable(t *testing.T) {
	s, _ := tableServer()
	reached := false
	s.mux.HandleFunc("GET /api/debug", func(w http.ResponseWriter, r *http.Request) { reached = true })
	s.mux.HandleFunc("POST /api/plans/{id}/debug", func(w http.ResponseWriter, r *http.Request) { reached = true })
	for _, c := range [][2]string{{"GET", "/api/debug"}, {"HEAD", "/api/debug"}, {"POST", "/api/plans/p1/debug"}} {
		a := send(s, c[0], c[1], "{}", "tok-admin", app)
		if a.Code != 404 || reached {
			t.Fatalf("%s %s: %d, reached %v", c[0], c[1], a.Code, reached)
		}
		if a.Header.Get("X-Content-Type-Options") != "nosniff" {
			t.Errorf("%s %s: no security headers", c[0], c[1])
		}
	}
	// A route of the table still answers.
	if a := send(s, "GET", "/api/session", "", "tok-admin", app); a.Code != 200 {
		t.Fatalf("GET /api/session: %d %s", a.Code, a.Raw)
	}
}

// The table and api/openapi.yaml list the same operations.
func TestRoutesMatchOpenAPI(t *testing.T) {
	raw, err := os.ReadFile("../../../api/openapi.yaml")
	if err != nil {
		t.Fatal(err)
	}
	documented := map[string]bool{}
	path := ""
	pathLine := regexp.MustCompile(`^  (/\S*):\s*$`)
	opLine := regexp.MustCompile(`^    (get|post|put|patch|delete):\s*$`)
	for _, line := range strings.Split(string(raw), "\n") {
		if m := pathLine.FindStringSubmatch(line); m != nil {
			path = m[1]
		} else if m := opLine.FindStringSubmatch(line); m != nil && path != "" {
			documented[strings.ToUpper(m[1])+" /api"+path] = true
		} else if line != "" && !strings.HasPrefix(line, " ") {
			path = ""
		}
	}
	s, _ := tableServer()
	for _, r := range s.routes() {
		if !documented[r.pattern] {
			t.Errorf("%s is not in openapi.yaml", r.pattern)
		}
		delete(documented, r.pattern)
	}
	for op := range documented {
		t.Errorf("openapi.yaml has %s, which is not served", op)
	}
}
