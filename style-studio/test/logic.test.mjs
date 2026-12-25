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
    for (const skinL of [30, 38, 45, 55, 62, 70, 78, 85]) for (const chroma of [14, 22, 30, 38]) {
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

/* ---------- observations & stylist ---------- */
const imgOf = (w, h, fn) => { const d = new Uint8ClampedArray(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [r, g, b] = fn(x, y); const i = (y * w + x) * 4; d[i] = r; d[i + 1] = g; d[i + 2] = b; d[i + 3] = 255; } return d; };

test('eye tilt: level, droopy and lifted, independent of head roll', () => {
  const mk = (dy) => { const lm = L.syntheticLandmarks(); // dy>0 raises the outer corners (px)
    lm[L.LM.eyeOuterA].y -= dy / 800; lm[L.LM.eyeOuterB].y -= dy / 800; return lm; };
  assert.ok(Math.abs(L.eyeTilt(mk(0), 640, 800).avg) < 0.5);
  assert.equal(L.eyeTilt(mk(-14), 640, 800).level, 'downturned');
  assert.equal(L.eyeTilt(mk(20), 640, 800).level, 'upturned');
  assert.ok(L.eyeTilt(mk(20), 640, 800).avg > 0);
  // rotate the whole face 15 degrees: tilt must not change much
  const base = mk(10), rot = base.map((p) => { const x = (p.x - 0.5) * 640, y = (p.y - 0.5) * 800, a = 15 * Math.PI / 180; return { x: 0.5 + (x * Math.cos(a) - y * Math.sin(a)) / 640, y: 0.5 + (x * Math.sin(a) + y * Math.cos(a)) / 800, z: 0 }; });
  assert.ok(Math.abs(L.eyeTilt(base, 640, 800).avg - L.eyeTilt(rot, 640, 800).avg) < 1);
});

test('dark circles: detects a darker under-eye region', () => {
  const lm = L.syntheticLandmarks(), m = L.faceMeasures(lm, 640, 800);
  const flat = imgOf(640, 800, () => [214, 160, 124]);
  assert.equal(L.darkCircles(flat, 640, 800, lm, m).level, 'minimal');
  const dark = imgOf(640, 800, (x, y) => {
    for (const i of [L.LM.lidLowA, L.LM.lidLowB]) { const dx = x - lm[i].x * 640, dy = y - (lm[i].y * 800 + m.lengthPx * 0.06); if (dx * dx + dy * dy < 400) return [150, 105, 90]; }
    return [214, 160, 124];
  });
  assert.equal(L.darkCircles(dark, 640, 800, lm, m).level, 'pronounced');
});

test('skin texture: smooth vs rough', () => {
  const lm = L.syntheticLandmarks(), m = L.faceMeasures(lm, 640, 800);
  const smooth = imgOf(640, 800, () => [214, 160, 124]);
  let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rough = imgOf(640, 800, () => { const n = (rnd() - 0.5) * 50; return [214 + n, 160 + n, 124 + n]; });
  assert.equal(L.skinTexture(smooth, 640, 800, lm, m).level, 'smooth');
  assert.equal(L.skinTexture(rough, 640, 800, lm, m).level, 'textured');
});

test('symmetry: brow height difference and which side is higher', () => {
  const lm = L.syntheticLandmarks(), m = L.faceMeasures(lm, 640, 800);
  lm[L.LM.lidLowA].y = lm[L.LM.lidLowB].y = 0.45; lm[L.LM.browA].y = lm[L.LM.browB].y = 0.38;
  assert.equal(L.symmetry(lm, 640, 800, m).level, 'balanced');
  lm[L.LM.browA].y = 0.34; // image-left brow higher = person's right
  const s = L.symmetry(lm, 640, 800, m);
  assert.equal(s.level, 'noticeable'); assert.equal(s.higher, 'right');
});

test('stylist script: complete, readable, no placeholders', () => {
  const obs = { eyes: { level: 'downturned' }, circles: { level: 'pronounced' }, texture: { level: 'textured' }, symmetry: { level: 'noticeable', higher: 'left' } };
  for (const pres of ['men', 'women', 'mix']) for (const shape of Object.keys(FACE_SHAPES)) {
    const p = baseProfile({ presentation: pres, face: { shape, jawStrength: 'medium' }, obs });
    const R = L.deriveResults(p), script = L.stylistScript(R, p);
    const text = script.flatMap((s) => s.lines).join(' ');
    assert.ok(script.length >= 8, `${pres}/${shape}`);
    assert.doesNotMatch(text, /undefined|NaN|\[object|null/, `${pres}/${shape}`);
    assert.match(text, /soft, gentle shape/); assert.match(text, /shadow under your eyes/i); assert.match(text, /left brow/);
  }
  // without a photo scan it says so instead of inventing observations
  const p = baseProfile(); const noObs = L.stylistScript(L.deriveResults(p), p).flatMap((s) => s.lines).join(' ');
  assert.match(noObs, /did not get a photo scan/);
  assert.doesNotMatch(noObs, /shadow under your eyes/);
});

test('what-if answers exist for every face shape and kind', () => {
  for (const kind of ['beardFull', 'beardStubble', 'cleanShaven', 'hairShort', 'hairLong']) for (const shape of Object.keys(FACE_SHAPES)) {
    const p = baseProfile({ face: { shape, jawStrength: 'strong' }, growth: 'patchy', density: 'thinning' });
    const lines = L.whatIf(kind, L.deriveResults(p), p);
    assert.ok(lines.length >= 2 && lines.every((l) => l && !/undefined/.test(l)), `${kind}/${shape}`);
  }
  assert.deepEqual(L.whatIf('nonsense', L.deriveResults(baseProfile()), baseProfile()), []);
});

/* ---------- fixes from the inspections ---------- */
test('deep skin with black hair is never a Soft/muted season', () => {
  for (const undertone of ['warm', 'cool']) for (const chroma of [22, 28, 34]) {
    const ang = undertone === 'warm' ? 62 : 40;
    const skinLab = { L: 32, a: chroma * Math.cos(ang * Math.PI / 180), b: chroma * Math.sin(ang * Math.PI / 180) };
    const r = L.pickSeason({ skinLab, undertone, hairId: 'black', eyeId: 'darkbrown' });
    assert.match(r.season, /Deep/, `${undertone}/${chroma} gave ${r.season}`);
  }
});

test('grey or white hair does not change the season', () => {
  const skinLab = L.rgbToLab(236, 190, 180);
  const brown = L.pickSeason({ skinLab, undertone: 'cool', hairId: 'brown', eyeId: 'blue' });
  assert.equal(L.pickSeason({ skinLab, undertone: 'cool', hairId: 'grey', eyeId: 'blue' }).season, brown.season);
  assert.equal(L.pickSeason({ skinLab, undertone: 'cool', hairId: 'white', eyeId: 'blue' }).season, brown.season);
});

test('season confidence: borderline skin is flagged as tentative with alternatives', () => {
  const clear = L.pickSeason({ skinLab: { L: 30, a: 12, b: 20 }, undertone: 'warm', hairId: 'black', eyeId: 'darkbrown' });
  assert.equal(clear.tentative, false);
  let tentative = 0;
  for (const Lv of [56, 58, 60, 62]) { const r = L.pickSeason({ skinLab: { L: Lv, a: 12, b: 22 }, undertone: 'warm', hairId: 'brown', eyeId: 'brown' }); if (r.tentative) { tentative++; assert.ok(r.alternatives.length >= 1 && !r.alternatives.includes(r.season)); } }
  assert.ok(tentative >= 1);
});

test('undertone: pink-blue hue that wraps past 300 degrees reads as cool, not warm', () => {
  const a = 14, b = -12; // hue ~ 319 degrees
  assert.equal(L.undertoneFromLab({ L: 70, a, b }), 'cool');
});

test('rotated or turned photos are rejected', () => {
  assert.equal(L.photoUsable({ roll: 2, yaw: 0.01 }).ok, true);
  assert.equal(L.photoUsable({ roll: 90, yaw: 0 }).ok, false);
  assert.equal(L.photoUsable({ roll: 178, yaw: 0 }).ok, false);
  assert.equal(L.photoUsable({ roll: -170, yaw: 0 }).ok, false);
  assert.equal(L.photoUsable({ roll: 0, yaw: 0.3 }).ok, false);
});

test('bald and thinning men get sensible hair advice', () => {
  const bald = L.deriveResults(baseProfile({ density: 'bald', face: { shape: 'round', jawStrength: 'medium' } }));
  assert.deepEqual(bald.hair, []);
  const text = L.stylistScript(bald, baseProfile({ density: 'bald', face: { shape: 'round', jawStrength: 'medium' } })).flatMap((s) => s.lines).join(' ');
  assert.doesNotMatch(text, /quiff|pompadour/i); assert.doesNotMatch(text, /undefined/);
  const thin = L.deriveResults(baseProfile({ density: 'thinning', face: { shape: 'round', jawStrength: 'medium' } }));
  assert.match(thin.hair[0].do[0][0], /crop/i);
  assert.doesNotMatch(JSON.stringify(thin.hair[0].do), /quiff|pompadour/i);
});

test('long beard and long hair answers per face shape, men-specific hair text', () => {
  for (const shape of Object.keys(FACE_SHAPES)) {
    const p = baseProfile({ face: { shape, jawStrength: 'medium' } });
    const lb = L.whatIf('beardLong', L.deriveResults(p), p).join(' ');
    assert.match(lb, /beard/i); assert.match(lb, /beard oil/); assert.doesNotMatch(lb, /undefined/);
    const hm = L.whatIf('hairLong', L.deriveResults(p), p).join(' ');
    const hw = L.whatIf('hairLong', L.deriveResults({ ...p, presentation: 'women' }), { ...p, presentation: 'women' }).join(' ');
    assert.notEqual(hm, hw, `men's long hair advice should differ from the general text for ${shape}`);
  }
});

test('grammar: "an oblong face", "an oval face" in scripts and what-ifs', () => {
  for (const shape of ['oblong', 'oval']) {
    const p = baseProfile({ face: { shape, jawStrength: 'medium' }, obs: null });
    const R = L.deriveResults(p);
    const all = [...L.stylistScript(R, p).flatMap((s) => s.lines), ...['beardFull', 'beardLong', 'beardStubble', 'cleanShaven', 'hairShort', 'hairLong'].flatMap((k) => L.whatIf(k, R, p))].join(' ');
    assert.match(all, new RegExp(`an ${shape} face`)); assert.doesNotMatch(all, new RegExp(`\\ba ${shape}`));
  }
});

test('women do not hear beard talk; metal advice never contradicts itself', () => {
  const p = baseProfile({ presentation: 'women', body: { chest: 92, waist: 72, hips: 96 } });
  const close = L.stylistScript(L.deriveResults(p), p).find((s) => s.id === 'close').lines.join(' ');
  assert.doesNotMatch(close, /beard/i);
  for (const name of Object.keys(SEASONS)) {
    const A = L.buildAccessories({ presentation: 'men' }, name, 'classic', 'oval');
    const avoidsSilver = /Avoid cold, shiny silver/.test(A.metalNote), hasSilver = SEASONS[name].metals.some((m) => /silver|platinum|white/i.test(m));
    assert.ok(!(avoidsSilver && hasSilver), `${name}: ${A.metalNote}`);
    const avoidsGold = /Avoid yellow gold/.test(A.metalNote), hasGold = SEASONS[name].metals.some((m) => /gold|copper|bronze/i.test(m));
    assert.ok(!(avoidsGold && hasGold), `${name}: ${A.metalNote}`);
  }
});

test('outfit item names never name a colour that the palette then contradicts', () => {
  const colourWords = /\b(navy|white|black|camel|dark|ivory)\b/i;
  for (const pres of ['men', 'women', 'mix']) for (const arch of Object.keys(ARCHETYPES)) {
    const p = baseProfile({ presentation: pres });
    const outs = L.buildOutfits({ ...p, contrastLevel: 'medium' }, 'Light Spring', arch);
    for (const o of outs) for (const pc of o.pieces) assert.doesNotMatch(pc.item, colourWords, `${pres}/${arch}: ${pc.item}`);
  }
});

test('Alex uses gentle wording about eyes, skin and jaw', () => {
  const obs = { eyes: { level: 'downturned' }, circles: { level: 'pronounced' }, texture: { level: 'textured' }, symmetry: { level: 'noticeable', higher: 'left' } };
  const p = baseProfile({ obs, face: { shape: 'round', jawStrength: 'soft' } });
  const text = L.stylistScript(L.deriveResults(p), p).flatMap((s) => s.lines).join(' ');
  assert.doesNotMatch(text, /tired|droop|sleep jab/i);
  assert.match(text, /pharmacist or dermatologist/); assert.match(text, /pregnant/);
  assert.match(text, /flexibility/);
});

/* ---------- consultation, verdict, realistic preview ---------- */
const consultProfile = (o = {}) => baseProfile({ consult: { occasion: 'work', goals: ['skin'], budget: 'mid', avoid: [] }, obs: { eyes: { level: 'upturned' }, circles: { level: 'noticeable' }, texture: { level: 'natural' }, symmetry: { level: 'balanced', higher: 'left' } }, ...o });

test('verdict: strengths, priorities and goal ordering', () => {
  const p = consultProfile(), R = L.deriveResults(p), V = L.verdict(R, p);
  assert.equal(V.strengths.length, 3); assert.equal(V.priorities.length, 3);
  assert.match(V.headline, /face, .* colouring/);
  assert.match(V.priorities[0], /under-eye|sleep/i, 'a skin goal puts skin first');
  const p2 = consultProfile({ consult: { occasion: 'work', goals: ['hair'], budget: 'low', avoid: [] } });
  assert.match(L.verdict(L.deriveResults(p2), p2).priorities[0], /^Move to/);
  assert.match(V.budgetAdvice, /./); assert.match(V.occasionLine, /work/i);
  for (const v of [...V.strengths, ...V.priorities, V.best, V.headline]) assert.doesNotMatch(v, /undefined|NaN/);
});

test('verdict works without a photo scan and for women / bald profiles', () => {
  const p = baseProfile({ presentation: 'women', density: 'bald', obs: null, consult: { occasion: 'events', goals: [], budget: 'high', avoid: ['bold'] } });
  const V = L.verdict(L.deriveResults(p), p);
  assert.equal(V.strengths.length, 3); assert.ok(V.priorities.length >= 2);
  assert.doesNotMatch(JSON.stringify(V), /undefined|beard/i);
});

test('Alex speaks the verdict right after the greeting, using the occasion', () => {
  const p = consultProfile(), script = L.stylistScript(L.deriveResults(p), p);
  assert.deepEqual(script.slice(0, 2).map((s) => s.id), ['intro', 'verdict']);
  const text = script.slice(0, 2).flatMap((s) => s.lines).join(' ');
  assert.match(text, /work and meetings/i); assert.match(text, /What is working/); assert.match(text, /What I would work on first/);
  assert.doesNotMatch(text, /undefined/);
});

test('occasion reorders outfits; avoiding loud colours calms the top', () => {
  const R = (occ, avoid = []) => { const p = baseProfile({ consult: { occasion: occ, goals: [], budget: 'mid', avoid } }); return L.deriveResults(p); };
  assert.equal(R('work').outfits[0].occasion, 'Work'); assert.equal(R('dating').outfits[0].occasion, 'Evening'); assert.equal(R('everyday').outfits[0].occasion, 'Everyday');
  const bold = L.buildOutfits({ ...baseProfile(), consult: { avoid: [] }, contrastLevel: 'high' }, 'True Spring', 'bold')[0].pieces[0].color;
  const calm = L.buildOutfits({ ...baseProfile(), consult: { avoid: ['bold'] }, contrastLevel: 'high' }, 'True Spring', 'bold')[0].pieces[0].color;
  assert.notEqual(bold.h, calm.h);
});

test('preview prompts keep identity, never use pronouns, and fit the person', () => {
  const p = consultProfile(), R = L.deriveResults(p);
  for (const k of L.previewKinds(p)) {
    const pr = L.previewPrompt(k, R, p, k === 'custom' ? 'wearing a leather jacket' : '');
    assert.match(pr, /SAME person/); assert.match(pr, /photorealistic/); assert.doesNotMatch(pr, /undefined|\b(he|she|his|her|him)\b/i, k);
    assert.ok(pr.length > 150, k);
  }
  assert.match(L.previewPrompt('beardLong', R, p), /long, full, well-groomed beard/);
  assert.match(L.previewPrompt('custom', R, p, 'add\nsunglasses'), /add sunglasses/);
  assert.equal(L.previewPrompt('nonsense', R, p), '');
  const w = baseProfile({ presentation: 'women' });
  assert.ok(!L.previewKinds(w).some((k) => k.startsWith('beard') || k === 'cleanShaven'));
  assert.ok(L.previewKinds(p).includes('beardLong'));
  assert.equal(L.previewPrompt('custom', R, p, 'x'.repeat(500)).split('Change ONLY this: ')[1].split(' The result')[0].length <= 200, true);
});

test('Google image request/response handling', () => {
  const req = L.geminiRequest('hello', 'QUJD');
  assert.equal(req.contents[0].parts[0].text, 'hello'); assert.equal(req.contents[0].parts[1].inlineData.mimeType, 'image/jpeg'); assert.deepEqual(req.generationConfig.responseModalities, ['TEXT', 'IMAGE']);
  assert.deepEqual(L.parseGeminiImage({ candidates: [{ content: { parts: [{ text: 'ok' }, { inlineData: { mimeType: 'image/png', data: 'AAA' } }] } }] }), { mime: 'image/png', data: 'AAA' });
  assert.equal(L.parseGeminiImage({ candidates: [{ content: { parts: [{ inline_data: { mime_type: 'image/jpeg', data: 'B' } }] } }] }).mime, 'image/jpeg');
  assert.match(L.parseGeminiImage({ promptFeedback: { blockReason: 'SAFETY' } }).error, /blocked/);
  assert.match(L.parseGeminiImage({ candidates: [{ content: { parts: [{ text: 'I cannot do that' }] } }] }).error, /words instead of a picture/);
  assert.match(L.parseGeminiImage({ candidates: [{ finishReason: 'SAFETY' }] }).error, /SAFETY/);
  assert.match(L.parseGeminiImage(null).error, /empty/); assert.equal(L.parseGeminiImage({ error: { message: 'bad', code: 400 } }).code, 400);
  for (const [st, re] of [[401, /rejected/], [403, /rejected/], [404, /model/], [429, /limit/], [503, /busy/], [400, /process/]]) assert.match(L.geminiErrorMessage(st, ''), re);
  assert.match(L.geminiErrorMessage(400, 'API key not valid'), /did not accept that key/);
});

test('personality is only claimed when the person told us something', () => {
  assert.equal(L.scoreQuiz([null, null, null, null], undefined).known, false);
  assert.equal(L.scoreQuiz([null, null, null, null], null).known, false);
  assert.equal(L.scoreQuiz([2, null, null, null], undefined).known, true);
  assert.equal(L.scoreQuiz([null, null, null, null], 'smart').known, true);
  const p = consultProfile({ quiz: { answers: [null, null, null, null], setting: null } }), R = L.deriveResults(p);
  assert.equal(R.personality.known, false);
  const V = L.verdict(R, p);
  assert.doesNotMatch(V.headline, /spirit/); assert.match(V.headline, /colouring\.$/);
  assert.equal(R.outfits.find((o) => o.occasion === 'Everyday').title, 'Everyday look');
  const text = L.stylistScript(R, p).flatMap((x) => x.lines).join(' ');
  assert.doesNotMatch(text, /Your style is/);
  const known = consultProfile({ quiz: { answers: [0, 0, 0, 0], setting: 'smart' } });
  assert.match(L.verdict(L.deriveResults(known), known).headline, /spirit/);
});
