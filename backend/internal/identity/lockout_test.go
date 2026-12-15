package identity

import (
	"testing"
	"time"
)

func TestLockout(t *testing.T) {
	l := DefaultLockout
	if l.Failures != 5 || l.Window != 15*time.Minute || l.Wait != 15*time.Minute {
		t.Fatalf("lockout: %+v", l)
	}
	now := time.Date(2026, 12, 14, 12, 0, 0, 0, time.UTC)
	ago := func(m int) time.Time { return now.Add(-time.Duration(m) * time.Minute) }

	if locked, _ := l.Locked([]time.Time{ago(1), ago(2), ago(3), ago(4)}, now); locked {
		t.Error("4 failures do not lock")
	}
	locked, until := l.Locked([]time.Time{ago(10), ago(2), ago(8), ago(4), ago(6)}, now)
	if !locked || !until.Equal(ago(2).Add(15*time.Minute)) {
		t.Errorf("5 failures lock until 15 minutes after the last: %v %v", locked, until)
	}
	if locked, _ := l.Locked([]time.Time{ago(18), ago(2), ago(8), ago(4), ago(6)}, now); locked { // 16 minutes from the oldest to the last
		t.Error("5 failures with the oldest outside the window do not lock")
	}
	if locked, _ := l.Locked(nil, now); locked {
		t.Error("no failures, no lock")
	}
	// Spread out: failures 14, 11, 8, 5 and 2 minutes ago lock until 15 minutes
	// after the 5th, also once the oldest has left the window.
	spread := []time.Time{ago(14), ago(11), ago(8), ago(5), ago(2)}
	for _, later := range []int{0, 1, 12} {
		at := now.Add(time.Duration(later) * time.Minute)
		if locked, until := l.Locked(spread, at); !locked || !until.Equal(ago(2).Add(15*time.Minute)) {
			t.Errorf("%d minutes later: %v %v", later, locked, until)
		}
	}
	if locked, _ := l.Locked(spread, ago(2).Add(15*time.Minute)); locked {
		t.Error("the spread-out lock ends exactly 15 minutes after the 5th failure")
	}
	// Exactly 15 minutes after the last failure, the lock has ended.
	if locked, _ := l.Locked([]time.Time{ago(15), ago(15), ago(15), ago(15), ago(15)}, now); locked {
		t.Error("the lock ends 15 minutes after the last failure")
	}
}
