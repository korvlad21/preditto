package router_test

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"

	"preditto/internal/handler"
	"preditto/internal/router"
)

func TestRegisterAuthRoutes(t *testing.T) {
	gin.SetMode(gin.TestMode)
	engine := router.New()
	router.RegisterAuthRoutes(engine.Group("/api"), handler.NewAuthHandler(nil), nil)

	var got []string
	for _, route := range engine.Routes() {
		got = append(got, route.Method+" "+route.Path)
	}
	sort.Strings(got)
	want := []string{
		"POST /api/auth/login",
		"POST /api/auth/logout",
		"POST /api/auth/password-reset/confirm",
		"POST /api/auth/password-reset/request",
		"POST /api/auth/password-reset/verify",
		"POST /api/auth/refresh",
		"POST /api/auth/register",
	}
	if strings.Join(got, "\n") != strings.Join(want, "\n") {
		t.Fatalf("auth routes = %v, want %v", got, want)
	}

	for _, path := range []string{"login", "logout", "refresh", "register", "password-reset/request", "password-reset/verify", "password-reset/confirm"} {
		req := httptest.NewRequest(http.MethodPost, "/api/auth/"+path, strings.NewReader("{}"))
		req.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		engine.ServeHTTP(w, req)
		status, code := http.StatusBadRequest, "INVALID_REQUEST"
		if path == "register" {
			status, code = http.StatusUnauthorized, "UNAUTHORIZED"
		}
		if w.Code != status || w.Header().Get("Cache-Control") != "no-store" || w.Header().Get("Pragma") != "no-cache" {
			t.Fatalf("%s: status=%d, headers=%v", path, w.Code, w.Header())
		}
		if w.Body.String() != `{"success":false,"error":"`+code+`"}` {
			t.Fatalf("%s: body=%s", path, w.Body.String())
		}
	}
}

func TestPasswordResetLogsOmitCredentials(t *testing.T) {
	gin.SetMode(gin.TestMode)
	var logs bytes.Buffer
	previous := gin.DefaultWriter
	gin.DefaultWriter = &logs
	defer func() { gin.DefaultWriter = previous }()
	engine := router.New()
	router.RegisterAuthRoutes(engine.Group("/api"), handler.NewAuthHandler(nil), nil)
	req := httptest.NewRequest(http.MethodPost, "/api/auth/password-reset/confirm?code=fixture-query-code",
		strings.NewReader(`{"password":"fixture-body-password","reset_token_hash":"fixture-body-token"}`))
	w := httptest.NewRecorder()
	engine.ServeHTTP(w, req)
	if w.Code != http.StatusBadRequest || !strings.Contains(logs.String(), "/api/auth/password-reset/confirm") || strings.Contains(logs.String(), "fixture-") {
		t.Fatal("recovery log must contain the route and omit submitted credentials")
	}
}
