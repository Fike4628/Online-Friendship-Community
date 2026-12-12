// Package apierr writes errors in the same JSON shape as the Node API:
// {"message": "...", "code": "..."} so the client handles both APIs the same way.
package apierr

import "github.com/gin-gonic/gin"

type Body struct {
	Message string            `json:"message"`
	Code    string            `json:"code,omitempty"`
	Errors  map[string]string `json:"errors,omitempty"`
}

// Abort stops the request and writes the error.
func Abort(c *gin.Context, status int, code, message string) {
	c.AbortWithStatusJSON(status, Body{Message: message, Code: code})
}

// Messages shared with the Node API (server/src/middleware/auth.js).
const (
	MsgUnauthenticated = "Your session has expired. Please sign in again."
	MsgSuspended       = "This account is suspended. Contact support for help."
	MsgForbidden       = "You do not have permission to do this."
	MsgWrongStatus     = "This action is not available for your account right now."
	MsgInternal        = "Something went wrong on our side. Please try again."
)
