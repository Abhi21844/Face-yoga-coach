import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../logic.js';

const cat = JSON.parse(readFileSync(new URL('../catalog.json', import.meta.url), 'utf8')).ex;
const byId = new Map(cat.map((e) => [e.i, e]));
const profile = (o = {}) => ({ goal: 'muscle', level: 'beginner', gear: [], days: 3, minutes: 45, weightKg: 70, seed: 7, ...o });

test('catalogue is the full MoveKit list with unique ids', () => {
  assert.equal(cat.length, 697);
  assert.equal(new Set(cat.map((e) => e.i)).size, 697);
});

test('equipment: bodyweight users only get exercises they can do', () => {
  const eq = L.equipmentSet([]);
  const ok = cat.filter((e) => L.isAvailable(e, eq));
  assert.ok(ok.length > 100);
  assert.ok(ok.every((e) => e.e.every((x) => L.ALWAYS.includes(x))));
  assert.ok(L.availableCount(cat, L.PRESETS.gym.gear) > L.availableCount(cat, L.PRESETS.home.gear));
  assert.ok(L.availableCount(cat, L.PRESETS.home.gear) > L.availableCount(cat, []));
});

test('every goal x level x gear x length makes a valid workout', () => {
  for (const goal of Object.keys(L.GOALS)) for (const level of L.LEVELS) for (const g of ['none', 'home', 'gym']) for (const minutes of [20, 30, 45, 60]) {
    const p = profile({ goal, level, gear: L.PRESETS[g].gear, minutes });
    const eq = L.equipmentSet(p.gear);
    const w = L.generateWorkout(cat, p, []);
    const mains = w.items.filter((i) => i.phase === 'main');
    assert.ok(mains.length >= (goal === 'strength' ? 2 : 3), `${goal}/${level}/${g}/${minutes}: only ${mains.length} main exercises`);
    assert.equal(new Set(w.items.map((i) => i.id)).size, w.items.length, 'no repeated exercise');
    for (const it of w.items) {
      const e = byId.get(it.id);
      assert.ok(L.isAvailable(e, eq), `${e.n} needs gear the user lacks`);
      assert.ok(L.levelOk(e, level) || it.phase === 'cooldown' || it.phase === 'warmup', `${e.n} too hard for ${level}`);
      assert.ok(it.sets >= 1 && (it.reps > 0 || it.seconds > 0));
    }
    assert.ok(w.minutes > 0 && w.kcal > 0);
  }
});

test('workouts roughly fill the time the user asked for', () => {
  for (const minutes of [20, 30, 45, 60]) for (const goal of Object.keys(L.GOALS)) {
    const w = L.generateWorkout(cat, profile({ goal, level: 'intermediate', gear: L.PRESETS.home.gear, minutes }), []);
    assert.ok(w.minutes >= minutes * 0.7 && w.minutes <= minutes * 1.3, `${goal} asked ${minutes}, got ${w.minutes}`);
  }
});

test('main work has no mobility drills (outside the flow) and spreads across muscles', () => {
  for (const goal of ['muscle', 'strength', 'general']) {
    const w = L.generateWorkout(cat, profile({ goal, level: 'advanced', gear: L.PRESETS.gym.gear, minutes: 60, days: 4 }), []);
    const mains = w.items.filter((i) => i.phase === 'main').map((i) => byId.get(i.id));
    assert.ok(mains.every((e) => !e.m.includes('Mobility') && !e.m.includes('Stretch')), `${goal}: drill in main work`);
    const counts = {}; mains.forEach((e) => { counts[e.p[0]] = (counts[e.p[0]] || 0) + 1; });
    assert.ok(Math.max(...Object.values(counts)) <= 3, `${goal}: too much of one muscle ${JSON.stringify(counts)}`);
  }
});

test('workout length scales with chosen minutes', () => {
  const short = L.generateWorkout(cat, profile({ minutes: 20, gear: L.PRESETS.gym.gear }), []);
  const long = L.generateWorkout(cat, profile({ minutes: 60, gear: L.PRESETS.gym.gear }), []);
  assert.ok(long.items.length > short.items.length);
  assert.ok(long.minutes > short.minutes);
});

test('prescriptions follow the goal', () => {
  const squat = cat.find((e) => e.n === 'Barbell Squat');
  assert.ok(squat);
  assert.deepEqual([L.prescribe(squat, 'strength', 'intermediate').sets, L.prescribe(squat, 'strength', 'intermediate').reps], [4, 5]);
  assert.equal(L.prescribe(squat, 'muscle', 'intermediate').reps, 10);
  assert.equal(L.prescribe(squat, 'fatloss', 'intermediate').rest, 40);
  const stretch = cat.find((e) => e.m.includes('Stretch'));
  assert.equal(L.prescribe(stretch, 'general', 'beginner').kind, 'time');
  const plank = cat.find((e) => /plank/i.test(e.n));
  assert.equal(L.prescribe(plank, 'general', 'beginner').kind, 'time');
});

test('bodyweight moves get enough reps to be worthwhile', () => {
  const bw = cat.find((e) => L.bodyweightOnly(e) && e.c === 'compound' && !L.isTimed(e));
  assert.ok(L.prescribe(bw, 'strength', 'beginner').reps >= 8);
  assert.ok(L.prescribe(bw, 'muscle', 'advanced').reps >= 15);
  assert.ok(L.prescribe(bw, 'muscle', 'advanced').reps <= 20);
});

test('rotation: days per week picks the right split, flex goal is always a flow', () => {
  assert.equal(L.sessionTemplate(profile({ days: 4 }), 0), 'upper');
  assert.equal(L.sessionTemplate(profile({ days: 4 }), 1), 'lower');
  assert.equal(L.sessionTemplate(profile({ days: 3 }), 3), 'fullA');
  assert.equal(L.sessionTemplate(profile({ days: 6 }), 4), 'pull');
  assert.equal(L.sessionTemplate(profile({ goal: 'flex' }), 2), 'flow');
  const w = L.generateWorkout(cat, profile({ goal: 'flex', gear: [] }), []);
  assert.equal(w.title, 'Mobility flow');
  assert.ok(w.items.every((i) => i.kind === 'time'));
});

test('push day targets pushing muscles; pull day targets back', () => {
  const eq = L.PRESETS.gym.gear;
  const push = L.generateWorkout(cat, profile({ gear: eq, days: 5 }), [], { template: 'push' });
  const pm = push.items.filter((i) => i.phase === 'main').slice(0, 4).map((i) => byId.get(i.id).p[0]);
  assert.ok(pm.every((m) => ['Chest', 'Shoulders', 'Triceps'].includes(m)), pm.join());
  const pull = L.generateWorkout(cat, profile({ gear: eq, days: 5 }), [], { template: 'pull' });
  const bm = pull.items.filter((i) => i.phase === 'main').slice(0, 2).map((i) => byId.get(i.id).p[0]);
  assert.ok(bm.every((m) => m === 'Back'), bm.join());
});

test('shuffle and history change the workout; same inputs repeat it', () => {
  const p = profile({ gear: L.PRESETS.gym.gear });
  const a = L.generateWorkout(cat, p, []), b = L.generateWorkout(cat, p, []);
  assert.deepEqual(a.items.map((i) => i.id), b.items.map((i) => i.id));
  const c = L.generateWorkout(cat, p, [], { shuffle: 1 });
  assert.notDeepEqual(a.items.map((i) => i.id), c.items.map((i) => i.id));
});

test('estimates are sensible', () => {
  const w = L.generateWorkout(cat, profile({ minutes: 45, gear: L.PRESETS.gym.gear }), []);
  assert.ok(w.minutes >= 25 && w.minutes <= 75, `minutes ${w.minutes}`);
  assert.ok(w.kcal >= 80 && w.kcal <= 700, `kcal ${w.kcal}`);
  assert.ok(L.estimate(w.items, 100).kcal > L.estimate(w.items, 50).kcal);
});

test('progressive overload: add weight only after a fully completed exercise', () => {
  const it = { equipment: ['Dumbbell'] }, bar = { equipment: ['Barbell'] };
  assert.equal(L.nextLoad(null, it), null);
  assert.equal(L.nextLoad({ load: 10, hit: true }, it), 11);
  assert.equal(L.nextLoad({ load: 10, hit: false }, it), 10);
  assert.equal(L.nextLoad({ load: 60, hit: true }, bar), 62.5);
  assert.equal(L.usesLoad({ kind: 'reps', bw: false, equipment: ['Dumbbell'] }), true);
  assert.equal(L.usesLoad({ kind: 'reps', bw: true, equipment: ['Bodyweight'] }), false);
});

test('streak counts consecutive weeks and survives an empty current week', () => {
  const now = new Date(2026, 11, 16, 12); // Wed 16 Dec 2026
  const d = (y, m, day) => ({ date: new Date(y, m, day, 9).toISOString() });
  assert.equal(L.streakWeeks([], now), 0);
  assert.equal(L.streakWeeks([d(2026, 11, 14)], now), 1);                       // last week only: still alive
  assert.equal(L.streakWeeks([d(2026, 11, 14), d(2026, 11, 7), d(2026, 11, 1)], now), 3);
  assert.equal(L.streakWeeks([d(2026, 11, 15), d(2026, 11, 1)], now), 1);        // gap breaks it
  assert.equal(L.streakWeeks([d(2026, 11, 16), d(2026, 11, 8)], now), 2);
  const wc = L.weeklyCounts([d(2026, 11, 15), d(2026, 11, 16)], now, 4);
  assert.deepEqual(wc.map((w) => w.count), [0, 0, 0, 2]);
});

test('library search: names, aliases, equipment, muscle group, own-gear filter', () => {
  const eq = L.equipmentSet([]);
  assert.ok(L.searchCatalog(cat, { q: 'squat' }).length > 10);
  assert.ok(L.searchCatalog(cat, { q: 'kettlebell' }).every((e) => /kettlebell/i.test(e.n + e.a.join() + e.e.join())));
  assert.ok(L.searchCatalog(cat, { muscle: 'Chest' }).every((e) => e.p.includes('Chest')));
  const own = L.searchCatalog(cat, { eqSet: eq, ownOnly: true });
  assert.ok(own.length < cat.length && own.every((e) => L.isAvailable(e, eq)));
  assert.equal(L.searchCatalog(cat, { q: 'zzzzqqq' }).length, 0);
});

test('formatting', () => {
  assert.equal(L.fmtClock(90), '1:30');
  assert.equal(L.fmtClock(5), '0:05');
  assert.equal(L.prescriptionLabel({ kind: 'reps', sets: 3, reps: 10, perSide: true }), '3 × 10 each side');
  assert.equal(L.prescriptionLabel({ kind: 'time', sets: 1, seconds: 30 }), '30s');
});
