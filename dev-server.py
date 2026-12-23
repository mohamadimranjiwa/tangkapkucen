# Quick preview of the PUBLIC pages on your computer (the admin page needs Cloudflare, so it does not work here).
# Run: py dev-server.py   then open http://localhost:8000
import http.server, re
ROUTES = [(r"^/portfolio/.+", "/category.html"), (r"^/event/.+", "/event.html"), (r"^/client-gallery/.+", "/gallery.html")]
class H(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        p = self.path.split("?")[0]
        if p == "/portfolio":
            self.send_response(302); self.send_header("Location", "/#portfolio"); self.end_headers(); return
        m = re.match(r"^/api/data/(\w+\.json)$", p)
        if m: self.path = "/data/" + m.group(1)
        m = re.match(r"^/api/gallery/(\w+)$", p)
        if m: self.path = "/data/galleries/" + m.group(1) + ".json"
        for pat, target in ROUTES:
            if re.match(pat, p): self.path = target; break
        super().do_GET()
http.server.test(H, port=8000)
