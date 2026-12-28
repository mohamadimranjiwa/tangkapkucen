/* Backend for the photography site (Cloudflare Worker with static assets, configured in wrangler.jsonc).
   Needs: R2 bucket binding named BUCKET, secret ADMIN_PASSWORD, optional secret GOOGLE_API_KEY. */
const enc = new TextEncoder();
const J = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...h } });
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
/* browser safety rules, same as the _headers file (that file only covers plain files) */
const SAFE = {
  "Content-Security-Policy": "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  "Strict-Transport-Security": "max-age=31536000",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
};
const safe = r => { const x = new Response(r.body, r); for (const k in SAFE) x.headers.set(k, SAFE[k]); return x; };
/* one visitor = one IPv4 address, or one IPv6 home network */
const who = req => { const ip = req.headers.get("CF-Connecting-IP") || "local"; return ip.includes(":") ? ip.split(":").slice(0, 4).join(":") : ip; };
const tooMany = async (limit, req) => !!limit && !(await limit.limit({ key: who(req) })).success;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const same = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };
async function sign(env, s) {
  const k = await crypto.subtle.importKey("raw", enc.encode("k:" + env.ADMIN_PASSWORD), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(s)));
}
/* logins: the browser holds a random code, storage holds only its fingerprint, so logging out really ends it.
   Changing ADMIN_PASSWORD ends every login. */
const COOKIE = "; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=";
async function sessionKey(req) {
  const m = (req.headers.get("Cookie") || "").match(/(?:^|; )__Host-adm=([a-f0-9]{64})(?:;|$)/);
  return m && "private/sessions/" + hex(await crypto.subtle.digest("SHA-256", enc.encode(m[1])));
}
async function authed(req, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const key = await sessionKey(req), o = key && await env.BUCKET.get(key);
  if (!o) return false;
  const s = await o.json();
  return s.exp > Date.now() && same(String(s.pw), await sign(env, "session"));
}
/* exact password limit: 5 tries per visitor, then a 10 minute wait. Counted in storage before the password is checked
   (LOGIN_LIMIT alone is only approximate). Two tries at the very same moment: only one is allowed. */
async function countTry(env, req) {
  const key = "private/tries/" + (await sign(env, "ip:" + who(req))).slice(0, 32), now = Date.now();
  try {
    const o = await env.BUCKET.get(key); let t = o ? await o.json() : null;
    if (!t || t.until < now) t = { n: 0, until: now + 6e5 };
    if (t.n >= 5) return null;
    t.n++;
    return await env.BUCKET.put(key, JSON.stringify(t), { onlyIf: o ? { etagMatches: o.etag } : { etagDoesNotMatch: "*" } }) ? key : null;
  } catch (e) { return null; }
}
async function newSession(env) {
  const old = await env.BUCKET.list({ prefix: "private/sessions/" }), gone = old.objects.filter(o => +o.uploaded < Date.now() - 7 * 864e5).map(o => o.key);
  gone.push(...(await env.BUCKET.list({ prefix: "private/tries/", limit: 900 })).objects.filter(o => +o.uploaded < Date.now() - 6e5).map(o => o.key));
  for (let i = 0; i < gone.length; i += 1000) await env.BUCKET.delete(gone.slice(i, i + 1000));
  const code = hex(crypto.getRandomValues(new Uint8Array(32)));
  await env.BUCKET.put("private/sessions/" + hex(await crypto.subtle.digest("SHA-256", enc.encode(code))), JSON.stringify({ exp: Date.now() + 7 * 864e5, pw: await sign(env, "session") }));
  return code;
}
/* keep = how browsers may reuse the answer. Unchanged data is answered with "304 not changed" instead of being sent again. */
async function stored(env, req, key, fallback, keep = "no-store") {
  const seen = req.headers.get("If-None-Match");
  const o = await env.BUCKET.get(key, seen ? { onlyIf: new Headers({ "If-None-Match": seen }) } : {});
  if (o) {
    const h = { "Content-Type": "application/json", "Cache-Control": keep, ETag: o.httpEtag };
    return o.body ? new Response(o.body, { headers: h }) : new Response(null, { status: 304, headers: h });
  }
  const r = await env.ASSETS.fetch(new Request(new URL(fallback, req.url)));
  if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) return J({ error: "not found" }, 404);
  return new Response(r.body, { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
/* the WhatsApp number always comes from data/site.json on GitHub, never from the stored copy. Left empty there, no number is sent to anyone. */
async function siteData(env, req, keep) {
  const o = await env.BUCKET.get("data/site.json"), r = await env.ASSETS.fetch(new Request(new URL("/data/site.json", req.url))), file = await r.json();
  if (!o) return J(file);
  const whatsapp = file.whatsapp || "", tag = `"${o.etag}-${whatsapp || "none"}"`, h = { "Content-Type": "application/json", "Cache-Control": keep, ETag: tag };
  if ((req.headers.get("If-None-Match") || "").replace(/^W\//, "") === tag) return new Response(null, { status: 304, headers: h });
  return new Response(JSON.stringify({ ...await o.json(), whatsapp }), { headers: h });
}
const BOOKING = ["title", "time", "hours", "venue", "price", "pictures", "client", "phone", "style", "notes"];
const bookings = async env => { const o = await env.BUCKET.get("private/bookings.json"); return o ? await o.json() : {}; };
/* site settings and events rarely change: a browser may reuse them for 1 minute, and for 10 more while it fetches the new ones.
   The calendar and client galleries are always read fresh. */
const KEEP = { site: "public, max-age=60, stale-while-revalidate=600", events: "public, max-age=60, stale-while-revalidate=600" };
/* change the bookings without losing another change made at the same moment: only save if nobody saved in between, else retry */
async function changeBookings(env, change) {
  for (let i = 0; i < 12; i++) {
    const o = await env.BUCKET.get("private/bookings.json"), all = o ? await o.json() : {}, err = change(all);
    if (err) return err;
    if (await env.BUCKET.put("private/bookings.json", JSON.stringify(all), { httpMetadata: { contentType: "application/json" }, onlyIf: o ? { etagMatches: o.etag } : { etagDoesNotMatch: "*" } })) return null;
    await sleep(40 + Math.random() * 160);
  }
  return J({ error: "Busy, please try again" }, 503);
}
/* saved data must have the right shape, so a bad save cannot break the site or smuggle anything in */
const isObj = o => !!o && typeof o === "object" && !Array.isArray(o);
const isImg = s => s === "" || (typeof s === "string" && /^\/img\/[a-z0-9]{8,32}\.jpg$/.test(s));
const isPhotos = p => typeof p === "number" || (Array.isArray(p) && p.every(x => isObj(x) ? isImg(x.src) && typeof (x.name ?? "") === "string" && Number.isSafeInteger(x.full ?? 0) : isImg(x)));
const isItem = c => isObj(c) && typeof c.title === "string" && /^[a-z0-9-]+$/.test(c.slug) && isImg(c.cover || "") && isPhotos(c.photos ?? []);
const isDays = a => Array.isArray(a) && a.every(d => /^\d{4}-\d{2}-\d{2}$/.test(d));
const VALID = {
  site: d => isObj(d) && [d.name, d.tagline].every(s => typeof s === "string") && /^(60\d{7,11})?$/.test(d.whatsapp) && /^https:\/\//.test(d.instagram) && isImg(d.heroImage || "") && Array.isArray(d.categories) && d.categories.every(isItem),
  events: d => Array.isArray(d) && d.every(e => isItem(e) && typeof e.date === "string"),
  availability: d => isObj(d) && isDays(d.booked) && isDays(d.unavailable || [])
};
/* deletes any number of photos (big, small and original version) in one go; storage takes up to 1000 files at a time */
const delImgs = async (env, photos) => {
  const keys = photos.flatMap(p => { const m = /^\/img\/([a-z0-9]{8,32})\.jpg$/.exec((isObj(p) ? p.src : p) || ""); return m ? [`img/${m[1]}.jpg`, `img/${m[1]}_t.jpg`, `orig/${m[1]}`] : []; });
  for (let i = 0; i < keys.length; i += 1000) await env.BUCKET.delete(keys.slice(i, i + 1000));
};
/* client galleries also keep the original file, byte for byte, in orig/. It is only ever sent by the download address below. */
const TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/heic": "heic", "image/heif": "heif", "image/avif": "avif", "image/gif": "gif", "image/bmp": "bmp", "image/tiff": "tif" };
const PHOTO_ID = /^[a-z0-9]{8,32}$/;
/* storage compares the file with its fingerprint (check) and refuses it if even one byte differs */
async function keepOriginal(env, id, body, type, check) {
  try { return J({ size: (await env.BUCKET.put("orig/" + id, body, { httpMetadata: { contentType: type }, ...check })).size }); }
  catch (e) { console.warn("original not kept", id, e && e.message); return J({ error: "The original did not arrive complete" }, 422); }
}
async function original(env, gid, id) {
  const f = await env.BUCKET.get(`galleries/${gid}.json`), g = f && await f.json();
  const ph = g && g.download === true && Array.isArray(g.photos) && g.photos.find(x => isObj(x) && x.full && x.src === `/img/${id}.jpg`);
  const o = ph && await env.BUCKET.get("orig/" + id);
  if (!o) return J({ error: "not found" }, 404);
  const type = o.httpMetadata.contentType, name = (String(ph.name || id).toWellFormed().replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g, "_") + "." + (TYPES[type] || "jpg"));
  return new Response(o.body, { headers: {
    "Content-Type": type, "Content-Length": String(o.size), "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex",
    "Content-Disposition": `attachment; filename="${name.replace(/[^\x20-\x7e]|%/g, "_")}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, c => "%" + c.charCodeAt(0).toString(16))}`
  } });
}
/* title and photo count are kept as a label on each gallery file, so listing galleries does not open every file */
const label = g => { const title = encodeURIComponent(g.title.toWellFormed()); return title.length > 1500 ? {} : { title, count: String(g.photos.length) }; };

async function api(req, env, u, p) {
  const m = req.method;
  if (p === "/api/login" && m === "POST") {
    if (await tooMany(env.LOGIN_LIMIT, req)) { console.warn("login blocked: too many tries"); return J({ error: "Too many tries" }, 429, { "Retry-After": "60" }); }
    if (!(+req.headers.get("Content-Length") <= 2000)) return J({ error: "too large" }, 413);
    const tryKey = await countTry(env, req);
    if (!tryKey) { console.warn("login blocked: too many tries"); return J({ error: "Too many tries" }, 429, { "Retry-After": "600" }); }
    let pw = ""; try { pw = String((await req.json()).password || ""); } catch (e) {}
    if (env.ADMIN_PASSWORD && same(await sign(env, "p:" + pw), await sign(env, "p:" + env.ADMIN_PASSWORD))) {
      console.log("login ok"); await env.BUCKET.delete(tryKey);
      return J({ ok: true }, 200, { "Set-Cookie": "__Host-adm=" + await newSession(env) + COOKIE + "604800" });
    }
    console.warn("login failed: wrong password");
    await sleep(800);
    return J({ error: "Wrong password" }, 401);
  }
  let x;
  if (p === "/api/data/site.json" && m === "GET") return siteData(env, req, KEEP.site);
  if ((x = p.match(/^\/api\/data\/(events|availability)\.json$/)) && m === "GET") return stored(env, req, `data/${x[1]}.json`, `/data/${x[1]}.json`, KEEP[x[1]]);
  if ((x = p.match(/^\/api\/gallery\/([a-z0-9]{4,20})$/)) && m === "GET") {
    if (await tooMany(env.GALLERY_LIMIT, req)) return J({ error: "Too many tries" }, 429, { "Retry-After": "60" });
    return stored(env, req, `galleries/${x[1]}.json`, `/data/galleries/${x[1]}.json`);
  }
  /* full-quality download: only from a gallery where the owner switched downloads on */
  if ((x = p.match(/^\/api\/gallery\/([a-z0-9]{4,20})\/photo\/([a-z0-9]{8,32})$/)) && m === "GET") {
    if (await tooMany(env.DOWNLOAD_LIMIT, req)) return J({ error: "Too many tries" }, 429, { "Retry-After": "60" });
    return original(env, x[1], x[2]);
  }
  if (!p.startsWith("/api/admin/")) return J({ error: "not found" }, 404);

  if (!(await authed(req, env))) return J({ error: "unauthorized" }, 401);
  if (m !== "GET" && req.headers.get("X-Admin") !== "1") return J({ error: "bad request" }, 400);

  if (p === "/api/admin/status") return J({ ok: true, drive: !!env.GOOGLE_API_KEY });
  if (p === "/api/admin/logout" && m === "POST") {
    await env.BUCKET.delete(await sessionKey(req));
    return J({ ok: true }, 200, { "Set-Cookie": "__Host-adm=" + COOKIE + "0" });
  }

  if ((x = p.match(/^\/api\/admin\/data\/(site|events|availability)$/)) && m === "PUT") {
    const t = await req.text(); if (t.length > 3e5) return J({ error: "too large" }, 413);
    let d; try { d = JSON.parse(t); } catch (e) { return J({ error: "bad json" }, 400); }
    if (!VALID[x[1]](d)) return J({ error: "bad data" }, 400);
    await env.BUCKET.put(`data/${x[1]}.json`, t, { httpMetadata: { contentType: "application/json" } });
    return J({ ok: true });
  }
  /* booking details: private, only ever sent to the logged-in admin page. One booking per date. */
  if (p === "/api/admin/bookings" && m === "GET") return J(await bookings(env));
  if ((x = p.match(/^\/api\/admin\/booking\/(\d{4}-\d{2}-\d{2})$/)) && (m === "PUT" || m === "DELETE")) {
    const day = x[1]; let err;
    if (m === "PUT") {
      const t = await req.text(); if (t.length > 2e4) return J({ error: "Too much text" }, 413);
      let b; try { b = JSON.parse(t); } catch (e) { return J({ error: "bad json" }, 400); }
      if (!b || typeof b !== "object" || !String(b.title || "").trim()) return J({ error: "Enter a title" }, 400);
      const from = u.searchParams.get("from");
      err = await changeBookings(env, all => {
        if (all[day] && from !== day) return J({ error: "That date already has a booking" }, 409);
        if (from) delete all[from];
        all[day] = Object.fromEntries(BOOKING.map(k => [k, String(b[k] ?? "").trim().slice(0, 3000)]));
      });
    } else err = await changeBookings(env, all => { delete all[day]; });
    return err || J({ ok: true });
  }
  if (p === "/api/admin/upload" && m === "PUT") {
    const id = u.searchParams.get("id") || "";
    if (!/^[a-z0-9]{8,32}$/.test(id)) return J({ error: "bad id" }, 400);
    const buf = await req.arrayBuffer(); if (buf.byteLength > 12e6) return J({ error: "too large" }, 413);
    const h = new Uint8Array(buf.slice(0, 3)); if (h[0] !== 0xff || h[1] !== 0xd8 || h[2] !== 0xff) return J({ error: "not a JPEG photo" }, 415);
    await env.BUCKET.put(`img/${id}${u.searchParams.get("t") === "1" ? "_t" : ""}.jpg`, buf, { httpMetadata: { contentType: "image/jpeg" } });
    return J({ ok: true });
  }
  if (p === "/api/admin/original" && m === "PUT") {
    const id = u.searchParams.get("id") || "", type = req.headers.get("Content-Type") || "", sha256 = req.headers.get("X-Sha256") || "", len = +req.headers.get("Content-Length");
    if (!PHOTO_ID.test(id) || !TYPES[type] || !/^[a-f0-9]{64}$/.test(sha256) || !(len > 0)) return J({ error: "bad request" }, 400);
    if (len > 95e6) return J({ error: "too large" }, 413);
    return keepOriginal(env, id, req.body, type, { sha256 });
  }
  if (p === "/api/admin/img" && m === "DELETE") { await delImgs(env, [u.searchParams.get("src")]); return J({ ok: true }); }
  if (p === "/api/admin/img-delete" && m === "POST") {
    const t = await req.text(); if (t.length > 3e5) return J({ error: "too large" }, 413);
    let l; try { l = JSON.parse(t); } catch (e) { return J({ error: "bad json" }, 400); }
    if (!Array.isArray(l) || !l.every(s => isImg(s))) return J({ error: "bad data" }, 400);
    await delImgs(env, l); return J({ ok: true });
  }

  if (p === "/api/admin/galleries" && m === "GET") {
    const files = [], out = []; let cursor;
    do { const l = await env.BUCKET.list({ prefix: "galleries/", include: ["customMetadata"], cursor }); files.push(...l.objects); cursor = l.truncated ? l.cursor : null; } while (cursor);
    const row = (o, title, count) => out.push({ id: o.key.slice(10, -5), title, count, t: +o.uploaded }), old = [];
    for (const o of files) { const c = o.customMetadata || {}; if (c.count) row(o, decodeURIComponent(c.title), +c.count); else old.push(o); }
    /* galleries saved before labels existed: opened a few at a time, until their next save adds the label */
    for (let i = 0; i < old.length; i += 6) await Promise.all(old.slice(i, i + 6).map(async o => { try { const g = await (await env.BUCKET.get(o.key)).json(); row(o, g.title || "", (g.photos || []).length); } catch (e) {} }));
    return J(out.sort((a, b) => b.t - a.t));
  }
  if ((x = p.match(/^\/api\/admin\/gallery\/([a-z0-9]{4,20})$/))) {
    const key = `galleries/${x[1]}.json`;
    if (m === "PUT") {
      const t = await req.text(); if (t.length > 5e5) return J({ error: "too large" }, 413);
      let g; try { g = JSON.parse(t); } catch (e) { return J({ error: "bad json" }, 400); }
      if (!isObj(g) || typeof g.title !== "string" || !Array.isArray(g.photos) || !isPhotos(g.photos) || typeof (g.download ?? false) !== "boolean") return J({ error: "bad gallery" }, 400);
      await env.BUCKET.put(key, t, { httpMetadata: { contentType: "application/json" }, customMetadata: label(g) });
      return J({ ok: true });
    }
    if (m === "DELETE") {
      const o = await env.BUCKET.get(key);
      if (o) { try { await delImgs(env, (await o.json()).photos || []); } catch (e) {} }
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
      const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=nextPageToken,files(id,name,size,md5Checksum,mimeType)&pageSize=200&orderBy=name${tok ? "&pageToken=" + tok : ""}`, { headers: { "X-Goog-Api-Key": env.GOOGLE_API_KEY } });
      if (!r.ok) return J({ error: "Google refused the request. Make sure the folder is shared as 'Anyone with the link'." }, 400);
      const d = await r.json(); files = files.concat(d.files || []); tok = d.nextPageToken || "";
    } while (tok && files.length < 400);
    return J({ files });
  }
  if (p === "/api/admin/drive-file" && m === "GET") {
    const id = u.searchParams.get("id") || "";
    if (!env.GOOGLE_API_KEY || !/^[\w-]{10,80}$/.test(id)) return J({ error: "bad request" }, 400);
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${id}?alt=media`, { headers: { "X-Goog-Api-Key": env.GOOGLE_API_KEY } });
    if (!r.ok) return J({ error: "download failed" }, 502);
    const type = r.headers.get("content-type") || "";
    if (!/^image\/(jpeg|png|webp|gif|avif|heic|heif|bmp|tiff)\b/i.test(type)) return J({ error: "not a photo" }, 415);
    return new Response(r.body, { headers: { "Content-Type": type, "Content-Disposition": "attachment", "Cache-Control": "no-store" } });
  }
  /* the original goes straight from Google Drive to storage, so it is an exact copy and does not use the owner's internet */
  if (p === "/api/admin/drive-original" && m === "POST") {
    const q = k => u.searchParams.get(k) || "", size = +q("size"), type = q("type");
    if (!env.GOOGLE_API_KEY || !/^[\w-]{10,80}$/.test(q("id")) || !PHOTO_ID.test(q("photo")) || !TYPES[type] || !/^[a-f0-9]{32}$/.test(q("md5")) || !(Number.isSafeInteger(size) && size > 0)) return J({ error: "bad request" }, 400);
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${q("id")}?alt=media`, { headers: { "X-Goog-Api-Key": env.GOOGLE_API_KEY } });
    if (!r.ok || !r.body) return J({ error: "download failed" }, 502);
    const whole = new FixedLengthStream(size), sent = r.body.pipeTo(whole.writable).catch(() => {});
    const res = await keepOriginal(env, q("photo"), whole.readable, type, { md5: q("md5") });
    await sent; return res;
  }
  return J({ error: "not found" }, 404);
}

export default {
  async fetch(req, env) {
    const u = new URL(req.url);
    if (u.protocol === "http:" && !["localhost", "127.0.0.1"].includes(u.hostname)) { u.protocol = "https:"; return Response.redirect(u.href, 301); }
    return safe(await handle(req, env, u, u.pathname));
  }
};

async function handle(req, env, u, p) {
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
    } catch (e) { console.error("server error", p, e && e.message); return J({ error: "server error" }, 500); }
    return env.ASSETS.fetch(req);
}
