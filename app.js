import {
  EXERCISES, exerciseById, extractFeatures, makeBaseline, thresholdFor, createTracker, createCoach,
  scoreExercise, scoreSession, scoreLabel, computeStreak, dateKey,
} from './logic.js';

/* All processing is on-device. The only network requests are for the MediaPipe library and model files. */
const MP_VERSION = '0.10.14';
const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const $ = (id) => document.getElementById(id);
const el = {
  home: $('home'), session: $('session'), summary: $('summary'),
  video: $('video'), overlay: $('overlay'), stage: $('stage'), stepPill: $('stepPill'), stageMsg: $('stageMsg'),
  exName: $('exName'), exHow: $('exHow'), coachText: $('coachText'), repDots: $('repDots'), repText: $('repText'),
  holdText: $('holdText'), holdFill: $('holdFill'), meterFill: $('meterFill'), meterMark: $('meterMark'),
  sens: $('sens'), sensVal: $('sensVal'),
};

/* ---------- Safe storage (localStorage may be missing, blocked or full) ---------- */
const mem = {};
const store = {
  get(key, fallback) {
    try { const v = localStorage.getItem(key); if (v != null) return JSON.parse(v); } catch (e) { /* ignore */ }
    return key in mem ? mem[key] : fallback;
  },
  set(key, val) {
    mem[key] = val;
    try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; }
  },
};
const storageOk = store.set('fyc.test', 1);

/* ---------- Theme & sound ---------- */
let theme = store.get('fyc.theme', 'auto');
function applyTheme() {
  if (theme === 'auto') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.dataset.theme = theme;
  $('btnTheme').setAttribute('aria-label', `Theme: ${theme}`);
  $('btnTheme').textContent = theme === 'light' ? '☀' : theme === 'dark' ? '☾' : '◐';
}
$('btnTheme').onclick = () => { theme = { auto: 'light', light: 'dark', dark: 'auto' }[theme]; store.set('fyc.theme', theme); applyTheme(); };
applyTheme();

let muted = store.get('fyc.muted', false);
function applyMute() {
  $('btnSound').textContent = muted ? '🔇' : '🔊';
  $('btnSound').classList.toggle('off', muted);
  $('btnSound').setAttribute('aria-label', muted ? 'Voice coaching off' : 'Voice coaching on');
  if (muted) try { speechSynthesis.cancel(); } catch (e) { /* ignore */ }
}
$('btnSound').onclick = () => { muted = !muted; store.set('fyc.muted', muted); applyMute(); };
applyMute();

/* ---------- Coach (speech + on-screen text) ---------- */
function speak(text) {
  if (muted || !('speechSynthesis' in window)) return;
  try {
    speechSynthesis.cancel(); // never queue up a backlog of old lines
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US'; u.rate = 0.95;
    speechSynthesis.speak(u);
  } catch (e) { /* speech is a bonus, never fatal */ }
}
const coach = createCoach({
  now: () => performance.now() / 1000,
  speak,
  show: (t) => { el.coachText.textContent = t; },
});

/* ---------- Sensitivity per exercise ---------- */
const sensStore = () => store.get('fyc.sens', {});
const getSens = (ex) => sensStore()[ex.id] ?? ex.defaultSensitivity;
const setSens = (ex, v) => store.set('fyc.sens', { ...sensStore(), [ex.id]: v });

/* ---------- History & streak ---------- */
const getHistory = () => { const h = store.get('fyc.history', []); return Array.isArray(h) ? h : []; };
function renderHome() {
  const streak = computeStreak(getHistory());
  $('streakNum').textContent = streak;
  $('streakUnit').textContent = streak === 1 ? 'day' : 'days';
  const doneToday = getHistory().some((h) => h.date === dateKey());
  $('streakNote').textContent = streak === 0
    ? 'Finish one session to start your streak.'
    : doneToday ? 'Done for today. Lovely work.' : 'Practise today to keep it going.';
  $('storageNote').hidden = storageOk;
  const list = $('exerciseList');
  list.textContent = '';
  for (const ex of EXERCISES) {
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.innerHTML = `<span class="em">${ex.icon}</span><span class="t"></span><span class="d"></span>`;
    b.querySelector('.t').textContent = ex.name;
    b.querySelector('.d').textContent = `${ex.goal} reps · hold ${ex.holdSeconds}s`;
    b.onclick = () => startSession([ex.id]);
    li.append(b); list.append(li);
  }
}

/* ---------- Screens ---------- */
function show(name) {
  for (const s of ['home', 'session', 'summary']) el[s].hidden = s !== name;
  window.scrollTo(0, 0);
}

/* ---------- MediaPipe ---------- */
let landmarker = null, DrawingUtilsCls = null, FaceLandmarkerCls = null, drawer = null;
async function loadLandmarker() {
  if (landmarker) return;
  const vision = await import(`${MP_BASE}/vision_bundle.mjs`);
  const fileset = await vision.FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
  const make = (delegate) => vision.FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: MODEL_URL, delegate },
    runningMode: 'VIDEO', numFaces: 1, outputFaceBlendshapes: true,
  });
  try { landmarker = await make('GPU'); } catch (e) { landmarker = await make('CPU'); }
  DrawingUtilsCls = vision.DrawingUtils; FaceLandmarkerCls = vision.FaceLandmarker;
}

let stream = null, wakeLock = null;
async function openCamera() {
  stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false,
  });
  el.video.srcObject = stream;
  el.video.setAttribute('playsinline', ''); el.video.muted = true;
  await el.video.play();
  if (!el.video.videoWidth) await new Promise((r) => el.video.addEventListener('loadedmetadata', r, { once: true }));
  const { videoWidth: w, videoHeight: h } = el.video;
  el.stage.style.setProperty('--ar', (w / h).toFixed(4));
  el.overlay.width = w; el.overlay.height = h;
  drawer = null;
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (e) { /* optional */ }
}
function closeCamera() {
  cancelAnimationFrame(raf); raf = 0;
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null; el.video.srcObject = null;
  try { wakeLock?.release(); } catch (e) { /* ignore */ }
  wakeLock = null;
}

/* ---------- Session state ---------- */
const S = {
  phase: 'idle', // loading | calibrating | intro | active | idle
  plan: [], idx: 0, ex: null, tracker: null, baseline: null, calib: [], calibStart: 0,
  results: [], threshold: 0.4, smooth: 0, phaseUntil: 0, activeStart: 0, faceSeen: false, lastFaceT: 0,
};
let raf = 0, lastVT = -1, lastF = null;
if (location.search.includes('debug')) window.__fyc = { S, features: () => lastF }; // test hook, inert otherwise

function setMsg(html) { el.stageMsg.innerHTML = html || ''; }

async function startSession(ids) {
  el.home.querySelector('#homeError').hidden = true;
  S.plan = (ids || EXERCISES.map((e) => e.id)).map(exerciseById);
  S.idx = 0; S.results = []; S.baseline = null; S.calib = []; S.phase = 'loading';
  coach.reset();
  // These calls run synchronously inside the tap, which is what iOS needs to allow camera + speech.
  const camP = openCamera();
  speak(''); coach.say('Hello. Let\'s begin.', { priority: true });
  show('session');
  prepareStageForExercise(S.plan[0]);
  el.stepPill.textContent = '';
  setMsg('Starting camera…<small>Allow camera access when asked</small>');
  try {
    await camP;
    setMsg('Loading face model…<small>Runs on your phone, nothing is uploaded</small>');
    await loadLandmarker();
  } catch (e) {
    failSession(e);
    return;
  }
  S.phase = 'calibrating'; S.calib = []; S.calibStart = 0;
  coach.say('Relax your face and look at the camera.', { priority: true });
  setMsg('Relax your face<small>Look at the camera</small>');
  lastVT = -1;
  raf = requestAnimationFrame(tick);
}

function failSession(e) {
  console.error(e);
  closeCamera();
  S.phase = 'idle';
  let msg = 'Something went wrong starting the camera.';
  if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) msg = 'Camera access was blocked. On iPhone: Settings › Safari › Camera, set to Ask or Allow, then try again.';
  else if (e && e.name === 'NotFoundError') msg = 'No camera was found on this device.';
  else if (!navigator.mediaDevices) msg = 'This browser can\'t open the camera. Please use Safari on iPhone (iOS 14.3 or later).';
  else if (e && /fetch|import|network|load/i.test(String(e.message || e))) msg = 'Could not load the face model. Check your internet connection and try again.';
  show('home');
  const box = $('homeError');
  box.textContent = msg; box.hidden = false;
}

function prepareStageForExercise(ex) {
  el.exName.textContent = ex.name;
  el.exHow.textContent = ex.instruction;
  el.stepPill.textContent = S.plan.length > 1 ? `${S.idx + 1} of ${S.plan.length}` : '';
  const sens = getSens(ex);
  el.sens.value = sens; el.sensVal.textContent = sens;
  S.threshold = thresholdFor(ex, sens);
  el.meterMark.style.left = `${S.threshold * 100}%`;
  el.repDots.textContent = '';
  for (let i = 0; i < ex.goal; i++) el.repDots.append(document.createElement('i'));
  updateHud(0, null);
}

function enterIntro() {
  S.ex = S.plan[S.idx];
  prepareStageForExercise(S.ex);
  S.tracker = createTracker({ holdSeconds: S.ex.holdSeconds, goal: S.ex.goal, countOn: S.ex.countOn });
  S.smooth = 0;
  S.phase = 'intro';
  S.phaseUntil = performance.now() + 4500;
  coach.say(`${S.ex.name}. ${S.ex.cue}`, { priority: true, gap: 0 });
  setMsg(`${S.ex.name}<small>${S.ex.instruction}</small>`);
}

function beginActive() {
  S.phase = 'active';
  S.activeStart = performance.now();
  setMsg('');
  updateHud(0, S.tracker);
}

function advance() {
  if (S.ex && S.tracker) S.results.push({ id: S.ex.id, name: S.ex.name, reps: S.tracker.reps, goal: S.ex.goal, bestHold: S.tracker.bestHold });
  S.idx++;
  S.ex = null;
  if (S.idx >= S.plan.length) finishSession(); else enterIntro();
}

function finishSession() {
  S.phase = 'idle';
  closeCamera();
  const score = scoreSession(S.results);
  const anyRep = S.results.some((r) => r.reps > 0);
  if (anyRep) {
    const h = getHistory();
    h.push({ date: dateKey(), ts: Date.now(), score, exercises: S.results.map(({ id, reps, goal }) => ({ id, reps, goal })) });
    store.set('fyc.history', h.slice(-365));
  }
  const streak = computeStreak(getHistory());
  $('scoreNum').textContent = score;
  $('scoreRing').style.setProperty('--p', score);
  $('scoreLabel').textContent = scoreLabel(score);
  $('sumStreak').textContent = anyRep
    ? `🔥 ${streak}-day streak`
    : 'No reps counted this time. Try raising the sensitivity.';
  const list = $('sumList'); list.textContent = '';
  for (const r of S.results) {
    const li = document.createElement('li');
    li.innerHTML = '<span></span><span class="r"></span>';
    li.firstChild.textContent = r.name;
    li.lastChild.textContent = `${r.reps}/${r.goal} reps · best hold ${r.bestHold.toFixed(1)}s · ${scoreExercise(r.reps, r.goal)}`;
    list.append(li);
  }
  coach.reset();
  coach.say(anyRep ? `Session complete. Your score is ${score}.` : 'Session finished.', { priority: true });
  show('summary');
}

function endSession() {
  S.phase = 'idle';
  closeCamera();
  try { speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  renderHome(); show('home');
}

/* ---------- Frame loop ---------- */
function tick() {
  raf = requestAnimationFrame(tick);
  const nowMs = performance.now();

  // time-based phase changes run every frame, with or without a face
  if (S.phase === 'intro' && nowMs >= S.phaseUntil) beginActive();
  if (S.phase === 'active' && nowMs - S.activeStart > 90000) {
    coach.say('Let\'s move on.', { priority: true });
    advance();
    return;
  }
  if (!landmarker || el.video.readyState < 2 || el.video.currentTime === lastVT) return;
  lastVT = el.video.currentTime;

  let res;
  try { res = landmarker.detectForVideo(el.video, nowMs); } catch (e) { return; }
  const lm = res.faceLandmarks && res.faceLandmarks[0];
  drawMesh(lm);
  const t = nowMs / 1000;

  if (!lm) {
    if (S.faceSeen && t - S.lastFaceT > 0.8) S.faceSeen = false;
    if (S.phase === 'calibrating') { S.calib = []; S.calibStart = 0; }
    if (S.phase === 'active') {
      S.tracker.update(null, t, S.threshold);
      updateHud(0, S.tracker);
      if (!S.faceSeen) coach.say('I can\'t see your face. Move into the frame.', { key: 'noface', gap: 6 });
    } else if (S.phase === 'calibrating') setMsg('Move your face into view');
    return;
  }
  S.faceSeen = true; S.lastFaceT = t;

  const cats = (res.faceBlendshapes && res.faceBlendshapes[0] && res.faceBlendshapes[0].categories) || [];
  const bs = {}; for (const c of cats) bs[c.categoryName] = c.score;
  const f = extractFeatures(lm, bs, { w: el.video.videoWidth, h: el.video.videoHeight });

  lastF = f;
  if (S.phase === 'calibrating') {
    if (!S.calibStart) { S.calibStart = t; setMsg('Relax your face<small>Look at the camera</small>'); }
    S.calib.push(f);
    if (t - S.calibStart >= 2 && S.calib.length >= 10) {
      S.baseline = makeBaseline(S.calib);
      enterIntro();
    }
    return;
  }
  if (S.phase !== 'active') return;

  const { score: raw, hint } = S.ex.score(f, S.baseline);
  S.smooth = S.smooth * 0.5 + raw * 0.5;
  const events = S.tracker.update(S.smooth, t, S.threshold);
  coachFrame(events, hint);
  updateHud(S.smooth, S.tracker);
  if (events.includes('goal')) { const done = S.ex; setTimeout(() => { if (S.phase === 'active' && S.ex === done) advance(); }, 2800); }
}

function drawMesh(lm) {
  const ctx = el.overlay.getContext('2d');
  ctx.clearRect(0, 0, el.overlay.width, el.overlay.height);
  if (!lm || !DrawingUtilsCls) return;
  drawer = drawer || new DrawingUtilsCls(ctx);
  drawer.drawConnectors(lm, FaceLandmarkerCls.FACE_LANDMARKS_TESSELATION, { color: 'rgba(255,255,255,0.22)', lineWidth: 0.6 });
  drawer.drawConnectors(lm, FaceLandmarkerCls.FACE_LANDMARKS_CONTOURS, { color: 'rgba(255,255,255,0.45)', lineWidth: 1 });
}

function coachFrame(events, hint) {
  const ex = S.ex, tr = S.tracker;
  if (events.includes('goal')) {
    coach.say(`Nice, ${tr.reps} reps done.`, { priority: true, gap: 0 });
    return;
  }
  if (events.includes('rep')) {
    coach.say(ex.countOn === 'hold' ? `Nice. ${tr.reps} done. Relax.` : `Nice. ${tr.reps} done.`, { key: 'rep', gap: 0, priority: true });
  } else if (events.includes('holdreached')) {
    coach.say('Now relax.', { key: 'relax', gap: 2, priority: true });
  } else if (events.includes('early')) {
    coach.say('Hold a little longer.', { key: 'early', gap: 5 });
  } else if (events.includes('holdstart')) {
    coach.say(`Hold for ${ex.holdSeconds} more seconds.`, { key: 'hold', gap: 4 });
  }
  if (tr.state === 'holding' && ex.holdSeconds - tr.hold <= 1 && ex.holdSeconds > 1.5 && tr.hold < ex.holdSeconds) {
    coach.say('Just one more second.', { key: 'last', gap: 3 });
  }
  if (tr.state === 'idle') {
    if (hint) coach.say(hint, { key: 'hint', gap: 6 });
    else if (S.smooth < S.threshold * 0.5) coach.say(ex.tips.low, { key: 'tip', gap: 7 });
    else if (S.smooth < S.threshold) coach.say(ex.tips.near, { key: 'tip', gap: 7 });
  }
}

function updateHud(score, tr) {
  el.meterFill.style.width = `${Math.min(1, score) * 100}%`;
  el.meterFill.classList.toggle('on', score >= S.threshold);
  const hold = tr ? Math.min(tr.hold, tr.holdSeconds) : 0;
  const total = (tr && tr.holdSeconds) || (S.ex && S.ex.holdSeconds) || 0;
  el.holdFill.style.width = total ? `${(hold / total) * 100}%` : '0%';
  el.holdText.textContent = `${hold.toFixed(1)} / ${total} s`;
  const reps = tr ? tr.reps : 0, goal = (tr && tr.goal) || (S.ex && S.ex.goal) || 0;
  [...el.repDots.children].forEach((d, i) => d.classList.toggle('on', i < reps));
  el.repText.textContent = `${Math.min(reps, goal)} of ${goal} reps`;
}

/* ---------- Controls ---------- */
el.sens.addEventListener('input', () => {
  const ex = S.ex || S.plan[S.idx];
  if (!ex) return;
  const v = parseFloat(el.sens.value);
  el.sensVal.textContent = v;
  setSens(ex, v);
  S.threshold = thresholdFor(ex, v);
  el.meterMark.style.left = `${S.threshold * 100}%`;
});
$('btnStart').onclick = () => startSession();
$('btnSkip').onclick = () => { if (S.phase === 'active' || S.phase === 'intro') advance(); };
$('btnEnd').onclick = endSession;
$('btnAgain').onclick = () => startSession(S.plan.map((e) => e.id));
$('btnHome').onclick = () => { renderHome(); show('home'); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden && S.phase !== 'idle') endSession(); // camera stops when the app is backgrounded
});

renderHome();
