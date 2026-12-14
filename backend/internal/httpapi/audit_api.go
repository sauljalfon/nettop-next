package httpapi

import (
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"time"

	"nettop.local/backend/internal/persistence"
)

// auditKinds are audit_log.kind's values (migration 015).
var auditKinds = []string{"fix", "approval", "record", "network", "model", "user"}

func (s *server) auditRoutes() {
	s.handle("GET /api/audit", admin, func(w http.ResponseWriter, r *http.Request) {
		query := r.URL.Query()
		q := persistence.AuditQuery{Who: query.Get("who"), Kind: query.Get("kind"), Q: query.Get("q"), Limit: persistence.DefaultAuditLimit}
		if q.Kind != "" && !slices.Contains(auditKinds, q.Kind) {
			problem(w, 400, "kind must be one of fix, approval, record, network, model, user")
			return
		}
		if v := query.Get("since"); v != "" {
			since, err := time.Parse(time.RFC3339, v)
			if err != nil {
				problem(w, 400, "since must be a date-time (RFC 3339)")
				return
			}
			q.Since = &since
		}
		if v := query.Get("before"); v != "" {
			before, err := strconv.ParseInt(v, 10, 64)
			if err != nil || before < 1 {
				problem(w, 400, "before must be a positive entry id")
				return
			}
			q.Before = before
		}
		if v := query.Get("limit"); v != "" {
			limit, err := strconv.Atoi(v)
			if err != nil || limit < 1 || limit > persistence.MaxAuditLimit {
				problem(w, 400, fmt.Sprintf("limit must be 1–%d", persistence.MaxAuditLimit))
				return
			}
			q.Limit = limit
		}
		page, err := s.accounts.Audit(r.Context(), q)
		if err != nil {
			accountError(w, err)
			return
		}
		respond(w, 200, page)
	})
}
