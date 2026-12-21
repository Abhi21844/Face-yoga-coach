import * as L from './logic.js';
import { MEDIA_MODE, videoUrl, posterUrl } from './config.js';
import * as TR from './tracker.js';
import { createCoach, explainError } from './camera.js';
import { bodyMap, mapForExercise, mapForWorkout, miniMap } from './bodymap.js';

// ---------- storage (all on-device) ----------
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode / full */ } },
  del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};
const K = { profile: 'fit.profile', history: 'fit.history', loads: 'fit.loads', shuffle: 'fit.shuffle', voice: 'fit.voice', coach: 'fit.coach', sens: 'fit.sens', focus: 'fit.focus', noInstall: 'fit.noInstall' };
let cat = [], bySlug = new Map(), byId = new Map();
let profile = store.get(K.profile, null);
let history = store.get(K.history, []);
let loads = store.get(K.loads, {});
let voiceOn = store.get(K.voice, false);
let coachPref = store.get(K.coach, false); // user wants camera rep counting
let sens = store.get(K.sens, 0);
let draft = null; // onboarding draft
let libState = { q: '', muscle: '', own: true, shown: 40 };

const $ = (s, r = document) => r.querySelector(s);
const view = $('#view'), overlay = $('#overlay'), tabs = $('#tabs');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ---------- media helpers ----------
const poster = (e, cls = '') => `<div class="poster ${cls}"><span class="ph">${miniMap(e, { height: 100 })}</span><img src="${esc(posterUrl(e.s))}" alt="" loading="lazy" decoding="async"></div>`;
const clip = (e) => `<div class="poster"><span class="ph big">${miniMap(e, { height: 170 })}<em>${esc(e.n)}</em></span><video src="${esc(videoUrl(e.s))}" poster="${esc(posterUrl(e.s))}" muted loop playsinline autoplay preload="auto" aria-label="${esc(e.n)} demonstration"></video></div>`;
// when a clip or poster really loads, hide the muscle-drawing placeholder behind it
document.addEventListener('load', (ev) => { if (ev.target.tagName === 'IMG') ev.target.parentNode.classList.add('ok'); }, true);
document.addEventListener('loadeddata', (ev) => { if (ev.target.tagName === 'VIDEO') ev.target.parentNode.classList.add('ok'); }, true);
document.addEventListener('error', (ev) => { const t = ev.target; if (t.tagName === 'IMG' || t.tagName === 'VIDEO') t.style.display = 'none'; }, true);

// ---------- camera coach (one persistent camera element that survives screen redraws) ----------
const camBox = document.createElement('div');
camBox.className = 'poster cam mirror'; camBox.innerHTML = '<video playsinline muted></video><canvas></canvas>';
const camVideo = camBox.firstChild;
const coach = createCoach(camVideo, camBox.lastChild);

// ---------- feedback ----------
const buzz = (ms = 30) => { try { navigator.vibrate && navigator.vibrate(ms); } catch { /* ignore */ } };
let actx = null;
function beep(freq = 880, ms = 140) {
  try { actx = actx || new (window.AudioContext || window.webkitAudioContext)(); const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = freq; g.gain.value = 0.08; o.connect(g); g.connect(actx.destination); o.start(); o.stop(actx.currentTime + ms / 1000); } catch { /* ignore */ }
}
function say(text) { if (!voiceOn || !('speechSynthesis' in window)) return; try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.rate = 1.02; speechSynthesis.speak(u); } catch { /* ignore */ } }
let wake = null;
async function keepAwake(on) { try { if (on && navigator.wakeLock) wake = await navigator.wakeLock.request('screen'); else if (wake) { await wake.release(); wake = null; } } catch { /* ignore */ } }

// ---------- install as an app ----------
let installEvt = null;
const standalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
window.addEventListener('beforeinstallprompt', (ev) => { ev.preventDefault(); installEvt = ev; if (location.hash.replace(/^#\/?/, '').split('/')[0] === 'today' && !P) vToday(); });
window.addEventListener('appinstalled', () => { installEvt = null; store.set(K.noInstall, true); route(); });
async function doInstall() { if (!installEvt) return; installEvt.prompt(); try { await installEvt.userChoice; } catch { /* ignore */ } installEvt = null; route(); }
const canOfferInstall = () => !standalone() && (installEvt || isIOS());
const installHow = () => (installEvt ? '<button class="btn primary small" data-act="install">Install app</button>' : '<span class="muted small">Tap the Share button, then "Add to Home Screen".</span>');

// ---------- derived ----------
const eqSet = () => L.equipmentSet(profile?.gear || []);
const todayPlan = () => {
  const sh = store.get(K.shuffle, { idx: -1, n: 0 });
  const n = sh.idx === history.length ? sh.n : 0;
  const fc = store.get(K.focus, null);
  if (fc && fc.idx === history.length && L.FOCUS_GROUPS.includes(fc.group)) return { plan: L.generateFocusWorkout(cat, profile, fc.group, history, { shuffle: n }), n, focus: fc.group };
  return { plan: L.generateWorkout(cat, profile, history, { shuffle: n }), n, focus: '' };
};

// ---------- router ----------
function route() {
  const h = location.hash.replace(/^#\/?/, '') || 'today';
  const [name, arg] = h.split('/');
  if (!cat.length) return;
  if (!profile && name !== 'start') { location.hash = '#/start'; return; }
  window.scrollTo(0, 0);
  tabs.hidden = !profile || name === 'start';
  tabs.querySelectorAll('a').forEach((a) => a.classList.toggle('on', a.dataset.tab === (name === 'ex' ? 'library' : name)));
  const fn = { start: vStart, today: vToday, library: vLibrary, ex: vDetail, history: vHistory, me: vMe }[name] || vToday;
  fn(decodeURIComponent(arg || ''));
}
window.addEventListener('hashchange', route);

// ---------- onboarding ----------
function vStart() {
  draft = draft || { step: 0, ...(profile || { goal: 'muscle', level: 'beginner', gear: [], days: 3, minutes: 30, weightKg: 70, seed: Math.floor(Math.random() * 1e6) }) };
  const d = draft, step = d.step;
  const dots = `<div class="steps">${[0, 1, 2, 3].map((i) => `<i class="${i <= step ? 'on' : ''}"></i>`).join('')}</div>`;
  let body = '';
  if (step === 0) body = `<p class="eyebrow">Step 1 of 4</p><h1>What's your goal?</h1><p class="muted">We'll shape every workout around it.</p><div class="stack">${Object.entries(L.GOALS).map(([k, g]) => `<button class="opt ${d.goal === k ? 'on' : ''}" data-act="goal" data-v="${k}"><b>${g.label}</b><span>${g.blurb}</span></button>`).join('')}</div>`;
  if (step === 1) body = `<p class="eyebrow">Step 2 of 4</p><h1>Your experience</h1><p class="muted">This decides how hard the exercises get. You can change it any time.</p><div class="stack">${[['beginner', 'Beginner', 'New to training, or coming back after a break.'], ['intermediate', 'Intermediate', 'Train regularly and know the main lifts.'], ['advanced', 'Advanced', 'Years of consistent training.']].map(([k, t, s]) => `<button class="opt ${d.level === k ? 'on' : ''}" data-act="level" data-v="${k}"><b>${t}</b><span>${s}</span></button>`).join('')}</div>`;
  if (step === 2) {
    const n = L.availableCount(cat, d.gear, d.level);
    body = `<p class="eyebrow">Step 3 of 4</p><h1>What do you have?</h1><p class="muted">Bodyweight is always included. Pick what you can use.</p>
      <div class="chips" style="margin-bottom:12px">${Object.entries(L.PRESETS).map(([k, p]) => `<button class="chip" data-act="preset" data-v="${k}">${p.label}</button>`).join('')}</div>
      <div class="chips">${L.GEAR.map((g) => `<button class="chip ${d.gear.includes(g.id) ? 'on' : ''}" data-act="gear" data-v="${g.id}">${g.label}</button>`).join('')}</div>
      <p class="card" style="margin-top:16px"><b style="color:var(--accent);font-size:1.6rem">${n}</b> <span class="muted">exercises unlocked for ${esc(d.level)} level</span></p>`;
  }
  if (step === 3) body = `<p class="eyebrow">Step 4 of 4</p><h1>Your schedule</h1>
      <h3>Days per week</h3><div class="chips" style="margin-bottom:16px">${[1, 2, 3, 4, 5, 6].map((n) => `<button class="chip ${d.days === n ? 'on' : ''}" data-act="days" data-v="${n}">${n}</button>`).join('')}</div>
      <h3>Time per workout</h3><div class="chips" style="margin-bottom:16px">${[20, 30, 45, 60].map((n) => `<button class="chip ${d.minutes === n ? 'on' : ''}" data-act="minutes" data-v="${n}">${n} min</button>`).join('')}</div>
      <h3>Body weight (kg)</h3><p class="note">Only used to estimate calories. Stays on this device.</p><input type="number" inputmode="decimal" min="30" max="250" value="${d.weightKg}" data-act="weight" aria-label="Body weight in kilograms">
      <p class="note" style="margin-top:16px">Fit Studio gives general fitness guidance, not medical advice. If you have an injury or health condition, check with a doctor first, and stop if anything hurts.</p>`;
  view.innerHTML = `${dots}${body}<div class="row" style="margin-top:20px">${step > 0 ? '<button class="btn" data-act="back">Back</button>' : ''}<button class="btn primary grow" data-act="next">${step === 3 ? 'Build my plan' : 'Continue'}</button></div>`;
}

// ---------- today ----------
const greet = () => { const h = new Date().getHours(); return h < 5 ? 'Late night' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };
const weekRing = (done, goal) => {
  const pct = Math.min(1, done / Math.max(1, goal)), C = 2 * Math.PI * 21;
  return `<div class="stat ringstat" aria-label="${done} of ${goal} workouts this week"><svg viewBox="0 0 52 52" width="52" height="52"><circle cx="26" cy="26" r="21" fill="none" stroke="#262a34" stroke-width="5"/><circle cx="26" cy="26" r="21" fill="none" stroke="#c6ff3d" stroke-width="5" stroke-linecap="round" stroke-dasharray="${(C * pct).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 26 26)"/></svg><b>${done}/${goal}</b><span>this week</span></div>`;
};
function vToday() {
  const { plan, n, focus } = todayPlan();
  const first = plan.items.find((i) => i.phase === 'main') || plan.items[0];
  if (!first) { view.innerHTML = '<div class="card"><h2>No exercises match</h2><p class="muted">Add equipment or raise your level in Me.</p></div>'; return; }
  const fe = byId.get(first.id);
  const wk = L.weeklyCounts(history, new Date(), 1)[0].count, streak = L.streakWeeks(history);
  const groups = [['warmup', 'Warm-up'], ['main', 'Workout'], ['finisher', 'Finisher'], ['cooldown', 'Cool-down']];
  view.innerHTML = `
    <div class="card hero"><div class="herovis">${clip(fe)}<div class="fade"></div><span class="badge">${focus ? esc(focus) + ' focus' : 'Auto plan'}</span></div><div class="body">
      <p class="eyebrow">${greet()} · ${esc(L.GOALS[profile.goal].label)}</p>
      <h1>${esc(plan.title)}</h1>
      <div class="stats"><div class="stat"><b>${plan.minutes}</b><span>minutes</span></div><div class="stat"><b>${plan.items.filter((i) => i.phase === 'main' || i.phase === 'finisher').length}</b><span>exercises</span></div><div class="stat"><b>~${plan.kcal}</b><span>kcal</span></div>${weekRing(wk, profile.days)}</div>
      ${streak > 0 ? `<p class="streak">🔥 ${streak}-week streak. Keep it going.</p>` : ''}
    </div></div>
    ${canOfferInstall() && !store.get(K.noInstall, false) ? `<div class="card install"><div class="row"><b>Get the app</b><span class="grow"></span><button class="btn small ghost" data-act="noinstall" aria-label="Hide">✕</button></div><p class="muted small" style="margin:0 0 10px">Open Fit Studio from your home screen, full screen, and even offline.</p>${installHow()}</div>` : ''}
    <div class="group" style="margin-top:4px">Train a muscle today</div>
    <div class="chips" style="margin-bottom:12px"><button class="chip ${focus ? '' : 'on'}" data-act="focus" data-v="">Auto plan</button>${L.FOCUS_GROUPS.map((g) => `<button class="chip ${focus === g ? 'on' : ''}" data-act="focus" data-v="${g}">${g}</button>`).join('')}</div>
    ${plan.limited ? `<p class="note">You have few ${esc(focus)} exercises with your equipment, so some moves here also work other muscles. Add gear in Me to unlock more.</p>` : ''}
    <div class="card maprow">${mapForWorkout(plan.items.filter((i) => i.phase === 'main').map((i) => byId.get(i.id)), { height: 150 })}<div><p class="eyebrow">Muscles today</p><p class="small" style="margin:0 0 6px"><span class="dot main"></span> Main work<br><span class="dot help"></span> Helps</p><p class="muted small" style="margin:0">${focus ? 'Every exercise below hits your ' + esc(focus.toLowerCase()) + ' from a different angle.' : 'Tap a muscle above to build a whole workout for it.'}</p></div></div>
    ${groups.map(([k, label]) => { const its = plan.items.filter((i) => i.phase === k); return its.length ? `<div class="group">${label}</div><div class="card" style="padding:4px 16px"><ul class="list">${its.map((it) => { const e = byId.get(it.id); const ld = loads[it.id]; return `<li><a class="item" href="#/ex/${esc(e.s)}">${poster(e)}<div class="grow"><b>${esc(it.name)}</b><span>${it.variation && focus ? `<em class="tag">${esc(focus === 'Chest' ? it.emphasis : it.variation)}</em> ` : ''}${esc(L.prescriptionLabel(it))}${L.usesLoad(it) && ld ? ` · last ${ld.load} kg` : ''}${it.kind === 'reps' && TR.trackerFor(e) ? ' · 📷 auto-count' : ''}</span></div></a></li>`; }).join('')}</ul></div>` : ''; }).join('')}
    <div class="row"><button class="btn grow" data-act="shuffle">↻ Shuffle exercises</button></div>
    <div style="height:70px"></div>
    <div class="sticky-cta"><button class="btn primary big" data-act="start">Start workout</button></div>`;
  void n;
}

// ---------- library ----------
function vLibrary() {
  const res = L.searchCatalog(cat, { q: libState.q, muscle: libState.muscle, eqSet: eqSet(), ownOnly: libState.own });
  const shown = res.slice(0, libState.shown);
  view.innerHTML = `
    <h1>Library</h1>
    <input type="search" id="q" placeholder="Search ${cat.length} exercises" value="${esc(libState.q)}" aria-label="Search exercises">
    <div class="chips" style="margin:12px 0"><button class="chip ${libState.muscle === '' ? 'on' : ''}" data-act="muscle" data-v="">All</button>${Object.keys(L.MUSCLE_GROUPS).map((m) => `<button class="chip ${libState.muscle === m ? 'on' : ''}" data-act="muscle" data-v="${m}">${m}</button>`).join('')}</div>
    <div class="row" style="margin-bottom:12px"><button class="chip ${libState.own ? 'on' : ''}" data-act="own">Only my equipment</button><span class="muted small">${res.length} exercises</span></div>
    <div class="grid">${shown.map((e) => `<a class="ex" href="#/ex/${esc(e.s)}">${poster(e)}<div class="t"><b>${esc(e.n)}</b><span><i class="lv ${esc(e.d)}"></i>${esc(e.p[0])} · ${esc(e.d)}</span></div></a>`).join('')}</div>
    ${res.length === 0 ? '<p class="muted center" style="margin-top:30px">Nothing found. Try another search or turn off "Only my equipment".</p>' : ''}
    ${res.length > shown.length ? '<div class="row" style="margin-top:16px"><button class="btn grow" data-act="more">Show more</button></div>' : ''}`;
  const q = $('#q'); let t; q.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { libState.q = q.value; libState.shown = 40; const pos = q.selectionStart; vLibrary(); const nq = $('#q'); nq.focus(); nq.setSelectionRange(pos, pos); }, 200); });
}

// ---------- exercise detail ----------
function vDetail(slug) {
  const e = bySlug.get(slug);
  if (!e) { location.hash = '#/library'; return; }
  const have = L.isAvailable(e, eqSet());
  view.innerHTML = `
    <div class="row" style="margin-bottom:10px"><button class="btn small" data-act="back-lib">← Back</button></div>
    <div class="card hero">${clip(e)}<div class="body">
      <h1 style="font-size:1.8rem">${esc(e.n)}</h1>
      ${e.a.length ? `<p class="muted small">Also called: ${e.a.map(esc).join(', ')}</p>` : ''}
      <div class="maprow solo">${mapForExercise(e, { height: 170 })}<div><p class="eyebrow">Muscles worked</p><p class="small" style="margin:0 0 6px"><span class="dot main"></span> ${e.p.map(esc).join(', ')}${e.p[0] === 'Chest' ? ` <span class="muted">(${esc(L.REGION_LABEL[L.chestRegion(e)].toLowerCase())} emphasis)</span>` : ''}<br><span class="dot help"></span> ${e.q.length ? e.q.map(esc).join(', ') : '<span class="muted">none listed</span>'}</p>${e.p[0] === 'Chest' ? '<p class="muted small" style="margin:0">Chest emphasis is read from the exercise name (incline, decline, flat). Chest muscles overlap, so treat it as a guide.</p>' : ''}</div></div>
      <p class="small"><b>Equipment:</b> ${e.e.map(esc).join(', ')} ${have ? '<span style="color:var(--accent)">✓ you have this</span>' : '<span class="muted">· not in your setup</span>'}</p>
      <p class="small"><b>Level:</b> ${esc(e.d)} · <b>Type:</b> ${esc(e.c || 'n/a')} · <b>Pattern:</b> ${e.m.map(esc).join(', ')}${e.u ? ' · one side at a time' : ''}</p>
    </div></div>
    <p class="note">Move with control, keep a steady breath, and stop if you feel pain. Exercise data by <a href="https://movekit.com" rel="noopener nofollow">MoveKit</a>, CC BY 4.0.</p>`;
}

// ---------- progress ----------
function vHistory() {
  const t = L.totals(history), wc = L.weeklyCounts(history, new Date(), 8), max = Math.max(1, ...wc.map((w) => w.count), profile.days);
  view.innerHTML = `
    <h1>Progress</h1>
    <div class="tiles"><div class="tile"><b>${L.streakWeeks(history)}</b><span>week streak</span></div><div class="tile"><b>${t.sessions}</b><span>workouts</span></div><div class="tile"><b>${t.minutes}</b><span>minutes trained</span></div><div class="tile"><b>${t.kcal}</b><span>kcal (estimate)</span></div></div>
    <div class="card"><h3>Workouts per week</h3><div class="bars">${wc.map((w, i) => `<div><i class="${w.count >= profile.days ? 'hit' : ''}" style="height:${Math.max(4, (w.count / max) * 80)}px"></i>${i === wc.length - 1 ? 'now' : w.start.getDate() + '/' + (w.start.getMonth() + 1)}</div>`).join('')}</div><p class="note" style="margin-top:8px">Green = you hit your ${profile.days} days a week.</p></div>
    <h2 style="margin-top:20px">History</h2>
    ${history.length ? `<div class="card" style="padding:4px 16px"><ul class="list">${[...history].reverse().slice(0, 50).map((h) => `<li class="item"><div class="grow"><b>${esc(h.title)}</b><span>${new Date(h.date).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })} · ${Math.round(h.seconds / 60)} min · ${h.sets} sets · ~${h.kcal} kcal</span></div></li>`).join('')}</ul></div>` : '<p class="muted">Finish your first workout and it will show up here.</p>'}`;
}

// ---------- me ----------
function vMe() {
  const g = profile.gear.map((id) => L.GEAR.find((x) => x.id === id)?.label).filter(Boolean);
  view.innerHTML = `
    <h1>Me</h1>
    <div class="card"><p class="eyebrow">Your plan</p>
      <p><b>${esc(L.GOALS[profile.goal].label)}</b> · ${esc(profile.level)} · ${profile.days} days a week · ${profile.minutes} min</p>
      <p class="muted small">Equipment: Bodyweight${g.length ? ', ' + g.map(esc).join(', ') : ''}</p>
      <button class="btn" data-act="edit">Change my plan</button></div>
    <div class="card"><div class="row"><div class="grow"><b>Voice coach</b><p class="muted small" style="margin:0">Speaks sets, reps and rests aloud.</p></div><button class="chip ${voiceOn ? 'on' : ''}" data-act="voice">${voiceOn ? 'On' : 'Off'}</button></div></div>
    <div class="card"><h3>Camera rep counting <span class="pill" style="color:var(--accent);border-color:var(--accent)">Beta</span></h3><p class="muted small">In a workout, tap "Count my reps with the camera" on exercises marked 📷. The body tracker runs on your phone; the video is never uploaded or saved. It works best with your whole body in view and the phone propped about 2 m away. If it miscounts, use Easier or Strict, or tap Set done.</p></div>
    ${standalone() ? '<div class="card"><h3>Installed ✓</h3><p class="muted small" style="margin:0">You are using Fit Studio as an app. It also opens offline (workouts and history; exercise clips need internet).</p></div>' : `<div class="card"><h3>Install as an app</h3><p class="muted small">Put Fit Studio on your home screen. It opens full screen and works offline (workouts and history; exercise clips and the camera tracker need internet).</p>${canOfferInstall() ? installHow() : '<p class="muted small" style="margin:0">Use your browser menu and choose "Install app" or "Add to Home Screen".</p>'}</div>`}
    <div class="card"><h3>Privacy</h3><p class="muted small">Everything stays on this device: your plan, history and weights. Nothing is uploaded and there is no account.</p>
      <button class="btn small ghost" data-act="reset">Erase all my data</button></div>
    ${MEDIA_MODE === 'preview' ? '<div class="callout"><b>Preview clips.</b> These are MoveKit\'s watermarked evaluation clips, for testing only. Licensed clean clips are needed before a public launch (see README).</div>' : ''}
    <p class="note">Exercise data by <a href="https://movekit.com" rel="noopener nofollow">MoveKit</a>, licensed under <a href="https://creativecommons.org/licenses/by/4.0/" rel="noopener nofollow">CC BY 4.0</a>. Fit Studio gives general fitness guidance, not medical advice.</p>`;
}

// ---------- player ----------
let P = null, tick = null;
function startWorkout() {
  const { plan } = todayPlan();
  if (!plan.items.length) return;
  P = { plan, i: 0, set: 1, phase: 'work', endAt: 0, restTotal: 0, t0: Date.now(), done: 0, hit: plan.items.map(() => true), load: {}, running: false };
  plan.items.forEach((it) => { if (L.usesLoad(it)) { const r = loads[it.id]; P.load[it.id] = L.nextLoad(r, it) ?? 0; } });
  keepAwake(true); beep(660, 120);
  announce(); drawPlayer(); clearInterval(tick); tick = setInterval(onTick, 250);
}
const cur = () => P.plan.items[P.i];
function announce() {
  const it = cur(), e = byId.get(it.id);
  if (P.phase === 'work' && P.set === 1) say(`${e.n}. ${L.prescriptionLabel(it).replace('×', 'sets of')}.`);
  else if (P.phase === 'work') say(`Set ${P.set} of ${it.sets}.`);
  else if (P.phase === 'rest') say(`Rest. ${P.restTotal} seconds.`);
}
function setDone(skip = false) {
  const it = cur(); buzz(40);
  if (skip) P.hit[P.i] = false; else P.done++;
  P.running = false;
  const last = P.set >= it.sets;
  if (last) {
    if (L.usesLoad(it)) loads[it.id] = { load: P.load[it.id] || 0, hit: P.hit[P.i] };
    if (P.i >= P.plan.items.length - 1) return finish();
    P.restTotal = it.phase === 'warmup' || skip ? 10 : 20; // brief breather between exercises
  } else P.restTotal = it.rest;
  P.phase = 'rest'; P.endAt = Date.now() + P.restTotal * 1000;
  announce(); drawPlayer();
}
function skipExercise() { const it = cur(); P.hit[P.i] = false; P.set = it.sets; setDone(true); }
function endRest() {
  const it = cur(); beep(880, 160); buzz(60);
  if (P.set >= it.sets) { P.i++; P.set = 1; } else P.set++;
  P.phase = 'work'; P.running = false; announce(); drawPlayer();
}
function onTick() {
  if (!P) return;
  const left = Math.max(0, (P.endAt - Date.now()) / 1000);
  if ((P.phase === 'rest' || (P.phase === 'work' && P.running)) && left <= 0) { P.phase === 'rest' ? endRest() : setDone(); return; }
  const num = $('#pnum'), ring = $('#pring');
  if (num && (P.phase === 'rest' || P.running)) { num.textContent = Math.ceil(left); if (ring) ring.style.strokeDashoffset = String(565 * (1 - left / (P.phase === 'rest' ? P.restTotal : cur().seconds))); if (left <= 3.2 && left > 0 && Math.abs(left - Math.round(left)) < 0.13) beep(520, 60); }
}
function drawPlayer() {
  const it = cur(), e = byId.get(it.id), nxt = P.set >= it.sets ? P.plan.items[P.i + 1] : null;
  const trackKey = it.kind === 'reps' ? TR.trackerFor(e) : null;
  const bar = `<div class="bar">${P.plan.items.map((_, k) => `<i class="${k < P.i ? 'done' : k === P.i ? 'cur' : ''}"></i>`).join('')}</div>`;
  const head = `<div class="row"><button class="btn small ghost" data-act="quit">✕ End</button><span class="grow"></span><span class="muted small">${P.i + 1} / ${P.plan.items.length}</span></div>`;
  const dots = `<div class="setdots">${Array.from({ length: it.sets }, (_, k) => `<i class="${k < P.set - 1 || (P.phase === 'rest' && k === P.set - 1) ? 'done' : k === P.set - 1 ? 'cur' : ''}"></i>`).join('')}</div>`;
  let main = '';
  if (P.phase === 'rest') {
    const upE = nxt ? byId.get(nxt.id) : e;
    main = `<div class="center"><p class="eyebrow">Rest</p><div class="ring"><svg width="190" height="190" viewBox="0 0 200 200"><circle cx="100" cy="100" r="90" fill="none" stroke="#262a34" stroke-width="12"/><circle id="pring" cx="100" cy="100" r="90" fill="none" stroke="#c6ff3d" stroke-width="12" stroke-linecap="round" stroke-dasharray="565" stroke-dashoffset="0"/></svg><div class="num" id="pnum">${P.restTotal}</div></div></div>
      <div class="row"><button class="btn grow" data-act="add15">+15 s</button><button class="btn primary grow" data-act="skiprest">Skip rest</button></div>
      <div class="next">${poster(upE)}<div><span class="muted small">Up next</span><b style="display:block">${esc(nxt ? nxt.name : `${it.name} · set ${P.set + 1}`)}</b><span class="muted small">${esc(nxt ? L.prescriptionLabel(nxt) : (it.kind === 'time' ? it.seconds + 's' : it.reps + ' reps'))}</span></div></div>`;
  } else {
    const timed = it.kind === 'time';
    const loadUI = L.usesLoad(it) ? `<div class="stepper"><button data-act="load-" aria-label="Less weight">−</button><b>${P.load[it.id] || 0} kg</b><button data-act="load+" aria-label="More weight">+</button></div><p class="note center" style="margin:-4px 0 0">${loads[it.id] ? (loads[it.id].hit ? 'Last time was easy: try a bit more.' : 'Stay at your last weight until all reps feel good.') : 'Pick a weight you can control.'}</p>` : '';
    if (coachPref && trackKey) {
      const tk = TR.TRACKERS[trackKey], target = TR.targetFor(it, trackKey);
      main = `${dots}
        <div class="bignum"><span id="repn">0</span><small>of ${target} reps counted${it.perSide && tk.bothSides ? ' (both legs)' : ''} · set ${P.set} of ${it.sets}</small></div>
        <p id="fb" class="center" style="min-height:1.5em;margin:0">${esc(tk.tip)}</p>
        <div class="chips" style="justify-content:center"><span class="muted small" style="align-self:center">Counting:</span>${[-1, 0, 1].map((v) => `<button class="chip ${sens === v ? 'on' : ''}" data-act="sens" data-v="${v}">${TR.SENS[v]}</button>`).join('')}</div>
        ${loadUI}
        <button class="btn primary big" data-act="done">Set done</button>
        <div class="row"><button class="btn small ghost grow" data-act="coach">Camera off</button><button class="btn small ghost grow" data-act="skipex">Skip exercise</button></div>
        <p class="note center" style="margin:0">Experimental. Video stays on your phone and is never saved.</p>`;
    } else main = `${dots}
      ${timed && P.running ? `<div class="ring"><svg width="190" height="190" viewBox="0 0 200 200"><circle cx="100" cy="100" r="90" fill="none" stroke="#262a34" stroke-width="12"/><circle id="pring" cx="100" cy="100" r="90" fill="none" stroke="#c6ff3d" stroke-width="12" stroke-linecap="round" stroke-dasharray="565" stroke-dashoffset="0"/></svg><div class="num" id="pnum">${it.seconds}</div></div>`
        : `<div class="bignum">${timed ? it.seconds + 's' : it.reps}<small>${timed ? 'hold / work' : 'reps'}${it.perSide ? ' · each side' : ''} · set ${P.set} of ${it.sets}</small></div>`}
      ${loadUI}
      ${timed ? (P.running ? '<button class="btn big" data-act="done">Finish early</button>' : '<button class="btn primary big" data-act="startTimer">Start</button>') : '<button class="btn primary big" data-act="done">Set done</button>'}
      ${trackKey ? '<button class="btn" data-act="coach">📷 Count my reps with the camera</button>' : ''}
      <div class="row"><button class="btn small ghost grow" data-act="skipex">Skip exercise</button></div>`;
  }
  overlay.hidden = false;
  const cam = !!(coachPref && trackKey && P.phase === 'work');
  overlay.innerHTML = `<div class="pl">${bar}${head}${cam ? `<div class="camwrap"><div id="camSlot"></div><div class="pip">${clip(e)}</div></div>` : clip(e)}<div class="name">${esc(it.name)}</div><div class="works">${mapForExercise(e, { height: 64 })}<span>${e.p.map(esc).join(', ')}${e.p[0] === 'Chest' ? ' · ' + esc(L.REGION_LABEL[L.chestRegion(e)].toLowerCase()) : ''}${e.q.length ? `<small> + ${e.q.slice(0, 2).map(esc).join(', ')}</small>` : ''}</span></div>${main}</div>`;
  if (cam) mountCam(it, trackKey);
  else if (coachPref && P.phase === 'rest') coach.pause(true); // keep the camera warm between sets
  else coach.stop();
}
function mountCam(it, key) {
  $('#camSlot').appendChild(camBox); camVideo.play().catch(() => {});
  const target = TR.targetFor(it, key);
  const counter = new TR.RepCounter(key, { sens, aspect: camVideo.videoWidth ? camVideo.videoWidth / camVideo.videoHeight : 4 / 3 });
  P.counter = counter;
  const fb = (t) => { const el = $('#fb'); if (el && t) el.textContent = t; };
  let fired = false;
  coach.set(counter, (r) => {
    if (!P || P.counter !== counter) return;
    const n = $('#repn'); if (n) n.textContent = r.reps;
    if (r.feedback) fb(r.feedback);
    if (r.event === 'rep') {
      beep(740, 60); buzz(25); say(String(r.reps));
      if (r.reps >= target && !fired) { fired = true; fb('Set complete'); setTimeout(() => { if (P && P.counter === counter && P.phase === 'work') setDone(); }, 700); }
    }
  });
  if (coach.active) coach.pause(false);
  else {
    fb('Loading the body tracker (one-time download)...');
    coach.start('user', (st) => { if (st === 'camera') fb('Starting camera...'); if (st === 'running') fb(TR.TRACKERS[key].tip); })
      .catch((e) => { fb(explainError(e)); coachPref = false; store.set(K.coach, false); coach.stop(); });
  }
}
function finish() {
  coach.stop(); clearInterval(tick); keepAwake(false); speechSynthesis?.cancel?.();
  const seconds = Math.max(60, Math.round((Date.now() - P.t0) / 1000));
  const totalSets = P.plan.items.reduce((a, i) => a + i.sets, 0);
  const kcal = Math.round(P.plan.kcal * Math.min(1, P.done / Math.max(1, totalSets)));
  history.push({ date: new Date().toISOString(), title: P.plan.title, template: P.plan.template, goal: profile.goal, seconds, sets: P.done, kcal, items: P.plan.items.map((i) => ({ id: i.id, name: i.name })) });
  store.set(K.history, history); store.set(K.loads, loads);
  const t = L.totals(history); beep(784, 160); setTimeout(() => beep(1046, 260), 180); say('Workout complete. Great work.');
  overlay.innerHTML = `<div class="pl celebrate"><div class="confetti" aria-hidden="true">${Array.from({ length: 24 }, (_, k) => `<i style="--x:${(k * 41) % 100}%;--d:${(k % 6) * 0.12}s;--c:${['#c6ff3d', '#ffffff', '#7a9a2a', '#ffb020'][k % 4]}"></i>`).join('')}</div><div class="big">🔥</div><h1>Workout complete</h1><p class="muted">${esc(P.plan.title)}</p>
    <div class="tiles" style="margin-top:20px"><div class="tile"><b>${Math.round(seconds / 60)}</b><span>minutes</span></div><div class="tile"><b>${P.done}</b><span>sets done</span></div><div class="tile"><b>~${kcal}</b><span>kcal</span></div><div class="tile"><b>${L.streakWeeks(history)}</b><span>week streak · ${t.sessions} workouts</span></div></div>
    <div class="spacer"></div><button class="btn primary big" data-act="close">Done</button></div>`;
  P = null;
}
function closePlayer() { coach.stop(); clearInterval(tick); keepAwake(false); try { speechSynthesis.cancel(); } catch { /* ignore */ } P = null; overlay.hidden = true; overlay.innerHTML = ''; route(); }

// ---------- events ----------
document.addEventListener('click', (ev) => {
  const b = ev.target.closest('[data-act]'); if (!b || b.tagName === 'INPUT') return;
  const act = b.dataset.act, v = b.dataset.v;
  if (act === 'goal') { draft.goal = v; draft.step = 1; return vStart(); }
  if (act === 'level') { draft.level = v; draft.step = 2; return vStart(); }
  if (act === 'preset') { draft.gear = [...L.PRESETS[v].gear]; return vStart(); }
  if (act === 'gear') { draft.gear = draft.gear.includes(v) ? draft.gear.filter((x) => x !== v) : [...draft.gear, v]; return vStart(); }
  if (act === 'days') { draft.days = +v; return vStart(); }
  if (act === 'minutes') { draft.minutes = +v; return vStart(); }
  if (act === 'back') { draft.step = Math.max(0, draft.step - 1); return vStart(); }
  if (act === 'next') {
    if (draft.step < 3) { draft.step++; return vStart(); }
    const { step, ...p } = draft; profile = p; store.set(K.profile, profile); draft = null; location.hash = '#/today'; return route();
  }
  if (act === 'edit') { draft = { step: 0, ...profile }; location.hash = '#/start'; return route(); }
  if (act === 'shuffle') { const sh = store.get(K.shuffle, { idx: -1, n: 0 }); store.set(K.shuffle, { idx: history.length, n: (sh.idx === history.length ? sh.n : 0) + 1 }); return vToday(); }
  if (act === 'focus') { if (v) store.set(K.focus, { group: v, idx: history.length }); else store.del(K.focus); store.set(K.shuffle, { idx: history.length, n: 0 }); return vToday(); }
  if (act === 'install') return doInstall();
  if (act === 'noinstall') { store.set(K.noInstall, true); return vToday(); }
  if (act === 'start') return startWorkout();
  if (act === 'muscle') { libState.muscle = v; libState.shown = 40; return vLibrary(); }
  if (act === 'own') { libState.own = !libState.own; libState.shown = 40; return vLibrary(); }
  if (act === 'more') { libState.shown += 40; return vLibrary(); }
  if (act === 'back-lib') return history.length >= 0 && (window.history.length > 1 ? window.history.back() : (location.hash = '#/library'));
  if (act === 'voice') { voiceOn = !voiceOn; store.set(K.voice, voiceOn); if (voiceOn) say('Voice coach on.'); return vMe(); }
  if (act === 'reset') { if (confirm('Erase your plan, history and weights from this device?')) { Object.values(K).forEach(store.del); profile = null; history = []; loads = {}; location.hash = '#/start'; draft = null; route(); } return; }
  if (!P && act !== 'close') return;
  if (act === 'done') return setDone();
  if (act === 'startTimer') { P.running = true; P.endAt = Date.now() + cur().seconds * 1000; buzz(30); return drawPlayer(); }
  if (act === 'skipex') return skipExercise();
  if (act === 'skiprest') return endRest();
  if (act === 'add15') { P.endAt += 15000; P.restTotal += 15; return; }
  if (act === 'coach') { coachPref = !coachPref; store.set(K.coach, coachPref); if (!coachPref) coach.stop(); return drawPlayer(); }
  if (act === 'sens') { sens = +v; store.set(K.sens, sens); if (P.counter) P.counter.setSensitivity(sens); document.querySelectorAll('[data-act=sens]').forEach((x) => x.classList.toggle('on', +x.dataset.v === sens)); return; }
  if (act === 'load+') { const it = cur(); P.load[it.id] = Math.round(((P.load[it.id] || 0) + L.loadStep(it)) * 10) / 10; return drawPlayer(); }
  if (act === 'load-') { const it = cur(); P.load[it.id] = Math.max(0, Math.round(((P.load[it.id] || 0) - L.loadStep(it)) * 10) / 10); return drawPlayer(); }
  if (act === 'quit') { if (confirm('End this workout? Progress so far will not be saved.')) closePlayer(); return; }
  if (act === 'close') return closePlayer();
});
document.addEventListener('input', (ev) => { if (ev.target.dataset?.act === 'weight') { const v = parseFloat(ev.target.value); if (v >= 30 && v <= 250) draft.weightKg = v; } });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { if (coach.active) coach.pause(true); return; }
  if (P) { keepAwake(true); onTick(); if (P.counter && P.phase === 'work' && coach.active) coach.pause(false); }
});

// ---------- boot ----------
(async function boot() {
  $('#previewPill').hidden = MEDIA_MODE !== 'preview';
  const offPill = $('#offPill'), syncNet = () => { offPill.hidden = navigator.onLine; };
  window.addEventListener('online', syncNet); window.addEventListener('offline', syncNet); syncNet();
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) navigator.serviceWorker.register('sw.js').catch(() => {});
  try {
    const r = await fetch('catalog.json'); const data = await r.json();
    cat = data.ex; bySlug = new Map(cat.map((e) => [e.s, e])); byId = new Map(cat.map((e) => [e.i, e]));
  } catch { view.innerHTML = '<div class="card"><h2>Could not load exercises</h2><p class="muted">Check your connection and reload.</p></div>'; return; }
  route();
})();
