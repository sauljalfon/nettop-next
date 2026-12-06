package topology

import (
	"fmt"
	"regexp"
	"strings"
)

// TodaysNetworkColors are the colours the first six networks always had (the
// old frontend palette). Migration 012 and the seed give the network at
// position i (creation order) TodaysNetworkColors[i mod 6].
var TodaysNetworkColors = [6]string{"#2f6fdb", "#9a4fc7", "#c2542d", "#3a8f3a", "#c0306b", "#6b7a1f"}

// DefaultNetworkColors are offered to a network created without a colour.
var DefaultNetworkColors = [12]string{
	"#2f6fdb", "#288520", "#c33e94", "#7f5bdd", "#017ab0", "#a252b9",
	"#67b4f4", "#86bd52", "#f38fb7", "#c39def", "#373ba7", "#85204a",
}

var colorPattern = regexp.MustCompile(`^#[0-9a-fA-F]{6}$`)

// NetworkColor returns s lowercased, or ErrInvalidInput.
func NetworkColor(s string) (string, error) {
	if !colorPattern.MatchString(s) {
		return "", fmt.Errorf("%w: a colour must be # and six hex digits, like #2f6fdb", ErrInvalidInput)
	}
	return strings.ToLower(s), nil
}

// NextNetworkColor is the first default no network uses; when all twelve are
// used, the default at len(existing) mod 12.
func NextNetworkColor(existing []Network) string {
	used := map[string]bool{}
	for _, n := range existing {
		used[strings.ToLower(n.Color)] = true
	}
	for _, c := range DefaultNetworkColors {
		if !used[c] {
			return c
		}
	}
	return DefaultNetworkColors[len(existing)%len(DefaultNetworkColors)]
}
