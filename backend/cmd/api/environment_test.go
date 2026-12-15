package main

import "testing"

// PR-04: the API refuses to start unless APP_ENV is dev, test or prod.
func TestPR04APPEnvMustBeDevTestOrProd(t *testing.T) {
	for _, ok := range []string{"dev", "test", "prod"} {
		got, err := environment(ok)
		if err != nil || got != ok {
			t.Errorf("environment(%q) = %q, %v; want it accepted", ok, got, err)
		}
	}
	for _, bad := range []string{"", "production", "Dev", "staging", " prod"} {
		_, err := environment(bad)
		if err == nil || err.Error() != "APP_ENV must be dev, test or prod" {
			t.Errorf("environment(%q) error = %v; want the APP_ENV message", bad, err)
		}
	}
}

func TestSecureCookieDecision(t *testing.T) {
	cases := []struct {
		env, tls string
		want     bool
	}{
		{"prod", "", true},
		{"test", "", false},
		{"test", "self-signed", true},
		{"dev", "", false},
	}
	for _, c := range cases {
		if got := secureCookie(c.env, c.tls); got != c.want {
			t.Errorf("secureCookie(%q, %q) = %v; want %v", c.env, c.tls, got, c.want)
		}
	}
}

// Guest viewer: only the exact "on" lets a request without a session read.
func TestGuestViewFromEnv(t *testing.T) {
	if !guestView("on") {
		t.Error(`guestView("on") = false`)
	}
	for _, off := range []string{"", "off", "ON", "yes", "true", " on"} {
		if guestView(off) {
			t.Errorf("guestView(%q) = true; want off", off)
		}
	}
}
