package identity

import (
	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"testing"
)

func TestNewTokenIsRandomAndOnlyItsHashIsKept(t *testing.T) {
	a, hashA := NewToken()
	b, _ := NewToken()
	if a == b {
		t.Fatal("two tokens must differ")
	}
	raw, err := base64.RawURLEncoding.DecodeString(a)
	if err != nil || len(raw) != 32 {
		t.Fatalf("a token is 32 random bytes in base64url: %d, %v", len(raw), err)
	}
	sum := sha256.Sum256([]byte(a))
	if !bytes.Equal(hashA, sum[:]) || !bytes.Equal(HashToken(a), hashA) {
		t.Fatal("the hash is the token's SHA-256")
	}
}
