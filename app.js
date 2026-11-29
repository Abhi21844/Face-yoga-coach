import {
  EXERCISES, exerciseById, extractFeatures, makeBaseline, thresholdFor, createTracker, createCoach,
  scoreExercise, scoreSession, scoreLabel, computeStreak, dateKey,
  clamp, measureFrame, evaluateFraming, firstProblem, createReadyGate, createRehearsalStats, lightFromPixels, FRAME_RULES,
} from './logic.js';

/* All processing is on-device. The only network requests are for the MediaPipe library and model files. */
const MP_VERSION = '0.10.14';
const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

const $ = (id) => document.getElementById(id);
const el = {
  home: $('home'), session: $('session'), summary: $('summary'), studio: $('studio'),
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
  for (const s of ['home', 'session', 'summary', 'studio']) el[s].hidden = s !== name;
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
const EX_CAM = { video: el.video, stage: el.stage, overlay: el.overlay };
let cam = EX_CAM; // the video/stage/overlay currently in use (exercises or content studio)
async function openCamera(target = EX_CAM, constraints = { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }) {
  cam = target;
  stream = await navigator.mediaDevices.getUserMedia({ video: constraints, audio: false });
  const v = cam.video;
  v.srcObject = stream;
  v.setAttribute('playsinline', ''); v.muted = true;
  await v.play();
  if (!v.videoWidth) await new Promise((r) => v.addEventListener('loadedmetadata', r, { once: true }));
  const { videoWidth: w, videoHeight: h } = v;
  cam.stage.style.setProperty('--ar', (w / h).toFixed(4));
  cam.overlay.width = w; cam.overlay.height = h;
  drawer = null;
  try { wakeLock = await navigator.wakeLock?.request('screen'); } catch (e) { /* optional */ }
}
function closeCamera() {
  cancelAnimationFrame(raf); raf = 0;
  if (stream) stream.getTracks().forEach((t) => t.stop());
  stream = null; cam.video.srcObject = null;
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
  S.phase = 'idle'; ST.phase = 'idle';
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


/* ---------- Content studio: setup check (back camera) and rehearsal (front camera) ---------- */
const ST_CAM = { video: $('sVideo'), stage: $('sStage'), overlay: $('sOverlay') };
const ST = { mode: null, phase: 'idle', gate: null, stats: null, calib: [], calibStart: 0, base: null, lastSmileT: 0, readyShown: false, lastKey: '', startT: 0 };
const studioCoach = createCoach({
  now: () => performance.now() / 1000, speak,
  show: (t) => { $('sCoach').textContent = t; },
});
const lightCanvas = document.createElement('canvas'); lightCanvas.width = 32; lightCanvas.height = 32;
const CHECK_LABELS = {
  visible: 'Whole face in frame', size: 'Distance', side: 'Centred left and right', height: 'Camera height',
  level: 'Head level', turn: 'Facing the lens', pitch: 'Chin height', gaze: 'Eyes on the lens', light: 'Enough light', even: 'Even light',
};
const ADVICE = {
  visible: 'Keep your whole face inside the frame.', size: 'Hold a steady distance from the lens.', side: 'Stay centred in the frame.',
  height: 'Keep the camera at eye level.', level: 'Keep your head level.', turn: 'Face the lens straight on.', pitch: 'Keep your chin level.',
  gaze: 'Look at the lens, not the screen or your notes.', light: 'Improve your light before you film.', even: 'Light your face evenly.',
};

function faceLight(lm, v) {
  try {
    let minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (const p of lm) { if (p.x < minX) minX = p.x; if (p.x > maxX) maxX = p.x; if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y; }
    const sx = clamp(minX) * v.videoWidth, sy = clamp(minY) * v.videoHeight;
    const sw = Math.max(8, (clamp(maxX) - clamp(minX)) * v.videoWidth), sh = Math.max(8, (clamp(maxY) - clamp(minY)) * v.videoHeight);
    const ctx = lightCanvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(v, sx, sy, sw, sh, 0, 0, 32, 32);
    return lightFromPixels(ctx.getImageData(0, 0, 32, 32).data, 32, 32);
  } catch (e) { return null; } // light check is a bonus: skip it if the browser blocks pixel reads
}

function drawGuide(ctx, w, h, ok) {
  ctx.clearRect(0, 0, w, h);
  const R = FRAME_RULES;
  ctx.save();
  ctx.lineWidth = Math.max(2, w / 360);
  // thirds
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  for (const f of [1 / 3, 2 / 3]) { ctx.beginPath(); ctx.moveTo(w * f, 0); ctx.lineTo(w * f, h); ctx.moveTo(0, h * f); ctx.lineTo(w, h * f); ctx.stroke(); }
  // zones that Reels / Shorts cover with buttons and captions
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(0, h * 0.78, w, h * 0.22); ctx.fillRect(w * 0.86, h * 0.45, w * 0.14, h * 0.33);
  ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.font = `${Math.round(w / 30)}px sans-serif`; ctx.textAlign = 'center';
  ctx.fillText('app buttons / captions', w * 0.5, h * 0.9);
  // target for the face
  const cy = (R.eyeY[0] + R.eyeY[1]) / 2 + 0.04, rx = w * ((R.width[0] + R.width[1]) / 4), ry = rx * 1.3;
  ctx.setLineDash([w / 28, w / 40]); ctx.strokeStyle = ok ? '#7cd4a8' : 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(3, w / 220);
  ctx.beginPath(); ctx.ellipse(w * 0.5, h * cy, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function renderChecks(items) {
  const ul = $('sChecks');
  if (ul.children.length !== items.length) {
    ul.textContent = '';
    for (let i = 0; i < items.length; i++) { const li = document.createElement('li'); li.innerHTML = '<span class="dot"></span><span class="lbl"></span>'; ul.append(li); }
  }
  items.forEach((it, i) => {
    const li = ul.children[i];
    li.className = it.ok ? 'ok' : 'bad';
    li.firstChild.textContent = it.ok ? '✓' : '!';
    li.lastChild.textContent = it.ok ? CHECK_LABELS[it.key] : it.text;
  });
}

async function startStudio(mode) {
  $('homeError').hidden = true;
  ST.mode = mode; ST.phase = 'loading'; ST.gate = createReadyGate({ holdSeconds: 1.5 });
  ST.stats = createRehearsalStats(); ST.calib = []; ST.calibStart = 0; ST.base = null; ST.readyShown = false; ST.lastSmileT = 0;
  studioCoach.reset();
  const rear = mode === 'setup';
  ST_CAM.stage.classList.toggle('rear', rear);
  $('sTitle').textContent = rear ? 'Setup check' : 'Rehearsal';
  $('sPill').textContent = rear ? 'Back camera · 9:16' : 'Front camera';
  $('sHelp').textContent = rear
    ? 'Prop the phone where you will film, then step in front of it. Listen for the voice prompts.'
    : 'Say your lines out loud. I will watch your framing and where you look.';
  $('sResult').hidden = true; $('sCard').hidden = false; $('sAgain').hidden = true; $('sEnd').textContent = 'End';
  $('sChecks').textContent = ''; $('sCoach').textContent = 'Getting ready…';
  const constraints = rear
    ? { facingMode: { ideal: 'environment' }, width: { ideal: 720 }, height: { ideal: 1280 } }
    : { facingMode: 'user', width: { ideal: 720 }, height: { ideal: 1280 } };
  const camP = openCamera(ST_CAM, constraints); // inside the tap, as iOS requires
  speak(''); // unlock speech on iOS
  show('studio');
  $('sMsg').innerHTML = 'Starting camera…<small>Allow camera access when asked</small>';
  try { await camP; $('sMsg').innerHTML = 'Loading face model…<small>Runs on your phone, nothing is uploaded</small>'; await loadLandmarker(); }
  catch (e) { failSession(e); return; }
  lastVT = -1; ST.startT = performance.now() / 1000;
  if (rear) { ST.phase = 'check'; $('sMsg').innerHTML = ''; studioCoach.say('Step in front of the camera.', { priority: true }); }
  else { ST.phase = 'calibrating'; $('sMsg').innerHTML = 'Relax your face<small>Look at the camera</small>'; studioCoach.say('Relax your face and look at the camera.', { priority: true }); }
  raf = requestAnimationFrame(studioTick);
}

function studioTick() {
  raf = requestAnimationFrame(studioTick);
  const v = ST_CAM.video;
  if (!landmarker || v.readyState < 2 || v.currentTime === lastVT) return;
  lastVT = v.currentTime;
  const nowMs = performance.now(), t = nowMs / 1000;
  let res;
  try { res = landmarker.detectForVideo(v, nowMs); } catch (e) { return; }
  const lm = res.faceLandmarks && res.faceLandmarks[0];
  const ctx = ST_CAM.overlay.getContext('2d'), W = ST_CAM.overlay.width, H = ST_CAM.overlay.height;
  if (ST.phase === 'done') return;

  if (!lm) {
    drawGuide(ctx, W, H, false);
    ST.gate.reset(); ST.readyShown = false;
    if (ST.phase === 'running') ST.stats.addNoFace();
    if (ST.phase === 'calibrating') { ST.calib = []; ST.calibStart = 0; }
    $('sMsg').className = 'stage-msg'; $('sMsg').innerHTML = ST.phase === 'loading' ? '' : 'I can\'t see your face<small>Step into the frame</small>';
    studioCoach.say('I can\'t see your face. Step into the frame.', { key: 'noface', gap: 6 });
    return;
  }
  const cats = (res.faceBlendshapes && res.faceBlendshapes[0] && res.faceBlendshapes[0].categories) || [];
  const bs = {}; for (const c of cats) bs[c.categoryName] = c.score;
  const dims = { w: v.videoWidth, h: v.videoHeight };
  const f = extractFeatures(lm, bs, dims);

  if (ST.phase === 'calibrating') {
    drawGuide(ctx, W, H, false);
    if (!ST.calibStart) ST.calibStart = t;
    ST.calib.push(f);
    if (t - ST.calibStart >= 2 && ST.calib.length >= 10) {
      ST.base = makeBaseline(ST.calib); ST.phase = 'running'; ST.startT = t;
      $('sMsg').innerHTML = '';
      studioCoach.say('Go ahead. Start your take.', { priority: true });
    }
    return;
  }

  const m = measureFrame(lm, bs, dims);
  const light = faceLight(lm, v);
  const items = evaluateFraming(m, light, { checkGaze: true });
  const problem = firstProblem(items);
  drawGuide(ctx, W, H, !problem);
  renderChecks(items);
  const msg = $('sMsg');

  if (ST.mode === 'setup') {
    const ready = ST.gate.update(!problem, t);
    if (ready) {
      if (!ST.readyShown) { ST.readyShown = true; msg.className = 'stage-msg ready'; msg.innerHTML = 'Ready ✓<small>Lock the phone, then open your camera app</small>'; }
      studioCoach.say('You are set. Keep the phone where it is, then open your camera app and record.', { key: 'ready', gap: 25, priority: true });
    } else {
      if (ST.readyShown && problem) { ST.readyShown = false; msg.className = 'stage-msg'; msg.innerHTML = ''; }
      if (problem) studioCoach.say(problem.text, { key: problem.key, gap: 5 });
    }
    return;
  }

  // rehearsal
  const smile = clamp(f.smile - ST.base.smile);
  if (smile > 0.15) ST.lastSmileT = t;
  ST.stats.add({ items, smile });
  $('sPill').textContent = `Front camera · ${Math.floor(t - ST.startT)}s`;
  if (problem) studioCoach.say(problem.text, { key: problem.key, gap: 6 });
  else if (t - Math.max(ST.lastSmileT, ST.startT) > 12) studioCoach.say('Bring a little more energy. Try a smile.', { key: 'energy', gap: 20 });
}

function endStudio() {
  const wasRehearsal = ST.mode === 'rehearse' && ST.phase === 'running';
  ST.phase = 'done';
  closeCamera();
  try { speechSynthesis.cancel(); } catch (e) { /* ignore */ }
  if (!wasRehearsal) { ST.phase = 'idle'; renderHome(); show('home'); return; }
  const r = ST.stats.result();
  const list = $('sResultList'); list.textContent = '';
  const row = (a, b) => { const li = document.createElement('li'); li.innerHTML = '<span></span><span class="r"></span>'; li.firstChild.textContent = a; li.lastChild.textContent = b; list.append(li); };
  row('Framed well', `${r.onCameraPct}% of the take`);
  row('Eyes on the lens', `${r.lensPct}%`);
  row('Smile energy', r.avgSmile > 0.3 ? 'High' : r.avgSmile > 0.12 ? 'Good' : 'Low');
  if (r.noFacePct > 5) row('Out of frame', `${r.noFacePct}%`);
  $('sAdvice').textContent = r.frames < 20 ? 'That take was too short to judge. Try again with a longer run.'
    : r.topProblem ? `Biggest thing to fix: ${ADVICE[r.topProblem]}`
    : 'Great take. Your framing and eye contact stayed steady.';
  $('sCard').hidden = true; $('sResult').hidden = false; $('sAgain').hidden = false; $('sEnd').textContent = 'Done';
  ST.phase = 'summary';
  studioCoach.reset(); studioCoach.say(r.frames < 20 ? 'Take finished.' : `Take finished. You were framed well ${r.onCameraPct} percent of the time.`, { priority: true });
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
$('btnSetup').onclick = () => startStudio('setup');
$('btnRehearse').onclick = () => startStudio('rehearse');
$('sEnd').onclick = () => { if (ST.phase === 'summary') { ST.phase = 'idle'; renderHome(); show('home'); } else endStudio(); };
$('sAgain').onclick = () => startStudio('rehearse');
$('btnSkip').onclick = () => { if (S.phase === 'active' || S.phase === 'intro') advance(); };
$('btnEnd').onclick = endSession;
$('btnAgain').onclick = () => startSession(S.plan.map((e) => e.id));
$('btnHome').onclick = () => { renderHome(); show('home'); };
document.addEventListener('visibilitychange', () => {
  if (document.hidden && S.phase !== 'idle') endSession(); // camera stops when the app is backgrounded
  if (document.hidden && (ST.phase === 'check' || ST.phase === 'running' || ST.phase === 'calibrating' || ST.phase === 'loading')) endStudio();
});

renderHome();
