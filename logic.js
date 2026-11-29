// Face Yoga Coach - pure logic (no DOM, no camera). Unit-tested in test/logic.test.mjs.
// Everything here runs on numbers produced by MediaPipe Face Landmarker in the browser.

export const clamp = (v, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const avg = (...n) => n.reduce((a, b) => a + b, 0) / n.length;

/* ---------- Landmark indices (MediaPipe 478-point face mesh) ---------- */
export const LM = {
  foreheadTop: 10, chin: 152,
  eyeOuterA: 33, eyeOuterB: 263,
  mouthL: 61, mouthR: 291, lipTop: 13, lipBottom: 14,
  browL: 105, browR: 334, lidL: 159, lidR: 386,
  cheekL: 205, cheekR: 425,
};

/* ---------- Feature extraction ---------- */
// lm: array of {x,y,z} normalised 0..1. bs: {blendshapeName: score}. dims: {w,h} video pixels
// (so distances are not distorted by a non-square frame).
export function extractFeatures(lm, bs = {}, dims = { w: 1, h: 1 }) {
  const d = (a, b) => Math.hypot((lm[a].x - lm[b].x) * dims.w, (lm[a].y - lm[b].y) * dims.h);
  const faceH = d(LM.foreheadTop, LM.chin) || 1;
  const iod = d(LM.eyeOuterA, LM.eyeOuterB) || 1; // outer-eye-corner distance, our size reference
  const b = (n) => bs[n] || 0;
  return {
    smile: avg(b('mouthSmileLeft'), b('mouthSmileRight')),
    cheekSquint: avg(b('cheekSquintLeft'), b('cheekSquintRight')),
    eyeSquint: avg(b('eyeSquintLeft'), b('eyeSquintRight')),
    browUp: 0.5 * b('browInnerUp') + 0.5 * avg(b('browOuterUpLeft'), b('browOuterUpRight')),
    jawOpen: b('jawOpen'),
    pucker: b('mouthPucker'),
    cheekPuff: b('cheekPuff'),
    browGap: avg(d(LM.browL, LM.lidL), d(LM.browR, LM.lidR)) / iod,
    mouthW: d(LM.mouthL, LM.mouthR) / iod,
    cheekW: d(LM.cheekL, LM.cheekR) / iod,
    lipGap: d(LM.lipTop, LM.lipBottom) / faceH,
  };
}

export const NEUTRAL_FALLBACK = {
  smile: 0, cheekSquint: 0, eyeSquint: 0, browUp: 0, jawOpen: 0, pucker: 0, cheekPuff: 0,
  browGap: 0.27, mouthW: 0.62, cheekW: 1.25, lipGap: 0.004,
};

// Average of calibration frames: the person's own relaxed face. Scores are measured against it.
// A "neutral" face can't have a big smile or open jaw: if someone smiles during calibration the blendshape
// baselines are capped, so their exercises still register.
const BASELINE_CAP = { smile: 0.25, cheekSquint: 0.25, eyeSquint: 0.3, browUp: 0.25, jawOpen: 0.15, pucker: 0.25, cheekPuff: 0.15 };
export function makeBaseline(frames) {
  if (!frames || !frames.length) return { ...NEUTRAL_FALLBACK };
  const out = {};
  for (const k of Object.keys(NEUTRAL_FALLBACK)) {
    const v = avg(...frames.map((f) => f[k]));
    out[k] = k in BASELINE_CAP ? Math.min(v, BASELINE_CAP[k]) : v;
  }
  return out;
}

/* ---------- Exercises ----------
   score(f, base) -> { score: 0..1, hint?: string }. Higher = stronger movement.
   Threshold range [lo, hi] is mapped from the sensitivity slider (1 hardest .. 10 easiest). */
const gain = (cur, base, span) => clamp((cur - base) / span);

export const EXERCISES = [
  {
    id: 'cheek',
    name: 'Cheek lift',
    icon: '😊',
    instruction: 'Smile and push your cheeks up towards your eyes.',
    cue: 'Smile and lift your cheeks up high.',
    holdSeconds: 3,
    goal: 5,
    countOn: 'hold',
    range: [0.1, 0.5],
    defaultSensitivity: 6,
    tips: { low: 'Smile and lift higher', near: 'Almost. Push the cheeks up more' },
    score(f, b) {
      const smile = clamp(f.smile - b.smile);
      // cheeks pushing up shows as cheek squint and a narrowing of the eyes
      const squint = Math.max(clamp(f.cheekSquint - b.cheekSquint), 0.8 * clamp(f.eyeSquint - b.eyeSquint));
      const gate = clamp(smile / 0.25); // cheeks only count once you are actually smiling
      // smile alone is capped low: a plain smile must not pass as a cheek lift at normal sensitivity
      return { score: clamp((0.65 * squint + 0.35 * Math.min(smile, 0.6)) * gate) };
    },
  },
  {
    id: 'brow',
    name: 'Eyebrow raise',
    icon: '😮',
    instruction: 'Lift both eyebrows as high as you can and hold. Keep your eyes soft.',
    cue: 'Lift your eyebrows up and hold.',
    holdSeconds: 3,
    goal: 5,
    countOn: 'hold',
    range: [0.15, 0.7],
    defaultSensitivity: 6,
    tips: { low: 'Lift your eyebrows higher', near: 'Higher. Reach for the ceiling' },
    score(f, b) {
      const blend = clamp((f.browUp - b.browUp) / 0.6);
      // landmark check: brow-to-eyelid gap grows relative to your own relaxed face
      const lm = clamp((f.browGap / b.browGap - 1) / 0.25);
      return { score: clamp(0.65 * blend + 0.35 * lm) };
    },
  },
  {
    id: 'fish',
    name: 'Fish face',
    icon: '🐟',
    instruction: 'Suck your cheeks in and pucker your lips like a fish. Keep your mouth closed.',
    cue: 'Suck your cheeks in like a fish.',
    holdSeconds: 3,
    goal: 5,
    countOn: 'hold',
    range: [0.2, 0.65],
    defaultSensitivity: 6,
    tips: { low: 'Suck your cheeks in more', near: 'Almost. Pull the cheeks in and pucker' },
    score(f, b) {
      const pucker = clamp((f.pucker - b.pucker) / 0.5);
      const narrow = clamp((1 - f.mouthW / b.mouthW) / 0.22);   // mouth gets narrower
      const hollow = clamp((1 - f.cheekW / b.cheekW) / 0.08);   // cheeks pull inwards
      // hollow cheeks carry the score so a plain kiss-pucker is not enough
      let score = (0.2 * pucker + 0.3 * narrow + 0.5 * hollow) * (0.5 + 0.5 * hollow);
      let hint;
      if (f.jawOpen - b.jawOpen > 0.3) { score *= 0.3; hint = 'Keep your lips together'; }
      else if (f.cheekPuff - b.cheekPuff > 0.3) { score *= 0.3; hint = 'Suck your cheeks in, don\'t puff them out'; }
      return { score: clamp(score), hint };
    },
  },
  {
    id: 'jaw',
    name: 'Jaw release',
    icon: '🥱',
    instruction: 'Open your mouth wide, hold, then let your jaw relax completely.',
    cue: 'Open your mouth wide.',
    holdSeconds: 2,
    goal: 5,
    countOn: 'release', // the rep counts when you let go after a long enough hold
    range: [0.2, 0.7],
    defaultSensitivity: 6,
    tips: { low: 'Open wider', near: 'A little wider' },
    score(f, b) {
      const jaw = clamp((f.jawOpen - b.jawOpen) / 0.6);
      const gap = clamp((f.lipGap - b.lipGap) / 0.15);
      return { score: clamp(0.7 * jaw + 0.3 * gap) };
    },
  },
  {
    id: 'smile',
    name: 'Smile hold',
    icon: '😁',
    instruction: 'Smile as wide as you can with your lips closed, and hold.',
    cue: 'Smile wide, lips closed.',
    holdSeconds: 5,
    goal: 3,
    countOn: 'hold',
    range: [0.2, 0.65],
    defaultSensitivity: 6,
    tips: { low: 'Smile wider', near: 'Wider. Stretch the corners of your mouth' },
    score(f, b) {
      const smile = clamp((f.smile - b.smile) / 0.7);
      const wide = clamp((f.mouthW / b.mouthW - 1) / 0.2);
      let score = 0.65 * smile + 0.35 * wide;
      let hint;
      const open = f.jawOpen - b.jawOpen > 0.15 || f.lipGap - b.lipGap > 0.025;
      if (open) { score *= 0.25; if (smile > 0.4) hint = 'Keep your lips closed'; }
      return { score: clamp(score), hint };
    },
  },
];

export const exerciseById = (id) => EXERCISES.find((e) => e.id === id);

export function thresholdFor(ex, sensitivity) {
  const [lo, hi] = ex.range;
  const s = clamp((sensitivity - 1) / 9); // 0 (hardest) .. 1 (easiest)
  return hi - (hi - lo) * s;
}

/* ---------- Rep / hold tracker ----------
   idle -> holding (score >= threshold for a short debounce) -> done (rep counted, must relax to re-arm).
   Brief dips below the release threshold are forgiven (grace) so a wobbly face does not reset the hold.
   countOn 'hold': rep counts the moment the hold target is reached.
   countOn 'release': rep counts when you relax after having held long enough (jaw release). */
export function createTracker({ holdSeconds, goal = 5, countOn = 'hold', debounce = 0.12, grace = 0.35 }) {
  const t = { state: 'idle', hold: 0, reps: 0, goal, holdSeconds, bestHold: 0, reached: false };
  let lastT = null, aboveSince = null, belowSince = null;

  t.reset = () => { Object.assign(t, { state: 'idle', hold: 0, reps: 0, bestHold: 0, reached: false, finished: false }); lastT = aboveSince = belowSince = null; };

  // score: number or null (no face). now: seconds. threshold: on-level. Returns list of events.
  t.update = (score, now, threshold) => {
    const events = [];
    const dt = lastT == null ? 0 : Math.min(now - lastT, 0.2);
    lastT = now;
    const s = score == null ? 0 : score;
    const on = s >= threshold;
    const off = s < threshold * 0.65; // hysteresis

    if (t.state === 'idle') {
      if (on) {
        if (aboveSince == null) aboveSince = now;
        if (now - aboveSince >= debounce) {
          t.state = 'holding'; t.hold = 0; t.reached = false; belowSince = null;
          events.push('holdstart');
        }
      } else aboveSince = null;
    } else if (t.state === 'holding') {
      if (off) {
        if (belowSince == null) belowSince = now;
        if (now - belowSince > grace) {
          if (countOn === 'release' && t.reached) { t.reps++; events.push('rep'); }
          else if (t.hold > 0.6) events.push('early');
          t.state = 'idle'; t.hold = 0; aboveSince = belowSince = null;
        }
      } else {
        belowSince = null;
        t.hold += dt;
        t.bestHold = Math.max(t.bestHold, t.hold);
        if (t.hold >= holdSeconds) {
          if (countOn === 'hold') {
            t.reps++; t.state = 'done'; belowSince = null;
            events.push('rep');
          } else if (!t.reached) { t.reached = true; events.push('holdreached'); }
        }
      }
    } else if (t.state === 'done') {
      if (off) {
        if (belowSince == null) belowSince = now;
        if (now - belowSince > grace) { t.state = 'idle'; t.hold = 0; aboveSince = belowSince = null; events.push('rearmed'); }
      } else belowSince = null;
    }
    if (t.reps >= goal && !t.finished) { t.finished = true; events.push('goal'); }
    return events;
  };
  t.finished = false;
  return t;
}

/* ---------- Coach: rate-limited lines ----------
   The same words are never repeated within repeatGap seconds, a key (kind of message) not within its own gap,
   and ordinary lines keep globalGap seconds apart. priority lines (rep done, exercise start) skip only the global gap. */
export function createCoach({ speak = () => {}, show = () => {}, now, globalGap = 2.5, repeatGap = 8 }) {
  const lastText = new Map(), lastKey = new Map();
  let lastAny = -Infinity;
  return {
    say(text, { key = text, gap = 6, priority = false } = {}) {
      const t = now();
      if (t - (lastText.get(text) ?? -Infinity) < repeatGap) return false;
      if (t - (lastKey.get(key) ?? -Infinity) < gap) return false;
      if (!priority && t - lastAny < globalGap) return false;
      lastText.set(text, t); lastKey.set(key, t); lastAny = t;
      show(text); speak(text);
      return true;
    },
    reset() { lastText.clear(); lastKey.clear(); lastAny = -Infinity; },
  };
}

/* ---------- Scoring, dates, streaks ---------- */
export function scoreExercise(reps, goal) { return Math.round(100 * clamp(reps / goal)); }
export function scoreSession(results) {
  if (!results.length) return 0;
  return Math.round(avg(...results.map((r) => scoreExercise(r.reps, r.goal))));
}
export function scoreLabel(score) {
  if (score >= 90) return 'Radiant';
  if (score >= 70) return 'Glowing';
  if (score >= 40) return 'Warming up';
  return 'Gentle start';
}

export function dateKey(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function prevDay(key) {
  const [y, m, d] = key.split('-').map(Number);
  return dateKey(new Date(y, m - 1, d - 1));
}
// Consecutive days with a finished session. Today not done yet does not break a streak that ran up to yesterday.
export function computeStreak(history, today = dateKey()) {
  const days = new Set(history.map((h) => h.date));
  let cursor = days.has(today) ? today : prevDay(today);
  let n = 0;
  while (days.has(cursor)) { n++; cursor = prevDay(cursor); }
  return n;
}
