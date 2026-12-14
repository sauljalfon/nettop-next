package main

import "errors"

// environment checks APP_ENV: the API refuses to start unless it is dev, test
// or prod, so a deployment can never run unlabeled.
func environment(value string) (string, error) {
	switch value {
	case "dev", "test", "prod":
		return value, nil
	}
	return "", errors.New("APP_ENV must be dev, test or prod")
}

// secureCookie decides the session cookie's Secure flag (and so its __Host-
// name): always in prod, and in any environment that says it serves TLS
// (TLS_NOTE). The compose test server (APP_ENV=test, no TLS_NOTE) stays
// signable over plain HTTP until Task 9 adds HTTPS.
func secureCookie(env, tlsNote string) bool {
	return env == "prod" || tlsNote != ""
}
