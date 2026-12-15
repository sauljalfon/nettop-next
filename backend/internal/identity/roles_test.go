package identity

import "testing"

func TestCanFollowsTheRoleMatrix(t *testing.T) {
	want := map[Role]map[Ability]bool{
		Viewer:  {AbilityPlan: false, AbilityFix: false, AbilityRecord: false, AbilityAdmin: false},
		Planner: {AbilityPlan: true, AbilityFix: true, AbilityRecord: false, AbilityAdmin: false},
		Editor:  {AbilityPlan: true, AbilityFix: true, AbilityRecord: true, AbilityAdmin: false},
		Admin:   {AbilityPlan: true, AbilityFix: true, AbilityRecord: true, AbilityAdmin: true},
	}
	for role, abilities := range want {
		count := 0
		for ability, ok := range abilities {
			if Can(role, ability) != ok {
				t.Errorf("Can(%s, %s) = %v, want %v", role, ability, !ok, ok)
			}
			if ok {
				count++
			}
		}
		if got := Abilities(role); len(got) != count {
			t.Errorf("Abilities(%s) = %v, want %d abilities", role, got, count)
		}
	}
	if Can(Role("owner"), AbilityPlan) {
		t.Error("an unknown role can do nothing")
	}
	if got := Abilities(Viewer); got == nil || len(got) != 0 {
		t.Errorf("a Viewer's abilities are an empty list, not nil: %#v", got)
	}
}

func TestAtLeastOrdersTheRoles(t *testing.T) {
	order := []Role{Viewer, Planner, Editor, Admin}
	for i, a := range order {
		for j, b := range order {
			if got := a.AtLeast(b); got != (i >= j) {
				t.Errorf("%s.AtLeast(%s) = %v", a, b, got)
			}
		}
	}
	if Role("").AtLeast(Viewer) || Admin.AtLeast(Role("root")) {
		t.Error("unknown roles are never at least anything, nor reached")
	}
}

func TestParseRoleAndLabel(t *testing.T) {
	for s, want := range map[string]Role{"viewer": Viewer, "planner": Planner, "editor": Editor, "admin": Admin} {
		got, err := ParseRole(s)
		if err != nil || got != want {
			t.Errorf("ParseRole(%q) = %v, %v", s, got, err)
		}
	}
	for _, s := range []string{"", "Admin", "root"} {
		if _, err := ParseRole(s); err == nil {
			t.Errorf("ParseRole(%q) must fail", s)
		}
	}
	if Editor.Label() != "Editor" || Viewer.Label() != "Viewer" {
		t.Errorf("labels: %q %q", Editor.Label(), Viewer.Label())
	}
}
