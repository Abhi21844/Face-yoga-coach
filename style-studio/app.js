// Show any unexpected error on screen, so a screenshot tells us what went wrong.
const VERSION = '2026.12.25-c';
function showFatal(msg) {
  let b = document.getElementById('errBanner');
  if (!b) { b = document.createElement('div'); b.id = 'errBanner'; b.className = 'err-banner'; b.setAttribute('role', 'alert'); document.body.prepend(b); }
  b.textContent = `Something went wrong: ${msg} (app version ${VERSION}). Please send a screenshot of this.`;
}
window.addEventListener('error', (e) => showFatal(e.message || String(e.error)));
window.addEventListener('unhandledrejection', (e) => showFatal((e.reason && e.reason.message) || String(e.reason)));
import * as L from './logic.js';
import * as W from './wardrobe.js';
import { WHATIF, OCCASIONS, GOALS, AVOIDS, BUDGETS } from './data.js';
import { HAIR_TEXTURE, HAIR_DENSITY, BEARD_GROWTH, BUILD, FACE_SHAPES, HAIR_COLORS, EYE_COLORS, QUIZ, SETTINGS, SEASONS, GLASSES_STYLES } from './data.js';

const MP_VERSION = '0.10.14';
const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VERSION}`;
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const POSE_MODEL = 'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task';

const $ = (id) => document.getElementById(id);
const DEMO = new URLSearchParams(location.search).get('demo');

/* ---------- Profile (kept in localStorage, never the photo) ---------- */
const KEY = 'ss.profile.v1';
const fresh = () => ({
  done: false, presentation: 'men', texture: 'straight', density: 'full', growth: 'medium', build: 'average', unit: 'cm', heightCm: null,
  consult: { occasion: 'everyday', goals: [], budget: 'mid', avoid: [] },
  face: null, colors: null, quiz: { answers: [null, null, null, null], setting: null }, body: null, proportion: null,
});
const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } }, del(k) { try { localStorage.removeItem(k); } catch { /* ignore */ } } };
// Kiosk mode (?kiosk=1) is for a shared store tablet: nothing is saved, and it resets itself when idle.
const KIOSK = new URLSearchParams(location.search).get('kiosk');
function sane(p) {
  const ok = p && typeof p === 'object' && ['men', 'women', 'mix'].includes(p.presentation)
    && Array.isArray(p.quiz && p.quiz.answers) && p.quiz.answers.length === 4;
  if (!ok) return fresh();
  const faceOk = p.face && FACE_SHAPES[p.face.shape] && ['soft', 'medium', 'strong'].includes(p.face.jawStrength);
  const c = p.colors, colOk = c && c.skinLab && [c.skinLab.L, c.skinLab.a, c.skinLab.b].every(Number.isFinite) && ['cool', 'neutral', 'warm'].includes(c.undertone) && HAIR_COLORS.some((h) => h.id === c.hair) && EYE_COLORS.some((e) => e.id === c.eye);
  const out = { ...fresh(), ...p };
  const cs = p.consult;
  out.consult = cs && typeof cs === 'object' ? { occasion: OCCASIONS.some((o) => o[0] === cs.occasion) ? cs.occasion : 'everyday', goals: Array.isArray(cs.goals) ? cs.goals.filter((g) => GOALS.some((x) => x[0] === g)) : [], budget: BUDGETS.some((b) => b[0] === cs.budget) ? cs.budget : 'mid', avoid: Array.isArray(cs.avoid) ? cs.avoid.filter((v) => AVOIDS.some((x) => x[0] === v)) : [] } : fresh().consult;
  if (!faceOk || !colOk) { out.face = null; out.colors = null; out.done = false; }
  if (!HAIR_TEXTURE[out.texture]) out.texture = 'straight';
  if (!HAIR_DENSITY[out.density]) out.density = 'full';
  if (!BEARD_GROWTH[out.growth]) out.growth = 'medium';
  if (!BUILD[out.build]) out.build = 'average';
  return out;
}
let P = (() => { if (KIOSK) return fresh(); try { return sane(JSON.parse(store.get(KEY) || 'null')); } catch { return fresh(); } })();
const save = () => { if (!KIOSK) store.set(KEY, JSON.stringify(P)); };

// Session-only state (photo stays in memory)
const tryState = { style: null, frame: null, custom: null };
const S = { quick: false, autoplay: false, step: 1, photo: null, lm: null, manual: false, detected: null, warning: '', tab: 'look', R: null };

/* ---------- Helpers ---------- */
function chipGroup(el, options, value, onPick) {
  el.innerHTML = '';
  for (const [val, label] of options) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.textContent = label;
    b.setAttribute('aria-pressed', String(val === value));
    b.onclick = () => { onPick(val); chipGroup(el, options, val, onPick); };
    el.append(b);
  }
}
function multiChips(el, options, values, onChange) {
  el.innerHTML = '';
  for (const [val, label] of options) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = label;
    b.setAttribute('aria-pressed', String(values.includes(val)));
    b.onclick = () => { const i = values.indexOf(val); if (i >= 0) values.splice(i, 1); else values.push(val); onChange(values); b.setAttribute('aria-pressed', String(values.includes(val))); };
    el.append(b);
  }
}
function swatchGroup(el, options, value, onPick, labelled = false) {
  el.innerHTML = '';
  for (const [val, label, hex] of options) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'sw'; b.style.background = hex; b.title = label; b.setAttribute('aria-label', label);
    b.setAttribute('aria-pressed', String(val === value));
    b.onclick = () => { onPick(val); swatchGroup(el, options, val, onPick, labelled); };
    if (labelled) { const w = document.createElement('span'); w.className = 'sw-label'; w.append(b, label); el.append(w); } else el.append(b);
  }
}
const dots = (arr) => `<div class="pal">${arr.map((c) => `<i style="background:${c.h}" title="${c.n}"></i>`).join('')}</div>`;
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- MediaPipe (loaded lazily, runs on-device) ---------- */
let vision = null, faceLm = null, poseLm = null;
async function loadVision() {
  if (vision) return vision;
  const mod = await import(`${MP_BASE}/vision_bundle.mjs`);
  vision = { mod, fileset: await mod.FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`) };
  return vision;
}
async function make(Cls, model, extra) {
  const v = await loadVision();
  const opts = (delegate) => Cls.createFromOptions(v.fileset, { baseOptions: { modelAssetPath: model, delegate }, runningMode: 'IMAGE', ...extra });
  try { return await opts('GPU'); } catch { return await opts('CPU'); }
}
async function loadFace() { if (!faceLm) { const v = await loadVision(); faceLm = await make(v.mod.FaceLandmarker, FACE_MODEL, { numFaces: 1 }); } return faceLm; }
async function loadPose() { if (!poseLm) { const v = await loadVision(); poseLm = await make(v.mod.PoseLandmarker, POSE_MODEL, { numPoses: 1 }); } return poseLm; }

/* ---------- Theme ---------- */
const THEMES = ['auto', 'light', 'dark'];
function applyTheme(t) {
  if (t === 'auto') document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', t);
  $('btnTheme').setAttribute('aria-label', `Theme: ${t}`); $('btnTheme').title = `Theme: ${t}`;
}
let theme = store.get('ss.theme') || 'auto'; applyTheme(theme);
$('btnTheme').onclick = () => { theme = THEMES[(THEMES.indexOf(theme) + 1) % 3]; store.set('ss.theme', theme); applyTheme(theme); };

/* ---------- Screens ---------- */
function showScreen(name) {
  stopSpeech();
  for (const s of ['welcome', 'wizard', 'results']) $(s).hidden = s !== name;
  $('tabbar').hidden = name !== 'results';
  $('btnRestart').hidden = name === 'welcome';
  window.scrollTo(0, 0);
}
$('btnStart').onclick = () => { S.quick = true; S.step = 2; showScreen('wizard'); renderStep(); };
$('btnContinue').onclick = () => showResults('today');
$('btnRestart').onclick = () => {
  if (!confirm('Start over? This clears your saved style profile from this device.')) return;
  resetAll();
};
if (P.done && P.face && P.colors && !KIOSK) $('btnContinue').hidden = false;
function resetAll() {
  stopCamera(); store.del(KEY); P = fresh(); Object.assign(S, { photo: null, lm: null, manual: false, detected: null, warning: '', script: null, R: null });
  tryState.style = tryState.frame = tryState.custom = null;
  $('btnContinue').hidden = true; showScreen('welcome');
}
if (KIOSK) {
  let idle; const arm = () => { clearTimeout(idle); idle = setTimeout(() => { if (!$('welcome').hidden) return; resetAll(); }, 120000); };
  for (const ev of ['pointerdown', 'keydown', 'touchstart']) window.addEventListener(ev, arm, { passive: true });
  arm();
}

/* ---------- Wizard ---------- */
const STEPS = 5;
function renderStep() {
  $('wizard').classList.toggle('quick', S.quick && S.step === 2);
  for (let i = 1; i <= STEPS; i++) $('step' + i).hidden = i !== S.step;
  $('stepLabel').textContent = `Step ${S.step} of ${STEPS}`;
  $('barFill').style.width = `${(S.step / STEPS) * 100}%`;
  $('btnBack').hidden = S.step === 1;
  $('btnNext').textContent = S.step === STEPS ? 'See my style' : 'Next';
  if (S.step === 1) renderStep1();
  if (S.step === 2) renderStep2();
  if (S.step === 3) renderStep3();
  if (S.step === 4) renderStep4();
  if (S.step === 5) renderStep5();
  updateNext();
  window.scrollTo(0, 0);
}
function updateNext() { $('btnNext').disabled = S.step === 2 && !(S.lm || S.manual || (P.face && P.colors)); }
$('btnBack').onclick = () => { stopCamera(); S.step = Math.max(1, S.step - 1); renderStep(); };
$('btnNext').onclick = () => {
  stopCamera();
  if (S.step < STEPS) { S.step++; renderStep(); return; }
  P.done = true; save(); S.autoplay = true; showResults('stylist');
};

/* Step 1 */
function renderStep1() {
  chipGroup($('cOccasion'), OCCASIONS, P.consult.occasion, (v) => { P.consult.occasion = v; save(); });
  multiChips($('cGoals'), GOALS, P.consult.goals, () => save());
  chipGroup($('cBudget'), BUDGETS, P.consult.budget, (v) => { P.consult.budget = v; save(); });
  multiChips($('cAvoid'), AVOIDS, P.consult.avoid, () => save());
  chipGroup($('cPresentation'), [['men', "Men's style"], ['women', "Women's style"], ['mix', 'A mix of both']], P.presentation, (v) => { P.presentation = v; save(); renderStep1(); });
  chipGroup($('cTexture'), Object.entries(HAIR_TEXTURE).map(([k, v]) => [k, v.name]), P.texture, (v) => { P.texture = v; save(); });
  chipGroup($('cDensity'), Object.entries(HAIR_DENSITY).map(([k, v]) => [k, v.name]), P.density, (v) => { P.density = v; save(); });
  $('growthWrap').hidden = P.presentation === 'women';
  chipGroup($('cGrowth'), Object.entries(BEARD_GROWTH).map(([k, v]) => [k, v.name]), P.growth, (v) => { P.growth = v; save(); });
  chipGroup($('cBuild'), [['lean', 'Lean'], ['average', 'Average'], ['athletic', 'Athletic'], ['fuller', 'Fuller']], P.build, (v) => { P.build = v; save(); });
  chipGroup($('cUnit'), [['cm', 'cm'], ['in', 'in']], P.unit, (v) => {
    P.unit = v; save(); $('inHeight').value = P.heightCm ? (v === 'cm' ? Math.round(P.heightCm) : Math.round(P.heightCm / 2.54)) : '';
  });
  $('inHeight').value = P.heightCm ? (P.unit === 'cm' ? Math.round(P.heightCm) : Math.round(P.heightCm / 2.54)) : '';
}
$('inHeight').oninput = (e) => {
  const v = parseFloat(e.target.value);
  P.heightCm = v > 0 ? (P.unit === 'cm' ? v : v * 2.54) : null; save();
};

/* Step 2: scan */
let stream = null, camOn = false, okSince = 0, lastT = 0, camToken = 0, camStart = 0;
const probe = document.createElement('canvas');
function showScanPane(name) {
  $('scanStart').hidden = name !== 'start'; $('scanCam').hidden = name !== 'cam'; $('scanDone').hidden = name !== 'done';
}
function scanError(msg) { const e = $('scanError'); e.textContent = msg || ''; e.hidden = !msg; }
function renderStep2() {
  scanError('');
  chipGroup($('cWho'), [['men', "Men's style"], ['women', "Women's style"], ['mix', 'A mix of both']], P.presentation, (v) => { P.presentation = v; save(); });
  $('btnHomeBack').hidden = !S.quick;
  $('btnDemo').hidden = !DEMO;
  showScanPane(S.lm ? 'done' : 'start');
  if (S.lm) drawPreview();
  const keep = $('btnKeepSaved'); keep.hidden = !!S.lm || !(P.face && P.colors);
}
$('btnUpload').onclick = () => $('fileFace').click();
const handleFace = async (e) => {
  const f = e.target.files && e.target.files[0]; e.target.value = '';
  if (!f) return;
  try { await analysePhoto(await fileToCanvas(f)); } catch (err) { scanFailed(err); }
};
$('fileFace').onchange = handleFace; $('fileNative').onchange = handleFace;
$('btnNative').onclick = () => $('fileNative').click();
$('btnHomeBack').onclick = () => { stopCamera(); S.quick = false; showScreen('welcome'); };
$('btnKeepSaved').onclick = () => { S.manual = true; S.step = 3; renderStep(); };
$('btnSkipScan').onclick = () => {
  S.quick = false; S.manual = true; S.lm = null; S.photo = null; S.detected = null; P.obs = null;
  P.face = { shape: 'oval', jawStrength: 'medium' };
  P.colors = { skinHex: '#e3b48f', skinLab: L.hexToLab('#e3b48f'), undertone: 'neutral', hair: 'brown', eye: 'brown', depthOverride: null }; save();
  S.step = 3; renderStep();
};
$('btnRetake').onclick = () => { S.lm = null; S.photo = null; S.manual = false; renderStep2(); updateNext(); };
$('btnCamCancel').onclick = () => { stopCamera(); showScanPane('start'); };
$('btnDemo').onclick = () => {
  const presets = { oval: {}, round: { length: 1.18, jaw: 0.8, fore: 0.86 }, square: { length: 1.2, jaw: 0.92, fore: 0.92 }, oblong: { length: 1.46 }, heart: { length: 1.33, jaw: 0.78, fore: 0.94 }, diamond: { length: 1.33, jaw: 0.76, fore: 0.82 } };
  const lm = L.syntheticLandmarks(presets[DEMO] || {});
  const c = document.createElement('canvas'); c.width = 640; c.height = 800;
  const g = c.getContext('2d'); g.fillStyle = '#b8c2c9'; g.fillRect(0, 0, 640, 800);
  const m = L.faceMeasures(lm, 640, 800);
  g.fillStyle = '#3b2a20'; g.beginPath(); g.ellipse(320, 800 * 0.46 - m.lengthPx * 0.4, m.widthPx * 0.56, m.lengthPx * 0.34, 0, 0, 7); g.fill();
  g.fillStyle = '#d6a07c'; g.beginPath(); g.ellipse(320, 800 * 0.46, m.widthPx * 0.52, m.lengthPx * 0.52, 0, 0, 7); g.fill();
  g.fillRect(320 - m.widthPx * 0.18, 800 * 0.46 + m.lengthPx * 0.4, m.widthPx * 0.36, 300);
  g.fillStyle = '#4a3322'; for (const k of [L.LM.irisA, L.LM.irisB]) { g.beginPath(); g.arc(lm[k].x * 640, lm[k].y * 800, 7, 0, 7); g.fill(); }
  finishAnalysis(c, lm);
};
async function fileToCanvas(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('That file could not be read as an image.')); i.src = url; });
    const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas'); c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally { URL.revokeObjectURL(url); }
}
function scanFailed(err) {
  console.error(err);
  $('scanSummary').textContent = '';
  const offline = /fetch|network|load|import|wasm|model/i.test(String(err && err.message));
  scanError(offline
    ? 'Could not load the on-device face model (needs an internet connection the first time). You can still continue by entering your details manually.'
    : (err && err.message) || 'Something went wrong. Try another photo.');
  $('scanBusy').hidden = true; showScanPane('start');
}
async function analysePhoto(canvas) {
  scanError(''); $('scanSummary').textContent = ''; $('scanBusy').hidden = false;
  try {
    await loadFace();
    const res = faceLm.detect(canvas);
    const lm = res.faceLandmarks && res.faceLandmarks[0];
    if (!lm) throw new Error('We could not find a face in that photo. Use a front-facing, well-lit photo with your whole face visible.');
    finishAnalysis(canvas, lm);
  } catch (e) { scanFailed(e); } finally { $('scanBusy').hidden = true; }
}
function finishAnalysis(canvas, lm) {
  const w = canvas.width, h = canvas.height;
  const m = L.faceMeasures(lm, w, h);
  const usable = L.photoUsable(m);
  if (!usable.ok) { scanFailed(new Error(usable.msg)); return; }
  const { shape, jawStrength } = L.classifyFaceShape(m);
  const img = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h);
  const col = L.analyseColours(img.data, w, h, lm, m);
  if (!col) { scanFailed(new Error('We could not read colours from that photo.')); return; }
  const q = L.captureQuality(m, { a: col.lumaA ?? 130, b: col.lumaB ?? 130 });
  P.obs = L.faceObservations(img.data, w, h, lm, m);
  S.warning = q.ok ? '' : `Photo note: ${q.msg.toLowerCase()}. Results may be off; adjust below.`;
  const hairLab = col.hairRgb && L.rgbToLab(...col.hairRgb);
  const hairOk = hairLab && L.deltaE(hairLab, col.skinLab) > 14 && !(hairLab.L > 88 && L.labChroma(hairLab) < 10);
  S.photo = canvas; S.lm = lm; S.manual = false;
  tryState.style = tryState.frame = tryState.custom = null;
  S.detected = { m, hairGuess: !!hairOk, eyeGuess: !!col.eyeRgb, skinHex: col.skinHex };
  P.obs = P.obs || null;
  P.face = { shape, jawStrength, m: { length: m.length, jaw: m.jaw, fore: m.fore } };
  P.colors = {
    skinHex: col.skinHex, skinLab: col.skinLab, undertone: L.undertoneFromLab(col.skinLab),
    hair: hairOk ? L.suggestHair(col.hairRgb) : 'brown', eye: col.eyeRgb ? L.suggestEye(col.eyeRgb) : 'brown', depthOverride: null,
  };
  save(); S.step = 2; showScanPane('done'); drawPreview(); updateNext();
  $('scanSummary').textContent = `Found ${FACE_SHAPES[shape].name.toLowerCase()} face. Next you can check the details we picked up.`;
  if (S.quick) { S.quick = false; P.done = true; save(); S.autoplay = true; showResults('stylist'); }
}
function drawPreview() {
  const c = $('previewCanvas'); c.width = 480; c.height = 600;
  const g = c.getContext('2d'); const r = drawCrop(g, 480, 600, S.photo, S.lm, 2.2);
  const m = L.faceMeasures(S.lm, S.photo.width, S.photo.height);
  g.strokeStyle = 'rgba(255,255,255,.9)'; g.lineWidth = 3;
  for (const i of [L.LM.skinA, L.LM.skinB, L.LM.forehead]) {
    const x = (S.lm[i].x * S.photo.width - r.sx) / r.sw * 480, y = (S.lm[i].y * S.photo.height - r.sy) / r.sh * 600;
    g.beginPath(); g.arc(x, y, Math.max(6, m.widthPx * 0.035 / r.sw * 480), 0, 7); g.stroke();
  }
  if (!$('scanSummary').textContent) $('scanSummary').textContent = 'Face found.';
}
// Draw a face-centred crop of the photo into a ctx; returns the source rect used.
function drawCrop(g, cw, ch, photo, lm, scale = 1.9) {
  const w = photo.width, h = photo.height;
  const cheekW = Math.hypot((lm[L.LM.cheekA].x - lm[L.LM.cheekB].x) * w, (lm[L.LM.cheekA].y - lm[L.LM.cheekB].y) * h);
  const cx = (lm[L.LM.cheekA].x + lm[L.LM.cheekB].x) / 2 * w, cy = (lm[L.LM.top].y + lm[L.LM.chin].y) / 2 * h;
  const sw = cheekW * scale, sh = sw * ch / cw, sx = cx - sw / 2, sy = cy - sh * 0.46;
  g.fillStyle = '#d9d4cc'; g.fillRect(0, 0, cw, ch);
  const x0 = Math.max(0, sx), y0 = Math.max(0, sy), x1 = Math.min(w, sx + sw), y1 = Math.min(h, sy + sh);
  g.drawImage(photo, x0, y0, x1 - x0, y1 - y0, (x0 - sx) / sw * cw, (y0 - sy) / sh * ch, (x1 - x0) / sw * cw, (y1 - y0) / sh * ch);
  return { sx, sy, sw, sh };
}

/* Camera */
$('btnCamera').onclick = startCamera;
async function startCamera() {
  scanError(''); showScanPane('cam'); $('btnCapture').disabled = true; $('camMsg').textContent = 'Starting camera…';
  const token = ++camToken;
  try {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser cannot open the camera. Try uploading a photo instead.');
    await loadFace();
    if (token !== camToken) return; // cancelled while the model loaded
    const st = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false });
    if (token !== camToken) { st.getTracks().forEach((t) => t.stop()); return; } // cancelled while asking for the camera
    stream = st;
    const v = $('video'); v.srcObject = stream; await v.play();
    camOn = true; okSince = 0; camStart = performance.now(); requestAnimationFrame(camLoop);
  } catch (e) {
    stopCamera(); showScanPane('start');
    scanError(e && e.name === 'NotAllowedError' ? 'Camera access was blocked. Allow it in your browser settings, or upload a photo instead.' : (e && e.message) || 'Could not start the camera.');
    if (/fetch|network|import|wasm|model/i.test(String(e && e.message))) scanFailed(e);
  }
}
function stopCamera() {
  camToken++; camOn = false;
  if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; }
  const v = $('video'); if (v) v.srcObject = null;
}
function camLoop(t) {
  if (!camOn) return;
  if (t - lastT > 130 && $('video').readyState >= 2) { lastT = t; try { evalFrame(); } catch (e) { console.error(e); } }
  requestAnimationFrame(camLoop);
}
function setCam(ok, msg) {
  $('camMsg').textContent = msg; $('guide').classList.toggle('ok', ok);
  if (ok) okSince = okSince || performance.now(); else okSince = 0;
  const waited = performance.now() - camStart > 6000; // never leave the person stuck
  $('btnCapture').disabled = !((ok && performance.now() - okSince > 500) || waited);
  if (waited && !ok) $('camMsg').textContent = `${msg} (you can take the photo now)`;
}
function evalFrame() {
  const v = $('video'), vw = v.videoWidth, vh = v.videoHeight;
  if (!vw) return;
  const res = faceLm.detect(v); const lm = res.faceLandmarks && res.faceLandmarks[0];
  if (!lm) return setCam(false, 'Looking for your face…');
  const fr = L.framing(lm, vw, vh); if (!fr.ok) return setCam(false, fr.msg);
  const m = L.faceMeasures(lm, vw, vh);
  const pw = 320, ph = Math.round(320 * vh / vw); probe.width = pw; probe.height = ph;
  const g = probe.getContext('2d', { willReadFrequently: true }); g.drawImage(v, 0, 0, pw, ph);
  const d = g.getImageData(0, 0, pw, ph).data, r = Math.max(3, m.widthPx / vw * pw * 0.035);
  const a = L.sampleRegion(d, pw, ph, lm[L.LM.skinA].x * pw, lm[L.LM.skinA].y * ph, r), b = L.sampleRegion(d, pw, ph, lm[L.LM.skinB].x * pw, lm[L.LM.skinB].y * ph, r);
  const q = L.captureQuality(m, a && b ? { a: a.luma, b: b.luma } : null);
  setCam(q.ok, q.msg);
}
$('btnCapture').onclick = async () => {
  const v = $('video'), k = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight));
  const c = document.createElement('canvas'); c.width = Math.round(v.videoWidth * k); c.height = Math.round(v.videoHeight * k);
  c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
  stopCamera(); showScanPane('done'); await analysePhoto(c);
};

/* Step 3: confirm */
const SKIN_TONES = [['s1', 'Very light', '#f6dcc9'], ['s2', 'Light', '#efc7a8'], ['s3', 'Light-medium', '#e3b48f'], ['s4', 'Medium', '#d09a72'], ['s5', 'Tan', '#b57b52'], ['s6', 'Brown', '#96603a'], ['s7', 'Deep brown', '#70432a'], ['s8', 'Deep', '#4a2c1c']];
function renderStep3() {
  const d = S.detected;
  $('detectedCard').innerHTML = S.lm && d
    ? `<h3>From your photo</h3><p>We found a <b>${FACE_SHAPES[P.face.shape].name.toLowerCase()}</b> face with a <b>${P.face.jawStrength}</b> jawline.</p><details class="muted small"><summary>Show the measurements</summary><p>Length is ${(d.m.length).toFixed(2)}× the width. Jaw is ${Math.round(d.m.jaw * 100)}% and forehead ${Math.round(d.m.fore * 100)}% of cheek width.</p></details>${S.warning ? `<div class="note">${S.warning}</div>` : ''}<div class="note">We guess hair and eye colour from small patches of the photo, so please confirm them below.</div>`
    : '<h3>Manual entry</h3><p class="muted small">No photo scan: choose the options that fit you best. For the most accurate colour match, use the scan later.</p>';
  const shapeOpts = Object.entries(FACE_SHAPES).map(([k, v]) => [k, v.name]);
  chipGroup($('cShape'), shapeOpts, P.face.shape, (v) => { P.face.shape = v; save(); });
  const skinOpts = [...(S.lm && d ? [['detected', 'Detected', d.skinHex]] : []), ...SKIN_TONES];
  const curSkin = P.colors.skinHex === (d && d.skinHex) && S.lm ? 'detected' : (SKIN_TONES.find((s) => s[2] === P.colors.skinHex) || [])[0];
  swatchGroup($('cSkin'), skinOpts, curSkin, (id) => {
    const o = skinOpts.find((s) => s[0] === id); P.colors.skinHex = o[2]; P.colors.skinLab = L.hexToLab(o[2]);
    if (id !== 'detected') P.colors.undertone = P.colors.undertone || 'neutral'; save(); updateSeasonPreview();
  }, true);
  chipGroup($('cUndertone'), [['cool', 'Cool'], ['neutral', 'Neutral'], ['warm', 'Warm']], P.colors.undertone, (v) => { P.colors.undertone = v; save(); updateSeasonPreview(); });
  swatchGroup($('cHair'), HAIR_COLORS.map((h) => [h.id, h.name, h.hex]), P.colors.hair, (v) => { P.colors.hair = v; save(); updateSeasonPreview(); }, true);
  swatchGroup($('cEye'), EYE_COLORS.map((h) => [h.id, h.name, h.hex]), P.colors.eye, (v) => { P.colors.eye = v; save(); updateSeasonPreview(); }, true);
  updateSeasonPreview();
}
$('btnUndertoneHelp').onclick = () => { $('undertoneHelp').hidden = !$('undertoneHelp').hidden; };
function updateSeasonPreview() {
  const info = L.pickSeason({ skinLab: P.colors.skinLab, undertone: P.colors.undertone, hairId: P.colors.hair, eyeId: P.colors.eye, depth: P.colors.depthOverride });
  const s = SEASONS[info.season];
  $('seasonPreview').innerHTML = `<p class="eyebrow">Your colour season</p><span class="big-tag">${info.season}</span>${dots([...s.best.slice(0, 5), ...s.neutrals.slice(0, 2)])}<p class="muted small">${s.blurb}</p>${info.tentative ? `<div class="note">Close call: this could also be ${info.alternatives.join(' or ')}. Photos vary with light, so check your skin, hair and eye colour above.</div>` : ''}`;
}

/* Step 4: quiz */
function renderStep4() {
  const box = $('quizBox'); box.innerHTML = '';
  QUIZ.forEach((q, qi) => {
    const d = document.createElement('div'); d.className = 'quiz-q'; d.innerHTML = `<p>${q.q}</p><div class="chips" id="q${qi}"></div>`; box.append(d);
    chipGroup(d.querySelector('.chips'), q.o.map(([label], i) => [i, label]), P.quiz.answers[qi], (v) => { P.quiz.answers[qi] = v; save(); });
  });
  chipGroup($('cSetting'), SETTINGS.map(([label, key]) => [key, label]), P.quiz.setting, (v) => { P.quiz.setting = v; save(); });
}

/* Step 5: body */
function renderStep5() {
  $('lblChest').textContent = P.presentation === 'women' ? 'Bust' : 'Chest';
  $('unitLabel').textContent = P.unit;
  const b = P.body || {};
  $('inChest').value = b.chest || ''; $('inWaist').value = b.waist || ''; $('inHips').value = b.hips || '';
  $('bodyResult').textContent = P.proportion ? `Measured: torso is ${Math.round(P.proportion.ratio * 100)}% of leg length (${{ longLegs: 'long legs', longTorso: 'long torso', balanced: 'balanced' }[P.proportion.key]}).` : '';
  $('bodyError').hidden = true;
}
for (const id of ['inChest', 'inWaist', 'inHips']) $(id).oninput = () => {
  const n = (x) => { const v = parseFloat($(x).value); return v > 0 ? v : 0; };
  const body = { chest: n('inChest'), waist: n('inWaist'), hips: n('inHips') };
  P.body = body.chest && body.waist && body.hips ? body : null;
  save();
};
$('btnBodyPhoto').onclick = () => $('fileBody').click();
$('fileBody').onchange = async (e) => {
  const f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
  const err = $('bodyError'); err.hidden = true; $('bodyResult').textContent = 'Analysing…';
  try {
    const c = await fileToCanvas(f); await loadPose();
    const res = poseLm.detect(c); const lm = res.landmarks && res.landmarks[0];
    const p = lm && L.proportionFromPose(lm);
    if (!p) throw new Error('We could not see your full body (head to feet). Stand straight, in full view, and try again.');
    P.proportion = p; save(); renderStep5();
  } catch (ex) { console.error(ex); $('bodyResult').textContent = ''; err.textContent = ex.message || 'Could not analyse that photo.'; err.hidden = false; }
};

/* ---------- Results ---------- */
function showResults(tab) {
  S.R = L.deriveResults(P);
  if (S.R) S.script = L.stylistScript(S.R, P);
  if (!S.R) { S.step = 1; showScreen('wizard'); renderStep(); return; }
  showScreen('results'); setTab(tab || S.tab);
}
document.querySelectorAll('#tabbar button').forEach((b) => { b.onclick = () => { setTab(b.dataset.tab); window.scrollTo(0, 0); }; });
const SUBTABS = { look: 'more', hair: 'more', colors: 'more', outfits: 'more' };
function setTab(t) {
  S.tab = t;
  const hi = SUBTABS[t] || t;
  document.querySelectorAll('#tabbar button').forEach((b) => { b.classList.toggle('on', b.dataset.tab === hi); if (b.dataset.tab === hi) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  if (t !== 'stylist') stopSpeech();
  for (const id of ['today', 'wardrobe', 'stylist', 'tryon', 'more', 'look', 'hair', 'colors', 'outfits']) $('tab-' + id).hidden = id !== t;
  const el = $('tab-' + t);
  ({ today: renderToday, wardrobe: renderWardrobe, stylist: renderStylist, tryon: renderTryOn, more: renderMore, look: renderLook, hair: renderHair, colors: renderColors, outfits: renderOutfits })[t](S.R, el);
  if (SUBTABS[t]) { el.insertAdjacentHTML('afterbegin', '<button class="btn link back-more" id="backMore">← Back to More</button>'); $('backMore').onclick = () => setTab('more'); }
}
const rec = (list) => list.map(([n, why]) => `<div class="rec"><b>${n}</b><span>${why}</span></div>`).join('');
const DISCLAIMER = '<p class="disclaimer">These are style guidelines, not rules. Wear what makes you feel confident.</p>';
/* ---------- The talking stylist ---------- */
const synth = 'speechSynthesis' in window ? window.speechSynthesis : null;
let speakToken = 0, voiceName = store.get('ss.voice') || '', rate = parseFloat(store.get('ss.rate') || '1');
function enVoices() { return synth ? synth.getVoices().filter((v) => /^en/i.test(v.lang)) : []; }
function pickVoice() {
  const vs = enVoices();
  return vs.find((v) => v.name === voiceName)
    || vs.find((v) => /Daniel|Google UK English Male|Aaron|Rishi|Alex|Fred/i.test(v.name))
    || vs.find((v) => /^en-(IN|GB)/i.test(v.lang)) || vs[0] || null;
}
function stopSpeech() { speakToken++; if (synth) synth.cancel(); document.querySelectorAll('.line.speaking').forEach((e) => e.classList.remove('speaking')); const b = $('btnTalk'); if (b) b.textContent = '▶ Hear Alex\'s verdict'; }
// Speak a list of DOM line elements one after another, highlighting each.
function speakLines(els) {
  if (!synth) return;
  synth.cancel(); const token = ++speakToken; let i = 0;
  const next = () => {
    if (token !== speakToken) return;
    document.querySelectorAll('.line.speaking').forEach((e) => e.classList.remove('speaking'));
    if (i >= els.length) { stopSpeech(); return; }
    const el = els[i++]; el.classList.add('speaking'); el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const u = new SpeechSynthesisUtterance(el.dataset.say || el.textContent); const v = pickVoice(); if (v) { u.voice = v; u.lang = v.lang; } u.rate = rate;
    u.onend = next; u.onerror = next; synth.speak(u);
  };
  next();
}
function renderStylist(R, el) {
  const V = L.verdict(R, P), vs = S.script.find((s) => s.id === 'verdict').lines, vl = vs.length;
  const bubble = (s) => `<div class="bubble" data-id="${s.id}"><div class="bub-head"><b>${s.title}</b>${synth ? `<button class="mini play" data-sec="${s.id}" aria-label="Play ${s.title}">▶</button>` : ''}</div>${s.lines.map((l) => `<p class="line">${l}</p>`).join('')}</div>`;
  const intro = S.script.find((s) => s.id === 'intro'), rest = S.script.filter((s) => s.id !== 'intro' && s.id !== 'verdict');
  const verdictCard = `<div class="card verdict-card" data-id="verdict">
    <div class="vc-top">${S.photo ? '<canvas id="vThumb" width="184" height="232"></canvas>' : ''}<div><p class="eyebrow">How you look</p><h3 class="line" data-say="${vs[0].replace(/"/g, '&quot;')}">${V.headline}</h3></div></div>
    <p class="label">What is working</p><ul class="check line" data-say="${vs[1].replace(/"/g, '&quot;')}">${V.strengths.map((x) => `<li>${cap(x)}</li>`).join('')}</ul>
    <p class="label">What I would work on first</p><ol class="num-list line" data-say="${vs[2].replace(/"/g, '&quot;')}">${V.priorities.map((x) => `<li>${x}</li>`).join('')}</ol>
    ${vl === 5 ? `<p class="line">${vs[3]}</p>` : ''}
    <div class="note line" data-say="${vs[vl - 1].replace(/"/g, '&quot;')}"><b>The best version of you:</b> ${V.best}.</div></div>`;
  const whatKinds = ['beardLong', 'beardFull', 'beardStubble', 'cleanShaven', 'hairShort', 'hairLong'].filter((k) => P.presentation !== 'women' || k.startsWith('hair'));
  el.innerHTML = `<div class="stylist-head"><div class="avatar">${L.STYLIST_NAME[0]}</div><div><b>${L.STYLIST_NAME}</b><p class="muted small">Your personal stylist · speaks to you on this device only</p></div></div>
    ${synth ? `<button class="btn big gold" id="btnTalk">▶ Hear Alex's verdict</button>
    <div class="inline wrap" style="margin-bottom:12px"><select id="voiceSel" aria-label="Voice"></select><div class="chips tight" id="rateChips"></div></div>`
      : '<div class="note">Spoken audio is not supported in this browser. You can still read everything below.</div>'}
    <div id="seq">${bubble(intro)}${verdictCard}${rest.map(bubble).join('')}</div>
    <h3 class="section-title">Ask ${L.STYLIST_NAME}: what if I…</h3>
    <div class="chips" id="whatIf">${whatKinds.map((k) => `<button class="chip" data-k="${k}">${WHATIF[k].label}</button>`).join('')}</div>
    <div class="bubble" id="whatAns" hidden></div>
    <div class="note">Want to <b>see</b> it on your own face? Open the <b>See me</b> tab for realistic previews.</div>
    <div class="card" id="personalise"></div>
    ${P.obs ? '<p class="muted small">Eye, skin and symmetry comments come from your photo and are cosmetic observations, not medical advice. Lighting and phone beauty filters can change them, so retake in daylight if something looks off.</p>' : ''}${DISCLAIMER}`;
  if (S.photo) drawCrop($('vThumb').getContext('2d'), 184, 232, S.photo, S.lm, 1.9);
  renderPersonalise($('personalise'));
  if (!synth) return;
  const sel = $('voiceSel');
  const fill = () => { const vs = enVoices(); const cur = pickVoice(); sel.innerHTML = vs.map((v) => `<option value="${v.name}" ${cur && v.name === cur.name ? 'selected' : ''}>${v.name}</option>`).join('') || '<option>Default voice</option>'; };
  fill(); synth.onvoiceschanged = fill;
  sel.onchange = () => { voiceName = sel.value; store.set('ss.voice', voiceName); };
  chipGroup($('rateChips'), [['0.9', 'Slow'], ['1', 'Normal'], ['1.15', 'Fast']], String(rate), (v) => { rate = parseFloat(v); store.set('ss.rate', v); });
  $('btnTalk').onclick = () => {
    if ($('btnTalk').textContent.startsWith('■')) { stopSpeech(); return; }
    $('btnTalk').textContent = '■ Stop'; speakLines([...el.querySelectorAll('#seq .line')]);
  };
  el.querySelectorAll('.play').forEach((b) => { b.onclick = () => { stopSpeech(); $('btnTalk').textContent = '■ Stop'; speakLines([...el.querySelectorAll(`#seq [data-id="${b.dataset.sec}"] .line`)]); }; });
  if (S.autoplay) { S.autoplay = false; try { $('btnTalk').click(); } catch { /* the browser may block it until a tap */ } }
  const ans = $('whatAns');
  el.querySelectorAll('#whatIf .chip').forEach((c) => { c.onclick = () => {
    stopSpeech(); const lines = L.whatIf(c.dataset.k, R, P);
    ans.hidden = false; ans.innerHTML = `${lines.map((l) => `<p class="line">${l}</p>`).join('')}`;
    speakLines([...ans.querySelectorAll('.line')]);
  }; });
}

const SET_LABEL = { men: "Men's cuts", women: "Women's cuts" };

function renderLook(R, el) {
  const first = (arr) => arr[0].do[0][0];
  const beardLine = R.beard && R.beard.show ? R.beard.do[0][0] : R.beard ? 'Clean-shaven' : null;
  const glass = R.accessories.glasses.styles.map((s) => s.name).slice(0, 2).join(' or ');
  const summary = `You have a ${R.face.name.toLowerCase()} face and ${R.season.name} colouring with ${R.season.info.contrastLevel} contrast. A ${R.personality.primary.name.replace('The ', '').toLowerCase()} style suits you: try a ${first(R.hair).toLowerCase()}${beardLine && beardLine !== 'Clean-shaven' ? `, a ${beardLine.toLowerCase()}` : ''}, ${glass.toLowerCase()} frames and ${R.accessories.metals[0].toLowerCase()}.`;
  el.innerHTML = `
    <h2>Your style profile</h2>
    <div class="card look-hero">${S.photo ? '<canvas id="lookThumb" width="184" height="232"></canvas>' : ''}
      ${R.personality.known ? `<div><p class="eyebrow">Signature style</p><span class="big-tag">${R.personality.primary.name}</span><p class="muted">${R.personality.primary.tagline}${R.personality.secondary ? ` With a touch of ${R.personality.secondary.name.toLowerCase()}.` : ''}</p></div>` : `<div><p class="eyebrow">Signature style</p><span class="big-tag">Not set yet</span><p class="muted">A photo cannot tell your personality. Answer 4 quick taps on the Stylist tab and Alex will add it.</p></div>`}</div>
    <div class="card"><h3>In one line</h3><p>${summary}</p></div>
    <div class="card"><dl class="kv">
      <dt>Face shape</dt><dd>${R.face.name} · ${R.face.jawStrength} jaw</dd>
      <dt>Colour season</dt><dd>${R.season.name}${R.season.info.tentative ? ' (close call)' : ''}${R.season.info.lean ? ` (neutral, leaning ${R.season.info.lean})` : ''}</dd>
      <dt>Hair</dt><dd>${R.hair.map((h) => h.do[0][0]).join(' / ')}</dd>
      ${R.beard && R.beard.show ? `<dt>Facial hair</dt><dd>${R.beard.do[0][0]}</dd>` : ''}
      <dt>Glasses</dt><dd>${glass}</dd>
      <dt>Metals</dt><dd>${R.accessories.metals.join(', ')}</dd>
      ${R.body ? `<dt>Body</dt><dd>${R.body.name}</dd>` : ''}
    </dl></div>
    <div class="card"><h3>Your palette</h3>${dots([...R.season.best, ...R.season.neutrals])}<p class="muted small">${R.season.blurb}</p></div>
    <div class="card"><h3>${R.face.name} face</h3><p class="muted">${R.face.blurb}</p></div>
    <button class="btn secondary" id="btnEdit">Edit my details</button>
    <button class="btn secondary" id="btnRescan">Redo the face scan</button>
    <button class="btn secondary" id="btnClear">Finish and clear my data</button>
    ${DISCLAIMER}`;
  if (S.photo) { const c = $('lookThumb'); drawCrop(c.getContext('2d'), 184, 232, S.photo, S.lm, 1.9); }
  $('btnEdit').onclick = () => { S.quick = false; S.step = 1; showScreen('wizard'); renderStep(); };
  $('btnClear').onclick = () => { if (confirm('Clear your results and photo from this device?')) resetAll(); };
  $('btnRescan').onclick = () => { S.quick = true; S.step = 2; S.lm = null; S.photo = null; S.manual = false; showScreen('wizard'); renderStep(); };
}

function renderHair(R, el) {
  const hairCards = !R.hair.length ? `<div class="card"><h3>Shaved or bald</h3><p>A clean shave is a strong look. Let your facial hair, glasses, colours and fit do the styling work.</p></div>` : R.hair.map((h) => `<div class="card"><h3>${R.hair.length > 1 ? SET_LABEL[h.set] : 'Best haircuts for you'}</h3>${rec(h.do)}<p class="avoid">${h.avoid.join(' ')}</p></div>`).join('');
  const notes = [R.textureNote, R.densityNote].filter(Boolean).map((n) => `<p>${n}</p>`).join('');
  const b = R.beard;
  const beard = !b ? '' : b.show
    ? `<h3 class="section-title">Facial hair</h3><div class="card">${rec(b.do)}<p class="avoid">${b.avoid.join(' ')}</p><div class="note">${b.jawNote}</div>${b.growthNote ? `<p class="muted small" style="margin-top:10px">${b.growthNote}</p>` : ''}</div>`
    : `<h3 class="section-title">Facial hair</h3><div class="card"><p>${b.cleanShaven}</p><p class="muted small">${b.jawNote}</p></div>`;
  el.innerHTML = `<h2>Hair &amp; grooming</h2><p class="muted">Chosen for your ${R.face.name.toLowerCase()} face shape.</p>${hairCards}
    <div class="card"><h3>Your hair type</h3>${notes}</div>
    <div class="card"><h3>Hair colour</h3><p>${R.season.hairColor}</p></div>${beard}${DISCLAIMER}`;
}

function renderColors(R, el) {
  const grid = (arr) => `<div class="pal-grid">${arr.map((c) => `<figure><i style="background:${c.h}"></i>${c.n}</figure>`).join('')}</div>`;
  const i = R.season.info;
  const contrast = { high: 'Your colouring has strong contrast, so pair light with dark (white shirt, dark trousers) and choose bold, clear colours.', medium: 'Medium contrast: most combinations work, with a moderate difference between top and bottom.', low: 'Your colouring is soft and low-contrast, so tonal outfits (similar shades together) look the most harmonious on you.' }[i.contrastLevel];
  el.innerHTML = `<h2>${R.season.name}</h2><p class="muted">${R.season.blurb}</p>${i.tentative ? `<div class="note">Close call: you could also be ${i.alternatives.join(' or ')}. Check it in daylight and adjust your skin, hair or eye colour in Edit my details.</div>` : ''}
    <h3 class="section-title">Your best colours</h3><div class="card">${grid(R.season.best)}</div>
    <h3 class="section-title">Your neutrals</h3><div class="card">${grid(R.season.neutrals)}<p class="muted small" style="margin-top:10px">Build the base of your wardrobe (trousers, coats, shoes, bags) from these.</p></div>
    <h3 class="section-title">Use with care near the face</h3><div class="card">${grid(R.season.avoid)}</div>
    <div class="card"><h3>Metals</h3><p>${R.accessories.metalNote}</p></div>
    <div class="card"><h3>Contrast</h3><p>${contrast}</p></div>
    <div class="card"><h3>How we worked it out</h3><dl class="kv"><dt>Undertone</dt><dd>${cap(i.temp)}${i.lean ? ' (neutral, leaning)' : ''}</dd><dt>Depth</dt><dd>${cap(i.value)}</dd><dt>Clarity</dt><dd>${{ bright: 'Bright', clear: 'Clear', soft: 'Soft' }[i.clarity]}</dd></dl></div>
    <p class="muted small">Want to test a specific colour against your face? Open the Try-on tab.</p>${DISCLAIMER}`;
}

function renderOutfits(R, el) {
  const out = R.outfits.map((o) => `<div class="card"><p class="eyebrow">${o.occasion}</p><h3>${o.title}</h3>
    ${o.pieces.map((p) => `<div class="piece"><span class="dot" style="background:${p.color.h}"></span><div class="t"><b>${p.item}</b><small>${p.slot} · ${p.color.n}</small></div></div>`).join('')}
    <div class="note">${o.note}</div></div>`).join('');
  const A = R.accessories;
  const acc = [['Glasses', `${A.glasses.styles.map((s) => s.name).join(', ')}. ${A.glasses.note} Frame colours: ${A.glasses.frameColors.join(', ')}.`], ['Metals', A.metalNote], ['Watch', A.watch], ['Bag', A.bag], ['Belt', A.belt], ['Jewellery', A.jewelry], ['Scarf / tie', A.scarf], ['Hats', A.hat], ...(A.earrings ? [['Earrings', A.earrings]] : [])]
    .map(([k, v]) => `<div class="rec"><b>${k}</b><span>${v}</span></div>`).join('');
  const bo = R.body, fb = R.bodyFallback;
  const bodyHtml = bo
    ? `<h3 class="section-title">Fit &amp; your body</h3><div class="card"><p class="eyebrow">${bo.name}</p><p class="muted">${bo.blurb}</p>${rec([['Go for', bo.do.join('. ')], ['Skip', bo.avoid.join('. ')]])}<p>${bo.build}</p>${bo.height ? `<p>${bo.height}</p>` : ''}${bo.proportion ? `<p>${bo.proportion}</p>` : ''}</div>`
    : `<h3 class="section-title">Fit</h3><div class="card"><p>${fb.build}</p>${fb.height ? `<p>${fb.height}</p>` : ''}${fb.proportion ? `<p>${fb.proportion}</p>` : ''}<p class="muted small">Add your chest/bust, waist and hip measurements (Edit my details, step 5) for body-shape advice.</p></div>`;
  el.innerHTML = `<h2>Outfits &amp; accessories</h2><p class="muted">${R.personality.known ? `${R.personality.primary.name} style in your` : 'Outfits in your'} ${R.season.name} colours.${R.personality.known ? ` Fabrics to look for: ${R.personality.primary.fabrics.toLowerCase()}.` : ''}</p>${out}
    <h3 class="section-title">Accessories</h3><div class="card">${acc}</div>${bodyHtml}
    ${P.consult && P.consult.budget ? `<h3 class="section-title">Where to spend</h3><div class="card"><p>${L.verdict(R, P).budgetAdvice}</p></div>` : ''}${DISCLAIMER}`;
}

/* ---------- Try-on ---------- */
const FRAME_COLORS = [['black', 'Black', '#16161a'], ['tortoise', 'Tortoise', '#7a4b25'], ['brown', 'Brown', '#4b2f22'], ['gold', 'Gold', '#c9a24b'], ['silver', 'Silver', '#b8bcc4'], ['navy', 'Navy', '#1d2b4f']];
function renderTryOn(R, el) {
  if (!S.photo || !S.lm) {
    el.innerHTML = `<h2>See yourself</h2><div class="card"><p>Try glasses and test colours against your own face. This needs a photo, and we never keep photos between visits.</p><button class="btn primary" id="btnAddPhoto">Scan my face</button></div>`;
    $('btnAddPhoto').onclick = () => { S.quick = true; S.step = 2; showScreen('wizard'); renderStep(); };
    return;
  }
  const recStyles = R.accessories.glasses.styles.map((s) => s.key);
  tryState.style = tryState.style || recStyles[0];
  tryState.frame = tryState.frame || (R.season.temp === 'warm' ? 'tortoise' : 'black');
  tryState.custom = tryState.custom || R.season.best[3].h;
  el.innerHTML = `<h2>See yourself</h2>
    <div id="previewBox"></div>
    <details class="drawings"><summary><b>Quick drawings</b> <span class="muted small">(simple sketches, not realistic)</span></summary>
    <h3 class="section-title">Glasses</h3>
    <canvas id="glassCanvas" class="tryon-canvas"></canvas>
    <div class="chips" id="tStyle"></div>
    <label class="field-label">Frame colour</label><div class="swatches" id="tFrame"></div>
    <p class="muted small" id="glassNote"></p>
    <h3 class="section-title">Your outfits on you</h3>
    <p class="muted small">Your recommended tops held up to your own face, the way stylists drape fabric under your chin: the right ones brighten your skin and eyes; the wrong ones make you look tired. Pick any colour to test.</p>
    <div class="drape-strip" id="drape"></div>
    <div class="colour-input"><input type="color" id="customColor" value="${tryState.custom}" aria-label="Pick a colour to test"><span class="muted small">Pick any colour (a shirt, a tie…)</span></div>
    <div class="verdict" id="verdict"></div></details>${DISCLAIMER}`;
  renderPreview($('previewBox'), R);
  const drawAll = () => { drawGlassesCanvas(); drawDrape(R); };
  const styleOpts = Object.entries(GLASSES_STYLES).map(([k, n]) => [k, (recStyles.includes(k) ? '★ ' : '') + n]);
  chipGroup($('tStyle'), styleOpts, tryState.style, (v) => { tryState.style = v; drawGlassesCanvas(); });
  swatchGroup($('tFrame'), FRAME_COLORS, tryState.frame, (v) => { tryState.frame = v; drawGlassesCanvas(); }, true);
  $('glassNote').textContent = `★ = recommended for your ${R.face.name.toLowerCase()} face. ${R.accessories.glasses.note}`;
  $('customColor').oninput = (e) => { tryState.custom = e.target.value; drawDrape(R); };
  drawAll();
}

function rrect(g, x, y, w, h, r) {
  if (g.roundRect) { g.roundRect(x, y, w, h, r); return; }
  g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function glassPath(g, style, a, b) {
  g.beginPath();
  switch (style) {
    case 'round': g.ellipse(0, 0, a, a * 0.98, 0, 0, 7); break;
    case 'oval': g.ellipse(0, 0, a, b * 0.85, 0, 0, 7); break;
    case 'square': rrect(g, -a, -a * 0.88, 2 * a, 1.76 * a, a * 0.18); break;
    case 'rectangle': rrect(g, -a, -b * 0.72, 2 * a, b * 1.44, b * 0.2); break;
    case 'aviator':
      g.moveTo(-a, -b * 0.55); g.quadraticCurveTo(0, -b * 1.25, a, -b * 0.55);
      g.bezierCurveTo(a * 1.02, b * 0.7, a * 0.35, b * 1.15, 0, b * 1.15); g.bezierCurveTo(-a * 0.35, b * 1.15, -a * 1.02, b * 0.7, -a, -b * 0.55); g.closePath(); break;
    case 'cateye':
      g.moveTo(-a, -b * 0.4); g.quadraticCurveTo(-a * 0.3, -b * 0.95, a * 1.12, -b * 1.15);
      g.quadraticCurveTo(a * 1.05, b * 0.35, a * 0.25, b * 0.85); g.quadraticCurveTo(-a * 0.95, b * 0.95, -a, -b * 0.4); g.closePath(); break;
    default: g.ellipse(0, 0, a, b, 0, 0, 7);
  }
}
function drawGlassesCanvas() {
  const c = $('glassCanvas'); if (!c) return;
  const k = Math.min(1, 900 / S.photo.width); c.width = Math.round(S.photo.width * k); c.height = Math.round(S.photo.height * k);
  const g = c.getContext('2d'); g.drawImage(S.photo, 0, 0, c.width, c.height);
  const lm = S.lm, w = c.width, h = c.height, pt = (i) => ({ x: lm[i].x * w, y: lm[i].y * h });
  const mid = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
  const cA = mid(pt(L.LM.eyeOuterA), pt(L.LM.eyeInnerA)), cB = mid(pt(L.LM.eyeOuterB), pt(L.LM.eyeInnerB));
  const eyeDist = Math.hypot(cB.x - cA.x, cB.y - cA.y), ang = Math.atan2(cB.y - cA.y, cB.x - cA.x), centre = mid(cA, cB);
  const faceW = Math.hypot(pt(L.LM.cheekA).x - pt(L.LM.cheekB).x, pt(L.LM.cheekA).y - pt(L.LM.cheekB).y);
  const a = eyeDist * 0.36, b = a * 0.8, lw = Math.max(2, a * 0.11);
  const col = FRAME_COLORS.find((f) => f[0] === tryState.frame)[2];
  g.save(); g.translate(centre.x, centre.y); g.rotate(ang);
  g.strokeStyle = col; g.lineWidth = lw; g.lineJoin = 'round'; g.lineCap = 'round';
  for (const sx of [-1, 1]) {
    g.save(); g.translate(sx * eyeDist / 2, 0); g.scale(sx, 1);
    glassPath(g, tryState.style, a, b); g.fillStyle = 'rgba(210,225,240,.16)'; g.fill(); g.stroke(); g.restore();
  }
  g.beginPath(); g.moveTo(-eyeDist / 2 + a, -b * 0.15); g.quadraticCurveTo(0, -b * 0.45, eyeDist / 2 - a, -b * 0.15); g.stroke();
  g.lineWidth = lw * 0.8; for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * (eyeDist / 2 + a), -b * 0.25); g.lineTo(sx * faceW * 0.5, -b * 0.15); g.stroke(); }
  g.restore();
}
function drawDrape(R) {
  const strip = $('drape'); if (!strip) return;
  const tops = R.outfits.map((o) => ({ ...o.pieces[0].color, tag: `${o.occasion} top` }));
  const items = [...tops, { ...R.season.avoid[0], tag: 'Use with care' }, { n: 'Your pick', h: tryState.custom, tag: 'Test colour' }];
  strip.innerHTML = '';
  for (const it of items) {
    const f = document.createElement('figure'); const c = document.createElement('canvas'); c.width = 236; c.height = 296; const g = c.getContext('2d');
    const r = drawCrop(g, 236, 296, S.photo, S.lm, 2.0);
    const chinY = (S.lm[L.LM.chin].y * S.photo.height - r.sy) / r.sh * 296, y0 = Math.min(280, chinY + 296 * 0.1);
    g.fillStyle = it.h; g.beginPath(); g.moveTo(0, 296); g.lineTo(0, y0 + 40); g.quadraticCurveTo(40, y0 + 12, 84, y0); g.quadraticCurveTo(118, y0 + 30, 152, y0); g.quadraticCurveTo(196, y0 + 12, 236, y0 + 40); g.lineTo(236, 296); g.closePath(); g.fill();
    f.append(c); f.insertAdjacentHTML('beforeend', `<div class="tag">${it.n}</div>${it.tag}`); strip.append(f);
  }
  const sc = L.scoreColor(tryState.custom, R.season.name);
  $('verdict').className = `verdict ${sc.tone}`;
  $('verdict').innerHTML = `Your pick: ${sc.verdict}<br><span class="muted small" style="font-weight:400">Match score ${sc.score}/100 · closest palette colour: ${sc.nearest.n}</span>`;
}

/* ---------- Boot ---------- */
/* ---------- Realistic previews (Google image AI, using your own key) ---------- */
let gKey = KIOSK ? '' : (store.get('ss.gkey') || '');
let gModel = store.get('ss.gmodel') || 'gemini-2.5-flash-image';
let gTextModel = store.get('ss.gtext') || 'gemini-2.5-flash';
const pv = { kind: 'beardLong', busy: false, result: null };
function photoBase64(max = 1024, src = S.photo) {
  const k = Math.min(1, max / Math.max(src.width, src.height));
  const c = document.createElement('canvas'); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.9);
}
function renderPreview(box, R) {
  const kinds = L.previewKinds(P);
  if (!kinds.includes(pv.kind)) pv.kind = kinds[0];
  const consented = store.get('ss.gconsent') === '1';
  box.innerHTML = `<div class="card pv-card">
    <p class="eyebrow">Realistic preview</p>
    <h3>See the look on your own face</h3>
    ${gKey ? '' : `<p class="muted">This uses Google's image AI with <b>your own key</b>. It stays on this device. Your photo goes to Google only when you press Generate. It costs a few cents per picture on your Google account.</p>
      <ol class="muted small"><li>Open <b>aistudio.google.com/apikey</b> and create a key.</li><li>Paste it below and press Save.</li></ol>
      <div class="inline"><input id="pvKey" type="password" autocomplete="off" placeholder="Paste your Google AI key" aria-label="Google AI key" style="flex:1;width:auto"><button class="btn primary" id="pvSave" style="width:auto;margin:0">Save</button></div>`}
    ${gKey ? `<div class="chips" id="pvKinds"></div>
      <input id="pvCustom" type="text" maxlength="200" placeholder="Describe your own idea (for example: wearing a leather jacket)" aria-label="Your own idea" style="width:100%;margin-top:10px" ${pv.kind === 'custom' ? '' : 'hidden'}>
      <label class="check-row"><input type="checkbox" id="pvConsent" ${consented ? 'checked' : ''}> <span>I agree my photo is sent to Google to create this preview.</span></label>
      <button class="btn big gold" id="pvGo" ${consented ? '' : 'disabled'}>Generate my preview</button>
      <p class="muted small" id="pvStatus" role="status" aria-live="polite"></p>
      <div id="pvResult"></div>
      <details class="muted small"><summary>Settings</summary>
        <label class="field-label" for="pvModel">Image model</label><input id="pvModel" type="text" value="${gModel}" style="width:100%">
        <button class="btn secondary" id="pvForget" style="margin-top:10px">Remove my key from this device</button></details>` : ''}
  </div>`;
  if (!gKey) {
    $('pvSave').onclick = () => { const v = $('pvKey').value.trim(); if (v.length < 20) { $('pvKey').focus(); return; } gKey = v; if (!KIOSK) store.set('ss.gkey', v); renderPreview(box, R); };
    return;
  }
  chipGroup($('pvKinds'), kinds.map((k) => [k, L.PREVIEW_KINDS[k]]), pv.kind, (v) => { pv.kind = v; $('pvCustom').hidden = v !== 'custom'; });
  $('pvConsent').onchange = (e) => { store.set('ss.gconsent', e.target.checked ? '1' : '0'); $('pvGo').disabled = !e.target.checked || pv.busy; };
  $('pvModel').onchange = (e) => { const v = e.target.value.trim(); if (/^[a-z0-9._-]+$/i.test(v)) { gModel = v; store.set('ss.gmodel', v); } else e.target.value = gModel; };
  $('pvForget').onclick = () => { gKey = ''; store.del('ss.gkey'); store.del('ss.gconsent'); pv.result = null; renderPreview(box, R); };
  $('pvGo').onclick = () => generatePreview(R);
  if (pv.result) showPreviewResult(R);
}
async function generatePreview(R) {
  if (pv.busy) return;
  const kind = pv.kind, custom = $('pvCustom') ? $('pvCustom').value : '';
  if (kind === 'custom' && !custom.trim()) { $('pvStatus').textContent = 'Describe your idea first.'; return; }
  const prompt = L.previewPrompt(kind, R, P, custom);
  pv.busy = true; $('pvGo').disabled = true; $('pvStatus').className = 'muted small'; $('pvStatus').textContent = 'Alex is working on it… this takes 10 to 30 seconds.'; $('pvResult').innerHTML = '<div class="spinner" aria-hidden="true"></div>';
  try {
    const before = photoBase64(1024);
    const j = await gemini('image', L.geminiRequest(prompt, before.split(',')[1]));
    const out = L.parseGeminiImage(j);
    if (out.error) throw new Error(out.error);
    pv.result = { kind, before, after: `data:${out.mime};base64,${out.data}` };
    $('pvStatus').textContent = '';
    showPreviewResult(R);
  } catch (e) {
    $('pvResult').innerHTML = ''; pv.result = null;
    $('pvStatus').className = 'small error'; $('pvStatus').textContent = e.message;
  } finally { pv.busy = false; if ($('pvGo')) $('pvGo').disabled = store.get('ss.gconsent') !== '1'; }
}
function showPreviewResult(R) {
  const r = pv.result, box = $('pvResult'); if (!r || !box) return;
  const why = L.whatIf(r.kind, R, P);
  box.innerHTML = `<div class="ba"><figure><img src="${r.before}" alt="Your photo"><figcaption>Now</figcaption></figure><figure><img id="pvAfter" src="${r.after}" alt="Preview: ${L.PREVIEW_KINDS[r.kind]}"><figcaption>${L.PREVIEW_KINDS[r.kind]}</figcaption></figure></div>
    <a class="btn secondary" download="style-preview.png" href="${r.after}">Save this picture</a>
    ${why.length ? `<div class="bubble"><div class="bub-head"><b>${L.STYLIST_NAME} says</b></div>${why.map((l) => `<p>${l}</p>`).join('')}</div>` : ''}
    <p class="muted small">AI previews are an approximation. Real results depend on your hair and your barber or stylist.</p>`;
}

/* ---------- Optional: make Alex's advice more personal, without a wizard ---------- */
function renderPersonalise(box) {
  box.innerHTML = `<details ${S.R && S.R.personality.known ? '' : 'open'}><summary><b>Make Alex's advice more personal</b> <span class="muted small">(optional, a few taps)</span></summary>
    <p class="muted small">Alex cannot read personality from a photo, so tell Alex a little. Everything here is optional.</p>
    <label class="field-label">What are you styling for?</label><div class="chips" id="pOcc"></div>
    <label class="field-label">Which sounds most like you?</label><div id="pQuiz"></div>
    <label class="field-label">Hair texture</label><div class="chips" id="pTex"></div>
    <button class="btn gold" id="pApply" style="margin-top:14px">Update Alex's advice</button></details>`;
  chipGroup($('pOcc'), OCCASIONS, P.consult.occasion, (v) => { P.consult.occasion = v; save(); });
  const qb = $('pQuiz');
  QUIZ.forEach((q, qi) => { const d = document.createElement('div'); d.className = 'quiz-q'; d.innerHTML = `<p>${q.q}</p><div class="chips" id="pq${qi}"></div>`; qb.append(d);
    chipGroup(d.querySelector('.chips'), q.o.map(([label], i) => [i, label]), P.quiz.answers[qi], (v) => { P.quiz.answers[qi] = v; save(); }); });
  chipGroup($('pTex'), Object.entries(HAIR_TEXTURE).map(([k, v]) => [k, v.name]), P.texture, (v) => { P.texture = v; save(); });
  $('pApply').onclick = () => { S.autoplay = false; showResults('stylist'); };
}

/* ---------- Shared helpers: Google call, key box, local database ---------- */
async function gemini(kind, body) {
  if (!gKey) throw new Error('Add your Google key first.');
  const model = kind === 'image' ? gModel : gTextModel;
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 120000);
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': gKey }, body: JSON.stringify(body), signal: ctl.signal,
    });
    const j = await res.json().catch(() => null);
    if (!res.ok) throw new Error(L.geminiErrorMessage(res.status, j && j.error && j.error.message));
    return j;
  } catch (e) {
    if (e.name === 'AbortError') throw new Error('That took too long. Please try again.');
    if (/Failed to fetch|NetworkError|Load failed/i.test(e.message)) throw new Error('Could not reach Google. Check your internet connection and try again.');
    throw e;
  } finally { clearTimeout(timer); }
}
function setKey(v) { gKey = v; if (!KIOSK) store.set('ss.gkey', v); }
const keyBoxHtml = (why) => `<div class="note keybox"><b>Google key needed</b><p class="small" style="margin:6px 0">${why} It stays on this device. Create one at <b>aistudio.google.com/apikey</b>, paste it here and press Save.</p><div class="inline"><input class="kbInput" type="password" autocomplete="off" placeholder="Paste your Google AI key" aria-label="Google AI key" style="flex:1;width:auto"><button class="btn primary kbSave" style="width:auto;margin:0">Save</button></div></div>`;
function bindKeyBox(root, done) { const b = root.querySelector('.kbSave'); if (b) b.onclick = () => { const v = root.querySelector('.kbInput').value.trim(); if (v.length >= 20) { setKey(v); done(); } else root.querySelector('.kbInput').focus(); }; }

const memDb = new Map(); let dbPromise = null, idbBroken = false;
const withTimeout = (p, ms = 2500) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('storage timeout')), ms))]);
const idbOpen = () => dbPromise || (dbPromise = new Promise((res, rej) => { try { const r = indexedDB.open('stylestudio', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); r.onblocked = () => rej(new Error('blocked')); } catch (e) { rej(e); } }));
const idb = {
  async get(k) { if (KIOSK || idbBroken) return memDb.get(k); try { const db = await withTimeout(idbOpen()); return await withTimeout(new Promise((res, rej) => { const r = db.transaction('kv').objectStore('kv').get(k); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); })); } catch { idbBroken = true; return memDb.get(k); } },
  async set(k, v) { memDb.set(k, v); if (KIOSK || idbBroken) return; try { const db = await withTimeout(idbOpen()); await withTimeout(new Promise((res, rej) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = () => rej(t.error); })); } catch { idbBroken = true; } },
  async del(k) { memDb.delete(k); if (KIOSK || idbBroken) return; try { const db = await withTimeout(idbOpen()); await withTimeout(new Promise((res) => { const t = db.transaction('kv', 'readwrite'); t.objectStore('kv').delete(k); t.oncomplete = res; t.onerror = res; })); } catch { idbBroken = true; } },
};
const dayKey = () => { const d = new Date(), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
let wearMem = [];
const wear = {
  get() { if (KIOSK) return wearMem; try { return JSON.parse(store.get('ss.wear') || '[]'); } catch { return []; } },
  add(ids) { const a = wear.get().filter((x) => x.date !== dayKey()); a.push({ date: dayKey(), ids }); const keep = a.slice(-14); if (KIOSK) wearMem = keep; else store.set('ss.wear', JSON.stringify(keep)); },
};
const WD = { items: [], loaded: false };
async function loadWardrobe() { if (WD.loaded) return; const v = await idb.get('wardrobe'); WD.items = Array.isArray(v) ? v.filter((i) => i && i.id && i.thumb && (i.cat === 'untagged' || W.CATS[i.cat])) : []; WD.loaded = true; }
const saveWardrobe = () => idb.set('wardrobe', WD.items);
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `i${Date.now()}${Math.random().toString(16).slice(2)}`);
const SLOT = { top: 'Top', bottom: 'Bottom', onepiece: 'Outfit', outer: 'Layer', shoes: 'Shoes', belt: 'Belt', accessory: 'Accessory' };

/* Remember the selfie on this device (optional), so the face scan is only needed once */
async function restoreSelfie() {
  if (S.photo || store.get('ss.selfie') !== '1') return;
  const v = await idb.get('selfie'); if (!v || !v.url) return;
  const img = await new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = v.url; });
  if (!img) return;
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext('2d').drawImage(img, 0, 0);
  S.photo = c; S.lm = v.lm || null;
}
async function rememberSelfie(on) {
  if (on && S.photo) { await idb.set('selfie', { url: photoBase64(1024), lm: S.lm }); store.set('ss.selfie', '1'); }
  else { await idb.del('selfie'); store.del('ss.selfie'); }
}

/* ---------- Wardrobe tab ---------- */
const STYLE_CHIPS = [['casual', 'Casual'], ['work', 'Work'], ['formal', 'Formal'], ['ethnic', 'Ethnic'], ['party', 'Party']];
const CAT_CHIPS = Object.entries(W.CATS).map(([k, v]) => [k, v]);
function cropThumb(canvas, box, max = 320) {
  let sx = 0, sy = 0, sw = canvas.width, sh = canvas.height;
  if (box) { const [y0, x0, y1, x1] = box, pad = 0.06; const bw = (x1 - x0) / 1000, bh = (y1 - y0) / 1000; sx = Math.max(0, (x0 / 1000 - bw * pad) * canvas.width); sy = Math.max(0, (y0 / 1000 - bh * pad) * canvas.height); sw = Math.min(canvas.width - sx, bw * (1 + 2 * pad) * canvas.width); sh = Math.min(canvas.height - sy, bh * (1 + 2 * pad) * canvas.height); }
  const k = Math.min(1, max / Math.max(sw, sh)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(sw * k)); c.height = Math.max(1, Math.round(sh * k));
  c.getContext('2d').drawImage(canvas, sx, sy, sw, sh, 0, 0, c.width, c.height);
  return c;
}
function dominantHex(canvas, box) {
  // Ignore the background: estimate it from the border, then average the pixels that differ from it.
  const t = cropThumb(canvas, box, 120), w = t.width, h = t.height, d = t.getContext('2d').getImageData(0, 0, w, h).data;
  const at = (x, y) => { const k = (y * w + x) * 4; return [d[k], d[k + 1], d[k + 2]]; };
  const edge = []; for (let x = 0; x < w; x += 2) { edge.push(at(x, 0), at(x, h - 1)); } for (let y = 0; y < h; y += 2) { edge.push(at(0, y), at(w - 1, y)); }
  const med = (k) => edge.map((p) => p[k]).sort((p, q) => p - q)[Math.floor(edge.length / 2)];
  const bg = [med(0), med(1), med(2)], fg = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = at(x, y); if (Math.hypot(p[0] - bg[0], p[1] - bg[1], p[2] - bg[2]) > 45) fg.push(p); }
  if (fg.length > w * h * 0.03) {
    fg.sort((p, q) => (p[0] + p[1] + p[2]) - (q[0] + q[1] + q[2])); const cut = Math.floor(fg.length * 0.2), keep = fg.slice(cut, fg.length - cut || undefined);
    const m = (k) => keep.reduce((s, p) => s + p[k], 0) / keep.length; return L.rgbToHex(m(0), m(1), m(2));
  }
  const s = L.sampleRegion(d, w, h, w / 2, h / 2, Math.min(w, h) * 0.22);
  return s ? L.rgbToHex(s.r, s.g, s.b) : '#808080';
}
const FAM_NAME = { black: 'Black', charcoal: 'Charcoal', grey: 'Grey', white: 'White', navy: 'Navy', denim: 'Blue', brown: 'Brown', beige: 'Beige', olive: 'Olive', red: 'Red', orange: 'Orange', yellow: 'Yellow', green: 'Green', teal: 'Teal', blue: 'Blue', purple: 'Purple', pink: 'Pink' };
function itemFromCanvas(canvas, box, fields) {
  const hex = fields.hex || dominantHex(canvas, box);
  return { id: newId(), thumb: cropThumb(canvas, box).toDataURL('image/jpeg', 0.85), hex, colorName: fields.colorName || FAM_NAME[W.colorFamily(hex)] || '', cat: fields.cat, name: fields.name, pattern: fields.pattern || 'solid', formality: fields.formality, occasions: fields.occasions, warmth: fields.warmth || 2 };
}
async function aiCatalogue(canvases, status) {
  let added = 0;
  for (let i = 0; i < canvases.length; i += 4) {
    const batch = canvases.slice(i, i + 4);
    status(`Alex is reading your clothes… (${Math.min(i + 4, canvases.length)} of ${canvases.length} photos)`);
    const j = await gemini('text', W.wardrobeRequest(batch.map((c) => photoBase64(1024, c).split(',')[1])));
    const r = W.parseWardrobe(j, batch.length);
    if (r.error) throw new Error(r.error);
    for (const it of r.items) { WD.items.push(itemFromCanvas(batch[it.photo], it.box, { hex: it.hex, colorName: it.colorName, cat: it.cat, name: it.name, pattern: it.pattern, formality: it.formality, occasions: it.occasions.length ? it.occasions : ['casual'], warmth: it.warmth })); added++; }
  }
  await saveWardrobe(); return added;
}
function quickTag(canvases, box, done) {
  const picks = canvases.map(() => ({ cat: null, styles: [] }));
  box.innerHTML = `<div class="card"><h3>Tag your photos</h3><p class="muted small">One tap each. (Add a Google key and Alex recognises everything automatically.)</p>${canvases.map((c, i) => `<div class="qt"><img src="${cropThumb(c, null, 140).toDataURL('image/jpeg', 0.8)}" alt="Photo ${i + 1}"><div><div class="chips tight" id="qc${i}"></div><div class="chips tight" id="qs${i}" style="margin-top:6px"></div></div></div>`).join('')}<button class="btn gold" id="qtAdd">Add to my wardrobe</button></div>`;
  canvases.forEach((c, i) => { chipGroup($('qc' + i), CAT_CHIPS, null, (v) => { picks[i].cat = v; }); multiChips($('qs' + i), STYLE_CHIPS, picks[i].styles, () => {}); });
  $('qtAdd').onclick = async () => {
    let n = 0; canvases.forEach((c, i) => { const p = picks[i]; if (!p.cat) return; const d = W.defaultsFor(p.cat, p.styles); const hex = dominantHex(c, null); WD.items.push(itemFromCanvas(c, null, { hex, cat: p.cat, name: `${FAM_NAME[W.colorFamily(hex)] || ''} ${W.CATS[p.cat].toLowerCase().replace(/s$/, '')}`.trim(), formality: d.formality, occasions: d.occasions, warmth: d.warmth })); n++; });
    await saveWardrobe(); box.innerHTML = ''; done(n);
  };
}
async function renderWardrobe(R, el) {
  await loadWardrobe();
  el.innerHTML = `<h2>Your wardrobe</h2><p class="muted">Add photos of your clothes, shoes and belts. Laid flat, on a hanger or several together all work. ${gKey ? 'Alex recognises everything automatically.' : ''}</p>
    ${gKey ? '' : '<div id="wdKey"></div>'}
    <details class="card howto"><summary><b>How to photograph your clothes</b></summary><ul class="small muted"><li>One item per photo works best (two or three together is fine).</li><li>Lay it flat on a bed or floor, or hang it up, with a plain background.</li><li>Use daylight, and fill most of the photo with the item.</li><li>Shoes side by side, belts coiled or hung.</li><li>You can pick many photos at once.</li></ul></details>
    <button class="btn big gold" id="wdAdd">Add photos</button><input id="wdFile" type="file" accept="image/*" multiple hidden>
    ${gKey ? '<p class="muted small">Google key saved ✓</p>' : ''}
    <div class="spinner" id="wdSpin" aria-hidden="true" hidden></div>
    <p id="wdStatus" class="muted small" role="status" aria-live="polite"></p><p id="wdErr" class="error" role="alert" hidden></p>
    <div id="wdTag"></div><div id="wdGrid"></div>
    <dialog id="wdDlg" class="dlg"></dialog>`;
  if (!gKey) { $('wdKey').innerHTML = keyBoxHtml('With a key, Alex recognises every item from your photos, with nothing to tap.'); bindKeyBox($('wdKey'), () => renderWardrobe(R, el)); }
  const grid = () => {
    const g = $('wdGrid'); if (!g) return;
    if (!WD.items.length) { g.innerHTML = '<div class="card"><p class="muted">Nothing here yet. Add 5 to 10 photos to start. You can always add more later.</p></div>'; return; }
    g.innerHTML = [['untagged', 'Needs a tag (tap a photo to set its type)'], ...Object.entries(W.CATS)].map(([cat, label]) => { const its = WD.items.filter((i) => i.cat === cat); return its.length ? `<h3 class="section-title">${label} <span class="muted small">${its.length}</span></h3><div class="wd-grid">${its.map((i) => `<figure class="wd-item"><button class="wd-open" data-id="${i.id}" aria-label="Edit ${i.name}"><img src="${i.thumb}" alt="${i.name}"></button><figcaption>${i.name}</figcaption></figure>`).join('')}</div>` : ''; }).join('');
    g.querySelectorAll('.wd-open').forEach((b) => { b.onclick = () => editItem(b.dataset.id, grid); });
  };
  grid();
  $('wdAdd').onclick = () => $('wdFile').click();
  $('wdFile').onchange = async (e) => {
    const files = [...e.target.files].slice(0, 12); e.target.value = ''; if (!files.length) return;
    const status = (t) => { $('wdStatus').textContent = t; $('wdSpin').hidden = !t || /^Added|^$/.test(t); }, err = $('wdErr'); err.hidden = true;
    status(`Got ${files.length} photo${files.length === 1 ? '' : 's'}. Preparing…`);
    const canvases = [];
    try { for (const f of files) canvases.push(await fileToCanvas(f)); }
    catch (ex) { status(''); err.textContent = `${ex.message || 'A photo could not be read.'} Try a JPEG or PNG photo.`; err.hidden = false; return; }
    try {
      if (gKey) { const n = await aiCatalogue(canvases, status); status(`Added ${n} item${n === 1 ? '' : 's'} to your wardrobe.`); grid(); }
      else { status(''); quickTag(canvases, $('wdTag'), (n) => { status(`Added ${n} item${n === 1 ? '' : 's'}.`); grid(); }); }
    } catch (ex) {
      // Never lose the photos: keep them untagged so they can be tagged by hand.
      for (const c of canvases) { const hex = dominantHex(c, null); WD.items.push({ id: newId(), thumb: cropThumb(c, null).toDataURL('image/jpeg', 0.85), hex, colorName: FAM_NAME[W.colorFamily(hex)] || '', cat: 'untagged', name: 'Photo to tag', pattern: 'solid', formality: 2, occasions: ['casual'], warmth: 2 }); }
      await saveWardrobe(); grid(); status('');
      err.textContent = `Google could not read them: ${ex.message || 'something went wrong'} Your ${canvases.length} photo${canvases.length === 1 ? ' is' : 's are'} saved under "Needs a tag". Tap each one to choose its type, or fix the key in More and add them again.`; err.hidden = false;
    }
  };
}
function editItem(id, after) {
  const it = WD.items.find((x) => x.id === id), dlg = $('wdDlg'); if (!it) return;
  const draft = { name: it.name, cat: it.cat, occasions: [...it.occasions] };
  dlg.innerHTML = `<img src="${it.thumb}" alt="" style="width:100%;max-height:220px;object-fit:contain;border-radius:12px"><label class="field-label" for="eiName">Name</label><input id="eiName" type="text" value="${it.name.replace(/"/g, '&quot;')}" style="width:100%"><label class="field-label">Type</label><div class="chips tight" id="eiCat"></div><label class="field-label">Suits</label><div class="chips tight" id="eiOcc"></div><div class="row" style="margin-top:14px"><button class="btn primary" id="eiSave">Save</button><button class="btn secondary" id="eiDel">Remove</button></div><button class="btn link" id="eiClose">Close</button>`;
  chipGroup($('eiCat'), CAT_CHIPS, draft.cat, (v) => { draft.cat = v; });
  multiChips($('eiOcc'), W.W_OCC.map((o) => [o, o.charAt(0).toUpperCase() + o.slice(1)]), draft.occasions, () => {});
  $('eiSave').onclick = async () => { it.name = $('eiName').value.trim().slice(0, 60) || it.name; if (it.cat === 'untagged' && draft.cat !== 'untagged') { const d = W.defaultsFor(draft.cat, draft.occasions); it.formality = d.formality; it.warmth = d.warmth; if (it.name === 'Photo to tag') it.name = `${it.colorName} ${W.CATS[draft.cat].toLowerCase().replace(/s$/, '')}`.trim(); } it.cat = draft.cat; it.occasions = draft.occasions.length ? draft.occasions : ['casual']; await saveWardrobe(); dlg.close(); after(); };
  $('eiDel').onclick = async () => { WD.items = WD.items.filter((x) => x.id !== id); await saveWardrobe(); dlg.close(); after(); };
  $('eiClose').onclick = () => dlg.close();
  dlg.showModal ? dlg.showModal() : dlg.setAttribute('open', '');
}

/* ---------- Today tab ---------- */
const T = { mood: null, idx: 0, hot: false, img: null, busy: false, wore: null };
async function renderToday(R, el) {
  await loadWardrobe();
  if (!T.mood) T.mood = W.defaultMood();
  const hr = new Date().getHours(), greet = hr < 12 ? 'Good morning' : hr < 17 ? 'Good afternoon' : 'Good evening';
  if (!WD.items.length) {
    el.innerHTML = `<div class="today-head"><p class="eyebrow">${greet}</p><h2>What shall we wear today?</h2></div>
      <div class="card"><h3>Let's set up your wardrobe</h3><p class="muted">Take or upload photos of your clothes, shoes and belts once. After that, Alex plans your outfit every morning in one tap, with shoes, belt and a fragrance.</p><button class="btn big gold" id="tdSetup">Add my wardrobe</button></div>`;
    $('tdSetup').onclick = () => setTab('wardrobe'); return;
  }
  const res = W.suggestOutfits(WD.items, { mood: T.mood, season: R.season.name, history: wear.get(), dateKey: dayKey(), n: 5, hot: T.hot });
  const o = res.outfits.length ? res.outfits[T.idx % res.outfits.length] : null;
  const frag = W.fragranceFor(T.mood, T.hot);
  el.innerHTML = `<div class="today-head"><p class="eyebrow">${greet}</p><h2>Today's outfit</h2></div>
    <label class="field-label">How are you feeling today?</label><div class="chips" id="tdMood"></div>
    <label class="check-row"><input type="checkbox" id="tdHot" ${T.hot ? 'checked' : ''}> <span>It is hot today</span></label>
    <div id="tdBody"></div>`;
  chipGroup($('tdMood'), W.MOODS, T.mood, (v) => { T.mood = v; T.idx = 0; T.img = null; renderToday(R, el); });
  $('tdHot').onchange = (e) => { T.hot = e.target.checked; T.img = null; renderToday(R, el); };
  const body = $('tdBody');
  if (!o) { body.innerHTML = `<div class="card"><h3>Nothing to suggest yet</h3>${res.missing.map((m) => `<p>${m}</p>`).join('')}<button class="btn secondary" id="tdAddMore">Add more clothes</button></div>`; $('tdAddMore').onclick = () => setTab('wardrobe'); return; }
  const pcs = W.outfitPieces(o);
  body.innerHTML = `<div class="card outfit-card"><div class="pcs">${pcs.map((p) => `<figure><img src="${p.item.thumb}" alt="${p.item.name}"><figcaption><b>${SLOT[p.slot]}</b>${p.item.name}</figcaption></figure>`).join('')}</div>
      <div class="why">${o.why.map((w) => `<p>${w}</p>`).join('')}</div></div>
    <div class="card frag-card"><p class="eyebrow">Fragrance</p><p><b>${frag.note}</b></p><p class="muted small">Strength: ${frag.strength}. ${frag.tip}</p></div>
    ${res.missing.length ? `<div class="note"><b>To complete this:</b> ${res.missing.slice(0, 2).join(' ')}</div>` : ''}
    <div class="row"><button class="btn secondary" id="tdShuffle">Show another</button><button class="btn primary" id="tdWear">${T.wore === (o.parts.top || o.parts.onepiece).id ? 'Logged ✓' : "I'm wearing this"}</button></div>
    <button class="btn big gold" id="tdOnMe">Show me wearing this</button>
    <div id="tdImgBox"></div>`;
  $('tdShuffle').onclick = () => { T.idx++; T.img = null; renderToday(R, el); };
  $('tdWear').onclick = () => { wear.add(Object.values(o.parts).map((x) => x.id)); T.wore = (o.parts.top || o.parts.onepiece).id; $('tdWear').textContent = 'Logged ✓'; };
  $('tdOnMe').onclick = () => showOnMe(R, o);
  if (T.img) showOutfitImage();
}
function showOutfitImage() {
  const box = $('tdImgBox'); if (!box || !T.img) return;
  box.innerHTML = `<figure class="onme"><img src="${T.img}" alt="You wearing today's outfit"></figure><a class="btn secondary" download="my-outfit.png" href="${T.img}">Save this picture</a><p class="muted small">AI pictures are an approximation. Check the real fit and colours on the hanger.</p>`;
}
async function showOnMe(R, o) {
  const box = $('tdImgBox'); if (!box || T.busy) return;
  if (!gKey) { box.innerHTML = keyBoxHtml('Realistic pictures of you in this outfit use Google image AI.'); bindKeyBox(box, () => showOnMe(R, o)); return; }
  await restoreSelfie();
  if (!S.photo) { box.innerHTML = `<div class="note">Alex needs a photo of you for this. <button class="btn secondary" id="tdScan" style="margin-top:8px">Take a selfie</button></div>`; $('tdScan').onclick = () => { S.quick = true; S.step = 2; showScreen('wizard'); renderStep(); }; return; }
  const consented = store.get('ss.gconsent') === '1';
  if (!consented) { box.innerHTML = `<label class="check-row"><input type="checkbox" id="tdConsent"> <span>I agree my photo and these clothes are sent to Google to create this picture.</span></label><button class="btn primary" id="tdGoOk">Continue</button>`; $('tdGoOk').onclick = () => { if ($('tdConsent').checked) { store.set('ss.gconsent', '1'); showOnMe(R, o); } }; return; }
  T.busy = true; box.innerHTML = '<div class="spinner" aria-hidden="true"></div><p class="muted small" role="status">Alex is dressing you… this takes 20 to 40 seconds.</p>';
  try {
    const pcs = W.outfitPieces(o);
    const req = W.outfitImageRequest(photoBase64(1024).split(',')[1], pcs.map((p) => p.item.thumb.split(',')[1]), W.outfitImagePrompt(o, T.mood));
    const out = L.parseGeminiImage(await gemini('image', req));
    if (out.error) throw new Error(out.error);
    T.img = `data:${out.mime};base64,${out.data}`; showOutfitImage();
  } catch (e) { box.innerHTML = `<p class="error" role="alert">${e.message}</p><button class="btn secondary" id="tdRetry">Try again</button>`; $('tdRetry').onclick = () => showOnMe(R, o); }
  finally { T.busy = false; }
}

/* ---------- More tab (menu + settings) ---------- */
function renderMore(R, el) {
  el.innerHTML = `<h2>More</h2>
    <div class="menu">
      <button class="menu-item" data-go="look"><b>My style profile</b><span>Face shape, colours, signature look</span></button>
      <button class="menu-item" data-go="hair"><b>Hair and grooming</b><span>Cuts, beard and hair colour for your face</span></button>
      <button class="menu-item" data-go="colors"><b>My colours</b><span>Your palette, metals and what to avoid</span></button>
      <button class="menu-item" data-go="outfits"><b>Outfit and shopping ideas</b><span>Looks to build, accessories and where to spend</span></button>
    </div>
    <h3 class="section-title">Settings</h3>
    <div class="card" id="setCard">
      <p><b>Google key:</b> ${gKey ? 'saved on this device' : 'not added yet'}</p>
      ${gKey ? '<button class="btn secondary" id="setTest">Test my key</button><p id="setTestOut" class="small" role="status" aria-live="polite"></p><button class="btn secondary" id="setTestImg">Test picture-making (costs a few cents)</button><p id="setTestImgOut" class="small" role="status" aria-live="polite"></p><button class="btn secondary" id="setForget">Remove my key</button>' : '<div id="setKey"></div>'}
      <details class="muted small"><summary>Model names</summary><label class="field-label" for="setText">Reads photos (text model)</label><input id="setText" type="text" value="${gTextModel}" style="width:100%"><label class="field-label" for="setImg">Makes pictures (image model)</label><input id="setImg" type="text" value="${gModel}" style="width:100%"></details>
      <label class="check-row"><input type="checkbox" id="setSelfie" ${store.get('ss.selfie') === '1' ? 'checked' : ''} ${S.photo ? '' : 'disabled'}> <span>Remember my selfie on this device, so I do not need to scan again${S.photo ? '' : ' (scan a selfie first)'}.</span></label>
      <button class="btn secondary" id="setEdit">Edit my details</button>
      <button class="btn secondary" id="setRescan">Redo my selfie</button>
      <button class="btn secondary" id="setClear">Clear everything on this device</button>
    </div><p class="muted small" style="text-align:center">App version ${VERSION}</p>${DISCLAIMER}`;
  el.querySelectorAll('.menu-item').forEach((b) => { b.onclick = () => setTab(b.dataset.go); });
  if (gKey) $('setTest').onclick = async () => { const out = $('setTestOut'); out.textContent = 'Testing…'; try { const j = await gemini('text', { contents: [{ parts: [{ text: 'Reply with the single word OK.' }] }] }); const t = (((j.candidates || [])[0] || {}).content || {}).parts; out.textContent = t && t.length ? `Your key works ✓ (reading model: ${gTextModel}). Picture-making uses ${gModel} and may need billing turned on.` : 'Google answered but with no text. Try again.'; out.style.color = 'var(--good)'; } catch (e) { out.textContent = e.message; out.style.color = 'var(--bad)'; } };
  if (gKey) $('setTestImg').onclick = async () => { const out = $('setTestImgOut'); out.style.color = ''; out.textContent = 'Asking Google to make one small test picture…'; try { const r = L.parseGeminiImage(await gemini('image', { contents: [{ parts: [{ text: 'A simple, realistic photo of a red apple on a white table.' }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } })); if (r.error) throw new Error(r.error); out.innerHTML = `Picture-making works ✓ <img src="data:${r.mime};base64,${r.data}" alt="test picture" style="width:90px;border-radius:10px;vertical-align:middle">`; out.style.color = 'var(--good)'; } catch (e) { out.textContent = e.message; out.style.color = 'var(--bad)'; } };
  if (gKey) $('setForget').onclick = () => { gKey = ''; store.del('ss.gkey'); store.del('ss.gconsent'); renderMore(R, el); }; else { $('setKey').innerHTML = keyBoxHtml('Needed for reading your wardrobe photos and for realistic pictures.'); bindKeyBox($('setKey'), () => renderMore(R, el)); }
  const nm = (id, key, set) => { $(id).onchange = (e) => { const v = e.target.value.trim(); if (/^[a-z0-9._-]+$/i.test(v)) { set(v); store.set(key, v); } else e.target.value = key === 'ss.gtext' ? gTextModel : gModel; }; };
  nm('setText', 'ss.gtext', (v) => { gTextModel = v; }); nm('setImg', 'ss.gmodel', (v) => { gModel = v; });
  $('setSelfie').onchange = (e) => rememberSelfie(e.target.checked);
  $('setEdit').onclick = () => { S.quick = false; S.step = 1; showScreen('wizard'); renderStep(); };
  $('setRescan').onclick = () => { S.quick = true; S.step = 2; S.lm = null; S.photo = null; S.manual = false; showScreen('wizard'); renderStep(); };
  $('setClear').onclick = async () => { if (!confirm('Clear your profile, wardrobe, photo and key from this device?')) return; await idb.del('wardrobe'); await idb.del('selfie'); for (const k of ['ss.wear', 'ss.selfie', 'ss.gkey', 'ss.gconsent']) store.del(k); WD.items = []; WD.loaded = true; gKey = ''; T.img = null; resetAll(); };
}

/* ---------- Boot ---------- */
showScreen('welcome');
if (DEMO && new URLSearchParams(location.search).get('go') === 'results') {
  // Test hook: jump straight to a populated results screen with a synthetic face
  S.step = 2; showScreen('wizard'); renderStep(); $('btnDemo').click();
  P.quiz.answers = [0, 2, 2, 1]; P.quiz.setting = 'smart'; P.body = { chest: 100, waist: 85, hips: 98 }; P.heightCm = 178; P.done = true;
  showResults('look');
}

restoreSelfie();
