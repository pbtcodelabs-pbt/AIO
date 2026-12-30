/* 🛟 گاہکوں کی محفوظ نقل (مالک کا حکم، 28 دسمبر 2026 — «گاہک بیک اپ نہیں لیتے، نقل ہمارے سرور پر ہو»): مدرسہ (MD)، میرا مکتبہ (MA، MA#200) اور AIO POS (AIO، AIO#325)۔
   • ہر ID کا اپنا بالکل الگ Durable Object (`AppBk`، نام `<ایپ>|<ID>`) — کسی ایپ / گاہک کا ڈیٹا دوسرے سے نہیں مل سکتا۔
   • ڈیٹا gzip + AES-GCM؛ چابی اس خانے میں نہیں رہتی — ہر بار McsStats کی `mcsvk` سے اسی ID کے لیے نکلتی ہے (`vaultSub`)۔ `mcsvk` / `vkwrap` کبھی نہ مٹائیں۔
   • ہیلپ ڈیسک کو صرف وقت، گنتی اور سائز (`aioid.data.bk`)؛ متن کسی ایڈمن راستے سے نہیں جاتا۔
   • واپسی صرف اسی فون کو جس کی `dev` اس ID پر ہے، اور صرف مالک کی اجازت (`bkg`) کے 30 دن کے اندر (MD#289: پیکج ختم ہو تو پہلے پیکج لینے کا وقت ملے)۔
   • رہتی نقلیں: تازہ ترین، اس سے پہلے والے دن کی، ہفتہ وار، اور سب سے بھری (گنتی / سائز) — خالی فون کی نقل لی ہی نہیں جاتی۔
   نئی ایپ جوڑیں تو APPS میں، اور MV_APPS میں بھی (نئے فون کی منظوری وہیں سے)۔ */
import { vaultSub } from "./vault.js";
const APPS = ["MD", "MA", "AIO"], MAX = 9000000, PART = 900000, GRANT = 30 * 864e5, ASK = 3 * 864e5;
/* AIO ID تین حرفوں کی ہے؛ AIODR والی ID یہاں کبھی نہیں */
const ID_RX = /^(AIO|[A-Z]{2})\d{5}$/, appOf = (id) => (ID_RX.test(id) ? id.slice(0, -5) : "");
const te = new TextEncoder();
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const J = (o) => Response.json(o);
const dayOf = (t) => new Date(t + 5 * 3600e3).toISOString().slice(0, 10);   /* PKT */

export class AppBk {
  constructor(state) {
    this.sql = state.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS copy (at INTEGER PRIMARY KEY, day TEXT, n INTEGER, size INTEGER, len INTEGER, wk INTEGER DEFAULT 0)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS part (at INTEGER, i INTEGER, v BLOB, PRIMARY KEY (at, i))");
  }
  list() { return this.sql.exec("SELECT at, day, n, size, len, wk FROM copy ORDER BY at DESC").toArray(); }
  /* کون سی نقلیں رہیں */
  prune() {
    const L = this.list(); if (!L.length) return;
    const keep = new Set([L[0].at]), y = L.find((x) => x.day !== L[0].day); if (y) keep.add(y.at);
    L.filter((x) => x.wk).slice(0, 2).forEach((x) => keep.add(x.at));   /* دو نشان، تاکہ ایک ہمیشہ 7 دن یا زیادہ پرانا ہو */
    keep.add(L.reduce((m, x) => (x.n > m.n ? x : m)).at);
    const big = L.reduce((m, x) => (x.size > m.size ? x : m)); if (big.size > L[0].size * 2) keep.add(big.at);
    for (const x of L) if (!keep.has(x.at)) { this.sql.exec("DELETE FROM part WHERE at = ?", x.at); this.sql.exec("DELETE FROM copy WHERE at = ?", x.at); }
  }
  /* عام طور پر تازہ ترین؛ وہ اچانک بہت چھوٹی ہو تو سب سے بھری */
  best() {
    const L = this.list(); if (!L.length) return null; const a = L[0], f = L.reduce((m, x) => (x.n > m.n ? x : m)), g = L.reduce((m, x) => (x.size > m.size ? x : m));
    return f.n >= 4 && a.n < f.n * 0.7 ? f : g.size > 20000 && g.size > a.size * 2 ? g : a;
  }
  out() { const b = this.best(); return this.list().map((x) => ({ at: x.at, n: x.n, size: x.size, best: b && x.at === b.at ? 1 : 0 })); }
  async fetch(request) {
    const b = await request.json(), now = Date.now(), aes = () => crypto.subtle.importKey("raw", unb64(b.key), "AES-GCM", false, ["encrypt", "decrypt"]);
    if (b.op === "put") {
      const last = this.list()[0]; if (last && now - last.at < 60000) return J({ ok: false, reason: "soon" });
      const u = unb64(b.data), iv = crypto.getRandomValues(new Uint8Array(12)), k = await aes();
      const c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: te.encode(b.box + "|" + now) }, k, u)), all = new Uint8Array(12 + c.length); all.set(iv); all.set(c, 12);
      /* یہاں سے آخر تک کوئی await نہیں — سب ایک ساتھ لکھا جاتا ہے، ادھوری نقل نہیں بنتی */
      const wk = this.list().some((x) => x.wk && now - x.at < 7 * 864e5) ? 0 : 1;
      for (let i = 0; i * PART < all.length; i++) this.sql.exec("INSERT INTO part (at, i, v) VALUES (?, ?, ?)", now, i, all.slice(i * PART, (i + 1) * PART).buffer);
      this.sql.exec("INSERT INTO copy (at, day, n, size, len, wk) VALUES (?, ?, ?, ?, ?, ?)", now, dayOf(now), b.n, b.size, all.length, wk);
      this.prune(); return J({ ok: true, at: now, list: this.out() });
    }
    if (b.op === "wipe") { this.sql.exec("DELETE FROM part"); this.sql.exec("DELETE FROM copy"); return J({ ok: true }); }   /* AIO#325: گاہک نے اپنی AIO ID خود مٹائی */
    if (b.op === "list") return J({ ok: true, list: this.out() });
    if (b.op === "get") {
      const w = b.at ? this.list().find((x) => x.at === b.at) : this.best(); if (!w) return J({ ok: false, reason: "no_copy" });
      const P = this.sql.exec("SELECT v FROM part WHERE at = ? ORDER BY i", w.at).toArray().map((r) => new Uint8Array(r.v)), all = new Uint8Array(P.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of P) { all.set(x, o); o += x.length; }
      if (all.length !== w.len) return J({ ok: false, reason: "damaged" });
      try { const u = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.subarray(0, 12), additionalData: te.encode(b.box + "|" + w.at) }, await aes(), all.subarray(12))); return J({ ok: true, at: w.at, n: w.n, data: b64(u) }); }
      catch (e) { return J({ ok: false, reason: "damaged" }); }
    }
    return J({ ok: false, reason: "op" });
  }
}

/* ———— McsStats کے اندر: پہچان، اجازت، حالت (aioid کے اسی ریکارڈ میں) ———— */
const liveG = (a, now) => !!(a.bkg && now - a.bkg.at < GRANT);
export const bkPub = (a) => { const now = Date.now(); return a.bk || a.bkr ? { bk: a.bk || null, ask: a.bkr && now - a.bkr.at < ASK ? { c: a.bkr.c, at: a.bkr.at } : null, open: liveG(a, now) ? a.bkg.at : 0, done: a.bkd || null } : null; };
/* نئے فون کی منظوری (aiomove): 4 ہندسے ملے ہوں تو نقل کی اجازت بھی ساتھ — mvDo سے پہلے چلائیں (وہی محفوظ کرتا ہے) */
export function bkMove(a, now) { delete a.bkr; delete a.bkg; if (a.bk && a.mv && a.mv.c && a.mv.dev) a.bkg = { dev: a.mv.dev, at: now }; }
/* مالک کی منظوری = ہٹائی ہوئی ID دوبارہ فہرست میں (بننے کا وقت وہی، نیا ٹرائل نہیں) */
export function unDead(a) { delete a.dead; delete a.deadAt; delete a.mergedInto; }
export const bkAsk = (a) => !!(a.bkr && Date.now() - a.bkr.at < ASK);
export async function appbkOp(S, b) {
  const now = Date.now(), r = S.sql.exec("SELECT dev, data FROM aioid WHERE id = ?", b.id).toArray()[0]; let a = {}; try { a = JSON.parse((r && r.data) || "{}"); } catch (e) {}
  /* MD#288: ہیلپ ڈیسک سے ہٹائی ہوئی ID (`dead`) کا فون چلتا رہے تو اس کی نقل بھی بنتی رہے — پہلے چپ چاپ رک جاتی تھی */
  if (r && !a.app && appOf(b.id) === "AIO") a.app = "AIO";   /* بہت پرانی AIO ID پر ایپ کا نام نہیں لکھا تھا */
  if (!r || !APPS.includes(a.app) || a.app !== b.app || a.app !== appOf(b.id)) return J({ ok: false, reason: "none" });
  const save = () => S.sql.exec("UPDATE aioid SET data = ? WHERE id = ?", JSON.stringify(a), b.id);
  if (b.op === "bkok" || b.op === "bkno") {   /* صرف /entadmin سے (ایڈمن کی جانچ وہاں) */
    if (b.op === "bkno") { delete a.bkr; delete a.bkg; save(); return J({ ok: true }); }
    if (!a.bk) return J({ ok: false, reason: "no_copy" });
    if (a.bkr && now - a.bkr.at < ASK && b.c !== a.bkr.c) return J({ ok: false, reason: "mv_changed" });
    a.bkg = { dev: r.dev, at: now }; delete a.bkr; delete a.bkd; unDead(a); save(); try { S.finLog("bkok", { aio: b.id }); } catch (e) {}
    return J({ ok: true });
  }
  if (r.dev !== b.dev || a.joined) return J({ ok: false, reason: "none" });
  if (b.op === "put") return J({ ok: true, key: await vaultSub(S, "appbk|" + a.app + "|" + b.id) });
  if (b.op === "note") { a.bk = b.bk; save(); return J({ ok: true }); }
  if (b.op === "ask") {
    if (!a.bk) return J({ ok: false, reason: "no_copy" }); if (liveG(a, now) && a.bkg.dev === b.dev) return J({ ok: true, open: 1 });
    if (!a.bkr || a.bkr.dev !== b.dev || now - a.bkr.at > ASK) { a.bkr = { c: String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000)), dev: b.dev, at: now }; save(); }
    return J({ ok: true, code: a.bkr.c });
  }
  if (b.op === "unask") { delete a.bkr; save(); return J({ ok: true }); }
  const open = liveG(a, now) && a.bkg.dev === b.dev;
  if (b.op === "st") return J({ ok: true, bk: a.bk || null, open: open ? 1 : 0, code: a.bkr && a.bkr.dev === b.dev && now - a.bkr.at < ASK ? a.bkr.c : "" });
  if (!open) return J({ ok: false, reason: "no_ok" });
  if (b.op === "get") return J({ ok: true, key: await vaultSub(S, "appbk|" + a.app + "|" + b.id) });
  if (b.op === "done") { delete a.bkg; a.bkd = { at: now, n: b.n }; save(); return J({ ok: true }); }
  return J({ ok: false, reason: "op" });
}

/* 🗑️ AIO#325: گاہک اپنی ID مٹائے تو اس کی سب محفوظ نقلیں بھی (پلے اسٹور کی شرط) */
export async function wipeAppBk(env, app, id) {
  if (!env.APP_BK || !APPS.includes(app) || appOf(id) !== app) return;
  await env.APP_BK.get(env.APP_BK.idFromName(app + "|" + id)).fetch("https://s/", { method: "POST", body: JSON.stringify({ op: "wipe" }) });
}

/* ———— ایپ کا راستہ: /appbk ———— */
export async function handleAppBk(request, env, reply) {
  if (!env.MCS_STATS || !env.APP_BK) return reply({ ok: false, reason: "not_ready" }, 503);
  if (Number(request.headers.get("content-length") || 0) > MAX + 2000) return reply({ ok: false, reason: "too_big" }, 413);
  const txt = await request.text(); if (txt.length > MAX + 2000) return reply({ ok: false, reason: "too_big" }, 413);
  let b = {}; try { b = JSON.parse(txt); } catch (e) { return reply({ error: "bad_json" }, 400); }
  const op = String(b.op || ""), id = String(b.id || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12), app = String(b.app || ""), dev = String(b.dev || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64), num = (v, m) => Math.max(0, Math.min(m, parseInt(v, 10) || 0));
  if (!["put", "st", "ask", "unask", "list", "get", "done"].includes(op)) return reply({ ok: false, reason: "op" }, 400);
  if (!APPS.includes(app) || appOf(id) !== app || dev.length < 6) return reply({ ok: false, reason: "none" });
  const mcs = async (x) => (await env.MCS_STATS.get(env.MCS_STATS.idFromName("mcs")).fetch("https://s/appbk", { method: "POST", body: JSON.stringify(Object.assign({ id, app, dev }, x)) })).json();
  const box = async (x) => (await env.APP_BK.get(env.APP_BK.idFromName(app + "|" + id)).fetch("https://s/", { method: "POST", body: JSON.stringify(Object.assign({ box: app + "|" + id }, x)) })).json();
  if (op === "put") {
    const n = num(b.n, 1e6), data = String(b.data || ""); if (!n) return reply({ ok: false, reason: "empty" });
    if (data.length < 40 || !/^H4sI[A-Za-z0-9+/]+={0,2}$/.test(data)) return reply({ ok: false, reason: "bad_data" });   /* صرف gzip */
    const k = await mcs({ op: "put" }); if (!k.ok) return reply(k);
    const r = await box({ op: "put", key: k.key, data, n, size: num(b.size, 1e9) }); if (!r.ok) return reply(r);
    const bk = { at: r.at, n, size: num(b.size, 1e9), copies: r.list.length, max: Math.max(...r.list.map((x) => x.n)) };
    await mcs({ op: "note", bk }); return reply({ ok: true, bk });
  }
  if (op === "list" || op === "get") {
    const k = await mcs({ op: "get" }); if (!k.ok) return reply(k);
    return reply(await box(op === "list" ? { op } : { op, key: k.key, at: num(b.at, 9e15) }));
  }
  return reply(await mcs({ op, n: num(b.n, 1e6) }));
}
