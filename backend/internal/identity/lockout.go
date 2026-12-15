package identity

import (
	"slices"
	"time"
)

// Lockout is the sign-in lockout rule (D63): Failures wrong passwords for one
// username within Window refuse that username for Wait after the last of them.
type Lockout struct {
	Failures int
	Window   time.Duration
	Wait     time.Duration
}

// DefaultLockout: 5 wrong passwords within 15 minutes lock for 15 minutes.
var DefaultLockout = Lockout{Failures: 5, Window: 15 * time.Minute, Wait: 15 * time.Minute}

// Locked tells whether the username is refused at now, given its recorded
// failures (in any order), and until when. A failure that is the Failures-th
// within a Window ending at it locks until it + Wait; the latest such time
// wins. The caller must load the failures since now − (Window + Wait), or an
// older failure that completes a lock still running is missed.
func (l Lockout) Locked(failures []time.Time, now time.Time) (bool, time.Time) {
	if l.Failures < 1 {
		return false, time.Time{}
	}
	fs := slices.Clone(failures)
	slices.SortFunc(fs, func(a, b time.Time) int { return a.Compare(b) })
	var until time.Time
	for i := l.Failures - 1; i < len(fs); i++ {
		if fs[i].Sub(fs[i-l.Failures+1]) < l.Window {
			if u := fs[i].Add(l.Wait); u.After(until) {
				until = u
			}
		}
	}
	if until.IsZero() || !now.Before(until) {
		return false, time.Time{}
	}
	return true, until
}
