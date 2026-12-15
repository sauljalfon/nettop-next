package identity

import (
	"errors"
	"fmt"
)

var ErrSettingsInvalid = errors.New("invalid settings")

// Settings are an account's own settings (D56 amended by D60), stored in
// users.settings. A nil field is not set and keeps the app's default.
type Settings struct {
	Theme     *string `json:"theme,omitempty"`
	Language  *string `json:"language,omitempty"`
	Numbering *string `json:"numbering,omitempty"`
}

var allowed = []struct {
	name   string
	get    func(Settings) *string
	values []string
}{
	{"theme", func(s Settings) *string { return s.Theme }, []string{"light", "dark", "auto"}},
	{"language", func(s Settings) *string { return s.Language }, []string{"en", "he"}},
	{"numbering", func(s Settings) *string { return s.Numbering }, []string{"pairs", "pigtails"}},
}

// Validate refuses a set field whose value is not one of its own.
func (s Settings) Validate() error {
	for _, a := range allowed {
		v := a.get(s)
		if v == nil {
			continue
		}
		ok := false
		for _, w := range a.values {
			ok = ok || *v == w
		}
		if !ok {
			return fmt.Errorf("%w: %s %q", ErrSettingsInvalid, a.name, *v)
		}
	}
	return nil
}

// Merge returns s with every field that next sets replaced; s is unchanged.
func (s Settings) Merge(next Settings) Settings {
	if next.Theme != nil {
		s.Theme = next.Theme
	}
	if next.Language != nil {
		s.Language = next.Language
	}
	if next.Numbering != nil {
		s.Numbering = next.Numbering
	}
	return s
}
