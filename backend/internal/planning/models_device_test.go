package planning_test

import (
	"errors"
	"strings"
	"testing"

	"nettop.local/backend/internal/planning"
	"nettop.local/backend/internal/topology"
)

func TestValidateModelDeviceTypeDefaultsToSwitch(t *testing.T) {
	m := goodModel()
	if err := planning.ValidateSwitchModel(&m); err != nil {
		t.Fatal(err)
	}
	if m.DeviceType != "switch" || m.DeviceText != "" {
		t.Fatalf("got %q %q", m.DeviceType, m.DeviceText)
	}
}

func TestValidateModelAcceptsEachType(t *testing.T) {
	for _, typ := range []string{"switch", "router", "firewall", "server"} {
		m := goodModel()
		m.DeviceType = typ
		if err := planning.ValidateSwitchModel(&m); err != nil {
			t.Fatalf("%s: %v", typ, err)
		}
	}
	m := goodModel()
	m.DeviceType, m.DeviceText = "other", "  Wireless controller "
	if err := planning.ValidateSwitchModel(&m); err != nil {
		t.Fatal(err)
	}
	if m.DeviceText != "Wireless controller" {
		t.Fatalf("text must be trimmed: %q", m.DeviceText)
	}
}

func TestValidateModelRefusesBadTypeAndText(t *testing.T) {
	for _, c := range []struct {
		label string
		edit  func(*planning.SwitchModel)
		want  string
	}{
		{"unknown type", func(m *planning.SwitchModel) { m.DeviceType = "toaster" }, `C9300-48P: a model is a switch, router, firewall, server or other device, not "toaster"`},
		{"lancast has no models", func(m *planning.SwitchModel) { m.DeviceType = "lancast" }, `C9300-48P: a model is a switch, router, firewall, server or other device, not "lancast"`},
		{"other without text", func(m *planning.SwitchModel) { m.DeviceType = "other" }, "C9300-48P: say what it is (1–100 characters)"},
		{"other with blank text", func(m *planning.SwitchModel) { m.DeviceType, m.DeviceText = "other", "   " }, "C9300-48P: say what it is (1–100 characters)"},
		{"other with 101 characters", func(m *planning.SwitchModel) { m.DeviceType, m.DeviceText = "other", strings.Repeat("é", 101) }, "C9300-48P: say what it is (1–100 characters)"},
		{"text on a router", func(m *planning.SwitchModel) { m.DeviceType, m.DeviceText = "router", "x" }, "C9300-48P: what it is is only for an Other device"},
	} {
		t.Run(c.label, func(t *testing.T) {
			m := goodModel()
			c.edit(&m)
			err := planning.ValidateSwitchModel(&m)
			if !errors.Is(err, topology.ErrInvalidInput) || err.Error() != c.want {
				t.Fatalf("got %v, want invalid input %q", err, c.want)
			}
		})
	}
}
