import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../logic.js';
import { SEASONS, QUIZ, ARCHETYPES, HAIR, BEARD, GLASSES, FACE_SHAPES, BODY_TYPES } from '../data.js';

const shapeOf = (o) => { const m = L.faceMeasures(L.syntheticLandmarks(o), 640, 800); return L.classifyFaceShape(m).shape; };

test('face geometry recovers the synthetic ratios', () => {
  const m = L.faceMeasures(L.syntheticLandmarks({ length: 1.34, jaw: 0.86, fore: 0.9 }), 640, 800);
  assert.ok(Math.abs(m.length - 1.34) < 0.01);
  assert.ok(Math.abs(m.jaw - 0.86) < 0.01);
  assert.ok(Math.abs(m.fore - 0.9) < 0.01);
  assert.ok(Math.abs(m.yaw) < 0.01 && Math.abs(m.roll) < 0.1);
});

test('face shape classification', () => {
  assert.equal(shapeOf({ length: 1.46, jaw: 0.86, fore: 0.9 }), 'oblong');
  assert.equal(shapeOf({ length: 1.18, jaw: 0.80, fore: 0.86 }), 'round');
  assert.equal(shapeOf({ length: 1.20, jaw: 0.92, fore: 0.92 }), 'square');
  assert.equal(shapeOf({ length: 1.33, jaw: 0.78, fore: 0.94 }), 'heart');
  assert.equal(shapeOf({ length: 1.33, jaw: 0.76, fore: 0.82 }), 'diamond');
  assert.equal(shapeOf({ length: 1.33, jaw: 0.86, fore: 0.90 }), 'oval');
});

test('jaw strength', () => {
  assert.equal(L.classifyFaceShape({ length: 1.3, jaw: 0.92, fore: 0.9 }).jawStrength, 'strong');
  assert.equal(L.classifyFaceShape({ length: 1.3, jaw: 0.78, fore: 0.9 }).jawStrength, 'soft');
  assert.equal(L.classifyFaceShape({ length: 1.3, jaw: 0.84, fore: 0.9 }).jawStrength, 'medium');
});

test('capture quality guidance', () => {
  const good = L.faceMeasures(L.syntheticLandmarks(), 640, 800);
  assert.equal(L.captureQuality(null).ok, false);
  assert.equal(L.captureQuality(good, { a: 140, b: 135 }).ok, true);
  assert.match(L.captureQuality(good, { a: 40, b: 40 }).msg, /dark/i);
  assert.match(L.captureQuality(good, { a: 240, b: 240 }).msg, /bright/i);
  assert.match(L.captureQuality(good, { a: 190, b: 100 }).msg, /uneven/i);
  assert.match(L.captureQuality({ ...good, yaw: 0.15 }, { a: 140, b: 140 }).msg, /straight/i);
  assert.match(L.captureQuality({ ...good, roll: 20 }, { a: 140, b: 140 }).msg, /level/i);
  const lm = L.syntheticLandmarks();
  assert.equal(L.framing(lm, 640, 800).ok, true);
});

test('Lab conversion sanity', () => {
  const white = L.rgbToLab(255, 255, 255), black = L.rgbToLab(0, 0, 0);
  assert.ok(Math.abs(white.L - 100) < 0.5 && Math.abs(white.a) < 0.5);
  assert.ok(black.L < 0.5);
  assert.equal(L.rgbToHex(255, 0, 128), '#ff0080');
  assert.deepEqual(L.hexToRgb('#ff0080'), [255, 0, 128]);
});

test('undertone from skin colour', () => {
  assert.equal(L.undertoneFromLab(L.rgbToLab(236, 190, 180)), 'cool');   // pinkish
  assert.equal(L.undertoneFromLab(L.rgbToLab(224, 172, 105)), 'warm');   // golden
});

test('sampleRegion trims outliers', () => {
  const w = 20, h = 20, d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) { d[i * 4] = 200; d[i * 4 + 1] = 150; d[i * 4 + 2] = 120; d[i * 4 + 3] = 255; }
  for (let i = 0; i < 6; i++) { d[(10 * w + 5 + i) * 4] = 255; d[(10 * w + 5 + i) * 4 + 1] = 255; d[(10 * w + 5 + i) * 4 + 2] = 255; } // highlight
  const s = L.sampleRegion(d, w, h, 10, 10, 8);
  assert.ok(Math.abs(s.r - 200) < 3 && Math.abs(s.g - 150) < 3);
});

test('every season is reachable', () => {
  const seen = new Set();
  const hairs = ['black', 'darkbrown', 'brown', 'lightbrown', 'blond', 'red', 'grey'];
  for (const hairId of hairs) for (const eyeId of ['darkbrown', 'hazel', 'blue']) for (const undertone of ['cool', 'warm'])
    for (const skinL of [35, 45, 55, 62, 70, 78, 85]) for (const chroma of [14, 22, 30, 38]) {
      const ang = undertone === 'warm' ? 66 : 42;
      const skinLab = { L: skinL, a: chroma * Math.cos(ang * Math.PI / 180), b: chroma * Math.sin(ang * Math.PI / 180) };
      const r = L.pickSeason({ skinLab, undertone, hairId, eyeId });
      assert.ok(SEASONS[r.season], r.season);
      seen.add(r.season);
    }
  assert.equal(seen.size, 12, `reached ${seen.size}: ${[...seen]}`);
  assert.equal(Object.keys(SEASONS).length, 12);
});

test('season picks sensible results', () => {
  // fair, cool, black hair: winter
  const w = L.pickSeason({ skinLab: L.rgbToLab(240, 205, 200), undertone: 'cool', hairId: 'black', eyeId: 'darkbrown' });
  assert.match(w.season, /Winter/);
  // light, warm, blond: spring
  const s = L.pickSeason({ skinLab: L.rgbToLab(245, 215, 175), undertone: 'warm', hairId: 'blond', eyeId: 'hazel' });
  assert.match(s.season, /Spring|Autumn/);
  // deep warm skin, dark brown hair: autumn
  const a = L.pickSeason({ skinLab: L.rgbToLab(150, 100, 60), undertone: 'warm', hairId: 'darkbrown', eyeId: 'darkbrown' });
  assert.match(a.season, /Autumn/);
});

test('neutral undertone leans by features', () => {
  const lab = { L: 76, a: 11, b: 16 }; // hue ~55: genuinely neutral
  const warmish = L.pickSeason({ skinLab: lab, undertone: 'neutral', hairId: 'red', eyeId: 'hazel' });
  const coolish = L.pickSeason({ skinLab: lab, undertone: 'neutral', hairId: 'black', eyeId: 'blue' });
  assert.equal(warmish.lean, 'warm');
  assert.equal(coolish.lean, 'cool');
});

test('colour scorer rates palette colours highly and avoid colours low', () => {
  for (const name of Object.keys(SEASONS)) {
    const S = SEASONS[name];
    assert.equal(L.scoreColor(S.best[0].h, name).tone, 'great', name);
    assert.ok(L.scoreColor(S.best[0].h, name).score >= 90);
  }
  const bad = L.scoreColor(SEASONS['Deep Winter'].avoid[0].h, 'Deep Winter');
  assert.ok(bad.score < 70);
  assert.ok(['bad', 'ok'].includes(bad.tone));
});

test('body types', () => {
  assert.equal(L.bodyType('men', { chest: 100, waist: 85, hips: 98 }).key, 'trapezoid');
  assert.equal(L.bodyType('men', { chest: 108, waist: 82, hips: 98 }).key, 'invertedTriangle');
  assert.equal(L.bodyType('men', { chest: 98, waist: 92, hips: 98 }).key, 'rectangle');
  assert.equal(L.bodyType('men', { chest: 100, waist: 100, hips: 100 }).key, 'oval');
  assert.equal(L.bodyType('men', { chest: 90, waist: 80, hips: 100 }).key, 'triangle');
  assert.equal(L.bodyType('women', { chest: 92, waist: 72, hips: 96 }).key, 'hourglass');
  assert.equal(L.bodyType('women', { chest: 88, waist: 70, hips: 100 }).key, 'pear');
  assert.equal(L.bodyType('women', { chest: 100, waist: 90, hips: 92 }).key, 'apple');
  assert.equal(L.bodyType('women', { chest: 90, waist: 76, hips: 92 }).key, 'rectangle');
  assert.equal(L.bodyType('women', { chest: 104, waist: 76, hips: 92 }).key, 'invertedTriangle');
  assert.equal(L.bodyType('men', null), null);
  assert.equal(L.bodyType('men', { chest: 100, waist: 0, hips: 98 }), null);
});

test('height classes', () => {
  assert.equal(L.heightClass('men', 160), 'short');
  assert.equal(L.heightClass('men', 190), 'tall');
  assert.equal(L.heightClass('men', 175), null);
  assert.equal(L.heightClass('women', 150), 'short');
  assert.equal(L.heightClass('women', null), null);
});

test('pose proportion', () => {
  const mk = (torsoLen, legLen, vis = 0.9) => {
    const lm = []; const set = (i, x, y) => { lm[i] = { x, y, visibility: vis }; };
    set(11, 0.4, 0.2); set(12, 0.6, 0.2); set(23, 0.43, 0.2 + torsoLen); set(24, 0.57, 0.2 + torsoLen);
    set(27, 0.43, 0.2 + torsoLen + legLen); set(28, 0.57, 0.2 + torsoLen + legLen); return lm;
  };
  assert.equal(L.proportionFromPose(mk(0.25, 0.5)).key, 'longLegs');
  assert.equal(L.proportionFromPose(mk(0.3, 0.45)).key, 'longTorso');
  assert.equal(L.proportionFromPose(mk(0.27, 0.45)).key, 'balanced');
  assert.equal(L.proportionFromPose(mk(0.25, 0.5, 0.2)), null);
});

test('quiz scoring', () => {
  const r = L.scoreQuiz([2, 2, 2, 1], 'casual');
  assert.equal(r.primary, 'creative');
  assert.ok(ARCHETYPES[r.primary]);
  const r2 = L.scoreQuiz([null, null, null, null], undefined);
  assert.ok(ARCHETYPES[r2.primary]);
  assert.equal(QUIZ.length, 4);
  for (const q of QUIZ) for (const [, k] of q.o) assert.ok(ARCHETYPES[k], k);
});

test('knowledge base is complete for every face shape', () => {
  for (const s of Object.keys(FACE_SHAPES)) {
    assert.ok(HAIR.men[s].do.length >= 3 && HAIR.women[s].do.length >= 3, s);
    assert.ok(BEARD[s].do.length >= 3, s);
    assert.ok(GLASSES[s].styles.length >= 2, s);
  }
  for (const a of Object.values(ARCHETYPES)) for (const set of ['men', 'women', 'mix']) {
    for (const k of ['top', 'bottom', 'layer', 'shoes']) assert.ok(a.everyday[set][k], `${a.name} ${set} ${k}`);
  }
  for (const S of Object.values(SEASONS)) {
    assert.equal(S.best.length, 8); assert.equal(S.neutrals.length, 4); assert.equal(S.avoid.length, 3);
    for (const c of [...S.best, ...S.neutrals, ...S.avoid]) assert.match(c.h, /^#[0-9a-f]{6}$/i, c.n);
  }
});

const baseProfile = (o = {}) => ({
  presentation: 'men', texture: 'wavy', density: 'full', growth: 'full', build: 'athletic', heightCm: 175,
  face: { shape: 'round', jawStrength: 'soft' },
  colors: { skinLab: L.rgbToLab(224, 172, 140), undertone: 'warm', hair: 'darkbrown', eye: 'brown' },
  quiz: { answers: [0, 0, 0, 0], setting: 'smart' },
  body: { chest: 100, waist: 85, hips: 98 }, proportion: null, ...o,
});

test('deriveResults for a man', () => {
  const r = L.deriveResults(baseProfile());
  assert.equal(r.face.shape, 'round');
  assert.ok(r.season.name && r.season.best.length === 8);
  assert.equal(r.hair.length, 1); assert.equal(r.hair[0].set, 'men');
  assert.ok(r.beard.show && r.beard.do.length === 3);
  assert.equal(r.body.key, 'trapezoid');
  assert.equal(r.outfits.length, 3);
  for (const o of r.outfits) for (const p of o.pieces) assert.match(p.color.h, /^#[0-9a-f]{6}$/i);
  assert.equal(r.accessories.earrings, null);
  assert.ok(r.accessories.glasses.styles.length >= 2);
});

test('deriveResults for a woman, mix, and missing body', () => {
  const w = L.deriveResults(baseProfile({ presentation: 'women', body: { chest: 92, waist: 72, hips: 96 } }));
  assert.equal(w.beard, null); assert.equal(w.body.key, 'hourglass'); assert.ok(w.accessories.earrings);
  const m = L.deriveResults(baseProfile({ presentation: 'mix' }));
  assert.equal(m.hair.length, 2);
  const nb = L.deriveResults(baseProfile({ body: null }));
  assert.equal(nb.body, null); assert.ok(nb.bodyFallback.build);
  const none = L.deriveResults(baseProfile({ growth: 'none' }));
  assert.equal(none.beard.show, false);
  assert.equal(L.deriveResults({ presentation: 'men' }), null);
});
