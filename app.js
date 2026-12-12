'use strict';
{
// ---------- helpers ----------
const KEY = 'sv-app-v1';
const $ = (s) => document.querySelector(s);
const pad = (n) => String(n).padStart(2, '0');
const dkey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => dkey(new Date());
const pdate = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = pdate(s); d.setDate(d.getDate() + n); return dkey(d); };
const diffDays = (a, b) => Math.round((pdate(b) - pdate(a)) / 864e5);
const monday = (s) => { const d = pdate(s); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return dkey(d); };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const WDL = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MON = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const fmtDate = (s) => { const d = pdate(s); return `${WDL[d.getDay()]}, ${d.getDate()}. ${MON[d.getMonth()]}`; };
const fmtShort = (s) => { const d = pdate(s); return `${WD[d.getDay()]} ${d.getDate()}.${d.getMonth() + 1}.`; };
const fmtTime = (ts) => { const d = new Date(ts); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const num = (v) => (Math.round(v * 100) / 100).toString().replace('.', ',');
const ago = (d) => { const n = diffDays(d, today()); return n <= 0 ? 'heute' : n === 1 ? 'gestern' : `vor ${n} Tagen`; };
const mmss = (s) => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;
const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
// remember when a field was last edited (used to merge two devices field by field)
const touch = (o, f) => { o.updated = Date.now(); o.ft = o.ft || {}; o.ft[f] = o.updated; };
const changed = () => { S.settings.changedAt = Date.now(); };

// ---------- storage ----------
const DEF = () => ({
  v: 1,
  settings: {
    start: today(), trainDays: [1, 3, 5], medMin: 20, medMode: 'atem',
    times: { med: '07:00', train: '17:30', check: '13:00', journal: '21:00', review: '18:00' },
    lastExport: null, plan: 'start', planStart: null,
  },
  workouts: [], active: null, meditations: [], journal: {}, checks: [], calm: [], triggers: [], reviews: {}, ladder: 1, welcomed: false, deleted: [], medRun: null, customEx: {}, exMod: {}, customPlans: {}, extra: null, audRun: null, musLog: [],
});
let S;
const SCHEMA = 2;
// --- type guards: everything that comes from storage or a backup file passes through these ---
const woKey = (w) => w.id || 's' + w.startedAt;
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o);
const isDay = (s) => typeof s === 'string' && /^\d{4}-\d\d-\d\d$/.test(s) && !isNaN(pdate(s).getTime());
const numOr = (v, d = null) => { if (v === null || v === undefined || v === '') return d; const n = Number(v); return Number.isFinite(n) ? n : d; };
const str = (v) => (typeof v === 'string' ? v : v == null ? '' : String(v));
const lvl = (v) => { const n = numOr(v); return n != null && n >= 1 && n <= 10 ? Math.round(n) : null; };
const J_TEXT = ['person', 'meaning', 'negative', 'expect', 'contact'];
const R_TEXT = ['surprise', 'wrong', 'next', 'who', 'portrait'];
function cleanSets(sets) {
  const out = {};
  if (!isObj(sets)) return out;
  Object.entries(sets).forEach(([id, arr]) => {
    if (!EX[id] || !Array.isArray(arr)) return;
    out[id] = arr.filter(isObj).map((x) => ({ kg: numOr(x.kg), reps: numOr(x.reps), done: !!x.done }));
  });
  return out;
}
function cleanActive(a) {
  if (!isObj(a) || !Array.isArray(a.exIds)) return null;
  const exIds = a.exIds.filter((id) => typeof id === 'string' && EX[id]);
  if (!exIds.length) return null;
  const sets = cleanSets(a.sets);
  exIds.forEach((id) => { if (!sets[id]) sets[id] = []; });
  const notes = {};
  if (isObj(a.notes)) exIds.forEach((id) => { if (a.notes[id] != null) notes[id] = str(a.notes[id]); });
  return Object.assign({}, a, {
    id: str(a.id) || uid(), date: isDay(a.date) ? a.date : today(), plan: str(a.plan).slice(0, 30) || 'start', day: str(a.day).trim().slice(0, 40) || 'A',
    week: Math.max(1, Math.round(numOr(a.week, 1))), phase: [1, 2, 3].includes(Number(a.phase)) ? Number(a.phase) : 1,
    exIds, xids: Array.isArray(a.xids) ? a.xids.filter((id) => exIds.includes(id)) : [],
    tg: isObj(a.tg) ? Object.fromEntries(Object.entries(a.tg).filter(([id, t]) => exIds.includes(id) && isObj(t)).map(([id, t]) => [id, cleanTg(Object.assign({}, t, { id }))])) : {},
    sets, notes, idx: Math.min(exIds.length - 1, Math.max(0, Math.round(numOr(a.idx, 0)))),
    before: lvl(a.before), after: lvl(a.after), note: str(a.note), startedAt: numOr(a.startedAt, Date.now()), finishing: !!a.finishing,
    act0: numOr(a.act0), act1: numOr(a.act1), past: !!a.past, groups: Array.isArray(a.groups) ? a.groups.filter((g) => GROUPS[g]) : [],
  });
}
function cleanJournal(j) {
  const o = Object.assign({}, j);
  J_TEXT.forEach((k) => { if (k in o) o[k] = str(o[k]); });
  const alt = Array.isArray(j.alt) ? j.alt : [];
  o.alt = [0, 1, 2].map((i) => str(alt[i]));
  const st = numOr(j.step);
  o.step = st != null && st >= 1 && st <= 5 ? Math.round(st) : null;
  o.more = Array.isArray(j.more) ? j.more.filter(isObj).slice(0, 30).map((x) => ({ p: str(x.p), m: str(x.m) })) : [];
  o.updated = numOr(j.updated, 0);
  o.ft = isObj(j.ft) ? Object.fromEntries(Object.entries(j.ft).filter(([, v]) => Number.isFinite(v))) : {};
  return o;
}
function cleanReview(r) {
  const o = Object.assign({}, r);
  R_TEXT.forEach((k) => { if (k in o) o[k] = str(o[k]); });
  o.updated = numOr(r.updated, 0);
  o.ft = isObj(r.ft) ? Object.fromEntries(Object.entries(r.ft).filter(([, v]) => Number.isFinite(v))) : {};
  return o;
}
const cleanMap = (m, fn) => Object.fromEntries(Object.entries(isObj(m) ? m : {}).filter(([k, v]) => isDay(k) && isObj(v)).map(([k, v]) => [k, fn(v)]));
// Fill in defaults, upgrade older saved shapes and drop anything malformed. Keeps every valid key and id.
function normalize(raw) {
  const d = DEF();
  if (!isObj(raw)) return d;
  const s = Object.assign(d, raw);
  s.customEx = cleanCustom(raw.customEx); regCustom(s.customEx); // before the sets are cleaned
  s.exMod = cleanExMod(raw.exMod); applyExMod(s.exMod, s.customEx);
  s.customPlans = cleanPlans(raw.customPlans);
  const rs = isObj(raw.settings) ? raw.settings : {}, def = DEF().settings;
  const times = {};
  Object.keys(def.times).forEach((k) => { const t = isObj(rs.times) ? rs.times[k] : null; times[k] = typeof t === 'string' && /^\d\d:\d\d$/.test(t) ? t : def.times[k]; });
  const mm = numOr(rs.medMin);
  s.settings = Object.assign({}, def, rs, {
    start: isDay(rs.start) ? rs.start : def.start,
    trainDays: Array.isArray(rs.trainDays) ? [...new Set(rs.trainDays.map(Number).filter((x) => Number.isInteger(x) && x >= 0 && x <= 6))].sort() : def.trainDays,
    medMin: mm != null && mm >= 1 && mm <= 120 ? mm : def.medMin,
    medMode: MODES[rs.medMode] ? rs.medMode : def.medMode,
    medSrc: rs.medSrc === 'audio' ? 'audio' : 'timer',
    plan: typeof rs.plan === 'string' && (PLANS[rs.plan] || s.customPlans[rs.plan]) ? rs.plan : 'start',
    planStart: isDay(rs.planStart) ? rs.planStart : null,
    warmup: isObj(rs.warmup) && EX[rs.warmup.id] && EX[rs.warmup.id].kind === 'cardio' ? { id: rs.warmup.id, min: Math.min(60, Math.max(1, Math.round(numOr(rs.warmup.min, 10)))) } : null,
    times,
    lastExport: isDay(rs.lastExport) ? rs.lastExport : null,
    encBackup: rs.encBackup === undefined ? true : !!rs.encBackup,
    changedAt: numOr(rs.changedAt, 0),
  });
  const arr = (k) => (Array.isArray(raw[k]) ? raw[k].filter(isObj) : []);
  s.workouts = arr('workouts').filter((w) => isDay(w.date)).map((w) => {
    const startedAt = numOr(w.startedAt, pdate(w.date).getTime());
    return Object.assign({}, w, {
      id: str(w.id), plan: str(w.plan).slice(0, 30) || 'start', day: str(w.day).trim().slice(0, 40) || 'A', week: Math.max(1, Math.round(numOr(w.week, 1))),
      phase: [1, 2, 3].includes(Number(w.phase)) ? Number(w.phase) : 1, sets: cleanSets(w.sets),
      before: lvl(w.before), after: lvl(w.after), note: str(w.note), startedAt, endedAt: numOr(w.endedAt, startedAt),
      gymFrom: numOr(w.gymFrom), gymTo: numOr(w.gymTo), gymSrc: GYM_SRC[w.gymSrc] ? w.gymSrc : null,
      groups: Array.isArray(w.groups) ? w.groups.filter((g) => GROUPS[g] || g === 'cardio').slice(0, 8) : [], quick: !!w.quick,
    });
  });
  s.meditations = arr('meditations').filter((m) => isDay(m.date)).map((m) => Object.assign({}, m, {
    min: Math.max(0, Math.round(numOr(m.min, 0))), mode: MODES[m.mode] || m.mode === 'audio' ? m.mode : 'atem', ts: numOr(m.ts, pdate(m.date).getTime()), title: str(m.title).slice(0, 80), theme: str(m.theme).slice(0, 20),
  }));
  s.checks = arr('checks').filter((c) => numOr(c.ts) != null && lvl(c.level) != null).map((c) => Object.assign({}, c, { ts: Number(c.ts), level: lvl(c.level) }));
  s.calm = arr('calm').filter((c) => numOr(c.ts) != null).map((c) => ({ ts: Number(c.ts), logged: !!c.logged }));
  s.triggers = arr('triggers').filter((x) => numOr(x.ts) != null).map((x) => Object.assign({}, x, {
    ts: Number(x.ts), situation: str(x.situation), assumption: str(x.assumption), action: str(x.action), alt: str(x.alt),
    body: Array.isArray(x.body) ? x.body.map(str).filter(Boolean) : [], intensity: lvl(x.intensity),
  }));
  s.journal = cleanMap(raw.journal, cleanJournal);
  s.reviews = cleanMap(raw.reviews, cleanReview);
  s.active = cleanActive(raw.active);
  const mr = raw.medRun;
  s.medRun = isObj(mr) && numOr(mr.total) > 0 && numOr(mr.end) != null && MODES[mr.mode]
    ? { total: Number(mr.total), end: Number(mr.end), mode: mr.mode, paused: !!mr.paused, left: Math.max(0, numOr(mr.left, 0)), date: isDay(mr.date) ? mr.date : today() } : null;
  const xe = raw.extra;
  s.extra = isObj(xe) && isDay(xe.date) && Array.isArray(xe.ids) ? { date: xe.date, ids: [...new Set(xe.ids.filter((id) => typeof id === 'string' && EX[id]))] } : null;
  const ar = raw.audRun;
  s.audRun = isObj(ar) && numOr(ar.played) > 0 ? { name: str(ar.name).slice(0, 80), theme: str(ar.theme).slice(0, 20), played: Number(ar.played), date: isDay(ar.date) ? ar.date : today() } : null;
  // when training music played: [[from, to], …] of the last days, for the time in the gym
  s.musLog = (Array.isArray(raw.musLog) ? raw.musLog : []).filter((x) => Array.isArray(x) && Number.isFinite(x[0]) && Number.isFinite(x[1]) && x[1] >= x[0] && Date.now() - x[1] < 4 * 864e5).slice(-60).map((x) => [x[0], x[1]]);
  const ld = numOr(raw.ladder, 1);
  s.ladder = ld >= 1 && ld <= 5 ? Math.round(ld) : 1;
  s.welcomed = !!raw.welcomed;
  s.deleted = Array.isArray(raw.deleted) ? [...new Set(raw.deleted.map(str).filter(Boolean))] : [];
  s.workouts = s.workouts.filter((w) => !s.deleted.includes(woKey(w)));
  if (typeof s._bpw !== 'string' || !s._bpw) delete s._bpw;
  s.v = SCHEMA;
  return s;
}

// IndexedDB is the main store; localStorage keeps a mirror copy.
const DB_NAME = 'staerke', STORE = 'kv';
let dbp = null;
function getDB() {
  if (!dbp) {
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  return dbp;
}
async function idbGet(k) {
  const db = await getDB();
  return new Promise((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
}
async function idbSet(k, v) {
  const db = await getDB();
  return new Promise((res, rej) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}
async function idbDel(k) {
  const db = await getDB();
  return new Promise((res, rej) => { const t = db.transaction(STORE, 'readwrite'); t.objectStore(STORE).delete(k); t.oncomplete = () => res(); t.onerror = () => rej(t.error); });
}
const parse = (txt) => { try { return JSON.parse(txt || 'null'); } catch (e) { return null; } };
// ---------- app lock state ----------
// With the lock on, the state is stored AES-GCM encrypted with a random data key (DK).
// DK only lives in memory while unlocked; on disk it is wrapped by the PIN and, optionally, the fingerprint.
const LOCK_KEY = 'sv-lock';
let LOCK = null;     // lock record (salt, wrapped keys, settings) or null when the lock is off
let DK = null;       // data key, in memory only while unlocked
let LOCKED = false;
const te = (s) => new TextEncoder().encode(s);
const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
async function encStore(json, savedAt) {
  if (!LOCK) return json;
  if (!DK) throw new Error('locked');
  const iv = rnd(12);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, DK, te(json));
  return JSON.stringify({ enc: 'sv-aes-gcm', savedAt, iv: b64(iv), data: b64(ct) });
}
async function decStore(txt) {
  const o = parse(txt);
  if (!o || o.enc !== 'sv-aes-gcm') return o; // plain (lock was off when saved)
  if (!DK) throw new Error('locked');
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(o.iv) }, DK, unb64(o.data));
  return JSON.parse(new TextDecoder().decode(pt));
}
async function readRaw() {
  let a = null, b = null;
  try { a = await idbGet('state'); } catch (e) { /* IndexedDB unavailable */ }
  try { b = localStorage.getItem(KEY); } catch (e) { /* ignore */ }
  const pa = parse(a), pb = parse(b);
  // take whichever copy was saved last (old v1 data has no savedAt and lives only in localStorage)
  const raw = pa && pb ? ((pa.savedAt || 0) >= (pb.savedAt || 0) ? a : b) : (a || b);
  return { raw, inIdb: !!a };
}
async function load() {
  try { LOCK = (await idbGet('lock')) || null; } catch (e) { /* ignore */ }
  if (!LOCK) { try { LOCK = parse(localStorage.getItem(LOCK_KEY)); } catch (e) { /* ignore */ } }
  if (LOCK) { LOCKED = true; return; }
  const { raw, inIdb } = await readRaw();
  S = normalize(parse(raw));
  if (raw && !inIdb) save(); // first run of v2: copy existing data into IndexedDB
}
let saveChain = Promise.resolve();
function save() {
  if (!S || LOCKED) return saveChain;
  S.savedAt = Date.now();
  const json = JSON.stringify(S), at = S.savedAt;
  // chained so writes never land out of order (encryption is async)
  saveChain = saveChain.then(async () => {
    const out = await encStore(json, at);
    let ok = false;
    try { localStorage.setItem(KEY, out); ok = true; } catch (e) { /* mirror failed */ }
    try { await idbSet('state', out); } catch (e) { if (!ok) toast('Speichern fehlgeschlagen'); }
  }).catch(() => toast('Speichern fehlgeschlagen'));
  return saveChain;
}
let saveT;
const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(save, 350); };
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

// ---------- backup crypto (AES-GCM 256, key from password via PBKDF2-SHA256) ----------
const PW_KEY = 'sv-backup-pw';
const ITER = 310000;
function b64(buf) { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function deriveKey(pw, salt, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function makeBackup(pw) {
  const head = { format: 'staerke-backup', v: 1, created: new Date().toISOString(), schema: SCHEMA };
  const st = Object.assign({}, S, { _bpw: undefined }); // never put the saved backup password into a backup
  if (!pw) return JSON.stringify(Object.assign(head, { enc: null, state: st }));
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(pw, salt, ITER);
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(st)));
  return JSON.stringify(Object.assign(head, { enc: 'AES-GCM-256', kdf: 'PBKDF2-SHA256', iter: ITER, salt: b64(salt), iv: b64(iv), data: b64(ct) }));
}
async function openBackup(f, pw) {
  const key = await deriveKey(pw, unb64(f.salt), f.iter);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(f.iv) }, key, unb64(f.data));
  return JSON.parse(new TextDecoder().decode(pt));
}
// with the lock on, the remembered backup password lives inside the encrypted state
const savedPw = () => { if (S && S._bpw) return S._bpw; try { return localStorage.getItem(PW_KEY) || ''; } catch (e) { return ''; } };
const jFilled = (j) => !!j && (J_TEXT.some((k) => str(j[k]).trim()) || (Array.isArray(j.alt) && j.alt.some((a) => str(a).trim())) || (Array.isArray(j.more) && j.more.some((x) => x && str(x.p).trim())) || j.step != null);
// all good moments of one day: [{p, m}], empty ones left out
const jMoments = (j) => (j ? [{ p: str(j.person), m: str(j.meaning) }].concat(Array.isArray(j.more) ? j.more.map((x) => ({ p: str(x && x.p), m: str(x && x.m) })) : []).filter((x) => x.p.trim() || x.m.trim()) : []);
const countOf = (st) => ({
  ch: (st.checks || []).length, tr: (st.triggers || []).length, rv: Object.keys(st.reviews || {}).length,
  wo: (st.workouts || []).length,
  jr: Object.values(st.journal || {}).filter(jFilled).length,
  md: (st.meditations || []).length,
});
const countTxt = (c) => `${c.wo} ${c.wo === 1 ? 'Training' : 'Trainings'}, ${c.jr} Tagebuch-${c.jr === 1 ? 'Eintrag' : 'Einträge'}, ${c.md} ${c.md === 1 ? 'Meditation' : 'Meditationen'}`
  + (c.ch || c.tr || c.rv ? `, ${c.ch} Anspannungs-${c.ch === 1 ? 'Wert' : 'Werte'}, ${c.tr} ${c.tr === 1 ? 'Moment' : 'Momente'}, ${c.rv} ${c.rv === 1 ? 'Rückblick' : 'Rückblicke'}` : '');

// Merge an imported state into the current one without losing anything.
function mergeState(cur, inc) {
  const out = normalize(JSON.parse(JSON.stringify(cur)));
  const fresh = cur.workouts.length + Object.keys(cur.journal).length + cur.meditations.length === 0;
  const union = (x, y, key) => { const m = new Map(); x.concat(y).forEach((it) => { const k = key(it); if (!m.has(k)) m.set(k, it); }); return [...m.values()]; };
  const ts = (k) => (p, q) => (p[k] || 0) - (q[k] || 0);
  // deleted trainings stay deleted; an edited copy wins over the unedited one
  out.deleted = [...new Set((cur.deleted || []).concat(inc.deleted || []))];
  const wm = new Map();
  cur.workouts.concat(inc.workouts).forEach((w) => { const k = woKey(w), o = wm.get(k); if (!o || (w.edited || 0) > (o.edited || 0)) wm.set(k, w); });
  out.workouts = [...wm.values()].filter((w) => !out.deleted.includes(woKey(w))).sort(ts('startedAt'));
  out.meditations = union(cur.meditations, inc.meditations, (x) => x.ts || `${x.date}-${x.min}`).sort(ts('ts'));
  out.checks = union(cur.checks, inc.checks, (x) => x.ts).sort(ts('ts'));
  out.calm = union(cur.calm, inc.calm, (x) => x.ts).sort(ts('ts'));
  out.triggers = union(cur.triggers, inc.triggers, (x) => x.ts).sort(ts('ts'));
  Object.entries(inc.journal).forEach(([d, j]) => { const c = out.journal[d]; out.journal[d] = c ? mergeEntry(c, j, J_TEXT, true) : j; });
  Object.entries(inc.reviews).forEach(([k, r]) => { const c = out.reviews[k]; out.reviews[k] = c ? mergeEntry(c, r, R_TEXT, false) : r; });
  out.ladder = Math.max(cur.ladder || 1, inc.ladder || 1);
  out.customEx = Object.assign({}, inc.customEx || {}, out.customEx);
  out.exMod = Object.assign({}, inc.exMod || {}, out.exMod);
  out.customPlans = Object.assign({}, inc.customPlans || {}, out.customPlans);
  // settings: the side that changed them last wins; a fresh device takes them over
  if (fresh || (inc.settings.changedAt || 0) > (cur.settings.changedAt || 0)) out.settings = Object.assign({}, inc.settings);
  if (fresh) out.welcomed = true;
  out.settings.start = cur.settings.start < inc.settings.start ? cur.settings.start : inc.settings.start;
  const le = [cur.settings.lastExport, inc.settings.lastExport].filter(Boolean).sort();
  out.settings.lastExport = le.length ? le[le.length - 1] : null;
  out.settings.encBackup = cur.settings.encBackup; // device setting, never switched off by an import
  if (!out.active && inc.active) out.active = inc.active;
  return out;
}
// Text written on two devices: the newer edit wins if it is just an edit of the other text;
// if both texts are different, both are kept so nothing gets lost.
const OTHER = '\n\n– vom anderen Gerät –\n';
function pickText(a, ta, b, tb) {
  const A = str(a), B = str(b);
  if (!B.trim()) return [A, ta];
  if (!A.trim()) return [B, tb];
  if (A === B || A.includes(B) || B.includes(A)) return ta >= tb ? [A, ta] : [B, tb];
  return ta >= tb ? [A + OTHER + B, ta] : [B + OTHER + A, tb];
}
function mergeEntry(c, i, fields, withAlt) {
  const m = Object.assign({}, i, c), ft = {};
  const t = (e, f) => (e.ft && e.ft[f]) || e.updated || 0;
  fields.forEach((f) => {
    if (c[f] == null && i[f] == null) return;
    const [v, ts] = pickText(c[f], t(c, f), i[f], t(i, f));
    m[f] = v; ft[f] = ts;
  });
  if (withAlt) {
    const tc = t(c, 'alt'), ti = t(i, 'alt');
    m.alt = [0, 1, 2].map((k) => pickText((c.alt || [])[k], tc, (i.alt || [])[k], ti)[0]);
    ft.alt = Math.max(tc, ti);
    const sc = t(c, 'step'), si = t(i, 'step');
    m.step = si > sc && i.step != null ? i.step : c.step != null ? c.step : i.step;
    ft.step = Math.max(sc, si);
    const mc = t(c, 'more'), mi = t(i, 'more'), hc = (c.more || []).length, hi = (i.more || []).length;
    m.more = (hi && (mi > mc || !hc) ? i.more : c.more) || [];
    ft.more = Math.max(mc, mi);
  }
  m.ft = ft;
  m.updated = Math.max(c.updated || 0, i.updated || 0);
  return m;
}
// the newest entry on this device (to warn when a backup is older)
function newestEntry(st) {
  return Math.max(0, ...st.workouts.map((x) => x.endedAt || 0), ...st.meditations.map((x) => x.ts || 0), ...st.checks.map((x) => x.ts),
    ...st.triggers.map((x) => x.ts), ...Object.values(st.journal).map((j) => j.updated || 0), ...Object.values(st.reviews).map((r) => r.updated || 0));
}

let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 2200);
}
const buzz = (p) => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* ignore */ } };

// ---------- sound ----------
let AC;
function bell(vol = 0.3) {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    const t = AC.currentTime;
    [[392, 1, 5], [392 * 2.76, 0.4, 3], [392 * 5.4, 0.18, 1.8]].forEach(([f, a, d]) => {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * a, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d + 0.1);
    });
  } catch (e) { /* no audio */ }
}
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
    else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch (e) { /* ignore */ }
}

// ---------- program ----------
const TARGETS = {
  main: { 1: [3, 8, 12], 2: [3, 5, 8], 3: [4, 3, 6] },
  acc: { 1: [3, 8, 12], 2: [3, 8, 12], 3: [3, 6, 10] },
  core: { 1: [3, 8, 10], 2: [3, 10, 12], 3: [3, 10, 12] },
  carry: { 1: [3, 30, 40], 2: [3, 40, 50], 3: [3, 40, 60] },
  cardio: { 1: [1, 10, 10], 2: [1, 10, 10], 3: [1, 10, 10] },
};
const RIR = { 1: '3–4', 2: '2–3', 3: '1–2' };
const weekNo = (d = today()) => Math.max(1, Math.floor(diffDays(monday(S.settings.start), monday(d)) / 7) + 1);
const phaseOf = (w) => (w <= 4 ? 1 : w <= 12 ? 2 : 3);
const PHASE_NAME = { 1: 'Wiedereinstieg', 2: 'Aufbau', 3: 'Kraft' };
const PHASE_INFO = {
  2: 'Ab jetzt Langhantel-Kniebeuge statt Goblet. Grundübungen schwerer mit 5–8 Wiederholungen und 2–3 Wiederholungen Reserve. Das Startgewicht für die Langhantel schlägt die App aus deiner Goblet-Kniebeuge vor.',
  3: 'Kraftphase: wenige, schwere Wiederholungen (3–6) mit 1–2 Reserve. Alle 6–8 Wochen eine leichte Woche einlegen.',
};
const dayList = (day, ph) => (day === 'A' ? [ph === 1 ? 'goblet' : 'squat', 'bench', 'row', 'rdl', 'deadbug'] : ['trapbar', 'ohp', 'latpull', 'lunge', 'farmer']);
const target = (id, ph) => { const k = EX[id].kind, [sets, lo, hi] = (TARGETS[k] || TARGETS.acc)[ph]; return { sets, lo, hi, rir: k === 'cardio' ? '' : RIR[ph] }; };
const repUnit = (id) => EX[id].repUnit || 'Wdh.';
// last done sets of an exercise; with ctx the same plan day counts first ("exact"), else any earlier one
function lastSets(id, ctx) {
  let any = null;
  for (let i = S.workouts.length - 1; i >= 0; i--) {
    const w = S.workouts[i], s = w.sets[id];
    if (!s || !s.some((x) => x.done)) continue;
    const r = { date: w.date, sets: s.filter((x) => x.done) };
    if (!ctx || ((w.plan || 'start') === ctx.plan && w.day === ctx.day)) return Object.assign(r, { exact: true });
    if (!any) any = r;
  }
  return any ? Object.assign(any, { exact: false }) : null;
}
const roundInc = (kg, inc) => Math.max(inc || 1, Math.round(kg / (inc || 1)) * (inc || 1));
const PAUSE_DAYS = 10;
const daysSinceTraining = () => { const l = S.workouts[S.workouts.length - 1]; return l ? diffDays(l.date, today()) : null; };
function suggest(id, ph, tg, ctx) {
  const ex = EX[id], t = tg || target(id, ph), last = lastSets(id, ctx);
  // cardio: the planned minutes, no progression
  if (ex.kind === 'cardio') return { kg: null, reps: t.lo, note: last ? `Letztes Mal ${last.sets.map((s) => s.reps).join(' / ')} Min.` : 'Locker einlaufen, du solltest noch sprechen können.' };
  if (!last && id === 'squat') {
    const g = lastSets('goblet');
    if (g) {
      const gk = Math.max(...g.sets.map((x) => Number(x.kg) || 0));
      const kg = Math.max(20, roundInc(gk * 1.5, 2.5));
      return { kg, reps: t.lo, note: `Erstes Mal mit Langhantel. Startvorschlag aus deiner Goblet-Kniebeuge (${num(gk)} kg): <b>${num(kg)} kg</b>. Vorher mit leerer Stange (20 kg) aufwärmen.`, prev: `Erstes Mal mit Langhantel (Goblet zuletzt ${num(gk)} kg). Vorher mit leerer Stange (20 kg) aufwärmen.` };
    }
  }
  if (!last) return { kg: null, reps: t.lo, note: ex.bw ? 'Erstes Mal: sauber und langsam ausführen, Wiederholungen herantasten.' : 'Erstes Mal: leicht starten und das Gewicht herantasten.' };
  const kg = Math.max(...last.sets.map((s) => Number(s.kg) || 0));
  const reps = last.sets.map((s) => s.reps);
  const allTop = last.sets.length >= t.sets && last.sets.every((s) => Number(s.reps) >= t.hi);
  const lastTxt = ex.bw ? reps.join(' / ') : `${num(kg)} ${ex.unit} × ${reps.join(' / ')}`;
  // last time from another plan day with a different rep range: convert the weight (Epley estimate, 5 % margin)
  if (!last.exact && !ex.bw && kg > 0) {
    const lr = Math.max(...last.sets.map((s) => Number(s.reps) || 0));
    if (lr > 0 && Math.abs(lr - t.lo) > 2) {
      const inc = ex.inc || 1, kg2 = Math.max(inc, Math.floor((kg * (1 + lr / 30)) / (1 + t.lo / 30) * 0.95 / inc) * inc);
      return { kg: kg2, reps: t.lo, note: `Letztes Mal ${lastTxt}, mit anderer Wiederholungszahl. Umgerechnet auf ${t.lo} Wdh.: <b>${num(kg2)} ${ex.unit}</b>.`, prev: `Letztes Mal ${lastTxt}.` };
    }
  }
  if (allTop && !ex.bw) return { kg: kg + ex.inc, reps: t.lo, note: `Letztes Mal ${lastTxt}. Alle Sätze geschafft: <b>heute +${num(ex.inc)} kg</b>.`, prev: `Letztes Mal ${lastTxt}.` };
  if (allTop && ex.bw) { const up = ex.kind === 'carry' ? 5 : 2; return { kg: null, reps: Math.max(...reps.map((r) => Number(r) || 0)) + up, note: `Letztes Mal ${lastTxt}. Alles geschafft: <b>heute +${up} ${repUnit(id)}</b>${ex.kind === 'carry' ? '' : ' oder langsamer ausführen'}.` }; }
  return { kg: ex.bw ? null : kg, reps: Math.min(t.hi, Math.max(t.lo, Number(reps[0]) || t.lo)), note: `Letztes Mal ${lastTxt}.`, prev: `Letztes Mal ${lastTxt}.` };
}
function startWorkout(day, before, opt = {}) {
  let P = curPlan();
  const keys = planDays(P), groups = (opt.groups || []).filter((g) => GROUPS[g]);
  if (!groups.length && !keys.includes(day)) day = nextDay();
  const ph = planPhase(P);
  let plan;
  if (groups.length) { plan = freeList(groups, opt.drop).map((id) => Object.assign({ id, rest: EX[id].rest }, target(id, ph))); P = { id: 'frei' }; day = groupsLabel(groups); }
  else plan = dayPlan(P, day);
  const wu = warmTg();
  if (wu && !plan.some((t) => t.id === wu.id)) plan = [wu].concat(plan);
  if (!plan.length) { toast('An diesem Tag sind keine Übungen übrig. Pass den Plan an.'); return; }
  const date = opt.date || today();
  const w = weekNo(date), ids = plan.map((x) => x.id), sets = {}, notes = {}, tg = {};
  plan.forEach((t) => { tg[t.id] = t; });
  const xids = extrasToday().filter((id) => !ids.includes(id));
  xids.forEach((id) => { tg[id] = Object.assign({ id, rest: EX[id].rest }, target(id, ph)); });
  ids.push(...xids);
  const gap = daysSinceTraining(), easy = !opt.date && gap != null && gap >= PAUSE_DAYS, dl = !groups.length && isDeload(P);
  ids.forEach((id) => {
    const t = tg[id], s = suggest(id, ph, t, { plan: P.id, day });
    // after a long break or in a light week: about 10 % lighter
    if (easy && s.kg) { s.kg = roundInc(s.kg * 0.9, EX[id].inc); s.note = `Nach ${gap} Tagen Pause heute etwa 10 % leichter: <b>${num(s.kg)} ${EX[id].unit}</b>. ${s.prev || ''}`; }
    else if (dl && s.kg) { s.kg = roundInc(s.kg * 0.9, EX[id].inc); s.note = `Leichte Woche: etwa 10 % leichter, <b>${num(s.kg)} ${EX[id].unit}</b>. ${s.prev || ''}`; }
    notes[id] = s.note;
    sets[id] = Array.from({ length: t.sets }, () => ({ kg: s.kg, reps: s.reps, done: false }));
  });
  S.active = { id: uid(), plan: P.id, date, day, week: w, phase: ph, exIds: ids, xids, tg, sets, notes, idx: 0, before, startedAt: Date.now(), past: !!opt.date, groups };
  S.extra = null;
  save();
}

// ---------- router ----------
const ROUTES = ['heute', 'training', 'tagebuch', 'mehr', 'meditation', 'rueckblick', 'schatz', 'verlauf', 'einstellungen', 'plan', 'zeit', 'bilder', 'plaene', 'lesen', 'planedit', 'nachtragen', 'uebungen'];
const TAB_OF = { heute: 'heute', training: 'training', meditation: 'med', tagebuch: 'tagebuch', plaene: 'training', planedit: 'training', uebungen: 'training', lesen: 'tagebuch' };
let route = 'heute', lastRoute = null;
const ENTER = {
  tagebuch: () => { jDate = jPending && jPending <= today() ? jPending : today(); jPending = null; jStep = 0; },
  meditation: () => { if (!MED) MEDSEL = {}; audEditing = false; },
  rueckblick: () => { rvWeek = null; rvWeek = reviewWeek(); },
};
let observers = [];
function go(r) { if (location.hash !== '#' + r) location.hash = r; else render(); }
function render() {
  if (S && (S.exMod !== XM.mod || S.customEx !== XM.cust)) applyExMod(S.exMod, S.customEx);
  if (LOCKED) {
    document.body.classList.add('immersive');
    $('#view').innerHTML = vLock();
    if (LOCK.bio && !bioTried) { bioTried = true; setTimeout(bioUnlock, 350); } // offer the fingerprint once per lock
    return;
  }
  if (!S) return; // still loading
  const h = (location.hash || '').replace('#', '');
  route = ROUTES.includes(h) ? h : 'heute';
  if (route !== lastRoute) { if (ENTER[route]) ENTER[route](); lastRoute = route; }
  observers.forEach((o) => o.disconnect()); observers = [];
  document.body.classList.toggle('immersive', route === 'meditation' && (!!MED || !!AUD));
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === (TAB_OF[route] || 'mehr')));
  try {
    $('#view').innerHTML = VIEWS[route]();
    if (AFTER[route]) AFTER[route]();
  } catch (e) {
    console.error(e);
    $('#view').innerHTML = `<h1>Hoppla</h1><article class="card"><p class="small">Diese Ansicht ließ sich nicht anzeigen. Deine Einträge sind davon nicht betroffen.</p>
      <p class="tiny">${esc(e && e.message)}</p><div class="row wrap"><a class="btn" href="#heute">Zu Heute</a><a class="btn ghost" href="#einstellungen">Einstellungen</a></div></article>`;
  }
}
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

// ---------- shared bits ----------
function scaleChips(act, sel, extra = '') {
  return `<div class="scale">${Array.from({ length: 10 }, (_, i) => `<button class="chip ${sel === i + 1 ? 'on' : ''}" data-a="${act}" data-v="${i + 1}" ${extra}>${i + 1}</button>`).join('')}</div>`;
}
function checksIn(from, to) { return S.checks.filter((c) => { const d = dkey(new Date(c.ts)); return d >= from && d <= to; }); }
function gems() {
  const out = [];
  Object.entries(S.journal).forEach(([d, j]) => jMoments(j).forEach((x) => { if (x.p.trim()) out.push({ d, person: x.p, meaning: x.m }); }));
  return out.sort((a, b) => (a.d < b.d ? 1 : -1));
}
function randomGem(exclude) {
  const g = gems().filter((x) => x.d !== exclude);
  return g.length ? g[Math.floor(Math.random() * g.length)] : null;
}
const gemHTML = (g) => `<div class="gem"><p>${esc(g.person)}</p>${g.meaning ? `<p class="muted small">${esc(g.meaning)}</p>` : ''}<p class="tiny">${fmtDate(g.d)}</p></div>`;

// ---------- HEUTE ----------
function vHeute() {
  const t = today(), now = new Date(), hr = now.getHours(), dow = now.getDay();
  const w = weekNo(), ph = phaseOf(w);
  const medDone = S.meditations.some((m) => m.date === t);
  const trainDone = S.workouts.some((x) => x.date === t);
  const trainDay = S.settings.trainDays.includes(dow);
  const j = S.journal[t];
  const jDone = jFilled(j);
  const wk = monday(t);
  const rvDone = (r) => !!r && ['surprise', 'wrong', 'next'].filter((k) => str(r[k]).trim()).length >= 2;
  const reviewDue = (dow === 0 && !rvDone(S.reviews[wk])) || (dow === 1 && S.workouts.length + S.meditations.length > 0 && !rvDone(S.reviews[addDays(wk, -7)]));
  const greet = hr < 11 ? 'Guten Morgen' : hr < 18 ? 'Hallo' : 'Guten Abend';
  const lastCheck = S.checks[S.checks.length - 1];
  const todayChecks = checksIn(t, t);
  const cards = [];
  const done = [];

  if (!S.welcomed) {
    cards.push(`<article class="card soft"><h3>Willkommen</h3><p class="small">${weekNo() === 1 ? 'Woche 1 läuft.' : `Woche ${weekNo()} läuft.`} Hier siehst du jeden Tag nur das, was gerade dran ist. Richte als Erstes die Erinnerungen ein, dann meldet sich die App von selbst.</p>
      <div class="row wrap"><a class="btn" href="#einstellungen">Erinnerungen einrichten</a><button class="link" data-a="welcomed">Später</button></div></article>`);
  }
  const last = newestEntry(S), away = last ? Math.floor((Date.now() - last) / 864e5) : 0;
  if (away >= 7) cards.push(`<article class="card soft"><h3>Schön, dass du wieder da bist</h3><p class="small" style="margin:0">${away} Tage Pause sind kein Rückschritt. Fang klein an: ein Anspannungs-Wert, fünf Minuten Meditation oder ein leichteres Training.</p></article>`);

  const medCard = `<article class="card ${hr < 12 ? 'hi' : ''}"><div class="card-when">Meditation</div><h3>${S.settings.medMin} Minuten Ruhe</h3><p class="small muted">${MODES[S.settings.medMode].name}. Mit Anleitung oder deinem eigenen Audio.</p><a class="btn ${hr < 12 ? 'light' : ''}" href="#meditation">Starten</a></article>`;
  const day = S.active ? S.active.day : nextDay();
  const trainCard = S.active
    ? `<article class="card hi"><div class="card-when">Training läuft</div><h3>${woLabel(S.active)} · Übung ${S.active.idx + 1} von ${S.active.exIds.length}</h3><a class="btn light" href="#training">Weiter</a></article>`
    : `<article class="card ${hr >= 12 && hr < 20 ? 'hi' : ''}"><div class="card-when">Training · Woche ${w}</div><h3>${esc(dayLabel(curPlan(), day))}: ${dayPlan(curPlan(), day).map((x) => EX[x.id].name.split(' (')[0]).join(', ')}</h3><a class="btn ${hr >= 12 && hr < 20 ? 'light' : ''}" href="#training">Zum Training</a></article>`;
  const jCard = `<article class="card ${hr >= 18 ? 'hi' : ''}"><div class="card-when">Tagebuch</div><h3>Was war heute gut?</h3><p class="small muted">Gute Momente festhalten · ein kleiner Kontakt</p><a class="btn ${hr >= 18 ? 'light' : ''}" href="#tagebuch">Schreiben</a></article>`;

  if (MED || AUD) cards.push(`<article class="card hi"><div class="card-when">Meditation läuft</div><h3>${MED ? MODES[MED.mode].name : esc(AUD.name)}</h3><a class="btn light" href="#meditation">Zurück zur Meditation</a></article>`);
  else if (medDone) done.push('Meditation'); else if (hr < 12) cards.push(medCard);
  if (S.active) cards.push(trainCard);
  else if (trainDone) done.push('Training');
  else if (trainDay) cards.push(trainCard);
  else {
    // a missed training day in the last 3 days, with no training since: offer to catch up today
    for (let i = 1; i <= 3; i++) {
      const d = addDays(t, -i);
      if (d < S.settings.start) break;
      if (S.workouts.some((x) => x.date >= d)) break;
      if (S.settings.trainDays.includes(pdate(d).getDay())) {
        cards.push(`<article class="card ${hr >= 12 && hr < 20 ? 'hi' : ''}"><div class="card-when">Training nachholen?</div><h3>${WDL[pdate(d).getDay()]} ist ausgefallen</h3><p class="small muted">Verpasst ist nicht verloren. Heute geht auch: ${esc(dayLabel(curPlan(), day))}.</p><a class="btn ${hr >= 12 && hr < 20 ? 'light' : ''}" href="#training">Zum Training</a></article>`);
        break;
      }
    }
  }
  if (!MED && !AUD && !medDone && hr >= 12) cards.push(medCard);
  if (jDone) done.push('Tagebuch'); else cards.push(jCard);
  if (reviewDue) cards.push(`<article class="card"><div class="card-when">Sonntag</div><h3>Wochenrückblick</h3><p class="small muted">Die Zahlen sind schon ausgefüllt. Du beantwortest nur 3 Fragen.</p><a class="btn" href="#rueckblick">Öffnen</a></article>`);

  const hasData = S.workouts.length + Object.keys(S.journal).length + S.meditations.length >= 3;
  const lastExp = S.settings.lastExport;
  if (hasData && (lastExp ? diffDays(lastExp, t) >= 7 : diffDays(S.settings.start, t) >= 7)) cards.push(`<article class="card soft"><h3>Backup fällig</h3><p class="small">${lastExp ? `Letztes Backup: ${ago(lastExp)}.` : 'Noch kein Backup.'} Deine Einträge liegen nur auf diesem Handy. Ein Tipp, dann ab damit in Google Drive.</p><button class="btn" data-a="backup">Backup erstellen</button></article>`);

  const g = randomGem(t);
  return `
  ${motivCard()}
  <p class="muted small" style="margin:0">${fmtDate(t)} · Woche ${w} · Phase ${ph}</p>
  <h1>${greet}</h1>
  ${quoteCard()}
  ${cards.join('')}
  <article class="card"><div class="row between"><h3>Anspannung gerade?</h3>${lastCheck ? `<span class="tiny">zuletzt ${esc(lastCheck.level)} · ${dkey(new Date(lastCheck.ts)) === t ? fmtTime(lastCheck.ts) : fmtShort(dkey(new Date(lastCheck.ts)))}</span>` : ''}</div>
    <p class="tiny" style="margin-bottom:10px">1 = völlig ruhig · 10 = kurz vorm Explodieren${todayChecks.length ? ` · heute ${todayChecks.length}× notiert` : ''}</p>
    ${scaleChips('check', null)}</article>
  ${done.length ? `<article class="card"><h3>Heute erledigt</h3><ul class="done-list">${done.map((d) => `<li>${CHECK}${d}</li>`).join('')}</ul></article>` : ''}
  ${g ? `<h2>Aus deiner Schatzkiste</h2>${gemHTML(g)}` : ''}`;
}

// ---------- MUSKELGRUPPEN ----------
const GROUPS = { brust: 'Brust', ruecken: 'Rücken', schultern: 'Schultern', bizeps: 'Bizeps', trizeps: 'Trizeps', beine: 'Beine & Po', bauch: 'Bauch' };
const GROUP_EX = {
  brust: ['bench', 'inclinedb', 'fly', 'pushup', 'dips'],
  ruecken: ['latpull', 'row', 'dbrow', 'pullup', 'deadlift', 'backext'],
  schultern: ['ohp', 'lateral', 'revfly', 'facepull'],
  bizeps: ['curl', 'hammer'],
  trizeps: ['triceps', 'ohtri', 'dips'],
  beine: ['squat', 'legpress', 'legcurl', 'rdl', 'lunge', 'legext', 'hipthrust', 'calf', 'goblet', 'trapbar'],
  bauch: ['crunch', 'plank', 'legraise', 'deadbug'],
};
const GROUP_N = { brust: 3, ruecken: 3, schultern: 3, beine: 4, bizeps: 2, trizeps: 2, bauch: 2 };
const cardioIds = () => Object.keys(EX).filter((id) => EX[id].kind === 'cardio' && liveEx(id));
const groupsLabel = (gs) => gs.map((g) => GROUPS[g] || 'Cardio').join(' + ');
// the exercises for freely chosen groups: the main one stays, the others rotate so it does not get boring
function freeList(groups, drop) {
  const out = [];
  groups.forEach((g) => {
    const all = groupIds(g).filter((id) => !out.includes(id));
    const times = S.workouts.filter((w) => (w.groups || []).includes(g)).length;
    const rest = all.slice(1), k = rest.length ? times % rest.length : 0;
    const order = all.slice(0, 1).concat(rest.slice(k), rest.slice(0, k));
    order.slice(0, GROUP_N[g] || 3).forEach((id) => { if (!out.includes(id)) out.push(id); });
  });
  return out.filter((id) => !(drop || []).includes(id));
}
let FREE = { groups: [], drop: [] }; // groups chosen on the training screen instead of the plan day
let PAST = null; // { d } while a training for an earlier day is being entered
// warm-up before every training, e.g. 10 minutes treadmill
const warmTg = () => { const w = S.settings.warmup; return w && liveEx(w.id) && EX[w.id].kind === 'cardio' ? { id: w.id, sets: 1, lo: w.min, hi: w.min, rir: '', rest: 0 } : null; };
function warmupHTML() {
  return `<h3>Aufwärmen vor jedem Training</h3><p class="small muted">Steht dann automatisch als erste Übung im Training, in Minuten.</p>
    <div class="chips" style="margin:10px 0">${cardioIds().map((id) => `<button class="chip ${(S.settings.warmup || {}).id === id ? 'on' : ''}" data-a="warmDev" data-v="${id}">${EX[id].name}</button>`).join('')}</div>
    <div class="chips">${[5, 8, 10, 15, 20].map((n) => `<button class="chip ${(S.settings.warmup || {}).min === n ? 'on' : ''}" data-a="warmMin" data-v="${n}">${n} Min.</button>`).join('')}</div>
    <div class="sheet-acts col"><button class="btn" data-a="sheetClose">Fertig</button><button class="link" data-a="warmOff">Ohne Aufwärmen</button></div>`;
}

// ---------- GYM-ZEIT ----------
// time in the gym: from the music (started up to 30 min before the first entry, stopped up to 15 min after the last one)
// and from the entries (first to last tapped set); without either, from "Training starten" on
const GYM_SRC = { musik: 'gemessen an Musik und Einträgen', eintraege: 'gemessen an deinen Einträgen', start: 'ab Trainingsstart', manuell: 'nachgetragen' };
function gymSpan(A, now) {
  let from, to, src;
  if (A.act0) { from = A.startedAt <= A.act0 && A.act0 - A.startedAt <= 20 * 6e4 ? A.startedAt : A.act0 - 3 * 6e4; to = A.act1 || A.act0; src = 'eintraege'; }
  else { from = A.startedAt; to = now; src = 'start'; }
  const lo = from - 30 * 6e4, hi = to + 15 * 6e4;
  const mus = (S.musLog || []).filter(([x, y]) => y >= lo && x <= hi);
  if (mus.length) {
    from = Math.min(from, Math.max(lo, Math.min(...mus.map((m) => m[0]))));
    to = Math.max(to, Math.min(hi, Math.max(...mus.map((m) => m[1]))));
    src = 'musik';
  }
  return { from, to: Math.max(to, from + 6e4), src };
}
const woSpan = (w) => (Number.isFinite(w.gymFrom) && Number.isFinite(w.gymTo) && w.gymTo > w.gymFrom ? [w.gymFrom, w.gymTo] : [w.startedAt, w.endedAt]);
const woMin = (w) => { const [x, y] = woSpan(w); return Math.max(1, Math.round((y - x) / 6e4)); };
function woAct() { const A = S.active; if (!A) return; const n = Date.now(); if (!A.act0) A.act0 = n; A.act1 = n; }

// ---------- TRAININGSMUSIK ----------
const muss = () => (MEDIA || []).filter((m) => m.kind === 'mus');
let MUS = null; // { el, url, q: [ids], i, errs, mk }
let musEditing = false;
// 1:02:33 for long mixes, 4:05 for songs
const hms = (s) => { s = Math.max(0, Math.floor(s || 0)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60); return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`; };
// 2 Std. 5 Min. for totals
const hmin = (s) => { const t = Math.round((s || 0) / 60), h = Math.floor(t / 60), m = t % 60; return h ? `${h} Std.${m ? ` ${m} Min.` : ''}` : `${t} Min.`; };
const musDur = () => { const d = MUS && MUS.el.duration; if (Number.isFinite(d) && d > 0) return d; const m = MUS && mediaMeta(MUS.q[MUS.i]); return m && m.dur > 0 ? m.dur : 0; };
function musTime() {
  if (!MUS) return;
  const cur = MUS.el.currentTime || 0, dur = musDur();
  const t = $('#musTime'); if (t) t.textContent = dur ? `${hms(cur)} / ${hms(dur)}` : hms(cur);
  const r = $('#musSeek');
  if (r && document.activeElement !== r) { r.max = String(Math.round(dur) || 1); r.value = String(Math.round(cur)); r.disabled = !dur; }
}
const ICO = {
  prev: '<svg viewBox="0 0 24 24"><path d="M6 5v14M18 5.5 9 12l9 6.5z"/></svg>',
  next: '<svg viewBox="0 0 24 24"><path d="M18 5v14M6 5.5 15 12l-9 6.5z"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg>',
  pause: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13M16 5.5v13"/></svg>',
  stop: '<svg viewBox="0 0 24 24"><rect x="6.5" y="6.5" width="11" height="11" rx="1.5"/></svg>',
};
function shuffled(ids) { const q = ids.slice(); for (let i = q.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [q[i], q[j]] = [q[j], q[i]]; } return q; }
// remember when music played; pauses up to 3 minutes stay one stretch
function musMark() {
  if (!S) return;
  const now = Date.now(), L = S.musLog || (S.musLog = []), last = L[L.length - 1];
  if (last && now - last[1] <= 3 * 6e4) last[1] = now; else L.push([now, now]);
  if (L.length > 60) L.splice(0, L.length - 60);
  saveSoon();
}
async function musStart(firstId) {
  if (AUD || MED) { toast('Erst die Meditation beenden'); return; }
  if (!MEDIA) await mediaLoad();
  const list = muss(); if (!list.length) return;
  if (MUS) musStop(true);
  let q = shuffled(list.map((m) => m.id));
  if (firstId && q.includes(firstId)) q = [firstId].concat(q.filter((x) => x !== firstId));
  const el = new Audio();
  MUS = { el, url: null, q, i: 0, errs: 0, mk: 0 };
  el.addEventListener('play', () => { musMark(); if (MUS && MUS.el === el) MUS.mk = Date.now(); musUI(); });
  el.addEventListener('pause', () => { musMark(); musUI(); });
  el.addEventListener('loadedmetadata', () => { if (MUS && MUS.el === el) musTime(); });
  el.addEventListener('timeupdate', () => { if (!MUS || MUS.el !== el) return; musTime(); if (Date.now() - MUS.mk > 15000) { MUS.mk = Date.now(); musMark(); } });
  el.addEventListener('ended', () => { if (MUS && MUS.el === el) musGo(1); });
  el.addEventListener('error', () => {
    if (!MUS || MUS.el !== el || !el.getAttribute('src')) return;
    MUS.errs++;
    if (MUS.errs >= MUS.q.length) { toast('Die Musik lässt sich nicht abspielen'); musStop(); } else musGo(1);
  });
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', () => { if (MUS) MUS.el.play().catch(() => {}); });
      navigator.mediaSession.setActionHandler('pause', () => { if (MUS) MUS.el.pause(); });
      navigator.mediaSession.setActionHandler('nexttrack', () => musGo(1));
      navigator.mediaSession.setActionHandler('previoustrack', () => musBack());
    } catch (e) { /* ignore */ }
  }
  render();
  await musLoad();
}
async function musLoad() {
  const M = MUS; if (!M) return;
  const id = M.q[M.i];
  let b = null;
  try { b = await mediaBlob(id); } catch (e) { b = null; }
  if (MUS !== M) return;
  if (!b) { M.errs++; if (M.errs >= M.q.length) { toast('Die Musik lässt sich nicht abspielen'); musStop(); return; } M.i = (M.i + 1) % M.q.length; return musLoad(); }
  if (M.url) URL.revokeObjectURL(M.url);
  M.url = URL.createObjectURL(b);
  M.el.src = M.url;
  const m = mediaMeta(id);
  if ('mediaSession' in navigator) { try { navigator.mediaSession.metadata = new MediaMetadata({ title: m ? m.name : 'Musik', artist: 'Trainingsmusik' }); } catch (e) { /* ignore */ } }
  musUI();
  M.el.play().then(() => { if (MUS === M) M.errs = 0; }).catch(() => musUI()); // if the phone blocks it, the play button is there
}
function musGo(d) {
  if (!MUS) return;
  MUS.i += d;
  if (MUS.i >= MUS.q.length) { MUS.q = shuffled(MUS.q); MUS.i = 0; } // all heard: new order, keeps going
  if (MUS.i < 0) MUS.i = 0;
  musLoad();
}
function musBack() { if (!MUS) return; if ((MUS.el.currentTime || 0) > 5 || MUS.i === 0) { MUS.el.currentTime = 0; MUS.el.play().catch(() => {}); } else musGo(-1); }
function musStop(quiet) {
  if (!MUS) return;
  const M = MUS;
  MUS = null;
  try { M.el.pause(); } catch (e) { /* ignore */ }
  M.el.removeAttribute('src');
  setTimeout(() => { if (M.url) URL.revokeObjectURL(M.url); }, 1000);
  if ('mediaSession' in navigator) {
    try { navigator.mediaSession.metadata = null; ['play', 'pause', 'nexttrack', 'previoustrack'].forEach((k) => navigator.mediaSession.setActionHandler(k, null)); } catch (e) { /* ignore */ }
  }
  if (!quiet) render();
}
function musUI() {
  if (!MUS) return;
  const m = mediaMeta(MUS.q[MUS.i]);
  const t = $('#musT'); if (t) t.textContent = m ? m.name : '';
  const p = $('#musP'); if (p) { p.innerHTML = MUS.el.paused ? ICO.play : ICO.pause; p.setAttribute('aria-label', MUS.el.paused ? 'Abspielen' : 'Pause'); }
  musTime();
}
function musBar() {
  if (!MUS) return '';
  const m = mediaMeta(MUS.q[MUS.i]), paused = MUS.el.paused;
  return `<div class="mus-bar"><div class="grow mus-tt"><span class="tiny">Trainingsmusik</span><b id="musT">${esc(m ? m.name : '')}</b></div>
    <button data-a="musPrev" aria-label="Zurück">${ICO.prev}</button><button data-a="musToggle" id="musP" class="mus-main" aria-label="${paused ? 'Abspielen' : 'Pause'}">${paused ? ICO.play : ICO.pause}</button><button data-a="musNext" aria-label="Nächster Titel">${ICO.next}</button><button data-a="musStop" aria-label="Musik aus">${ICO.stop}</button>
    <div class="mus-prog"><input type="range" id="musSeek" min="0" max="${Math.round(musDur()) || 1}" step="1" value="${Math.round(MUS.el.currentTime || 0)}" data-f="musSeek" aria-label="Position im Titel" ${musDur() ? '' : 'disabled'}>
      <span id="musTime">${musDur() ? `${hms(MUS.el.currentTime)} / ${hms(musDur())}` : hms(MUS.el.currentTime)}</span></div></div>`;
}
function musCard() {
  const list = muss(), tot = list.reduce((s, m) => s + (m.dur > 0 ? m.dur : 0), 0);
  return `<article class="card"><h3>Trainingsmusik</h3>
    ${list.length ? `<p class="small muted">${list.length} ${list.length === 1 ? 'Titel' : 'Titel'}${tot >= 60 ? ` · zusammen ${hmin(tot)}` : ''} · zufällige Reihenfolge, läuft auch bei ausgeschaltetem Bildschirm</p>
      ${MUS ? '' : `<button class="btn block" data-a="musPlay">Musik starten</button>`}`
    : '<p class="small muted">Lade deine Gym-Musik aufs Handy. Sie läuft auch bei ausgeschaltetem Bildschirm, und die App misst damit deine Zeit im Gym.</p>'}
    <label class="btn ghost block file-btn" for="musUp" style="margin-top:8px">+ Musik hinzufügen</label>
    <input type="file" id="musUp" accept="audio/*" multiple hidden data-f="musUp">
    ${list.length ? `<details class="mus-list" ${musEditing ? 'open' : ''}><summary>Titel verwalten (${list.length})</summary>${list.map((m) => `<div class="mus-row">
      <button class="mus-go" data-a="musPlay" data-i="${esc(m.id)}" aria-label="Diesen Titel zuerst spielen">${ICO.play}</button>
      <div class="mus-nm"><input type="text" maxlength="80" value="${esc(m.name)}" data-f="musName" data-i="${esc(m.id)}" aria-label="Name">${m.dur > 0 ? `<span class="tiny">${hms(m.dur)}</span>` : ''}</div>
      <button class="link" data-a="musDel" data-i="${esc(m.id)}" style="color:#b33a2f">Entfernen</button></div>`).join('')}</details>` : ''}
    <p class="tiny" style="margin-bottom:0">Gym-Zeit: Musik zählt ab bis zu 30 Min. vor deinem ersten Eintrag und bis 15 Min. nach dem letzten. Ohne Musik zählen deine Einträge.</p>
  </article>`;
}
async function addMusic(files) {
  if (mediaBusy || !files.length) return;
  mediaBusy = true;
  let ok = 0, bad = 0, full = false;
  try {
    if (!MEDIA) await mediaLoad();
    for (const f of files) {
      if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i.test(f.name)) { bad++; continue; }
      toast(`Musik wird gespeichert … ${ok + bad + 1}/${files.length}`);
      if (!(await roomFor(f.size))) { full = true; break; }
      const dur = await audioDur(f);
      if (!dur) { bad++; continue; }
      await mediaPut({ id: uid(), kind: 'mus', name: str(f.name).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').trim().slice(0, 80) || 'Titel', type: f.type, size: f.size, added: Date.now(), dur, cap: '' }, f);
      ok++;
    }
    toast(full ? `Kein Platz mehr auf dem Handy${ok ? ` · ${ok} gespeichert` : ''}` : ok ? `${ok} ${ok === 1 ? 'Titel' : 'Titel'} gespeichert${bad ? ` · ${bad} ließ sich nicht abspielen` : ''}` : 'Diese Datei kann das Handy nicht abspielen');
  } catch (e) { toast('Speichern fehlgeschlagen'); }
  mediaBusy = false;
  render();
}

// ---------- TRAINING ----------
let preBefore = null;
let lastSummary = null;
let dayOverride = null;
function vTraining() {
  if (S.active) return S.active.finishing ? vFinish() : vWorkout();
  const P = curPlan(), w = weekNo(), ph = planPhase(P), keys = planDays(P), day = keys.includes(dayOverride) ? dayOverride : nextDay();
  const free = FREE.groups.length > 0;
  const plan = free ? freeList(FREE.groups, FREE.drop).map((id) => Object.assign({ id, rest: EX[id].rest }, target(id, ph))) : dayPlan(P, day);
  const ids = plan.map((x) => x.id), xs = extrasToday().filter((id) => !ids.includes(id)), deload = !free && isDeload(P), wu = warmTg();
  const mins = Math.max(10, Math.round(plan.concat(xs.map((id) => Object.assign({ id, rest: EX[id].rest }, target(id, ph)))).reduce((s, t) => s + t.sets * ((t.rest || 90) + 45), 0) / 300) * 5);
  const recent = S.workouts.slice(-6).reverse();
  const gap = daysSinceTraining(), lastPh = S.workouts.length ? S.workouts[S.workouts.length - 1].phase : ph;
  return `${musBar()}
  ${PAST ? `<article class="card hi past-bar"><div class="card-when">Nachtragen</div><h3>Training für ${fmtDate(PAST.d)}</h3><p class="small" style="margin:0 0 8px">Wähle Plan-Tag oder Muskelgruppen und trag die Sätze ein. Uhrzeit und Dauer fragt die App am Ende.</p><button class="link" data-a="pastOff">Abbrechen</button></article>` : ''}
  ${lastSummary ? `<article class="card soft"><h3>Gespeichert ✓</h3><p class="small" style="margin:0">${lastSummary}</p></article>` : ''}
  ${!lastSummary && gap != null && gap >= PAUSE_DAYS ? `<article class="card soft"><h3>Schön, dass du wieder da bist</h3><p class="small" style="margin:0">Dein letztes Training war vor ${gap} Tagen. Die Vorschläge sind heute etwa 10 % leichter, damit du sauber wieder reinkommst. Nächstes Mal geht es normal weiter.</p></article>` : ''}
  ${!lastSummary && P.legacy && ph > lastPh ? `<article class="card hi"><div class="card-when">Neue Phase</div><h3>Phase ${ph}: ${PHASE_NAME[ph]}</h3><p class="small" style="margin:0">${PHASE_INFO[ph]}</p></article>` : ''}
  ${!lastSummary && deload ? `<article class="card soft"><h3>Leichte Woche</h3><p class="small" style="margin:0">Jede ${P.deload}. Woche: weniger Sätze, etwa 10 % leichter, mehr Reserve. So erholen sich Gelenke und Nerven, danach geht es frisch weiter.</p></article>` : ''}
  <a class="plan-pill" href="#plaene"><span>${esc(P.name)}</span><span class="chev">›</span></a>
  <p class="muted small" style="margin:0">${P.legacy ? `Woche ${w} · Phase ${ph}: ${PHASE_NAME[ph]}` : `Woche ${planWeek()} im Plan`} · etwa ${mins} Min.</p>
  <h1>${free ? esc(groupsLabel(FREE.groups)) : esc(dayLabel(P, day))}</h1>
  ${free ? '<p class="small muted" style="margin-top:-6px">Frei gewählt statt Plan-Tag. Der Plan macht danach normal weiter. <button class="link" data-a="freeOff" style="display:inline;padding:0">Zurück zum Plan</button></p>' : ''}
  <p class="lead small" ${P.legacy ? '' : 'hidden'}>${ph === 1 ? 'Technik vor Gewicht. Jeder Satz endet mit 3–4 Wiederholungen Reserve.' : ph === 2 ? 'Grundübungen schwerer, Hilfsübungen im Volumen. 2–3 Wiederholungen Reserve.' : 'Kraftphase: wenige, schwere Wiederholungen. Alle 6–8 Wochen eine leichte Woche.'}</p>
  <article class="card">
    ${wu && !ids.includes(wu.id) ? `<div class="ex-row"><div class="th">${thumbSVG(wu.id)}</div><div class="grow"><div class="nm">${EX[wu.id].name} <span class="xtag">Aufwärmen</span></div><div class="tiny">${wu.lo} Min.</div></div><button class="x-rm" data-a="warmEdit" aria-label="Aufwärmen ändern">✎</button></div>` : ''}
    ${plan.map((t) => { const id = t.id; return `<div class="ex-row"><div class="th">${thumbSVG(id)}</div><div class="grow"><div class="nm">${EX[id].name}</div><div class="tiny">${t.sets} × ${t.lo}${t.hi !== t.lo ? '–' + t.hi : ''} ${repUnit(id)}</div></div>${free ? `<button class="x-rm" data-a="freeDrop" data-i="${esc(id)}" aria-label="Heute weglassen">✕</button>` : ''}</div>`; }).join('')}
    ${wu ? '' : '<button class="link" data-a="warmEdit">+ Aufwärmen, z. B. Laufband in Minuten</button>'}
    ${xs.map((id) => { const t = target(id, ph); return `<div class="ex-row"><div class="th">${thumbSVG(id)}</div><div class="grow"><div class="nm">${EX[id].name} <span class="xtag">dazu</span></div><div class="tiny">${t.sets} × ${t.lo}–${t.hi} ${repUnit(id)}</div></div><button class="x-rm" data-a="exRm" data-i="${esc(id)}" aria-label="Wieder entfernen">✕</button></div>`; }).join('')}
    <button class="link" data-a="exPick">+ Übung für heute dazu</button>
  </article>
  ${musCard()}
  <article class="card">
    <h3>Anspannung vorher</h3>
    <p class="tiny" style="margin-bottom:10px">Ein Tipp genügt. Nach dem Training fragt die App noch einmal.</p>
    ${scaleChips('pre', preBefore)}
    <button class="btn block mt" data-a="startWo" data-day="${esc(day)}">${PAST ? 'Nachtragen starten' : 'Training starten'}</button>
    ${free ? '' : keys.length === 2 ? keys.filter((k) => k !== day).map((k) => `<button class="link" data-a="swapDay" data-day="${esc(k)}">Stattdessen ${esc(dayLabel(P, k))}</button>`).join('') : `<details class="swap"><summary>Anderen Tag wählen</summary><div class="chips" style="margin-top:8px">${keys.filter((k) => k !== day).map((k) => `<button class="chip" data-a="swapDay" data-day="${esc(k)}">${esc(dayLabel(P, k))}</button>`).join('')}</div></details>`}
    <details class="swap" ${free ? 'open' : ''}><summary>Muskelgruppen frei wählen (2)</summary><div class="chips" style="margin-top:8px">${Object.entries(GROUPS).map(([k, n]) => `<button class="chip ${FREE.groups.includes(k) ? 'on' : ''}" data-a="freeGroup" data-v="${k}">${n}</button>`).join('')}</div></details>
  </article>
  <article class="card soft"><h3>Satz-Ritual</h3><p class="small" style="margin:0">Gleicher Aufbau · zwei tiefe Atemzüge · dein Stichwort · erst dann starten.</p></article>
  ${recent.length ? `<h2>Letzte Einheiten</h2><article class="card"><ul class="list">${recent.map((x) => `<li><button class="li li-btn" data-a="woEdit" data-w="${esc(woKey(x))}"><div class="grow"><b>${woLabel(x)}</b> · ${fmtShort(x.date)}<div class="tiny">${woMin(x)} Min. im Gym · Anspannung ${esc(x.before ?? '–')} → ${esc(x.after ?? '–')}</div></div><span class="chev">›</span></button></li>`).join('')}</ul></article><p class="tiny">Tippen zum Korrigieren oder Löschen.</p>` : ''}`;
}
function vWorkout() {
  const A = S.active, id = A.exIds[A.idx], ex = EX[id], t = tgOf(A, id), sets = A.sets[id];
  const last = A.idx === A.exIds.length - 1, isX = (A.xids || []).includes(id), canRm = isX && !sets.some((s) => s.done);
  const q = encodeURIComponent(ex.video);
  return `${musBar()}
  ${A.past ? `<p class="past-tag">Nachtrag für ${fmtDate(A.date)}</p>` : ''}
  <div class="wo-top">
    <div class="dots">${A.exIds.map((x, i) => `<i class="${i === A.idx ? 'c' : A.sets[x].every((s) => s.done) ? 'd' : ''}"></i>`).join('')}</div>
    <span class="tiny">${woLabel(A)} · ${A.idx + 1}/${A.exIds.length}</span>
    <button class="link" data-a="abortWo">Abbrechen</button>
  </div>
  ${ex.poses ? `<div class="fig-card">${figureSVG(id)}<div class="fig-cap"><span>Start</span><span>Ende</span></div></div>` : ''}
  <h1>${ex.name}${isX ? ' <span class="xtag">dazu</span>' : ''}</h1>
  ${ex.cues.length ? `<ul class="cues">${ex.cues.map((c) => `<li>${c}</li>`).join('')}</ul>` : ''}
  <span class="target">${t.sets} × ${t.lo}${t.hi !== t.lo ? '–' + t.hi : ''} ${repUnit(id)}${t.rir ? ` · ${t.rir} Reserve` : ''}</span>
  <p class="hint">${noteHTML(A.notes[id])}</p>
  ${sets.map((s, i) => `
    <div class="set ${s.done ? 'is-done' : ''}">
      <div class="set-h"><b>Satz ${i + 1}</b><button class="check" data-a="setDone" data-i="${i}" aria-label="Satz ${i + 1} erledigt">${CHECK}</button></div>
      <div class="steppers ${ex.bw ? 'one' : ''}">
        ${ex.bw ? '' : stepper('kg', i, s.kg, ex.unit)}
        ${stepper('reps', i, s.reps, repUnit(id))}
      </div>
    </div>`).join('')}
  <div class="row between"><button class="link" data-a="addSet">+ Satz</button><a class="link" href="https://www.youtube.com/results?search_query=${q}" target="_blank" rel="noopener">Video ansehen ↗</a></div>
  <div class="wo-nav">
    <button class="btn ghost" data-a="woPrev" ${A.idx === 0 ? 'disabled' : ''}>Zurück</button>
    <button class="btn" data-a="${last ? 'woFinish' : 'woNext'}">${last ? 'Abschließen' : 'Nächste Übung'}</button>
  </div>
  ${sets.some((s) => s.done) ? '' : '<button class="link" data-a="woSwap">Gerät besetzt oder nicht da? Übung tauschen</button>'}
  <div class="row between"><button class="link" data-a="exPick">+ Weitere Übung für heute</button>${canRm ? `<button class="link" data-a="exRm" data-i="${esc(id)}" style="color:#b33a2f">Übung entfernen</button>` : ''}</div>`;
}
const toVal = (v) => { const n = numOr(String(v).replace(',', '.')); return n == null ? null : Math.max(0, n); };
const findWo = (k) => S.workouts.find((w) => woKey(w) === k);
// big jumps against last time are usually typos (e.g. values of another exercise)
function suspicious(A) {
  const out = [];
  A.exIds.forEach((id) => {
    if (EX[id].bw) return;
    const now = A.sets[id].filter((x) => x.done).map((x) => Number(x.kg) || 0);
    const last = lastSets(id);
    if (!now.length || !last) return;
    const n = Math.max(...now), l = Math.max(...last.sets.map((x) => Number(x.kg) || 0));
    if (l > 0 && n > l * 1.3 && n - l >= 5) out.push({ id, txt: `${EX[id].name}: ${num(n)} ${EX[id].unit} (letztes Mal ${num(l)})` });
    else if (l > 0 && n < l * 0.5) out.push({ id, txt: `${EX[id].name}: ${num(n)} ${EX[id].unit} (letztes Mal ${num(l)})` });
  });
  return out;
}
function woEditHTML(w) {
  const k = esc(woKey(w));
  const ex = Object.entries(w.sets).filter(([id, a]) => EX[id] && a.length);
  return `<h3>${woLabel(w)} · ${fmtShort(w.date)}</h3><p class="tiny">Änderungen werden sofort gespeichert.</p>
    ${ex.map(([id, a]) => `<p class="small" style="margin:12px 0 4px"><b>${EX[id].name}</b></p>${a.map((x, i) => `<div class="edit-set ${EX[id].bw ? 'one' : ''}"><span class="tiny">${i + 1}.</span>
      ${EX[id].bw ? '' : `<label><input type="number" inputmode="decimal" step="any" min="0" value="${esc(x.kg ?? '')}" data-f="weSet" data-w="${k}" data-x="${id}" data-i="${i}" data-k="kg" aria-label="Gewicht Satz ${i + 1}"><small>${EX[id].unit}</small></label>`}
      <label><input type="number" inputmode="numeric" min="0" value="${esc(x.reps ?? '')}" data-f="weSet" data-w="${k}" data-x="${id}" data-i="${i}" data-k="reps" aria-label="Wiederholungen Satz ${i + 1}"><small>${repUnit(id)}</small></label></div>`).join('')}`).join('')}
    <div class="row"><label class="grow"><span class="f">Uhrzeit</span><input type="time" value="${fmtTime(woSpan(w)[0])}" data-f="weTime" data-w="${k}"></label>
      <label class="grow"><span class="f">Dauer (Min.)</span><input type="number" inputmode="numeric" min="1" max="300" value="${woMin(w)}" data-f="weMin" data-w="${k}"></label></div>
    <label class="f" for="wenote">Notiz</label><textarea id="wenote" data-f="weNote" data-w="${k}">${esc(w.note)}</textarea>
    <div class="sheet-acts col"><button class="btn" data-a="woEditDone">Fertig</button><button class="link" style="color:#b33a2f" data-a="woDel" data-w="${k}">Training löschen</button></div>`;
}
const noteHTML = (n) => esc(n).replace(/&lt;(\/?)b&gt;/g, '<$1b>');
function stepper(k, i, v, unit) {
  return `<div class="stp"><button data-a="adj" data-k="${k}" data-i="${i}" data-d="-1" aria-label="weniger">−</button>
    <label><input type="number" inputmode="decimal" step="any" value="${esc(v ?? '')}" placeholder="–" data-f="setval" data-k="${k}" data-i="${i}" aria-label="${k === 'kg' ? 'Gewicht' : 'Wiederholungen'}"><small>${unit}</small></label>
    <button data-a="adj" data-k="${k}" data-i="${i}" data-d="1" aria-label="mehr">+</button></div>`;
}
function vFinish() {
  const A = S.active;
  const doneSets = A.exIds.reduce((n, id) => n + A.sets[id].filter((s) => s.done).length, 0);
  const g = gymSpan(A, Date.now()), gm = Math.max(1, Math.round((g.to - g.from) / 6e4));
  if (A.past && !A.pastTime) { A.pastTime = '18:00'; A.pastMin = Math.max(20, Math.min(120, A.exIds.reduce((n, id) => n + A.sets[id].length * 3, 0))); }
  return `${musBar()}
  <h1>Geschafft</h1>
  ${A.past ? `<p class="lead" style="margin-bottom:4px">${doneSets} ${doneSets === 1 ? "Satz" : "Sätze"} · Nachtrag für ${fmtDate(A.date)}</p>
  <article class="card"><div class="row"><label class="grow"><span class="f">Uhrzeit</span><input type="time" value="${esc(A.pastTime)}" data-f="pastTime"></label>
    <label class="grow"><span class="f">Dauer (Min.)</span><input type="number" inputmode="numeric" min="5" max="300" value="${esc(A.pastMin)}" data-f="pastMin"></label></div></article>`
  : `<p class="lead" style="margin-bottom:4px">${doneSets} ${doneSets === 1 ? "Satz" : "Sätze"} · ${gm} Min. im Gym</p>
  <p class="tiny">${GYM_SRC[g.src]}</p>`}
  <article class="card"><h3>Anspannung jetzt</h3><p class="tiny" style="margin-bottom:10px">Vorher: ${A.before ?? '–'}</p>${scaleChips('post', A.after)}</article>
  <article class="card"><label class="f" style="margin-top:0" for="wonote">Notiz <small>Was lief gut, was zwickt? Optional.</small></label>
    <textarea id="wonote" data-f="woNote" placeholder="z. B. Schulter links etwas gespürt">${esc(A.note || '')}</textarea>
    <p class="tiny">Tipp: Mikrofon-Taste auf der Tastatur zum Diktieren.</p></article>
  <button class="btn block" data-a="woSave">Speichern</button>
  <button class="link" data-a="woBack">Zurück zu den Übungen</button>`;
}

// rest timer
let REST = null;
function startRest(sec) {
  REST = { end: Date.now() + sec * 1000, start: Date.now() };
  document.body.classList.add('resting');
  setTimeout(() => { const n = document.querySelector('.set:not(.is-done)'); if (n) n.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, 60);
  clearInterval(startRest.iv);
  startRest.iv = setInterval(tickRest, 250);
  tickRest();
}
function tickRest() {
  const el = $('#rest');
  if (!REST) { el.hidden = true; clearInterval(startRest.iv); document.body.classList.remove('resting'); return; }
  const left = Math.ceil((REST.end - Date.now()) / 1000);
  const el2 = ((Date.now() - REST.start) / 1000) % 9;
  const cue = left <= 0 ? 'Bereit für den nächsten Satz' : (Date.now() - REST.start) > 27000 ? 'Locker bleiben, durch die Nase atmen' : el2 < 2 ? 'Einatmen' : el2 < 3 ? 'Nachatmen' : 'Lang ausatmen';
  if (left <= 0 && !REST.rang) { REST.rang = true; buzz([200, 100, 200]); bell(0.2); setTimeout(() => { if (REST && REST.rang) { REST = null; tickRest(); } }, 4000); }
  el.hidden = false;
  el.innerHTML = `<div class="orb"></div><div><div class="t">${left > 0 ? mmss(left) : 'Los'}</div><div class="cue">${cue}</div></div>
    <div class="acts"><button data-a="restAdd">+30 s</button><button data-a="restSkip">Fertig</button></div>`;
}

// ---------- MEDITATION ----------
const MODES = {
  wut: { name: 'Wut & Gereiztheit', short: 'Wenn es brodelt',
    text: 'Nicht wegdrücken, sondern genau hinschauen. Die Wut darf da sein, du musst ihr nur nicht folgen. Kommen Gedanken an die Situation, kehr ohne Kommentar zum Körper zurück.',
    segs: ['Ankommen: lang ausatmen', 'Wo sitzt die Wut im Körper?', 'In diese Stelle atmen, weich werden', 'Was brauche ich gerade wirklich?'] },
  stress: { name: 'Stress & Anspannung', short: 'Runterfahren',
    text: 'Langes Ausatmen beruhigt das Nervensystem. Atme etwa 4 Sekunden ein und 6 Sekunden aus. Lass bei jedem Ausatmen eine Stelle los: Kiefer, Schultern, Bauch.',
    segs: ['4 ein, 6 aus', 'Kiefer und Schultern loslassen', 'Atemzüge zählen bis 10, dann von vorn', 'Langsam zurück in den Tag'] },
  schlaf: { name: 'Schlaf', short: 'Abends im Liegen',
    text: 'Im Bett, Licht aus, Handy weg vom Gesicht. Lass den Körper mit jedem Ausatmen schwerer werden. Einschlafen ist erlaubt, der Gong am Ende ist ganz leise.',
    segs: ['Liegen, schwer werden', 'Füße und Beine', 'Bauch, Brust und Rücken', 'Schultern und Gesicht, loslassen'] },
  metta: { name: 'Mitgefühl (Metta)', short: 'Menschen freundlicher sehen',
    text: 'Vier Abschnitte, ein leiser Gong markiert den Wechsel: du selbst · ein Mensch, der dir guttut · ein neutraler Mensch (z. B. jemand aus dem Gym) · ein schwieriger Mensch. Still wiederholen: Mögest du sicher sein. Mögest du gesund sein. Mögest du in Ruhe leben. Es muss sich nicht warm anfühlen, die Absicht zählt.',
    segs: ['Du selbst', 'Ein Mensch, der dir guttut', 'Ein neutraler Mensch', 'Ein schwieriger Mensch'] },
  atem: { name: 'Konzentration (Atem)', short: 'Klarer Kopf',
    text: 'Bequem sitzen, Augen zu. Spüre, wo der Atem am deutlichsten ist: Nase, Brust oder Bauch. Wandern die Gedanken ab, merkst du es und kehrst ohne Kommentar zurück. Das Zurückkehren ist die eigentliche Übung.' },
  body: { name: 'Körper (Bodyscan)', short: 'Spüren statt grübeln',
    text: 'Wandere mit der Aufmerksamkeit langsam von den Füßen bis zum Kopf. Nichts verändern, nur wahrnehmen: Wärme, Druck, Anspannung. Bleib etwas länger bei Kiefer, Schultern und Bauch. Dort zeigt sich Wut zuerst.' },
  morgen: { name: 'Guter Start', short: 'Morgens, 5–10 Min.',
    text: 'Aufrecht sitzen, ein paar ruhige Atemzüge. Dann drei kurze Fragen, ohne Druck: Wofür bin ich dankbar? Was ist mir heute wichtig? Wem könnte ich heute etwas Gutes tun?',
    segs: ['Atem und Haltung', 'Wofür bin ich dankbar?', 'Was ist mir heute wichtig?', 'Wem tue ich heute etwas Gutes?'] },
  aff: { name: 'Affirmationen', short: 'Stärkende Sätze', aff: true,
    text: 'Lies den Satz, schließ die Augen und wiederhole ihn still bei jedem Ausatmen. Spür nach, wie er sich anfühlt. Glaubst du ihn noch nicht ganz, sag dir: Ich übe, das zu glauben. Ein ganz leiser Ton kündigt den nächsten Satz an.',
    segs: ['Ich atme ein und komme bei mir an.', 'Ich bin genug, so wie ich gerade bin.', 'Ich werde jeden Tag ein Stück stärker.', 'Mein Körper trägt mich, und ich sorge gut für ihn.', 'Ich darf Fehler machen und daraus lernen.', 'Ich entscheide, wie ich auf andere reagiere.', 'Die meisten Menschen meinen es gut mit mir.', 'Ich verdiene Freundschaft und Nähe.', 'Ich bleibe ruhig, auch wenn es um mich herum laut ist.', 'Kleine Schritte bringen mich weit.', 'Ich bin dankbar für das, was heute gut ist.', 'Ich vertraue mir.'] },
  training: { name: 'Nach dem Training', short: 'Puls runter, Stolz zulassen',
    text: 'Hinsetzen oder hinlegen, der Puls kommt runter. Spür nach, welche Muskeln gearbeitet haben. Erlaube dir, zufrieden zu sein mit dem, was du heute geschafft hast.',
    segs: ['Puls runter, lang ausatmen', 'Welche Muskeln haben gearbeitet?', 'Was lief heute gut?', 'Übergang in den Tag'] },
};
let MED = null;
let MEDSEL = {}; // choice for this session; the saved default stays
let medDoneInfo = null;
// a theme that fits the moment: after a high tension value, right after training, late evening, morning
function medSuggest() {
  const now = Date.now(), hr = new Date().getHours();
  const lc = S.checks[S.checks.length - 1];
  if (lc && lc.level >= 7 && now - lc.ts < 2 * 36e5) return ['wut', `Deine Anspannung war eben bei ${lc.level}.`];
  const lw = S.workouts[S.workouts.length - 1];
  if (lw && now - (lw.endedAt || 0) < 2 * 36e5) return ['training', 'Du hast gerade trainiert.'];
  if (hr >= 21 || hr < 4) return ['schlaf', 'Es ist spät.'];
  if (hr >= 5 && hr < 10) return ['morgen', 'Guter Moment für einen ruhigen Start.'];
  return null;
}
function audRows(list) {
  const len = (m) => (m.dur > 0 ? `${Math.max(1, Math.round(m.dur / 60))} Min.` : 'Länge unbekannt');
  return `<article class="card" style="padding:4px 14px"><ul class="list">${list.map((m) => `<li><button class="li li-btn" data-a="audPlay" data-i="${esc(m.id)}"><span class="aud-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z"/></svg></span><div class="grow"><b>${esc(m.name)}</b><div class="tiny">${len(m)}</div></div></button></li>`).join('')}</ul></article>`;
}
function audEditRows(list) {
  return `<article class="card" style="padding:8px 14px">${list.map((m) => `<div class="aud-edit2">
    <input type="text" maxlength="80" value="${esc(m.name)}" data-f="audName" data-i="${esc(m.id)}" aria-label="Name">
    <div class="row"><select data-f="audTheme" data-i="${esc(m.id)}" aria-label="Thema"><option value="">Ohne Thema</option>${Object.entries(MODES).map(([k, x]) => `<option value="${k}" ${m.theme === k ? 'selected' : ''}>${x.name}</option>`).join('')}</select>
    <button class="link" data-a="audDel" data-i="${esc(m.id)}" style="color:#b33a2f">Entfernen</button></div></div>`).join('')}</article>`;
}
function vMeditation() {
  if (MED) return vMedRun();
  if (AUD) return vAudRun();
  const def = S.settings, st = { medMin: MEDSEL.min || def.medMin, medMode: MEDSEL.mode || def.medMode }, wk = monday(today());
  const differs = st.medMin !== def.medMin || st.medMode !== def.medMode;
  const weekMin = S.meditations.filter((m) => m.date >= wk).reduce((a, m) => a + m.min, 0);
  const weekDays = new Set(S.meditations.filter((m) => m.date >= wk).map((m) => m.date)).size;
  const th = st.medMode, m = MODES[th], all = auds(), nT = Object.keys(MODES).length;
  const mine = all.filter((a) => a.theme === th), loose = all.filter((a) => !MODES[a.theme]);
  const covered = Object.keys(MODES).filter((k) => all.some((a) => a.theme === k)).length;
  const sug = medSuggest();
  return `
  ${medDoneInfo ? `<article class="card soft"><h3>${medDoneInfo} Minuten ✓</h3><p class="small">Wie angespannt bist du jetzt?</p>${scaleChips('medAfter', null)}</article>` : ''}
  <h1>Meditation</h1>
  <p class="lead small">Diese Woche: ${weekMin} Min. an ${weekDays} ${weekDays === 1 ? 'Tag' : 'Tagen'}</p>
  ${sug && sug[0] !== th ? `<button class="sug" data-a="medMode" data-v="${sug[0]}"><span>Passt gerade: <b>${MODES[sug[0]].name}</b></span><span class="tiny">${esc(sug[1])}</span></button>` : ''}
  <h3 style="margin-bottom:8px">Thema</h3>
  <div class="themes">${Object.entries(MODES).map(([k, x]) => { const n = all.filter((a) => a.theme === k).length; return `<button class="theme ${th === k ? 'on' : ''}" data-a="medMode" data-v="${k}"><b>${x.name}</b><span>${x.short}${n ? ` · ${n} Audio${n > 1 ? 's' : ''}` : ''}</span></button>`; }).join('')}</div>
  <article class="card">
    <h3>${m.name}</h3>
    <p class="small">${m.text}</p>
    ${m.aff ? `<details class="tiny"><summary>Die ${m.segs.length} Sätze ansehen</summary><ol class="aff-list">${m.segs.map((x) => `<li>${x}</li>`).join('')}</ol></details>` : m.segs ? `<p class="tiny">Abschnitte, ein leiser Gong markiert den Wechsel: ${m.segs.join(' · ')}</p>` : ''}
    <div class="chips" style="margin:12px 0 4px">${[5, 10, 15, 20].map((n) => `<button class="chip ${st.medMin === n ? 'on' : ''}" data-a="medMin" data-v="${n}">${n} Min.</button>`).join('')}</div>
    <button class="btn block" data-a="medStart">Mit Anleitung starten · ${st.medMin} Min.</button>
    ${differs ? `<p class="tiny center mt">Standard: ${def.medMin} Min. ${MODES[def.medMode].name} · <button class="link" data-a="medDefault" style="display:inline;padding:0">${st.medMin} Min. ${m.name} als Standard</button></p>` : ''}
    <p class="tiny center" style="margin-bottom:0">Der Bildschirm bleibt an. Ein Gong am Anfang und am Ende.</p>
  </article>
  ${audEditing ? `<h3>Alle Audios</h3>${audEditRows(all)}<button class="btn block" data-a="audEdit">Fertig</button>` : `
  <h3>Deine Audios zu „${m.name}“</h3>
  ${mine.length ? audRows(mine) : '<p class="small muted">Noch keins. Die Anleitung oben deckt das Thema ab, ein eigenes Audio (geführte Meditation, ruhige Musik) kannst du jederzeit dazu laden.</p>'}
  <label class="btn ghost block file-btn" for="audUp">+ Audio zu diesem Thema</label>
  <input type="file" id="audUp" accept="audio/*" hidden data-f="audUp" data-t="${th}">
  ${loose.length ? `<details style="margin-top:12px"><summary>Audios ohne Thema (${loose.length})</summary>${audRows(loose)}</details>` : ''}
  ${all.length ? '<button class="link" data-a="audEdit">Audios umbenennen, Thema ändern, entfernen</button>' : ''}`}
  <p class="tiny">Abdeckung: Anleitung für alle ${nT} Themen eingebaut${all.length ? ` · eigene Audios für ${covered} von ${nT}` : ''}. Audios bleiben nur auf diesem Handy und sind nicht im Backup.</p>`;
}
function vMedRun() {
  const m = MODES[MED.mode];
  return `<div class="night"><div class="night-in">
    <p class="muted small center" style="margin:0">${m.name} · ${MED.total / 60} Min.</p>
    <div class="med-ring"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="46"/><circle class="fg" id="medfg" cx="50" cy="50" r="46" stroke-dasharray="289" stroke-dashoffset="0"/></svg>
      <div class="mid"><div><div class="time" id="medt">${mmss(MED.total)}</div><div class="muted small" id="medseg">${m.aff ? `Satz 1 von ${m.segs.length}` : m.segs ? m.segs[0] : ''}</div></div></div></div>
    ${m.aff ? `<p class="med-aff" id="medaff">${m.segs[0]}</p>` : ''}
    <p class="muted small center" style="max-width:420px;margin:10px auto 24px">${m.text}</p>
    <div class="row" style="margin-top:auto"><button class="btn ghost grow" data-a="medPause" id="medp">Pause</button><button class="btn grow" data-a="medStop">Beenden</button></div>
  </div></div>`;
}
function medTick() {
  if (!MED) return;
  const left = MED.paused ? MED.left : Math.max(0, (MED.end - Date.now()) / 1000);
  if (left <= 0) { finishMed(true); return; }
  const t = $('#medt'); if (!t) return;
  t.textContent = mmss(Math.ceil(left));
  $('#medfg').setAttribute('stroke-dashoffset', String(289 * (1 - left / MED.total)));
  const m = MODES[MED.mode];
  if (m.segs) {
    const seg = Math.min(m.segs.length - 1, Math.floor((1 - left / MED.total) * m.segs.length));
    if (seg !== MED.seg) {
      MED.seg = seg;
      if (m.aff) { $('#medseg').textContent = `Satz ${seg + 1} von ${m.segs.length}`; const af = $('#medaff'); if (af) { af.textContent = m.segs[seg]; af.style.animation = 'none'; void af.offsetWidth; af.style.animation = ''; } }
      else $('#medseg').textContent = m.segs[seg];
      if (seg > 0) bell(m.aff ? 0.05 : 0.12);
    }
  }
}
function finishMed(complete) {
  const used = complete ? MED.total : MED.total - (MED.paused ? MED.left : Math.max(0, (MED.end - Date.now()) / 1000));
  clearInterval(MED.iv);
  const min = Math.round(used / 60);
  if (complete) { const soft = MED.mode === 'schlaf'; bell(soft ? 0.06 : 0.35); if (!soft) buzz([300, 150, 300]); }
  const date = MED.date || today(), mode = MED.mode;
  MED = null; keepAwake(false);
  if (!S) return;
  if (min >= 1) { S.meditations.push({ date, min, mode, ts: Date.now() }); medDoneInfo = min; }
  S.medRun = null; save();
  render();
}
// keep a running meditation across a reload or an app restart
function medPersist() { if (S && MED) { S.medRun = { total: MED.total, end: MED.end, mode: MED.mode, paused: MED.paused, left: MED.left || 0, date: MED.date }; save(); } }
function medResume() {
  const r = S && S.medRun;
  if (MED || !r) return;
  MED = { total: r.total, end: r.end, mode: r.mode, paused: r.paused, left: r.left, seg: 0, date: r.date };
  MED.iv = setInterval(medTick, 500);
  if (!MED.paused && MED.end > Date.now()) keepAwake(true);
}

// ---------- TAGEBUCH ----------
const LADDER = ['Blickkontakt & Nicken', 'Ein Satz Smalltalk', 'Ein ehrliches Kompliment', 'Eine Frage stellen & zuhören', 'Zu etwas Kleinem einladen'];
let jDate = null, jStep = 0, jShort = false, jPending = null;
function jEntry() { const d = jDate || (jDate = today()); S.journal[d] = S.journal[d] || { alt: ['', '', ''], more: [] }; return S.journal[d]; }
// drop extra moments that stayed empty
function jFocusNow() { if (!jFocus) return; const el = $(jFocus); jFocus = null; if (el) { el.focus(); el.scrollIntoView({ block: 'center' }); } }
function jTidy() { const j = S.journal[jDate || today()]; if (j && Array.isArray(j.more)) j.more = j.more.filter((x) => str(x.p).trim() || str(x.m).trim()); }
let jFocus = null; // focus this field after the next render
function momentHTML(i, p, m, n) {
  const fp = i === 0 ? 'data-f="j" data-k="person"' : `data-f="jMore" data-i="${i - 1}" data-k="p"`;
  const fm = i === 0 ? 'data-f="j" data-k="meaning"' : `data-f="jMore" data-i="${i - 1}" data-k="m"`;
  const ph = ['z. B. Der Typ an der Hantelbank hat mir Platz gemacht und genickt.', 'z. B. Die Kassiererin hat mit mir gelacht.', 'z. B. Ich habe heute eine neue Bestleistung geschafft.'][Math.min(i, 2)];
  return `<div class="moment">${n > 1 ? `<div class="row between moment-h"><b>Moment ${i + 1}</b>${i > 0 ? `<button class="link tiny" data-a="jDelMore" data-i="${i - 1}">Entfernen</button>` : ''}</div>` : ''}
    <textarea class="big" ${fp} id="jp${i}" placeholder="${ph}" aria-label="Moment ${i + 1}">${esc(p)}</textarea>
    <input type="text" ${fm} value="${esc(m)}" placeholder="Was sagt das aus, über die Person oder über mich?" aria-label="Was sagt das aus?"></div>`;
}
function vTagebuch() {
  const d = jDate || today(), isToday = d === today();
  const steps = jShort ? 1 : 2;
  const yest = addDays(today(), -1), older = !isToday && d !== yest;
  const head = `<div class="chips"><button class="chip ${isToday ? 'on' : ''}" data-a="jDate" data-v="0">Heute</button><button class="chip ${d === yest ? 'on' : ''}" data-a="jDate" data-v="-1">Gestern</button>
      <label class="chip jpick-chip ${older ? 'on' : ''}">${older ? fmtShort(d) : 'Früher'}<input type="date" data-f="jPick" max="${today()}" value="${esc(d)}" aria-label="Anderen Tag wählen"></label></div>
    <div class="progress">${Array.from({ length: steps }, (_, i) => `<i class="${i <= jStep ? 'on' : ''}"></i>`).join('')}</div>
    <div class="row between" style="margin-top:-6px"><a class="link tiny" href="#lesen">Nachlesen ›</a><button class="link tiny" data-a="jShort">${jShort ? 'Beide Fragen' : 'Kurz-Modus'}</button></div>`;
  if (jStep >= steps) {
    const g = randomGem(d);
    return `${head}<h1>Gespeichert ✓</h1><p class="lead">Danke dir. Das ist Training für den Blick, genau wie die Sätze im Gym.</p>
      ${g ? `<h2>Aus deiner Schatzkiste</h2>${gemHTML(g)}` : ''}
      <button class="btn block mt" data-a="jEdit">Noch etwas ändern</button><div class="row between"><a class="link" href="#heute">Zurück zu Heute</a><a class="link" href="#lesen">Alle Einträge nachlesen</a></div>`;
  }
  // only now create the entry so opening the screen does not leave empty entries
  const j = S.journal[d] || { alt: ['', '', ''], more: [] };
  const nav = `<div class="wo-nav"><button class="btn ghost" data-a="jPrev" ${jStep === 0 ? 'disabled' : ''}>Zurück</button><button class="btn" data-a="jNext">${jStep === steps - 1 ? 'Fertig' : 'Weiter'}</button></div>`;
  if (jStep === 0) {
    const ms = [{ p: str(j.person), m: str(j.meaning) }].concat((j.more || []).map((x) => ({ p: str(x.p), m: str(x.m) })));
    return `${head}
    <p class="q-title">Was war heute gut?</p><p class="muted">Ein Mensch, eine Begegnung, ein Moment. So konkret wie möglich. Mehrere sind willkommen.</p>
    ${ms.map((x, i) => momentHTML(i, x.p, x.m, ms.length)).join('')}
    <button class="btn ghost block" data-a="jAddMore">+ Noch ein guter Moment</button>
    <p class="tiny mt">Tipp: Mikrofon-Taste auf der Tastatur zum Diktieren.</p>${nav}`;
  }
  return `${head}
    <p class="q-title">Ein kleiner Kontakt</p><p class="muted">Welche Stufe habe ich heute gewagt?</p>
    <div class="ladder" style="display:grid;gap:8px;margin:10px 0">${LADDER.map((l, i) => `<button class="chip ${j.step === i + 1 ? 'on' : ''}" data-a="jStepSel" data-v="${i + 1}"><b>${i + 1}</b>${l}</button>`).join('')}</div>
    <label class="f" for="je">Was hatte ich erwartet?</label><input type="text" id="je" data-f="j" data-k="expect" value="${esc(j.expect)}" placeholder="z. B. Der ignoriert mich">
    <label class="f" for="jc">Was ist wirklich passiert?</label><textarea id="jc" data-f="j" data-k="contact">${esc(j.contact)}</textarea>${nav}`;
}

// ---------- NACHLESEN: all journal entries, newest first, by month, with search ----------
let lesQuery = '', lesShow = 60, lesY = 0;
// text with the search term marked; every piece is escaped
function hl(text, q) {
  const t = str(text);
  if (!q) return esc(t);
  const lo = t.toLowerCase(), ql = q.toLowerCase();
  let out = '', i = 0, k;
  while ((k = lo.indexOf(ql, i)) >= 0) { out += esc(t.slice(i, k)) + '<mark>' + esc(t.slice(k, k + q.length)) + '</mark>'; i = k + q.length; }
  return out + esc(t.slice(i));
}
const jText = (j) => [...jMoments(j).flatMap((x) => [x.p, x.m]), j.expect, j.contact, j.step ? LADDER[j.step - 1] : ''].map(str).join(' ').toLowerCase();
const jShown = (j) => jMoments(j).length > 0 || !!j.step || !!str(j.expect).trim() || !!str(j.contact).trim();
function lesEntries(q) {
  const ql = q.trim().toLowerCase();
  return Object.entries(S.journal).filter(([, j]) => jShown(j) && (!ql || jText(j).includes(ql))).sort((x, y) => (x[0] < y[0] ? 1 : -1));
}
function lesEntryHTML(d, j, q) {
  const mo = jMoments(j), parts = [];
  if (mo.length) parts.push(`<div class="les-q">${mo.length > 1 ? `Gute Momente · ${mo.length}` : 'Guter Moment'}</div>${mo.map((x) => `<div class="les-m">${x.p.trim() ? `<p>${hl(x.p, q)}</p>` : ''}${x.m.trim() ? `<p class="muted">${hl(x.m, q)}</p>` : ''}</div>`).join('')}`);
  if (j.step || str(j.expect).trim() || str(j.contact).trim()) parts.push(`<div class="les-q">Kontakt${j.step ? ` · Stufe ${j.step}: ${hl(LADDER[j.step - 1], q)}` : ''}</div>${str(j.expect).trim() ? `<p><span class="muted">Erwartet:</span> ${hl(j.expect, q)}</p>` : ''}${str(j.contact).trim() ? `<p><span class="muted">Passiert:</span> ${hl(j.contact, q)}</p>` : ''}`);
  return `<article class="card les"><div class="row between"><b>${fmtDate(d)}</b><button class="link tiny" data-a="lesOpen" data-i="${d}">Bearbeiten</button></div>${parts.join('')}</article>`;
}
function lesList() {
  const all = lesEntries(lesQuery), list = all.slice(0, lesShow), q = lesQuery.trim();
  if (!all.length) return `<p class="empty">${q ? 'Nichts gefunden.' : 'Noch keine Einträge. Was du im Tagebuch schreibst, kannst du hier später nachlesen.'}</p>`;
  let mon = '', html = `<p class="tiny">${all.length} ${all.length === 1 ? 'Eintrag' : 'Einträge'}${q ? ` mit „${esc(q)}“` : ''}</p>`;
  list.forEach(([d, j]) => {
    const m = d.slice(0, 7);
    if (m !== mon) { mon = m; html += `<h2 class="les-mon">${MON[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}</h2>`; }
    html += lesEntryHTML(d, j, q);
  });
  if (all.length > list.length) html += `<button class="btn ghost block" data-a="lesMore">Ältere zeigen (${all.length - list.length})</button>`;
  return html;
}
function vLesen() {
  return `
  <h1>Tagebuch nachlesen</h1>
  <p class="lead small">Alle Einträge, die neuesten oben.</p>
  <input type="search" placeholder="Suchen, z. B. einen Namen …" value="${esc(lesQuery)}" data-f="lesQ" aria-label="Im Tagebuch suchen">
  <div id="leslist" class="mt">${lesList()}</div>`;
}

// ---------- RÜCKBLICK ----------
let rvWeek = null; // fixed when the review screen opens
function reviewWeek() {
  if (rvWeek) return rvWeek;
  const t = today(), wk = monday(t), prev = addDays(wk, -7);
  if (new Date().getDay() === 1 && !S.reviews[prev]) return prev;
  return wk;
}
function weekStats(wk) {
  const end = addDays(wk, 6);
  const inW = (d) => d >= wk && d <= end;
  const wos = S.workouts.filter((x) => inW(x.date));
  const meds = S.meditations.filter((m) => inW(m.date));
  const jd = Object.entries(S.journal).filter(([d, j]) => inW(d) && jFilled(j)).length;
  const lv = checksIn(wk, end).map((c) => c.level).concat(wos.flatMap((x) => [x.before, x.after]).filter(Boolean));
  return {
    wos: wos.length, medMin: meds.reduce((a, m) => a + m.min, 0), medDays: new Set(meds.map((m) => m.date)).size, jd,
    avg: lv.length ? (lv.reduce((a, b) => a + b, 0) / lv.length) : null,
  };
}
function vRueckblick() {
  const wk = reviewWeek(), st = weekStats(wk), r = S.reviews[wk] || {};
  const past = Object.keys(S.reviews).filter((k) => k !== wk).sort().reverse();
  return `
  <p class="muted small" style="margin:0">Woche ${weekNo(wk)} · ${fmtShort(wk)} bis ${fmtShort(addDays(wk, 6))}</p>
  <h1>Wochenrückblick</h1>
  <div class="stats">
    <div class="stat"><b>${st.wos} / ${S.settings.trainDays.length}</b><span>Trainings</span></div>
    <div class="stat"><b>${st.medMin} Min.</b><span>Meditation an ${st.medDays} ${st.medDays === 1 ? 'Tag' : 'Tagen'}</span></div>
    <div class="stat"><b>${st.jd} / 7</b><span>Tagebuch-Tage</span></div>
    <div class="stat"><b>${st.avg == null ? '–' : num(Math.round(st.avg * 10) / 10)}</b><span>Ø Anspannung</span></div>
  </div>
  <label class="f" for="r1">Was hat mich diese Woche an Menschen positiv überrascht?</label><textarea id="r1" data-f="rv" data-k="surprise">${esc(r.surprise)}</textarea>
  <label class="f" for="r2">Wo lag ich mit meiner Erwartung an andere daneben?</label><textarea id="r2" data-f="rv" data-k="wrong">${esc(r.wrong)}</textarea>
  <label class="f">Begegnungs-Leiter: meine aktuelle Stufe</label>
  <div class="ladder" style="display:grid;gap:8px">${LADDER.map((l, i) => `<button class="chip ${S.ladder === i + 1 ? 'on' : ''}" data-a="ladder" data-v="${i + 1}"><b>${i + 1}</b>${l}</button>`).join('')}</div>
  <label class="f" for="r3">Mein nächster konkreter Schritt <small>Wer, wo, wann?</small></label><input type="text" id="r3" data-f="rv" data-k="next" value="${esc(r.next)}">
  <details ${r.portrait ? 'open' : ''}><summary>Realitäts-Porträt (optional)</summary>
    <p class="small muted">Eine echte Person aus deinem Alltag, beschrieben wie in deinen Geschichten. Wie wirkt sie? Was tut sie? Was könnte sie antreiben? Was ist gut an ihr?</p>
    <input type="text" data-f="rv" data-k="who" value="${esc(r.who)}" placeholder="Wer?">
    <textarea class="big" style="margin-top:8px" data-f="rv" data-k="portrait">${esc(r.portrait)}</textarea>
  </details>
  <p class="tiny">Wird automatisch gespeichert.</p>
  ${past.length ? `<h2>Frühere Wochen</h2>${past.map((k) => { const p = S.reviews[k]; return `<details><summary>Woche ${weekNo(k)} · ${fmtShort(k)}</summary>${p.surprise ? `<p><b>Positiv überrascht:</b> ${esc(p.surprise)}</p>` : ''}${p.wrong ? `<p><b>Daneben gelegen:</b> ${esc(p.wrong)}</p>` : ''}${p.next ? `<p><b>Nächster Schritt:</b> ${esc(p.next)}</p>` : ''}${p.portrait ? `<p><b>Porträt${p.who ? ': ' + esc(p.who) : ''}</b><br>${esc(p.portrait)}</p>` : ''}</details>`; }).join('')}` : ''}`;
}

// ---------- SCHATZKISTE ----------
let gemQuery = '';
function vSchatz() {
  const list = gems().filter((g) => !gemQuery || (g.person + ' ' + (g.meaning || '')).toLowerCase().includes(gemQuery.toLowerCase()));
  const portraits = Object.entries(S.reviews).filter(([, r]) => r.portrait).sort().reverse();
  return `
  <h1>Schatzkiste</h1>
  <p class="lead small">Alles Gute, das du festgehalten hast. Lies hier, wenn das Misstrauen wieder lauter wird.</p>
  <input type="search" placeholder="Suchen …" value="${esc(gemQuery)}" data-f="gemQ">
  <div id="gemlist" class="mt">${gemList(list)}</div>
  ${portraits.length ? `<h2>Porträts</h2>${portraits.map(([k, r]) => `<details><summary>${esc(r.who || 'Porträt')} · ${fmtShort(k)}</summary><p>${esc(r.portrait)}</p></details>`).join('')}` : ''}`;
}
const gemList = (list) => (list.length ? `<p class="tiny">${list.length} ${list.length === 1 ? 'Eintrag' : 'Einträge'}</p>${list.map(gemHTML).join('')}` : `<p class="empty">${gemQuery ? 'Nichts gefunden.' : 'Noch leer. Jeder Tagebuch-Eintrag landet hier.'}</p>`);

// ---------- VERLAUF ----------
let liftSel = null;
const LIFTS = { goblet: 'Goblet', squat: 'Kniebeuge', bench: 'Bank', rdl: 'RDL', deadlift: 'Kreuzheben', trapbar: 'Trap-Bar', ohp: 'Schulter', row: 'Rudern', latpull: 'Latzug', inclinedb: 'Schrägbank', legpress: 'Beinpresse', hipthrust: 'Hip Thrust', lunge: 'Ausfallschritt', farmer: 'Farmer', facepull: 'Face Pulls', curl: 'Curls', triceps: 'Trizeps', lateral: 'Seitheben', calf: 'Waden', legcurl: 'Beinbeuger' };
const hasLift = (k) => S.workouts.some((x) => (x.sets[k] || []).some((y) => y.done && Number(y.kg) > 0));
function vVerlauf() {
  const weeks = [];
  for (let i = 0; i < 8; i++) { const wk = addDays(monday(today()), -7 * i); if (wk >= monday(S.settings.start)) weeks.push(wk); }
  // only exercises with weights you actually logged (all of them while there is no data yet)
  const withData = Object.keys(LIFTS).concat(Object.keys(S.customEx)).filter((k) => EX[k] && !EX[k].bw && hasLift(k));
  const lifts = Object.fromEntries((withData.length ? withData : ['goblet', 'bench', 'rdl', 'trapbar']).map((k) => [k, LIFTS[k] || EX[k].name]));
  if (!liftSel || !lifts[liftSel]) liftSel = Object.keys(lifts)[0];
  return `
  <h1>Verlauf</h1>
  <h2>Anspannung, letzte 30 Tage</h2>
  <article class="card"><div class="chart" id="chTension"></div><p class="tiny" style="margin:6px 0 0">Tagesdurchschnitt aus Check-ins, Training und Meditation</p></article>
  <h2>Kraft</h2>
  <div class="chips" style="margin-bottom:10px">${Object.entries(lifts).map(([k, n]) => `<button class="chip ${liftSel === k ? 'on' : ''}" data-a="lift" data-v="${k}">${n}</button>`).join('')}</div>
  <article class="card"><div class="chart" id="chLift"></div><p class="tiny" style="margin:6px 0 0">Schwerster erledigter Satz pro Einheit (${EX[liftSel].unit || 'kg'})</p></article>
  <h2>Wochen</h2>
  <article class="card"><table class="wk"><thead><tr><th>Woche</th><th>Training</th><th>Meditation</th><th>Tagebuch</th></tr></thead><tbody>
    ${weeks.map((wk) => { const s = weekStats(wk); return `<tr><td>${weekNo(wk)} · ${fmtShort(wk).slice(3)}</td><td>${s.wos}</td><td>${s.medMin} Min.</td><td>${s.jd}/7</td></tr>`; }).join('')}
  </tbody></table></article>
  `;
}
function tensionSeries() {
  const out = [];
  for (let i = 29; i >= 0; i--) {
    const d = addDays(today(), -i);
    const v = checksIn(d, d).map((c) => c.level).concat(S.workouts.filter((x) => x.date === d).flatMap((x) => [x.before, x.after]).filter(Boolean));
    out.push({ label: fmtShort(d), y: v.length ? v.reduce((a, b) => a + b, 0) / v.length : null });
  }
  return out;
}
function liftSeries(k) {
  const ids = [k];
  return S.workouts.filter((x) => ids.some((id) => x.sets[id])).map((x) => {
    const sets = ids.flatMap((id) => (x.sets[id] || []).filter((s) => s.done));
    return { label: fmtShort(x.date), y: sets.length ? Math.max(...sets.map((s) => Number(s.kg) || 0)) : null };
  }).filter((p) => p.y != null).slice(-20);
}
function lineChart(id, pts, fixed) {
  const box = document.getElementById(id); if (!box) return;
  const draw = () => {
    const W = box.clientWidth, H = box.clientHeight; if (!W) return;
    const vals = pts.map((p) => p.y).filter((v) => v != null);
    if (vals.length < 1) { box.innerHTML = '<p class="empty">Noch keine Daten.</p>'; return; }
    const min = fixed ? fixed[0] : Math.floor(Math.min(...vals) * 0.9), max = fixed ? fixed[1] : Math.ceil(Math.max(...vals) * 1.05) || 1;
    const pl = 30, pr = 10, pt = 10, pb = 22, n = pts.length;
    const x = (i) => pl + (n <= 1 ? (W - pl - pr) / 2 : (i * (W - pl - pr)) / (n - 1));
    const y = (v) => pt + (1 - (v - min) / ((max - min) || 1)) * (H - pt - pb);
    const ticks = [min, (min + max) / 2, max];
    let path = '', dots = '';
    pts.forEach((p, i) => { if (p.y == null) return; path += `${path ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.y).toFixed(1)}`; dots += `<circle class="dt" cx="${x(i).toFixed(1)}" cy="${y(p.y).toFixed(1)}" r="3"/>`; });
    const lab = n > 1 ? [0, n - 1] : [0];
    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}">${ticks.map((t) => `<line class="gl" x1="${pl}" x2="${W - pr}" y1="${y(t)}" y2="${y(t)}"/><text x="${pl - 6}" y="${y(t) + 4}" text-anchor="end">${num(Math.round(t * 10) / 10)}</text>`).join('')}
      <path class="ln" d="${path}"/>${dots}${lab.map((i) => `<text x="${x(i)}" y="${H - 5}" text-anchor="${i === 0 && n > 1 ? 'start' : i === n - 1 && n > 1 ? 'end' : 'middle'}">${pts[i].label}</text>`).join('')}</svg>`;
  };
  const ro = new ResizeObserver(draw); ro.observe(box); observers.push(ro);
}

// ---------- TRAININGSPLÄNE ----------
// Plans are written in a small text format. The built-in plans use the same parser as uploaded ones.
// The beginner plan is the original one with automatic phases ("legacy": days A/B from dayList()).
const normName = (s) => str(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
const EX_ALIAS = {
  kniebeuge: 'squat', langhantelkniebeuge: 'squat', squat: 'squat', goblet: 'goblet', gobletsquat: 'goblet', bankdruecken: 'bench', benchpress: 'bench',
  rudern: 'row', kabelrudern: 'row', rumaenischeskreuzheben: 'rdl', rdl: 'rdl', kreuzheben: 'deadlift', deadlift: 'deadlift', trapbar: 'trapbar',
  trapbarkreuzheben: 'trapbar', schulterdruecken: 'ohp', overheadpress: 'ohp', latzug: 'latpull', klimmzug: 'pullup', klimmzuege: 'pullup', pullup: 'pullup',
  pullups: 'pullup', ausfallschritt: 'lunge', ausfallschritte: 'lunge', farmerswalk: 'farmer', farmer: 'farmer', deadbug: 'deadbug',
  schraegbankdruecken: 'inclinedb', schraegbank: 'inclinedb', beinpresse: 'legpress', legpress: 'legpress', hipthrust: 'hipthrust', hipthrusts: 'hipthrust',
  facepull: 'facepull', facepulls: 'facepull', curl: 'curl', curls: 'curl', bizepscurl: 'curl', bizepscurls: 'curl', bizeps: 'curl', trizeps: 'triceps',
  trizepsdruecken: 'triceps', seitheben: 'lateral', wadenheben: 'calf', waden: 'calf', beinbeuger: 'legcurl', legcurl: 'legcurl', plank: 'plank', unterarmstuetz: 'plank',
  liegestuetz: 'pushup', liegestuetze: 'pushup', pushup: 'pushup', pushups: 'pushup', butterfly: 'fly', flys: 'fly', dip: 'dips', dips: 'dips',
  kurzhantelrudern: 'dbrow', einarmigesrudern: 'dbrow', hyperextension: 'backext', rueckenstrecker: 'backext', hammercurl: 'hammer', hammercurls: 'hammer',
  trizepsueberkopf: 'ohtri', frenchpress: 'ohtri', beinstrecker: 'legext', legextension: 'legext', reversebutterfly: 'revfly', reverseflys: 'revfly',
  crunch: 'crunch', crunches: 'crunch', beinheben: 'legraise', laufband: 'treadmill', treadmill: 'treadmill', ergometer: 'bike', fahrrad: 'bike',
  fahrradergometer: 'bike', radfahren: 'bike', crosstrainer: 'crosstrainer', rudergeraet: 'rower', rower: 'rower', stepper: 'stairs',
};
function matchEx(name) {
  const n = normName(name);
  if (!n) return null;
  if (EX_ALIAS[n] && EX[EX_ALIAS[n]]) return EX_ALIAS[n];
  for (const [id, e] of Object.entries(EX)) {
    if (e.custom) continue;
    if (id === n || normName(e.name) === n || normName(e.name.replace(/\s*\(.*\)/, '')) === n) return id;
  }
  if (S && S.customEx) for (const [id, c] of Object.entries(S.customEx)) if (normName(c.name) === n) return id;
  return null;
}
function parsePlan(text) {
  const out = { name: '', level: '', when: '', perWeek: '', deload: 0, info: '', days: [] }, errors = [];
  let day = null;
  str(text).replace(/\r/g, '').split('\n').slice(0, 400).forEach((raw, i) => {
    const l = raw.replace(/\s+#.*$/, '').trim();
    if (!l || l.startsWith('#')) return;
    const kv = l.match(/^(Plan|Name|Stufe|Level|Für|Fuer|Pro Woche|Leichte Woche|Deload|Info|Beschreibung|Tag)\s*:\s*(.*)$/i);
    if (kv) {
      const k = normName(kv[1]), v = kv[2].trim();
      if (k === 'tag') { day = { name: v.slice(0, 40) || `Tag ${out.days.length + 1}`, ex: [] }; out.days.push(day); }
      else if (k === 'plan' || k === 'name') out.name = v.slice(0, 60);
      else if (k === 'stufe' || k === 'level') out.level = v.slice(0, 30);
      else if (k === 'fuer') out.when = v.slice(0, 40);
      else if (k === 'prowoche') out.perWeek = v.replace(/[^0-9–-]/g, '').slice(0, 7);
      else if (k === 'leichtewoche' || k === 'deload') { const n = parseInt((v.match(/\d+/) || ['0'])[0], 10); out.deload = n >= 3 && n <= 12 ? n : 0; }
      else out.info = (out.info ? out.info + ' ' : '') + v.slice(0, 400);
      return;
    }
    const m = l.replace(/^[-•*]\s*/, '').replace(/^\d+[.)]\s+/, '').match(/^(.+?)\s+(\d+)\s*[x×]\s*(\d+)(?:\s*[-–]\s*(\d+))?(.*)$/i);
    if (!m) { errors.push({ line: i + 1, text: l.slice(0, 60), why: 'nicht verstanden' }); return; }
    if (!day) { errors.push({ line: i + 1, text: l.slice(0, 60), why: 'steht vor der ersten „Tag:“-Zeile' }); return; }
    const sets = +m[2], lo = +m[3], hi = m[4] ? +m[4] : lo, rest = m[5] || '';
    if (sets < 1 || sets > 10 || lo < 1 || hi > 300 || hi < lo) { errors.push({ line: i + 1, text: l.slice(0, 60), why: 'Zahlen prüfen (1–10 Sätze, Wiederholungen von–bis)' }); return; }
    if (day.ex.length >= 15) { errors.push({ line: i + 1, text: l.slice(0, 60), why: 'mehr als 15 Übungen an einem Tag' }); return; }
    const rir = (rest.match(/Reserve\s*:?\s*(\d+(?:\s*[-–]\s*\d+)?)/i) || [])[1];
    const pause = (rest.match(/Pause\s*:?\s*(\d+)/i) || [])[1];
    const name = m[1].trim().replace(/[:,;-]+$/, '').trim().slice(0, 40);
    day.ex.push({
      name, id: matchEx(name), sets, lo, hi, rir: rir ? rir.replace(/\s+/g, '').replace('-', '–') : '',
      rest: pause ? Math.min(600, Math.max(15, +pause)) : 0,
      type: /\bSek/i.test(rest) ? 'sec' : /\bMin/i.test(rest) ? 'min' : /(Körpergewicht|Koerpergewicht|Eigengewicht|ohne Gewicht)/i.test(rest) ? 'bw' : 'kg',
    });
  });
  out.days = out.days.filter((d) => d.ex.length).slice(0, 8);
  const seen = {};
  out.days.forEach((d) => { let n = d.name, k = 2; while (seen[normName(n)]) n = `${d.name} ${k++}`; seen[normName(n)] = 1; d.name = n; });
  if (!out.name) out.name = 'Eigener Plan';
  return { plan: out, errors };
}
const PLAN_TXT = {
  ok_uk: `Plan: Fortgeschritten · Ober-/Unterkörper
Stufe: Fortgeschritten
Für: ab ca. 3 Monaten Training
Pro Woche: 4
Info: Der übliche nächste Schritt nach dem Ganzkörperplan: Oberkörper und Beine im Wechsel. Jede Muskelgruppe zweimal pro Woche, Grundübungen schwerer, Hilfsübungen im Volumen. Mit 3 Tagen pro Woche läuft die Reihe einfach weiter.

Tag: Oberkörper A
Bankdrücken 4x5-8 Reserve 2 Pause 150
Rudern am Kabel 4x6-10 Reserve 2 Pause 120
Schulterdrücken 3x6-10 Reserve 2 Pause 120
Latzug 3x8-12 Reserve 2 Pause 90
Bizeps-Curls 2x10-15 Reserve 1-2 Pause 60
Trizepsdrücken 2x10-15 Reserve 1-2 Pause 60

Tag: Unterkörper A
Kniebeuge 4x5-8 Reserve 2 Pause 180
Rumänisches Kreuzheben 3x8-10 Reserve 2 Pause 120
Beinpresse 3x10-12 Reserve 2 Pause 120
Beinbeuger 3x10-12 Reserve 1-2 Pause 60
Wadenheben 3x10-15 Reserve 1-2 Pause 60
Plank 3x30-60 Sek Pause 60

Tag: Oberkörper B
Schulterdrücken 4x5-8 Reserve 2 Pause 150
Klimmzug 4x5-8 Reserve 2 Pause 120
Schrägbankdrücken 3x8-12 Reserve 2 Pause 120
Rudern am Kabel 3x10-12 Reserve 2 Pause 90
Seitheben 3x12-15 Reserve 1-2 Pause 60
Face Pulls 3x12-15 Reserve 1-2 Pause 60

Tag: Unterkörper B
Kreuzheben 4x4-6 Reserve 2 Pause 180
Hip Thrust 3x8-12 Reserve 2 Pause 120
Ausfallschritte 3x8-12 Reserve 2 Pause 90
Beinbeuger 3x10-12 Reserve 1-2 Pause 60
Wadenheben 3x10-15 Reserve 1-2 Pause 60
Dead Bug 3x10-12 Pause 60
`,
  ppl: `Plan: Experte · Drücken/Ziehen/Beine
Stufe: Experte
Für: ab ca. 1 Jahr Training
Pro Woche: 4-6
Leichte Woche: alle 6 Wochen
Info: Sechs Tage in fester Reihe: erst schwer mit wenigen Wiederholungen, dann Volumen mit mehr Wiederholungen. Bei 6 Trainings pro Woche ist die Reihe in einer Woche durch, bei 4 in anderthalb. Jede 6. Woche ist automatisch eine leichte Woche zur Erholung.

Tag: Drücken schwer
Bankdrücken 5x3-5 Reserve 1-2 Pause 180
Schulterdrücken 4x5-7 Reserve 2 Pause 150
Schrägbankdrücken 3x8-10 Reserve 2 Pause 120
Trizepsdrücken 3x10-12 Reserve 1 Pause 60
Seitheben 3x12-15 Reserve 1 Pause 60

Tag: Ziehen schwer
Kreuzheben 5x3-5 Reserve 1-2 Pause 210
Klimmzug 4x5-8 Reserve 1-2 Pause 150
Rudern am Kabel 4x6-8 Reserve 2 Pause 120
Face Pulls 3x12-15 Reserve 1 Pause 60
Bizeps-Curls 3x8-12 Reserve 1 Pause 60

Tag: Beine schwer
Kniebeuge 5x3-5 Reserve 1-2 Pause 210
Rumänisches Kreuzheben 3x6-8 Reserve 2 Pause 150
Beinpresse 3x8-10 Reserve 2 Pause 120
Wadenheben 4x8-12 Reserve 1 Pause 60
Plank 3x45-60 Sek Pause 60

Tag: Drücken Volumen
Schrägbankdrücken 4x8-12 Reserve 1-2 Pause 120
Bankdrücken 3x8-10 Reserve 2 Pause 120
Schulterdrücken 3x8-10 Reserve 2 Pause 90
Seitheben 4x12-20 Reserve 1 Pause 60
Trizepsdrücken 3x12-15 Reserve 1 Pause 60

Tag: Ziehen Volumen
Latzug 4x8-12 Reserve 1-2 Pause 90
Rudern am Kabel 4x10-12 Reserve 1-2 Pause 90
Klimmzug 3x6-10 Reserve 1-2 Pause 120
Face Pulls 3x15-20 Reserve 1 Pause 60
Bizeps-Curls 3x10-15 Reserve 1 Pause 60

Tag: Beine Volumen
Kniebeuge 3x8-10 Reserve 2 Pause 150
Hip Thrust 4x8-12 Reserve 1-2 Pause 120
Ausfallschritte 3x10-12 Reserve 2 Pause 90
Beinbeuger 4x10-15 Reserve 1 Pause 60
Wadenheben 4x12-15 Reserve 1 Pause 60
Dead Bug 3x10-12 Pause 60
`,
};
PLAN_TXT.split2 = `Plan: Split · 2 Muskelgruppen pro Tag
Stufe: Fortgeschritten
Für: ab ca. 3 Monaten Training
Pro Woche: 3-4
Leichte Woche: alle 8 Wochen
Info: Jeder Tag trainiert zwei Muskelgruppen, vier Tage reihum: Brust und Trizeps, Rücken und Bizeps, Beine und Bauch, Schultern und Bauch. Jede Gruppe bekommt viel Volumen und dann Ruhe bis zur nächsten Runde.

Tag: Brust + Trizeps
Bankdrücken 4x6-10 Reserve 2 Pause 150
Schrägbankdrücken 3x8-12 Reserve 2 Pause 120
Butterfly 3x10-15 Reserve 1-2 Pause 75
Trizepsdrücken 3x10-12 Reserve 1-2 Pause 60
Trizeps über Kopf 2x10-15 Reserve 1-2 Pause 60

Tag: Rücken + Bizeps
Latzug 4x8-12 Reserve 2 Pause 120
Rudern am Kabel 3x8-12 Reserve 2 Pause 90
Kurzhantelrudern 3x8-12 Reserve 2 Pause 90
Bizeps-Curls 3x8-12 Reserve 1-2 Pause 60
Hammercurls 2x10-15 Reserve 1-2 Pause 60

Tag: Beine + Bauch
Kniebeuge 4x6-10 Reserve 2 Pause 180
Beinpresse 3x10-12 Reserve 2 Pause 120
Beinbeuger 3x10-12 Reserve 1-2 Pause 60
Wadenheben 3x12-15 Reserve 1-2 Pause 60
Crunches 3x12-20 Pause 45
Plank 3x30-60 Sek Pause 60

Tag: Schultern + Bauch
Schulterdrücken 4x6-10 Reserve 2 Pause 120
Seitheben 3x12-15 Reserve 1-2 Pause 60
Reverse Butterfly 3x12-15 Reserve 1-2 Pause 60
Face Pulls 2x12-15 Reserve 1-2 Pause 60
Beinheben 3x10-15 Pause 45
Dead Bug 3x10-12 Pause 60
`;
const FORMAT_TXT = `# Zeilen mit # werden ignoriert
Plan: Mein Plan
Stufe: Fortgeschritten
Pro Woche: 3
Leichte Woche: alle 6 Wochen
Info: Kurze Beschreibung (optional)

Tag: Oberkörper
Bankdrücken 4x6-8 Reserve 2 Pause 150
Klimmzug 3x6-10
Plank 3x30-60 Sek

Tag: Beine
Kniebeuge 4x5-8 Reserve 2 Pause 180
Wadenheben 3x12-15
`;
const planFrom = (id, p) => ({
  id, name: p.name, level: p.level, when: p.when, perWeek: p.perWeek, deload: p.deload, info: p.info,
  days: p.days.map((d) => ({ name: d.name, ex: d.ex.filter((e) => e.id).map((e) => ({ id: e.id, sets: e.sets, lo: e.lo, hi: e.hi, rir: e.rir, rest: e.rest })) })),
});
const PLANS = {
  start: { id: 'start', legacy: true, name: 'Anfänger · Ganzkörper', level: 'Anfänger', when: '0–3 Monate', perWeek: '3', deload: 0,
    info: 'Ganzkörper an 3 Tagen, Tag A und B im Wechsel. Startet mit leichten Gewichten und sauberer Technik, ab Woche 5 und 13 wird es automatisch schwerer (Phasen).' },
};
Object.entries(PLAN_TXT).forEach(([id, txt]) => {
  const r = parsePlan(txt);
  r.plan.days.forEach((d) => d.ex.forEach((e) => { if (!e.id) console.warn('plan exercise unknown:', id, e.name); }));
  PLANS[id] = planFrom(id, r.plan);
});
const clampInt = (v, lo, hi, d) => { const n = Math.round(numOr(v, d)); return Math.min(hi, Math.max(lo, n)); };
const cleanTg = (e) => { const lo = clampInt(e.lo, 1, 300, 8); return { id: e.id, sets: clampInt(e.sets, 1, 10, 3), lo, hi: Math.max(lo, clampInt(e.hi, 1, 300, lo)), rir: str(e.rir).slice(0, 8), rest: clampInt(e.rest, 0, 600, 0) }; };
function cleanPlans(m) {
  const out = {};
  if (!isObj(m)) return out;
  Object.entries(m).forEach(([id, p]) => {
    if (!/^p_[a-z0-9]{3,24}$/.test(id) || !isObj(p) || !Array.isArray(p.days)) return;
    const days = p.days.filter(isObj).slice(0, 8).map((d) => ({ name: str(d.name).trim().slice(0, 40), ex: (Array.isArray(d.ex) ? d.ex : []).filter((e) => isObj(e) && typeof e.id === 'string' && EX[e.id]).slice(0, 15).map(cleanTg) })).filter((d) => d.name && d.ex.length);
    if (!days.length) return;
    const dl = numOr(p.deload, 0);
    out[id] = { id, custom: true, name: str(p.name).trim().slice(0, 60) || 'Eigener Plan', level: str(p.level).slice(0, 30), when: str(p.when).slice(0, 40), perWeek: str(p.perWeek).slice(0, 7), deload: dl >= 3 && dl <= 12 ? Math.round(dl) : 0, info: str(p.info).slice(0, 400), days };
  });
  return out;
}
const allPlans = () => Object.assign({}, PLANS, (S && S.customPlans) || {});
const curPlan = () => allPlans()[S.settings.plan] || PLANS.start;
const planDays = (p) => (p.legacy ? ['A', 'B'] : p.days.map((d) => d.name));
const dayLabel = (p, key) => (p.legacy ? `Tag ${key}` : key);
const woLabel = (w) => ((w.plan || 'start') === 'start' ? `Tag ${esc(w.day)}` : esc(w.day));
const planPhase = (p) => (p.legacy ? phaseOf(weekNo()) : /experte|profi/i.test(p.level) ? 3 : 2);
const planWeek = () => Math.max(1, Math.floor(diffDays(monday(S.settings.planStart || S.settings.start), monday(today())) / 7) + 1);
const isDeload = (p) => !!p.deload && p.id === S.settings.plan && planWeek() % p.deload === 0;
const tgOf = (A, id) => (A.tg && A.tg[id]) || Object.assign({ id, rest: EX[id].rest }, target(id, A.phase));
const wkRange = (s) => { const m = str(s).match(/(\d+)(?:\s*[-–]\s*(\d+))?/); return m ? [+m[1], +(m[2] || m[1])] : null; };
// exercises and targets of one plan day; a light week has fewer sets and more reserve
function dayPlan(p, key, raw) {
  const ph = planPhase(p);
  if (p.legacy) return livePlan(dayList(key, ph).map((id) => Object.assign({ id, rest: EX[id].rest }, target(id, ph))), ph);
  const d = p.days.find((x) => x.name === key) || p.days[0], dl = !raw && isDeload(p);
  return livePlan(d.ex.filter((e) => EX[e.id]).map((e) => ({ id: e.id, sets: dl ? Math.max(2, Math.round(e.sets * 0.6)) : e.sets, lo: e.lo, hi: e.hi, rir: dl ? '3–4' : e.rir, rest: e.rest || EX[e.id].rest })), ph);
}
// the next day in the plan's order, after the last training done with this plan
function nextDay() {
  const p = curPlan(), keys = planDays(p);
  for (let i = S.workouts.length - 1; i >= 0; i--) {
    const w = S.workouts[i];
    if ((w.plan || 'start') === p.id) return keys[(keys.indexOf(w.day) + 1) % keys.length];
  }
  return keys[0];
}
const exName = (id) => ((S.exMod[id] || {}).name || (EX[id].custom ? (S.customEx[id] || {}).name || EX[id].name : unhtml(EX[id].name)));
function planToText(p) {
  const L = [`Plan: ${p.name}`];
  if (p.level) L.push(`Stufe: ${p.level}`);
  if (p.when) L.push(`Für: ${p.when}`);
  if (p.perWeek) L.push(`Pro Woche: ${p.perWeek}`);
  if (p.deload) L.push(`Leichte Woche: alle ${p.deload} Wochen`);
  if (p.info) L.push(`Info: ${p.info}`);
  if (p.legacy) L.push('# In der App steigert dieser Plan die Phasen automatisch. Hier steht die aktuelle Phase.');
  planDays(p).forEach((k) => {
    L.push('', `Tag: ${dayLabel(p, k)}`);
    (p.legacy ? dayPlan(p, k) : p.days.find((d) => d.name === k).ex).forEach((e) => {
      const ex = EX[e.id];
      L.push(`${exName(e.id)} ${e.sets}x${e.lo}${e.hi !== e.lo ? '-' + e.hi : ''}${e.rir ? ' Reserve ' + e.rir.replace('–', '-') : ''}${e.rest && !p.legacy ? ' Pause ' + e.rest : ''}${ex.repUnit === 'Sek.' ? ' Sek' : ex.repUnit === 'Min.' ? ' Min' : ''}${ex.custom && ex.bw && !ex.repUnit ? ' Körpergewicht' : ''}`);
    });
  });
  return L.join('\n') + '\n';
}
function planDaysHTML(p) {
  return planDays(p).map((k) => `<p class="small" style="margin:12px 0 4px"><b>${esc(dayLabel(p, k))}</b></p><ul class="plan-ex">${dayPlan(p, k, true).map((t) => `<li><span>${EX[t.id].name}</span><span class="tiny">${t.sets} × ${t.lo}${t.hi !== t.lo ? '–' + t.hi : ''} ${repUnit(t.id)}</span></li>`).join('')}</ul>`).join('');
}
function vPlaene() {
  const cur = curPlan(), list = Object.values(allPlans());
  return `
  <h1>Trainingspläne</h1>
  <p class="lead small">Ein Plan legt fest, welche Übungen an welchem Trainingstag dran sind. Die App nimmt immer den nächsten Tag der Reihe, egal an welchem Wochentag du trainierst.</p>
  <a class="card" href="#uebungen" style="display:flex;align-items:center;gap:10px;text-decoration:none;color:inherit"><div class="grow"><b>Übungen bearbeiten</b><div class="small muted">Gerät fehlt im Studio? Übung löschen oder ersetzen</div></div><span class="chev">›</span></a>
  ${list.map((p) => `<article class="card ${p.id === cur.id ? 'plan-on' : ''}">
    <div class="card-when">${esc(p.level || 'Eigener Plan')}${p.when ? ' · ' + esc(p.when) : ''}${p.perWeek ? ` · ${esc(p.perWeek)}× pro Woche` : ''}</div>
    <h3>${esc(p.name)}</h3>
    ${p.info ? `<p class="small muted">${esc(p.info)}</p>` : ''}
    <details><summary>${planDays(p).length} Trainingstage ansehen</summary>${planDaysHTML(p)}</details>
    ${p.id === cur.id ? '<p class="small" style="margin:12px 0 0"><b>✓ Dein aktueller Plan</b></p>' : `<button class="btn" data-a="planUse" data-i="${esc(p.id)}">Diesen Plan nehmen</button>`}
    <div class="row wrap"><button class="link" data-a="planEdit" data-i="${esc(p.id)}">Bearbeiten</button><button class="link" data-a="planDl" data-i="${esc(p.id)}">Als Textdatei speichern</button>${p.custom ? `<button class="link" data-a="planDel" data-i="${esc(p.id)}" style="color:#b33a2f">Löschen</button>` : ''}</div>
  </article>`).join('')}
  <h2>Eigener Plan</h2>
  <article class="card">
    <p class="small" style="margin-top:0">Schreib deinen Plan als Text oder lass ihn dir von einer KI erstellen, im gleichen Format wie die Pläne oben. Jeder Plan lässt sich als Vorlage speichern.</p>
    <button class="btn block" data-a="planNew">Eigenen Plan hinzufügen</button>
    <details><summary>So sieht das Format aus</summary>
      <pre class="plan-src">${esc(FORMAT_TXT)}</pre>
      <ul class="small">
        <li>Jede Übung: <b>Name Sätze x Wiederholungen</b>, z. B. <code>4x6-8</code>.</li>
        <li>Optional dahinter: <code>Reserve 2</code> (Wiederholungen Reserve), <code>Pause 120</code> (Sekunden), <code>Sek</code> für Übungen auf Zeit, <code>Körpergewicht</code>.</li>
        <li>Unbekannte Übungen legt die App als eigene Übung an.</li>
        <li>Bis zu 8 Tage mit je 15 Übungen.</li>
      </ul>
      <p class="tiny">Bekannte Übungen: ${Object.values(EX).filter((e) => !e.custom).map((e) => e.name).join(', ')}</p>
      <button class="link" data-a="fmtCopy">Beispiel kopieren</button>
    </details>
  </article>`;
}
// ---------- PLAN BEARBEITEN ----------
let PE = null; // id of the plan in the editor
// built-in plans are edited as an own copy; the original stays available
function copyPlan(p) {
  const id = 'p_' + uid();
  const days = planDays(p).map((k) => ({ name: dayLabel(p, k).slice(0, 40), ex: (p.legacy ? dayPlan(p, k, true) : p.days.find((d) => d.name === k).ex).map((e) => cleanTg({ id: e.id, sets: e.sets, lo: e.lo, hi: e.hi, rir: e.rir, rest: p.legacy ? 0 : e.rest })) }));
  S.customPlans[id] = { id, custom: true, name: (p.name + ' (eigen)').slice(0, 60), level: str(p.level), when: str(p.when), perWeek: str(p.perWeek), deload: p.deload || 0, info: str(p.info), days };
  if (S.settings.plan === p.id) { S.settings.plan = id; S.settings.changedAt = Date.now(); }
  save();
  return id;
}
const peDayOf = (i) => { const p = S.customPlans[PE]; return p && p.days[Number(i)]; };
function vPlanEdit() {
  const p = S.customPlans[PE];
  if (!p) return `<h1>Plan bearbeiten</h1><p class="empty">Diesen Plan gibt es nicht mehr.</p><a class="btn" href="#plaene">Zu den Plänen</a>`;
  const num = (i, j, k, v, lbl) => `<label><input type="number" inputmode="numeric" min="1" max="${k === 'sets' ? 10 : 300}" value="${esc(v)}" data-f="peEx" data-i="${i}" data-j="${j}" data-k="${k}"><small>${lbl}</small></label>`;
  return `
  <a class="link" href="#plaene">‹ Alle Pläne</a>
  <h1>Plan bearbeiten</h1>
  <label class="f" for="pen">Name</label><input type="text" id="pen" maxlength="60" value="${esc(p.name)}" data-f="peName">
  ${p.id === S.settings.plan ? '<p class="tiny">Das ist dein aktueller Plan. Änderungen gelten ab dem nächsten Training.</p>' : `<button class="btn ghost block mt" data-a="planUse" data-i="${esc(p.id)}">Diesen Plan nehmen</button>`}
  ${p.days.map((d, i) => `<article class="card pe-day">
    <div class="row"><input type="text" class="grow" maxlength="40" value="${esc(d.name)}" data-f="peDay" data-i="${i}" aria-label="Name von Trainingstag ${i + 1}">
      ${p.days.length > 1 ? `<button class="link" data-a="peDayDel" data-i="${i}" style="color:#b33a2f">Tag löschen</button>` : ''}</div>
    ${d.ex.map((e, j) => { const cardio = EX[e.id].kind === 'cardio'; return `<div class="pe-row">
      <div class="pe-nm"><button class="pe-ex grow" data-a="exEdit" data-i="${esc(e.id)}">${EX[e.id].name}${EX[e.id].hidden ? ` <span class="xtag">${liveId(e.id) ? 'ersetzt durch ' + EX[liveId(e.id)].name : 'gelöscht'}</span>` : ''}</button>${j > 0 ? `<button class="pe-b" data-a="peUp" data-i="${i}" data-j="${j}" aria-label="Nach oben">↑</button>` : ''}<button class="pe-b" data-a="peExDel" data-i="${i}" data-j="${j}" aria-label="Entfernen">✕</button></div>
      <div class="pe-num">${cardio ? num(i, j, 'lo', e.lo, 'Minuten') : num(i, j, 'sets', e.sets, 'Sätze') + num(i, j, 'lo', e.lo, 'von') + num(i, j, 'hi', e.hi, 'bis ' + repUnit(e.id))}</div>
    </div>`; }).join('')}
    ${d.ex.length < 15 ? `<button class="link" data-a="peAdd" data-i="${i}">+ Übung</button>` : ''}
  </article>`).join('')}
  ${p.days.length < 8 ? '<button class="btn ghost block" data-a="peDayAdd">+ Trainingstag</button>' : ''}
  <a class="btn block mt" href="#plaene">Fertig</a>
  <p class="tiny center">Änderungen werden sofort gespeichert. Tippe einen Übungsnamen an, um die Übung selbst zu ändern. <a class="link" href="#uebungen" style="display:inline;padding:0">Alle Übungen</a></p>`;
}
function pePickHTML(i) {
  const d = peDayOf(i); if (!d) return '';
  const have = d.ex.map((e) => e.id), seen = new Set();
  const chips = (ids) => ids.filter((id) => EX[id] && !have.includes(id)).map((id) => { seen.add(id); return `<button class="chip" data-a="peAddGo" data-i="${i}" data-v="${esc(id)}">${EX[id].name}</button>`; }).join('');
  const blocks = [['Aufwärmen & Cardio', cardioIds()]].concat(Object.entries(GROUPS).map(([g, n]) => [n, groupIds(g)]));
  let html = blocks.map(([n, ids]) => { const h = chips(ids); return h ? `<p class="tiny" style="margin:12px 0 6px">${n}</p><div class="chips">${h}</div>` : ''; }).join('');
  const rest = chips(Object.keys(EX).filter((id) => !seen.has(id) && liveEx(id)));
  if (rest) html += `<p class="tiny" style="margin:12px 0 6px">Weitere und eigene</p><div class="chips">${rest}</div>`;
  return `<h3>Übung für „${esc(d.name)}“</h3>${html}<div class="sheet-acts col"><button class="link" data-a="sheetClose">Abbrechen</button></div>`;
}

// ---------- NACHTRAGEN (last 7 days) ----------
let NT = null, NQ = null, NM = null, NC = null;
const NT_DAYS = () => Array.from({ length: 8 }, (_, i) => addDays(today(), -i));
const inNT = (d) => isDay(d) && d <= today() && d >= addDays(today(), -7);
function tsAt(d, hm) {
  const [h, m] = str(hm).split(':').map(Number), x = pdate(d);
  x.setHours(Number.isFinite(h) ? h : 12, Number.isFinite(m) ? m : 0, 0, 0);
  return x.getTime();
}
const freeTs = (list, ts) => { while (list.some((x) => x.ts === ts)) ts++; return ts; }; // the time is the key of an entry
const medName = (m) => (m.mode === 'audio' ? (m.title || 'Eigenes Audio') : MODES[m.mode] ? MODES[m.mode].name : 'Meditation');
function vNachtragen() {
  if (!inNT(NT)) NT = today();
  const d = NT;
  const wos = S.workouts.filter((w) => w.date === d);
  const meds = S.meditations.filter((m) => m.date === d).sort((p, q) => p.ts - q.ts);
  const chk = S.checks.filter((x) => dOf(x.ts) === d).sort((p, q) => p.ts - q.ts);
  const j = S.journal[d], mo = jMoments(j).length;
  const li = (act, i, main, sub) => `<li><button class="li li-btn" data-a="${act}" ${i}><div class="grow"><b>${main}</b>${sub ? `<div class="tiny">${sub}</div>` : ''}</div><span class="chev">›</span></button></li>`;
  const list = (items) => `<article class="card" style="padding:4px 14px"><ul class="list">${items.join('')}</ul></article>`;
  return `
  <h1>Nachtragen</h1>
  <p class="lead small">Vergessen oder falsch eingetragen? Die letzten 7 Tage kannst du hier ergänzen und korrigieren.</p>
  <div class="chips nt-days">${NT_DAYS().map((x, i) => `<button class="chip ${x === d ? 'on' : ''}" data-a="ntDay" data-v="${x}">${i === 0 ? 'Heute' : i === 1 ? 'Gestern' : fmtShort(x)}</button>`).join('')}</div>
  <h2>Training</h2>
  ${wos.length ? list(wos.map((w) => li('woEdit', `data-w="${esc(woKey(w))}"`, woLabel(w), `${fmtTime(woSpan(w)[0])} · ${woMin(w)} Min.${w.quick ? ' · ohne Sätze' : ''}`))) : '<p class="small muted">Kein Training an diesem Tag.</p>'}
  <div class="row"><button class="btn ghost grow" data-a="ntQuick">+ Schnell</button><button class="btn ghost grow" data-a="ntFull" ${S.active ? 'disabled' : ''}>+ Mit Sätzen</button></div>
  <p class="tiny">${S.active ? '„Mit Sätzen“ geht, sobald dein laufendes Training gespeichert ist.' : 'Schnell: Dauer und Muskelgruppen. Mit Sätzen: Übungen, Gewicht und Wiederholungen wie im Gym.'}</p>
  <h2>Meditation</h2>
  ${meds.length ? list(meds.map((m) => li('ntMedEdit', `data-i="${m.ts}"`, `${m.min} Min. · ${esc(medName(m))}`, fmtTime(m.ts)))) : '<p class="small muted">Keine Meditation an diesem Tag.</p>'}
  <button class="btn ghost block" data-a="ntMed">+ Meditation</button>
  <h2>Anspannung</h2>
  ${chk.length ? list(chk.map((x) => li('ntChkEdit', `data-i="${x.ts}"`, `Anspannung ${x.level}`, `${fmtTime(x.ts)}${x.src === 'med' ? ' · nach der Meditation' : ''}`))) : '<p class="small muted">Kein Wert an diesem Tag.</p>'}
  <button class="btn ghost block" data-a="ntChk">+ Anspannung</button>
  <h2>Tagebuch</h2>
  <article class="card"><p class="small" style="margin:0 0 10px">${jFilled(j) ? (mo ? `${mo} ${mo === 1 ? 'guter Moment' : 'gute Momente'} eingetragen.` : 'Eintrag vorhanden.') : 'Noch kein Eintrag.'}</p>
    <button class="btn ghost block" data-a="ntJ">${jFilled(j) ? 'Öffnen und ändern' : 'Jetzt schreiben'}</button></article>`;
}
function nqHTML() {
  const gs = Object.entries(GROUPS).concat([['cardio', 'Cardio']]);
  return `<h3>Training nachtragen</h3><p class="tiny">${fmtDate(NT)} · ohne einzelne Sätze</p>
    <div class="row"><label class="grow"><span class="f">Uhrzeit</span><input type="time" value="${esc(NQ.time)}" data-f="nqTime"></label>
      <label class="grow"><span class="f">Dauer (Min.)</span><input type="number" inputmode="numeric" min="5" max="300" value="${esc(NQ.min)}" data-f="nqMin"></label></div>
    <span class="f">Was hast du trainiert?</span>
    <div class="chips">${gs.map(([k, n]) => `<button class="chip ${NQ.groups.includes(k) ? 'on' : ''}" data-a="nqGroup" data-v="${k}">${n}</button>`).join('')}</div>
    <label class="f" for="nqn">Notiz <small>optional</small></label><textarea id="nqn" data-f="nqNote">${esc(NQ.note)}</textarea>
    <div class="sheet-acts col"><button class="btn" data-a="nqSave">Speichern</button><button class="link" data-a="sheetClose">Abbrechen</button></div>`;
}
function nmHTML() {
  return `<h3>Meditation ${NM.orig != null ? 'ändern' : 'nachtragen'}</h3><p class="tiny">${fmtDate(NT)}</p>
    <span class="f">Thema</span>
    <div class="chips">${Object.entries(MODES).map(([k, m]) => `<button class="chip ${NM.mode === k ? 'on' : ''}" data-a="nmMode" data-v="${k}">${m.name}</button>`).join('')}<button class="chip ${NM.mode === 'audio' ? 'on' : ''}" data-a="nmMode" data-v="audio">Eigenes Audio</button></div>
    <div class="row"><label class="grow"><span class="f">Minuten</span><input type="number" inputmode="numeric" min="1" max="180" value="${esc(NM.min)}" data-f="nmMin"></label>
      <label class="grow"><span class="f">Uhrzeit</span><input type="time" value="${esc(NM.time)}" data-f="nmTime"></label></div>
    <div class="sheet-acts col"><button class="btn" data-a="nmSave">Speichern</button>${NM.orig != null ? '<button class="link" data-a="nmDel" style="color:#b33a2f">Löschen</button>' : ''}<button class="link" data-a="sheetClose">Abbrechen</button></div>`;
}
function ncHTML() {
  return `<h3>Anspannung ${NC.orig != null ? 'ändern' : 'nachtragen'}</h3><p class="tiny">${fmtDate(NT)} · 1 = völlig ruhig, 10 = kurz vorm Explodieren</p>
    ${scaleChips('ncLvl', NC.level)}
    <label class="f" for="nct">Uhrzeit</label><input type="time" id="nct" value="${esc(NC.time)}" data-f="ncTime">
    <div class="sheet-acts col"><button class="btn" data-a="ncSave" ${NC.level ? '' : 'disabled'}>Speichern</button>${NC.orig != null ? '<button class="link" data-a="ncDel" style="color:#b33a2f">Löschen</button>' : ''}<button class="link" data-a="sheetClose">Abbrechen</button></div>`;
}
const sortTs = (arr) => arr.sort((p, q) => p.ts - q.ts);

let PLANDRAFT = '', PLANPARSED = null;
function planNewHTML() {
  return `<h3>Eigenen Plan hinzufügen</h3>
    <label class="btn ghost block file-btn" for="planUp">Textdatei wählen</label>
    <input type="file" id="planUp" accept=".txt,text/plain" hidden data-f="planUp">
    <label class="f" for="plantxt">oder Text einfügen</label>
    <textarea id="plantxt" class="big" data-f="planTxt" placeholder="Plan: Mein Plan&#10;Tag: Oberkörper&#10;Bankdrücken 4x6-8 Reserve 2">${esc(PLANDRAFT)}</textarea>
    <div class="sheet-acts col"><button class="btn" data-a="planCheck">Prüfen</button><button class="link" data-a="sheetClose">Abbrechen</button></div>`;
}
function planCheckHTML(r) {
  const p = r.plan, TL = { kg: 'mit Gewicht', bw: 'Körpergewicht', sec: 'auf Zeit' };
  const errs = r.errors.length ? `<div class="card soft" style="margin:10px 0"><p class="small" style="margin:0"><b>${r.errors.length} ${r.errors.length === 1 ? 'Zeile' : 'Zeilen'} übersprungen:</b></p><ul class="small">${r.errors.slice(0, 8).map((e) => `<li>Zeile ${e.line}: „${esc(e.text)}“, ${esc(e.why)}</li>`).join('')}</ul></div>` : '';
  if (!p.days.length) return `<h3>Das hat noch nicht geklappt</h3><p class="small">Ich habe keinen Trainingstag mit Übungen gefunden. Jeder Tag beginnt mit <code>Tag: Name</code>, darunter je Zeile eine Übung wie <code>Bankdrücken 4x6-8</code>.</p>${errs}
    <div class="sheet-acts col"><button class="btn" data-a="planNew">Zurück zum Text</button><button class="link" data-a="sheetClose">Abbrechen</button></div>`;
  const nNew = p.days.reduce((a, d) => a + d.ex.filter((e) => !e.id).length, 0);
  return `<h3>${esc(p.name)}</h3><p class="tiny">${p.days.length} ${p.days.length === 1 ? 'Trainingstag' : 'Trainingstage'}${p.perWeek ? ` · ${esc(p.perWeek)}× pro Woche` : ''}${p.deload ? ` · leichte Woche alle ${p.deload} Wochen` : ''}</p>
    ${p.days.map((d) => `<p class="small" style="margin:10px 0 4px"><b>${esc(d.name)}</b></p><ul class="plan-ex">${d.ex.map((e) => `<li><span>${esc(e.name)}${e.id ? '' : ` <span class="xtag">neu</span>`}</span><span class="tiny">${e.sets} × ${e.lo}${e.hi !== e.lo ? '–' + e.hi : ''}${e.id ? '' : ' · ' + TL[e.type]}</span></li>`).join('')}</ul>`).join('')}
    ${nNew ? `<p class="tiny">„neu“: kennt die App noch nicht, wird als eigene Übung angelegt (ohne Piktogramm).</p>` : ''}${errs}
    <div class="sheet-acts col"><button class="btn" data-a="planSave">Plan speichern</button><button class="link" data-a="planNew">Zurück zum Text</button></div>`;
}
function planSaveParsed() {
  const r = PLANPARSED; if (!r || !r.plan.days.length) return null;
  r.plan.days.forEach((d) => d.ex.forEach((e) => {
    if (e.id && EX[e.id]) return;
    const hit = matchEx(e.name);
    if (hit) { e.id = hit; return; }
    const id = 'c_' + uid();
    S.customEx[id] = { name: e.name, type: e.type }; regCustom({ [id]: S.customEx[id] }); e.id = id;
  }));
  const id = 'p_' + uid();
  S.customPlans[id] = Object.assign(planFrom(id, r.plan), { custom: true });
  PLANDRAFT = ''; PLANPARSED = null;
  save();
  return id;
}
function downloadText(name, text) {
  const f = new File([text], name, { type: 'text/plain' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name;
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

// ---------- MEDIA: motivation pictures and meditation audio ----------
// Own IndexedDB entries ('m:<id>' plus the list 'mediaIdx'), never in the state, its localStorage mirror or backups.
// With the app lock on, the pictures and the list are encrypted with the data key; audio files stay plain (size).
let MEDIA = null; // [{ id, kind: 'img' | 'aud', name, type, size, added, dur, cap }]
const mediaURLs = new Map();
let mediaBusy = false, idxT = null;
const imgs = () => (MEDIA || []).filter((m) => m.kind === 'img');
const auds = () => (MEDIA || []).filter((m) => m.kind === 'aud');
const mediaMeta = (id) => (MEDIA || []).find((m) => m.id === id);
async function mediaLoad() {
  let list = null;
  try { list = await decStore(await idbGet('mediaIdx')); } catch (e) { list = null; }
  MEDIA = (Array.isArray(list) ? list : []).filter((m) => isObj(m) && typeof m.id === 'string' && (m.kind === 'img' || m.kind === 'aud' || m.kind === 'mus')).map((m) => ({
    id: m.id, kind: m.kind, name: str(m.name).slice(0, 80), type: str(m.type), size: numOr(m.size, 0), added: numOr(m.added, 0), dur: numOr(m.dur, 0), cap: str(m.cap).slice(0, 140), theme: str(m.theme).slice(0, 20),
  }));
}
const mediaIdxSave = async () => idbSet('mediaIdx', await encStore(JSON.stringify(MEDIA || []), Date.now()));
const idxSoon = () => { clearTimeout(idxT); idxT = setTimeout(() => { mediaIdxSave().catch(() => toast('Speichern fehlgeschlagen')); }, 400); };
async function encRec(blob) {
  const iv = rnd(12);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, DK, await blob.arrayBuffer());
  return { enc: 1, iv, data, type: blob.type };
}
async function decRec(r) { return new Blob([await crypto.subtle.decrypt({ name: 'AES-GCM', iv: r.iv }, DK, r.data)], { type: r.type }); }
async function mediaBlob(id) {
  const r = await idbGet('m:' + id);
  if (!r) return null;
  return r.enc ? decRec(r) : r.blob;
}
async function mediaURL(id) {
  if (mediaURLs.has(id)) return mediaURLs.get(id);
  let b = null;
  try { b = await mediaBlob(id); } catch (e) { b = null; }
  if (!b) return null;
  const u = URL.createObjectURL(b); mediaURLs.set(id, u); return u;
}
function mediaForget() { mediaURLs.forEach((u) => URL.revokeObjectURL(u)); mediaURLs.clear(); MEDIA = null; }
async function mediaPut(meta, blob) {
  await idbSet('m:' + meta.id, LOCK && meta.kind === 'img' ? await encRec(blob) : { blob });
  MEDIA.push(meta);
  await mediaIdxSave();
}
async function mediaDel(id) {
  try { await idbDel('m:' + id); } catch (e) { /* ignore */ }
  const u = mediaURLs.get(id); if (u) { URL.revokeObjectURL(u); mediaURLs.delete(id); }
  MEDIA = (MEDIA || []).filter((m) => m.id !== id);
  await mediaIdxSave();
}
// pictures switch between encrypted and plain when the lock goes on or off (needs the data key)
async function mediaRecrypt(on) {
  if (!MEDIA) await mediaLoad();
  for (const m of imgs()) {
    const r = await idbGet('m:' + m.id); if (!r) continue;
    if (on && !r.enc) await idbSet('m:' + m.id, await encRec(r.blob));
    else if (!on && r.enc) await idbSet('m:' + m.id, { blob: await decRec(r) });
  }
  await mediaIdxSave();
}
async function mediaWipe() {
  try {
    const db = await getDB();
    const keys = await new Promise((res, rej) => { const q = db.transaction(STORE).objectStore(STORE).getAllKeys(); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    for (const k of keys) if (typeof k === 'string' && (k.startsWith('m:') || k === 'mediaIdx')) await idbDel(k);
  } catch (e) { /* ignore */ }
  mediaForget(); MEDIA = [];
}
async function roomFor(bytes) {
  try { const e = await navigator.storage.estimate(); return !e.quota || e.quota - e.usage > bytes * 1.2 + 20e6; } catch (e) { return true; }
}
// pictures are scaled to at most 1600 px: sharp on a phone, small on disk
async function shrink(file) {
  let bmp;
  try { bmp = await createImageBitmap(file); } catch (e) { return null; } // a format the phone can't show
  const s = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  if (s === 1 && file.size < 700e3) { if (bmp.close) bmp.close(); return file; }
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  return new Promise((res) => c.toBlob((b) => res(b || file), 'image/jpeg', 0.85));
}
async function addImages(files) {
  if (mediaBusy || !files.length) return;
  mediaBusy = true; toast('Bilder werden gespeichert …');
  let ok = 0, bad = 0;
  try {
    if (!MEDIA) await mediaLoad();
    for (const f of files) {
      if (!/^image\//.test(f.type)) { bad++; continue; }
      const b = await shrink(f);
      if (!b) { bad++; continue; }
      if (!(await roomFor(b.size))) { toast('Kein Platz mehr auf dem Handy'); break; }
      await mediaPut({ id: uid(), kind: 'img', name: str(f.name).slice(0, 80), type: b.type || f.type, size: b.size, added: Date.now(), dur: 0, cap: '' }, b);
      ok++;
    }
    if (ok) toast(`${ok} ${ok === 1 ? 'Bild' : 'Bilder'} gespeichert${bad ? ` · ${bad} ließ sich nicht öffnen` : ''}`);
    else if (bad) toast('Dieses Bildformat kann das Handy nicht anzeigen');
  } catch (e) { toast('Speichern fehlgeschlagen'); }
  mediaBusy = false; motivPick = null;
  render();
}
function audioDur(blob) {
  return new Promise((res) => {
    const u = URL.createObjectURL(blob), a = new Audio();
    let done = false;
    const end = (v) => { if (done) return; done = true; URL.revokeObjectURL(u); res(v); };
    a.preload = 'metadata';
    a.onloadedmetadata = () => end(Number.isFinite(a.duration) && a.duration > 0 ? a.duration : -1); // -1: playable, length unknown
    a.onerror = () => end(0);
    setTimeout(() => end(0), 10000);
    a.src = u;
  });
}
async function addAudio(f, theme) {
  if (mediaBusy || !f) return;
  if (!/^audio\//.test(f.type) && !/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm)$/i.test(f.name)) { toast('Das ist keine Audiodatei'); return; }
  mediaBusy = true; toast('Audio wird gespeichert …');
  try {
    if (!MEDIA) await mediaLoad();
    if (!(await roomFor(f.size))) toast('Nicht genug Speicher frei für diese Datei');
    else {
      const dur = await audioDur(f);
      if (!dur) toast('Diese Datei kann das Handy nicht abspielen');
      else {
        await mediaPut({ id: uid(), kind: 'aud', name: str(f.name).replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').trim().slice(0, 80) || 'Audio', type: f.type, size: f.size, added: Date.now(), dur, cap: '', theme: MODES[theme] ? theme : '' }, f);
        toast('Audio gespeichert');
      }
    }
  } catch (e) { toast('Speichern fehlgeschlagen'); }
  mediaBusy = false;
  render();
}
// fill <img data-mid> placeholders once the pictures are read
function fillMedia() {
  document.querySelectorAll('img[data-mid]').forEach(async (im) => { const u = await mediaURL(im.dataset.mid); if (u && im.isConnected) im.src = u; });
}

// ---------- MOTIVATIONSSPRUCH ----------
const QUOTES = [
  ["Wer will, findet Wege. Wer nicht will, findet Gründe.","Sprichwort"],
  ["Nicht weil es schwer ist, wagen wir es nicht, sondern weil wir es nicht wagen, ist es schwer.","Seneca"],
  ["Wir leiden öfter in der Vorstellung als in der Wirklichkeit.","Seneca"],
  ["Es ist nicht wenig Zeit, die wir haben, sondern viel, die wir nicht nutzen.","Seneca"],
  ["Nicht die Dinge selbst beunruhigen die Menschen, sondern ihre Meinungen über die Dinge.","Epiktet"],
  ["Die beste Art, sich zu rächen, ist, nicht so zu werden wie der andere.","Marc Aurel"],
  ["Ärgerst du dich über etwas, quält dich nicht die Sache, sondern dein Urteil darüber.","nach Marc Aurel"],
  ["Wer andere besiegt, hat Kraft. Wer sich selbst besiegt, ist stark.","Laotse"],
  ["Auch die längste Reise beginnt mit dem ersten Schritt.","nach Laotse"],
  ["Hass hört durch Hass niemals auf. Durch Nicht-Hass hört er auf.","Dhammapada"],
  ["Zorn ist eine kurze Raserei.","Horaz"],
  ["Es ist nicht genug zu wissen, man muss auch anwenden. Es ist nicht genug zu wollen, man muss auch tun.","Goethe"],
  ["Was mich nicht umbringt, macht mich stärker.","Nietzsche"],
  ["Steter Tropfen höhlt den Stein.","Sprichwort"],
  ["In der Ruhe liegt die Kraft.","Sprichwort"],
  ["Übung macht den Meister.","Sprichwort"],
  ["Du musst nicht motiviert sein. Du musst nur anfangen.",""],
  ["Fortschritt schlägt Perfektion.",""],
  ["Ein schlechter Tag ist kein schlechtes Leben.",""],
  ["Wer du bist, zeigt sich in dem, was du immer wieder tust.",""],
  ["Stark ist nicht, wer nie wütend wird, sondern wer entscheidet, was er dann tut.",""],
  ["Zwischen dem, was passiert, und dem, was du tust, liegt ein Atemzug. Darin liegt deine Freiheit.",""],
  ["Die meisten Menschen meinen es nicht böse. Sie haben nur ihren eigenen Tag.",""],
  ["Freundlichkeit kostet nichts und macht dich nicht schwächer.",""],
  ["Ruhe ist auch Training.",""],
  ["Das Gewicht auf der Stange ist zweitrangig. Dass du da warst, zählt.",""],
  ["Kleine Schritte jeden Tag schlagen große Schritte ab und zu.",""],
  ["Heute ein kleines bisschen besser als gestern. Mehr braucht es nicht.",""],
  ["Disziplin heißt, sich zu erinnern, was man wirklich will.",""],
  ["Erst atmen, dann antworten.",""],
  ["Jeder Mensch, dem du heute begegnest, kämpft mit etwas, von dem du nichts weißt.",""],
  ["Gute Momente mit Menschen gibt es jeden Tag. Man muss sie nur bemerken.",""],
  ["Pausen gehören zum Plan. Muskeln wachsen in der Erholung.",""],
  ["Wer nicht anfängt, wird nie fertig.","Sprichwort"],
];
let quotePick = null, quoteBag = [];
// random order without repeats until every saying has come up once
function quoteNextIdx() {
  if (!quoteBag.length) { quoteBag = QUOTES.map((_, i) => i).filter((i) => i !== quotePick); for (let i = quoteBag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [quoteBag[i], quoteBag[j]] = [quoteBag[j], quoteBag[i]]; } }
  return quoteBag.pop();
}
function quoteCard() {
  if (quotePick == null) quotePick = quoteNextIdx();
  const [t, who] = QUOTES[quotePick];
  return `<button class="quote" data-a="quoteNext" aria-label="Nächster Spruch"><span class="quote-t">„${esc(t)}“</span>${who ? `<span class="quote-who">${esc(who)}</span>` : ''}</button>`;
}

// ---------- MOTIVATIONSBILDER ----------
let motivPick = null; // picture shown on "Heute", picked anew when the app is opened again
function motivCard() {
  const list = imgs();
  if (!list.length) return '';
  if (motivPick == null || motivPick >= list.length) motivPick = Math.floor(Math.random() * list.length);
  const m = list[motivPick];
  return `<div class="motiv"><button class="motiv-tap" data-a="motivNext" aria-label="${list.length > 1 ? 'Anderes Bild zeigen' : 'Bild groß ansehen'}"><img class="motiv-bg" data-mid="${esc(m.id)}" alt="" aria-hidden="true"><img class="motiv-img" data-mid="${esc(m.id)}" alt="">
    ${m.cap ? `<span class="motiv-cap">${esc(m.cap)}</span>` : ''}</button>
    <button class="motiv-n" data-a="vwOpen" data-i="${motivPick}" aria-label="Groß ansehen">${list.length > 1 ? `${motivPick + 1}/${list.length}` : ''}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button></div>`;
}
function vBilder() {
  const list = imgs();
  return `
  <h1>Motivationsbilder</h1>
  <p class="lead small">Bilder, die dich daran erinnern, warum du das machst. Eins davon steht auf „Heute“ ganz oben. Antippen zeigt alle im Vollbild, wischen blättert.</p>
  <label class="btn block file-btn" for="imgUp">${list.length ? '+ Weitere Bilder' : '+ Bilder hinzufügen'}</label>
  <input type="file" id="imgUp" accept="image/*" multiple hidden data-f="imgUp">
  ${list.length ? `<div class="pics">${list.map((m, i) => `<div class="pic"><button class="pic-img" data-a="vwOpen" data-i="${i}" aria-label="Bild ${i + 1} groß ansehen"><img data-mid="${esc(m.id)}" alt=""></button>
    <input type="text" maxlength="140" placeholder="Text dazu (optional)" value="${esc(m.cap)}" data-f="imgCap" data-i="${esc(m.id)}" aria-label="Text zu Bild ${i + 1}">
    <button class="link" data-a="imgDel" data-i="${esc(m.id)}" style="color:#b33a2f">Entfernen</button></div>`).join('')}</div>` : '<p class="empty">Noch keine Bilder.</p>'}
  <p class="tiny">Die Bilder bleiben nur auf diesem Handy${LOCK ? ' und sind mit der App-Sperre verschlüsselt' : ''}. Sie sind nicht im Backup: Behalte die Originale in deiner Galerie.</p>`;
}
// full-screen viewer, outside the normal views so a re-render doesn't close it
let VW = null; // { ids, i, pushed }
let vwX = null;
function openViewer(i) {
  const list = imgs(); if (!list.length) return;
  VW = { ids: list.map((m) => m.id), i: Math.max(0, Math.min(list.length - 1, i || 0)), pushed: false };
  try { history.pushState({ viewer: 1 }, ''); VW.pushed = true; } catch (e) { /* ignore */ }
  $('#viewer').hidden = false; document.body.classList.add('viewing');
  drawViewer();
}
async function drawViewer() {
  if (!VW) return;
  const id = VW.ids[VW.i], m = mediaMeta(id), n = VW.ids.length;
  const url = await mediaURL(id);
  if (!VW || VW.ids[VW.i] !== id) return;
  $('#viewer').innerHTML = `${url ? `<img src="${url}" alt="${esc((m && m.cap) || 'Motivationsbild')}">` : '<p class="center">Bild nicht gefunden.</p>'}
    ${m && m.cap ? `<p class="vw-cap">${esc(m.cap)}</p>` : ''}
    ${n > 1 ? '<button class="vw-prev" data-a="vwStep" data-v="-1" aria-label="Vorheriges Bild"></button><button class="vw-next" data-a="vwStep" data-v="1" aria-label="Nächstes Bild"></button>' : ''}
    <div class="vw-top"><span>${n > 1 ? `${VW.i + 1} / ${n}` : ''}</span><button data-a="vwClose" aria-label="Schließen">✕</button></div>`;
}
function vwGo(dir) { if (!VW || VW.ids.length < 2) return; VW.i = (VW.i + dir + VW.ids.length) % VW.ids.length; drawViewer(); }
function closeViewer(fromPop) {
  if (!VW) return;
  const pushed = VW.pushed; VW = null;
  const el = $('#viewer'); el.hidden = true; el.innerHTML = ''; document.body.classList.remove('viewing');
  if (pushed && !fromPop) history.back();
}
window.addEventListener('popstate', () => { if (VW) closeViewer(true); }); // Android back button closes the viewer
document.addEventListener('touchstart', (e) => { vwX = VW && e.target.closest('#viewer') ? e.touches[0].clientX : null; }, { passive: true });
document.addEventListener('touchend', (e) => {
  if (!VW || vwX == null) return;
  const dx = e.changedTouches[0].clientX - vwX; vwX = null;
  if (Math.abs(dx) > 50) vwGo(dx < 0 ? 1 : -1);
}, { passive: true });

// ---------- MEDITATION WITH OWN AUDIO ----------
// Counted is what was really played (the audio element's played ranges): pauses and skipped parts don't count.
let AUD = null; // { id, name, el, url, date, savedAt }
let audEditing = false;
const audPlayed = () => { if (!AUD) return 0; const r = AUD.el.played; let s = 0; for (let i = 0; i < r.length; i++) s += r.end(i) - r.start(i); return s; };
async function audStart(id) {
  if (MED || AUD) return;
  if (MUS && !MUS.el.paused) MUS.el.pause();
  const m = auds().find((x) => x.id === id); if (!m) return;
  const el = new Audio();
  AUD = { id, name: m.name, theme: m.theme, el, url: null, date: today(), savedAt: 0 };
  let b = null;
  try { b = await mediaBlob(id); } catch (e) { b = null; }
  if (!AUD || AUD.el !== el) return;
  if (!b) { AUD = null; toast('Audio nicht gefunden'); render(); return; }
  AUD.url = URL.createObjectURL(b);
  el.addEventListener('timeupdate', audTick);
  el.addEventListener('play', audUI);
  el.addEventListener('pause', () => { audUI(); audPersist(); });
  el.addEventListener('ended', () => audFinish(true));
  el.addEventListener('error', () => { if (AUD && AUD.el === el) { toast('Abspielen nicht möglich'); audFinish(false); } });
  el.src = AUD.url;
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: m.name, artist: 'Meditation' });
      navigator.mediaSession.setActionHandler('play', () => { if (AUD) AUD.el.play().catch(() => {}); });
      navigator.mediaSession.setActionHandler('pause', () => { if (AUD) AUD.el.pause(); });
    } catch (e) { /* ignore */ }
  }
  if (S.settings.medSrc !== 'audio') { S.settings.medSrc = 'audio'; save(); }
  render();
  el.play().catch(() => audUI()); // if the phone blocks it, the play button is there
}
function audTick() {
  if (!AUD) return;
  if (audPlayed() - AUD.savedAt >= 15) audPersist();
  audUI();
}
function audUI() {
  if (!AUD) return;
  const el = AUD.el, d = Number.isFinite(el.duration) ? el.duration : 0, t = el.currentTime || 0;
  const tt = $('#audt'); if (!tt) return;
  tt.textContent = d ? mmss(Math.max(0, Math.ceil(d - t))) : mmss(t);
  const fg = $('#audfg'); if (fg) fg.setAttribute('stroke-dashoffset', String(d ? 289 * Math.min(1, t / d) : 0));
  const pl = $('#audpl'); if (pl) pl.textContent = `Gehört: ${mmss(audPlayed())}`;
  const p = $('#audp'); if (p) p.textContent = el.paused ? 'Weiter' : 'Pause';
}
// a reload or a closed app keeps what was already heard
function audPersist() { if (!AUD || !S) return; AUD.savedAt = audPlayed(); S.audRun = { name: AUD.name, theme: AUD.theme || '', played: Math.round(AUD.savedAt), date: AUD.date }; saveSoon(); }
function audFinish(complete) {
  if (!AUD) return;
  const a = AUD, sec = audPlayed();
  AUD = null;
  try { a.el.pause(); } catch (e) { /* ignore */ }
  setTimeout(() => URL.revokeObjectURL(a.url), 1000);
  if ('mediaSession' in navigator) { try { navigator.mediaSession.metadata = null; } catch (e) { /* ignore */ } }
  if (!S) return;
  S.audRun = null;
  const min = Math.round(sec / 60);
  if (min >= 1) { S.meditations.push({ date: a.date, min, mode: 'audio', title: a.name, theme: a.theme || '', ts: Date.now() }); medDoneInfo = min; buzz([200, 100, 200]); }
  else if (!complete) toast('Unter einer Minute, nicht gezählt');
  save(); render();
}
function audRecover() {
  const r = S && S.audRun;
  if (!r || AUD) return;
  const min = Math.round(r.played / 60);
  if (min >= 1) { S.meditations.push({ date: r.date, min, mode: 'audio', title: r.name, theme: r.theme || '', ts: Date.now() }); toast(`Unterbrochene Meditation: ${min} Min. gespeichert`); }
  S.audRun = null; save();
}
function vAudRun() {
  return `<div class="night"><div class="night-in">
    <p class="muted small center" style="margin:0">Eigenes Audio</p>
    <h2 class="center" style="margin:6px 0 0">${esc(AUD.name)}</h2>
    <div class="med-ring"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="46"/><circle class="fg" id="audfg" cx="50" cy="50" r="46" stroke-dasharray="289" stroke-dashoffset="0"/></svg>
      <div class="mid"><div><div class="time" id="audt">0:00</div><div class="muted small" id="audpl">Gehört: 0:00</div></div></div></div>
    <p class="muted small center" style="max-width:420px;margin:10px auto 24px">Du kannst den Bildschirm ausschalten, das Audio läuft weiter. Gezählt wird nur, was du wirklich gehört hast.</p>
    <div class="row" style="margin-top:auto"><button class="btn ghost grow" data-a="audToggle" id="audp">Pause</button><button class="btn grow" data-a="audStop">Beenden</button></div>
  </div></div>`;
}
// ---------- EXTRA EXERCISES (own ones or from the plan, added for one day) ----------
const XTYPES = {
  kg: { label: 'Mit Gewicht', kind: 'acc', unit: 'kg', inc: 2.5 },
  bw: { label: 'Körpergewicht', kind: 'core', unit: '', inc: 0, bw: true },
  sec: { label: 'Auf Zeit', kind: 'carry', unit: '', inc: 0, bw: true, repUnit: 'Sek.' },
  min: { label: 'Cardio (Minuten)', kind: 'cardio', unit: '', inc: 0, bw: true, repUnit: 'Min.' },
};
// own exercises live in S.customEx and are registered into EX (names stored escaped there, EX names are HTML)
function regCustom(map) {
  Object.entries(map || {}).forEach(([id, c]) => {
    const t = XTYPES[c.type] || XTYPES.kg;
    EX[id] = { name: esc(c.name), kind: t.kind, unit: t.unit, inc: t.inc, bw: !!t.bw, repUnit: t.repUnit, rest: 90, cues: [], video: c.name + ' Ausführung', custom: true };
  });
}
function cleanCustom(m) {
  const out = {};
  if (isObj(m)) Object.entries(m).forEach(([id, c]) => { if (/^c_[a-z0-9]{3,24}$/.test(id) && isObj(c) && str(c.name).trim()) out[id] = { name: str(c.name).trim().slice(0, 40), type: XTYPES[c.type] ? c.type : 'kg' }; });
  return out;
}
// changes to exercises: S.exMod[id] = { name, type, group, rest, inc, cues, hidden, swap }
// built-in exercises keep their original in EX0; name and type of own ones live in S.customEx
const EX0 = {};
const XM = { mod: null, cust: null };
const typeOf = (e) => (e.kind === 'cardio' ? 'min' : e.repUnit === 'Sek.' ? 'sec' : e.bw ? 'bw' : 'kg');
const unhtml = (h) => { const t = document.createElement('textarea'); t.innerHTML = h; return t.value; };
function cleanExMod(m) {
  const out = {};
  if (!isObj(m)) return out;
  Object.entries(m).forEach(([id, x]) => {
    if (!EX[id] || !isObj(x)) return;
    const o = {}, own = !!EX[id].custom;
    if (!own && str(x.name).trim()) o.name = str(x.name).trim().slice(0, 40);
    if (!own && XTYPES[x.type]) o.type = x.type;
    if (GROUPS[x.group] || x.group === 'cardio' || x.group === 'none') o.group = x.group;
    const r = numOr(x.rest); if (r != null) o.rest = Math.min(600, Math.max(0, Math.round(r)));
    const n = numOr(x.inc); if (n != null) o.inc = Math.min(50, Math.max(0, Math.round(n * 4) / 4));
    if (Array.isArray(x.cues)) o.cues = x.cues.map((q) => str(q).trim().slice(0, 140)).filter(Boolean).slice(0, 6);
    if (x.hidden === true) o.hidden = true;
    if (o.hidden && typeof x.swap === 'string' && x.swap !== id && EX[x.swap]) o.swap = x.swap;
    if (Object.keys(o).length) out[id] = o;
  });
  return out;
}
function applyExMod(mod, cust) {
  Object.keys(EX).forEach((id) => { if (!EX[id].custom && !EX0[id]) EX0[id] = Object.assign({}, EX[id], { cues: EX[id].cues.slice() }); });
  Object.keys(EX0).forEach((id) => { EX[id] = Object.assign({}, EX0[id], { cues: EX0[id].cues.slice() }); });
  regCustom(cust);
  Object.entries(mod || {}).forEach(([id, m]) => {
    const e = EX[id]; if (!e) return;
    if (m.name) e.name = esc(m.name);
    if (m.type && m.type !== typeOf(e)) { const t = XTYPES[m.type]; Object.assign(e, { kind: t.kind, unit: t.unit, inc: t.inc, bw: !!t.bw, repUnit: t.repUnit }); if (t.kind === 'cardio') e.rest = 0; }
    if (m.rest != null) e.rest = m.rest;
    if (m.inc != null && !e.bw) e.inc = m.inc;
    if (m.cues) e.cues = m.cues.map(esc);
    if (m.hidden) e.hidden = true;
  });
  XM.mod = mod; XM.cust = cust;
}
const exMods = () => { applyExMod(S.exMod, S.customEx); changed(); save(); };
const liveEx = (id) => !!EX[id] && !EX[id].hidden;
const exGroup = (id) => ((S.exMod[id] || {}).group || (EX[id].kind === 'cardio' ? 'cardio' : Object.keys(GROUP_EX).find((g) => GROUP_EX[g].includes(id)) || 'none'));
function groupIds(g) {
  const base = (GROUP_EX[g] || []).filter((id) => EX[id] && !((S.exMod[id] || {}).group && S.exMod[id].group !== g));
  return base.concat(Object.keys(EX).filter((id) => !base.includes(id) && exGroup(id) === g)).filter(liveEx);
}
// a deleted exercise is replaced by its stand-in, or dropped
function liveId(id) {
  let x = id;
  for (let n = 0; n < 6 && EX[x] && EX[x].hidden; n++) { const s = (S.exMod[x] || {}).swap; if (!s) return null; x = s; }
  return liveEx(x) ? x : null;
}
function livePlan(list, ph) {
  const seen = new Set();
  return list.map((t) => {
    const id = liveId(t.id);
    if (!id || seen.has(id)) return null;
    seen.add(id);
    if (id === t.id) return t;
    return EX[id].kind === EX[t.id].kind ? Object.assign({}, t, { id, rest: EX[id].rest }) : Object.assign({ id, rest: EX[id].rest }, target(id, ph));
  }).filter(Boolean);
}
const GROUP_ORDER = () => [['cardio', 'Aufwärmen & Cardio']].concat(Object.entries(GROUPS), [['none', 'Sonstige']]);
let EXE = null, EXD = null, WSW = false;
function vUebungen() {
  const all = Object.keys(EX), live = all.filter(liveEx), gone = all.filter((id) => !liveEx(id));
  const row = (id) => `<li><button class="li li-btn" data-a="exEdit" data-i="${esc(id)}"><span class="th">${thumbSVG(id)}</span><div class="grow"><b>${EX[id].name}</b><div class="tiny">${XTYPES[typeOf(EX[id])].label}${EX[id].custom ? ' · eigene' : S.exMod[id] ? ' · geändert' : ''}</div></div><span class="chev">›</span></button></li>`;
  return `
  <a class="link" href="#plaene">‹ Trainingspläne</a>
  <h1>Übungen</h1>
  <p class="lead small">Tippe eine Übung an, um sie zu ändern oder zu löschen. Hat dein Studio ein Gerät nicht, lösch die Übung und wähle einen Ersatz. Dann tauscht die App sie in allen Plänen aus.</p>
  <button class="btn block" data-a="exNew">+ Neue Übung</button>
  ${GROUP_ORDER().map(([g, n]) => { const ids = live.filter((id) => exGroup(id) === g); return ids.length ? `<h2>${n}</h2><article class="card" style="padding:4px 14px"><ul class="list ex-list">${ids.map(row).join('')}</ul></article>` : ''; }).join('')}
  ${gone.length ? `<h2>Gelöscht</h2><article class="card" style="padding:4px 14px"><ul class="list">${gone.map((id) => { const s = liveId(id); return `<li><div class="li"><div class="grow"><b>${EX[id].name}</b><div class="tiny">${s ? `ersetzt durch ${EX[s].name}` : 'ohne Ersatz'}</div></div><button class="link" data-a="exBack" data-i="${esc(id)}">Wiederherstellen</button></div></li>`; }).join('')}</ul></article>` : ''}
  <p class="tiny center">Deine bisherigen Trainings bleiben unverändert, auch bei gelöschten Übungen.</p>`;
}
function exeHTML() {
  const E = EXE, isNew = !E.id, chip = (a, v, n, on) => `<button class="chip ${on ? 'on' : ''}" data-a="${a}" data-v="${v}">${n}</button>`;
  return `<h3>${isNew ? 'Neue Übung' : 'Übung bearbeiten'}</h3>
    <label class="f" for="exen">Name</label><input type="text" id="exen" maxlength="40" value="${esc(E.name)}" data-f="exeName" autocomplete="off">
    <span class="f">Art</span><div class="chips">${Object.entries(XTYPES).map(([k, t]) => chip('exeType', k, t.label, E.type === k)).join('')}</div>
    <span class="f">Muskelgruppe</span><div class="chips">${GROUP_ORDER().map(([g, n]) => chip('exeGroup', g, n, E.group === g)).join('')}</div>
    <div class="row">${E.type === 'kg' ? `<label class="grow"><span class="f">Steigerung (kg)</span><input type="number" inputmode="decimal" min="0" max="50" step="0.25" value="${esc(E.inc)}" data-f="exeInc"></label>` : ''}
      ${E.type === 'min' ? '' : `<label class="grow"><span class="f">Pause (Sek.)</span><input type="number" inputmode="numeric" min="0" max="600" step="15" value="${esc(E.rest)}" data-f="exeRest"></label>`}</div>
    <label class="f" for="exec">Hinweise <small>eine Zeile pro Hinweis</small></label><textarea id="exec" data-f="exeCues">${esc(E.cues)}</textarea>
    <div class="sheet-acts col"><button class="btn" data-a="exeSave">Speichern</button>
      ${isNew ? '' : '<button class="link" data-a="exDelAsk" style="color:#b33a2f">Übung löschen</button>'}
      ${!isNew && !EX[E.id].custom && S.exMod[E.id] ? '<button class="link" data-a="exReset">Auf Original zurücksetzen</button>' : ''}
      <button class="link" data-a="sheetClose">Abbrechen</button></div>`;
}
function swapChips(id, act, on, skip) {
  const g = exGroup(id), alt = Object.keys(EX).filter((x) => x !== id && liveEx(x) && !(skip || []).includes(x));
  const same = alt.filter((x) => exGroup(x) === g), other = alt.filter((x) => exGroup(x) !== g);
  const chip = (x) => `<button class="chip ${on === x ? 'on' : ''}" data-a="${act}" data-v="${esc(x)}">${EX[x].name}</button>`;
  return `${same.length ? `<div class="chips">${same.map(chip).join('')}</div>` : ''}
    ${other.length ? `<details class="swap"><summary>Andere Übungen</summary><div class="chips" style="margin-top:8px">${other.map(chip).join('')}</div></details>` : ''}`;
}
function exdHTML() {
  const id = EXD.id;
  return `<h3>${EX[id].name} löschen</h3>
    <p class="small">Die Übung verschwindet aus deinen Plänen, aus der Auswahl und aus der freien Muskelgruppen-Wahl. Bisherige Einträge bleiben. Unter „Gelöscht“ kannst du sie jederzeit wiederherstellen.</p>
    <span class="f">Stattdessen nehmen <small>optional</small></span>
    ${swapChips(id, 'exdSwap', EXD.swap)}
    <div class="sheet-acts col"><button class="btn" data-a="exdGo">${EXD.swap ? `Löschen, dafür ${EX[EXD.swap].name}` : 'Ohne Ersatz löschen'}</button><button class="link" data-a="sheetClose">Abbrechen</button></div>`;
}
function wswHTML() {
  const A = S.active, id = A.exIds[A.idx];
  return `<h3>${EX[id].name} tauschen</h3>
    <p class="small">Gerät besetzt oder nicht da? Wähle eine andere Übung für heute.</p>
    <button class="chip ${WSW ? 'on' : ''}" data-a="woSwapKeep" style="margin-bottom:12px">Gibt es in meinem Studio nicht: immer ersetzen</button>
    ${swapChips(id, 'woSwapGo', null, A.exIds)}
    <div class="sheet-acts col"><button class="link" data-a="sheetClose">Abbrechen</button></div>`;
}
const extrasToday = () => (S.extra && S.extra.date === today() ? S.extra.ids.filter((id) => EX[id]) : []);
let NX = { name: '', type: 'kg' };
function exPickHTML() {
  const inList = S.active ? S.active.exIds : dayPlan(curPlan(), planDays(curPlan()).includes(dayOverride) ? dayOverride : nextDay()).map((x) => x.id).concat(extrasToday());
  const own = Object.keys(S.customEx).filter((id) => liveEx(id) && !inList.includes(id));
  const plan = Object.keys(EX).filter((id) => !EX[id].custom && liveEx(id) && !inList.includes(id));
  const chip = (id) => `<button class="chip" data-a="exAdd" data-i="${esc(id)}">${EX[id].name}</button>`;
  return `<h3>Übung für heute dazu</h3>
    ${own.length ? `<p class="tiny" style="margin:10px 0 6px">Deine eigenen</p><div class="chips">${own.map(chip).join('')}</div>` : ''}
    ${plan.length ? `<p class="tiny" style="margin:14px 0 6px">Aus dem Plan</p><div class="chips">${plan.map(chip).join('')}</div>` : ''}
    <label class="f" for="nxn">Neue Übung</label>
    <input type="text" id="nxn" maxlength="40" placeholder="z. B. Bizeps-Curls, Liegestütze, Plank" value="${esc(NX.name)}" data-f="nxName" autocomplete="off">
    <div class="chips" style="margin-top:8px">${Object.entries(XTYPES).map(([k, t]) => `<button class="chip ${NX.type === k ? 'on' : ''}" data-a="nxType" data-v="${k}">${t.label}</button>`).join('')}</div>
    <div class="sheet-acts col"><button class="btn" data-a="nxAdd">Hinzufügen</button><a class="link" href="#uebungen" data-a="sheetClose">Übungen bearbeiten oder löschen</a><button class="link" data-a="sheetClose">Abbrechen</button></div>`;
}
function addExtra(id) {
  if (!EX[id]) return;
  if (S.active) {
    const A = S.active;
    if (!A.exIds.includes(id)) {
      const s = suggest(id, A.phase), t = target(id, A.phase);
      A.tg = A.tg || {}; A.tg[id] = Object.assign({ id, rest: EX[id].rest }, t);
      A.exIds.push(id); A.xids = (A.xids || []).concat(id); A.notes[id] = s.note;
      A.sets[id] = Array.from({ length: t.sets }, () => ({ kg: s.kg, reps: s.reps, done: false }));
      toast(`Dazu genommen: Übung ${A.exIds.length}`);
    }
  } else {
    if (!S.extra || S.extra.date !== today()) S.extra = { date: today(), ids: [] };
    if (!S.extra.ids.includes(id)) S.extra.ids.push(id);
  }
  save(); closeSheet(); render();
}
function removeExtra(id) {
  if (S.active) {
    const A = S.active;
    if (!(A.xids || []).includes(id) || (A.sets[id] || []).some((x) => x.done)) return;
    A.exIds = A.exIds.filter((x) => x !== id); A.xids = A.xids.filter((x) => x !== id);
    delete A.sets[id]; delete A.notes[id];
    A.idx = Math.min(A.idx, A.exIds.length - 1);
  } else if (S.extra) S.extra.ids = S.extra.ids.filter((x) => x !== id);
  save(); render(); window.scrollTo(0, 0);
}

// ---------- ZEITSTRAHL ----------
// Lanes on one shared time axis: day = hours, month = days, year = weeks. The list below drills down.
let ZT = null, ztIx = null; // ZT = { mode: 'tag' | 'monat' | 'jahr', d: anchor day }
const ZT_MODES = [['tag', 'Tag'], ['monat', 'Monat'], ['jahr', 'Jahr']];
const ZT_LANES = [['ans', 'Anspannung', 58], ['train', 'Training', 22], ['med', 'Meditation', 22], ['dank', 'Dankes-Übungen', 22]];
const ZT_H = ZT_LANES.reduce((a, l) => a + 16 + l[2] + 8, 0) + 18;
const dOf = (ts) => dkey(new Date(ts));
const avgOf = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const cut = (s, n = 70) => { s = str(s).trim().replace(/\s+/g, ' '); return s.length > n ? s.slice(0, n - 1) + '…' : s; };
const mStart = (d) => d.slice(0, 8) + '01';
const mEnd = (d) => { const x = pdate(d); return dkey(new Date(x.getFullYear(), x.getMonth() + 1, 0)); };
const yStart = (d) => d.slice(0, 4) + '-01-01';
const yEnd = (d) => d.slice(0, 4) + '-12-31';
const minFmt = (m) => (m >= 120 ? `${num(Math.round(m / 6) / 10)} Std.` : `${m} Min.`);

// one pass over everything: per day what happened
function ztIndex() {
  const m = new Map();
  const g = (d) => { let o = m.get(d); if (!o) m.set(d, (o = { lv: [], wos: 0, medMin: 0, dank: false })); return o; };
  S.checks.forEach((c) => g(dOf(c.ts)).lv.push(c.level));
  S.workouts.forEach((w) => { const o = g(w.date); o.wos++; [w.before, w.after].forEach((v) => { if (v) o.lv.push(v); }); });
  S.meditations.forEach((x) => { g(x.date).medMin += x.min; });
  Object.entries(S.journal).forEach(([d, j]) => { if (jFilled(j)) g(d).dank = true; });
  return m;
}
const ztEmpty = (o) => !o || !(o.lv.length || o.wos || o.medMin || o.dank);
function ztRange(from, to) {
  const r = { lv: [], wos: 0, medMin: 0, dank: 0, days: [] };
  for (const [d, o] of ztIx) {
    if (d < from || d > to || ztEmpty(o)) continue;
    r.lv.push(...o.lv); r.wos += o.wos; r.medMin += o.medMin; r.dank += o.dank ? 1 : 0; r.days.push(d);
  }
  r.avg = avgOf(r.lv); r.days.sort();
  return r;
}
function ztPeriod() {
  const d = ZT.d;
  if (ZT.mode === 'tag') { const y = pdate(d).getFullYear(); return { from: d, to: d, title: fmtDate(d) + (y !== new Date().getFullYear() ? ' ' + y : '') }; }
  if (ZT.mode === 'monat') return { from: mStart(d), to: mEnd(d), title: `${MON[pdate(d).getMonth()]} ${d.slice(0, 4)}` };
  return { from: yStart(d), to: yEnd(d), title: d.slice(0, 4) };
}
// anchor inside a period: today if it is in there, else the last day with entries, else the first day
function ztPick(from, to) {
  const t = today(); if (t >= from && t <= to) return t;
  const r = ztRange(from, to); return r.days.length ? r.days[r.days.length - 1] : from;
}
function ztFirst() {
  let f = S.settings.start || today();
  for (const [d, o] of ztIx) if (d < f && !ztEmpty(o)) f = d;
  return f;
}

// everything on one day, in order
function ztEvents(d) {
  const ev = [], base = pdate(d).getTime();
  const at = (ts, fb) => (Number.isFinite(ts) && dOf(ts) === d ? ts : base + fb * 36e5);
  S.checks.forEach((c) => { if (dOf(c.ts) === d) ev.push({ ts: c.ts, k: 'ans', v: c.level, t: `Anspannung ${c.level}`, s: c.src === 'med' ? 'nach der Meditation' : 'Check-in' }); });
  S.workouts.filter((w) => w.date === d).forEach((w) => {
    const [w0, w1] = woSpan(w), st = at(w0, 18), en = Number.isFinite(w1) && w1 > st ? w1 : st + 45 * 6e4;
    const sets = Object.values(w.sets || {}).reduce((a, l) => a + (l || []).filter((x) => x.done).length, 0);
    ev.push({ ts: st, end: en, k: 'train', t: `Training · ${woLabel(w)}`, s: `${Math.round((en - st) / 6e4)} Min. · ${w.quick ? 'nachgetragen' : `${sets} ${sets === 1 ? 'Satz' : 'Sätze'}`}`, w: woKey(w) });
    if (w.before) ev.push({ ts: st, o: -1, k: 'ans', v: w.before, t: `Anspannung ${w.before}`, s: 'vor dem Training' });
    if (w.after) ev.push({ ts: en, k: 'ans', v: w.after, t: `Anspannung ${w.after}`, s: 'nach dem Training' });
  });
  S.meditations.filter((x) => x.date === d).forEach((x) => {
    const en = at(x.ts, 7);
    ev.push({ ts: en - x.min * 6e4, end: en, k: 'med', t: `Meditation · ${x.min} Min.`, s: x.mode === 'audio' ? esc(x.title || 'Eigenes Audio') : MODES[x.mode] ? MODES[x.mode].name : '' });
  });
  const j = S.journal[d];
  if (jFilled(j)) {
    const same = Number.isFinite(j.updated) && dOf(j.updated) === d;
    const mo = jMoments(j), first = mo.length ? cut(mo[0].p || mo[0].m) : '';
    ev.push({ ts: same ? j.updated : null, k: 'dank', t: mo.length > 1 ? `Dankes-Übung · ${mo.length} Momente` : 'Dankes-Übung', s: first ? `„${esc(first)}“` : 'Eintrag im Tagebuch', d });
  }
  return ev.sort((a, b) => (a.ts == null) - (b.ts == null) || a.ts - b.ts || (a.o || 0) - (b.o || 0));
}

function vZeit() {
  if (!ZT) ZT = { mode: 'monat', d: today() };
  if (ZT.d > today()) ZT.d = today();
  ztIx = ztIndex();
  const p = ztPeriod(), t = today();
  const canPrev = addDays(p.from, -1) >= ztFirst(), canNext = p.to < t;
  const isNow = t >= p.from && t <= p.to;
  return `
  <h1>Zeitstrahl</h1>
  <div class="chips zt-modes">${ZT_MODES.map(([k, n]) => `<button class="chip ${ZT.mode === k ? 'on' : ''}" data-a="ztMode" data-v="${k}">${n}</button>`).join('')}</div>
  <div class="zt-nav">
    <button class="chip" data-a="ztNav" data-v="-1" aria-label="Zurück" ${canPrev ? '' : 'disabled'}>‹</button>
    <b>${p.title}</b>
    <button class="chip" data-a="ztNav" data-v="1" aria-label="Weiter" ${canNext ? '' : 'disabled'}>›</button>
  </div>
  <article class="card zt-card"><div class="chart zt" id="ztChart" style="height:${ZT_H}px"></div>
    <p class="tiny" style="margin:4px 0 0">${ZT.mode === 'tag' ? 'Uhrzeit von 0 bis 24 Uhr' : ZT.mode === 'monat' ? 'Ein Streifen pro Tag · antippen für den Tag' : 'Ein Streifen pro Woche · antippen für den Monat'}</p>
    ${isNow ? '' : `<button class="link" data-a="ztToday">Zurück zu heute</button>`}</article>
  ${ZT.mode === 'tag' ? ztDayList(ZT.d) : ZT.mode === 'monat' ? ztMonthList(p) : ztYearList(p)}
  ${ZT.mode === 'tag' && inNT(ZT.d) ? `<button class="btn ghost block mt" data-a="ntGo" data-i="${ZT.d}">Diesen Tag nachtragen oder korrigieren</button>` : ''}`;
}

function ztStats(r, extra) {
  return `<div class="stats">
    <div class="stat"><b>${r.wos}</b><span>${r.wos === 1 ? 'Training' : 'Trainings'}</span></div>
    <div class="stat"><b>${minFmt(r.medMin)}</b><span>Meditation</span></div>
    <div class="stat"><b>${r.dank}</b><span>${r.dank === 1 ? 'Tag' : 'Tage'} mit Dankes-Übung</span></div>
    <div class="stat"><b>${r.avg == null ? '–' : num(Math.round(r.avg * 10) / 10)}</b><span>Ø Anspannung</span></div>
  </div>${extra || ''}`;
}
const ZT_ICON = { ans: 'Anspannung', train: 'Training', med: 'Meditation', dank: 'Dankes-Übung' };
function ztDayList(d) {
  const ev = ztEvents(d);
  if (!ev.length) return `<p class="empty">${d === today() ? 'Heute ist noch nichts eingetragen.' : 'An diesem Tag ist nichts eingetragen.'}</p>`;
  const row = (e) => {
    const inner = `<span class="zt-dot k-${e.k}" aria-label="${ZT_ICON[e.k]}"></span><span class="zt-time">${e.ts == null ? '·' : fmtTime(e.ts)}</span><div class="grow"><b>${e.t}</b><div class="tiny">${e.s}${e.ts == null ? ' · später eingetragen' : ''}</div></div>`;
    if (e.k === 'train') return `<li><button class="li li-btn" data-a="woEdit" data-w="${esc(e.w)}">${inner}<span class="chev">›</span></button></li>`;
    if (e.k === 'dank') return `<li><button class="li li-btn" data-a="ztJ" data-i="${e.d}">${inner}<span class="chev">›</span></button></li>`;
    return `<li><div class="li">${inner}</div></li>`;
  };
  return `<h2>Ablauf</h2><article class="card" style="padding:4px 14px"><ul class="list zt-list">${ev.map(row).join('')}</ul></article>`;
}
function ztBadges(o) {
  const b = [];
  if (o.lv.length) b.push(`<span class="zt-b k-ans">Ø ${num(Math.round(avgOf(o.lv) * 10) / 10)}</span>`);
  if (o.wos) b.push(`<span class="zt-b k-train">Training</span>`);
  if (o.medMin) b.push(`<span class="zt-b k-med">${o.medMin} Min.</span>`);
  if (o.dank) b.push(`<span class="zt-b k-dank">Dank</span>`);
  return b.join('');
}
function ztMonthList(p) {
  const r = ztRange(p.from, p.to);
  const days = r.days.slice().reverse();
  return `<h2>Überblick</h2>${ztStats(r)}
  ${days.length ? `<h2>Tage</h2><article class="card" style="padding:4px 14px"><ul class="list">${days.map((d) => `<li><button class="li li-btn" data-a="ztGo" data-v="tag" data-i="${d}"><div class="grow"><b>${fmtDate(d)}</b><div class="zt-badges">${ztBadges(ztIx.get(d))}</div></div><span class="chev">›</span></button></li>`).join('')}</ul></article>` : '<p class="empty">In diesem Monat ist nichts eingetragen.</p>'}`;
}
function ztYearList(p) {
  const r = ztRange(p.from, p.to), y = Number(p.from.slice(0, 4)), t = today(), first = mStart(ztFirst());
  const months = [];
  for (let m = 11; m >= 0; m--) {
    const f = `${y}-${pad(m + 1)}-01`; if (f > t || mEnd(f) < first) continue;
    const mr = ztRange(f, mEnd(f));
    const pf = dkey(new Date(y, m - 1, 1)), pr = ztRange(pf, mEnd(pf));
    let trend = '';
    if (mr.avg != null && pr.avg != null) { const dlt = Math.round((mr.avg - pr.avg) * 10) / 10; trend = dlt < 0 ? ` <span class="zt-good">↓ ${num(-dlt)}</span>` : dlt > 0 ? ` ↑ ${num(dlt)}` : ' ='; }
    const bits = [`${mr.wos} ${mr.wos === 1 ? 'Training' : 'Trainings'}`, `${minFmt(mr.medMin)} Meditation`, `${mr.dank}× Dank`];
    months.push(`<li><button class="li li-btn" data-a="ztGo" data-v="monat" data-i="${f}"><div class="grow"><b>${MON[m]}</b><div class="tiny">${bits.join(' · ')}</div><div class="tiny">Ø Anspannung ${mr.avg == null ? '–' : num(Math.round(mr.avg * 10) / 10)}${trend}</div></div><span class="chev">›</span></button></li>`);
  }
  return `<h2>Überblick</h2>${ztStats(r)}
  ${months.length ? `<h2>Monate</h2><article class="card" style="padding:4px 14px"><ul class="list">${months.join('')}</ul></article><p class="tiny">Pfeil nach unten heißt: weniger angespannt als im Vormonat.</p>` : '<p class="empty">In diesem Jahr ist nichts eingetragen.</p>'}`;
}

// the lane chart, drawn at the real width
function ztChart() {
  const box = document.getElementById('ztChart'); if (!box) return;
  const mode = ZT.mode, p = ztPeriod(), t = today();
  const draw = () => {
    const W = box.clientWidth; if (!W) return;
    const pl = 2, pr = 2, iw = W - pl - pr;
    const L = {}; let y = 0;
    ZT_LANES.forEach(([k, n, h]) => { L[k] = { top: y + 16, h, n, bot: y + 16 + h }; y += 16 + h + 8; });
    const axisY = y + 10, bottom = y;
    const yv = (v) => L.ans.top + 4 + (1 - (v - 1) / 9) * (L.ans.h - 8);
    const f1 = (v) => v.toFixed(1);
    let back = '', lab = '', grid = '', marks = '', taps = '', axis = '';
    const r = ztRange(p.from, p.to);
    const sum = {
      ans: r.avg == null ? '' : `Ø ${num(Math.round(r.avg * 10) / 10)}`, train: r.wos ? `${r.wos}×` : '', med: r.medMin ? minFmt(r.medMin) : '',
      dank: mode === 'tag' ? (r.dank ? '✓' : '') : r.dank ? `${r.dank} ${r.dank === 1 ? 'Tag' : 'Tage'}` : '',
    };
    ZT_LANES.forEach(([k]) => {
      const l = L[k];
      back += `<rect class="zt-lane" x="${pl}" y="${l.top}" width="${iw}" height="${l.h}" rx="6"/>`;
      lab += `<text class="zl" x="${pl + 2}" y="${l.top - 4}">${l.n}</text>${sum[k] ? `<text class="zs k-${k}" x="${pl + iw - 2}" y="${l.top - 4}" text-anchor="end">${sum[k]}</text>` : ''}`;
    });
    const vline = (x, cls = 'gl') => `<line class="${cls}" x1="${f1(x)}" x2="${f1(x)}" y1="${L.ans.top}" y2="${bottom - 8}"/>`;
    const ansPath = (pts) => {
      if (!pts.length) return '';
      const d = pts.map((q, i) => `${i ? 'L' : 'M'}${f1(q[0])} ${f1(q[1])}`).join('');
      return `${pts.length > 1 ? `<path class="zt-ln" d="${d}"/>` : ''}${pts.map((q) => `<circle class="zt-pt" cx="${f1(q[0])}" cy="${f1(q[1])}" r="3"/>`).join('')}`;
    };
    if (mode === 'tag') {
      const base = pdate(p.from).getTime();
      const X = (ts) => pl + Math.max(0, Math.min(1, (ts - base) / 864e5)) * iw;
      [0, 6, 12, 18, 24].forEach((h) => { const x = pl + (h / 24) * iw; grid += vline(x); axis += `<text x="${f1(x)}" y="${axisY}" text-anchor="${h === 0 ? 'start' : h === 24 ? 'end' : 'middle'}">${h === 24 ? '24 Uhr' : h}</text>`; });
      const ev = ztEvents(p.from);
      marks += ansPath(ev.filter((e) => e.k === 'ans').map((e) => [X(e.ts), yv(e.v)]));
      ev.forEach((e) => {
        const l = L[e.k];
        if (e.k === 'train' || e.k === 'med') {
          const x1 = X(e.ts), x2 = Math.max(X(e.end), x1 + 5);
          marks += `<rect class="zt-f k-${e.k}" x="${f1(x1)}" y="${l.top + 3}" width="${f1(x2 - x1)}" height="${l.h - 6}" rx="3"${e.w ? ` data-a="woEdit" data-w="${esc(e.w)}"` : ''}/>`;
        } else if (e.k === 'dank') {
          const x = e.ts == null ? pl + iw - 9 : X(e.ts);
          marks += `<circle class="zt-f k-dank${e.ts == null ? ' later' : ''}" cx="${f1(x)}" cy="${l.top + l.h / 2}" r="6" data-a="ztJ" data-i="${e.d}"/>`;
        }
      });
      if (p.from === t) grid += vline(X(Date.now()), 'zt-now');
    } else {
      // columns: days of the month, or weeks of the year
      const cols = [];
      if (mode === 'monat') for (let d = p.from; d <= p.to; d = addDays(d, 1)) cols.push({ from: d, to: d, go: 'tag', at: d });
      else for (let w = monday(p.from); w <= p.to; w = addDays(w, 7)) { const th = addDays(w, 3); cols.push({ from: w, to: addDays(w, 6), go: 'monat', at: th < p.from ? p.from : th > p.to ? mStart(p.to) : mStart(th) }); }
      const n = cols.length, cw = iw / n, cx = (i) => pl + (i + 0.5) * cw;
      cols.forEach((c) => { c.r = mode === 'monat' ? ztIx.get(c.from) : ztRange(c.from, c.to); if (c.r && mode === 'monat') { c.r = Object.assign({}, c.r, { avg: avgOf(c.r.lv), dank: c.r.dank ? 1 : 0 }); } });
      const mx = (k, min) => Math.max(min, ...cols.map((c) => (c.r ? c.r[k] : 0)));
      const sMed = mx('medMin', mode === 'monat' ? 20 : 60), sTr = mode === 'monat' ? 1 : mx('wos', 3);
      const bar = (k, i, frac) => { if (!frac) return ''; const l = L[k], h = Math.max(3, Math.min(1, frac) * (l.h - 4)); return `<rect class="zt-f k-${k}" x="${f1(pl + i * cw + Math.min(1, cw * 0.15))}" y="${f1(l.bot - 2 - h)}" width="${f1(Math.max(1.5, cw - 2 * Math.min(1, cw * 0.15)))}" height="${f1(h)}" rx="${cw > 6 ? 2 : 0.5}"/>`; };
      const pts = [];
      cols.forEach((c, i) => {
        if (c.from <= t && c.to >= t) back += `<rect class="zt-today" x="${f1(pl + i * cw)}" y="${L.ans.top - 2}" width="${f1(cw)}" height="${bottom - 8 - L.ans.top + 4}" rx="2"/>`;
        if (c.from <= t) taps += `<rect class="zt-tap" x="${f1(pl + i * cw)}" y="0" width="${f1(cw)}" height="${bottom}" data-a="ztGo" data-v="${c.go}" data-i="${c.at > t ? t : c.at}"><title>${mode === 'monat' ? fmtDate(c.from) : 'Woche ab ' + fmtShort(c.from)}</title></rect>`;
        const o = c.r; if (!o) return;
        if (o.avg != null) pts.push([cx(i), yv(o.avg)]);
        marks += bar('train', i, o.wos / sTr) + bar('med', i, o.medMin / sMed);
        if (mode === 'monat') { if (o.dank) marks += `<circle class="zt-f k-dank" cx="${f1(cx(i))}" cy="${L.dank.top + L.dank.h / 2}" r="${f1(Math.max(1.5, Math.min(5, cw / 2 - 1)))}"/>`; }
        else marks += bar('dank', i, o.dank / 7);
      });
      marks = ansPath(pts) + marks;
      if (mode === 'monat') {
        const last = cols.length;
        [1, 8, 15, 22, last].forEach((dn, j, a) => { if (j === 3 && last - 22 < 4) return; const x = cx(dn - 1); grid += vline(x); axis += `<text x="${f1(x)}" y="${axisY}" text-anchor="${dn === 1 ? 'start' : dn === last ? 'end' : 'middle'}">${dn}.</text>`; });
      } else {
        const y0 = Number(p.from.slice(0, 4)), w0 = monday(p.from);
        for (let m = 0; m < 12; m++) {
          const x = pl + (diffDays(w0, `${y0}-${pad(m + 1)}-01`) / 7) * cw;
          if (m) grid += vline(x);
          if (m % 2 === 0 || W > 420) axis += `<text x="${f1(x + 2)}" y="${axisY}">${MON[m].slice(0, 3)}</text>`;
        }
      }
    }
    box.innerHTML = `<svg viewBox="0 0 ${W} ${ZT_H}" role="img" aria-label="Zeitstrahl ${esc(p.title)}">${back}${grid}${lab}${marks}${taps}${axis}</svg>`;
  };
  const ro = new ResizeObserver(draw); ro.observe(box); observers.push(ro);
}

// ---------- MEHR / PLAN / EINSTELLUNGEN ----------
function vMehr() {
  const items = [
    ['zeit', 'Zeitstrahl', 'Tag, Monat, Jahr: wann was war'],
    ['plaene', 'Trainingspläne', `${esc(curPlan().name)} · bearbeiten`],
    ['uebungen', 'Übungen', 'Bearbeiten, löschen, ersetzen'],
    ['bilder', 'Motivationsbilder', imgs().length ? `${imgs().length} ${imgs().length === 1 ? 'Bild' : 'Bilder'} · stehen auf „Heute“ oben` : 'Eigene Bilder hochladen'],
    ['rueckblick', 'Wochenrückblick', 'Sonntags, 3 Fragen'],
    ['lesen', 'Tagebuch nachlesen', `${Object.values(S.journal).filter(jShown).length} Einträge zum Durchblättern`],
    ['schatz', 'Schatzkiste', `${gems().length} gute Momente mit Menschen`],
    ['verlauf', 'Verlauf', 'Anspannung, Kraft, Wochen'],
    ['nachtragen', 'Nachtragen & korrigieren', 'Training, Meditation, Anspannung, Tagebuch der letzten 7 Tage'],
    ['plan', 'Plan & Werkzeuge', 'Phasen, Satz-Ritual, Notfallplan'],
    ['einstellungen', 'Erinnerungen & Einstellungen', 'Uhrzeiten, Trainingstage, Backup, App-Sperre'],
  ];
  return `<h1>Mehr</h1><article class="card" style="padding:4px 18px"><ul class="list">${items.map(([h, t, s]) => `<li><a href="#${h}"><div><b>${t}</b><div class="tiny">${s}</div></div><span class="chev">›</span></a></li>`).join('')}</ul></article>
    ${LOCK ? '<button class="btn ghost block" data-a="lockNow">Jetzt sperren</button>' : ''}`;
}
function vPlan() {
  return `
  <h1>Plan &amp; Werkzeuge</h1>
  <a class="card plan-link" href="#plaene"><div class="grow"><div class="card-when">Dein Trainingsplan</div><b>${esc(curPlan().name)}</b></div><span class="chev">›</span></a>
  <article class="card"><h3>Phasen im Anfänger-Plan</h3>
    <table class="wk"><thead><tr><th>Phase</th><th>Wochen</th><th>Wdh.</th><th>Reserve</th></tr></thead><tbody>
      <tr><td>1 · Wiedereinstieg</td><td>1–4</td><td>8–12</td><td>3–4</td></tr>
      <tr><td>2 · Aufbau</td><td>5–12</td><td>5–8 / 8–12</td><td>2–3</td></tr>
      <tr><td>3 · Kraft</td><td>ab 13</td><td>3–6</td><td>1–2</td></tr>
    </tbody></table>
    <p class="tiny mt">Die App wählt Phase, Übungen und Vorschläge automatisch. Schaffst du die obere Wiederholungszahl in allen Sätzen, schlägt sie beim nächsten Mal mehr Gewicht vor.</p></article>
  <article class="card"><h3>Satz-Ritual</h3><p class="small" style="margin:0">Gleicher Aufbau · zwei tiefe Atemzüge · dein Stichwort · erst dann starten. Kontrolliert ablassen (3 Sek.), bewusst mit Reserve aufhören.</p></article>
  <article class="card"><h3>Physiologischer Seufzer</h3><p class="small" style="margin:0">Durch die Nase einatmen, oben kurz nachatmen, lang durch den Mund ausatmen. 1–3 Mal. Läuft automatisch im Pausen-Timer und unter Meditation → Sofort runterkommen.</p></article>
  <article class="card"><h3>Notfallplan</h3><p class="small" style="margin:0">Stopp → Atmen → 10 Min. gehen → drei andere Erklärungen → erst dann handeln. Wildes Abreagieren am Boxsack verstärkt Wut eher.</p></article>
  <article class="card"><h3>Rahmen</h3><p class="small" style="margin:0">Vorher Hausarzt-Check. Kreatin 3–5 g täglich ohne Ladephase. 7–9 h Schlaf. Gelenkschmerz heißt Übung tauschen, nicht durchziehen.</p></article>`;
}
const REMS = [
  { k: 'med', t: 'Meditation', h: 'meditation', d: 'daily' },
  { k: 'train', t: 'Training', h: 'training', d: 'train' },
  { k: 'check', t: 'Anspannungs-Check (optional)', h: 'heute', d: 'daily' },
  { k: 'journal', t: 'Tagebuch', h: 'tagebuch', d: 'daily' },
  { k: 'review', t: 'Wochenrückblick', h: 'rueckblick', d: 'sun' },
];
const REM_TEXT = { med: 'Meditation, jetzt?', train: 'Training heute', check: 'Anspannung gerade? 1–10', journal: 'Tagebuch: Was war heute gut?', review: 'Wochenrückblick' };
const BYDAY = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
function calUrl(r) {
  const st = S.settings, [hh, mi] = st.times[r.k].split(':').map(Number);
  const days = r.d === 'daily' ? [0, 1, 2, 3, 4, 5, 6] : r.d === 'sun' ? [0] : st.trainDays;
  const now = new Date();
  let d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), hh, mi);
  for (let i = 0; i < 8 && (!days.includes(d.getDay()) || d < now); i++) d.setDate(d.getDate() + 1);
  const e = new Date(d.getTime() + 5 * 60000);
  const f = (x) => `${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}T${pad(x.getHours())}${pad(x.getMinutes())}00`;
  const rule = r.d === 'daily' ? 'RRULE:FREQ=DAILY' : `RRULE:FREQ=WEEKLY;BYDAY=${days.map((x) => BYDAY[x]).join(',')}`;
  const link = location.origin + location.pathname + '#' + r.h;
  const p = new URLSearchParams({ action: 'TEMPLATE', text: REM_TEXT[r.k], dates: `${f(d)}/${f(e)}`, details: `Öffnen: ${link}`, recur: rule, ctz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Berlin' });
  return 'https://calendar.google.com/calendar/render?' + p.toString();
}
// ---------- appearance: light, dark or like the phone (stored on this device only) ----------
const THEMES = { auto: 'Wie das Handy', light: 'Hell', dark: 'Dunkel' };
function themeNow() { try { const t = localStorage.getItem('sv-theme'); return THEMES[t] ? t : 'auto'; } catch (e) { return 'auto'; } }
function applyTheme(t) {
  const root = document.documentElement;
  if (t === 'auto') delete root.dataset.theme; else root.dataset.theme = t;
  // status bar color follows the choice
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    const dark = m.getAttribute('media') ? m.getAttribute('media').includes('dark') : m.dataset.dark === '1';
    if (!m.dataset.orig) { m.dataset.orig = m.getAttribute('content'); m.dataset.dark = dark ? '1' : '0'; m.dataset.media = m.getAttribute('media') || ''; }
    if (t === 'auto') { m.setAttribute('media', m.dataset.media); m.setAttribute('content', m.dataset.orig); }
    else { m.removeAttribute('media'); m.setAttribute('content', t === 'dark' ? '#0f1214' : '#0e6b73'); }
  });
}
applyTheme(themeNow());
function themeChips() {
  const cur = themeNow();
  return `<div class="chips">${Object.entries(THEMES).map(([k, n]) => `<button class="chip ${cur === k ? 'on' : ''}" data-a="theme" data-v="${k}">${n}</button>`).join('')}</div>`;
}
function vEinstellungen() {
  const st = S.settings;
  return `
  <h1>Einstellungen</h1>
  <h2>Darstellung</h2>
  <article class="card">
    ${themeChips()}
    <p class="tiny" style="margin-bottom:0">„Wie das Handy“ folgt dem dunklen Modus von Android, auch automatisch abends.</p>
  </article>
  <h2>Erinnerungen</h2>
  <article class="card">
    <p class="small">Web-Apps können sich auf Android nicht zuverlässig selbst zu festen Zeiten melden. Deshalb kommen die Erinnerungen aus deinem <b>Google Kalender</b>: Tippst du auf die Benachrichtigung und dann auf den Link im Termin, öffnet sich direkt der richtige Bildschirm.</p>
    <p class="tiny">Erst Uhrzeit einstellen, dann eintragen. Im Kalender bei „Benachrichtigung“ <b>0 Minuten vorher</b> wählen.</p>
    ${REMS.map((r) => `<div class="rem"><label for="tm-${r.k}"><b>${r.t}</b><div class="tiny">${r.d === 'daily' ? 'täglich' : r.d === 'sun' ? 'sonntags' : st.trainDays.map((x) => WD[x]).join(', ')}</div></label>
      <input type="time" id="tm-${r.k}" value="${esc(st.times[r.k])}" data-f="time" data-k="${r.k}">
      <a class="btn ghost" href="${esc(calUrl(r))}" target="_blank" rel="noopener" data-cal="${r.k}">In Google Kalender eintragen</a></div>`).join('')}
  </article>
  <h2>Training</h2>
  <article class="card">
    <label class="f" style="margin-top:0">Trainingstage</label>
    <div class="chips days">${[1, 2, 3, 4, 5, 6, 0].map((x) => `<button class="chip ${st.trainDays.includes(x) ? 'on' : ''}" data-a="tday" data-v="${x}">${WD[x]}</button>`).join('')}</div>
    <label class="f" for="stdate">Beginn von Woche 1 <small>Bestimmt Woche und Phase. Wochen laufen von Montag bis Sonntag. Aktuell: Woche ${weekNo()}.</small></label>
    <input type="date" id="stdate" value="${esc(st.start)}" data-f="start">
  </article>
  <h2>App-Sperre</h2>
  <article class="card">
    ${LOCK ? `
      <div class="kv">
        <div><span>Status</span><b>an · PIN${LOCK.bio ? ' + Fingerabdruck' : ''}</b></div>
        <div><span>Einträge auf dem Gerät</span><b>verschlüsselt ✓</b></div>
      </div>
      ${LOCK.pinLen < 6 ? '<p class="tiny mt">Eine 4-stellige PIN schützt gut vor neugierigen Blicken. Gegen jemanden, der den Speicher des Handys ausliest, sind 6 oder mehr Ziffern deutlich sicherer.</p>' : ''}
      <label class="f">Sperren, wenn die App so lange im Hintergrund war</label>
      <div class="chips">${[[0, 'sofort'], [1, '1 Min.'], [5, '5 Min.'], [15, '15 Min.']].map(([v, l]) => `<button class="chip ${LOCK.timeout === v ? 'on' : ''}" data-a="lockTimeout" data-v="${v}">${l}</button>`).join('')}</div>
      <p class="tiny mt">Während eines Trainings frühestens nach 30 Min., damit du nicht vor jedem Satz entsperren musst. Während einer Meditation nie.</p>
      ${BIO_AVAIL ? (LOCK.bio ? '<button class="btn ghost block mt" data-a="lockBioRemove">Fingerabdruck entfernen</button>' : '<button class="btn block mt" data-a="lockBioAdd">Fingerabdruck einrichten</button>') : '<p class="tiny mt">Fingerabdruck ist in diesem Browser nicht verfügbar.</p>'}
      <button class="btn ghost block mt" data-a="lockChange">PIN ändern</button>
      <button class="link" data-a="lockOff">App-Sperre ausschalten</button>`
    : `<p class="small">Schützt dein Tagebuch, wenn jemand anderes dein Handy in der Hand hat: Beim Öffnen fragt die App nach PIN${BIO_AVAIL ? ' oder Fingerabdruck' : ''}, und alle Einträge werden auf dem Gerät verschlüsselt.</p>
      <button class="btn block" data-a="lockSetup">App-Sperre einrichten</button>`}
  </article>
  <h2>Datensicherheit</h2>
  <article class="card">
    <p class="small">Alle Einträge liegen nur auf diesem Handy, nirgends sonst. Löschst du die App oder wechselst das Handy, sind sie ohne Backup weg.</p>
    <div class="kv">
      <div><span>Auf diesem Gerät</span><b>${countTxt(countOf(S))}</b></div>
      <div><span>Letztes Backup</span><b>${st.lastExport ? `${fmtShort(st.lastExport)} (${ago(st.lastExport)})` : 'noch keins'}</b></div>
      <div><span>Speicher geschützt</span><b id="persist">wird geprüft …</b></div>
    </div>
    <button class="btn block mt" data-a="backup">Backup erstellen</button>
    <label class="btn ghost block mt" for="imp">Backup laden</label><input type="file" id="imp" accept=".txt,.json,text/plain,application/json" hidden data-f="import">
    ${undoOpen() ? `<button class="btn ghost block mt" data-a="undoImport">Letzten Import rückgängig machen</button><p class="tiny center">möglich bis ${undoUntilTxt()}</p>` : ''}
  </article>
  <article class="card">
    <h3>Verschlüsselung</h3>
    <label class="toggle"><input type="checkbox" data-f="encToggle" ${st.encBackup ? 'checked' : ''}><span>Backups mit Passwort verschlüsseln <small>Empfohlen. Liegt das Backup in Drive oder im Postfach, kann es ohne Passwort niemand lesen.</small></span></label>
    ${st.encBackup ? `<p class="tiny mt">${savedPw() ? 'Passwort ist auf diesem Gerät gespeichert, Backups gehen mit einem Tipp.' : 'Beim ersten Backup legst du ein Passwort fest.'}</p>
      ${savedPw() ? '<div class="row wrap"><button class="link" data-a="pwShowSaved">Passwort zeigen</button><button class="link" data-a="pwForget">Passwort ändern oder vergessen</button></div><p class="small" id="pwrev" style="margin:0"></p>' : ''}` : '<p class="tiny mt">Unverschlüsselte Backups kann jeder lesen, der die Datei bekommt.</p>'}
  </article>
  <details>
    <summary>Umziehen: neues Handy oder neue Adresse</summary>
    <ol class="small" style="padding-left:20px;margin:0">
      <li>Auf dem <b>alten</b> Handy (oder unter der alten Adresse): „Backup erstellen“ → in Google Drive speichern.</li>
      <li>Auf dem <b>neuen</b> Handy die App-Adresse in Chrome öffnen → ⋮ → „App installieren“.</li>
      <li>Dort: Mehr → Einstellungen → „Backup laden“ → Datei aus Google Drive wählen → Passwort eingeben.</li>
      <li>„Zusammenführen“ wählen. Nichts geht verloren, auch wenn auf dem neuen Handy schon Einträge sind.</li>
      <li>Die Kalender-Erinnerungen hängen an deinem Google-Konto und kommen von selbst mit. Nur bei einer <b>neuen Adresse</b> die Termine einmal neu eintragen.</li>
    </ol>
  </details>
  <button class="link" data-a="wipe" style="color:#b33a2f">Alle Daten auf diesem Gerät löschen</button>
  <p class="tiny center">Stärke &amp; Verbindung · Version 22</p>`;
}

// ---------- views registry ----------
const VIEWS = { heute: vHeute, training: vTraining, tagebuch: vTagebuch, mehr: vMehr, meditation: vMeditation, rueckblick: vRueckblick, schatz: vSchatz, verlauf: vVerlauf, einstellungen: vEinstellungen, plan: vPlan, zeit: vZeit, bilder: vBilder, plaene: vPlaene, lesen: vLesen, planedit: vPlanEdit, nachtragen: vNachtragen, uebungen: vUebungen };
const AFTER = {
  verlauf: () => { lineChart('chTension', tensionSeries(), [1, 10]); lineChart('chLift', liftSeries(liftSel)); },
  meditation: () => { if (MED) medTick(); if (AUD) audUI(); },
  heute: () => fillMedia(),
  training: () => { if (!MEDIA) mediaLoad().then(() => { if (route === 'training' && muss().length) render(); }).catch(() => {}); },
  tagebuch: () => jFocusNow(),
  bilder: () => fillMedia(),
  zeit: () => ztChart(),
  // back from editing an entry: same place in the list
  lesen: () => { if (lesY) { const y = lesY; lesY = 0; setTimeout(() => window.scrollTo(0, y), 0); } },
  einstellungen: () => {
    const el = $('#persist');
    if (!navigator.storage || !navigator.storage.persisted) { el.textContent = 'unbekannt'; return; }
    navigator.storage.persisted().then((p) => {
      el.innerHTML = p ? 'ja ✓' : 'noch nicht <span class="tiny">(App installieren hilft)</span>';
    }).catch(() => { el.textContent = 'unbekannt'; });
  },
};
window.addEventListener('hashchange', () => { if (route !== 'training') lastSummary = null; if (route !== 'meditation') medDoneInfo = null; });

// ---------- actions ----------
let armed = null, armedAt = 0;
function arm(el, label, fn) {
  if (armed === el) {
    if (Date.now() - armedAt < 600) return; // a double tap is not a confirmation
    armed = null; fn(); return;
  }
  armed = el; armedAt = Date.now(); const old = el.textContent; el.textContent = label; buzz(20);
  setTimeout(() => { if (armed === el) { armed = null; el.textContent = old; } }, 5000);
}
const ACT = {
  welcomed: () => { S.welcomed = true; save(); render(); },
  check: (d) => { S.checks.push({ ts: Date.now(), level: Number(d.v) }); save(); buzz(30); toast(`Notiert: ${d.v}`); render(); },
  pre: (d) => { preBefore = Number(d.v); render(); },
  swapDay: (d) => { dayOverride = d.day; render(); },
  startWo: (d) => {
    if (S.active) return;
    startWorkout(d.day, preBefore, { groups: FREE.groups, drop: FREE.drop, date: PAST ? PAST.d : null });
    preBefore = null; dayOverride = null; FREE = { groups: [], drop: [] }; S.welcomed = true; render(); window.scrollTo(0, 0);
  },
  freeGroup: (d) => {
    if (!GROUPS[d.v]) return;
    const i = FREE.groups.indexOf(d.v);
    if (i >= 0) FREE.groups.splice(i, 1); else { FREE.groups.push(d.v); if (FREE.groups.length > 2) FREE.groups.shift(); }
    FREE.drop = []; render();
  },
  freeOff: () => { FREE = { groups: [], drop: [] }; render(); },
  freeDrop: (d) => { if (!FREE.drop.includes(d.i)) FREE.drop.push(d.i); render(); },
  warmEdit: () => sheet(warmupHTML()),
  warmDev: (d) => { if (!EX[d.v] || EX[d.v].kind !== 'cardio') return; S.settings.warmup = { id: d.v, min: (S.settings.warmup || {}).min || 10 }; S.settings.changedAt = Date.now(); save(); sheet(warmupHTML()); render(); },
  warmMin: (d) => { const n = Number(d.v); S.settings.warmup = { id: (S.settings.warmup || {}).id || 'treadmill', min: n }; S.settings.changedAt = Date.now(); save(); sheet(warmupHTML()); render(); },
  warmOff: () => { S.settings.warmup = null; S.settings.changedAt = Date.now(); save(); closeSheet(); render(); },
  pastOff: () => { PAST = null; FREE = { groups: [], drop: [] }; go('nachtragen'); },
  abortWo: (d, el) => arm(el, 'Wirklich abbrechen?', () => { const wasPast = S.active && S.active.past; S.active = null; REST = null; tickRest(); save(); if (wasPast) { PAST = null; go('nachtragen'); } else render(); }),
  adj: (d) => {
    const A = S.active, id = A.exIds[A.idx], ex = EX[id], s = A.sets[id][Number(d.i)];
    if (d.k === 'kg') s.kg = Math.max(0, Math.round(((Number(s.kg) || 0) + Number(d.d) * (ex.inc || 1)) * 100) / 100);
    else s.reps = Math.max(0, (Number(s.reps) || 0) + Number(d.d) * (ex.kind === 'carry' ? 5 : 1));
    woAct(); save(); render();
  },
  setDone: (d) => {
    const A = S.active, id = A.exIds[A.idx], arr = A.sets[id], s = arr[Number(d.i)];
    s.done = !s.done; woAct();
    // carry the weight forward to later sets that are still empty
    if (s.done && s.kg != null) arr.slice(Number(d.i) + 1).forEach((x) => { if (x.kg == null) x.kg = s.kg; });
    save(); render();
    const rs = EX[id].kind === 'cardio' ? 0 : tgOf(A, id).rest || EX[id].rest;
    if (s.done) { buzz(40); if (rs > 0 && !A.past) startRest(rs); }
  },
  addSet: () => { const A = S.active, id = A.exIds[A.idx], arr = A.sets[id], l = arr[arr.length - 1]; arr.push({ kg: l ? l.kg : null, reps: l ? l.reps : 8, done: false }); woAct(); save(); render(); },
  woPrev: () => { S.active.idx = Math.max(0, S.active.idx - 1); save(); render(); window.scrollTo(0, 0); },
  woNext: () => { S.active.idx = Math.min(S.active.exIds.length - 1, S.active.idx + 1); save(); render(); window.scrollTo(0, 0); },
  woFinish: () => { S.active.finishing = true; REST = null; tickRest(); save(); render(); window.scrollTo(0, 0); },
  woBack: () => { S.active.finishing = false; save(); render(); },
  post: (d) => { S.active.after = Number(d.v); save(); render(); },
  woSave: () => {
    const sus = suspicious(S.active);
    if (!sus.length) return ACT.woSaveGo();
    sheet(`<h3>Stimmt das?</h3><p class="small">Das weicht stark vom letzten Mal ab, vielleicht ein Tippfehler:</p>
      <ul class="small">${sus.map((x) => `<li>${esc(x.txt)}</li>`).join('')}</ul>
      <div class="sheet-acts col"><button class="btn" data-a="woFix" data-v="${esc(sus[0].id)}">Korrigieren</button><button class="btn ghost" data-a="woSaveGo">Stimmt so, speichern</button></div>`);
  },
  woFix: (d) => { const A = S.active; A.finishing = false; A.idx = Math.max(0, A.exIds.indexOf(d.v)); closeSheet(); save(); render(); window.scrollTo(0, 0); },
  ztMode: (d) => { if (!ZT_MODES.some((m) => m[0] === d.v) || ZT.mode === d.v) return; ZT.mode = d.v; if (d.v !== 'tag') { const p = ztPeriod(); ZT.d = ztPick(p.from, p.to); } render(); },
  ztNav: (d) => {
    const dir = Number(d.v) < 0 ? -1 : 1, x = pdate(ZT.d);
    if (ZT.mode === 'tag') ZT.d = addDays(ZT.d, dir);
    else if (ZT.mode === 'monat') { const f = dkey(new Date(x.getFullYear(), x.getMonth() + dir, 1)); ZT.d = ztPick(f, mEnd(f)); }
    else { const f = (x.getFullYear() + dir) + '-01-01'; ZT.d = ztPick(f, yEnd(f)); }
    if (ZT.d > today()) ZT.d = today();
    render();
  },
  ztGo: (d) => { if (!isDay(d.i) || !ZT_MODES.some((m) => m[0] === d.v)) return; ZT.mode = d.v; ZT.d = d.i > today() ? today() : d.i; if (d.v === 'monat') { const p = ztPeriod(); ZT.d = ztPick(p.from, p.to); } render(); window.scrollTo(0, 0); },
  ztToday: () => { ZT.d = today(); render(); },
  ztJ: (d) => { if (!isDay(d.i)) return; jPending = d.i; go('tagebuch'); },
  lesOpen: (d) => { if (!isDay(d.i)) return; lesY = window.scrollY; jPending = d.i; go('tagebuch'); },
  lesMore: () => { const y = window.scrollY; lesShow += 60; $('#leslist').innerHTML = lesList(); window.scrollTo(0, y); },
  medSrc: (d) => { if (d.v !== 'timer' && d.v !== 'audio') return; S.settings.medSrc = d.v; audEditing = false; save(); render(); },
  audPlay: (d) => audStart(d.i),
  musPlay: (d) => musStart(d.i),
  musToggle: () => { if (!MUS) return; if (MUS.el.paused) MUS.el.play().catch(() => toast('Abspielen nicht möglich')); else MUS.el.pause(); },
  musNext: () => musGo(1),
  musPrev: () => musBack(),
  musStop: () => musStop(),
  musDel: (d, el) => arm(el, 'Nochmal tippen', async () => {
    if (MUS && MUS.q.includes(d.i)) {
      if (MUS.q.length === 1) musStop(true);
      else { const cur = MUS.q[MUS.i] === d.i; MUS.q = MUS.q.filter((x) => x !== d.i); if (MUS.i >= MUS.q.length) MUS.i = 0; if (cur) musLoad(); }
    }
    try { await mediaDel(d.i); } catch (e) { toast('Löschen fehlgeschlagen'); }
    musEditing = true; render();
  }),
  audToggle: () => { if (!AUD) return; if (AUD.el.paused) AUD.el.play().catch(() => toast('Abspielen nicht möglich')); else AUD.el.pause(); },
  audStop: () => audFinish(false),
  audEdit: () => { audEditing = !audEditing; render(); },
  audDel: (d, el) => arm(el, 'Nochmal tippen', async () => { try { await mediaDel(d.i); } catch (e) { toast('Löschen fehlgeschlagen'); } render(); }),
  imgDel: (d, el) => arm(el, 'Nochmal tippen', async () => { try { await mediaDel(d.i); } catch (e) { toast('Löschen fehlgeschlagen'); } motivPick = null; render(); }),
  vwOpen: (d) => openViewer(Number(d.i) || 0),
  quoteNext: () => { quotePick = quoteNextIdx(); render(); },
  // another uploaded picture, random but never the same one twice in a row
  motivNext: () => {
    const n = imgs().length;
    if (n < 2) { openViewer(motivPick || 0); return; }
    let k = Math.floor(Math.random() * (n - 1)); if (k >= motivPick) k++;
    motivPick = k; render();
  },
  vwStep: (d) => vwGo(Number(d.v) < 0 ? -1 : 1),
  vwClose: () => closeViewer(),
  exEdit: (d) => {
    const id = d.i, e = EX[id]; if (!e) return;
    EXE = { id, name: e.custom ? (S.customEx[id] || {}).name || unhtml(e.name) : exName(id), type: typeOf(e), group: exGroup(id), inc: e.inc, rest: e.rest, cues: e.cues.map(unhtml).join('\n') };
    sheet(exeHTML());
  },
  exNew: () => { EXE = { id: null, name: '', type: 'kg', group: 'none', inc: 2.5, rest: 90, cues: '' }; sheet(exeHTML()); },
  exeType: (d) => { if (!XTYPES[d.v]) return; EXE.type = d.v; if (d.v === 'min') { EXE.group = 'cardio'; EXE.rest = 0; } else if (EXE.group === 'cardio') EXE.group = 'none'; sheet(exeHTML()); },
  exeGroup: (d) => { if (!GROUPS[d.v] && d.v !== 'cardio' && d.v !== 'none') return; EXE.group = d.v; sheet(exeHTML()); },
  exeSave: () => {
    const E = EXE, name = E.name.trim().slice(0, 40);
    if (!name) { toast('Gib der Übung einen Namen'); const i = $('#exen'); if (i) i.focus(); return; }
    const id = E.id || 'c_' + uid(), own = !E.id || EX[id].custom, b = own ? null : EX0[id];
    const m = Object.assign({}, S.exMod[id] || {});
    if (own) { S.customEx[id] = { name, type: E.type }; regCustom({ [id]: S.customEx[id] }); }
    else {
      if (name !== unhtml(b.name)) m.name = name; else delete m.name;
      if (E.type !== typeOf(b)) m.type = E.type; else delete m.type;
    }
    const t = XTYPES[E.type];
    const g0 = E.type === 'min' ? 'cardio' : Object.keys(GROUP_EX).find((g) => GROUP_EX[g].includes(id)) || 'none';
    if (E.group !== g0) m.group = E.group; else delete m.group;
    const restB = t.kind === 'cardio' ? 0 : own || m.type ? 90 : b.rest, r = Math.round(Number(E.rest));
    if (Number.isFinite(r) && r !== restB && t.kind !== 'cardio') m.rest = Math.min(600, Math.max(0, r)); else delete m.rest;
    const incB = own || m.type ? t.inc : b.inc, n = Number(String(E.inc).replace(',', '.'));
    if (E.type === 'kg' && Number.isFinite(n) && n !== incB) m.inc = n; else delete m.inc;
    const cues = E.cues.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 6), cuesB = own ? [] : b.cues.map(unhtml);
    if (cues.join('\n') !== cuesB.join('\n')) m.cues = cues; else delete m.cues;
    if (Object.keys(m).length) S.exMod[id] = m; else delete S.exMod[id];
    S.exMod = cleanExMod(S.exMod);
    EXE = null; exMods(); closeSheet(); toast('Gespeichert'); render();
  },
  exReset: () => { if (!EXE || !EXE.id) return; delete S.exMod[EXE.id]; S.exMod = Object.assign({}, S.exMod); EXE = null; exMods(); closeSheet(); toast('Original wiederhergestellt'); render(); },
  exDelAsk: () => { if (!EXE || !EXE.id) return; EXD = { id: EXE.id, swap: null }; sheet(exdHTML()); },
  exdSwap: (d) => { if (!liveEx(d.v)) return; EXD.swap = EXD.swap === d.v ? null : d.v; sheet(exdHTML()); },
  exdGo: () => {
    const id = EXD.id, m = Object.assign({}, S.exMod[id] || {}, { hidden: true });
    if (EXD.swap) m.swap = EXD.swap; else delete m.swap;
    S.exMod = Object.assign({}, S.exMod, { [id]: m });
    const w = S.settings.warmup;
    if (w && w.id === id) { S.settings.warmup = EXD.swap && EX[EXD.swap].kind === 'cardio' ? { id: EXD.swap, min: w.min } : null; S.settings.changedAt = Date.now(); }
    const sw = EXD.swap;
    EXD = null; EXE = null; exMods(); closeSheet(); toast(sw ? `Gelöscht, dafür ${unhtml(EX[sw].name)}` : 'Gelöscht'); render();
  },
  exBack: (d) => {
    const m = Object.assign({}, S.exMod[d.i] || {}); delete m.hidden; delete m.swap;
    const x = Object.assign({}, S.exMod); if (Object.keys(m).length) x[d.i] = m; else delete x[d.i];
    S.exMod = x; exMods(); toast('Wiederhergestellt'); render();
  },
  woSwap: () => { if (!S.active) return; WSW = false; sheet(wswHTML()); },
  woSwapKeep: () => { WSW = !WSW; sheet(wswHTML()); },
  woSwapGo: (d) => {
    const A = S.active; if (!A) return;
    const old = A.exIds[A.idx], nid = d.v;
    if (!liveEx(nid) || A.exIds.includes(nid) || A.sets[old].some((s) => s.done)) return;
    const ot = tgOf(A, old), t = Object.assign({ id: nid, rest: EX[nid].rest }, target(nid, A.phase));
    if (EX[nid].kind === EX[old].kind) Object.assign(t, { sets: ot.sets, lo: ot.lo, hi: ot.hi, rir: ot.rir });
    const s = suggest(nid, A.phase, t);
    A.exIds[A.idx] = nid; A.tg = Object.assign({}, A.tg, { [nid]: t }); delete A.tg[old];
    A.notes[nid] = s.note; delete A.notes[old];
    A.sets[nid] = Array.from({ length: t.sets }, () => ({ kg: s.kg, reps: s.reps, done: false })); delete A.sets[old];
    if ((A.xids || []).includes(old)) A.xids = A.xids.map((x) => (x === old ? nid : x));
    if (WSW) { S.exMod = Object.assign({}, S.exMod, { [old]: Object.assign({}, S.exMod[old] || {}, { hidden: true, swap: nid }) }); applyExMod(S.exMod, S.customEx); }
    const keep = WSW; WSW = false; changed(); save(); closeSheet();
    toast(keep ? 'Getauscht, auch in deinen Plänen' : 'Für heute getauscht'); render();
  },
  exPick: () => { NX = { name: '', type: 'kg' }; sheet(exPickHTML()); },
  exAdd: (d) => addExtra(d.i),
  exRm: (d) => removeExtra(d.i),
  nxType: (d) => { if (!XTYPES[d.v]) return; NX.type = d.v; document.querySelectorAll('[data-a=nxType]').forEach((b) => b.classList.toggle('on', b.dataset.v === d.v)); },
  nxAdd: () => {
    const name = NX.name.trim().slice(0, 40);
    if (!name) { toast('Gib der Übung einen Namen'); const i = $('#nxn'); if (i) i.focus(); return; }
    const hit = Object.entries(S.customEx).find(([, c]) => c.name.toLowerCase() === name.toLowerCase());
    const id = hit ? hit[0] : 'c_' + uid();
    if (!hit) { S.customEx[id] = { name, type: NX.type }; regCustom({ [id]: S.customEx[id] }); }
    NX = { name: '', type: 'kg' };
    addExtra(id);
  },
  planUse: (d, el) => {
    const p = allPlans()[d.i];
    if (!p) return;
    if (S.active) { toast('Erst das laufende Training abschließen'); return; }
    arm(el, 'Nochmal tippen zum Wechseln', () => {
      S.settings.plan = p.id; S.settings.planStart = today(); changed(); dayOverride = null; save();
      const r = wkRange(p.perWeek), have = S.settings.trainDays.length, off = !!r && (have < r[0] || have > r[1]);
      sheet(`<h3>${esc(p.name)} ✓</h3><p class="small">Ab dem nächsten Training gilt der neue Plan, los geht es mit „${esc(dayLabel(p, planDays(p)[0]))}“. Deine bisherigen Trainings und Gewichte bleiben erhalten.</p>
        ${off ? `<p class="small">Gedacht ist der Plan für ${esc(p.perWeek)} Trainings pro Woche, eingestellt sind ${have} Trainingstage. Die Reihe läuft trotzdem einfach weiter.</p>` : ''}
        <div class="sheet-acts col"><button class="btn" data-a="planGo" data-v="training">Zum Training</button>${off ? '<button class="btn ghost" data-a="planGo" data-v="einstellungen">Trainingstage ändern</button>' : ''}</div>`);
      render();
    });
  },
  planGo: (d) => { closeSheet(); go(d.v === 'einstellungen' ? 'einstellungen' : 'training'); },
  planDl: (d) => { const p = allPlans()[d.i]; if (!p) return; downloadText(`Trainingsplan-${normName(p.name).slice(0, 30) || 'plan'}.txt`, planToText(p)); toast('Gespeichert im Ordner „Downloads“'); },
  planEdit: (d) => {
    const p = allPlans()[d.i]; if (!p) return;
    if (p.custom) { PE = p.id; go('planedit'); return; }
    sheet(`<h3>${esc(p.name)} bearbeiten</h3><p class="small">Du bearbeitest eine eigene Kopie. Das Original bleibt in der Liste.${p.id === S.settings.plan ? ' Deine Kopie wird gleich dein aktueller Plan.' : ''}${p.legacy ? ' Die automatischen Phasen fallen in der Kopie weg, die Zahlen der aktuellen Phase bleiben.' : ''}</p>
      <div class="sheet-acts col"><button class="btn" data-a="planCopy" data-i="${esc(p.id)}">Kopie bearbeiten</button><button class="link" data-a="sheetClose">Abbrechen</button></div>`);
  },
  planCopy: (d) => { const p = allPlans()[d.i]; if (!p) return; closeSheet(); PE = copyPlan(p); go('planedit'); },
  peUp: (d) => { const day = peDayOf(d.i), j = Number(d.j); if (!day || j < 1) return; [day.ex[j - 1], day.ex[j]] = [day.ex[j], day.ex[j - 1]]; save(); render(); },
  peExDel: (d) => {
    const day = peDayOf(d.i), j = Number(d.j); if (!day || !day.ex[j]) return;
    if (day.ex.length === 1) { toast('Ein Trainingstag braucht mindestens eine Übung'); return; }
    day.ex.splice(j, 1); save(); render();
  },
  peDayDel: (d, el) => arm(el, 'Nochmal tippen', () => { const p = S.customPlans[PE]; if (!p || p.days.length < 2) return; p.days.splice(Number(d.i), 1); save(); render(); }),
  peDayAdd: () => {
    const p = S.customPlans[PE]; if (!p || p.days.length >= 8) return;
    let n = p.days.length + 1; while (p.days.some((x) => x.name === `Tag ${n}`)) n++;
    p.days.push({ name: `Tag ${n}`, ex: [] }); render();
    sheet(pePickHTML(p.days.length - 1));
  },
  peAdd: (d) => sheet(pePickHTML(d.i)),
  peAddGo: (d) => {
    const p = S.customPlans[PE], day = peDayOf(d.i); if (!p || !day || !EX[d.v] || day.ex.length >= 15 || day.ex.some((e) => e.id === d.v)) return;
    const t = cleanTg(Object.assign({ id: d.v, rest: 0 }, target(d.v, planPhase(p))));
    if (EX[d.v].kind === 'cardio') day.ex.unshift(t); else day.ex.push(t); // cardio is usually the warm-up
    closeSheet(); save(); render();
  },
  ntGo: (d) => { if (!inNT(d.i)) return; NT = d.i; go('nachtragen'); },
  ntDay: (d) => { if (!inNT(d.v)) return; NT = d.v; render(); },
  ntQuick: () => { NQ = { time: '18:00', min: 60, groups: [], note: '' }; sheet(nqHTML()); },
  nqGroup: (d) => { const i = NQ.groups.indexOf(d.v); if (i >= 0) NQ.groups.splice(i, 1); else NQ.groups.push(d.v); sheet(nqHTML()); },
  nqSave: () => {
    const from = freeTs(S.workouts.map((w) => ({ ts: w.startedAt })), tsAt(NT, NQ.time)), min = Math.min(300, Math.max(5, Math.round(Number(NQ.min) || 60)));
    const w = { id: uid(), plan: 'frei', date: NT, day: (NQ.groups.length ? groupsLabel(NQ.groups) : 'Training').slice(0, 40), week: weekNo(NT), phase: planPhase(curPlan()), sets: {}, groups: NQ.groups.slice(), quick: true,
      before: null, after: null, note: NQ.note.trim(), startedAt: from, endedAt: from + min * 6e4, gymFrom: from, gymTo: from + min * 6e4, gymSrc: 'manuell' };
    S.workouts.push(w); S.workouts.sort((p, q) => p.startedAt - q.startedAt); NQ = null;
    save(); closeSheet(); toast('Training nachgetragen'); render();
  },
  ntFull: () => { if (S.active) return; PAST = { d: NT }; FREE = { groups: [], drop: [] }; lastSummary = null; go('training'); },
  ntMed: () => { NM = { orig: null, mode: S.settings.medMode, min: S.settings.medMin, time: '07:00' }; sheet(nmHTML()); },
  ntMedEdit: (d) => { const m = S.meditations.find((x) => x.ts === Number(d.i) && x.date === NT); if (!m) return; NM = { orig: m.ts, mode: m.mode, min: m.min, time: fmtTime(m.ts), title: m.title, theme: m.theme }; sheet(nmHTML()); },
  nmMode: (d) => { if (!MODES[d.v] && d.v !== 'audio') return; NM.mode = d.v; sheet(nmHTML()); },
  nmSave: () => {
    const min = Math.round(Number(NM.min)); if (!(min >= 1 && min <= 180)) { toast('Minuten von 1 bis 180'); return; }
    if (NM.orig != null) S.meditations = S.meditations.filter((x) => !(x.ts === NM.orig && x.date === NT));
    const ts = freeTs(S.meditations, tsAt(NT, NM.time));
    S.meditations.push({ date: NT, min, mode: NM.mode, ts, manual: true, title: NM.mode === 'audio' ? (NM.title || 'Eigenes Audio') : '', theme: NM.theme || '' });
    sortTs(S.meditations); NM = null; save(); closeSheet(); toast('Gespeichert'); render();
  },
  nmDel: (d, el) => arm(el, 'Nochmal tippen: löschen?', () => { S.meditations = S.meditations.filter((x) => !(x.ts === NM.orig && x.date === NT)); NM = null; save(); closeSheet(); render(); }),
  ntChk: () => { NC = { orig: null, level: null, time: NT === today() ? fmtTime(Date.now()) : '13:00' }; sheet(ncHTML()); },
  ntChkEdit: (d) => { const x = S.checks.find((y) => y.ts === Number(d.i)); if (!x) return; NC = { orig: x.ts, level: x.level, time: fmtTime(x.ts), src: x.src }; sheet(ncHTML()); },
  ncLvl: (d) => { NC.level = Number(d.v); sheet(ncHTML()); },
  ncSave: () => {
    if (!NC.level) return;
    if (NC.orig != null) S.checks = S.checks.filter((x) => x.ts !== NC.orig);
    const ts = freeTs(S.checks, tsAt(NT, NC.time));
    S.checks.push(Object.assign({ ts, level: NC.level, manual: true }, NC.src ? { src: NC.src } : {}));
    sortTs(S.checks); NC = null; save(); closeSheet(); toast('Gespeichert'); render();
  },
  ncDel: (d, el) => arm(el, 'Nochmal tippen: löschen?', () => { S.checks = S.checks.filter((x) => x.ts !== NC.orig); NC = null; save(); closeSheet(); render(); }),
  ntJ: () => { jPending = NT; go('tagebuch'); },
  planDel: (d, el) => arm(el, 'Nochmal tippen', () => {
    if (!S.customPlans[d.i]) return;
    if (S.active && S.active.plan === d.i) { toast('Erst das laufende Training abschließen'); return; }
    delete S.customPlans[d.i];
    if (S.settings.plan === d.i) { S.settings.plan = 'start'; S.settings.planStart = today(); changed(); }
    save(); render();
  }),
  planNew: () => sheet(planNewHTML()),
  planCheck: () => {
    const t = $('#plantxt'); if (t) PLANDRAFT = t.value.slice(0, 20000);
    if (!PLANDRAFT.trim()) { toast('Erst Text einfügen oder eine Datei wählen'); return; }
    PLANPARSED = parsePlan(PLANDRAFT); sheet(planCheckHTML(PLANPARSED));
  },
  planSave: () => { const id = planSaveParsed(); if (!id) return; closeSheet(); toast('Plan gespeichert'); render(); },
  fmtCopy: async () => { try { await navigator.clipboard.writeText(FORMAT_TXT); toast('Kopiert'); } catch (e) { toast('Kopieren ging nicht'); } },
  woEdit: (d) => { const w = findWo(d.w); if (w) sheet(woEditHTML(w)); },
  woEditDone: () => { closeSheet(); render(); },
  woDel: (d, el) => arm(el, 'Tippe nochmal: Training wirklich löschen?', () => {
    S.workouts = S.workouts.filter((w) => woKey(w) !== d.w);
    S.deleted.push(d.w); save(); closeSheet(); toast('Training gelöscht'); render();
  }),
  woSaveGo: () => {
    if (!S.active) { closeSheet(); return; }
    closeSheet();
    const A = S.active; const sets = {};
    A.exIds.forEach((id) => { sets[id] = A.sets[id]; });
    const w = { id: A.id, plan: A.plan || 'start', date: A.date, day: A.day, week: A.week, phase: A.phase, sets, before: A.before ?? null, after: A.after ?? null, note: A.note || '', startedAt: A.startedAt, endedAt: Date.now() };
    const g = gymSpan(A, w.endedAt); w.gymFrom = g.from; w.gymTo = g.to; w.gymSrc = g.src;
    if (A.groups && A.groups.length) w.groups = A.groups.slice();
    if (A.past) { w.startedAt = w.gymFrom = tsAt(A.date, A.pastTime || '18:00'); w.endedAt = w.gymTo = w.startedAt + Math.max(5, Number(A.pastMin) || 60) * 6e4; w.gymSrc = 'manuell'; }
    S.workouts.push(w); S.workouts.sort((p, q) => p.startedAt - q.startedAt); S.active = null; save();
    const ups = A.exIds.filter((id) => !EX[id].bw && A.sets[id].length && A.sets[id].every((s) => s.done && Number(s.reps) >= tgOf(A, id).hi)).map((id) => EX[id].name);
    lastSummary = `${woLabel(w)} · ${woMin(w)} Min. im Gym · Anspannung ${w.before ?? '–'} → ${w.after ?? '–'}${ups.length ? `<br>Nächstes Mal mehr Gewicht: ${ups.join(', ')}` : ''}`;
    if (A.past) { PAST = null; lastSummary = null; toast('Training nachgetragen'); go('nachtragen'); return; }
    render(); window.scrollTo(0, 0);
  },
  restAdd: () => { if (REST) { REST.end += 30000; REST.rang = false; tickRest(); } },
  restSkip: () => { REST = null; tickRest(); },
  medMin: (d) => { MEDSEL.min = Number(d.v); render(); },
  theme: (d) => { if (!THEMES[d.v]) return; try { if (d.v === 'auto') localStorage.removeItem('sv-theme'); else localStorage.setItem('sv-theme', d.v); } catch (e) {} applyTheme(d.v); render(); },
  medMode: (d) => { if (!MODES[d.v]) return; MEDSEL.mode = d.v; render(); },
  medDefault: () => { if (MEDSEL.min) S.settings.medMin = MEDSEL.min; if (MEDSEL.mode) S.settings.medMode = MEDSEL.mode; changed(); save(); toast('Als Standard gespeichert'); render(); },
  medStart: () => {
    if (AUD || MED) return;
    if (MUS && !MUS.el.paused) MUS.el.pause();
    const total = (MEDSEL.min || S.settings.medMin) * 60;
    MED = { total, end: Date.now() + total * 1000, mode: MEDSEL.mode || S.settings.medMode, paused: false, seg: 0, date: today() };
    MED.iv = setInterval(medTick, 500);
    medPersist();
    medDoneInfo = null; bell(0.3); keepAwake(true); render();
  },
  medPause: () => {
    if (!MED) return;
    if (MED.paused) { MED.end = Date.now() + MED.left * 1000; MED.paused = false; keepAwake(true); }
    else { MED.left = Math.max(0, (MED.end - Date.now()) / 1000); MED.paused = true; }
    medPersist();
    $('#medp').textContent = MED.paused ? 'Weiter' : 'Pause';
  },
  medStop: (d, el) => arm(el, 'Wirklich beenden?', () => finishMed(false)),
  medAfter: (d) => { S.checks.push({ ts: Date.now(), level: Number(d.v), src: 'med' }); save(); medDoneInfo = null; toast('Notiert'); render(); },
  jDate: (d) => { jDate = Number(d.v) === 0 ? today() : addDays(today(), -1); jStep = 0; render(); },
  jShort: () => { jShort = !jShort; jStep = 0; render(); },
  jPrev: () => { jStep = Math.max(0, jStep - 1); render(); window.scrollTo(0, 0); },
  jNext: () => { jTidy(); jStep++; save(); render(); window.scrollTo(0, 0); },
  jAddMore: () => {
    const j = jEntry(); j.more = Array.isArray(j.more) ? j.more : [];
    if (j.more.length >= 30) return;
    j.more.push({ p: '', m: '' }); touch(j, 'more'); saveSoon();
    jFocus = '#jp' + j.more.length; render();
  },
  jDelMore: (d, el) => {
    const j = jEntry(), i = Number(d.i), x = (j.more || [])[i];
    if (!x) return;
    const del = () => { j.more.splice(i, 1); touch(j, 'more'); saveSoon(); render(); };
    if (str(x.p).trim() || str(x.m).trim()) arm(el, 'Nochmal tippen', del); else del();
  },
  jEdit: () => { jStep = 0; render(); },
  jStepSel: (d) => { const j = jEntry(); j.step = j.step === Number(d.v) ? null : Number(d.v); touch(j, 'step'); saveSoon(); render(); },
  ladder: (d) => { S.ladder = Number(d.v); save(); render(); },
  lift: (d) => { liftSel = d.v; render(); },
  tday: (d) => { const v = Number(d.v), a = S.settings.trainDays; const i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); a.sort(); changed(); save(); render(); },
  // --- backup ---
  backup: () => {
    if (!S.settings.encBackup) return buildBackup('');
    const pw = savedPw();
    if (pw) return buildBackup(pw);
    sheet(`<h3>Backup-Passwort festlegen</h3>
      <p class="small muted">Damit wird jedes Backup verschlüsselt. <b>Schreib es dir auf:</b> Ohne Passwort kann niemand das Backup öffnen, auch du nicht. Achte auf Groß- und Kleinschreibung.</p>
      <label class="f" for="pw1">Passwort <small>mindestens 8 Zeichen</small></label><input type="password" id="pw1" class="pw" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="new-password">
      <label class="f" for="pw2">Wiederholen</label><input type="password" id="pw2" class="pw" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="new-password"><label class="pwshow"><input type="checkbox" data-f="pwShow"> Passwort anzeigen</label>
      <label class="toggle mt"><input type="checkbox" id="pwkeep" checked><span>Auf diesem Gerät merken <small>Dann gehen künftige Backups mit einem Tipp. ${LOCK ? 'Es liegt verschlüsselt bei deinen Einträgen.' : 'Ohne App-Sperre liegt es lesbar auf dem Gerät.'}</small></span></label>
      <p class="tiny" id="pwerr" style="color:#c2453a"></p>
      <div class="sheet-acts"><button class="btn ghost" data-a="sheetClose">Abbrechen</button><button class="btn" data-a="pwSet">Weiter</button></div>`);
  },
  pwSet: () => {
    const a = $('#pw1').value, b = $('#pw2').value, err = $('#pwerr');
    if (a.length < 8) { err.textContent = 'Bitte mindestens 8 Zeichen.'; return; }
    if (a !== b) { err.textContent = 'Die beiden Passwörter sind verschieden.'; return; }
    if ($('#pwkeep').checked) {
      S.settings.pwSeen = today(); // just typed it, no reminder today
      if (LOCK) { S._bpw = a; save(); } // encrypted together with the entries
      else { try { localStorage.setItem(PW_KEY, a); } catch (e) { /* ignore */ } }
    }
    buildBackup(a);
  },
  pwShowSaved: (d, el) => ACT.pwReveal(d, el),
  pwReveal: (d, el) => { const r = $('#pwrev'); if (r) r.innerHTML = `<b>${esc(savedPw())}</b> <span class="tiny">Am besten aufschreiben.</span>`; el.remove(); S.settings.pwSeen = today(); save(); },
  pwForget: (d, el) => arm(el, 'Tippe nochmal: Passwort vergessen?', () => { delete S._bpw; save(); try { localStorage.removeItem(PW_KEY); } catch (e) { /* ignore */ } toast('Beim nächsten Backup legst du ein neues fest'); render(); }),
  shareBackup: async () => {
    if (!BK) return;
    dialogUntil = Date.now() + 10 * 60e3;
    try {
      await navigator.share({ files: [BK.file], title: 'Stärke & Verbindung · Backup' });
      dialogUntil = 0;
      backupDone();
    } catch (e) {
      dialogUntil = 0;
      if (e && e.name === 'AbortError') return;
      toast('Teilen nicht möglich, ich speichere die Datei');
      ACT.downloadBackup();
    }
  },
  downloadBackup: () => {
    if (!BK) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(BK.file); a.download = BK.file.name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    backupDone('Gespeichert im Ordner „Downloads“');
  },
  // --- import ---
  impPw: async () => {
    const pw = $('#ipw').value, err = $('#ipwerr');
    err.textContent = 'Entschlüssle …';
    try { const st = await openBackup(IMP.file, pw); showImport(st); } catch (e) { err.textContent = 'Passwort falsch (auf Groß- und Kleinschreibung achten), oder die Datei ist beschädigt.'; }
  },
  impMerge: () => { if (IMP && IMP.state) applyImport(mergeState(S, normalize(IMP.state)), 'Zusammengeführt'); },
  impReplace: (d, el) => arm(el, 'Tippe nochmal: wirklich ersetzen?', () => {
    if (!IMP || !IMP.state) return;
    const n = normalize(IMP.state);
    n.settings.encBackup = S.settings.encBackup; // device settings stay
    if (S._bpw) n._bpw = S._bpw;
    n.medRun = null; // a meditation running on the old phone does not continue here
    applyImport(n, 'Ersetzt');
  }),
  undoImport: async () => {
    if (!undoOpen()) { toast('Nichts zum Rückgängigmachen'); render(); return; }
    try {
      const prev = normalize(await decStore(await idbGet('undo')));
      const lost = lostSince(prev, S);
      sheet(`<h3>Import rückgängig machen?</h3>
        <p class="small">Die App springt zurück auf den Stand vor dem Import vom ${esc(fmtStamp(undoAt))}.</p>
        ${lost.length ? `<p class="small" style="color:#c2453a"><b>Dabei geht verloren:</b> ${lost.join(', ')}. Das kam mit dem Import oder ist seitdem neu dazugekommen.</p>` : '<p class="small">Seit dem Import ist nichts Neues dazugekommen.</p>'}
        <div class="sheet-acts col"><button class="btn danger" data-a="undoGo">Rückgängig machen</button><button class="link" data-a="sheetClose">Abbrechen</button></div>`);
    } catch (e) { toast('Rückgängig fehlgeschlagen'); }
  },
  undoGo: async () => {
    try {
      const prev = await decStore(await idbGet('undo'));
      if (!prev) { closeSheet(); toast('Nichts zum Rückgängigmachen'); return; }
      S = normalize(prev); save(); await dropUndo(); closeSheet(); toast('Import rückgängig gemacht'); render();
    } catch (e) { toast('Rückgängig fehlgeschlagen'); }
  },
  sheetClose: () => { afterBackup = null; closeSheet(); if (route === 'nachtragen') render(); },
  reload: () => location.reload(),
  wipe: (d, el) => arm(el, 'Tippe nochmal: wirklich ALLES löschen?', wipeAll),
  // --- app lock ---
  lockSetup: () => {
    const fresh = S.settings.lastExport && diffDays(S.settings.lastExport, today()) <= 7;
    sheet(`<h3>App-Sperre einrichten</h3>
      <p class="small">Beim Öffnen fragt die App nach deiner PIN${BIO_AVAIL ? ' oder deinem Fingerabdruck' : ''}. Zusätzlich werden alle Einträge <b>auf dem Gerät verschlüsselt</b>.</p>
      <p class="small"><b>Wichtig:</b> Vergisst du die PIN, kann niemand die Einträge auf diesem Gerät mehr öffnen. Dann hilft nur ein Backup.</p>
      ${fresh ? `<p class="tiny">Letztes Backup: ${ago(S.settings.lastExport)} ✓</p>` : '<p class="tiny" style="color:#c2453a">Dein letztes Backup ist älter als eine Woche oder fehlt. Am besten vorher eins erstellen.</p>'}
      <div class="sheet-acts col">
        ${fresh ? '' : '<button class="btn" data-a="backupThenLock">Erst Backup erstellen</button>'}
        <button class="btn ${fresh ? '' : 'ghost'}" data-a="lockPin">${fresh ? 'PIN festlegen' : 'Trotzdem weiter'}</button>
        <button class="link" data-a="sheetClose">Abbrechen</button>
      </div>`);
  },
  backupThenLock: () => { afterBackup = () => ACT.lockSetup(); ACT.backup(); },
  lockPin: () => padSheet('PIN festlegen', 'set1', async (pin) => { await enableLock(pin); afterEnable(); }),
  lockBioAdd: () => bioAdd(),
  lockBioRemove: (d, el) => arm(el, 'Tippe nochmal: entfernen?', async () => { LOCK.bio = null; try { await idbDel('devkey'); } catch (e) { /* ignore */ } await persistLock(); toast('Fingerabdruck entfernt'); render(); }),
  lockChange: () => padSheet('Aktuelle PIN', 'verify', () => padSheet('Neue PIN', 'set1', async (pin) => { await setPinWrap(pin); await persistLock(); closeSheet(); toast('PIN geändert'); render(); })),
  lockOff: () => sheet(`<h3>App-Sperre ausschalten?</h3>
    <p class="small">Danach öffnet sich die App ohne PIN, und deine Einträge liegen <b>unverschlüsselt</b> auf diesem Gerät. Ein gemerktes Backup-Passwort liegt dann lesbar auf dem Gerät.</p>
    <div class="sheet-acts col"><button class="btn danger" data-a="lockOffGo">Ausschalten</button><button class="link" data-a="sheetClose">Abbrechen</button></div>`),
  lockOffGo: () => padSheet('PIN zum Ausschalten', 'verify', async () => { await disableLock(); closeSheet(); toast('App-Sperre aus, Einträge unverschlüsselt'); render(); }),
  lockTimeout: (d) => { LOCK.timeout = Number(d.v); persistLock(); render(); },
  lockNow: () => lockNow(),
  pk: (d) => padPress(d.v),
  pdel: () => { if (PAD && !PAD.busy) { PAD.buf = PAD.buf.slice(0, -1); drawPad(); } },
  pok: () => padSubmit(),
  bio: () => bioUnlock(),
  pinForgot: () => sheet(`<h3>PIN vergessen?</h3>
    <p class="small">Ohne PIN lassen sich die Einträge auf diesem Gerät nicht entschlüsseln. Du kannst die App zurücksetzen und danach dein letztes Backup laden: Mehr → Einstellungen → „Backup laden“.</p>
    <div class="sheet-acts col"><button class="btn danger" data-a="wipe">App zurücksetzen</button><button class="link" data-a="sheetClose">Abbrechen</button></div>`),
};
ACT.export = ACT.backup; // old button name

// ---------- backup / import helpers ----------
let BK = null, IMP = null, hasUndo = false, undoAt = 0, IDB_OK = true;
const UNDO_MS = 24 * 3600e3; // a forgotten undo button must not throw away weeks of entries
const undoOpen = () => hasUndo && undoAt && Date.now() - undoAt < UNDO_MS;
const fmtStamp = (ts) => `${fmtShort(dkey(new Date(ts)))} um ${fmtTime(ts)}`;
const undoUntilTxt = () => fmtStamp(undoAt + UNDO_MS);
async function dropUndo() { hasUndo = false; undoAt = 0; try { await idbDel('undo'); await idbDel('undoAt'); } catch (e) { /* ignore */ } }
// what the current state has that the older one does not (counted for the undo warning)
function lostSince(prev, cur) {
  const ids = (a, k) => new Set(a.map(k));
  const n = (a, b, k) => { const s = ids(b, k); return a.filter((x) => !s.has(k(x))).length; };
  const out = [];
  const wo = n(cur.workouts, prev.workouts, (x) => x.id || x.startedAt);
  const md = n(cur.meditations, prev.meditations, (x) => x.ts);
  const ch = n(cur.checks, prev.checks, (x) => x.ts);
  const tr = n(cur.triggers, prev.triggers, (x) => x.ts);
  const jr = Object.entries(cur.journal).filter(([d, j]) => !prev.journal[d] || (j.updated || 0) > (prev.journal[d].updated || 0)).length;
  const rv = Object.entries(cur.reviews).filter(([k, r]) => !prev.reviews[k] || (r.updated || 0) > (prev.reviews[k].updated || 0)).length;
  if (wo) out.push(`${wo} ${wo === 1 ? 'Training' : 'Trainings'}`);
  if (jr) out.push(`${jr} Tagebuch-${jr === 1 ? 'Tag' : 'Tage'}`);
  if (md) out.push(`${md} ${md === 1 ? 'Meditation' : 'Meditationen'}`);
  if (ch) out.push(`${ch} Anspannungs-${ch === 1 ? 'Wert' : 'Werte'}`);
  if (tr) out.push(`${tr} ${tr === 1 ? 'festgehaltener Moment' : 'festgehaltene Momente'}`);
  if (rv) out.push(`${rv} ${rv === 1 ? 'Rückblick' : 'Rückblicke'}`);
  return out;
}
async function buildBackup(pw) {
  sheet(`<h3>Backup wird erstellt …</h3><p class="small muted">${pw ? 'Verschlüsseln dauert einen Moment.' : ''}</p>`);
  try {
    const txt = await makeBackup(pw);
    const name = `staerke-backup-${today()}${pw ? '' : '-unverschluesselt'}.txt`;
    BK = { file: new File([txt], name, { type: 'text/plain' }) };
    const canShare = !!(navigator.canShare && navigator.canShare({ files: [BK.file] }));
    sheet(`<h3>Backup bereit</h3>
      <p class="small">${countTxt(countOf(S))} · ${Math.max(1, Math.round(txt.length / 1024))} KB · ${pw ? 'verschlüsselt' : '<b>unverschlüsselt</b>'}</p>
      <p class="tiny">Am sichersten: in Google Drive speichern. So überlebt es auch einen Handy-Verlust.</p>
      ${pw && pw === savedPw() && (!isDay(S.settings.pwSeen) || diffDays(S.settings.pwSeen, today()) >= 30) ? `<div class="card soft" style="margin:8px 0"><p class="tiny" style="margin:0">Weißt du dein Backup-Passwort noch? Ohne es lässt sich dieses Backup auf einem neuen Handy nicht öffnen.</p><button class="link" data-a="pwReveal">Passwort zeigen</button><p class="small" id="pwrev" style="margin:0"></p></div>` : ''}
      <div class="sheet-acts col">
        ${canShare ? '<button class="btn" data-a="shareBackup">Teilen, z. B. in Google Drive</button>' : ''}
        <button class="btn ${canShare ? 'ghost' : ''}" data-a="downloadBackup">Als Datei speichern</button>
        <button class="link" data-a="sheetClose">Schließen</button>
      </div>`);
  } catch (e) {
    sheet(`<h3>Backup fehlgeschlagen</h3><p class="small">${esc(e && e.message)}</p><div class="sheet-acts"><button class="btn" data-a="sheetClose">OK</button></div>`);
  }
}
let afterBackup = null;
function backupDone(msg) {
  if (!S) return; // locked meanwhile
  S.settings.lastExport = today(); save();
  closeSheet(); toast(msg || 'Backup erstellt'); render();
  if (afterBackup) { const f = afterBackup; afterBackup = null; setTimeout(f, 400); }
}
function readImport(file) {
  file.text().then((txt) => {
    const f = parse(txt);
    if (!f) throw new Error('bad');
    IMP = { file: f };
    if (f.format === 'staerke-backup' && f.enc) {
      sheet(`<h3>Backup öffnen</h3><p class="small muted">Erstellt am ${esc(new Date(f.created).toLocaleDateString('de-DE'))}. Gib das Backup-Passwort ein.</p>
        <label class="f" for="ipw">Passwort</label><input type="password" id="ipw" class="pw" autocapitalize="none" autocorrect="off" spellcheck="false" autocomplete="current-password"><label class="pwshow"><input type="checkbox" data-f="pwShow"> Passwort anzeigen</label>
        <p class="tiny" id="ipwerr" style="color:#c2453a"></p>
        <div class="sheet-acts"><button class="btn ghost" data-a="sheetClose">Abbrechen</button><button class="btn" data-a="impPw">Öffnen</button></div>`);
      return;
    }
    const st = f.format === 'staerke-backup' ? f.state : f; // plain v2 backup, or a v1 .json export
    showImport(st);
  }).catch(() => toast('Diese Datei ist kein Backup der App'));
}
function showImport(st) {
  if (!isObj(st) || !isObj(st.settings)) { closeSheet(); toast('Diese Datei ist kein Backup der App'); return; }
  st = normalize(st); // checks every entry; malformed ones are dropped
  IMP.state = st;
  const made = IMP.file.created ? new Date(IMP.file.created) : null;
  const created = made && !isNaN(made) ? made.toLocaleDateString('de-DE') : 'unbekannt';
  const age = made && !isNaN(made) ? diffDays(dkey(made), today()) : null;
  const newer = made && !isNaN(made) && newestEntry(S) > made.getTime();
  const warn = newer
    ? `<p class="small" style="color:#c2453a"><b>Achtung:</b> Dieses Backup ist ${age > 0 ? `${age} ${age === 1 ? 'Tag' : 'Tage'} alt` : 'älter als deine letzten Einträge'}. Auf diesem Gerät gibt es neuere Einträge. Nimm <b>Zusammenführen</b>, nicht Ersetzen.</p>`
    : age >= 3 ? `<p class="tiny">Das Backup ist ${age} Tage alt.</p>` : '';
  sheet(`<h3>Backup gefunden</h3>
    <div class="kv"><div><span>Im Backup (${esc(created)})</span><b>${countTxt(countOf(st))}</b></div><div><span>Auf diesem Gerät</span><b>${countTxt(countOf(S))}</b></div></div>
    ${warn}
    <p class="tiny mt"><b>Zusammenführen</b> behält alles von beiden Seiten. Wurde derselbe Text auf beiden Geräten verschieden geschrieben, bleiben beide Fassungen stehen. <b>Ersetzen</b> verwirft, was jetzt auf dem Gerät ist. ${IDB_OK ? 'Beides lässt sich danach 24 Stunden lang in den Einstellungen rückgängig machen.' : 'Rückgängig machen ist in diesem Browser nicht möglich.'}</p>
    <div class="sheet-acts col"><button class="btn" data-a="impMerge">Zusammenführen</button><button class="btn ghost" data-a="impReplace">Komplett ersetzen</button><button class="link" data-a="sheetClose">Abbrechen</button></div>`);
}
async function applyImport(next, msg) {
  try { await idbSet('undo', await encStore(JSON.stringify(S), Date.now())); undoAt = Date.now(); await idbSet('undoAt', undoAt); hasUndo = true; } catch (e) { hasUndo = false; }
  // the imported file itself is a backup: count its date as the last backup
  const made = IMP && IMP.file && IMP.file.created ? dkey(new Date(IMP.file.created)) : null;
  if (made && (!next.settings.lastExport || made > next.settings.lastExport)) next.settings.lastExport = made;
  const wasEnc = !!(IMP && IMP.file && IMP.file.enc);
  S = next; save(); IMP = null; closeSheet(); toast(`${msg}: ${countTxt(countOf(S))}`); render();
  // the backup was protected, the entries on this device now are not: offer the lock
  if (wasEnc && !LOCK) {
    sheet(`<h3>${esc(msg)} ✓</h3><p class="small">${countTxt(countOf(S))}.</p>
      <p class="small">Dein Backup war verschlüsselt, auf diesem Gerät liegen die Einträge aber gerade <b>unverschlüsselt</b>. Mit der App-Sperre werden sie auch hier verschlüsselt.</p>
      <div class="sheet-acts col"><button class="btn" data-a="lockSetup">App-Sperre einrichten</button><button class="link" data-a="sheetClose">Später</button></div>`);
  }
}
function sheet(html) {
  const el = $('#sheet');
  el.innerHTML = `<div class="sheet-bg" data-a="sheetClose"></div><div class="sheet-card" role="dialog" aria-modal="true">${html}</div>`;
  el.hidden = false;
  const inp = el.querySelector('input[type=password]'); if (inp) setTimeout(() => inp.focus(), 60);
}
function closeSheet() { const el = $('#sheet'); el.hidden = true; el.innerHTML = ''; if (PAD && PAD.inSheet) PAD = null; }

async function wipeAll() {
  try {
    localStorage.removeItem(KEY); localStorage.removeItem(LOCK_KEY); localStorage.removeItem(FAIL_KEY); localStorage.removeItem(PW_KEY);
    await idbDel('state'); await idbDel('undo'); await idbDel('undoAt'); await idbDel('lock'); await idbDel('devkey');
  } catch (e) { /* ignore */ }
  audFinish(false); closeViewer();
  await mediaWipe();
  LOCK = null; DK = null; LOCKED = false; PAD = null; hasUndo = false; undoAt = 0;
  S = normalize(null); save(); closeSheet(); toast('Gelöscht'); go('heute');
}

// ---------- app lock ----------
const PIN_ITER = 600000;
const FAIL_KEY = 'sv-lock-fail';
const PRF_SALT = te('staerke-prf-v1');
let BIO_AVAIL = false;
let PAD = null;      // { mode: 'unlock'|'verify'|'set1'|'set2', buf, first, onOk, busy, msg, inSheet }
let hiddenAt = 0;
let dialogUntil = 0; // share sheet / file picker open: no auto-lock until then
let bioTried = false;

async function wrapDK(kek) {
  const raw = await crypto.subtle.exportKey('raw', DK);
  const iv = rnd(12);
  return { iv: b64(iv), data: b64(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, kek, raw)) };
}
async function unwrapDK(kek, w) {
  const raw = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(w.iv) }, kek, unb64(w.data));
  return crypto.subtle.importKey('raw', raw, { name: 'AES-GCM' }, true, ['encrypt', 'decrypt']);
}
async function persistLock() {
  try { await idbSet('lock', LOCK); } catch (e) { /* ignore */ }
  try { localStorage.setItem(LOCK_KEY, JSON.stringify(LOCK)); } catch (e) { /* ignore */ }
}
async function setPinWrap(pin) {
  const salt = rnd(16);
  const kek = await deriveKey(pin, salt, PIN_ITER);
  Object.assign(LOCK, { pinLen: pin.length, pinSalt: b64(salt), pinIter: PIN_ITER, pinWrap: await wrapDK(kek) });
}
async function enableLock(pin) {
  DK = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  LOCK = { v: 1, timeout: 5, bio: null };
  await setPinWrap(pin);
  // move the remembered backup password into the encrypted state
  const pw = (() => { try { return localStorage.getItem(PW_KEY); } catch (e) { return null; } })();
  if (pw) { S._bpw = pw; try { localStorage.removeItem(PW_KEY); } catch (e) { /* ignore */ } }
  if (hasUndo) { try { await idbSet('undo', await encStore(await idbGet('undo'), Date.now())); } catch (e) { await dropUndo(); } } // encrypt the snapshot too
  await persistLock();
  await save();
  try { await mediaRecrypt(true); } catch (e) { toast('Bilder konnten nicht verschlüsselt werden'); }
}
function afterEnable() {
  if (BIO_AVAIL) {
    sheet(`<h3>App-Sperre ist an ✓</h3><p class="small">Auch mit Fingerabdruck entsperren? Das geht schneller als die PIN. Die PIN bleibt als Ersatz.</p>
      <div class="sheet-acts col"><button class="btn" data-a="lockBioAdd">Fingerabdruck einrichten</button><button class="link" data-a="sheetClose">Nur PIN</button></div>`);
  } else { closeSheet(); toast('App-Sperre ist an'); }
  render();
}
async function disableLock() {
  let undo = null;
  if (hasUndo) { try { undo = await decStore(await idbGet('undo')); } catch (e) { undo = null; } }
  LOCK = null;
  try { await idbDel('lock'); await idbDel('devkey'); localStorage.removeItem(LOCK_KEY); } catch (e) { /* ignore */ }
  if (undo) { try { await idbSet('undo', JSON.stringify(undo)); } catch (e) { await dropUndo(); } } else if (hasUndo) await dropUndo();
  // the remembered backup password goes back to where it lives without the lock
  if (S._bpw) { try { localStorage.setItem(PW_KEY, S._bpw); } catch (e) { /* ignore */ } delete S._bpw; }
  await save(); // writes the state unencrypted again
  try { await mediaRecrypt(false); } catch (e) { /* pictures stay as they are */ }
  DK = null;
}
async function lockNow() {
  if (!LOCK || LOCKED) return;
  audFinish(false); closeViewer();
  await save();
  mediaForget();
  S = null; DK = null; LOCKED = true; bioTried = false;
  REST = null; tickRest(); closeSheet();
  render();
}
async function finishUnlock(dk) {
  DK = dk;
  const { raw } = await readRaw();
  S = normalize(await decStore(raw));
  LOCKED = false; PAD = null;
  try { localStorage.removeItem(FAIL_KEY); } catch (e) { /* ignore */ }
  medResume(); audRecover();
  await mediaLoad();
  render();
}

// brute-force brake: after 5 wrong PINs wait 30 s, doubling up to 15 min
function fails() { try { return JSON.parse(localStorage.getItem(FAIL_KEY)) || { n: 0, until: 0 }; } catch (e) { return { n: 0, until: 0 }; } }
function registerFail() {
  const f = fails(); f.n++;
  if (f.n >= 5) f.until = Date.now() + Math.min(15 * 60e3, 30e3 * 2 ** (f.n - 5));
  try { localStorage.setItem(FAIL_KEY, JSON.stringify(f)); } catch (e) { /* ignore */ }
}
function waitLeft() { return Math.max(0, Math.ceil((fails().until - Date.now()) / 1000)); }
let brakeIv = null;
function brakeTick() {
  clearInterval(brakeIv);
  brakeIv = setInterval(() => {
    if (!PAD || PAD.busy) { clearInterval(brakeIv); return; }
    const w = waitLeft();
    setPadMsg(w ? `Zu viele Versuche. Warte ${w} s.` : 'PIN eingeben');
    if (!w) clearInterval(brakeIv);
  }, 1000);
}

// --- PIN pad ---
function padHTML() {
  const p = PAD, len = p.mode === 'unlock' || p.mode === 'verify' ? LOCK.pinLen : Math.max(4, p.buf.length);
  const dots = Array.from({ length: len }, (_, i) => `<i class="${i < p.buf.length ? 'on' : ''}"></i>`).join('');
  const left = p.mode === 'unlock' && LOCK.bio ? '<button class="pk fp" data-a="bio" aria-label="Mit Fingerabdruck entsperren"><svg viewBox="0 0 24 24"><path d="M12 11v3m-3.5-3.5a3.5 3.5 0 0 1 7 0V14a7 7 0 0 1-1 3.6M6 10.5a6 6 0 0 1 12 0v2M8.5 14v.5a8 8 0 0 0 1.4 4.5M12 17.5v2"/></svg></button>' : '<span></span>';
  return `<div class="pin-dots">${dots}</div><p class="pin-msg" id="pinmsg">${esc(p.msg || '')}</p>
    <div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => `<button class="pk" data-a="pk" data-v="${n}">${n}</button>`).join('')}
      ${left}<button class="pk" data-a="pk" data-v="0">0</button><button class="pk del" data-a="pdel" aria-label="Löschen">⌫</button></div>
    ${p.mode === 'set1' || p.mode === 'set2' ? `<button class="btn block mt" data-a="pok" ${p.buf.length < 4 ? 'disabled' : ''}>${p.mode === 'set1' ? 'Weiter' : 'Bestätigen'}</button>` : ''}`;
}
function drawPad() { const el = $('#padwrap'); if (el && PAD) el.innerHTML = padHTML(); }
function setPadMsg(m) { if (PAD) PAD.msg = m; const el = $('#pinmsg'); if (el) el.textContent = m; }
function padSheet(title, mode, onOk) {
  PAD = { mode, buf: '', first: '', onOk, busy: false, inSheet: true, msg: mode === 'set1' ? '4 bis 8 Ziffern, 6 sind sicherer' : '' };
  sheet(`<h3 class="center">${title}</h3><div id="padwrap" class="padwrap"></div><button class="link" data-a="sheetClose" style="width:100%;justify-content:center">Abbrechen</button>`);
  drawPad();
}
function padPress(v) {
  const p = PAD; if (!p || p.busy) return;
  if ((p.mode === 'unlock' || p.mode === 'verify') && waitLeft()) { setPadMsg(`Zu viele Versuche. Warte ${waitLeft()} s.`); return; }
  if (p.buf.length >= 8) return;
  p.buf += v; buzz(8);
  if (p.mode === 'set1' || p.mode === 'set2') p.msg = p.mode === 'set1' ? '4 bis 8 Ziffern, 6 sind sicherer' : 'Zur Bestätigung noch einmal';
  drawPad();
  if ((p.mode === 'unlock' || p.mode === 'verify') && p.buf.length === LOCK.pinLen) padSubmit();
}
async function padSubmit() {
  const p = PAD; if (!p || p.busy) return;
  if (p.mode === 'set1') {
    if (p.buf.length < 4) { setPadMsg('Mindestens 4 Ziffern'); return; }
    p.first = p.buf; p.buf = ''; p.mode = 'set2'; p.msg = 'Zur Bestätigung noch einmal'; drawPad(); return;
  }
  if (p.mode === 'set2') {
    if (p.buf !== p.first) { p.mode = 'set1'; p.buf = ''; p.first = ''; p.msg = 'Stimmt nicht überein. Bitte neu eingeben.'; buzz([60, 40, 60]); drawPad(); return; }
    p.busy = true; setPadMsg('Speichere …');
    try { await p.onOk(p.buf); } catch (e) { p.busy = false; setPadMsg('Fehlgeschlagen: ' + (e && e.message)); }
    return;
  }
  // unlock / verify
  p.busy = true; setPadMsg('Prüfe …');
  try {
    const kek = await deriveKey(p.buf, unb64(LOCK.pinSalt), LOCK.pinIter);
    const dk = await unwrapDK(kek, LOCK.pinWrap);
    try { localStorage.removeItem(FAIL_KEY); } catch (e) { /* ignore */ }
    if (p.mode === 'unlock') await finishUnlock(dk);
    else { p.busy = false; await p.onOk(dk); }
  } catch (e) {
    registerFail(); buzz([60, 40, 60]);
    p.busy = false; p.buf = '';
    p.msg = waitLeft() ? `Falsche PIN. Warte ${waitLeft()} s.` : `Falsche PIN${fails().n >= 3 ? ` (${fails().n}. Versuch)` : ''}`;
    drawPad();
    if (waitLeft()) brakeTick();
  }
}

// --- fingerprint (WebAuthn, platform authenticator with user verification) ---
async function bioGet(credId) {
  const a = await navigator.credentials.get({ publicKey: {
    challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: unb64(credId) }],
    userVerification: 'required', timeout: 60000, extensions: { prf: { eval: { first: PRF_SALT } } },
  } });
  const ext = a.getClientExtensionResults ? a.getClientExtensionResults() : {};
  return { prf: ext.prf && ext.prf.results && ext.prf.results.first };
}
async function prfKEK(buf) {
  const base = await crypto.subtle.importKey('raw', buf, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(16), info: te('staerke-dk-wrap') }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function bioAdd() {
  sheet('<h3>Fingerabdruck einrichten</h3><p class="small muted">Bestätige gleich mit deinem Fingerabdruck. Je nach Handy wirst du zweimal gefragt.</p>');
  try {
    const cred = await navigator.credentials.create({ publicKey: {
      challenge: rnd(32), rp: { name: 'Stärke & Verbindung' },
      user: { id: rnd(16), name: 'Stärke & Verbindung', displayName: 'Stärke & Verbindung' },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60000, extensions: { prf: { eval: { first: PRF_SALT } } },
    } });
    const credId = b64(cred.rawId);
    const ext = cred.getClientExtensionResults ? cred.getClientExtensionResults() : {};
    let prf = ext.prf && ext.prf.results && ext.prf.results.first;
    if (!prf && ext.prf && ext.prf.enabled) { try { prf = (await bioGet(credId)).prf; } catch (e) { /* fall back below */ } }
    let mode, kek;
    if (prf) { mode = 'prf'; kek = await prfKEK(prf); } // key comes from the authenticator itself
    else { // fallback: a non-extractable device key, released only after a successful fingerprint check
      mode = 'device';
      kek = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      await idbSet('devkey', kek);
    }
    LOCK.bio = { credId, mode, wrap: await wrapDK(kek) };
    await persistLock();
    closeSheet(); toast('Fingerabdruck eingerichtet'); render();
  } catch (e) {
    sheet(`<h3>Hat nicht geklappt</h3><p class="small">${e && e.name === 'NotAllowedError' ? 'Abgebrochen oder abgelehnt.' : esc((e && e.message) || 'Unbekannter Fehler')}</p><p class="tiny">Die PIN funktioniert weiterhin.</p>
      <div class="sheet-acts"><button class="btn ghost" data-a="sheetClose">Schließen</button><button class="btn" data-a="lockBioAdd">Nochmal</button></div>`);
  }
}
async function bioUnlock() {
  if (!LOCK || !LOCK.bio || !PAD || PAD.busy) return;
  PAD.busy = true; setPadMsg('Fingerabdruck …');
  try {
    const r = await bioGet(LOCK.bio.credId);
    let kek;
    if (LOCK.bio.mode === 'prf') { if (!r.prf) throw new Error('prf'); kek = await prfKEK(r.prf); }
    else { kek = await idbGet('devkey'); if (!kek) throw new Error('nokey'); }
    const dk = await unwrapDK(kek, LOCK.bio.wrap);
    PAD.busy = false;
    await finishUnlock(dk);
  } catch (e) {
    if (PAD) PAD.busy = false;
    setPadMsg(e && e.name === 'NotAllowedError' ? 'Abgebrochen. PIN eingeben oder Fingerabdruck antippen.' : 'Fingerabdruck hat nicht geklappt. Bitte PIN nutzen.');
  }
}
function vLock() {
  if (!PAD || PAD.inSheet) { PAD = { mode: 'unlock', buf: '', busy: false, msg: waitLeft() ? `Zu viele Versuche. Warte ${waitLeft()} s.` : '' }; if (waitLeft()) brakeTick(); }
  return `<div class="night lock"><div class="night-in">
    <div class="lock-top"><img src="icon.svg" alt="" class="lock-icon"><h1>Gesperrt</h1><p class="muted small">PIN eingeben${LOCK.bio ? ' oder Fingerabdruck' : ''}</p></div>
    <div id="padwrap" class="padwrap">${padHTML()}</div>
    <button class="link" data-a="pinForgot" style="justify-content:center">PIN vergessen?</button>
  </div></div>`;
}
const lockTimeoutMs = () => { const m = LOCK ? LOCK.timeout : 5; return (S && S.active ? Math.max(m, 30) : m) * 60e3; };
const RAPID = new Set(['pk', 'pdel', 'adj', 'restAdd', 'vwStep', 'musNext', 'musPrev']); // buttons people tap quickly on purpose
let lastTap = { k: '', t: 0 };
document.addEventListener('click', (e) => {
  if (e.target.closest('label[for=imp], label.file-btn')) dialogUntil = Date.now() + 10 * 60e3; // file picker opens
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const fn = ACT[el.dataset.a];
  if (!fn) return;
  e.preventDefault();
  const k = [el.dataset.a, el.dataset.v, el.dataset.i, el.dataset.k].join('|'), now = Date.now();
  const dbl = !RAPID.has(el.dataset.a) && lastTap.k === k && now - lastTap.t < 400;
  lastTap = { k, t: now };
  if (!dbl) fn(el.dataset, el);
});

// ---------- inputs ----------
const FIELD = {
  setval: (v, d) => { const A = S.active, s = A.sets[A.exIds[A.idx]][Number(d.i)]; s[d.k] = toVal(v); woAct(); saveSoon(); },
  weSet: (v, d) => { const w = findWo(d.w); if (!w || !w.sets[d.x] || !w.sets[d.x][Number(d.i)]) return; w.sets[d.x][Number(d.i)][d.k] = toVal(v); w.edited = Date.now(); saveSoon(); },
  exeName: (v) => { if (EXE) EXE.name = v; },
  exeInc: (v) => { if (EXE) EXE.inc = v; },
  exeRest: (v) => { if (EXE) EXE.rest = v; },
  exeCues: (v) => { if (EXE) EXE.cues = v; },
  weTime: (v, d) => {
    const w = findWo(d.w); if (!w || !/^\d\d:\d\d$/.test(v)) return;
    const [f, t] = woSpan(w), from = tsAt(w.date, v);
    w.startedAt = w.gymFrom = from; w.endedAt = w.gymTo = from + (t - f); w.edited = Date.now();
    S.workouts.sort((p, q) => p.startedAt - q.startedAt); saveSoon();
  },
  weMin: (v, d) => {
    const w = findWo(d.w), n = Math.round(Number(v)); if (!w || !(n >= 1 && n <= 300)) return;
    const [f] = woSpan(w); w.gymFrom = f; w.gymTo = w.endedAt = f + n * 6e4; if (!Number.isFinite(w.startedAt) || w.startedAt > f) w.startedAt = f; w.edited = Date.now(); saveSoon();
  },
  pastTime: (v) => { if (S.active && /^\d\d:\d\d$/.test(v)) { S.active.pastTime = v; saveSoon(); } },
  pastMin: (v) => { const n = Math.round(Number(v)); if (S.active && n >= 5 && n <= 300) { S.active.pastMin = n; saveSoon(); } },
  nqTime: (v) => { if (NQ) NQ.time = v; },
  nqMin: (v) => { if (NQ) NQ.min = v; },
  nqNote: (v) => { if (NQ) NQ.note = v; },
  nmMin: (v) => { if (NM) NM.min = v; },
  nmTime: (v) => { if (NM) NM.time = v; },
  ncTime: (v) => { if (NC) NC.time = v; },
  peName: (v) => { const p = S.customPlans[PE]; if (p) { p.name = v.trim().slice(0, 60) || 'Eigener Plan'; saveSoon(); } },
  peDay: (v, d) => {
    const p = S.customPlans[PE], day = peDayOf(d.i), n = v.trim().slice(0, 40);
    if (!p || !day || !n || p.days.some((x) => x !== day && x.name === n)) return;
    if (S.active && S.active.plan === p.id && S.active.day === day.name) S.active.day = n;
    day.name = n; saveSoon();
  },
  peEx: (v, d) => {
    const day = peDayOf(d.i), e = day && day.ex[Number(d.j)], n = Math.round(Number(v));
    if (!e || !Number.isFinite(n) || n < 1) return;
    e[d.k] = n;
    if (EX[e.id].kind === 'cardio' && d.k === 'lo') e.hi = n;
    day.ex[Number(d.j)] = cleanTg(e); saveSoon();
  },
  weNote: (v, d) => { const w = findWo(d.w); if (!w) return; w.note = v; w.edited = Date.now(); saveSoon(); },
  woNote: (v) => { S.active.note = v; saveSoon(); },
  j: (v, d) => { const j = jEntry(); j[d.k] = v; touch(j, d.k); saveSoon(); },
  jMore: (v, d) => { const j = jEntry(), i = Number(d.i); j.more = Array.isArray(j.more) ? j.more : []; if (!j.more[i]) return; j.more[i][d.k === 'm' ? 'm' : 'p'] = v; touch(j, 'more'); saveSoon(); },
  jAlt: (v, d) => { const j = jEntry(); j.alt = j.alt || ['', '', '']; j.alt[Number(d.i)] = v; touch(j, 'alt'); saveSoon(); },
  rv: (v, d) => { const wk = reviewWeek(); S.reviews[wk] = S.reviews[wk] || {}; S.reviews[wk][d.k] = v; touch(S.reviews[wk], d.k); saveSoon(); },
  lesQ: (v) => { lesQuery = v.slice(0, 80); lesShow = 60; $('#leslist').innerHTML = lesList(); },
  gemQ: (v) => { gemQuery = v; const list = gems().filter((g) => !v || (g.person + ' ' + (g.meaning || '')).toLowerCase().includes(v.toLowerCase())); $('#gemlist').innerHTML = gemList(list); },
  time: (v, d) => { if (v) { S.settings.times[d.k] = v; changed(); save(); const a = document.querySelector(`[data-cal="${d.k}"]`); const r = REMS.find((x) => x.k === d.k); if (a && r) a.href = calUrl(r); } },
  jPick: (v) => { if (isDay(v) && v <= today() && v !== jDate) { jDate = v; jStep = 0; render(); } },
  start: (v) => { if (isDay(v)) { S.settings.start = v; changed(); save(); } },
  imgCap: (v, d) => { const m = mediaMeta(d.i); if (m) { m.cap = v.slice(0, 140); idxSoon(); } },
  musSeek: (v) => { if (!MUS) return; const n = Number(v); if (Number.isFinite(n)) { MUS.el.currentTime = n; const t = $('#musTime'), d = musDur(); if (t) t.textContent = d ? `${hms(n)} / ${hms(d)}` : hms(n); } },
  musName: (v, d) => { const m = mediaMeta(d.i); if (m) { m.name = v.slice(0, 80) || 'Titel'; idxSoon(); musUI(); } },
  audName: (v, d) => { const m = mediaMeta(d.i); if (m) { m.name = v.slice(0, 80) || 'Audio'; idxSoon(); } },
  nxName: (v) => { NX.name = v; },
  audTheme: (v, d) => { const m = mediaMeta(d.i); if (m) { m.theme = MODES[v] ? v : ''; idxSoon(); } },
  planTxt: (v) => { PLANDRAFT = v.slice(0, 20000); },
};
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-f]');
  if (el && FIELD[el.dataset.f] && el.type !== 'file') FIELD[el.dataset.f](el.value, el.dataset);
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset && el.dataset.f === 'import') { dialogUntil = 0; if (el.files && el.files[0]) { readImport(el.files[0]); el.value = ''; } }
  if (el.dataset && el.dataset.f === 'pwShow') document.querySelectorAll('#sheet .pw').forEach((i) => { i.type = el.checked ? 'text' : 'password'; });
  if (el.dataset && el.dataset.f === 'encToggle') { S.settings.encBackup = el.checked; save(); render(); }
  if (el.dataset && el.dataset.f === 'start') render();
  if (el.dataset && (el.dataset.f === 'imgUp' || el.dataset.f === 'audUp' || el.dataset.f === 'musUp')) {
    dialogUntil = 0;
    const files = el.files ? [...el.files] : [];
    el.value = '';
    if (el.dataset.f === 'imgUp') addImages(files); else if (el.dataset.f === 'musUp') addMusic(files); else addAudio(files[0], el.dataset.t);
  }
  if (el.dataset && el.dataset.f === 'planUp') {
    dialogUntil = 0;
    const f = el.files && el.files[0];
    el.value = '';
    if (f && f.size > 200e3) toast('Die Datei ist zu groß für einen Plan');
    else if (f) f.text().then((t) => { PLANDRAFT = t.slice(0, 20000); const ta = $('#plantxt'); if (ta) ta.value = PLANDRAFT; ACT.planCheck(); }).catch(() => toast('Datei ließ sich nicht lesen'));
  }
});
document.addEventListener('cancel', (e) => { if (e.target && e.target.type === 'file') dialogUntil = 0; }, true);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.id === 'ipw') ACT.impPw();
  if (e.key === 'Enter' && e.target.id === 'pw2') ACT.pwSet();
  if (VW) { if (e.key === 'Escape') closeViewer(); else if (e.key === 'ArrowRight') vwGo(1); else if (e.key === 'ArrowLeft') vwGo(-1); return; }
  if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet();
  if (e.key === 'Enter' && e.target.id === 'nxn') ACT.nxAdd();
  if (PAD && !(e.target.matches && e.target.matches('input, textarea'))) {
    if (/^[0-9]$/.test(e.key)) { e.preventDefault(); padPress(e.key); }
    else if (e.key === 'Backspace') { e.preventDefault(); ACT.pdel(); }
    else if (e.key === 'Enter') { e.preventDefault(); padSubmit(); }
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    // auto-lock after the chosen time in the background (never during a running meditation)
    const inDialog = Date.now() < dialogUntil;
    if (LOCK && !LOCKED && hiddenAt && !MED && !AUD && !inDialog && Date.now() - hiddenAt >= lockTimeoutMs()) { hiddenAt = 0; lockNow(); return; }
    if (hiddenAt && Date.now() - hiddenAt > 5 * 60e3) { motivPick = null; quotePick = null; } // a new picture and saying when you come back later
    hiddenAt = 0;
    if (MED && !MED.paused) { keepAwake(true); medTick(); }
    if (route === 'heute' || LOCKED) render();
  } else { hiddenAt = Date.now(); save(); }
});

// a new day while the app stays open: refresh the screens that depend on the date
let dayNow = today();
setInterval(() => {
  if (today() === dayNow || !S) return;
  dayNow = today();
  if (route === 'heute' || route === 'training' || route === 'meditation') render();
}, 30e3);

// ---------- boot ----------
(async () => {
  try { BIO_AVAIL = !!(window.PublicKeyCredential && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()); } catch (e) { BIO_AVAIL = false; }
  await load();
  medResume();
  if (S) { audRecover(); await mediaLoad(); }
  try {
    hasUndo = !!(await idbGet('undo')); undoAt = Number(await idbGet('undoAt')) || 0;
    if (hasUndo && !undoOpen()) await dropUndo();
  } catch (e) { IDB_OK = false; hasUndo = false; }
  render();
})();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // a new version took over: offer a reload instead of forcing one (could be mid-workout)
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    const t = $('#toast');
    t.innerHTML = 'Neue Version bereit <button data-a="reload">Neu laden</button>';
    t.hidden = false; clearTimeout(toastT);
  });
}
}
