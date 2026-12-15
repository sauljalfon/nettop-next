package identity

import (
	"errors"
	"regexp"
	"strings"
	"unicode/utf8"
)

// MaxDisplayName is the most characters a display name has.
const MaxDisplayName = 100

var (
	ErrUsernameInvalid = errors.New("a username is 3–64 characters: letters a–z, digits, dots, dashes and underscores")
	ErrNameRequired    = errors.New("a display name is required")
	ErrDisplayNameLong = errors.New("a display name is at most 100 characters")
)

// usernamePattern is the same as users.username's check in migration 015.
var usernamePattern = regexp.MustCompile(`^[a-z0-9._-]{3,64}$`)

// NormalizeUsername trims and lower-cases s and checks the pattern. Usernames
// are stored in this form.
func NormalizeUsername(s string) (string, error) {
	t := strings.TrimSpace(s)
	for i := 0; i < len(t); i++ { // ASCII only, before lower-casing: ToLower folds e.g. the Kelvin sign to "k"
		if t[i] >= utf8.RuneSelf {
			return "", ErrUsernameInvalid
		}
	}
	u := strings.ToLower(t)
	if !usernamePattern.MatchString(u) {
		return "", ErrUsernameInvalid
	}
	return u, nil
}

// CheckDisplayName trims s and checks it has 1–100 characters.
func CheckDisplayName(s string) (string, error) {
	n := strings.TrimSpace(s)
	switch c := utf8.RuneCountInString(n); {
	case c == 0:
		return "", ErrNameRequired
	case c > MaxDisplayName:
		return "", ErrDisplayNameLong
	}
	return n, nil
}
