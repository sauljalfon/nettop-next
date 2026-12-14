package httpapi

import (
	"compress/gzip"
	"mime"
	"net/http"
	"strconv"
	"strings"
	"sync"
)

// gzipMinSize is the smallest body worth compressing; smaller ones go out plain.
const gzipMinSize = 1024

var gzipWriters = sync.Pool{New: func() any {
	zw, _ := gzip.NewWriterLevel(nil, gzip.DefaultCompression)
	return zw
}}

// compress gzips JSON and text responses of at least gzipMinSize bytes when
// the request accepts gzip. It never touches HEAD, 1xx/204/304, a response
// that already has a Content-Encoding, or another content type. Responses
// always carry Vary: Accept-Encoding.
func compress(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Add("Vary", "Accept-Encoding")
		if r.Method == http.MethodHead || !acceptsGzip(r.Header.Get("Accept-Encoding")) {
			next.ServeHTTP(w, r)
			return
		}
		gw := &gzipResponse{ResponseWriter: w, code: http.StatusOK}
		defer func() {
			if p := recover(); p != nil {
				gw.abort() // no trailer: the client sees a broken stream, not a complete body
				panic(p)
			}
			gw.close()
		}()
		next.ServeHTTP(gw, r)
	})
}

// acceptsGzip reads Accept-Encoding: an explicit gzip entry decides, and
// `*` counts only when gzip is not named.
func acceptsGzip(header string) bool {
	star := false
	for _, part := range strings.Split(header, ",") {
		coding, params, _ := strings.Cut(strings.TrimSpace(part), ";")
		coding = strings.ToLower(strings.TrimSpace(coding))
		if coding != "gzip" && coding != "*" {
			continue
		}
		q := 1.0
		for _, param := range strings.Split(params, ";") {
			if k, v, ok := strings.Cut(strings.TrimSpace(param), "="); ok && strings.EqualFold(strings.TrimSpace(k), "q") {
				if parsed, err := strconv.ParseFloat(strings.TrimSpace(v), 64); err == nil {
					q = parsed
				}
			}
		}
		if coding == "gzip" {
			return q > 0
		}
		star = star || q > 0
	}
	return star
}

func compressible(contentType string) bool {
	media, _, err := mime.ParseMediaType(contentType)
	if err != nil {
		return false
	}
	return strings.HasPrefix(media, "text/") || media == "application/json" || strings.HasSuffix(media, "+json") ||
		media == "application/javascript" || media == "application/xml" || strings.HasSuffix(media, "+xml")
}

// gzipResponse buffers the start of the body until it knows whether to
// compress: the headers go out only once that is decided.
type gzipResponse struct {
	http.ResponseWriter
	code        int
	wroteHeader bool // the handler called WriteHeader or Write
	decided     bool
	zw          *gzip.Writer // set once compressing
	buf         []byte
}

func (g *gzipResponse) WriteHeader(code int) {
	if g.wroteHeader || g.decided {
		return
	}
	if code < 200 { // informational: pass through, the real header follows
		g.ResponseWriter.WriteHeader(code)
		return
	}
	g.code, g.wroteHeader = code, true
}

func (g *gzipResponse) eligible() bool {
	h := g.Header()
	return g.code != http.StatusNoContent && g.code != http.StatusNotModified &&
		h.Get("Content-Encoding") == "" && compressible(h.Get("Content-Type"))
}

func (g *gzipResponse) Write(p []byte) (int, error) {
	g.wroteHeader = true
	if !g.decided {
		if !g.eligible() {
			if err := g.startPlain(); err != nil {
				return 0, err
			}
		} else {
			g.buf = append(g.buf, p...)
			if len(g.buf) < gzipMinSize {
				return len(p), nil
			}
			if err := g.startGzip(); err != nil {
				return 0, err
			}
			return len(p), nil
		}
	}
	if g.zw != nil {
		return g.zw.Write(p)
	}
	return g.ResponseWriter.Write(p)
}

func (g *gzipResponse) startPlain() error {
	g.decided = true
	g.ResponseWriter.WriteHeader(g.code)
	buf := g.buf
	g.buf = nil
	if len(buf) > 0 {
		_, err := g.ResponseWriter.Write(buf)
		return err
	}
	return nil
}

func (g *gzipResponse) startGzip() error {
	g.decided = true
	h := g.Header()
	h.Set("Content-Encoding", "gzip")
	h.Del("Content-Length")
	g.ResponseWriter.WriteHeader(g.code)
	g.zw = gzipWriters.Get().(*gzip.Writer)
	g.zw.Reset(g.ResponseWriter)
	buf := g.buf
	g.buf = nil
	_, err := g.zw.Write(buf)
	return err
}

// Flush sends what is buffered: a body still under the threshold is
// compressed anyway, as a streaming handler means more is coming.
func (g *gzipResponse) Flush() {
	if !g.decided && g.wroteHeader {
		if g.eligible() && len(g.buf) > 0 {
			_ = g.startGzip()
		} else {
			_ = g.startPlain()
		}
	}
	if g.zw != nil {
		_ = g.zw.Flush()
	}
	_ = http.NewResponseController(g.ResponseWriter).Flush()
}

func (g *gzipResponse) Unwrap() http.ResponseWriter { return g.ResponseWriter }

// abort returns the writer to the pool without writing the gzip trailer.
func (g *gzipResponse) abort() {
	if g.zw != nil {
		g.zw.Reset(nil)
		gzipWriters.Put(g.zw)
		g.zw = nil
	}
}

func (g *gzipResponse) close() {
	if !g.decided && g.wroteHeader {
		_ = g.startPlain()
	}
	if g.zw != nil {
		_ = g.zw.Close()
		g.zw.Reset(nil)
		gzipWriters.Put(g.zw)
		g.zw = nil
	}
}
