// Package auth checks the sign-in tokens issued by the Node API and bcrypt passwords.
// The Go API never issues tokens: signing in is owned by the Node API (POST /api/auth/login).
package auth

import (
	"errors"

	"github.com/golang-jwt/jwt/v5"
)

// Must match server/src/services/tokenService.js.
const (
	Issuer   = "ofc-api"
	Audience = "ofc-client"
)

// Claims are the fields the Node API puts in a token: sub (user id), role and ver
// (the account's token_version; raising it signs out every existing session).
// A token without ver counts as version 0, as in the Node API.
type Claims struct {
	Role string `json:"role"`
	Ver  int    `json:"ver"`
	jwt.RegisteredClaims
}

var ErrInvalidToken = errors.New("invalid or expired token")

// Verifier checks tokens with the secret shared with the Node API.
type Verifier struct {
	secret []byte
	parser *jwt.Parser
}

func NewVerifier(secret string) *Verifier {
	return &Verifier{
		secret: []byte(secret),
		// Only HS256 is accepted, so a token cannot choose a weaker or different algorithm.
		parser: jwt.NewParser(
			jwt.WithValidMethods([]string{"HS256"}),
			jwt.WithIssuer(Issuer),
			jwt.WithAudience(Audience),
			jwt.WithExpirationRequired(),
		),
	}
}

// Verify returns the claims of a valid token, or ErrInvalidToken.
func (v *Verifier) Verify(token string) (*Claims, error) {
	claims := &Claims{}
	parsed, err := v.parser.ParseWithClaims(token, claims, func(*jwt.Token) (any, error) { return v.secret, nil })
	if err != nil || !parsed.Valid || claims.Subject == "" {
		return nil, ErrInvalidToken
	}
	return claims, nil
}
