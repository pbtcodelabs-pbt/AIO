/* 🔐 MCS ذاتی خانہ (مالک کا حکم، 26 دسمبر 2026): My City Shines کا ذاتی / پیسوں کا ڈیٹا — کھاتہ، آمدن خرچ، بجٹ، بل، زکوٰۃ، ٹائم ٹیبل / ٹاسک، سالگرہ — اصل ریکارڈ سرور پر۔
   • خانہ اکاؤنٹ کی اندرونی ID (uid) کے نیچے، صرف اپنے لاگ اِن سیشن سے؛ کوئی عام / ایڈمن راستہ متن واپس نہیں دیتا۔
   • متن gzip + AES-GCM (AAD = مالک|خانہ) میں؛ چابی mcsvk میں (روز کے بیک اپ میں نہیں)، بیک اپ میں صرف لپٹی ہوئی چابی (agcfg vkwrap — سرور کی خفیہ چابی سے کھلتی ہے)۔
   • ہر لکھائی «میرے پاس کون سا ورژن تھا» کے ساتھ — پرانا ہو تو conflict، ایپ ملا کر دوبارہ بھیجتی ہے؛ پچھلے ورژن mcsvh میں (آخری 10 + 30 دن کا روز ایک)۔
   • تالا: PIN «بھول گئے» / ایجنٹ PIN / کوڈ سے بدلا یا کھلا ہو تو خانہ بند، جب تک جڑے ہوئے Google یا (4 ہندسے + مالک کی منظوری) سے تصدیق نہ ہو۔ اکاؤنٹ کا باقی حصہ کھلا رہتا ہے۔ */
const te = new TextEncoder(), td = new TextDecoder();
const PRE = ["mcsBG_v1_", "mcsTM_v1_", "mcsBD_v1_", "mcsIE_v1_", "mcsKhata_v1_", "mcsSB_v1_", "mcsZakat_v1_", "mcsFam_v1_"];
/* 👪 MCS#858 «My Family»: یہ خانہ عام sync میں کبھی نہیں جاتا (ایپ اسے فون کے کھلے حصے میں نہ لکھے) — صرف جب ایپ نام لے کر مانگے (only) */
const OWN = ["mcsFam_v1_"];
const MAX = 3000000, MAXENC = 1800000, MAXN = 120;
const okName = (n) => { const i = n.indexOf("|"); return i > 0 && PRE.includes(n.slice(0, i)) && n.length <= 160 && !/[\u0000-\u001f]/.test(n); };
const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const pipe = async (u, t) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(t)).arrayBuffer());
const aes = (raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
const seal = async (key, u, aad) => { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: te.encode(aad) }, key, u)), o = new Uint8Array(12 + c.length); o.set(iv); o.set(c, 12); return b64(o); };
const open = async (key, s, aad) => { const u = unb64(s); return new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: u.subarray(0, 12), additionalData: te.encode(aad) }, key, u.subarray(12))); };
async function wrapKey(env) {   /* بیک اپ والی لپٹی چابی کی چابی — سرور کی خفیہ چابی سے نکلتی ہے، کہیں لکھی نہیں جاتی */
  const s = env && env.SERVICE_ACCOUNT_JSON; if (!s) return null;
  const k = await crypto.subtle.importKey("raw", te.encode(String(typeof s === "string" ? s : JSON.stringify(s))), "HKDF", false, ["deriveBits"]);
  return aes(new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: te.encode("mcs-vault-wrap"), info: te.encode("v1") }, k, 256)));
}
export function vaultInit(S) {
  if (S._vi) return; S._vi = 1; const x = (q) => S.sql.exec(q);
  x("CREATE TABLE IF NOT EXISTS mcsv (uid TEXT, n TEXT, mob TEXT, own TEXT, ver INTEGER, enc TEXT, ts INTEGER, PRIMARY KEY (uid, n))");
  x("CREATE TABLE IF NOT EXISTS mcsvh (uid TEXT, n TEXT, own TEXT, ver INTEGER, enc TEXT, ts INTEGER, PRIMARY KEY (uid, n, ver))");
  x("CREATE TABLE IF NOT EXISTS mcsvk (id INTEGER PRIMARY KEY, k TEXT)");
  x("CREATE TABLE IF NOT EXISTS mcsvreq (id INTEGER PRIMARY KEY AUTOINCREMENT, uid TEXT, th TEXT UNIQUE, c TEXT, ts INTEGER, old INTEGER)");
  try { x("ALTER TABLE mcssess ADD COLUMN fv INTEGER DEFAULT 0"); } catch (e) {}
}
async function master(S) {
  if (S._vk) return S._vk;
  const row = () => S.sql.exec("SELECT k FROM mcsvk WHERE id = 1").toArray()[0];
  let r = row(); const wk = await wrapKey(S.env);
  if (!r) {   /* پہلی بار، یا بیک اپ سے بحالی کے بعد: لپٹی چابی ہو تو وہی کھولیں — نئی چابی کبھی پرانے ڈیٹا کے اوپر نہیں */
    const w = (S.sql.exec("SELECT v FROM agcfg WHERE k = 'vkwrap'").toArray()[0] || {}).v; let raw;
    if (w) { if (!wk) throw new Error("vault key"); raw = await open(wk, w, "vk"); }
    else { if (S.sql.exec("SELECT uid FROM mcsv LIMIT 1").toArray().length) throw new Error("vault key"); raw = crypto.getRandomValues(new Uint8Array(32)); }
    S.sql.exec("INSERT OR IGNORE INTO mcsvk (id, k) VALUES (1, ?)", b64(raw)); r = row();
  }
  const raw = unb64(r.k);
  if (wk) {   /* سرور کی خفیہ چابی بدل جائے تو نئی سے دوبارہ لپیٹیں */
    const w = (S.sql.exec("SELECT v FROM agcfg WHERE k = 'vkwrap'").toArray()[0] || {}).v; let ok = false;
    if (w) try { ok = b64(await open(wk, w, "vk")) === r.k; } catch (e) {}
    if (!ok) S.sql.exec("INSERT INTO agcfg (k, v) VALUES ('vkwrap', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", await seal(wk, raw, "vk"));
  }
  return (S._vk = await aes(raw));
}
/* 🛟 appbk.js: ہر گاہک کی نقل کی الگ چابی، اسی اصل چابی سے نکلتی ہے (کہیں لکھی نہیں جاتی) */
export async function vaultSub(S, label) {
  vaultInit(S); await master(S);
  const k = await crypto.subtle.importKey("raw", unb64(S.sql.exec("SELECT k FROM mcsvk WHERE id = 1").toArray()[0].k), "HKDF", false, ["deriveBits"]);
  return b64(new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: te.encode("app-backup"), info: te.encode(label) }, k, 256)));
}
const enc = async (S, own, n, s) => seal(await master(S), await pipe(te.encode(s), new CompressionStream("gzip")), own + "|" + n);
const dec = async (S, own, n, e) => td.decode(await pipe(await open(await master(S), e, own + "|" + n), new DecompressionStream("gzip")));

const m10 = (v) => String(v || "").replace(/\D/g, "").slice(-10);
const getU = (S, id) => { const r = S.sql.exec("SELECT data FROM mcsuser WHERE id = ?", id).toArray()[0]; if (!r) return null; try { const u = JSON.parse(r.data); return u.del ? null : u; } catch (e) { return null; } };
const putU = (S, u) => { const d = Object.assign({}, u); delete d._pwh; S.sql.exec("UPDATE mcsuser SET data = ? WHERE id = ?", JSON.stringify(d), u.id); };
/* اسی موبائل کے پہلے والے اکاؤنٹ کا ڈیٹا، جو ایڈمن کے ہٹانے کے بعد سنبھال کر رکھا ہے */
const orphan = (S, u) => { const m = m10(u.mobile); return m.length === 10 ? [...new Set(S.sql.exec("SELECT uid FROM mcsv WHERE mob = ? AND uid != ?", m, u.id).toArray().map((r) => r.uid))].filter((id) => !S.sql.exec("SELECT id FROM mcsuser WHERE id = ?", id).toArray().length) : []; };
const bad = (u, g) => (u.vbad || []).includes(g);
/* '' = کھلا · 'pin' = تصدیق چاہیے · 'old' = پہلے والے اکاؤنٹ کا ڈیٹا منظوری مانگتا ہے */
function lockOf(S, u, s) {
  if (s.fv) return "";
  if (orphan(S, u).length) return "old";
  if (s.via === "g" && u.gmail && !bad(u, u.gmail)) return "";
  if ((s.via === "p" || s.via === "g") && (!u.vlock || s.ts < u.vlock.a)) return "";   /* تالے سے پہلے کا لاگ اِن (بندے کا اپنا فون) کھلا رہے */
  return "pin";
}
/* PIN کسی کمزور راستے سے بدلا: اب سے خانہ بند (پہلی اور آخری بار کا وقت) */
export function vaultLock(S, u, now) { vaultInit(S); u.vlock = { a: (u.vlock && u.vlock.a) || now, z: now }; putU(S, u); }
/* 🔐 4 ہندسوں کا PIN بوجھنے والا: ایک دن میں 20 غلط (کہیں سے بھی) → نئے لاگ اِن پر خانہ بند؛ بندے کا اپنا چلتا فون متاثر نہیں */
export function vaultMiss(S, u, now) {
  const k = "vm:" + u.id; S.sql.exec("INSERT INTO mcsfail (k, n, ts) VALUES (?, 1, ?) ON CONFLICT (k) DO UPDATE SET n = CASE WHEN ? - mcsfail.ts < 86400000 THEN mcsfail.n + 1 ELSE 1 END, ts = CASE WHEN ? - mcsfail.ts < 86400000 THEN mcsfail.ts ELSE excluded.ts END", k, now, now, now);
  if (S.sql.exec("SELECT n FROM mcsfail WHERE k = ?", k).toArray()[0].n >= 20 && !u.vlock) vaultLock(S, u, now);
}
/* تالے کے دوران جوڑا گیا Gmail تصدیق نہیں مانا جاتا */
export function vaultGmail(S, u, gmail, trusted) { if (trusted || !u.vlock) return; u.vbad = [...new Set([...(u.vbad || []), gmail])]; }
export function vaultTrusted(S, u, th) { vaultInit(S); const s = S.sql.exec("SELECT via, ts, fv FROM mcssess WHERE tok = ?", th || "").toArray()[0]; return !!(s && !lockOf(S, u, s)); }
function unlock(S, u, th) {
  const s = S.sql.exec("SELECT via, ts FROM mcssess WHERE tok = ?", th).toArray()[0]; if (!s) return;
  S.sql.exec("UPDATE mcssess SET fv = 1 WHERE tok = ?", th); S.sql.exec("DELETE FROM mcsvreq WHERE th = ?", th);
  /* موجودہ PIN اسی بندے کو معلوم ہے (اسی سے لاگ اِن) → تالا ختم؛ تالے کے دوران بنے باقی سب غیر تصدیق شدہ سیشن بند */
  if (u.vlock && s.via === "p" && s.ts >= u.vlock.z) { S.sql.exec("DELETE FROM mcssess WHERE id = ? AND tok != ? AND ts >= ? AND COALESCE(fv, 0) = 0", u.id, th, u.vlock.a); delete u.vlock; putU(S, u); }
}
/* بندے نے خود اکاؤنٹ حذف کیا: تصدیق شدہ ہو تو سب مٹ؛ نہ ہو تو (شاید کوئی اور ہے) ڈیٹا بند پڑا رہے */
export function vaultDrop(S, u, trusted) {
  vaultInit(S); S.sql.exec("DELETE FROM mcsvreq WHERE uid = ?", u.id); if (!trusted) return;
  S.sql.exec("DELETE FROM mcsv WHERE uid = ?", u.id); S.sql.exec("DELETE FROM mcsvh WHERE uid = ?", u.id);
  try { S.sql.exec("DELETE FROM mcsubk WHERE uid = ?", u.id); } catch (e) {}
}
const mask = (g) => g.replace(/^(.{1,2})[^@]*(@.*)$/, "$1•••$2");

export async function vaultOp(S, b) {
  vaultInit(S); const now = Date.now(), J = (o) => Response.json(o);
  if (b.op === "vlist") return J({ ok: true, list: S.sql.exec("SELECT id, uid, c, ts, old FROM mcsvreq WHERE ts > ? ORDER BY ts DESC LIMIT 100", now - 7 * 864e5).toArray().map((r) => { const u = getU(S, r.uid); return u ? { id: r.id, sid: S.adminSlotOf(u.mobile) || S.staffSid(u.mobile) || S.sidGet(u.mobile) || "", name: u.name || "", mobile: u.mobile || "", district: u.district || "", c: r.c, ts: r.ts, old: r.old } : null; }).filter(Boolean) });
  if (b.op === "vok" || b.op === "vno") {
    const r = S.sql.exec("SELECT uid, th, c, old FROM mcsvreq WHERE id = ?", Number(b.id) || 0).toArray()[0], u = r && getU(S, r.uid);
    if (!r || !u || (b.op === "vok" && r.c !== String(b.c || ""))) return J({ ok: false, reason: "none" });
    if (b.op === "vno") {
      S.sql.exec("DELETE FROM mcsvreq WHERE id = ?", Number(b.id));
      if (r.old) for (const id of orphan(S, u)) S.sql.exec("UPDATE mcsv SET mob = '' WHERE uid = ?", id);   /* نمبر اب کسی اور کا ہے: پرانا ڈیٹا الگ پڑا رہے، نیا بندہ اپنا خانہ چلائے */
      return J({ ok: true });
    }
    if (!S.sql.exec("SELECT tok FROM mcssess WHERE tok = ?", r.th).toArray().length) { S.sql.exec("DELETE FROM mcsvreq WHERE id = ?", Number(b.id)); return J({ ok: false, reason: "gone" }); }
    if (r.old) for (const id of orphan(S, u)) {   /* پہلے والا ڈیٹا اسی اکاؤنٹ میں؛ نئے میں اسی نام کا خانہ ہو تو نیا رہے */
      S.sql.exec("UPDATE OR IGNORE mcsv SET uid = ? WHERE uid = ?", u.id, id); S.sql.exec("UPDATE mcsv SET mob = '' WHERE uid = ?", id);
    }
    unlock(S, u, r.th); try { S.finLog("vault_ok", { uid: u.id }); } catch (e) {}
    return J({ ok: true });
  }
  const s = b.th ? S.sql.exec("SELECT id, via, ts, fv FROM mcssess WHERE tok = ?", String(b.th)).toArray()[0] : null, u = s && getU(S, s.id);
  if (!u) return J({ ok: false, reason: "session" });
  /* 👪 MCS#858: چلتے لاگ اِن میں اپنا PIN دوبارہ — نیا سیشن نہیں بنتا؛ ہیش صرف ورکر کو (باہر کبھی نہیں)۔ روک: 15 منٹ میں 8، دن میں 25 غلط */
  if (b.op === "vpin" || b.op === "vpinbad" || b.op === "vpinok") {
    const kq = "vq:" + u.id, kd = "vd:" + u.id, cnt = (k, ms) => { const f = S.sql.exec("SELECT n, ts FROM mcsfail WHERE k = ?", k).toArray()[0]; return f && now - f.ts < ms ? f.n : 0; };
    const bump = (k, ms) => S.sql.exec("INSERT INTO mcsfail (k, n, ts) VALUES (?, 1, ?) ON CONFLICT (k) DO UPDATE SET n = CASE WHEN ? - mcsfail.ts < ? THEN mcsfail.n + 1 ELSE 1 END, ts = CASE WHEN ? - mcsfail.ts < ? THEN mcsfail.ts ELSE excluded.ts END", k, now, now, ms, now, ms);
    if (b.op === "vpinok") { S.sql.exec("DELETE FROM mcsfail WHERE k = ? OR k = ?", kq, kd); return J({ ok: true }); }
    if (b.op === "vpinbad") { const left = Math.max(0, 8 - cnt(kq, 9e5)); return J({ ok: false, reason: left ? "pin" : "wait", left }); }
    if (cnt(kq, 9e5) >= 8 || cnt(kd, 864e5) >= 25) return J({ ok: false, reason: "wait" });
    const h = (S.sql.exec("SELECT pwh FROM mcsuser WHERE id = ?", u.id).toArray()[0] || {}).pwh || ""; if (!h) return J({ ok: false, reason: "no_pw" });
    bump(kq, 9e5); bump(kd, 864e5);   /* پہلے گنیں، پھر جانچیں — ایک ساتھ بہت سی کوششیں روک سے نہ نکلیں */
    return J({ ok: true, pwh: h });
  }
  const uid = u.id, lk = lockOf(S, u, s);
  if (b.op === "vgoogle") {
    if (!b.gmail || lk === "old" || b.gmail !== u.gmail || bad(u, b.gmail)) return J({ ok: false, reason: "gmail" });
    unlock(S, u, String(b.th)); return J({ ok: true });
  }
  if (lk) {
    if (b.op === "vask") {
      if (!S.sql.exec("SELECT id FROM mcsvreq WHERE th = ?", String(b.th)).toArray().length) {
        if (S.sql.exec("SELECT COUNT(*) AS n FROM mcsvreq WHERE uid = ? AND ts > ?", uid, now - 864e5).toArray()[0].n >= 5) return J({ ok: false, reason: "wait" });
        S.sql.exec("INSERT INTO mcsvreq (uid, th, c, ts, old) VALUES (?, ?, ?, ?, ?)", uid, String(b.th), String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000)), now, lk === "old" ? 1 : 0);
      }
    }
    const q = S.sql.exec("SELECT c FROM mcsvreq WHERE th = ?", String(b.th)).toArray()[0];
    return J({ ok: b.op === "vask", reason: "locked", why: lk, g: lk === "pin" && u.gmail && !bad(u, u.gmail) ? mask(u.gmail) : "", c: q ? q.c : "" });
  }
  if (b.op === "vask") return J({ ok: true, open: true });
  if (b.op === "sync") {
    const have = b.have || {}, vers = {}, items = [], only = String(b.only || ""), pre = (n) => n.slice(0, n.indexOf("|"));
    for (const r of S.sql.exec("SELECT n, own, ver, enc FROM mcsv WHERE uid = ?", uid).toArray()) { if (only ? pre(r.n) !== only : OWN.includes(pre(r.n))) continue; vers[r.n] = r.ver; if (Number(have[r.n]) !== r.ver) items.push({ n: r.n, ver: r.ver, data: await dec(S, r.own, r.n, r.enc) }); }
    return J({ ok: true, vers, items });
  }
  if (b.op === "put") {
    const n = String(b.n || ""), data = String(b.data || ""), base = Number(b.base) || 0;
    if (!okName(n)) return J({ ok: false, reason: "key" });
    if (data.length > MAX) return J({ ok: false, reason: "size" });
    try { const v = JSON.parse(data); if (!v || typeof v !== "object") throw 0; } catch (e) { return J({ ok: false, reason: "data" }); }
    const e1 = await enc(S, uid, n, data); if (e1.length > MAXENC) return J({ ok: false, reason: "size" });
    /* یہاں سے نیچے کوئی await نہیں (سوائے conflict کے جواب کے): جانچ اور لکھائی ایک ہی سانس میں */
    const o = S.sql.exec("SELECT own, ver, enc, ts FROM mcsv WHERE uid = ? AND n = ?", uid, n).toArray()[0];
    if ((o ? o.ver : 0) !== base) return o ? J({ ok: false, reason: "conflict", ver: o.ver, data: await dec(S, o.own, n, o.enc) }) : J({ ok: false, reason: "conflict", ver: 0, data: "" });
    if (!o && S.sql.exec("SELECT COUNT(*) AS n FROM mcsv WHERE uid = ?", uid).toArray()[0].n >= MAXN) return J({ ok: false, reason: "size" });
    const top = S.sql.exec("SELECT MAX(ver) AS v FROM mcsvh WHERE uid = ? AND n = ?", uid, n).toArray()[0].v || 0, ver = Math.max(base, top) + 1;
    if (o) S.sql.exec("INSERT OR REPLACE INTO mcsvh (uid, n, own, ver, enc, ts) VALUES (?, ?, ?, ?, ?, ?)", uid, n, o.own, o.ver, o.enc, o.ts);
    S.sql.exec("INSERT INTO mcsv (uid, n, mob, own, ver, enc, ts) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (uid, n) DO UPDATE SET mob = excluded.mob, own = excluded.own, ver = excluded.ver, enc = excluded.enc, ts = excluded.ts", uid, n, m10(u.mobile), uid, ver, e1, now);
    const days = new Set(); S.sql.exec("SELECT ver, ts FROM mcsvh WHERE uid = ? AND n = ? ORDER BY ver DESC", uid, n).toArray().forEach((r, i) => { const d = Math.floor((r.ts + 5 * 3600e3) / 864e5); if (i < 10) { days.add(d); return; } if (days.has(d) || now - r.ts > 30 * 864e5) S.sql.exec("DELETE FROM mcsvh WHERE uid = ? AND n = ? AND ver = ?", uid, n, r.ver); else days.add(d); });
    return J({ ok: true, ver });
  }
  return J({ ok: false, reason: "bad_op" });
}
