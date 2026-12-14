package httpapi

import (
	"net/http"
	"strings"
	"time"

	"nettop.local/backend/internal/identity"
	"nettop.local/backend/internal/persistence"
)

// userBody is a User as GET /api/users lists it.
type userBody struct {
	ID           string        `json:"id"`
	Username     string        `json:"username"`
	DisplayName  string        `json:"displayName"`
	Role         identity.Role `json:"role"`
	Active       bool          `json:"active"`
	LastSignInAt *time.Time    `json:"lastSignInAt,omitempty"`
	CreatedAt    time.Time     `json:"createdAt"`
}

func newUserBody(u persistence.UserInfo) userBody {
	return userBody{ID: u.ID, Username: u.Username, DisplayName: u.DisplayName, Role: u.Role, Active: u.Active, LastSignInAt: u.LastSignInAt, CreatedAt: u.CreatedAt}
}

// parseRole reads a posted role; anything but the four names is 422.
func parseRole(w http.ResponseWriter, s string) (identity.Role, bool) {
	role, err := identity.ParseRole(s)
	if err != nil {
		accountError(w, persistence.ErrRoleInvalid)
		return "", false
	}
	return role, true
}

func (s *server) usersRoutes() {
	s.handle("GET /api/users", admin, func(w http.ResponseWriter, r *http.Request) {
		users, err := s.accounts.Users(r.Context())
		if err != nil {
			accountError(w, err)
			return
		}
		out := make([]userBody, 0, len(users))
		for _, u := range users {
			out = append(out, newUserBody(u))
		}
		respond(w, 200, out)
	})
	s.handle("POST /api/users", admin, func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			Username    string `json:"username"`
			DisplayName string `json:"displayName"`
			Role        string `json:"role"`
			Password    string `json:"password"`
		}
		if !decode(w, r, &input) {
			return
		}
		if strings.TrimSpace(input.Username) == "" {
			accountError(w, identity.ErrNameRequired)
			return
		}
		role, ok := parseRole(w, input.Role)
		if !ok {
			return
		}
		created, err := s.accounts.CreateUser(r.Context(), persistence.NewUser{Username: input.Username, DisplayName: input.DisplayName, Role: role, Password: input.Password})
		if err != nil {
			accountError(w, err)
			return
		}
		respond(w, 201, newUserBody(created))
	})
	s.handle("PATCH /api/users/{id}", admin, func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			DisplayName *string `json:"displayName"`
			Role        *string `json:"role"`
			Active      *bool   `json:"active"`
		}
		if !decode(w, r, &input) {
			return
		}
		change := persistence.UserChange{DisplayName: input.DisplayName, Active: input.Active}
		if input.Role != nil {
			role, ok := parseRole(w, *input.Role)
			if !ok {
				return
			}
			change.Role = &role
		}
		updated, err := s.accounts.UpdateUser(r.Context(), r.PathValue("id"), change)
		if err != nil {
			accountError(w, err)
			return
		}
		respond(w, 200, newUserBody(updated))
	})
	s.handle("POST /api/users/{id}/password", admin, func(w http.ResponseWriter, r *http.Request) {
		var input struct {
			Password string `json:"password"`
		}
		if !decode(w, r, &input) {
			return
		}
		if err := s.accounts.ResetPassword(r.Context(), r.PathValue("id"), input.Password); err != nil {
			accountError(w, err)
			return
		}
		w.WriteHeader(204)
	})
}
