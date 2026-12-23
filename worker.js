/* Backend for the photography site (Cloudflare Worker with static assets, configured in wrangler.jsonc).
   Needs: R2 bucket binding named BUCKET, secret ADMIN_PASSWORD, optional secret GOOGLE_API_KEY. */
const enc = new TextEncoder();
const J = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...h } });
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const sleep = ms => new Promise(r => setTimeout(r, ms));
const same = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
async function sign(env, s) {
  const k = await crypto.subtle.importKey("raw", enc.encode("k:" + env.ADMIN_PASSWORD), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(s)));
}
async function authed(req, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const m = (req.headers.get("Cookie") || "").match(/(?:^|; )adm=(\d+)\.([a-f0-9]+)/);
  return !!m && +m[1] > Date.now() && same(await sign(env, "s:" + m[1]), m[2]);
}
async function stored(env, req, key, fallback) {
  const o = await env.BUCKET.get(key);
  if (o) return new Response(o.body, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  const r = await env.ASSETS.fetch(new Request(new URL(fallback, req.url)));
  if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) return J({ error: "not found" }, 404);
  return new Response(r.body, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
const BOOKING = ["title", "time", "hours", "venue", "price", "pictures", "client", "phone", "style", "notes"];
const bookings = async env => { const o = await env.BUCKET.get("private/bookings.json"); return o ? await o.json() : {}; };
const delImg = async (env, src) => {
  const m = /^\/img\/([a-z0-9]{8,32})\.jpg$/.exec(src || "");
  if (m) await env.BUCKET.delete([`img/${m[1]}.jpg`, `img/${m[1]}_t.jpg`]);
};

async function api(req, env, u, p) {
  const m = req.method;
  if (p === "/api/login" && m === "POST") {
    let pw = ""; try { pw = String((await req.json()).password || ""); } catch (e) {}
    if (env.ADMIN_PASSWORD && same(await sign(env, "p:" + pw), await sign(env, "p:" + env.ADMIN_PASSWORD))) {
      const exp = Date.now() + 7 * 864e5;
      return J({ ok: true }, 200, { "Set-Cookie": `adm=${exp}.${await sign(env, "s:" + exp)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=604800` });
    }
    await sleep(800);
    return J({ error: "Wrong password" }, 401);
  }
  let x;
  if ((x = p.match(/^\/api\/data\/(site|events|availability)\.json$/)) && m === "GET") return stored(env, req, `data/${x[1]}.json`, `/data/${x[1]}.json`);
  if ((x = p.match(/^\/api\/gallery\/([a-z0-9]{4,20})$/)) && m === "GET") return stored(env, req, `galleries/${x[1]}.json`, `/data/galleries/${x[1]}.json`);
  if (!p.startsWith("/api/admin/")) return J({ error: "not found" }, 404);

  if (!(await authed(req, env))) return J({ error: "unauthorized" }, 401);
  if (m !== "GET" && req.headers.get("X-Admin") !== "1") return J({ error: "bad request" }, 400);

  if (p === "/api/admin/status") return J({ ok: true, drive: !!env.GOOGLE_API_KEY });
  if (p === "/api/admin/logout" && m === "POST") return J({ ok: true }, 200, { "Set-Cookie": "adm=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0" });

  if ((x = p.match(/^\/api\/admin\/data\/(site|events|availability)$/)) && m === "PUT") {
    const t = await req.text(); if (t.length > 3e5) return J({ error: "too large" }, 413);
    try { JSON.parse(t); } catch (e) { return J({ error: "bad json" }, 400); }
    await env.BUCKET.put(`data/${x[1]}.json`, t, { httpMetadata: { contentType: "application/json" } });
    return J({ ok: true });
  }
  /* booking details: private, only ever sent to the logged-in admin page. One booking per date. */
  if (p === "/api/admin/bookings" && m === "GET") return J(await bookings(env));
  if ((x = p.match(/^\/api\/admin\/booking\/(\d{4}-\d{2}-\d{2})$/)) && (m === "PUT" || m === "DELETE")) {
    const day = x[1], all = await bookings(env);
    if (m === "PUT") {
      const t = await req.text(); if (t.length > 2e4) return J({ error: "Too much text" }, 413);
      let b; try { b = JSON.parse(t); } catch (e) { return J({ error: "bad json" }, 400); }
      if (!b || typeof b !== "object" || !String(b.title || "").trim()) return J({ error: "Enter a title" }, 400);
      const from = u.searchParams.get("from");
      if (all[day] && from !== day) return J({ error: "That date already has a booking" }, 409);
      if (from) delete all[from];
      all[day] = Object.fromEntries(BOOKING.map(k => [k, String(b[k] ?? "").trim().slice(0, 3000)]));
    } else delete all[day];
    await env.BUCKET.put("private/bookings.json", JSON.stringify(all), { httpMetadata: { contentType: "application/json" } });
    return J({ ok: true });
  }
  if (p === "/api/admin/upload" && m === "PUT") {
    const id = u.searchParams.get("id") || "";
    if (!/^[a-z0-9]{8,32}$/.test(id)) return J({ error: "bad id" }, 400);
    const buf = await req.arrayBuffer(); if (buf.byteLength > 12e6) return J({ error: "too large" }, 413);
    await env.BUCKET.put(`img/${id}${u.searchParams.get("t") === "1" ? "_t" : ""}.jpg`, buf, { httpMetadata: { contentType: "image/jpeg" } });
    return J({ ok: true });
  }
  if (p === "/api/admin/img" && m === "DELETE") { await delImg(env, u.searchParams.get("src")); return J({ ok: true }); }

  if (p === "/api/admin/galleries" && m === "GET") {
    const l = await env.BUCKET.list({ prefix: "galleries/", limit: 500 }), out = [];
    for (const o of l.objects) {
      try { const g = await (await env.BUCKET.get(o.key)).json(); out.push({ id: o.key.slice(10, -5), title: g.title || "", count: (g.photos || []).length, t: +o.uploaded }); } catch (e) {}
    }
    return J(out.sort((a, b) => b.t - a.t));
  }
  if ((x = p.match(/^\/api\/admin\/gallery\/([a-z0-9]{4,20})$/))) {
    const key = `galleries/${x[1]}.json`;
    if (m === "PUT") {
      const t = await req.text(); if (t.length > 5e5) return J({ error: "too large" }, 413);
      let g; try { g = JSON.parse(t); } catch (e) { return J({ error: "bad json" }, 400); }
      if (typeof g.title !== "string" || !Array.isArray(g.photos)) return J({ error: "bad gallery" }, 400);
      await env.BUCKET.put(key, t, { httpMetadata: { contentType: "application/json" } });
      return J({ ok: true });
    }
    if (m === "DELETE") {
      const o = await env.BUCKET.get(key);
      if (o) { try { for (const ph of (await o.json()).photos || []) await delImg(env, typeof ph === "object" ? ph.src : ph); } catch (e) {} }
      await env.BUCKET.delete(key);
      return J({ ok: true });
    }
  }

  /* Google Drive import: the browser lists the folder, then downloads each photo through here and uploads it normally */
  if (p === "/api/admin/drive-list" && m === "POST") {
    if (!env.GOOGLE_API_KEY) return J({ error: "Google Drive import is not set up yet (see README)." }, 400);
    let url = ""; try { url = String((await req.json()).url || ""); } catch (e) {}
    const fid = (url.match(/folders\/([\w-]+)/) || url.match(/[?&]id=([\w-]+)/) || [])[1];
    if (!fid) return J({ error: "That does not look like a Google Drive folder link." }, 400);
    const q = encodeURIComponent(`'${fid}' in parents and mimeType contains 'image/' and trashed=false`);
    let files = [], tok = "";
    do {
      const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=nextPageToken,files(id,name)&pageSize=200&orderBy=name&key=${env.GOOGLE_API_KEY}${tok ? "&pageToken=" + tok : ""}`);
      if (!r.ok) return J({ error: "Google refused the request. Make sure the folder is shared as 'Anyone with the link'." }, 400);
      const d = await r.json(); files = files.concat(d.files || []); tok = d.nextPageToken || "";
    } while (tok && files.length < 400);
    return J({ files });
  }
  if (p === "/api/admin/drive-file" && m === "GET") {
    const id = u.searchParams.get("id") || "";
    if (!env.GOOGLE_API_KEY || !/^[\w-]{10,80}$/.test(id)) return J({ error: "bad request" }, 400);
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media&key=${env.GOOGLE_API_KEY}`);
    if (!r.ok) return J({ error: "download failed" }, 502);
    return new Response(r.body, { headers: { "Content-Type": r.headers.get("content-type") || "image/jpeg", "Cache-Control": "no-store" } });
  }
  return J({ error: "not found" }, 404);
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url), p = u.pathname;
    try {
      if (p.startsWith("/api/")) return await api(req, env, u, p);
      if (p.startsWith("/img/")) {
        const m = /^\/img\/([a-z0-9]{8,32}(?:_t)?\.jpg)$/.exec(p);
        const o = m && await env.BUCKET.get("img/" + m[1]);
        if (!o) return new Response("Not found", { status: 404 });
        return new Response(o.body, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" } });
      }
      if (p === "/portfolio") return Response.redirect(u.origin + "/#portfolio", 302);
      const page = p.startsWith("/portfolio/") ? "/category" : p.startsWith("/event/") ? "/event" : p.startsWith("/client-gallery/") ? "/gallery" : null;
      if (page) {
        const r = await env.ASSETS.fetch(new Request(new URL(page, u), req));
        const res = new Response(r.body, r);
        if (page === "/gallery") res.headers.set("X-Robots-Tag", "noindex, nofollow");
        return res;
      }
    } catch (e) { return J({ error: "server error" }, 500); }
    return env.ASSETS.fetch(req);
  }
};
