package httpapi

import (
	"bytes"
	"compress/gzip"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"nettop.local/backend/internal/scalefixture"
	"nettop.local/backend/internal/topology"
	"strconv"
	"strings"
	"testing"
)

type campus struct{ Repository }

func (campus) Snapshot(context.Context, string) (topology.Snapshot, error) {
	return scalefixture.Campus(), nil
}

func serve(h http.Handler, method, path, encoding string) *httptest.ResponseRecorder {
	r := httptest.NewRequest(method, path, nil)
	if encoding != "" {
		r.Header.Set("Accept-Encoding", encoding)
	}
	w := httptest.NewRecorder()
	h.ServeHTTP(w, r)
	return w
}

func gunzip(t *testing.T, body []byte) []byte {
	t.Helper()
	zr, err := gzip.NewReader(bytes.NewReader(body))
	if err != nil {
		t.Fatalf("not gzip: %v", err)
	}
	out, err := io.ReadAll(zr)
	if err != nil {
		t.Fatalf("bad gzip: %v", err)
	}
	return out
}

func TestGzipCompressesALargeJSONResponseWhenAsked(t *testing.T) {
	h := newTestServer(fixture{}, "dev")
	plain := serve(h, "GET", "/api/topology?context=installed", "")
	zipped := serve(h, "GET", "/api/topology?context=installed", "br, gzip;q=0.9")
	if zipped.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("Content-Encoding %q", zipped.Header().Get("Content-Encoding"))
	}
	if zipped.Header().Get("Content-Length") != "" {
		t.Fatal("Content-Length must be dropped")
	}
	if zipped.Header().Get("Content-Type") != "application/json" {
		t.Fatalf("Content-Type %q", zipped.Header().Get("Content-Type"))
	}
	if !bytes.Equal(gunzip(t, zipped.Body.Bytes()), plain.Body.Bytes()) {
		t.Fatal("decompressed body differs from the plain one")
	}
}

func TestGzipLeavesTheResponsePlainWhenNotAsked(t *testing.T) {
	h := newTestServer(fixture{}, "dev")
	for _, encoding := range []string{"", "identity", "br", "gzip;q=0"} {
		w := serve(h, "GET", "/api/topology?context=installed", encoding)
		if w.Header().Get("Content-Encoding") != "" {
			t.Fatalf("%q: Content-Encoding %q", encoding, w.Header().Get("Content-Encoding"))
		}
		if !json.Valid(w.Body.Bytes()) {
			t.Fatalf("%q: body is not plain JSON", encoding)
		}
	}
}

func TestGzipAlwaysSetsVary(t *testing.T) {
	h := newTestServer(fixture{}, "dev")
	for _, encoding := range []string{"", "gzip"} {
		w := serve(h, "GET", "/api/topology?context=installed", encoding)
		if w.Header().Get("Vary") != "Accept-Encoding" {
			t.Fatalf("%q: Vary %q", encoding, w.Header().Get("Vary"))
		}
	}
}

func TestGzipLeavesSmallResponsesPlain(t *testing.T) {
	h := newTestServer(fixture{}, "dev")
	w := serve(h, "GET", "/api/health", "gzip")
	if w.Header().Get("Content-Encoding") != "" || !json.Valid(w.Body.Bytes()) {
		t.Fatalf("a small body stays plain: %q %s", w.Header().Get("Content-Encoding"), w.Body.String())
	}
}

func TestGzipKeepsAnErrorResponseJSON(t *testing.T) {
	h := newTestServer(fixture{}, "dev")
	w := serve(h, "GET", "/api/topology?context=bad", "gzip")
	if w.Code != 400 || w.Header().Get("Content-Encoding") != "" {
		t.Fatalf("status %d, Content-Encoding %q", w.Code, w.Header().Get("Content-Encoding"))
	}
	var body map[string]string
	if err := json.Unmarshal(w.Body.Bytes(), &body); err != nil || body["error"] == "" {
		t.Fatalf("error body %q", w.Body.String())
	}
}

func TestGzipLeaves204HEADAndEncodedResponsesUntouched(t *testing.T) {
	big := strings.Repeat("x", 4096)
	h := compress(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch r.URL.Path {
		case "/204":
			w.WriteHeader(204)
		case "/304":
			w.WriteHeader(304)
		case "/encoded":
			w.Header().Set("Content-Type", "application/json")
			w.Header().Set("Content-Encoding", "br")
			_, _ = io.WriteString(w, big)
		case "/binary":
			w.Header().Set("Content-Type", "image/png")
			_, _ = io.WriteString(w, big)
		default:
			w.Header().Set("Content-Type", "text/plain")
			_, _ = io.WriteString(w, big)
		}
	}))
	for _, tc := range []struct{ method, path, encoding string }{
		{"GET", "/204", ""}, {"GET", "/304", ""}, {"HEAD", "/text", ""}, {"GET", "/encoded", "br"}, {"GET", "/binary", ""},
	} {
		w := serve(h, tc.method, tc.path, "gzip")
		if got := w.Header().Get("Content-Encoding"); got != tc.encoding {
			t.Fatalf("%s %s: Content-Encoding %q", tc.method, tc.path, got)
		}
		if tc.path != "/204" && tc.path != "/304" && tc.method != "HEAD" && w.Body.String() != big {
			t.Fatalf("%s: body changed", tc.path)
		}
		if (tc.path == "/204" || tc.path == "/304") && w.Body.Len() != 0 {
			t.Fatalf("%s: body %q", tc.path, w.Body.String())
		}
	}
	if w := serve(h, "GET", "/text", "gzip"); w.Header().Get("Content-Encoding") != "gzip" || string(gunzip(t, w.Body.Bytes())) != big {
		t.Fatal("text is compressed")
	}
}

func TestGzipCampusTopologyRoundTrips(t *testing.T) {
	h := newTestServer(campus{}, "dev")
	plain := serve(h, "GET", "/api/topology?context=installed", "")
	zipped := serve(h, "GET", "/api/topology?context=installed", "gzip")
	if !bytes.Equal(gunzip(t, zipped.Body.Bytes()), plain.Body.Bytes()) {
		t.Fatal("decompressed campus topology differs")
	}
	t.Logf("campus topology: %d bytes plain, %d bytes gzip (%.1f%%)", plain.Body.Len(), zipped.Body.Len(), 100*float64(zipped.Body.Len())/float64(plain.Body.Len()))
}

func BenchmarkGzipCampusTopology(b *testing.B) {
	h := newTestServer(campus{}, "dev")
	r := httptest.NewRequest("GET", "/api/topology?context=installed", nil)
	r.Header.Set("Accept-Encoding", "gzip")
	b.ReportAllocs()
	for b.Loop() {
		h.ServeHTTP(httptest.NewRecorder(), r)
	}
}

func TestAcceptsGzipLetsAnExplicitGzipQ0WinOverStar(t *testing.T) {
	for header, want := range map[string]bool{
		"gzip;q=0, *": false, "*, gzip;q=0": false, "*": true, "*;q=0": false,
		"gzip, *;q=0": true, "br, *": true, "GZIP;Q=0.5": true, "identity": false,
	} {
		if got := acceptsGzip(header); got != want {
			t.Errorf("%q: got %v, want %v", header, got, want)
		}
	}
}

func handlerWriting(code int, contentType string, body string) http.Handler {
	return compress(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", contentType)
		w.Header().Set("Content-Length", strconv.Itoa(len(body)))
		w.WriteHeader(code)
		_, _ = io.WriteString(w, body)
	}))
}

func TestGzipThresholdIsOneKilobyte(t *testing.T) {
	under := serve(handlerWriting(200, "application/json", strings.Repeat("a", gzipMinSize-1)), "GET", "/", "gzip")
	if under.Header().Get("Content-Encoding") != "" || under.Body.Len() != gzipMinSize-1 {
		t.Fatalf("just under: %q, %d bytes", under.Header().Get("Content-Encoding"), under.Body.Len())
	}
	at := serve(handlerWriting(200, "application/json", strings.Repeat("a", gzipMinSize)), "GET", "/", "gzip")
	if at.Header().Get("Content-Encoding") != "gzip" || len(gunzip(t, at.Body.Bytes())) != gzipMinSize {
		t.Fatalf("at the threshold: %q", at.Header().Get("Content-Encoding"))
	}
}

func TestGzipDropsContentLengthAndKeepsANon200Status(t *testing.T) {
	body := strings.Repeat("e", 4096)
	w := serve(handlerWriting(422, "application/json", body), "GET", "/", "gzip")
	if w.Code != 422 || w.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("status %d, Content-Encoding %q", w.Code, w.Header().Get("Content-Encoding"))
	}
	if w.Header().Get("Content-Length") != "" {
		t.Fatalf("Content-Length %q kept", w.Header().Get("Content-Length"))
	}
	if string(gunzip(t, w.Body.Bytes())) != body {
		t.Fatal("body differs")
	}
	plain := serve(handlerWriting(200, "application/json", strings.Repeat("a", 10)), "GET", "/", "gzip")
	if plain.Header().Get("Content-Length") != "10" {
		t.Fatalf("a plain body keeps its Content-Length, got %q", plain.Header().Get("Content-Length"))
	}
}

func TestGzipFlushSendsWhatIsBuffered(t *testing.T) {
	h := compress(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		_, _ = io.WriteString(w, "first ")
		http.NewResponseController(w).Flush()
		_, _ = io.WriteString(w, "second")
	}))
	w := serve(h, "GET", "/", "gzip")
	if !w.Flushed || w.Header().Get("Content-Encoding") != "gzip" {
		t.Fatalf("flushed %v, Content-Encoding %q", w.Flushed, w.Header().Get("Content-Encoding"))
	}
	if got := string(gunzip(t, w.Body.Bytes())); got != "first second" {
		t.Fatalf("body %q", got)
	}
}

func TestGzipLeavesTheStreamBrokenAfterAPanic(t *testing.T) {
	h := compress(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = io.WriteString(w, strings.Repeat("p", 4096))
		panic("boom")
	}))
	w := httptest.NewRecorder()
	func() {
		defer func() {
			if p := recover(); p != "boom" {
				t.Fatalf("the panic must propagate, got %v", p)
			}
		}()
		r := httptest.NewRequest("GET", "/", nil)
		r.Header.Set("Accept-Encoding", "gzip")
		h.ServeHTTP(w, r)
	}()
	zr, err := gzip.NewReader(bytes.NewReader(w.Body.Bytes()))
	if err == nil {
		_, err = io.ReadAll(zr)
	}
	if err == nil {
		t.Fatal("a panicked response must not look complete")
	}
}
