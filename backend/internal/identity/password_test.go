package identity

import (
	"errors"
	"strings"
	"testing"

	"golang.org/x/crypto/bcrypt"
)

func TestCheckPasswordCountsCharactersAndBytes(t *testing.T) {
	err := CheckPassword(strings.Repeat("a", 11))
	var short *PasswordShortError
	if !errors.Is(err, ErrPasswordShort) || !errors.As(err, &short) || short.Count != 11 {
		t.Fatalf("11 characters: %v", err)
	}
	if err := CheckPassword(strings.Repeat("a", 12)); err != nil {
		t.Fatalf("12 characters: %v", err)
	}
	hebrew := strings.Repeat("ש", 12) // 24 bytes
	if err := CheckPassword(hebrew); err != nil {
		t.Fatalf("12 Hebrew letters: %v", err)
	}
	if err := CheckPassword(strings.Repeat("a", 72)); err != nil {
		t.Fatalf("72 bytes: %v", err)
	}
	if err := CheckPassword(strings.Repeat("a", 73)); !errors.Is(err, ErrPasswordLong) {
		t.Fatalf("73 bytes: %v", err)
	}
	if err := CheckPassword(strings.Repeat("ש", 37)); !errors.Is(err, ErrPasswordLong) { // 74 bytes, 37 characters
		t.Fatalf("37 Hebrew letters: %v", err)
	}
}

func TestHashAndVerify(t *testing.T) {
	pw := "correct horse battery"
	hash, err := HashPassword(pw)
	if err != nil {
		t.Fatal(err)
	}
	if cost, err := bcrypt.Cost([]byte(hash)); err != nil || cost != 12 || Cost != 12 {
		t.Fatalf("cost %d, %v", cost, err)
	}
	if !VerifyPassword(hash, pw) {
		t.Error("the right password must verify")
	}
	if VerifyPassword(hash, pw+"x") || VerifyPassword("not a hash", pw) {
		t.Error("a wrong password or a broken hash must not verify")
	}
	long := strings.Repeat("b", 72)
	longHash, err := HashPassword(long)
	if err != nil {
		t.Fatal(err)
	}
	if !VerifyPassword(longHash, long) || VerifyPassword(longHash, long+"x") || VerifyPassword(longHash, long+"EXTRA") {
		t.Error("a 72-byte password verifies only as itself: bcrypt must not truncate silently")
	}
	if _, err := HashPassword("short"); !errors.Is(err, ErrPasswordShort) {
		t.Errorf("hashing a short password: %v", err)
	}
	if _, err := HashPassword(strings.Repeat("a", 73)); !errors.Is(err, ErrPasswordLong) {
		t.Errorf("hashing a long password: %v", err)
	}
}

func TestDummyHashHasTheRealCost(t *testing.T) {
	if cost, err := bcrypt.Cost([]byte(dummyHash)); err != nil || cost != Cost {
		t.Fatalf("the dummy hash must cost the same as a real one: %d, %v", cost, err)
	}
	DummyVerify("anything at all") // never panics, always compares
}
