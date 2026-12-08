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
const mmss = (s) => `${Math.floor(s / 60)}:${pad(Math.floor(s % 60))}`;
const CHECK = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

// ---------- storage ----------
const DEF = () => ({
  v: 1,
  settings: {
    start: today(), trainDays: [1, 3, 5], medMin: 20, medMode: 'atem',
    times: { med: '07:00', train: '17:30', check: '13:00', journal: '21:00', review: '18:00' },
    lastExport: null,
  },
  workouts: [], active: null, meditations: [], journal: {}, checks: [], calm: [], triggers: [], reviews: {}, ladder: 1, welcomed: false,
});
let S;
function load() {
  const d = DEF();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (raw && typeof raw === 'object') {
      S = Object.assign(d, raw);
      S.settings = Object.assign(DEF().settings, raw.settings || {});
      S.settings.times = Object.assign(DEF().settings.times, (raw.settings || {}).times || {});
      return;
    }
  } catch (e) { /* fall through */ }
  S = d;
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Speichern fehlgeschlagen'); }
}
let saveT;
const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(save, 350); };
load();
if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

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
};
const RIR = { 1: '3–4', 2: '2–3', 3: '1–2' };
const weekNo = (d = today()) => Math.max(1, Math.floor(diffDays(S.settings.start, d) / 7) + 1);
const phaseOf = (w) => (w <= 4 ? 1 : w <= 12 ? 2 : 3);
const PHASE_NAME = { 1: 'Wiedereinstieg', 2: 'Aufbau', 3: 'Kraft' };
const dayList = (day, ph) => (day === 'A' ? [ph === 1 ? 'goblet' : 'squat', 'bench', 'row', 'rdl', 'deadbug'] : ['trapbar', 'ohp', 'latpull', 'lunge', 'farmer']);
const target = (id, ph) => { const [sets, lo, hi] = TARGETS[EX[id].kind][ph]; return { sets, lo, hi, rir: RIR[ph] }; };
const repUnit = (id) => EX[id].repUnit || 'Wdh.';
function nextDay() {
  const last = S.workouts[S.workouts.length - 1];
  return last ? (last.day === 'A' ? 'B' : 'A') : 'A';
}
function lastSets(id) {
  for (let i = S.workouts.length - 1; i >= 0; i--) {
    const s = S.workouts[i].sets[id];
    if (s && s.some((x) => x.done)) return { date: S.workouts[i].date, sets: s.filter((x) => x.done) };
  }
  return null;
}
function suggest(id, ph) {
  const ex = EX[id], t = target(id, ph), last = lastSets(id);
  if (!last) return { kg: null, reps: t.lo, note: 'Erstes Mal: leicht starten und das Gewicht herantasten.' };
  const kg = Math.max(...last.sets.map((s) => Number(s.kg) || 0));
  const reps = last.sets.map((s) => s.reps);
  const allTop = last.sets.length >= t.sets && last.sets.every((s) => Number(s.reps) >= t.hi);
  const lastTxt = ex.bw ? reps.join(' / ') : `${num(kg)} ${ex.unit} × ${reps.join(' / ')}`;
  if (allTop && !ex.bw) return { kg: kg + ex.inc, reps: t.lo, note: `Letztes Mal ${lastTxt}. Alle Sätze geschafft: <b>heute +${num(ex.inc)} kg</b>.` };
  if (allTop && ex.bw) return { kg: null, reps: t.hi, note: `Letztes Mal ${lastTxt}. Alles geschafft: langsamer ausführen oder +2 Wdh.` };
  return { kg: ex.bw ? null : kg, reps: Math.min(t.hi, Math.max(t.lo, Number(reps[0]) || t.lo)), note: `Letztes Mal ${lastTxt}.` };
}
function startWorkout(day, before) {
  const w = weekNo(), ph = phaseOf(w), ids = dayList(day, ph), sets = {}, notes = {};
  ids.forEach((id) => {
    const s = suggest(id, ph), t = target(id, ph);
    notes[id] = s.note;
    sets[id] = Array.from({ length: t.sets }, () => ({ kg: s.kg, reps: s.reps, done: false }));
  });
  S.active = { id: uid(), date: today(), day, week: w, phase: ph, exIds: ids, sets, notes, idx: 0, before, startedAt: Date.now() };
  save();
}

// ---------- router ----------
const ROUTES = ['heute', 'training', 'ruhe', 'tagebuch', 'mehr', 'meditation', 'rueckblick', 'schatz', 'verlauf', 'einstellungen', 'plan', 'moment'];
const TAB_OF = { heute: 'heute', training: 'training', ruhe: 'ruhe', tagebuch: 'tagebuch' };
let route = 'heute';
let observers = [];
function go(r) { if (location.hash !== '#' + r) location.hash = r; else render(); }
function render() {
  const h = (location.hash || '').replace('#', '');
  route = ROUTES.includes(h) ? h : 'heute';
  observers.forEach((o) => o.disconnect()); observers = [];
  if (route !== 'ruhe') stopBreath();
  document.body.classList.toggle('immersive', route === 'ruhe' || (route === 'meditation' && !!MED));
  document.querySelectorAll('.tabs a').forEach((a) => a.classList.toggle('on', a.dataset.tab === (TAB_OF[route] || 'mehr')));
  const v = VIEWS[route]();
  $('#view').innerHTML = v;
  if (AFTER[route]) AFTER[route]();
}
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

// ---------- shared bits ----------
function scaleChips(act, sel, extra = '') {
  return `<div class="scale">${Array.from({ length: 10 }, (_, i) => `<button class="chip ${sel === i + 1 ? 'on' : ''}" data-a="${act}" data-v="${i + 1}" ${extra}>${i + 1}</button>`).join('')}</div>`;
}
function checksIn(from, to) { return S.checks.filter((c) => { const d = dkey(new Date(c.ts)); return d >= from && d <= to; }); }
function gems() {
  return Object.entries(S.journal).filter(([, j]) => j.person && j.person.trim()).map(([d, j]) => ({ d, ...j })).sort((a, b) => (a.d < b.d ? 1 : -1));
}
function randomGem(exclude) {
  const g = gems().filter((x) => x.d !== exclude);
  return g.length ? g[Math.floor(Math.random() * g.length)] : null;
}
const gemHTML = (g) => `<div class="gem"><p>${esc(g.person)}</p>${g.meaning ? `<p class="muted small">${esc(g.meaning)}</p>` : ''}<p class="tiny">${fmtDate(g.d)}</p></div>`;
const openCalm = () => S.calm.filter((c) => !c.logged && Date.now() - c.ts < 48 * 3600e3).pop();

// ---------- HEUTE ----------
function vHeute() {
  const t = today(), now = new Date(), hr = now.getHours(), dow = now.getDay();
  const w = weekNo(), ph = phaseOf(w);
  const medDone = S.meditations.some((m) => m.date === t);
  const trainDone = S.workouts.some((x) => x.date === t);
  const trainDay = S.settings.trainDays.includes(dow);
  const j = S.journal[t];
  const jDone = j && j.person && j.person.trim();
  const wk = monday(t);
  const reviewDue = (dow === 0 && !S.reviews[wk]) || (dow === 1 && S.workouts.length + S.meditations.length > 0 && !S.reviews[addDays(wk, -7)]);
  const greet = hr < 11 ? 'Guten Morgen' : hr < 18 ? 'Hallo' : 'Guten Abend';
  const lastCheck = S.checks[S.checks.length - 1];
  const todayChecks = checksIn(t, t);
  const cards = [];
  const done = [];

  if (!S.welcomed) {
    cards.push(`<article class="card soft"><h3>Willkommen</h3><p class="small">Woche 1 beginnt heute. Hier siehst du jeden Tag nur das, was gerade dran ist. Richte als Erstes die Erinnerungen ein, dann meldet sich die App von selbst.</p>
      <div class="row wrap"><a class="btn" href="#einstellungen">Erinnerungen einrichten</a><button class="link" data-a="welcomed">Später</button></div></article>`);
  }
  const oc = openCalm();
  if (oc) cards.push(`<article class="card"><div class="card-when">Ruhe-Moment um ${fmtTime(oc.ts)}</div><h3>Kurz festhalten, was passiert ist?</h3><p class="small muted">Zwei Minuten, ohne Urteil. Daraus lernst du deine Muster kennen.</p><div class="row"><a class="btn" href="#moment">Festhalten</a><button class="link" data-a="calmSkip" data-ts="${oc.ts}">Nicht nötig</button></div></article>`);

  const medCard = `<article class="card ${hr < 12 ? 'hi' : ''}"><div class="card-when">Meditation</div><h3>${S.settings.medMin} Minuten Ruhe</h3><p class="small muted">${MODES[S.settings.medMode].name}. Setz dich hin, starte, Augen zu.</p><a class="btn ${hr < 12 ? 'light' : ''}" href="#meditation">Starten</a></article>`;
  const day = S.active ? S.active.day : nextDay();
  const trainCard = S.active
    ? `<article class="card hi"><div class="card-when">Training läuft</div><h3>Tag ${S.active.day} · Übung ${S.active.idx + 1} von ${S.active.exIds.length}</h3><a class="btn light" href="#training">Weiter</a></article>`
    : `<article class="card ${hr >= 12 && hr < 20 ? 'hi' : ''}"><div class="card-when">Training · Woche ${w}</div><h3>Tag ${day}: ${dayList(day, ph).map((id) => EX[id].name.split(' (')[0]).join(', ')}</h3><a class="btn ${hr >= 12 && hr < 20 ? 'light' : ''}" href="#training">Zum Training</a></article>`;
  const jCard = `<article class="card ${hr >= 18 ? 'hi' : ''}"><div class="card-when">Tagebuch</div><h3>3 Fragen, 3 Minuten</h3><p class="small muted">Ein Mensch heute · eine andere Erklärung · ein kleiner Kontakt</p><a class="btn ${hr >= 18 ? 'light' : ''}" href="#tagebuch">Schreiben</a></article>`;

  if (medDone) done.push('Meditation'); else if (hr < 12) cards.push(medCard);
  if (S.active) cards.push(trainCard);
  else if (trainDone) done.push('Training');
  else if (trainDay) cards.push(trainCard);
  if (!medDone && hr >= 12) cards.push(medCard);
  if (jDone) done.push('Tagebuch'); else cards.push(jCard);
  if (reviewDue) cards.push(`<article class="card"><div class="card-when">Sonntag</div><h3>Wochenrückblick</h3><p class="small muted">Die Zahlen sind schon ausgefüllt. Du beantwortest nur 3 Fragen.</p><a class="btn" href="#rueckblick">Öffnen</a></article>`);

  const hasData = S.workouts.length + Object.keys(S.journal).length > 3;
  const lastExp = S.settings.lastExport;
  if (hasData && (!lastExp || diffDays(lastExp, t) >= 14)) cards.push(`<article class="card soft"><h3>Backup fällig</h3><p class="small">Deine Einträge liegen nur auf diesem Handy. Einmal sichern dauert 5 Sekunden.</p><button class="btn" data-a="export">Backup speichern</button></article>`);

  const g = randomGem(t);
  return `
  <p class="muted small" style="margin:0">${fmtDate(t)} · Woche ${w} · Phase ${ph}</p>
  <h1>${greet}</h1>
  <div style="height:8px"></div>
  ${cards.join('')}
  <article class="card"><div class="row between"><h3>Anspannung gerade?</h3>${lastCheck ? `<span class="tiny">zuletzt ${lastCheck.level} · ${dkey(new Date(lastCheck.ts)) === t ? fmtTime(lastCheck.ts) : fmtShort(dkey(new Date(lastCheck.ts)))}</span>` : ''}</div>
    <p class="tiny" style="margin-bottom:10px">1 = völlig ruhig · 10 = kurz vorm Explodieren${todayChecks.length ? ` · heute ${todayChecks.length}× notiert` : ''}</p>
    ${scaleChips('check', null)}</article>
  ${done.length ? `<article class="card"><h3>Heute erledigt</h3><ul class="done-list">${done.map((d) => `<li>${CHECK}${d}</li>`).join('')}</ul></article>` : ''}
  ${g ? `<h2>Aus deiner Schatzkiste</h2>${gemHTML(g)}` : ''}`;
}

// ---------- TRAINING ----------
let preBefore = null;
let lastSummary = null;
let dayOverride = null;
function vTraining() {
  if (S.active) return S.active.finishing ? vFinish() : vWorkout();
  const w = weekNo(), ph = phaseOf(w), day = dayOverride || nextDay(), other = day === 'A' ? 'B' : 'A';
  const ids = dayList(day, ph);
  const recent = S.workouts.slice(-6).reverse();
  return `
  ${lastSummary ? `<article class="card soft"><h3>Gespeichert ✓</h3><p class="small" style="margin:0">${lastSummary}</p></article>` : ''}
  <p class="muted small" style="margin:0">Woche ${w} · Phase ${ph}: ${PHASE_NAME[ph]}</p>
  <h1>Tag ${day}</h1>
  <p class="lead small">${ph === 1 ? 'Technik vor Gewicht. Jeder Satz endet mit 3–4 Wiederholungen Reserve.' : ph === 2 ? 'Grundübungen schwerer, Hilfsübungen im Volumen. 2–3 Wiederholungen Reserve.' : 'Kraftphase: wenige, schwere Wiederholungen. Alle 6–8 Wochen eine leichte Woche.'}</p>
  <article class="card">
    ${ids.map((id) => { const t = target(id, ph); return `<div class="ex-row"><div class="th">${thumbSVG(id)}</div><div class="grow"><div class="nm">${EX[id].name}</div><div class="tiny">${t.sets} × ${t.lo}–${t.hi} ${repUnit(id)}</div></div></div>`; }).join('')}
  </article>
  <article class="card">
    <h3>Anspannung vorher</h3>
    <p class="tiny" style="margin-bottom:10px">Ein Tipp genügt. Nach dem Training fragt die App noch einmal.</p>
    ${scaleChips('pre', preBefore)}
    <button class="btn block mt" data-a="startWo" data-day="${day}">Training starten</button>
    <button class="link" data-a="swapDay" data-day="${other}">Stattdessen Tag ${other}</button>
  </article>
  <article class="card soft"><h3>Satz-Ritual</h3><p class="small" style="margin:0">Gleicher Aufbau · zwei tiefe Atemzüge · dein Stichwort · erst dann starten.</p></article>
  ${recent.length ? `<h2>Letzte Einheiten</h2><article class="card"><ul class="list">${recent.map((x) => `<li><div class="li"><div class="grow"><b>Tag ${x.day}</b> · ${fmtShort(x.date)}<div class="tiny">${Math.round((x.endedAt - x.startedAt) / 60000)} Min. · Anspannung ${x.before ?? '–'} → ${x.after ?? '–'}</div></div></div></li>`).join('')}</ul></article>` : ''}`;
}
function vWorkout() {
  const A = S.active, id = A.exIds[A.idx], ex = EX[id], t = target(id, A.phase), sets = A.sets[id];
  const last = A.idx === A.exIds.length - 1;
  const q = encodeURIComponent(ex.video);
  return `
  <div class="wo-top">
    <div class="dots">${A.exIds.map((x, i) => `<i class="${i === A.idx ? 'c' : A.sets[x].every((s) => s.done) ? 'd' : ''}"></i>`).join('')}</div>
    <span class="tiny">Tag ${A.day} · ${A.idx + 1}/${A.exIds.length}</span>
    <button class="link" data-a="abortWo">Abbrechen</button>
  </div>
  <div class="fig-card">${figureSVG(id)}<div class="fig-cap"><span>Start</span><span>Ende</span></div></div>
  <h1>${ex.name}</h1>
  <ul class="cues">${ex.cues.map((c) => `<li>${c}</li>`).join('')}</ul>
  <span class="target">${t.sets} × ${t.lo}–${t.hi} ${repUnit(id)} · ${t.rir} Reserve</span>
  <p class="hint">${A.notes[id] || ''}</p>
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
  </div>`;
}
function stepper(k, i, v, unit) {
  return `<div class="stp"><button data-a="adj" data-k="${k}" data-i="${i}" data-d="-1" aria-label="weniger">−</button>
    <label><input type="number" inputmode="decimal" step="any" value="${v ?? ''}" placeholder="–" data-f="setval" data-k="${k}" data-i="${i}" aria-label="${k === 'kg' ? 'Gewicht' : 'Wiederholungen'}"><small>${unit}</small></label>
    <button data-a="adj" data-k="${k}" data-i="${i}" data-d="1" aria-label="mehr">+</button></div>`;
}
function vFinish() {
  const A = S.active;
  const doneSets = A.exIds.reduce((n, id) => n + A.sets[id].filter((s) => s.done).length, 0);
  return `
  <h1>Geschafft</h1>
  <p class="lead">${doneSets} ${doneSets === 1 ? "Satz" : "Sätze"} in ${Math.max(1, Math.round((Date.now() - A.startedAt) / 60000))} Min.</p>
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
  clearInterval(startRest.iv);
  startRest.iv = setInterval(tickRest, 250);
  tickRest();
}
function tickRest() {
  const el = $('#rest');
  if (!REST) { el.hidden = true; clearInterval(startRest.iv); return; }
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
  atem: { name: 'Atem', text: 'Bequem sitzen, Augen zu. Spüre, wo der Atem am deutlichsten ist: Nase, Brust oder Bauch. Wandern die Gedanken ab, merkst du es und kehrst ohne Kommentar zurück. Das Zurückkehren ist die eigentliche Übung.' },
  metta: { name: 'Metta (Wohlwollen)', text: 'Vier Abschnitte, ein leiser Gong markiert den Wechsel: du selbst · ein Mensch, der dir guttut · ein neutraler Mensch (z. B. jemand aus dem Gym) · ein schwieriger Mensch. Still wiederholen: Mögest du sicher sein. Mögest du gesund sein. Mögest du in Ruhe leben. Es muss sich nicht warm anfühlen, die Absicht zählt.',
    segs: ['Du selbst', 'Ein Mensch, der dir guttut', 'Ein neutraler Mensch', 'Ein schwieriger Mensch'] },
  body: { name: 'Bodyscan', text: 'Wandere mit der Aufmerksamkeit langsam von den Füßen bis zum Kopf. Nichts verändern, nur wahrnehmen: Wärme, Druck, Anspannung. Bleib etwas länger bei Kiefer, Schultern und Bauch. Dort zeigt sich Wut zuerst.' },
};
let MED = null;
let medDoneInfo = null;
function vMeditation() {
  if (MED) return vMedRun();
  const st = S.settings, wk = monday(today());
  const weekMin = S.meditations.filter((m) => m.date >= wk).reduce((a, m) => a + m.min, 0);
  const weekDays = new Set(S.meditations.filter((m) => m.date >= wk).map((m) => m.date)).size;
  return `
  ${medDoneInfo ? `<article class="card soft"><h3>${medDoneInfo} Minuten ✓</h3><p class="small">Wie angespannt bist du jetzt?</p>${scaleChips('medAfter', null)}</article>` : ''}
  <h1>Meditation</h1>
  <p class="lead small">Diese Woche: ${weekMin} Min. an ${weekDays} ${weekDays === 1 ? 'Tag' : 'Tagen'}</p>
  <h3>Dauer</h3>
  <div class="chips" style="margin:8px 0 18px">${[5, 10, 15, 20].map((m) => `<button class="chip ${st.medMin === m ? 'on' : ''}" data-a="medMin" data-v="${m}">${m} Min.</button>`).join('')}</div>
  <h3 style="margin-bottom:8px">Art</h3>
  ${Object.entries(MODES).map(([k, m]) => `<button class="mode ${st.medMode === k ? 'on' : ''}" data-a="medMode" data-v="${k}"><b>${m.name}</b>${st.medMode === k ? `<p>${m.text}</p>` : ''}</button>`).join('')}
  <button class="btn block mt" data-a="medStart">Starten</button>
  <p class="tiny center mt">Der Bildschirm bleibt an. Ein Gong am Anfang und am Ende.</p>`;
}
function vMedRun() {
  const m = MODES[MED.mode];
  return `<div class="night"><div class="night-in">
    <p class="muted small center" style="margin:0">${m.name} · ${MED.total / 60} Min.</p>
    <div class="med-ring"><svg viewBox="0 0 100 100"><circle class="bg" cx="50" cy="50" r="46"/><circle class="fg" id="medfg" cx="50" cy="50" r="46" stroke-dasharray="289" stroke-dashoffset="0"/></svg>
      <div class="mid"><div><div class="time" id="medt">${mmss(MED.total)}</div><div class="muted small" id="medseg">${m.segs ? m.segs[0] : ''}</div></div></div></div>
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
    const seg = Math.min(3, Math.floor((1 - left / MED.total) * 4));
    if (seg !== MED.seg) { MED.seg = seg; $('#medseg').textContent = m.segs[seg]; if (seg > 0) bell(0.12); }
  }
}
function finishMed(complete) {
  const used = complete ? MED.total : MED.total - (MED.paused ? MED.left : Math.max(0, (MED.end - Date.now()) / 1000));
  clearInterval(MED.iv);
  const min = Math.round(used / 60);
  if (complete) { bell(0.35); buzz([300, 150, 300]); }
  if (min >= 1) { S.meditations.push({ date: today(), min, mode: MED.mode, ts: Date.now() }); save(); medDoneInfo = min; }
  MED = null; keepAwake(false);
  render();
}

// ---------- RUHE ----------
let BR = null;
let ruheStage = 'breath';
function vRuhe() {
  if (ruheStage === 'steps') {
    return `<div class="night"><div class="night-in">
      <h1>Gut. Und jetzt:</h1>
      <ol class="steps5">
        <li><div><b>Stopp</b><span class="muted small">Nichts sagen, nichts tun. Wenn möglich: Abstand, Raum verlassen.</span></div></li>
        <li><div><b>Atmen</b><span class="muted small">Erledigt. Bei Bedarf noch eine Runde.</span></div></li>
        <li><div><b>Bewegen</b><span class="muted small">10 Minuten zügig gehen. Gleichmäßig, nicht abreagieren.</span></div></li>
        <li><div><b>Prüfen</b><span class="muted small">Welche drei anderen Erklärungen gibt es für das, was passiert ist?</span></div></li>
        <li><div><b>Dann handeln</b><span class="muted small">Erst jetzt reden oder entscheiden.</span></div></li>
      </ol>
      <div style="margin-top:auto;display:grid;gap:10px">
        <button class="btn ghost" data-a="ruheAgain">Noch eine Atemrunde</button>
        <a class="btn" href="#moment">Festhalten, was passiert ist</a>
        <a class="link" href="#heute" style="justify-content:center">Später, zurück zur App</a>
      </div></div></div>`;
  }
  return `<div class="night"><div class="night-in">
    <div class="row between"><span class="muted small">Physiologischer Seufzer</span><a class="link" href="#heute">Schließen</a></div>
    <div class="breath"><div class="breath-ring"><span id="brcue">Einatmen</span></div></div>
    <p class="center muted" id="brn">Runde 1 von 3</p>
    <p class="center tiny" style="max-width:340px;margin:0 auto 10px">Durch die Nase einatmen, oben kurz nachatmen, dann lang durch den Mund ausatmen.</p>
  </div></div>`;
}
function startBreath() {
  stopBreath();
  const start = Date.now();
  BR = setInterval(() => {
    const el = (Date.now() - start) / 1000;
    const c = $('#brcue'), n = $('#brn');
    if (!c) return stopBreath();
    if (el >= 27) { stopBreath(); ruheStage = 'steps'; render(); return; }
    const p = el % 9;
    c.textContent = p < 2 ? 'Einatmen' : p < 3 ? 'Nachatmen' : 'Lang ausatmen';
    n.textContent = `Runde ${Math.floor(el / 9) + 1} von 3`;
  }, 150);
}
function stopBreath() { if (BR) { clearInterval(BR); BR = null; } }

// ---------- MOMENT (trigger log) ----------
const SIGNALS = ['Kiefer', 'Schultern', 'Herzklopfen', 'Hitze', 'Fäuste', 'Schneller Atem', 'Tunnelblick', 'Lauter werden'];
let TR = null;
function vMoment() {
  TR = TR || { situation: '', body: [], assumption: '', action: '', intensity: null, alt: '' };
  return `
  <h1>Moment festhalten</h1>
  <p class="lead small">Kein Urteil, nur Beobachtung. Nach 3–4 Wochen werden Muster sichtbar.</p>
  <label class="f" for="t1">Was ist passiert?</label><textarea id="t1" data-f="tr" data-k="situation" placeholder="Situation, Ort, wer war beteiligt">${esc(TR.situation)}</textarea>
  <label class="f">Erste Körpersignale</label>
  <div class="chips">${SIGNALS.map((s) => `<button class="chip ${TR.body.includes(s) ? 'on' : ''}" data-a="trBody" data-v="${s}">${s}</button>`).join('')}</div>
  <label class="f" for="t3">Was habe ich dem anderen unterstellt?</label><textarea id="t3" data-f="tr" data-k="assumption" placeholder="z. B. Der will mich vorführen">${esc(TR.assumption)}</textarea>
  <label class="f" for="t4">Was habe ich getan?</label><textarea id="t4" data-f="tr" data-k="action">${esc(TR.action)}</textarea>
  <label class="f">Wie heftig? <small>1 = kaum · 10 = komplett ausgerastet</small></label>${scaleChips('trInt', TR.intensity)}
  <label class="f" for="t6">Andere Erklärung, oder was hätte geholfen?</label><textarea id="t6" data-f="tr" data-k="alt">${esc(TR.alt)}</textarea>
  <button class="btn block mt" data-a="trSave">Speichern</button>`;
}

// ---------- TAGEBUCH ----------
const LADDER = ['Blickkontakt & Nicken', 'Ein Satz Smalltalk', 'Ein ehrliches Kompliment', 'Eine Frage stellen & zuhören', 'Zu etwas Kleinem einladen'];
let jDate = null, jStep = 0, jShort = false;
function jEntry() { const d = jDate || today(); S.journal[d] = S.journal[d] || { alt: ['', '', ''] }; return S.journal[d]; }
function vTagebuch() {
  const d = jDate || today(), isToday = d === today();
  const steps = jShort ? 1 : 3;
  const head = `<div class="row between"><div class="chips"><button class="chip ${isToday ? 'on' : ''}" data-a="jDate" data-v="0">Heute</button><button class="chip ${!isToday ? 'on' : ''}" data-a="jDate" data-v="-1">Gestern</button></div>
    <button class="link" data-a="jShort">${jShort ? 'Alle 3 Fragen' : 'Kurz-Modus'}</button></div>
    <div class="progress">${Array.from({ length: steps }, (_, i) => `<i class="${i <= jStep ? 'on' : ''}"></i>`).join('')}</div>`;
  if (jStep >= steps) {
    const g = randomGem(d);
    return `${head}<h1>Gespeichert ✓</h1><p class="lead">Danke dir. Das ist Training für den Blick, genau wie die Sätze im Gym.</p>
      ${g ? `<h2>Aus deiner Schatzkiste</h2>${gemHTML(g)}` : ''}
      <button class="btn block mt" data-a="jEdit">Noch etwas ändern</button><a class="link" href="#heute">Zurück zu Heute</a>`;
  }
  // only now create the entry so opening the screen does not leave empty entries
  const j = S.journal[d] || { alt: ['', '', ''] };
  const nav = `<div class="wo-nav"><button class="btn ghost" data-a="jPrev" ${jStep === 0 ? 'disabled' : ''}>Zurück</button><button class="btn" data-a="jNext">${jStep === steps - 1 ? 'Fertig' : 'Weiter'}</button></div>`;
  if (jStep === 0) return `${head}
    <p class="q-title">Ein Mensch heute</p><p class="muted">Wer hat etwas Gutes getan? So konkret wie möglich.</p>
    <textarea class="big" data-f="j" data-k="person" placeholder="z. B. Der Typ an der Hantelbank hat mir Platz gemacht und genickt.">${esc(j.person)}</textarea>
    <label class="f" for="jm">Was sagt das über diese Person aus?</label>
    <input type="text" id="jm" data-f="j" data-k="meaning" value="${esc(j.meaning)}" placeholder="z. B. aufmerksam, freundlich ohne Grund">
    <p class="tiny mt">Tipp: Mikrofon-Taste auf der Tastatur zum Diktieren.</p>${nav}`;
  if (jStep === 1) return `${head}
    <p class="q-title">Eine negative Bewertung</p><p class="muted">Wen habe ich heute negativ gesehen, und warum?</p>
    <textarea data-f="j" data-k="negative" placeholder="Leer lassen, wenn heute nichts war">${esc(j.negative)}</textarea>
    <label class="f">Drei andere, wohlwollende Erklärungen</label>
    ${[0, 1, 2].map((i) => `<div class="alt"><span>${i + 1}</span><input type="text" data-f="jAlt" data-i="${i}" value="${esc((j.alt || [])[i])}" placeholder="${['Vielleicht hatte die Person einen schlechten Tag', 'Vielleicht hat sie mich gar nicht bemerkt', 'Vielleicht …'][i]}"></div>`).join('')}${nav}`;
  return `${head}
    <p class="q-title">Ein kleiner Kontakt</p><p class="muted">Welche Stufe habe ich heute gewagt?</p>
    <div class="ladder" style="display:grid;gap:8px;margin:10px 0">${LADDER.map((l, i) => `<button class="chip ${j.step === i + 1 ? 'on' : ''}" data-a="jStepSel" data-v="${i + 1}"><b>${i + 1}</b>${l}</button>`).join('')}</div>
    <label class="f" for="je">Was hatte ich erwartet?</label><input type="text" id="je" data-f="j" data-k="expect" value="${esc(j.expect)}" placeholder="z. B. Der ignoriert mich">
    <label class="f" for="jc">Was ist wirklich passiert?</label><textarea id="jc" data-f="j" data-k="contact">${esc(j.contact)}</textarea>${nav}`;
}

// ---------- RÜCKBLICK ----------
function reviewWeek() {
  const t = today(), wk = monday(t), prev = addDays(wk, -7);
  if (new Date().getDay() === 1 && !S.reviews[prev]) return prev;
  return wk;
}
function weekStats(wk) {
  const end = addDays(wk, 6);
  const inW = (d) => d >= wk && d <= end;
  const wos = S.workouts.filter((x) => inW(x.date));
  const meds = S.meditations.filter((m) => inW(m.date));
  const jd = Object.entries(S.journal).filter(([d, j]) => inW(d) && j.person && j.person.trim()).length;
  const lv = checksIn(wk, end).map((c) => c.level).concat(wos.flatMap((x) => [x.before, x.after]).filter(Boolean));
  return {
    wos: wos.length, medMin: meds.reduce((a, m) => a + m.min, 0), medDays: new Set(meds.map((m) => m.date)).size, jd,
    avg: lv.length ? (lv.reduce((a, b) => a + b, 0) / lv.length) : null,
    calm: S.calm.filter((c) => inW(dkey(new Date(c.ts)))).length,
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
    <div class="stat"><b>${st.medMin} Min.</b><span>Meditation an ${st.medDays} Tagen</span></div>
    <div class="stat"><b>${st.jd} / 7</b><span>Tagebuch-Tage</span></div>
    <div class="stat"><b>${st.avg == null ? '–' : num(Math.round(st.avg * 10) / 10)}</b><span>Ø Anspannung · ${st.calm}× Ruhe-Button</span></div>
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
  <p class="lead small">Alles Gute, das du an Menschen bemerkt hast. Lies hier, wenn das Misstrauen wieder lauter wird.</p>
  <input type="search" placeholder="Suchen …" value="${esc(gemQuery)}" data-f="gemQ">
  <div id="gemlist" class="mt">${gemList(list)}</div>
  ${portraits.length ? `<h2>Porträts</h2>${portraits.map(([k, r]) => `<details><summary>${esc(r.who || 'Porträt')} · ${fmtShort(k)}</summary><p>${esc(r.portrait)}</p></details>`).join('')}` : ''}`;
}
const gemList = (list) => (list.length ? `<p class="tiny">${list.length} ${list.length === 1 ? 'Eintrag' : 'Einträge'}</p>${list.map(gemHTML).join('')}` : `<p class="empty">${gemQuery ? 'Nichts gefunden.' : 'Noch leer. Jeder Tagebuch-Eintrag landet hier.'}</p>`);

// ---------- VERLAUF ----------
let liftSel = 'squat';
function vVerlauf() {
  const weeks = [];
  for (let i = 0; i < 8; i++) { const wk = addDays(monday(today()), -7 * i); if (wk >= monday(S.settings.start)) weeks.push(wk); }
  const lifts = { squat: 'Kniebeuge', bench: 'Bank', trapbar: 'Kreuzheben', ohp: 'Schulter' };
  return `
  <h1>Verlauf</h1>
  <h2>Anspannung, letzte 30 Tage</h2>
  <article class="card"><div class="chart" id="chTension"></div><p class="tiny" style="margin:6px 0 0">Tagesdurchschnitt aus Check-ins, Training und Meditation</p></article>
  <h2>Kraft</h2>
  <div class="chips" style="margin-bottom:10px">${Object.entries(lifts).map(([k, n]) => `<button class="chip ${liftSel === k ? 'on' : ''}" data-a="lift" data-v="${k}">${n}</button>`).join('')}</div>
  <article class="card"><div class="chart" id="chLift"></div><p class="tiny" style="margin:6px 0 0">Schwerster erledigter Satz pro Einheit (kg)${liftSel === 'squat' ? ', Goblet-Kniebeuge in Phase 1 inklusive' : ''}</p></article>
  <h2>Wochen</h2>
  <article class="card"><table class="wk"><thead><tr><th>Woche</th><th>Training</th><th>Meditation</th><th>Tagebuch</th></tr></thead><tbody>
    ${weeks.map((wk) => { const s = weekStats(wk); return `<tr><td>${weekNo(wk)} · ${fmtShort(wk).slice(3)}</td><td>${s.wos}</td><td>${s.medMin} Min.</td><td>${s.jd}/7</td></tr>`; }).join('')}
  </tbody></table></article>
  ${S.triggers.length ? `<h2>Festgehaltene Momente</h2>${S.triggers.slice().reverse().slice(0, 15).map((x) => `<details><summary>${fmtShort(dkey(new Date(x.ts)))} · Heftigkeit ${x.intensity ?? '–'}</summary>${x.situation ? `<p><b>Situation:</b> ${esc(x.situation)}</p>` : ''}${x.body.length ? `<p><b>Körper:</b> ${esc(x.body.join(', '))}</p>` : ''}${x.assumption ? `<p><b>Unterstellt:</b> ${esc(x.assumption)}</p>` : ''}${x.action ? `<p><b>Getan:</b> ${esc(x.action)}</p>` : ''}${x.alt ? `<p><b>Andere Erklärung:</b> ${esc(x.alt)}</p>` : ''}</details>`).join('')}` : ''}`;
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
  const ids = k === 'squat' ? ['goblet', 'squat'] : [k];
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

// ---------- MEHR / PLAN / EINSTELLUNGEN ----------
function vMehr() {
  const items = [
    ['meditation', 'Meditation', 'Timer mit Gong · Atem, Metta, Bodyscan'],
    ['rueckblick', 'Wochenrückblick', 'Sonntags, 3 Fragen'],
    ['schatz', 'Schatzkiste', `${gems().length} gute Momente mit Menschen`],
    ['verlauf', 'Verlauf', 'Anspannung, Kraft, Wochen'],
    ['moment', 'Moment festhalten', 'Nach Wut oder Beinahe-Ausbruch'],
    ['plan', 'Plan & Werkzeuge', 'Phasen, Satz-Ritual, Notfallplan'],
    ['einstellungen', 'Erinnerungen & Einstellungen', 'Uhrzeiten, Trainingstage, Backup'],
  ];
  return `<h1>Mehr</h1><article class="card" style="padding:4px 18px"><ul class="list">${items.map(([h, t, s]) => `<li><a href="#${h}"><div><b>${t}</b><div class="tiny">${s}</div></div><span class="chev">›</span></a></li>`).join('')}</ul></article>`;
}
function vPlan() {
  return `
  <h1>Plan &amp; Werkzeuge</h1>
  <article class="card"><h3>Phasen</h3>
    <table class="wk"><thead><tr><th>Phase</th><th>Wochen</th><th>Wdh.</th><th>Reserve</th></tr></thead><tbody>
      <tr><td>1 · Wiedereinstieg</td><td>1–4</td><td>8–12</td><td>3–4</td></tr>
      <tr><td>2 · Aufbau</td><td>5–12</td><td>5–8 / 8–12</td><td>2–3</td></tr>
      <tr><td>3 · Kraft</td><td>ab 13</td><td>3–6</td><td>1–2</td></tr>
    </tbody></table>
    <p class="tiny mt">Die App wählt Phase, Übungen und Vorschläge automatisch. Schaffst du die obere Wiederholungszahl in allen Sätzen, schlägt sie beim nächsten Mal mehr Gewicht vor.</p></article>
  <article class="card"><h3>Satz-Ritual</h3><p class="small" style="margin:0">Gleicher Aufbau · zwei tiefe Atemzüge · dein Stichwort · erst dann starten. Kontrolliert ablassen (3 Sek.), bewusst mit Reserve aufhören.</p></article>
  <article class="card"><h3>Physiologischer Seufzer</h3><p class="small" style="margin:0">Durch die Nase einatmen, oben kurz nachatmen, lang durch den Mund ausatmen. 1–3 Mal. Läuft automatisch im Pausen-Timer und hinter dem Ruhe-Button.</p></article>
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
const REM_TEXT = { med: 'Meditation, jetzt?', train: 'Training heute', check: 'Anspannung gerade? 1–10', journal: 'Tagebuch: 3 Fragen, 3 Minuten', review: 'Wochenrückblick' };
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
function vEinstellungen() {
  const st = S.settings;
  return `
  <h1>Einstellungen</h1>
  <h2>Erinnerungen</h2>
  <article class="card">
    <p class="small">Web-Apps können sich auf Android nicht zuverlässig selbst zu festen Zeiten melden. Deshalb kommen die Erinnerungen aus deinem <b>Google Kalender</b>: Tippst du auf die Benachrichtigung und dann auf den Link im Termin, öffnet sich direkt der richtige Bildschirm.</p>
    <p class="tiny">Erst Uhrzeit einstellen, dann eintragen. Im Kalender bei „Benachrichtigung“ <b>0 Minuten vorher</b> wählen.</p>
    ${REMS.map((r) => `<div class="rem"><label for="tm-${r.k}"><b>${r.t}</b><div class="tiny">${r.d === 'daily' ? 'täglich' : r.d === 'sun' ? 'sonntags' : st.trainDays.map((x) => WD[x]).join(', ')}</div></label>
      <input type="time" id="tm-${r.k}" value="${st.times[r.k]}" data-f="time" data-k="${r.k}">
      <a class="btn ghost" href="${esc(calUrl(r))}" target="_blank" rel="noopener" data-cal="${r.k}">In Google Kalender eintragen</a></div>`).join('')}
  </article>
  <h2>Training</h2>
  <article class="card">
    <label class="f" style="margin-top:0">Trainingstage</label>
    <div class="chips days">${[1, 2, 3, 4, 5, 6, 0].map((x) => `<button class="chip ${st.trainDays.includes(x) ? 'on' : ''}" data-a="tday" data-v="${x}">${WD[x]}</button>`).join('')}</div>
    <label class="f" for="stdate">Beginn von Woche 1 <small>Bestimmt Woche und Phase. Aktuell: Woche ${weekNo()}.</small></label>
    <input type="date" id="stdate" value="${st.start}" data-f="start">
  </article>
  <h2>Backup</h2>
  <article class="card">
    <p class="small">Alle Einträge liegen nur auf diesem Handy, nirgends sonst. ${st.lastExport ? `Letztes Backup: ${fmtShort(st.lastExport)}.` : 'Noch kein Backup.'}</p>
    <button class="btn block" data-a="export">Backup speichern</button>
    <label class="btn ghost block mt" for="imp">Backup laden</label><input type="file" id="imp" accept="application/json,.json" hidden data-f="import">
    <button class="link" data-a="wipe" style="color:#b33a2f">Alle Daten löschen</button>
  </article>
  <p class="tiny center">Stärke &amp; Verbindung · Version 1</p>`;
}

// ---------- views registry ----------
const VIEWS = { heute: vHeute, training: vTraining, ruhe: vRuhe, tagebuch: vTagebuch, mehr: vMehr, meditation: vMeditation, rueckblick: vRueckblick, schatz: vSchatz, verlauf: vVerlauf, einstellungen: vEinstellungen, plan: vPlan, moment: vMoment };
const AFTER = {
  ruhe: () => { if (ruheStage === 'breath') { if (!AFTER.ruhe.logged) { S.calm.push({ ts: Date.now(), logged: false }); save(); AFTER.ruhe.logged = true; } startBreath(); } },
  verlauf: () => { lineChart('chTension', tensionSeries(), [1, 10]); lineChart('chLift', liftSeries(liftSel)); },
  meditation: () => { if (MED) medTick(); },
};
window.addEventListener('hashchange', () => { if (route !== 'ruhe') { ruheStage = 'breath'; AFTER.ruhe.logged = false; } if (route !== 'training') lastSummary = null; if (route !== 'meditation') medDoneInfo = null; });

// ---------- actions ----------
let armed = null;
function arm(el, label, fn) {
  if (armed === el) { armed = null; fn(); return; }
  armed = el; const old = el.textContent; el.textContent = label;
  setTimeout(() => { if (armed === el) { armed = null; el.textContent = old; } }, 3000);
}
const ACT = {
  welcomed: () => { S.welcomed = true; save(); render(); },
  calmSkip: (d) => { const c = S.calm.find((x) => x.ts === Number(d.ts)); if (c) c.logged = true; save(); render(); },
  check: (d) => { S.checks.push({ ts: Date.now(), level: Number(d.v) }); save(); buzz(30); toast(`Notiert: ${d.v}`); render(); },
  pre: (d) => { preBefore = Number(d.v); render(); },
  swapDay: (d) => { dayOverride = d.day; render(); },
  startWo: (d) => { startWorkout(d.day, preBefore); preBefore = null; dayOverride = null; S.welcomed = true; render(); window.scrollTo(0, 0); },
  abortWo: (d, el) => arm(el, 'Wirklich abbrechen?', () => { S.active = null; REST = null; tickRest(); save(); render(); }),
  adj: (d) => {
    const A = S.active, id = A.exIds[A.idx], ex = EX[id], s = A.sets[id][Number(d.i)];
    if (d.k === 'kg') s.kg = Math.max(0, Math.round(((Number(s.kg) || 0) + Number(d.d) * (ex.inc || 1)) * 100) / 100);
    else s.reps = Math.max(0, (Number(s.reps) || 0) + Number(d.d) * (ex.kind === 'carry' ? 5 : 1));
    save(); render();
  },
  setDone: (d) => {
    const A = S.active, id = A.exIds[A.idx], arr = A.sets[id], s = arr[Number(d.i)];
    s.done = !s.done;
    // carry the weight forward to later sets that are still empty
    if (s.done && s.kg != null) arr.slice(Number(d.i) + 1).forEach((x) => { if (x.kg == null) x.kg = s.kg; });
    save(); render();
    if (s.done) { buzz(40); startRest(EX[id].rest); }
  },
  addSet: () => { const A = S.active, id = A.exIds[A.idx], arr = A.sets[id], l = arr[arr.length - 1]; arr.push({ kg: l ? l.kg : null, reps: l ? l.reps : 8, done: false }); save(); render(); },
  woPrev: () => { S.active.idx = Math.max(0, S.active.idx - 1); save(); render(); window.scrollTo(0, 0); },
  woNext: () => { S.active.idx = Math.min(S.active.exIds.length - 1, S.active.idx + 1); save(); render(); window.scrollTo(0, 0); },
  woFinish: () => { S.active.finishing = true; REST = null; tickRest(); save(); render(); window.scrollTo(0, 0); },
  woBack: () => { S.active.finishing = false; save(); render(); },
  post: (d) => { S.active.after = Number(d.v); save(); render(); },
  woSave: () => {
    const A = S.active; const sets = {};
    A.exIds.forEach((id) => { sets[id] = A.sets[id]; });
    const w = { id: A.id, date: A.date, day: A.day, week: A.week, phase: A.phase, sets, before: A.before ?? null, after: A.after ?? null, note: A.note || '', startedAt: A.startedAt, endedAt: Date.now() };
    S.workouts.push(w); S.active = null; save();
    const ups = A.exIds.filter((id) => !EX[id].bw && A.sets[id].length && A.sets[id].every((s) => s.done && Number(s.reps) >= target(id, A.phase).hi)).map((id) => EX[id].name);
    lastSummary = `Tag ${w.day} · ${Math.round((w.endedAt - w.startedAt) / 60000)} Min. · Anspannung ${w.before ?? '–'} → ${w.after ?? '–'}${ups.length ? `<br>Nächstes Mal mehr Gewicht: ${ups.join(', ')}` : ''}`;
    render(); window.scrollTo(0, 0);
  },
  restAdd: () => { if (REST) { REST.end += 30000; REST.rang = false; tickRest(); } },
  restSkip: () => { REST = null; tickRest(); },
  medMin: (d) => { S.settings.medMin = Number(d.v); save(); render(); },
  medMode: (d) => { S.settings.medMode = d.v; save(); render(); },
  medStart: () => {
    const total = S.settings.medMin * 60;
    MED = { total, end: Date.now() + total * 1000, mode: S.settings.medMode, paused: false, seg: 0 };
    MED.iv = setInterval(medTick, 500);
    medDoneInfo = null; bell(0.3); keepAwake(true); render();
  },
  medPause: () => {
    if (!MED) return;
    if (MED.paused) { MED.end = Date.now() + MED.left * 1000; MED.paused = false; keepAwake(true); }
    else { MED.left = Math.max(0, (MED.end - Date.now()) / 1000); MED.paused = true; }
    $('#medp').textContent = MED.paused ? 'Weiter' : 'Pause';
  },
  medStop: (d, el) => arm(el, 'Wirklich beenden?', () => finishMed(false)),
  medAfter: (d) => { S.checks.push({ ts: Date.now(), level: Number(d.v), src: 'med' }); save(); medDoneInfo = null; toast('Notiert'); render(); },
  ruheAgain: () => { ruheStage = 'breath'; render(); },
  trBody: (d) => { const i = TR.body.indexOf(d.v); if (i >= 0) TR.body.splice(i, 1); else TR.body.push(d.v); render(); },
  trInt: (d) => { TR.intensity = Number(d.v); render(); },
  trSave: () => {
    S.triggers.push(Object.assign({ ts: Date.now() }, TR));
    const c = openCalm(); if (c) c.logged = true;
    TR = null; save(); toast('Festgehalten'); go('heute');
  },
  jDate: (d) => { jDate = Number(d.v) === 0 ? null : addDays(today(), -1); jStep = 0; render(); },
  jShort: () => { jShort = !jShort; jStep = 0; render(); },
  jPrev: () => { jStep = Math.max(0, jStep - 1); render(); window.scrollTo(0, 0); },
  jNext: () => { jStep++; save(); render(); window.scrollTo(0, 0); },
  jEdit: () => { jStep = 0; render(); },
  jStepSel: (d) => { const j = jEntry(); j.step = j.step === Number(d.v) ? null : Number(d.v); saveSoon(); render(); },
  ladder: (d) => { S.ladder = Number(d.v); save(); render(); },
  lift: (d) => { liftSel = d.v; render(); },
  tday: (d) => { const v = Number(d.v), a = S.settings.trainDays; const i = a.indexOf(v); if (i >= 0) a.splice(i, 1); else a.push(v); a.sort(); save(); render(); },
  export: () => {
    try {
      const blob = new Blob([JSON.stringify(S, null, 1)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `staerke-verbindung-backup-${today()}.json`;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      S.settings.lastExport = today(); save(); toast('Backup gespeichert (Downloads)'); render();
    } catch (e) { toast('Backup fehlgeschlagen'); }
  },
  wipe: (d, el) => arm(el, 'Tippe nochmal: wirklich ALLES löschen?', () => { localStorage.removeItem(KEY); load(); save(); toast('Gelöscht'); go('heute'); }),
};
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const fn = ACT[el.dataset.a];
  if (fn) { e.preventDefault(); fn(el.dataset, el); }
});

// ---------- inputs ----------
const FIELD = {
  setval: (v, d) => { const A = S.active, s = A.sets[A.exIds[A.idx]][Number(d.i)]; s[d.k] = v === '' ? null : Number(String(v).replace(',', '.')); saveSoon(); },
  woNote: (v) => { S.active.note = v; saveSoon(); },
  tr: (v, d) => { TR[d.k] = v; },
  j: (v, d) => { const j = jEntry(); j[d.k] = v; j.updated = Date.now(); saveSoon(); },
  jAlt: (v, d) => { const j = jEntry(); j.alt = j.alt || ['', '', '']; j.alt[Number(d.i)] = v; saveSoon(); },
  rv: (v, d) => { const wk = reviewWeek(); S.reviews[wk] = S.reviews[wk] || {}; S.reviews[wk][d.k] = v; saveSoon(); },
  gemQ: (v) => { gemQuery = v; const list = gems().filter((g) => !v || (g.person + ' ' + (g.meaning || '')).toLowerCase().includes(v.toLowerCase())); $('#gemlist').innerHTML = gemList(list); },
  time: (v, d) => { if (v) { S.settings.times[d.k] = v; save(); const a = document.querySelector(`[data-cal="${d.k}"]`); const r = REMS.find((x) => x.k === d.k); if (a && r) a.href = calUrl(r); } },
  start: (v) => { if (v) { S.settings.start = v; save(); } },
};
document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-f]');
  if (el && FIELD[el.dataset.f] && el.type !== 'file') FIELD[el.dataset.f](el.value, el.dataset);
});
document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset && el.dataset.f === 'import' && el.files && el.files[0]) {
    el.files[0].text().then((txt) => {
      const data = JSON.parse(txt);
      if (!data || !data.settings) throw new Error('bad');
      localStorage.setItem(KEY, JSON.stringify(data)); load(); toast('Backup geladen'); render();
    }).catch(() => toast('Datei nicht lesbar'));
  }
  if (el.dataset && el.dataset.f === 'start') render();
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (MED && !MED.paused) { keepAwake(true); medTick(); }
    if (route === 'heute') render();
  } else { save(); }
});

render();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
}
