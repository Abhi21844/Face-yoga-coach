// Camera rep counting: pure logic (no DOM, no MediaPipe) so it can be unit-tested with synthetic skeletons.
// Input: MediaPipe Pose landmarks (33 points, x/y normalised 0..1 with y pointing down, plus visibility).

export const LM = { nose: 0, lSh: 11, rSh: 12, lEl: 13, rEl: 14, lWr: 15, rWr: 16, lHip: 23, rHip: 24, lKn: 25, rKn: 26, lAn: 27, rAn: 28 };
// [first, middle, last] landmark index per side; the angle is measured at the middle joint.
const CHAINS = {
  knee:  { L: [LM.lHip, LM.lKn, LM.lAn], R: [LM.rHip, LM.rKn, LM.rAn] },
  elbow: { L: [LM.lSh, LM.lEl, LM.lWr],  R: [LM.rSh, LM.rEl, LM.rWr] },
  hip:   { L: [LM.lSh, LM.lHip, LM.lKn], R: [LM.rSh, LM.rHip, LM.rKn] },
  abd:   { L: [LM.lHip, LM.lSh, LM.lWr], R: [LM.rHip, LM.rSh, LM.rWr] }, // arm raise away from the body
  lift:  { L: [LM.lWr, LM.lSh, LM.lHip], R: [LM.rWr, LM.rSh, LM.rHip] }, // wrist height above shoulder, in % of torso length
};
export const MIN_VIS = 0.5;

export function angleDeg(a, b, c) {
  const v1x = a.x - b.x, v1y = a.y - b.y, v2x = c.x - b.x, v2y = c.y - b.y;
  const n = Math.hypot(v1x, v1y) * Math.hypot(v2x, v2y);
  if (n < 1e-9) return NaN;
  return (Math.acos(Math.max(-1, Math.min(1, (v1x * v2x + v1y * v2y) / n))) * 180) / Math.PI;
}

export function angleDeg3(a, b, c) {
  const v1 = [a.x - b.x, a.y - b.y, (a.z || 0) - (b.z || 0)], v2 = [c.x - b.x, c.y - b.y, (c.z || 0) - (b.z || 0)];
  const n = Math.hypot(...v1) * Math.hypot(...v2);
  if (n < 1e-12) return NaN;
  return (Math.acos(Math.max(-1, Math.min(1, (v1[0] * v2[0] + v1[1] * v2[1] + v1[2] * v2[2]) / n))) * 180) / Math.PI;
}

// Value of a joint signal for one side, or null when its points are not reliably visible.
function sideValue(lm, kind, side, aspect, world) {
  const [ia, ib, ic] = CHAINS[kind][side];
  const a = lm[ia], b = lm[ib], c = lm[ic];
  if (!a || !b || !c) return null;
  const vis = Math.min(a.visibility ?? 1, b.visibility ?? 1, c.visibility ?? 1);
  if (vis < MIN_VIS) return null;
  // Joint angles use MediaPipe's 3D "world" landmarks when available: they do not shrink when the person faces the camera.
  if (world && kind !== 'lift' && world[ia] && world[ib] && world[ic]) {
    const v3 = angleDeg3(world[ia], world[ib], world[ic]);
    return Number.isNaN(v3) ? null : { value: v3, vis };
  }
  const p = (q) => ({ x: q.x * aspect, y: q.y }); // undo the stretch of a non-square camera frame
  if (kind === 'lift') {
    const wrist = p(a), sh = p(b), hip = p(c);
    const torso = Math.hypot(sh.x - hip.x, sh.y - hip.y);
    if (torso < 1e-6) return null;
    return { value: (100 * (sh.y - wrist.y)) / torso, vis };
  }
  const v = angleDeg(p(a), p(b), p(c));
  return Number.isNaN(v) ? null : { value: v, vis };
}
export function signalFrom(lm, kind, { aspect = 1, mode = 'mean', world = null } = {}) {
  const sides = ['L', 'R'].map((s) => sideValue(lm, kind, s, aspect, world)).filter(Boolean);
  if (!sides.length) return null;
  const vals = sides.map((s) => s.value);
  return mode === 'min' ? Math.min(...vals) : vals.reduce((a, b) => a + b, 0) / vals.length;
}

// A rep is a clear swing of the joint signal and back, whatever the exact start angle (this adapts to body size, camera
// angle and how the phone is propped). `down`: the signal falls while working (knee/elbow bending); otherwise it rises.
// `amp`: the minimum swing (degrees; % of torso for presses) that counts as a full rep at Normal sensitivity.
// Values were set from MoveKit-style reference movement and checked against real footage run through MediaPipe.
export const TRACKERS = {
  squat:   { label: 'Squat',          kind: 'knee',  down: true,  amp: 35, tip: 'Prop your phone about 2 m away at hip height. Side-on or facing the camera both work.' },
  lunge:   { label: 'Lunge / split squat', kind: 'knee', down: true, amp: 32, bothSides: true, tip: 'Stand side-on, 2 m from the phone. Reps from both legs are counted together.' },
  hinge:   { label: 'Hip hinge',      kind: 'hip',   down: true,  amp: 35, tip: 'Stand side-on to the phone so it can see your back and legs.' },
  bridge:  { label: 'Glute bridge',   kind: 'hip',   down: false, amp: 25, tip: 'Lie side-on to the phone, 2 m away, with your whole body in view.' },
  situp:   { label: 'Sit-up / crunch', kind: 'hip',  down: true,  amp: 25, tip: 'Lie side-on to the phone. Small crunches may need the Easier setting.' },
  pushup:  { label: 'Push-up',        kind: 'elbow', down: true,  amp: 40, tip: 'Place the phone on the floor, 2 m away, with your whole body in view.' },
  curl:    { label: 'Curl',           kind: 'elbow', down: true,  amp: 35, tip: 'Face the phone, arms visible. Start with arms hanging straight.' },
  row:     { label: 'Row',            kind: 'elbow', down: true,  amp: 35, tip: 'Stand side-on so the phone sees your elbow and shoulder.' },
  pullup:  { label: 'Pull-up',        kind: 'elbow', down: true,  amp: 40, tip: 'Face the phone with arms and head in view.' },
  press:   { label: 'Overhead press', kind: 'lift',  down: false, amp: 40, tip: 'Face the phone. Start with hands at your shoulders.' },
  lateral: { label: 'Lateral raise',  kind: 'abd',   down: false, amp: 35, tip: 'Face the phone with both arms in view.' },
};

const RULES = [
  ['pullup', /\b(pull[- ]?ups?|chin[- ]?ups?)\b/i, /assisted|machine|negative|scapular|band/i],
  ['pushup', /\bpush[- ]?ups?\b/i, /pike|handstand|wall|incline|decline|spider|plyo|clap|archer|hindu|diamond.*knee/i],
  ['squat', /\bsquats?\b/i, /split|bulgarian|lunge|jump|pistol|hack|sissy|wall|overhead|to stand|thruster|press|machine|smith|cossack/i],
  ['lunge', /\b(lunges?|split squats?|step[- ]?ups?)\b/i, /walking|jump|lateral|curtsy|slide|slider|rotation|twist/i],
  ['hinge', /\b(deadlifts?|good mornings?|hip hinges?)\b/i, /single|one[- ]arm|stiff[- ]leg.*kettlebell swing/i],
  ['bridge', /\b(glute bridges?|hip thrusts?)\b/i, /single|one[- ]leg|march|hold/i],
  ['situp', /\b(sit[- ]?ups?|crunch(es)?)\b/i, /reverse|bicycle|cable|machine|twist|oblique|side|v-up/i],
  ['press', /\b(overhead press|shoulder press|military press|push press|arnold press)\b/i, /single|one[- ]arm|behind|landmine|machine|seated.*machine|kneeling/i],
  ['lateral', /\b(lateral raises?|side raises?)\b/i, /single|one[- ]arm|cable|machine|lying|prone|incline|leaning/i],
  ['curl', /\bcurls?\b/i, /leg|hamstring|nordic|wrist|reverse|concentration|preacher|cable|machine|spider|incline|lying|zottman|triceps|jefferson|spinal|roll|knee|alternat/i],
  ['row', /\brows?\b/i, /rowing|rower|machine|cable|inverted|upright|renegade|single|one[- ]arm|seal|t-bar|kayak|sled|battle|erg/i],
];
export function trackerFor(ex) {
  for (const [key, yes, no] of RULES) {
    if (!yes.test(ex.n) || no.test(ex.n)) continue;
    // one-sided exercises can only be counted when both legs share the signal (lunges); otherwise count manually
    if (ex.u && key !== 'lunge') return null;
    return key;
  }
  return null;
}

// ---------- the counter ----------
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const SENS = { '-1': 'Easier', '0': 'Normal', '1': 'Strict' };
const WINDOW_MS = 3000;

export class RepCounter {
  constructor(key, { sens = 0, aspect = 1, now = 0 } = {}) {
    const t = TRACKERS[key];
    if (!t) throw new Error('unknown tracker ' + key);
    this.key = key; this.t = t; this.aspect = aspect;
    this.setSensitivity(sens);
    this.reps = 0; this.state = 'seek'; this.v = null; this.u = 0; this.base = 0;
    this.buf = []; this.firstSeen = null; this.lastSeen = now; this.visible = true; this.cycle = null; this.maxRise = 0;
  }
  setSensitivity(sens) { this.sens = sens; this.A = this.t.amp * (sens < 0 ? 0.7 : sens > 0 ? 1.25 : 1); }
  // u rises while the user is working, so one set of rules serves every movement
  toU(v) { return this.t.down ? -v : v; }
  reset() { this.state = 'seek'; this.buf = []; this.firstSeen = null; this.cycle = null; this.maxRise = 0; }

  update(lm, tMs, world = null) {
    const raw = lm ? signalFrom(lm, this.t.kind, { aspect: this.aspect, mode: this.t.mode || 'mean', world }) : null;
    let event = null, feedback = null;
    if (raw === null) {
      if (tMs - this.lastSeen > 1200 && this.visible) { this.visible = false; this.reset(); feedback = 'Step back so your whole body is in view'; }
      return this.out(event, feedback);
    }
    this.lastSeen = tMs; this.visible = true;
    this.v = this.v === null ? raw : this.v + 0.5 * (raw - this.v); // light smoothing
    const u = (this.u = this.toU(this.v)), A = this.A;
    this.buf.push([tMs, u]);
    while (this.buf.length && tMs - this.buf[0][0] > WINDOW_MS) this.buf.shift();

    if (this.state === 'seek') {
      if (this.firstSeen === null) this.firstSeen = tMs;
      if (tMs - this.firstSeen >= 600) { this.state = 'up'; this.maxRise = 0; event = 'ready'; feedback = 'Go'; }
      else feedback = 'Get into the starting position';
    } else if (this.state === 'up') {
      this.base = Math.min(...this.buf.map((b) => b[1]));
      const rise = u - this.base;
      this.maxRise = Math.max(this.maxRise, rise);
      if (rise >= A) { this.state = 'down'; this.cycle = { t0: tMs, peak: u, base: this.base }; this.maxRise = 0; }
      else if (this.maxRise >= 0.55 * A && rise <= 0.25 * A) { event = 'partial'; feedback = 'Go a little further'; this.maxRise = 0; }
    } else { // 'down': working phase, waiting for the way back
      const c = this.cycle;
      c.peak = Math.max(c.peak, u);
      const swing = c.peak - c.base;
      if (c.peak - u >= Math.max(0.6 * A, 0.55 * swing)) {
        const dur = tMs - c.t0;
        if (dur >= 450) { this.reps++; event = 'rep'; feedback = dur < 900 ? 'Slow down and control it' : 'Good rep'; }
        this.state = 'up'; this.buf = [[tMs, u]]; this.cycle = null; this.maxRise = 0;
      } else if (tMs - c.t0 > 15000) { this.reset(); feedback = 'Get into the starting position'; }
    }
    return this.out(event, feedback);
  }
  out(event, feedback) {
    const progress = this.state === 'down' ? 1 - clamp((this.cycle.peak - this.u) / Math.max(1, this.cycle.peak - this.cycle.base), 0, 1) * 0 : clamp((this.u - this.base) / this.A, 0, 1);
    if (feedback) this.lastFeedback = feedback;
    return { reps: this.reps, state: this.state, value: this.v, progress, event, feedback, visible: this.visible };
  }
}

// How many reps to expect: one-sided exercises are counted per side, so a counter that sees both sides needs double.
export const targetFor = (it, key) => (it.perSide && TRACKERS[key]?.bothSides ? it.reps * 2 : it.reps);
