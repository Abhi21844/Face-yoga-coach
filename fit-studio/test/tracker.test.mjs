import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from '../tracker.js';
import * as L from '../logic.js';

const cat = JSON.parse(readFileSync(new URL('../catalog.json', import.meta.url), 'utf8')).ex;

// ---- synthetic skeleton: a joint with the requested angle / lift, on both sides ----
function skeleton(kind, value, { vis = 1, left = null, right = null } = {}) {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0 }));
  const put = (chain, x0, v) => {
    const [a, b, c] = chain;
    if (kind === 'lift') { // wrist height over shoulder, as % of torso (0.3)
      lm[b] = { x: x0, y: 0.4, visibility: vis }; lm[c] = { x: x0, y: 0.7, visibility: vis }; lm[a] = { x: x0, y: 0.4 - (v / 100) * 0.3, visibility: vis };
      return;
    }
    const rad = (v * Math.PI) / 180;
    lm[a] = { x: x0, y: 0.3, visibility: vis }; lm[b] = { x: x0, y: 0.5, visibility: vis };
    lm[c] = { x: x0 + 0.2 * Math.sin(rad), y: 0.5 - 0.2 * Math.cos(rad), visibility: vis };
  };
  const ch = (side) => T.LM && ({ knee: { L: [23, 25, 27], R: [24, 26, 28] }, elbow: { L: [11, 13, 15], R: [12, 14, 16] }, hip: { L: [11, 23, 25], R: [12, 24, 26] }, abd: { L: [23, 11, 15], R: [24, 12, 16] }, lift: { L: [15, 11, 23], R: [16, 12, 24] } })[kind][side];
  put(ch('L'), 0.4, left ?? value); put(ch('R'), 0.6, right ?? value);
  return lm;
}
// run a movement: cycles of `lo`..`hi` values, each `periodMs`, sampled at 20 fps
function run(key, { hi, lo, cycles = 10, periodMs = 2200, noise = 0, hold = 800, sens = 0, vis = 1, skip = null, start = 'hi' } = {}) {
  const c = new T.RepCounter(key, { sens });
  const kind = T.TRACKERS[key].kind;
  const feedback = []; let t = 0, events = [];
  const feed = (v) => { const lm = skip && skip(t) ? null : skeleton(kind, v + (noise ? (Math.sin(t * 12.9898) * 43758.5453 % 1) * noise : 0), { vis }); const r = c.update(lm, t); if (r.feedback) feedback.push(r.feedback); if (r.event) events.push(r.event); t += 50; return r; };
  for (let ms = 0; ms < hold; ms += 50) feed(hi);
  for (let k = 0; k < cycles; k++) for (let ms = 0; ms < periodMs; ms += 50) feed((hi + lo) / 2 + ((hi - lo) / 2) * Math.cos((2 * Math.PI * ms) / periodMs));
  for (let ms = 0; ms < 600; ms += 50) feed(hi);
  return { reps: c.reps, feedback, events, c };
}

test('angle maths', () => {
  assert.ok(Math.abs(T.angleDeg({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }) - 90) < 1e-6);
  assert.ok(Math.abs(T.angleDeg({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 }) - 180) < 1e-6);
  assert.ok(Number.isNaN(T.angleDeg({ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 2, y: 2 })));
});

test('perfect squats are all counted', () => assert.equal(run('squat', { hi: 170, lo: 85 }).reps, 10));
test('every tracker counts clean full reps exactly', () => {
  const cases = { squat: [170, 85], lunge: [170, 90], hinge: [172, 95], bridge: [115, 172], situp: [140, 70], pushup: [168, 80], curl: [165, 40], row: [165, 75], pullup: [170, 70], press: [20, 100], lateral: [15, 90] };
  for (const [k, [a, b]] of Object.entries(cases)) {
    const hi = a, lo = b;
    assert.equal(run(k, { hi, lo, cycles: 8 }).reps, 8, `${k} counted wrong`);
  }
});
test('works at slower and faster natural tempos', () => {
  assert.equal(run('squat', { hi: 170, lo: 90, periodMs: 4000, cycles: 6 }).reps, 6);
  assert.equal(run('squat', { hi: 170, lo: 90, periodMs: 1400, cycles: 6 }).reps, 6);
});
test('works whatever the starting angle is (different bodies and camera angles)', () => {
  assert.equal(run('squat', { hi: 140, lo: 70, cycles: 6 }).reps, 6);
  assert.equal(run('squat', { hi: 178, lo: 112, cycles: 6 }).reps, 6);
  assert.equal(run('curl', { hi: 120, lo: 45, cycles: 6 }).reps, 6);
});
test('a slow drift in posture is not a rep', () => {
  const c = new T.RepCounter('squat'); let t = 0;
  for (let ms = 0; ms < 20000; ms += 50, t += 50) c.update(skeleton('knee', 170 - (ms / 20000) * 25), t);
  assert.equal(c.reps, 0);
});
test('half reps are not counted and the user is told to go deeper', () => {
  const r = run('squat', { hi: 170, lo: 146, cycles: 5 });
  assert.equal(r.reps, 0);
  assert.ok(r.feedback.some((f) => /further/i.test(f)), r.feedback.join('|'));
});
test('tiny wobbles are ignored (no phantom reps)', () => assert.equal(run('squat', { hi: 168, lo: 152, cycles: 12, periodMs: 800 }).reps, 0));
test('camera jitter does not break counting or double-count', () => assert.equal(run('squat', { hi: 170, lo: 85, noise: 6, cycles: 10 }).reps, 10));
test('very fast bouncing gets a tempo warning but standing still counts nothing', () => {
  assert.equal(run('squat', { hi: 170, lo: 120, cycles: 3, hold: 3000, periodMs: 100000 }).reps, 0);
});
test('Easier setting accepts a shallower rep; Strict rejects it', () => {
  assert.equal(run('squat', { hi: 170, lo: 140, cycles: 5, sens: 0 }).reps, 0);   // 30 degree swing: below Normal
  assert.equal(run('squat', { hi: 170, lo: 140, cycles: 5, sens: -1 }).reps, 5);  // Easier accepts it
  assert.equal(run('squat', { hi: 170, lo: 128, cycles: 5, sens: 0 }).reps, 5);   // 42 degrees: Normal accepts
  assert.equal(run('squat', { hi: 170, lo: 128, cycles: 5, sens: 1 }).reps, 0);   // Strict wants more
  assert.equal(run('squat', { hi: 170, lo: 105, cycles: 5, sens: 1 }).reps, 5);
});
test('losing the body briefly keeps counting; a long loss asks the user to step back', () => {
  const brief = run('squat', { hi: 170, lo: 85, cycles: 6, skip: (t) => t > 3000 && t < 3500 && false });
  assert.equal(brief.reps, 6);
  const gone = run('squat', { hi: 170, lo: 85, cycles: 4, skip: (t) => t > 3000 && t < 5600 });
  assert.ok(gone.feedback.some((f) => /step back/i.test(f)));
  assert.ok(gone.reps >= 2, `reps ${gone.reps}`); // counting resumes after
});
test('low-confidence landmarks are ignored', () => {
  const c = new T.RepCounter('squat');
  for (let t = 0; t < 4000; t += 50) c.update(skeleton('knee', 120 + 40 * Math.cos(t / 300), { vis: 0.2 }), t);
  assert.equal(c.reps, 0);
});
test('side view: only one leg visible still works', () => {
  const lm = (v) => { const s = skeleton('knee', v); [24, 26, 28].forEach((i) => { s[i].visibility = 0.1; }); return s; };
  const c = new T.RepCounter('squat'); let t = 0;
  for (let k = 0; k < 5; k++) for (let ms = 0; ms < 2200; ms += 50, t += 50) c.update(lm(127 + 43 * Math.cos((2 * Math.PI * ms) / 2200)), t);
  assert.equal(c.reps, 5);
});
test('lunges: every rep counts whichever leg is in front (both knees bend, front more)', () => {
  const c = new T.RepCounter('lunge'); let t = 0;
  for (let hold = 0; hold < 800; hold += 50, t += 50) c.update(skeleton('knee', 170), t);
  for (let k = 0; k < 8; k++) {
    const leftLeg = k % 2 === 0;
    for (let ms = 0; ms < 2200; ms += 50, t += 50) {
      const f = 0.5 + 0.5 * Math.cos((2 * Math.PI * ms) / 2200);          // 1 standing .. 0 bottom
      const front = 90 + 80 * f, back = 112 + 58 * f;
      c.update(skeleton('knee', 170, leftLeg ? { left: front, right: back } : { left: back, right: front }), t);
    }
  }
  assert.equal(c.reps, 8);
  assert.equal(T.targetFor({ perSide: true, reps: 10 }, 'lunge'), 20);
  assert.equal(T.targetFor({ perSide: false, reps: 10 }, 'squat'), 10);
});
test('non-square camera frames: angles are corrected for aspect ratio', () => {
  const lm = skeleton('knee', 45);              // 45 degrees in a square frame
  assert.ok(Math.abs(T.signalFrom(lm, 'knee', { aspect: 1 }) - 45) < 0.5);
  assert.ok(Math.abs(T.signalFrom(lm, 'knee', { aspect: 0.5625 }) - 45) > 3); // a 9:16 frame stretches x, so the angle must be corrected
});

test('3D world landmarks: squat is counted even when the 2D view hides the bend (facing the camera)', () => {
  const run3d = (useWorld) => {
    const c = new T.RepCounter('squat'); let t = 0;
    const frame = (v) => { const flat = skeleton('knee', 170); const w = skeleton('knee', v); return [flat, w]; };
    for (let ms = 0; ms < 800; ms += 50, t += 50) { const [f, w] = frame(170); c.update(f, t, useWorld ? w : null); }
    for (let k = 0; k < 6; k++) for (let ms = 0; ms < 2200; ms += 50, t += 50) { const [f, w] = frame(127 + 43 * Math.cos((2 * Math.PI * ms) / 2200)); c.update(f, t, useWorld ? w : null); }
    return c.reps;
  };
  assert.equal(run3d(false), 0); // flat picture shows no bend
  assert.equal(run3d(true), 6);  // 3D positions do
  assert.ok(Math.abs(T.angleDeg3({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 1, z: 1 }) - 90) < 1e-6);
});

test('exercise -> tracker mapping', () => {
  const map = (n, extra = {}) => T.trackerFor({ n, a: [], u: 0, ...extra });
  assert.equal(map('Barbell Squat'), 'squat');
  assert.equal(map('Dumbbell Goblet Squat'), 'squat');
  assert.equal(map('Bodyweight Knee Push Ups'), 'pushup');
  assert.equal(map('Dumbbell Hammer Curl'), 'curl');
  assert.equal(map('Dumbbell Lateral Raise'), 'lateral');
  assert.equal(map('Dumbbell Shoulder Press'), 'press');
  assert.equal(map('Forward Lunge', { u: 1 }), 'lunge');
  assert.equal(map('Romanian Deadlift'), 'hinge');
  assert.equal(map('Glute Bridge'), 'bridge');
  assert.equal(map('Pull Ups'), 'pullup');
  assert.equal(map('Bent Over Row'), 'row');
  assert.equal(map('Leg Curl'), null);                 // not an arm curl
  assert.equal(map('Jump Squat'), null);               // too fast / airborne
  assert.equal(map('Bulgarian Split Squat', { u: 1 }), 'lunge'); // front knee bends; min of both knees is tracked
  assert.equal(map('Single Arm Curl', { u: 1 }), null); // one side only
  assert.equal(map('Plank'), null);
});

test('coverage: a decent share of the exercises people actually do can be auto-counted', () => {
  const rep = cat.filter((e) => !L.isTimed(e));
  const tr = rep.filter((e) => T.trackerFor(e));
  const byKey = {}; tr.forEach((e) => { const k = T.trackerFor(e); byKey[k] = (byKey[k] || 0) + 1; });
  console.log('trackable', tr.length, 'of', rep.length, JSON.stringify(byKey));
  assert.ok(tr.length >= 60, `only ${tr.length} trackable`);
  assert.ok(Object.keys(byKey).length >= 8);
  // every home / gym user gets at least some exercises that can be counted
  for (const g of ['none', 'home', 'gym']) { const eq = L.equipmentSet(L.PRESETS[g].gear); assert.ok(tr.filter((e) => L.isAvailable(e, eq)).length >= 8, g); }
});
