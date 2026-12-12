package auth

import (
	"encoding/json"
	"os"
	"strings"
	"testing"
)

// node_fixtures.json was made with the Node API's own libraries (jsonwebtoken, bcryptjs)
// and the Node test secret, so these tests prove the two APIs agree.
type fixtures struct {
	Secret, Sub, Valid, NoVer, Expired, WrongSecret, WrongIssuer, WrongAudience, HS512, Password, BcryptHash string
}

func load(t *testing.T) fixtures {
	t.Helper()
	raw, err := os.ReadFile("testdata/node_fixtures.json")
	if err != nil {
		t.Fatal(err)
	}
	var f fixtures
	if err := json.Unmarshal(raw, &f); err != nil {
		t.Fatal(err)
	}
	return f
}

func TestVerifyAcceptsNodeToken(t *testing.T) {
	f := load(t)
	c, err := NewVerifier(f.Secret).Verify(f.Valid)
	if err != nil {
		t.Fatalf("valid Node token refused: %v", err)
	}
	if c.Subject != f.Sub || c.Role != "admin" || c.Ver != 3 {
		t.Fatalf("claims = %+v", c)
	}
}

func TestVerifyTokenWithoutVerIsVersionZero(t *testing.T) {
	f := load(t)
	c, err := NewVerifier(f.Secret).Verify(f.NoVer)
	if err != nil || c.Ver != 0 {
		t.Fatalf("claims = %+v, err = %v", c, err)
	}
}

func TestVerifyRefusesBadTokens(t *testing.T) {
	f := load(t)
	v := NewVerifier(f.Secret)
	cases := map[string]string{
		"expired":        f.Expired,
		"wrong secret":   f.WrongSecret,
		"wrong issuer":   f.WrongIssuer,
		"wrong audience": f.WrongAudience,
		"HS512":          f.HS512,
		"garbage":        "not.a.token",
		"empty":          "",
		"alg none":       noneToken(f.Valid),
	}
	for name, tok := range cases {
		if _, err := v.Verify(tok); err == nil {
			t.Errorf("%s: token accepted", name)
		}
	}
}

// noneToken rewrites the header of a real token to {"alg":"none"} and drops the signature.
func noneToken(tok string) string {
	parts := strings.Split(tok, ".")
	return "eyJhbGciOiJub25lIiwidHlwIjoiSldUIn0." + parts[1] + "."
}

func TestPasswordsFromNodeAreAccepted(t *testing.T) {
	f := load(t)
	if !CheckPassword(f.BcryptHash, f.Password) {
		t.Fatal("bcryptjs hash from the Node API not accepted")
	}
	if CheckPassword(f.BcryptHash, f.Password+"x") {
		t.Fatal("wrong password accepted")
	}
}

func TestHashPassword(t *testing.T) {
	h, err := HashPassword("Friends2026")
	if err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(h, "$2a$12$") || !CheckPassword(h, "Friends2026") {
		t.Fatalf("hash %q", h)
	}
	if _, err := HashPassword(strings.Repeat("a", 73)); err != ErrPasswordTooLong {
		t.Fatalf("73-byte password: err = %v", err)
	}
}
