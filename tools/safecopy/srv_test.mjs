// اصل worker.js کو node:sqlite والے نقلی Durable Object پر چلانا
import { DatabaseSync } from 'node:sqlite'; import { gzipSync, gunzipSync } from 'node:zlib'; import http from 'node:http'; import fs from 'node:fs';
const W = await import('file:///tmp/safecopy/wk/worker.mjs');
export const mkEnv = () => { const env = { SERVICE_ACCOUNT_JSON: '{"x":1}' };
  const ns = (C) => { const m = new Map(); return { m, idFromName: n => n, get: n => { if (!m.has(n)) { const db = new DatabaseSync(':memory:');
    const sql = { exec(q, ...a) { const a2 = a.map(x => x instanceof ArrayBuffer ? new Uint8Array(x) : x === undefined ? null : x); if (!a.length && /;\s*\S/.test(q)) { db.exec(q); return { toArray: () => [], [Symbol.iterator]: function*(){} }; } const st = db.prepare(q); let rows = []; if (/^\s*(select|pragma|with)/i.test(q)) rows = st.all(...a2); else st.run(...a2); return { toArray: () => rows, one: () => rows[0], [Symbol.iterator]: () => rows[Symbol.iterator]() }; }, get databaseSize() { return 0; } };
    const o = new C({ storage: { sql, transactionSync: f => f(), setAlarm() {}, getAlarm: async () => null, get: async () => undefined, put: async () => {} }, blockConcurrencyWhile: async f => f(), waitUntil() {}, id: { toString: () => n } }, env); o.__db = db; m.set(n, o); } const o = m.get(n); return { fetch: (u, i) => o.fetch(new Request(u, i)) }; } }; };
  env.MCS_STATS = ns(W.McsStats); env.APP_BK = ns(W.AppBk); env.AIO_DIAG = ns(W.AioDiag); return env; };
export const hit = async (env, path, b) => { const r = await W.default.fetch(new Request('https://x' + path, { method: 'POST', body: JSON.stringify(b), headers: { 'Content-Type': 'text/plain' } }), env, { waitUntil() {} }); return r.json(); };
export const adm = async (env, op, b) => (await env.MCS_STATS.get('mcs').fetch('https://s' + op, { method: 'POST', body: JSON.stringify(b) })).json();
if (process.argv[2] === 'test') {
  let bad = 0; const ok = (c, t, x) => { if (!c) bad++; console.log(c ? '✓' : '✗', t, c ? '' : JSON.stringify(x)); };
  const env = mkEnv(), gz = o => gzipSync(Buffer.from(JSON.stringify(o))).toString('base64').replace(/^H4sIAAAAAAAA/, 'H4sIAAAAAAAA');
  const reg = (dev, mobile, gmail, fp = '') => hit(env, '/aioid', { op: 'reg', app: 'AIO', dev, fp, name: 'Ali Raza', mobile, gmail });
  const bk = (id, dev, op, x) => hit(env, '/appbk', { app: 'AIO', id, dev, op, ...x });
  const T0 = Date.now(); let T = T0; Date.now = () => T; const tick = m => { T += m * 60000; };
  const a = await reg('DEVOLD111', '03001234567', 'a@g.com', 'fpA'); ok(/^AIO\d{5}$/.test(a.id), 'ID بنی', a);
  let r = await bk(a.id, 'DEVOLD111', 'put', { n: 50, size: 900, data: gz({ hello: 'دکان', n: 50 }) }); ok(r.ok, 'نقل بنی', r);
  r = await bk(a.id, 'DEVOLD111', 'put', { n: 50, size: 900, data: gz({}) + '' }); ok(!r.ok, 'ایک منٹ میں دوبارہ نہیں / چھوٹی رد', r);
  tick(20); r = await bk(a.id, 'WRONGDEV1', 'put', { n: 50, size: 900, data: gz({ z: 1, y: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx' }) }); ok(!r.ok && r.reason === 'none', 'دوسرا فون نقل نہیں رکھ سکتا', r);
  r = await bk(a.id, 'DEVOLD111', 'get', {}); ok(!r.ok && r.reason === 'no_ok', 'منظوری بغیر نقل نہیں ملتی', r);
  r = await hit(env, '/appbk', { app: 'MD', id: a.id, dev: 'DEVOLD111', op: 'st' }); ok(!r.ok, 'دوسری ایپ کے نام سے نہیں', r);
  r = await hit(env, '/appbk', { app: 'AIO', id: 'AIODR12345', dev: 'DEVOLD111', op: 'st' }); ok(!r.ok, 'AIODR رد', r);
  // نیا فون: پہلے سائن اپ، پھر بحالی
  { const pl = await adm(env, '/ent_admin', { op: 'pkglist', app: 'AIO' }); r = await adm(env, '/ent_admin', { op: 'aiogrant', app: 'AIO', aio: a.id, pkgId: ((pl.list || pl.pkgs || []).find(x => x.active !== false) || {}).id || '', days: 30, price: '100' }); ok(r.ok, 'پیکج لگا', [r, JSON.stringify(pl).slice(0, 300)]); }
  const n = await reg('DEVNEW222', '03001234567', 'a@g.com', 'fpB'); ok(n.id !== a.id, 'نئے فون کی الگ ID', n);
  r = await hit(env, '/aioid', { op: 'mvreq', app: 'AIO', dev: 'DEVNEW222', mobile: '03001234567', fp: 'fpB', cur: n.id, vc: 1 }); ok(r.ok && /^\d{4}$/.test(r.code), 'نمبر سے درخواست', r); const code = r.code;
  r = await hit(env, '/aioid', { op: 'mvst', app: 'AIO', dev: 'DEVNEW222' }); ok(!r.ok && r.reason === 'wait', 'انتظار', r);
  let L = await adm(env, '/ent_admin', { op: 'aionew', app: 'AIO' }), row = L.list.find(x => x.aio === a.id); ok(row && row.mv && row.mv.c === code && row.bk.bk.n === 50, 'ہیلپ ڈیسک میں درخواست + گنتی', row);
  r = await adm(env, '/ent_admin', { op: 'aiomove', app: 'AIO', aio: a.id, mvc: '0000' }); ok(!r.ok, 'غلط 4 ہندسے رد', r);
  r = await adm(env, '/ent_admin', { op: 'aiomove', app: 'AIO', aio: a.id, mvc: code }); ok(r.ok, 'منظوری', r);
  r = await hit(env, '/aioid', { op: 'mvst', app: 'AIO', dev: 'DEVNEW222' }); ok(r.ok && r.id === a.id && r.gmail === 'a@g.com', 'ID نئے فون پر', r);
  r = await hit(env, '/aioid', { op: 'me', id: a.id, dev: 'DEVOLD111' }); ok(r.reason === 'moved', 'پرانا فون: moved', r);
  r = await bk(a.id, 'DEVNEW222', 'st'); ok(r.ok && r.open === 1, 'اجازت کھلی', r);
  r = await bk(a.id, 'DEVOLD111', 'get'); ok(!r.ok, 'پرانے فون کو نقل نہیں', r);
  r = await bk(a.id, 'DEVNEW222', 'get'); ok(r.ok && JSON.parse(gunzipSync(Buffer.from(r.data, 'base64'))).hello === 'دکان', 'نقل ہوبہو واپس', r);
  L = await adm(env, '/ent_admin', { op: 'aionew', app: 'AIO' }); row = L.list.find(x => x.aio === a.id); ok(row.ent && row.ent.active, 'باقی دن بحال', row && row.ent); ok(!L.list.find(x => x.aio === n.id), 'خالی نئی ID فہرست سے ہٹی');
  // پرانا فون دوبارہ سائن اپ → نئے فون کا پیکج بند نہ ہو
  const o2 = await reg('DEVOLD111', '03001234567', 'a@g.com', 'fpA'); L = await adm(env, '/ent_admin', { op: 'aionew', app: 'AIO' }); row = L.list.find(x => x.aio === a.id); ok(o2.id !== a.id && row.ent.active, 'پرانے فون کا سائن اپ پیکج نہیں چھینتا', [o2, row.ent]);
  await bk(a.id, 'DEVNEW222', 'done', { n: 50 }); r = await bk(a.id, 'DEVNEW222', 'get'); ok(!r.ok, 'لگنے کے بعد اجازت ختم', r);
  // اسی فون پر دوبارہ انسٹال: نشان رہے
  const re = await reg('DEVNEW222', '03001234567', 'a@g.com', 'fpB'); r = await bk(a.id, 'DEVNEW222', 'ask'); ok(re.id === a.id && r.ok && r.code, 'دوبارہ انسٹال پر نقل ملتی ہے', [re, r]);
  r = await adm(env, '/appbk', { op: 'bkok', app: 'AIO', id: a.id, c: r.code }); ok(r.ok, 'اسی فون کی منظوری', r);
  // صرف ID سے
  r = await hit(env, '/aioid', { op: 'mvreq', app: 'AIO', dev: 'DEVTHIRD3', aio: a.id }); ok(r.ok && r.code, 'صرف ID سے درخواست', r);
  r = await hit(env, '/aioid', { op: 'mvreq', app: 'MA', dev: 'DEVTHIRD3', aio: 'MA12345' }); ok(!r.ok, 'مکتبہ میں ID والی راہ نہیں کھلی', r);
  r = await hit(env, '/aioid', { op: 'mvreq', app: 'AIO', dev: 'DEVTHIRD3', mobile: '03009999999' }); ok(r.reason === 'no_match', 'غلط نمبر', r);
  // چار نقلیں
  for (const [d, k] of [[1, 60], [1, 70], [3, 80], [4, 90], [1, 12]]) { tick(d * 1440); await bk(a.id, 'DEVNEW222', 'put', { n: k, size: 900 + k, data: gz({ k, pad: 'abcdefghijklmnopqrstuvwxyz' }) }); }
  r = await bk(a.id, 'DEVNEW222', 'list'); ok(r.list && r.list.length >= 3 && r.list.find(x => x.best).n === 90, 'چار نقلیں، خالی والی بہترین نہیں', r);
  // ID مٹائے → نقلیں بھی
  r = await hit(env, '/aioid', { op: 'del', id: a.id, dev: 'WRONGDEV9' }); ok(!r.ok && env.APP_BK.m.get('AIO|' + a.id).list().length > 0, 'غلط فون مٹا نہیں سکتا', r);
  r = await hit(env, '/aioid', { op: 'del', id: a.id, dev: 'DEVNEW222' }); ok(r.ok && env.APP_BK.m.get('AIO|' + a.id).list().length === 0, 'ID کے ساتھ نقلیں مٹیں', r);
  // مدرسہ / مکتبہ ویسے ہی
  for (const app of ['MD', 'MA']) { const m = await hit(env, '/aioid', { op: 'reg', app, dev: 'DEV' + app + '111', fp: 'f' + app, name: 'X Y', mobile: '0301000000' + (app === 'MD' ? 1 : 2) }); const p = await hit(env, '/appbk', { app, id: m.id, dev: 'DEV' + app + '111', op: 'put', n: 5, size: 90, data: gz({ a: 'abcdefghijklmnopqrstuvwxyz0123456789' }) }); const d = await hit(env, '/aioid', { op: 'reg', app, dev: 'DEVX' + app + '222', name: 'X Y', mobile: '0301000000' + (app === 'MD' ? 1 : 2) }); const q = await hit(env, '/aioid', { op: 'mvreq', app, dev: 'DEVX' + app + '222', mobile: '0301000000' + (app === 'MD' ? 1 : 2), vc: 1 }); ok(p.ok && d.reason === 'mobile_used' && q.code, app + ' پہلے جیسا', [m, p, d, q]); }
  console.log(bad ? '❌ ' + bad : '✅ سب پاس'); process.exit(bad ? 1 : 0);
}
