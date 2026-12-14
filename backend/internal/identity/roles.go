// Package identity holds the pure rules of accounts (M7, D60/D63): roles and
// what each may do, passwords, usernames, session tokens, the sign-in lockout,
// settings per account, and the actor a request carries in its context. It
// has no storage and no HTTP.
package identity

import "fmt"

// Role is an account's role, stored as its lower-case name. Each role has
// everything the one before it has: Viewer, Planner, Editor, Admin.
type Role string

const (
	Viewer  Role = "viewer"
	Planner Role = "planner"
	Editor  Role = "editor"
	Admin   Role = "admin"
)

// rank orders the roles; an unknown role has none.
func (r Role) rank() int {
	switch r {
	case Viewer:
		return 1
	case Planner:
		return 2
	case Editor:
		return 3
	case Admin:
		return 4
	}
	return 0
}

// ParseRole reads a stored or posted role; anything but the four names fails.
func ParseRole(s string) (Role, error) {
	if r := Role(s); r.rank() > 0 {
		return r, nil
	}
	return "", fmt.Errorf("unknown role %q", s)
}

// AtLeast tells whether r has everything other has. Unknown roles never do,
// and are never reached.
func (r Role) AtLeast(other Role) bool {
	return r.rank() > 0 && other.rank() > 0 && r.rank() >= other.rank()
}

// Label is the role's English name, for messages and logs only.
func (r Role) Label() string {
	switch r {
	case Viewer:
		return "Viewer"
	case Planner:
		return "Planner"
	case Editor:
		return "Editor"
	case Admin:
		return "Admin"
	}
	return string(r)
}

// Ability is one thing beyond reading that a role may do (the role matrix).
type Ability string

const (
	// AbilityPlan: create, change and delete drafts, request approval of one's
	// own, save the site screen's node positions.
	AbilityPlan Ability = "plan"
	// AbilityFix: direct fixes of installed names and details.
	AbilityFix Ability = "fix"
	// AbilityRecord: record a requested draft or one's own, send one back.
	AbilityRecord Ability = "record"
	// AbilityAdmin: users, the audit trail, networks and device models.
	AbilityAdmin Ability = "admin"
)

// needs is the least role each ability needs.
var needs = []struct {
	ability Ability
	role    Role
}{
	{AbilityPlan, Planner},
	{AbilityFix, Planner},
	{AbilityRecord, Editor},
	{AbilityAdmin, Admin},
}

// Can tells whether role r has the ability.
func Can(r Role, a Ability) bool {
	for _, n := range needs {
		if n.ability == a {
			return r.AtLeast(n.role)
		}
	}
	return false
}

// Abilities lists what r can do, in a fixed order; never nil (a Viewer's is empty).
func Abilities(r Role) []Ability {
	out := []Ability{}
	for _, n := range needs {
		if r.AtLeast(n.role) {
			out = append(out, n.ability)
		}
	}
	return out
}
