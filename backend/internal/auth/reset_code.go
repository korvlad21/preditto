package auth

import (
	"crypto/hmac"
	"crypto/sha256"
	"fmt"
)

// Separate recovery-code MACs from JWT signatures using a domain-specific key.
func (m *TokenManager) ResetCodeMAC(userID int64, email, code string) []byte {
	derive := hmac.New(sha256.New, []byte(m.cfg.RefreshSecret))
	derive.Write([]byte("preditto/password-reset/code/v1"))
	mac := hmac.New(sha256.New, derive.Sum(nil))
	fmt.Fprintf(mac, "%d\x00%s\x00%s", userID, email, code)
	return mac.Sum(nil)
}
