package httpapi

import (
	"net/http"
	"strings"

	"nettop.local/backend/internal/identity"
)

// need is the least a route needs (the role matrix, D60): public (nothing),
// session (any signed-in user, also while a new password is required), or a
// role and everything above it.
type need int

const (
	public need = iota
	session
	viewer
	planner
	editor
	admin
)

func (n need) String() string {
	return [...]string{"public", "session", "viewer", "planner", "editor", "admin"}[n]
}

// role is the least role a role need asks for.
func (n need) role() identity.Role {
	switch n {
	case planner:
		return identity.Planner
	case editor:
		return identity.Editor
	case admin:
		return identity.Admin
	}
	return identity.Viewer
}

// route is one registered operation: its mux pattern, what it needs, and its
// group (for the Admin's 403 message).
type route struct {
	pattern string
	need    need
	group   string
}

// groups tags routes by path for the role message.
var groups = []struct{ prefix, group string }{
	{"/api/users", "users"},
	{"/api/audit", "audit"},
	{"/api/networks", "networks"},
	{"/api/switch-models", "models"},
}

func groupOf(pattern string) string {
	_, path, _ := strings.Cut(pattern, " ")
	for _, g := range groups {
		if path == g.prefix || strings.HasPrefix(path, g.prefix+"/") {
			return g.group
		}
	}
	return ""
}

// server is the API: every route is registered through handle, with its need.
type server struct {
	mux      *http.ServeMux
	repo     Repository
	accounts Accounts
	env      string
	options  Options
	table    []route
	patterns map[string]bool // the table's patterns, for ServeHTTP
}

// handle registers a route behind the guard. Nothing is registered on the
// mux any other way.
func (s *server) handle(pattern string, n need, h http.HandlerFunc) {
	rt := route{pattern: pattern, need: n, group: groupOf(pattern)}
	s.table = append(s.table, rt)
	if s.patterns == nil {
		s.patterns = map[string]bool{}
	}
	s.patterns[pattern] = true
	s.mux.Handle(pattern, s.guard(rt, h))
}

// routes lists the registered routes, in order.
func (s *server) routes() []route { return append([]route(nil), s.table...) }

// ServeHTTP sets the security headers on every answer, then routes. Deny by
// default: a request matching a pattern that is not in the table (one
// registered on the mux without handle, so without the guard) is 404.
func (s *server) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	h := w.Header()
	h.Set("X-Content-Type-Options", "nosniff")
	h.Set("Referrer-Policy", "same-origin")
	if strings.HasPrefix(r.URL.Path, "/api") {
		h.Set("Cache-Control", "no-store")
	}
	if _, pattern := s.mux.Handler(r); pattern != "" && !s.patterns[pattern] {
		http.NotFound(w, r)
		return
	}
	s.mux.ServeHTTP(w, r)
}
