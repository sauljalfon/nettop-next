package identity

import (
	"errors"
	"fmt"
	"unicode/utf8"

	"golang.org/x/crypto/bcrypt"
)

// Cost is the bcrypt cost of every stored password.
const Cost = 12

// MinPasswordChars is the fewest characters (not bytes) a password has.
const MinPasswordChars = 12

// MaxPasswordBytes is bcrypt's limit in UTF-8 bytes; longer is refused, never truncated.
const MaxPasswordBytes = 72

var (
	ErrPasswordShort = errors.New("password too short")
	ErrPasswordLong  = errors.New("password longer than 72 bytes")
)

// PasswordShortError carries how many characters the refused password had.
// errors.Is(err, ErrPasswordShort) holds for it.
type PasswordShortError struct{ Count int }

func (e *PasswordShortError) Error() string {
	return fmt.Sprintf("password of %d characters: at least %d", e.Count, MinPasswordChars)
}

func (e *PasswordShortError) Unwrap() error { return ErrPasswordShort }

// CheckPassword applies the length rules: at least 12 characters and at most
// 72 bytes in UTF-8.
func CheckPassword(pw string) error {
	if len(pw) > MaxPasswordBytes {
		return ErrPasswordLong
	}
	if n := utf8.RuneCountInString(pw); n < MinPasswordChars {
		return &PasswordShortError{Count: n}
	}
	return nil
}

// HashPassword checks pw and returns its bcrypt hash at Cost.
func HashPassword(pw string) (string, error) {
	if err := CheckPassword(pw); err != nil {
		return "", err
	}
	h, err := bcrypt.GenerateFromPassword([]byte(pw), Cost)
	if err != nil {
		return "", err
	}
	return string(h), nil
}

// comparisons bounds the bcrypt comparisons running at once in this process,
// so a burst of sign-ins cannot starve the API.
var comparisons = make(chan struct{}, 4)

// compare runs one bcrypt comparison. bcrypt itself only reads the first 72
// bytes, so a longer password still runs the comparison (the same time) but
// never matches: nothing is silently truncated.
func compare(hash, pw string) bool {
	comparisons <- struct{}{}
	defer func() { <-comparisons }()
	ok := bcrypt.CompareHashAndPassword([]byte(hash), []byte(pw)) == nil
	return ok && len(pw) <= MaxPasswordBytes
}

// VerifyPassword tells whether pw matches the stored hash. A broken hash never matches.
func VerifyPassword(hash, pw string) bool { return compare(hash, pw) }

// dummyHash is a cost-12 hash of a random password nobody knows.
const dummyHash = "$2a$12$UNuKlYrLrAEd98ppEAiPhutF2gCD4Zz0X6uXIcwengHDbmUNWK.be"

// DummyVerify runs one comparison for an unknown username, so the answer takes
// the same time as for a known one. Its result is meaningless.
func DummyVerify(pw string) { compare(dummyHash, pw) }
