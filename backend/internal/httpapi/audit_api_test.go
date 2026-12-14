package httpapi

import (
	"strings"
	"testing"
	"time"
)

func TestAuditAPI(t *testing.T) {
	f := newFakeAccounts()
	h := testHandler(f, Options{})
	a := send(h, "GET", "/api/audit?who=user-pat&kind=fix&since=2026-12-07T00:00:00Z&q=edge&before=99&limit=50", "", "tok-admin", nil)
	want := `{"entries":[` +
		`{"id":42,"at":"2026-12-01T09:00:00Z","actor":{"id":"user-admin","displayName":"Ada Admin"},"kind":"user","action":"create","objectKind":"user","objectId":"user-viewer","objectLabel":"Val Viewer","details":{"role":"viewer"}},` +
		`{"id":41,"at":"2026-12-01T09:00:00Z","actor":null,"kind":"user","action":"create_admin","objectKind":"user","objectId":"user-admin","objectLabel":"Ada Admin","details":{"first":true}}` +
		`],"next":41,"matching":2,"total":7}`
	if a.Code != 200 || strings.TrimSpace(a.Raw) != want {
		t.Fatalf("%d\n%s\nwant\n%s", a.Code, a.Raw, want)
	}
	q := f.audit
	if q.Who != "user-pat" || q.Kind != "fix" || q.Since == nil || !q.Since.Equal(time.Date(2026, 12, 7, 0, 0, 0, 0, time.UTC)) || q.Q != "edge" || q.Before != 99 || q.Limit != 50 {
		t.Fatalf("query: %+v", q)
	}
	send(h, "GET", "/api/audit", "", "tok-admin", nil)
	if q := f.audit; q.Limit != 100 || q.Since != nil || q.Before != 0 {
		t.Fatalf("defaults: %+v", q)
	}
	for _, bad := range []string{"limit=0", "limit=501", "limit=x", "before=-1", "before=x", "since=yesterday", "kind=everything"} {
		if a := send(h, "GET", "/api/audit?"+bad, "", "tok-admin", nil); a.Code != 400 {
			t.Errorf("%s: %d %s", bad, a.Code, a.Raw)
		}
	}
	for _, kind := range []string{"fix", "approval", "record", "network", "model", "user"} {
		if a := send(h, "GET", "/api/audit?kind="+kind, "", "tok-admin", nil); a.Code != 200 {
			t.Errorf("%s: %d", kind, a.Code)
		}
	}
}
