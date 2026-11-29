import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';

// ---- helpers ----
const neutral = { ...L.NEUTRAL_FALLBACK };
const feat = (o) => ({ ...neutral, ...o });
function fakeLandmarks(over = {}) {
  const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const set = (i, x, y) => { lm[i] = { x, y, z: 0 }; };
  set(L.LM.foreheadTop, 0.5, 0.2); set(L.LM.chin, 0.5, 0.8);           // face height 0.6
  set(L.LM.eyeOuterA, 0.35, 0.4); set(L.LM.eyeOuterB, 0.65, 0.4);       // iod 0.3
  set(L.LM.mouthL, 0.42, 0.65); set(L.LM.mouthR, 0.58, 0.65);           // mouth 0.16
  set(L.LM.lipTop, 0.5, 0.645); set(L.LM.lipBottom, 0.5, 0.655);        // gap 0.01
  set(L.LM.browL, 0.4, 0.33); set(L.LM.lidL, 0.4, 0.38);                // 0.05
  set(L.LM.browR, 0.6, 0.33); set(L.LM.lidR, 0.6, 0.38);
  set(L.LM.cheekL, 0.3, 0.55); set(L.LM.cheekR, 0.7, 0.55);             // 0.4
  for (const [i, [x, y]] of Object.entries(over)) set(+i, x, y);
  return lm;
}

// ---- feature extraction ----
test('extractFeatures: sizes are normalised and blendshapes averaged', () => {
  const f = L.extractFeatures(fakeLandmarks(), { mouthSmileLeft: 0.4, mouthSmileRight: 0.6, cheekSquintLeft: 0.2, cheekSquintRight: 0.4, jawOpen: 0.3 }, { w: 1, h: 1 });
  assert.ok(Math.abs(f.smile - 0.5) < 1e-9);
  assert.ok(Math.abs(f.cheekSquint - 0.3) < 1e-9);
  assert.ok(Math.abs(f.mouthW - 0.16 / 0.3) < 1e-9);
  assert.ok(Math.abs(f.browGap - 0.05 / 0.3) < 1e-9);
  assert.ok(Math.abs(f.lipGap - 0.01 / 0.6) < 1e-9);
  assert.equal(f.jawOpen, 0.3);
});
test('extractFeatures: missing blendshapes are 0, non-square frames scale distances', () => {
  const f = L.extractFeatures(fakeLandmarks(), {}, { w: 2, h: 1 });
  assert.equal(f.smile, 0);
  const g = L.extractFeatures(fakeLandmarks(), {}, { w: 1, h: 1 });
  assert.ok(Math.abs(f.mouthW - g.mouthW) < 1e-9); // horizontal-only distance: ratio stays equal
});
test('makeBaseline averages frames and falls back when empty', () => {
  const b = L.makeBaseline([feat({ smile: 0.1 }), feat({ smile: 0.3 })]);
  assert.ok(Math.abs(b.smile - 0.2) < 1e-9);
  assert.deepEqual(L.makeBaseline([]), L.NEUTRAL_FALLBACK);
});

// ---- cheek lift score ----
const cheek = L.exerciseById('cheek');
test('cheek lift: neutral face scores ~0', () => {
  assert.ok(cheek.score(neutral, neutral).score < 0.01);
});
test('cheek lift: smile without cheek lift scores below a real cheek lift', () => {
  const smileOnly = cheek.score(feat({ smile: 0.6 }), neutral).score;
  const lifted = cheek.score(feat({ smile: 0.6, cheekSquint: 0.5 }), neutral).score;
  assert.ok(lifted > smileOnly + 0.15, `${lifted} vs ${smileOnly}`);
});
test('cheek lift: eye squint (Duchenne smile) also counts as lifting', () => {
  const eyes = cheek.score(feat({ smile: 0.6, eyeSquint: 0.6 }), neutral).score;
  assert.ok(eyes > cheek.score(feat({ smile: 0.6 }), neutral).score + 0.15);
});
test('cheek lift: a plain big smile stays below the default threshold', () => {
  assert.ok(cheek.score(feat({ smile: 0.95 }), neutral).score < L.thresholdFor(cheek, cheek.defaultSensitivity));
  assert.ok(cheek.score(feat({ smile: 0.7, cheekSquint: 0.4 }), neutral).score > L.thresholdFor(cheek, cheek.defaultSensitivity));
});
test('baseline caps: smiling during calibration does not make a smile undetectable', () => {
  const b = L.makeBaseline([feat({ smile: 0.9, jawOpen: 0.5 }), feat({ smile: 0.9, jawOpen: 0.5 })]);
  assert.equal(b.smile, 0.25); assert.equal(b.jawOpen, 0.15);
  assert.ok(cheek.score(feat({ smile: 0.9, cheekSquint: 0.5 }), b).score > L.thresholdFor(cheek, 6));
});
test('cheek lift: squinting without smiling does not count', () => {
  assert.ok(cheek.score(feat({ cheekSquint: 0.7 }), neutral).score < 0.05);
});
test('cheek lift: score is measured against the person\'s own baseline', () => {
  const base = feat({ smile: 0.3, cheekSquint: 0.2 }); // resting smile
  assert.ok(cheek.score(base, base).score < 0.01);
});
test('threshold mapping: higher sensitivity = lower threshold, within range', () => {
  const [lo, hi] = cheek.range;
  assert.equal(L.thresholdFor(cheek, 1), hi);
  assert.ok(Math.abs(L.thresholdFor(cheek, 10) - lo) < 1e-9);
  assert.ok(L.thresholdFor(cheek, 7) < L.thresholdFor(cheek, 3));
  assert.equal(L.thresholdFor(cheek, 99), L.thresholdFor(cheek, 10));
});

// ---- tracker ----
// simulate a score signal sampled at 30fps. segments: [seconds, score]
function run(tracker, thr, segments, t0 = 0) {
  const events = []; let t = t0;
  for (const [sec, sc] of segments) {
    for (let i = 0; i < Math.round(sec * 30); i++) { t += 1 / 30; for (const e of tracker.update(sc, t, thr)) events.push(e); }
  }
  return events;
}
test('tracker: a 3s hold counts one rep, then needs a relax before the next', () => {
  const tr = L.createTracker({ holdSeconds: 3, goal: 5 });
  let ev = run(tr, 0.4, [[0.5, 0], [3.3, 0.7]]);
  assert.equal(tr.reps, 1); assert.ok(ev.includes('holdstart') && ev.includes('rep'));
  ev = run(tr, 0.4, [[5, 0.7]], 4);            // keep holding: no extra reps
  assert.equal(tr.reps, 1);
  ev = run(tr, 0.4, [[1, 0], [3.3, 0.7]], 10);  // relax, then hold again
  assert.equal(tr.reps, 2); assert.ok(ev.includes('rearmed'));
});
test('tracker: releasing early gives no rep and an "early" event', () => {
  const tr = L.createTracker({ holdSeconds: 3, goal: 5 });
  const ev = run(tr, 0.4, [[1.5, 0.7], [1, 0]]);
  assert.equal(tr.reps, 0); assert.ok(ev.includes('early'));
  assert.equal(tr.state, 'idle');
});
test('tracker: a brief dip (<grace) does not reset the hold', () => {
  const tr = L.createTracker({ holdSeconds: 3, goal: 5 });
  run(tr, 0.4, [[1.5, 0.7], [0.2, 0.05], [1.8, 0.7]]);
  assert.equal(tr.reps, 1);
});
test('tracker: hysteresis - score just under threshold keeps the hold alive', () => {
  const tr = L.createTracker({ holdSeconds: 2, goal: 5 });
  run(tr, 0.4, [[0.5, 0.5], [3, 0.3]]); // 0.3 is < 0.4 but > 0.26 release level
  assert.equal(tr.reps, 1);
});
test('tracker: tiny blips under the debounce never start a hold', () => {
  const tr = L.createTracker({ holdSeconds: 1, goal: 5 });
  const ev = run(tr, 0.4, [[0.05, 0.9], [1, 0], [0.05, 0.9], [1, 0]]);
  assert.ok(!ev.includes('holdstart')); assert.equal(tr.reps, 0);
});
test('tracker: no face (null) behaves like zero and ends the hold', () => {
  const tr = L.createTracker({ holdSeconds: 3, goal: 5 });
  const ev = run(tr, 0.4, [[1.5, 0.7]]);
  let t = 1.5; for (let i = 0; i < 30; i++) { t += 1 / 30; tr.update(null, t, 0.4); }
  assert.equal(tr.state, 'idle'); assert.equal(tr.reps, 0);
});
test('tracker: goal event fires once at the goal', () => {
  const tr = L.createTracker({ holdSeconds: 0.5, goal: 2 });
  const ev = run(tr, 0.4, [[1, 0.7], [1, 0], [1, 0.7], [1, 0], [1, 0.7]]);
  assert.equal(tr.reps, 3); assert.equal(ev.filter((e) => e === 'goal').length, 1);
});
test('tracker: a long frame gap does not fast-forward the hold', () => {
  const tr = L.createTracker({ holdSeconds: 3, goal: 5, debounce: 0 });
  tr.update(0.7, 0, 0.4); tr.update(0.7, 0.05, 0.4); tr.update(0.7, 5, 0.4); // 5s stall
  assert.ok(tr.hold <= 0.3);
});

// ---- coach ----
test('coach: never repeats same line within repeatGap, spaces ordinary lines', () => {
  let t = 0; const spoken = [];
  const c = L.createCoach({ speak: (x) => spoken.push(x), now: () => t, globalGap: 2.5, repeatGap: 8 });
  assert.ok(c.say('Lift higher', { gap: 1 }));
  t = 1; assert.ok(!c.say('Lift higher', { gap: 1 }));      // same text too soon
  t = 1.5; assert.ok(!c.say('Squeeze more', { gap: 1 }));   // global gap
  t = 3; assert.ok(c.say('Squeeze more', { gap: 1 }));
  t = 5; assert.ok(!c.say('Lift higher', { gap: 1 }));      // 5s < 8s repeat gap
  t = 12; assert.ok(c.say('Lift higher', { gap: 1 }));
  assert.deepEqual(spoken, ['Lift higher', 'Squeeze more', 'Lift higher']);
});
test('coach: priority skips the global gap but not the repeat gap; keys have their own gap', () => {
  let t = 0; const c = L.createCoach({ now: () => t });
  assert.ok(c.say('a', { priority: true }));
  t = 0.2; assert.ok(c.say('b', { priority: true }));
  assert.ok(!c.say('b', { priority: true }));
  t = 20; assert.ok(c.say('x1', { key: 'k', gap: 10 }));
  t = 25; assert.ok(!c.say('x2', { key: 'k', gap: 10 }));
  t = 31; assert.ok(c.say('x2', { key: 'k', gap: 10 }));
});

// ---- scoring & streak ----
test('session score averages exercises capped at the goal', () => {
  assert.equal(L.scoreExercise(5, 5), 100); assert.equal(L.scoreExercise(9, 5), 100); assert.equal(L.scoreExercise(2, 5), 40);
  assert.equal(L.scoreSession([{ reps: 5, goal: 5 }, { reps: 0, goal: 5 }]), 50);
  assert.equal(L.scoreSession([]), 0);
  assert.equal(L.scoreLabel(95), 'Radiant'); assert.equal(L.scoreLabel(10), 'Gentle start');
});
test('streak: consecutive days, today optional, gaps break it, month/year boundaries', () => {
  const h = (...d) => d.map((date) => ({ date }));
  assert.equal(L.computeStreak(h('2026-03-01', '2026-02-28', '2026-02-27'), '2026-03-01'), 3);
  assert.equal(L.computeStreak(h('2026-02-28', '2026-02-27'), '2026-03-01'), 2);   // today not done yet
  assert.equal(L.computeStreak(h('2026-02-26'), '2026-03-01'), 0);                  // missed yesterday
  assert.equal(L.computeStreak(h('2026-01-01', '2025-12-31', '2025-12-29'), '2026-01-01'), 2);
  assert.equal(L.computeStreak([], '2026-01-01'), 0);
  assert.equal(L.computeStreak(h('2026-01-01', '2026-01-01'), '2026-01-01'), 1);   // duplicates
  assert.equal(L.dateKey(new Date(2026, 0, 5)), '2026-01-05');
});

// ---- the other four exercises ----
const ex = (id) => L.exerciseById(id);
const thr = (id) => L.thresholdFor(ex(id), ex(id).defaultSensitivity);
const sc = (id, f, b = neutral) => ex(id).score(feat(f), b).score;

test('all five exercises exist in the planned order with sane config', () => {
  assert.deepEqual(L.EXERCISES.map((e) => e.id), ['cheek', 'brow', 'fish', 'jaw', 'smile']);
  for (const e of L.EXERCISES) {
    assert.ok(e.holdSeconds > 0 && e.goal > 0 && e.range[0] < e.range[1] && e.tips.low && e.tips.near && e.cue, e.id);
    assert.ok(thr(e.id) > e.range[0] && thr(e.id) < e.range[1], e.id);
    assert.ok(sc(e.id, {}) < 0.05, `${e.id} neutral should score ~0`);
  }
});
test('brow: raised brows pass, neutral and smiling do not', () => {
  assert.ok(sc('brow', { browUp: 0.55, browGap: 0.27 * 1.25 }) > thr('brow'));
  assert.ok(sc('brow', { smile: 0.8, jawOpen: 0.1 }) < thr('brow'));
  assert.ok(sc('brow', { browUp: 0.1 }) < thr('brow'));
});
test('brow: landmarks alone give partial credit', () => {
  const s = sc('brow', { browGap: 0.27 * 1.2 });
  assert.ok(s > 0.2 && s < thr('brow') + 0.1);
});
test('fish: hollow cheeks + narrow pucker pass; a kiss-pucker and a smile do not', () => {
  assert.ok(sc('fish', { pucker: 0.6, mouthW: 0.62 * 0.75, cheekW: 1.25 * 0.93 }) > thr('fish'));
  assert.ok(sc('fish', { pucker: 0.7, mouthW: 0.62 * 0.7, cheekW: 1.25 }) < thr('fish'));
  assert.ok(sc('fish', { smile: 0.8, mouthW: 0.62 * 1.3 }) < 0.05);
});
test('fish: open jaw or puffed cheeks are penalised with a hint', () => {
  const good = { pucker: 0.6, mouthW: 0.62 * 0.75, cheekW: 1.25 * 0.93 };
  const open = ex('fish').score(feat({ ...good, jawOpen: 0.5 }), neutral);
  assert.ok(open.score < thr('fish') && /lips together/i.test(open.hint));
  const puff = ex('fish').score(feat({ ...good, cheekPuff: 0.6 }), neutral);
  assert.ok(puff.score < thr('fish') && /puff/i.test(puff.hint));
});
test('jaw: wide open passes, a small opening does not; releases on relax', () => {
  assert.ok(sc('jaw', { jawOpen: 0.7, lipGap: 0.14 }) > thr('jaw'));
  assert.ok(sc('jaw', { jawOpen: 0.15, lipGap: 0.02 }) < thr('jaw'));
  assert.equal(ex('jaw').countOn, 'release');
});
test('jaw: release-mode rep = hold >= target then relax (and early relax = no rep)', () => {
  const j = ex('jaw'), t = thr('jaw');
  const tr = L.createTracker({ holdSeconds: j.holdSeconds, goal: j.goal, countOn: j.countOn });
  let ev = run(tr, t, [[1.0, 0.9], [1, 0]]);
  assert.equal(tr.reps, 0); assert.ok(ev.includes('early'));
  ev = run(tr, t, [[2.4, 0.9]], 5);
  assert.ok(ev.includes('holdreached')); assert.equal(tr.reps, 0);
  ev = run(tr, t, [[1, 0]], 8);
  assert.equal(tr.reps, 1); assert.ok(ev.includes('rep'));
});
test('smile: wide closed smile passes; open-mouth smile is penalised with a hint', () => {
  assert.ok(sc('smile', { smile: 0.8, mouthW: 0.62 * 1.2, lipGap: 0.005 }) > thr('smile'));
  const open = ex('smile').score(feat({ smile: 0.8, mouthW: 0.62 * 1.2, jawOpen: 0.4, lipGap: 0.06 }), neutral);
  assert.ok(open.score < thr('smile') && /lips closed/i.test(open.hint));
  assert.ok(sc('smile', { browUp: 0.5 }) < 0.05);
});
test('smile vs cheek lift: a pure wide smile passes smile hold but not cheek lift', () => {
  const f = { smile: 0.85, mouthW: 0.62 * 1.25, lipGap: 0.004 };
  assert.ok(sc('smile', f) > thr('smile'));
  assert.ok(sc('cheek', f) < thr('cheek'));
});
test('slider sensitivity is monotonic for every exercise', () => {
  for (const e of L.EXERCISES) for (let s = 1; s < 10; s += 0.5) assert.ok(L.thresholdFor(e, s + 0.5) < L.thresholdFor(e, s));
});
test('extractFeatures reads eyeSquint', () => {
  const f = L.extractFeatures(fakeLandmarks(), { eyeSquintLeft: 0.2, eyeSquintRight: 0.6 });
  assert.ok(Math.abs(f.eyeSquint - 0.4) < 1e-9);
});

// ---- content studio ----
const goodLm = () => {
  // face centred, eyes at y=0.3, width ~0.4
  const lm = fakeLandmarks({ [L.NOSE_TIP]: [0.5, 0.36] });
  const set = (i, x, y) => { lm[i] = { x, y, z: 0 }; };
  set(L.LM.eyeOuterA, 0.4, 0.3); set(L.LM.eyeOuterB, 0.6, 0.3);
  set(L.LM.foreheadTop, 0.5, 0.18); set(L.LM.chin, 0.5, 0.5);
  set(0, 0.3, 0.2); set(5, 0.7, 0.45); // spread of the face: x 0.3..0.7
  return lm;
};
const dims = { w: 1080, h: 1920 };
test('measureFrame + evaluateFraming: a well framed face passes everything', () => {
  const m = L.measureFrame(goodLm(), {}, dims);
  assert.ok(m.visible); assert.ok(Math.abs(m.cx - 0.5) < 0.05);
  const items = L.evaluateFraming(m, { mean: 0.5, left: 0.5, right: 0.5 });
  assert.equal(L.firstProblem(items), null, JSON.stringify(items.filter((i) => !i.ok)));
});
test('direction wording is from the person\'s point of view', () => {
  const left = goodLm().map((p) => ({ ...p, x: p.x - 0.25 }));   // face drifts to the image's left
  const items = L.evaluateFraming(L.measureFrame(left, {}, dims));
  assert.match(items.find((i) => i.key === 'side').text, /your left/i);
  const right = goodLm().map((p) => ({ ...p, x: p.x + 0.25 }));
  assert.match(L.evaluateFraming(L.measureFrame(right, {}, dims)).find((i) => i.key === 'side').text, /your right/i);
});
test('face too small / big / cut off / low in frame are reported', () => {
  const scale = (k) => goodLm().map((p) => ({ x: 0.5 + (p.x - 0.5) * k, y: 0.3 + (p.y - 0.3) * k, z: 0 }));
  assert.match(L.firstProblem(L.evaluateFraming(L.measureFrame(scale(0.5), {}, dims))).text, /closer/i);
  assert.match(L.evaluateFraming(L.measureFrame(scale(1.8), {}, dims)).find((i) => i.key === 'size').text, /step back/i);
  const cut = goodLm(); cut[0] = { x: 0.5, y: 0.0, z: 0 };
  assert.equal(L.firstProblem(L.evaluateFraming(L.measureFrame(cut, {}, dims))).key, 'visible');
  const low = goodLm().map((p) => ({ ...p, y: p.y + 0.3 }));
  assert.match(L.evaluateFraming(L.measureFrame(low, {}, dims)).find((i) => i.key === 'height').text, /down/i);
});
test('head tilt, turn and looking away are caught', () => {
  const tilted = goodLm(); tilted[L.LM.eyeOuterB] = { x: 0.6, y: 0.36, z: 0 };
  assert.equal(L.evaluateFraming(L.measureFrame(tilted, {}, dims)).find((i) => i.key === 'level').ok, false);
  const turned = goodLm(); turned[L.NOSE_TIP] = { x: 0.58, y: 0.36, z: 0 };
  const t = L.evaluateFraming(L.measureFrame(turned, {}, dims)).find((i) => i.key === 'turn');
  assert.equal(t.ok, false); assert.match(t.text, /right/i);
  const m = L.measureFrame(goodLm(), { eyeLookUpLeft: 0.6, eyeLookUpRight: 0.6 }, dims);
  assert.equal(L.evaluateFraming(m).find((i) => i.key === 'gaze').ok, false);
  assert.equal(L.evaluateFraming(m, null, { checkGaze: false }).some((i) => i.key === 'gaze'), false);
});
test('lighting: dark, blown-out and one-sided light', () => {
  const m = L.measureFrame(goodLm(), {}, dims);
  const f = (light) => L.evaluateFraming(m, light);
  assert.match(f({ mean: 0.1, left: 0.1, right: 0.1 }).find((i) => i.key === 'light').text, /dark/i);
  assert.match(f({ mean: 0.95, left: 0.95, right: 0.95 }).find((i) => i.key === 'light').text, /bright/i);
  assert.equal(f({ mean: 0.5, left: 0.8, right: 0.2 }).find((i) => i.key === 'even').ok, false);
});
test('lightFromPixels reads brightness and left/right balance', () => {
  const w = 4, h = 2, px = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; const v = x < 2 ? 255 : 0; px[i] = px[i + 1] = px[i + 2] = v; px[i + 3] = 255; }
  const r = L.lightFromPixels(px, w, h);
  assert.ok(Math.abs(r.mean - 0.5) < 1e-9 && r.left > 0.99 && r.right < 0.01);
});
test('ready gate needs a steady hold and resets on any break', () => {
  const g = L.createReadyGate({ holdSeconds: 1.5 });
  assert.equal(g.update(true, 0), false);
  assert.equal(g.update(true, 1.0), false);
  assert.equal(g.update(false, 1.2), false);   // break
  assert.equal(g.update(true, 1.3), false);
  assert.equal(g.update(true, 2.9), true);
});
test('rehearsal stats: on-camera %, lens %, top problem, no-face', () => {
  const ok = [{ key: 'side', ok: true }, { key: 'gaze', ok: true }];
  const off = [{ key: 'side', ok: false, text: 'x' }, { key: 'gaze', ok: false, text: 'y' }];
  const s = L.createRehearsalStats();
  s.add({ items: ok, smile: 0.4 }); s.add({ items: ok, smile: 0.2 }); s.add({ items: off, smile: 0 }); s.addNoFace();
  const r = s.result();
  assert.equal(r.frames, 4); assert.equal(r.onCameraPct, 50); assert.equal(r.noFacePct, 25);
  assert.equal(r.topProblem, 'side'); assert.ok(Math.abs(r.avgSmile - 0.2) < 1e-9);
  assert.equal(L.createRehearsalStats().result().frames, 0);
});
