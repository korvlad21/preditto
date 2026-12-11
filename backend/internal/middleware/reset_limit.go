package middleware

import (
	"net/http"
	"strconv"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"preditto/internal/response"
)

// Shared across the three recovery routes. The bounded map expires as a unit.
// Use the TCP peer; forwarded IP headers must not bypass the limit.
func PasswordResetLimit() gin.HandlerFunc {
	var mu sync.Mutex
	counts := make(map[string]int)
	end := time.Now().Add(time.Minute)
	return func(c *gin.Context) {
		ip := c.RemoteIP()
		mu.Lock()
		now := time.Now()
		if !now.Before(end) {
			clear(counts)
			end = now.Add(time.Minute)
		}
		count := counts[ip]
		allowed := count < 30 && (count != 0 || len(counts) < 4096)
		if allowed {
			counts[ip]++
		}
		retry := int(end.Sub(now)/time.Second) + 1
		mu.Unlock()
		if !allowed {
			c.Header("Retry-After", strconv.Itoa(retry))
			response.AbortError(c, http.StatusTooManyRequests, response.TooManyRequests)
		}
	}
}
