package identity

import (
	"errors"
	"strings"
	"testing"
)

func TestNormalizeUsername(t *testing.T) {
	got, err := NormalizeUsername(" Ruth.K ")
	if err != nil || got != "ruth.k" {
		t.Fatalf("got %q, %v", got, err)
	}
	if got, err := NormalizeUsername("a_b-c.9"); err != nil || got != "a_b-c.9" {
		t.Fatalf("got %q, %v", got, err)
	}
	for _, s := range []string{"ab", "a b", "רות", "", strings.Repeat("a", 65), "ruth@k", "ruth.\u212a", "\u212aatz"} {
		if _, err := NormalizeUsername(s); !errors.Is(err, ErrUsernameInvalid) {
			t.Errorf("NormalizeUsername(%q) = %v, want ErrUsernameInvalid", s, err)
		}
	}
	if _, err := NormalizeUsername(strings.Repeat("a", 64)); err != nil {
		t.Errorf("64 characters: %v", err)
	}
}

func TestCheckDisplayName(t *testing.T) {
	if got, err := CheckDisplayName("  Ruth Katz "); err != nil || got != "Ruth Katz" {
		t.Fatalf("got %q, %v", got, err)
	}
	if got, err := CheckDisplayName(strings.Repeat("ר", 100)); err != nil || got == "" {
		t.Fatalf("100 Hebrew letters: %v", err)
	}
	if _, err := CheckDisplayName("   "); !errors.Is(err, ErrNameRequired) {
		t.Errorf("blank: %v", err)
	}
	if _, err := CheckDisplayName(strings.Repeat("a", 101)); !errors.Is(err, ErrDisplayNameLong) {
		t.Errorf("101 characters: %v", err)
	}
}
