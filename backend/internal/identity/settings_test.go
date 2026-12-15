package identity

import (
	"encoding/json"
	"errors"
	"testing"
)

func ptr(s string) *string { return &s }

func TestSettingsValidate(t *testing.T) {
	var bad Settings
	if err := json.Unmarshal([]byte(`{"theme":"blue"}`), &bad); err != nil {
		t.Fatal(err)
	}
	if err := bad.Validate(); !errors.Is(err, ErrSettingsInvalid) {
		t.Errorf("theme blue: %v", err)
	}
	for _, s := range []Settings{{Language: ptr("fr")}, {Numbering: ptr("odd")}} {
		if err := s.Validate(); !errors.Is(err, ErrSettingsInvalid) {
			t.Errorf("%+v: %v", s, err)
		}
	}
	good := Settings{Theme: ptr("auto"), Language: ptr("he"), Numbering: ptr("pigtails")}
	if err := good.Validate(); err != nil {
		t.Error(err)
	}
	if err := (Settings{}).Validate(); err != nil {
		t.Error(err)
	}
	if b, _ := json.Marshal(Settings{}); string(b) != "{}" {
		t.Errorf("empty settings marshal to {}: %s", b)
	}
}

func TestSettingsMerge(t *testing.T) {
	base := Settings{Theme: ptr("dark"), Language: ptr("en")}
	got := base.Merge(Settings{Language: ptr("he"), Numbering: ptr("pairs")})
	if *got.Theme != "dark" || *got.Language != "he" || *got.Numbering != "pairs" {
		t.Errorf("merge: %+v", got)
	}
	if *base.Language != "en" {
		t.Error("merge must not change the receiver")
	}
}
