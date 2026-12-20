import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../logic.js';
import { bodyMap, mapForExercise, mapForWorkout } from '../bodymap.js';

const cat = JSON.parse(readFileSync(new URL('../catalog.json', import.meta.url))).ex;
const byName = (n) => cat.find((e) => e.n === n);
const P = (gear, level = 'intermediate', extra = {}) => ({ goal: 'muscle', level, gear, minutes: 45, seed: 3, ...extra });

test('chest regions are read from the exercise name', () => {
  assert.equal(L.chestRegion(byName('Barbell Incline Bench Press')), 'upper');
  assert.equal(L.chestRegion(byName('Decline Barbell Bench Press')), 'lower');
  assert.equal(L.chestRegion(byName('Barbell Bench Press')), 'mid');
});

test('variation labels separate presses, flys and push-ups', () => {
  assert.equal(L.variationOf(byName('Barbell Incline Bench Press')), 'Incline press');
  assert.equal(L.variationOf(byName('Cable Pec Fly')), 'Fly');
  assert.equal(L.variationOf(byName('Decline Push Up')), 'Decline push-up');
  assert.equal(L.variationOf(byName('Machine Seated Calf Raise')), 'Calf raise');
});

test('a gym chest day is all chest, mixes angles and kinds, and has no repeats', () => {
  const w = L.generateFocusWorkout(cat, P(L.PRESETS.gym.gear, 'advanced'), 'Chest', []);
  const main = w.items.filter((i) => i.phase === 'main');
  assert.ok(main.length >= 4);
  const ex = main.map((i) => cat.find((e) => e.i === i.id));
  assert.ok(ex.every((e) => e.p[0] === 'Chest'), 'every main exercise trains the chest');
  assert.equal(new Set(main.map((i) => i.id)).size, main.length);
  assert.ok(new Set(ex.map((e) => L.chestRegion(e))).size >= 2, 'more than one part of the chest');
  assert.ok(new Set(main.map((i) => i.variation)).size >= 3, 'at least three kinds of movement');
  assert.equal(w.focus, 'Chest'); assert.equal(w.title, 'Chest day');
});

test('every muscle group gives a usable workout for no-gear, home and gym setups', () => {
  for (const [gear, level] of [[[], 'beginner'], [L.PRESETS.home.gear, 'intermediate'], [L.PRESETS.gym.gear, 'advanced']]) {
    for (const g of L.FOCUS_GROUPS) {
      const w = L.generateFocusWorkout(cat, P(gear, level), g, []);
      const main = w.items.filter((i) => i.phase === 'main');
      assert.ok(main.length >= 3, `${g} ${level}: ${main.length} exercises`);
      assert.ok(w.minutes >= 20 && w.minutes <= 60, `${g} ${level}: ${w.minutes} min`);
      for (const it of w.items) assert.ok(L.isAvailable(cat.find((e) => e.i === it.id), L.equipmentSet(gear)), `${it.name} needs gear you do not have`);
    }
  }
});

test('focus workouts are repeatable, and shuffle changes them', () => {
  const a = L.generateFocusWorkout(cat, P(L.PRESETS.gym.gear), 'Back', []);
  const b = L.generateFocusWorkout(cat, P(L.PRESETS.gym.gear), 'Back', []);
  const c = L.generateFocusWorkout(cat, P(L.PRESETS.gym.gear), 'Back', [], { shuffle: 1 });
  assert.deepEqual(a.items.map((i) => i.id), b.items.map((i) => i.id));
  assert.notDeepEqual(a.items.map((i) => i.id), c.items.map((i) => i.id));
});

test('few-exercise muscles are flagged instead of returning an empty workout', () => {
  const w = L.generateFocusWorkout(cat, P([], 'beginner'), 'Shoulders', []);
  assert.ok(w.items.filter((i) => i.phase === 'main').length >= 3);
  assert.equal(w.limited, true);
});

test('muscle map lights main and helper muscles and nothing else', () => {
  const svg = bodyMap(['Biceps'], ['Forearms']);
  assert.match(svg, /<svg/);
  assert.match(svg, /data-m="Biceps" class="on"/);
  assert.match(svg, /data-m="Forearms" class="on"/);
  assert.doesNotMatch(svg, /data-m="Quadriceps" class="on"/);
  assert.match(svg, /Main muscles: Biceps/);
});

test('chest map highlights the part of the chest the exercise leans on', () => {
  const upper = mapForExercise(byName('Barbell Incline Bench Press'));
  const lower = mapForExercise(byName('Decline Barbell Bench Press'));
  const bright = '#c6ff3d', dim = '#6b8a1f';
  const topFill = (svg) => svg.match(/fill="(#[0-9a-f]{6})" clip-path="url\(#cu\d+\)"/)[1];
  const botFill = (svg) => svg.match(/fill="(#[0-9a-f]{6})" clip-path="url\(#cl\d+\)"/)[1];
  assert.equal(topFill(upper), bright); assert.equal(botFill(upper), dim);
  assert.equal(topFill(lower), dim); assert.equal(botFill(lower), bright);
});

test('workout map marks the most-trained muscles as main', () => {
  const ex = ['Barbell Bench Press', 'Cable Pec Fly'].map(byName);
  const svg = mapForWorkout(ex);
  assert.match(svg, /data-m="Chest" class="on"/);
  assert.match(svg, /Main muscles: Chest"/);
  assert.match(svg, /data-m="Triceps" class="on"/); // helper, shown dimmer
  assert.doesNotMatch(svg, /Main muscles: [^"]*Triceps/);
});
