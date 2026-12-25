// Pure logic for Style Studio: face geometry, colour science, stylist rules.
// No DOM access, so it can be unit-tested in Node.
import {
  HAIR, HAIR_TEXTURE, HAIR_DENSITY, HAIR_COLOR_BY_FAMILY, BEARD, BEARD_JAW, BEARD_GROWTH,
  GLASSES, GLASSES_STYLES, HATS, EARRINGS, SEASONS, HAIR_COLORS, EYE_COLORS,
  ARCHETYPES, QUIZ, BODY_TYPES, BUILD, HEIGHT_NOTES, PROPORTION_NOTES, FACE_SHAPES,
  WHATIF, an, HAIR_THINNING_MEN, OCCASIONS, GOALS, BUDGET_ADVICE, FACE_STRENGTH,
} from './data.js';

/* ---------- Face landmarks (MediaPipe Face Landmarker, 478 points) ---------- */
export const LM = {
  top: 10, chin: 152, cheekA: 234, cheekB: 454, gonA: 58, gonB: 288, templeA: 21, templeB: 251,
  chinA: 172, chinB: 397, nose: 1, eyeOuterA: 33, eyeOuterB: 263, eyeInnerA: 133, eyeInnerB: 362,
  skinA: 205, skinB: 425, forehead: 151, irisA: 468, irisB: 473, irisEdgeA: 469, irisEdgeB: 474,
  lidLowA: 145, lidLowB: 374, browA: 105, browB: 334,
};
const dist = (a, b, w, h) => Math.hypot((a.x - b.x) * w, (a.y - b.y) * h);

export function faceMeasures(lm, w, h) {
  const P = (i) => lm[i];
  const W = dist(P(LM.cheekA), P(LM.cheekB), w, h);
  const L = dist(P(LM.top), P(LM.chin), w, h);
  const noseT = (P(LM.nose).x - P(LM.cheekA).x) / (P(LM.cheekB).x - P(LM.cheekA).x);
  const roll = Math.atan2((P(LM.eyeOuterB).y - P(LM.eyeOuterA).y) * h, (P(LM.eyeOuterB).x - P(LM.eyeOuterA).x) * w) * 180 / Math.PI;
  return {
    length: L / W,
    jaw: dist(P(LM.gonA), P(LM.gonB), w, h) / W,
    fore: dist(P(LM.templeA), P(LM.templeB), w, h) / W,
    chin: dist(P(LM.chinA), P(LM.chinB), w, h) / W,
    yaw: noseT - 0.5,          // 0 = facing the camera
    roll,                      // degrees, 0 = level
    widthPx: W, lengthPx: L,
  };
}

// Thresholds are collected here so they can be tuned in one place.
export const FACE_T = { oblong: 1.42, short: 1.25, squareJaw: 0.88, heartDelta: 0.07, heartJawMax: 0.84, diamondFore: 0.87, diamondJaw: 0.82, strongJaw: 0.88, softJaw: 0.80 };

export function classifyFaceShape(m) {
  const t = FACE_T;
  let shape;
  if (m.length >= t.oblong) shape = 'oblong';
  else if (m.length < t.short) shape = m.jaw >= t.squareJaw ? 'square' : 'round';
  else if (m.fore - m.jaw >= t.heartDelta && m.jaw < t.heartJawMax) shape = 'heart';
  else if (m.fore <= t.diamondFore && m.jaw <= t.diamondJaw) shape = 'diamond';
  else if (m.jaw >= t.squareJaw) shape = 'square';
  else shape = 'oval';
  const jawStrength = m.jaw >= t.strongJaw ? 'strong' : m.jaw <= t.softJaw ? 'soft' : 'medium';
  return { shape, jawStrength };
}

// A photo that is rotated, upside down or turned away gives meaningless measurements.
export function photoUsable(m) {
  const roll = ((m.roll + 180) % 360) - 180;
  if (Math.abs(roll) > 25) return { ok: false, msg: 'That photo looks rotated or tilted. Turn it upright and try again.' };
  if (Math.abs(m.yaw) > 0.2) return { ok: false, msg: 'Your face is turned too far to the side. Use a photo looking straight at the camera.' };
  return { ok: true, msg: '' };
}
// Live capture guidance. `luma` = {a, b} average brightness (0-255) of the two cheek patches.
export function captureQuality(m, luma) {
  if (!m) return { ok: false, msg: 'Looking for your face…' };
  if (Math.abs(m.yaw) > 0.07) return { ok: false, msg: 'Face the camera straight on' };
  if (Math.abs(m.roll) > 9) return { ok: false, msg: 'Level your head' };
  if (luma) {
    const avg = (luma.a + luma.b) / 2;
    if (avg < 70) return { ok: false, msg: 'Too dark: face a window or lamp' };
    if (avg > 215) return { ok: false, msg: 'Too bright: step out of direct light' };
    if (Math.abs(luma.a - luma.b) / Math.max(avg, 1) > 0.22) return { ok: false, msg: 'Light is uneven: face the light source' };
  }
  return { ok: true, msg: 'Perfect. Hold still…' };
}
export function framing(lm, w, h) {
  // fraction of the frame the face fills, and how off-centre it is
  const W = dist(lm[LM.cheekA], lm[LM.cheekB], w, h);
  const cx = (lm[LM.cheekA].x + lm[LM.cheekB].x) / 2, cy = (lm[LM.top].y + lm[LM.chin].y) / 2;
  const fill = W / w;
  if (fill < 0.34) return { ok: false, msg: 'Move closer' };
  if (fill > 0.78) return { ok: false, msg: 'Move back a little' };
  if (Math.abs(cx - 0.5) > 0.14 || Math.abs(cy - 0.5) > 0.16) return { ok: false, msg: 'Centre your face in the oval' };
  return { ok: true };
}

/* ---------- Colour science ---------- */
export const hexToRgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
export const rgbToHex = (r, g, b) => '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export function rgbToLab(r, g, b) {
  const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  const R = lin(r), G = lin(g), B = lin(b);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047;
  const Y = (0.2126 * R + 0.7152 * G + 0.0722 * B);
  const Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(X), fy = f(Y), fz = f(Z);
  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}
export const hexToLab = (hex) => rgbToLab(...hexToRgb(hex));
export const deltaE = (p, q) => Math.hypot(p.L - q.L, p.a - q.a, p.b - q.b);
export const labHue = (lab) => (Math.atan2(lab.b, lab.a) * 180 / Math.PI + 360) % 360;
export const labChroma = (lab) => Math.hypot(lab.a, lab.b);

// Trimmed mean colour of a circular patch (ignores highlights and shadows/spots).
export function sampleRegion(data, w, h, cx, cy, r) {
  const px = [];
  const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(w - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(h - 1, Math.ceil(cy + r));
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
    const i = (y * w + x) * 4;
    px.push([data[i], data[i + 1], data[i + 2], 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]]);
  }
  if (!px.length) return null;
  px.sort((p, q) => p[3] - q[3]);
  const cut = Math.floor(px.length * 0.15);
  const keep = px.slice(cut, px.length - cut || undefined);
  const n = keep.length;
  let r2 = 0, g2 = 0, b2 = 0, l = 0;
  for (const p of keep) { r2 += p[0]; g2 += p[1]; b2 += p[2]; l += p[3]; }
  return { r: r2 / n, g: g2 / n, b: b2 / n, luma: l / n, n };
}

// Skin tone from three patches (both cheeks + forehead). Returns Lab and a hex swatch.
export function analyseColours(data, w, h, lm, m) {
  const r = Math.max(4, m.widthPx * 0.035);
  const at = (i) => sampleRegion(data, w, h, lm[i].x * w, lm[i].y * h, r);
  const a = at(LM.skinA), b = at(LM.skinB), f = at(LM.forehead);
  const patches = [a, b, f].filter(Boolean);
  if (!patches.length) return null;
  const mean = (k) => patches.reduce((s, p) => s + p[k], 0) / patches.length;
  const rgb = [mean('r'), mean('g'), mean('b')];
  const lab = rgbToLab(...rgb);
  // Hair: a patch above the forehead
  const topY = lm[LM.top].y * h - m.lengthPx * 0.10;
  const hair = topY > r ? sampleRegion(data, w, h, lm[LM.top].x * w, topY, r) : null;
  // Iris
  const irisR = Math.max(2, dist(lm[LM.irisA], lm[LM.irisEdgeA], w, h) * 0.55);
  const eyes = [LM.irisA, LM.irisB].map((i) => lm[i] && sampleRegion(data, w, h, lm[i].x * w, lm[i].y * h, irisR)).filter(Boolean);
  return {
    skinRgb: rgb, skinHex: rgbToHex(...rgb), skinLab: lab,
    lumaA: a ? a.luma : null, lumaB: b ? b.luma : null,
    hairRgb: hair ? [hair.r, hair.g, hair.b] : null,
    eyeRgb: eyes.length ? [eyes.reduce((s, p) => s + p.r, 0) / eyes.length, eyes.reduce((s, p) => s + p.g, 0) / eyes.length, eyes.reduce((s, p) => s + p.b, 0) / eyes.length] : null,
  };
}

const nearest = (list, rgb) => {
  const lab = rgbToLab(...rgb);
  let best = list[0], bd = Infinity;
  for (const o of list) { const d = deltaE(lab, hexToLab(o.hex)); if (d < bd) { bd = d; best = o; } }
  return best.id;
};
export const suggestHair = (rgb) => (rgb ? nearest(HAIR_COLORS, rgb) : 'brown');
export const suggestEye = (rgb) => (rgb ? nearest(EYE_COLORS, rgb) : 'brown');

export const UNDERTONE_T = { cool: 50, warm: 60 }; // skin hue angle in Lab (degrees)
export function undertoneFromLab(lab) {
  const h = ((labHue(lab) + 180) % 360) - 180; // -180..180 so a pink-blue cast (e.g. 312) counts as cool
  if (h < UNDERTONE_T.cool) return 'cool';
  if (h > UNDERTONE_T.warm) return 'warm';
  return 'neutral';
}

/* ---------- Season (12-season colour analysis) ---------- */
function seasonFor(temp, value, clarity, chroma) {
  const soft = chroma < 21;
  if (temp === 'warm') {
    if (value === 'light') return clarity === 'bright' ? 'Bright Spring' : 'Light Spring';
    if (value === 'medium') return clarity === 'bright' ? 'Bright Spring' : clarity === 'clear' ? 'True Spring' : (soft ? 'Soft Autumn' : 'True Autumn');
    return soft ? 'True Autumn' : 'Deep Autumn';
  }
  if (value === 'light') return clarity === 'bright' ? 'Bright Winter' : 'Light Summer';
  if (value === 'medium') return clarity === 'bright' ? 'Bright Winter' : clarity === 'clear' ? 'True Winter' : (soft ? 'Soft Summer' : 'True Summer');
  return soft ? 'Soft Summer' : 'Deep Winter';
}
// Grey and white hair are not a person's natural colouring, so they never drive the season.
const natural = (id) => (id === 'grey' || id === 'white' ? 'brown' : id);
function classify({ skinLab, undertone, hairId, eyeId, depth: depthOverride }) {
  hairId = natural(hairId);
  const hairHex = (HAIR_COLORS.find((x) => x.id === hairId) || HAIR_COLORS[2]).hex;
  const eyeHex = (EYE_COLORS.find((x) => x.id === eyeId) || EYE_COLORS[1]).hex;
  const hairL = hexToLab(hairHex).L, eyeL = hexToLab(eyeHex).L;
  const depthScore = 0.5 * skinLab.L + 0.35 * hairL + 0.15 * eyeL;
  const value = depthOverride || (depthScore >= 58 ? 'light' : depthScore <= 42 ? 'deep' : 'medium');
  const contrast = (skinLab.L - Math.min(hairL, skinLab.L)) / Math.max(skinLab.L, 1); // relative, so deep skin is judged fairly
  const contrastLevel = contrast >= 0.7 ? 'high' : contrast >= 0.45 ? 'medium' : 'low';
  const chroma = labChroma(skinLab);
  const clarity = contrast >= 0.75 || chroma >= 32 ? 'bright' : contrast >= 0.55 || chroma >= 26 ? 'clear' : 'soft';
  let temp = undertone, lean = null;
  if (undertone === 'neutral') {
    const hairW = (HAIR_COLORS.find((x) => x.id === hairId) || {}).warm || 0;
    const eyeW = (EYE_COLORS.find((x) => x.id === eyeId) || {}).warm || 0;
    const score = (labHue(skinLab) - 55) / 5 + hairW * 0.6 + eyeW * 0.4;
    temp = score >= 0 ? 'warm' : 'cool'; lean = temp;
  }
  return { season: seasonFor(temp, value, clarity, chroma), temp, value, clarity, contrast, contrastLevel, lean, depthScore, chroma };
}
// A photo is never exact: nudge exposure, white balance and saturation and see whether the answer holds.
export function pickSeason(input) {
  const base = classify(input);
  const { L, a, b } = input.skinLab, ang = (labHue(input.skinLab) * Math.PI) / 180, c = labChroma(input.skinLab);
  const tries = [{ L: L - 5 }, { L: L + 5 }, { h: ang - 0.1 }, { h: ang + 0.1 }, { c: c * 0.85 }, { c: c * 1.15 }].map((t) => {
    const cc = t.c ?? c, hh = t.h ?? ang;
    return classify({ ...input, skinLab: { L: t.L ?? L, a: cc * Math.cos(hh), b: cc * Math.sin(hh) } }).season;
  });
  const counts = {}; for (const s of tries) if (s !== base.season) counts[s] = (counts[s] || 0) + 1;
  const alts = Object.entries(counts).filter(([, n]) => n >= 2).sort((x, y) => y[1] - x[1]).map(([s]) => s);
  return { ...base, tentative: alts.length > 0, alternatives: alts.slice(0, 2) };
}

// How well does any colour suit this season? (used by the colour tester)
export function scoreColor(hex, seasonName) {
  const S = SEASONS[seasonName];
  const lab = hexToLab(hex);
  const pool = [...S.best, ...S.neutrals];
  let best = pool[0], bd = Infinity;
  for (const c of pool) { const d = deltaE(lab, hexToLab(c.h)); if (d < bd) { bd = d; best = c; } }
  const worst = S.avoid.reduce((m, c) => Math.min(m, deltaE(lab, hexToLab(c.h))), Infinity);
  let verdict, tone;
  if (worst < 12 && bd > 18) { verdict = 'Avoid near your face'; tone = 'bad'; }
  else if (bd <= 14) { verdict = 'Excellent: in your palette'; tone = 'great'; }
  else if (bd <= 28) { verdict = 'Good: close to your palette'; tone = 'good'; }
  else if (bd <= 45) { verdict = 'Okay: wear it away from your face (trousers, shoes, bag)'; tone = 'ok'; }
  else { verdict = 'Skip near your face: use your palette instead'; tone = 'bad'; }
  const score = Math.round(Math.max(0, Math.min(100, 100 - bd * 1.6)));
  return { score, verdict, tone, nearest: best, distance: bd };
}

/* ---------- Body ---------- */
export function bodyType(presentation, m) {
  if (!m || !m.chest || !m.waist || !m.hips) return null;
  const useWomen = presentation === 'women' || (presentation === 'mix' && m.waist / Math.max(m.hips, 1) <= 0.8);
  const { chest: c, waist: w, hips: hp } = m;
  if (!useWomen) {
    let k;
    if (w / c >= 0.97 && w >= hp * 0.97) k = 'oval';
    else if (c / hp >= 1.10 && w / c <= 0.90) k = 'invertedTriangle';
    else if (c / hp < 0.95) k = 'triangle';
    else if (w / c <= 0.92) k = 'trapezoid';
    else k = 'rectangle';
    return { key: k, set: 'men', ...BODY_TYPES.men[k] };
  }
  const avg = (c + hp) / 2;
  let k;
  if (Math.abs(c - hp) / hp <= 0.05 && w / avg <= 0.78) k = 'hourglass';
  else if (hp > c * 1.05) k = 'pear';
  else if (w / Math.max(c, hp) >= 0.86) k = 'apple';
  else if (c > hp * 1.05) k = 'invertedTriangle';
  else k = 'rectangle';
  return { key: k, set: 'women', ...BODY_TYPES.women[k] };
}
export function heightClass(presentation, cm) {
  if (!cm) return null;
  const [lo, hi] = presentation === 'women' ? [157, 172] : presentation === 'men' ? [168, 183] : [162, 178];
  return cm < lo ? 'short' : cm > hi ? 'tall' : null;
}
// Pose landmarks: 11/12 shoulders, 23/24 hips, 27/28 ankles
export function proportionFromPose(lm, minVis = 0.5) {
  const need = [11, 12, 23, 24, 27, 28];
  if (need.some((i) => !lm[i] || (lm[i].visibility != null && lm[i].visibility < minVis))) return null;
  const mid = (a, b) => ({ x: (lm[a].x + lm[b].x) / 2, y: (lm[a].y + lm[b].y) / 2 });
  const s = mid(11, 12), hp = mid(23, 24), an = mid(27, 28);
  const torso = Math.hypot(s.x - hp.x, s.y - hp.y), legs = Math.hypot(hp.x - an.x, hp.y - an.y);
  if (!legs) return null;
  const ratio = torso / legs;
  const key = ratio < 0.55 ? 'longLegs' : ratio > 0.66 ? 'longTorso' : 'balanced';
  return { ratio, key };
}

/* ---------- Personality ---------- */
export function scoreQuiz(answers, setting) {
  const score = {};
  for (const k of Object.keys(ARCHETYPES)) score[k] = 0;
  answers.forEach((optIdx, qi) => {
    if (optIdx == null) return;
    const [, key] = QUIZ[qi].o[optIdx];
    score[key] += 2;
  });
  // The workplace nudges the result
  const nudge = { formal: 'classic', smart: 'minimal', casual: 'creative', home: 'relaxed', active: 'rugged' }[setting];
  if (nudge) score[nudge] += 1;
  const ranked = Object.entries(score).sort((a, b) => b[1] - a[1]);
  const known = answers.some((a) => a != null) || !!setting;
  return { primary: ranked[0][0], secondary: known && ranked[1][1] > 0 ? ranked[1][0] : null, score, known };
}

/* ---------- Outfits & accessories ---------- */
const byL = (arr) => [...arr].sort((a, b) => hexToLab(a.h).L - hexToLab(b.h).L);
const byChroma = (arr) => [...arr].sort((a, b) => labChroma(hexToLab(b.h)) - labChroma(hexToLab(a.h)));

export function buildOutfits(p, seasonName, archKey) {
  const S = SEASONS[seasonName], A = ARCHETYPES[archKey];
  const set = p.presentation;
  const E = A.everyday[set];
  const neutralsDarkFirst = byL(S.neutrals);
  const darkN = neutralsDarkFirst[0], midN = neutralsDarkFirst[1], lightN = neutralsDarkFirst[neutralsDarkFirst.length - 1];
  const vivid = byChroma(S.best);
  const calm = [...vivid].reverse();
  const deepest = byL(S.best)[0];
  const avoidBold = (p.consult && p.consult.avoid || []).includes('bold');
  const boldish = !avoidBold && (archKey === 'bold' || archKey === 'creative');
  const lowContrast = p.contrastLevel === 'low';
  const topEveryday = boldish ? vivid[0] : calm[Math.min(1, calm.length - 1)];
  const accent = vivid[Math.min(2, vivid.length - 1)];

  const work = {
    men:   { top: 'Crisp shirt with a spread collar', bottom: 'Tailored trousers or suit', layer: 'Tailored blazer or suit jacket', shoes: 'Leather derbies or loafers', extra: 'Tie or pocket square' },
    women: { top: 'Silk blouse or fine knit', bottom: 'Tailored trousers or a pencil skirt', layer: 'Structured blazer', shoes: 'Loafers or pointed flats', extra: 'Scarf or statement earrings' },
    mix:   { top: 'Crisp shirt or fine knit', bottom: 'Tailored trousers', layer: 'Structured blazer', shoes: 'Leather loafers', extra: 'Pocket square, scarf or tie' },
  }[set];
  const eve = {
    men:   { top: 'Fine-gauge knit or fitted shirt', bottom: 'Slim trousers', layer: 'Leather jacket or unstructured blazer', shoes: 'Chelsea boots', extra: 'A good watch' },
    women: { top: 'Silk cami or draped top', bottom: 'Satin skirt or tailored trousers (or a dress in one deep colour)', layer: 'Sharp blazer or leather jacket', shoes: 'Heels or ankle boots', extra: 'Statement jewellery' },
    mix:   { top: 'Fine knit or silk shirt', bottom: 'Slim trousers', layer: 'Sharp jacket', shoes: 'Boots', extra: 'Statement accessory' },
  }[set];

  const piece = (slot, item, c) => ({ slot, item, color: c });
  const outfits = [
    { occasion: 'Everyday', title: `${A.name.replace('The ', '')} weekend look`, pieces: [
      piece('Top', E.top, topEveryday),
      piece('Bottom', E.bottom, lowContrast ? midN : darkN),
      piece('Layer', E.layer, lowContrast ? lightN : midN),
      piece('Shoes', E.shoes, darkN),
    ], note: lowContrast ? 'Your colouring is soft, so these tones sit close together for a harmonious look.' : 'Your colouring has strong contrast, so a lighter top with a darker bottom suits you.' },
    { occasion: 'Work', title: 'Polished at work', pieces: [
      piece('Top', work.top, lightN),
      piece('Bottom', work.bottom, darkN),
      piece('Layer', work.layer, lowContrast ? midN : darkN),
      piece('Shoes', work.shoes, darkN),
      piece('Accent', work.extra, accent),
    ], note: 'Keep the strongest colour at the neckline (tie, scarf, pocket square). That is where it flatters your face most.' },
    { occasion: 'Evening', title: 'Dinner or night out', pieces: [
      piece('Top', eve.top, deepest),
      piece('Bottom', eve.bottom, darkN),
      piece('Layer', eve.layer, darkN),
      piece('Shoes', eve.shoes, darkN),
      piece('Finish', eve.extra, { n: S.metals[0], h: /silver|platinum|white/i.test(S.metals[0]) ? '#c4c8cf' : '#c9a24b' }),
    ], note: 'Evening works best in your deepest colours, with a single metal that matches your undertone.' },
  ];
  const first = { work: 'Work', events: 'Evening', dating: 'Evening' }[p.consult && p.consult.occasion];
  if (first) outfits.sort((x, y) => (y.occasion === first) - (x.occasion === first));
  return outfits;
}

export function buildAccessories(p, seasonName, archKey, faceShape) {
  const S = SEASONS[seasonName], A = ARCHETYPES[archKey];
  const warm = S.temp === 'warm';
  const frames = GLASSES[faceShape];
  const strap = warm ? 'tan or brown leather' : 'black, navy or grey leather';
  const frameColors = warm ? ['Tortoiseshell', 'Warm brown', 'Gold or bronze metal'] : ['Black', 'Navy', 'Silver or gunmetal metal'];
  return {
    metals: S.metals,
    metalNote: `${S.metals.join(' or ')} flatter your ${S.temp} undertone.${S.metals.some((m) => /silver|platinum|white/i.test(m)) && warm ? '' : warm ? ' Avoid cold, shiny silver near your face.' : S.metals.some((m) => /gold|copper|bronze/i.test(m)) ? '' : ' Avoid yellow gold near your face.'}`,
    glasses: { styles: frames.styles.map((s) => ({ key: s, name: GLASSES_STYLES[s] })), note: frames.note, frameColors },
    watch: `${A.accessories.watch} (strap in ${strap})`,
    bag: A.accessories.bag,
    belt: A.accessories.belt,
    jewelry: A.accessories.jewelry,
    scarf: A.accessories.scarf,
    hat: HATS[faceShape],
    earrings: p.presentation === 'men' ? null : EARRINGS[faceShape],
    metalStyle: A.metalStyle,
  };
}

/* ---------- Everything for the results screens ---------- */
export function deriveResults(p) {
  if (!p.face || !p.colors) return null;
  const shape = p.face.shape;
  const skinLab = p.colors.skinLab;
  const seasonInfo = pickSeason({ skinLab, undertone: p.colors.undertone, hairId: p.colors.hair, eyeId: p.colors.eye, depth: p.colors.depthOverride || null });
  const q = scoreQuiz(p.quiz.answers, p.quiz.setting);
  const sets = p.presentation === 'mix' ? ['men', 'women'] : [p.presentation];
  const hair = p.density === 'bald' ? [] : sets.map((s) => ({ set: s, ...((s === 'men' && ['thinning', 'receding'].includes(p.density)) ? HAIR_THINNING_MEN : HAIR[s][shape]) }));
  const showBeard = (p.presentation !== 'women') && p.growth !== 'none';
  const beard = p.presentation === 'women' ? null : {
    ...BEARD[shape], jawNote: BEARD_JAW[p.face.jawStrength], growthNote: BEARD_GROWTH[p.growth || 'medium'].note, show: showBeard,
    cleanShaven: p.growth === 'none' ? BEARD_GROWTH.none.note : null,
  };
  const body = bodyType(p.presentation, p.body);
  const hClass = heightClass(p.presentation, p.heightCm);
  const prof = { ...p, contrastLevel: seasonInfo.contrastLevel };
  return {
    face: { shape, ...FACE_SHAPES[shape], jawStrength: p.face.jawStrength },
    season: { name: seasonInfo.season, ...SEASONS[seasonInfo.season], info: seasonInfo, hairColor: HAIR_COLOR_BY_FAMILY[SEASONS[seasonInfo.season].family] },
    hair, textureNote: HAIR_TEXTURE[p.texture || 'straight'].note, densityNote: HAIR_DENSITY[p.density || 'full'].note,
    beard,
    personality: { known: q.known, primary: ARCHETYPES[q.primary], primaryKey: q.primary, secondary: q.secondary ? ARCHETYPES[q.secondary] : null, secondaryKey: q.secondary },
    body: body && { ...body, build: BUILD[p.build || 'average'], height: hClass && HEIGHT_NOTES[hClass], proportion: p.proportion && PROPORTION_NOTES[p.proportion.key] },
    bodyFallback: !body ? { build: BUILD[p.build || 'average'], height: hClass && HEIGHT_NOTES[hClass], proportion: p.proportion && PROPORTION_NOTES[p.proportion.key] } : null,
    outfits: buildOutfits(prof, seasonInfo.season, q.primary).map((o) => (q.known || o.occasion !== 'Everyday' ? o : { ...o, title: 'Everyday look' })),
    accessories: buildAccessories(prof, seasonInfo.season, q.primary, shape),
  };
}

/* ---------- Synthetic face (used by demo mode and tests) ---------- */
// Produces landmark points whose measured ratios match the requested ones.
export function syntheticLandmarks({ length = 1.34, jaw = 0.86, fore = 0.9, chin = 0.38, w = 640, h = 800 } = {}) {
  const lm = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
  const cx = 0.5, cy = 0.46;
  const W = 0.44 * w; // cheek width in px
  const L = W * length;
  const set = (i, xPx, yPx) => { lm[i] = { x: xPx / w, y: yPx / h, z: 0 }; };
  const half = (v) => (W * v) / 2;
  set(LM.top, cx * w, cy * h - L / 2); set(LM.chin, cx * w, cy * h + L / 2);
  set(LM.cheekA, cx * w - W / 2, cy * h); set(LM.cheekB, cx * w + W / 2, cy * h);
  set(LM.gonA, cx * w - half(jaw), cy * h + L * 0.28); set(LM.gonB, cx * w + half(jaw), cy * h + L * 0.28);
  set(LM.templeA, cx * w - half(fore), cy * h - L * 0.3); set(LM.templeB, cx * w + half(fore), cy * h - L * 0.3);
  set(LM.chinA, cx * w - half(chin), cy * h + L * 0.44); set(LM.chinB, cx * w + half(chin), cy * h + L * 0.44);
  set(LM.nose, cx * w, cy * h + L * 0.04);
  const ey = cy * h - L * 0.1, eo = W * 0.34, ei = W * 0.1;
  set(LM.eyeOuterA, cx * w - eo, ey); set(LM.eyeOuterB, cx * w + eo, ey);
  set(LM.eyeInnerA, cx * w - ei, ey); set(LM.eyeInnerB, cx * w + ei, ey);
  set(LM.skinA, cx * w - W * 0.3, cy * h + L * 0.12); set(LM.skinB, cx * w + W * 0.3, cy * h + L * 0.12);
  set(LM.forehead, cx * w, cy * h - L * 0.33);
  set(LM.irisA, cx * w - (eo + ei) / 2, ey); set(LM.irisB, cx * w + (eo + ei) / 2, ey);
  set(LM.irisEdgeA, cx * w - (eo + ei) / 2 + W * 0.03, ey); set(LM.irisEdgeB, cx * w + (eo + ei) / 2 + W * 0.03, ey);
  return lm;
}

/* ---------- Face observations (what a stylist would notice) ---------- */
// Tilt of the eye line from inner to outer corner, corrected for head roll. Positive = lifted outer corner.
export function eyeTilt(lm, w, h) {
  const P = (i) => ({ x: lm[i].x * w, y: lm[i].y * h });
  const ang = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  const roll = ang(P(LM.eyeOuterA), P(LM.eyeOuterB));
  const deg = (r) => (r * 180) / Math.PI;
  const A = deg(ang(P(LM.eyeOuterA), P(LM.eyeInnerA)) - roll);
  const B = -deg(ang(P(LM.eyeInnerB), P(LM.eyeOuterB)) - roll);
  const avg = (A + B) / 2;
  return { tiltA: A, tiltB: B, avg, level: avg < OBS_T.tiltDown ? 'downturned' : avg > OBS_T.tiltUp ? 'upturned' : 'neutral' };
}
// Thresholds are rough starting points (not calibrated on a large set of faces).
export const OBS_T = { tiltDown: -1, tiltUp: 6, circleMild: 6, circleStrong: 12, texSmooth: 0.01, texNatural: 0.045, symSlight: 0.012, symNoticeable: 0.025 };

// Under-eye darkness vs the cheek (CIE L* difference). Shadows from overhead light also raise this.
export function darkCircles(data, w, h, lm, m) {
  const r = Math.max(3, m.widthPx * 0.028), rc = Math.max(4, m.widthPx * 0.04);
  const under = (i) => sampleRegion(data, w, h, lm[i].x * w, lm[i].y * h + m.lengthPx * 0.06, r);
  const cheek = (i) => sampleRegion(data, w, h, lm[i].x * w, lm[i].y * h, rc);
  const uA = under(LM.lidLowA), uB = under(LM.lidLowB), cA = cheek(LM.skinA), cB = cheek(LM.skinB);
  if (!uA || !uB || !cA || !cB) return null;
  const Lx = (p) => rgbToLab(p.r, p.g, p.b).L;
  const delta = (Lx(cA) - Lx(uA) + Lx(cB) - Lx(uB)) / 2;
  return { delta, level: delta >= OBS_T.circleStrong ? 'pronounced' : delta >= OBS_T.circleMild ? 'noticeable' : 'minimal' };
}

// Fine skin texture: roughness of the cheek patches (luma residual vs neighbours), relative to brightness.
export function skinTexture(data, w, h, lm, m) {
  const step = Math.max(1, Math.round(m.widthPx / 220)), r = Math.max(6, m.widthPx * 0.07);
  const luma = (x, y) => { const i = (y * w + x) * 4; return 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]; };
  let sum2 = 0, sumL = 0, n = 0;
  for (const idx of [LM.skinA, LM.skinB]) {
    const cx = Math.round(lm[idx].x * w), cy = Math.round(lm[idx].y * h);
    for (let y = cy - Math.round(r); y <= cy + Math.round(r); y++) for (let x = cx - Math.round(r); x <= cx + Math.round(r); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      if (x - step < 0 || y - step < 0 || x + step >= w || y + step >= h) continue;
      const l = luma(x, y), nb = (luma(x - step, y) + luma(x + step, y) + luma(x, y - step) + luma(x, y + step)) / 4;
      sum2 += (l - nb) ** 2; sumL += l; n++;
    }
  }
  if (!n) return null;
  const rel = Math.sqrt(sum2 / n) / Math.max(sumL / n, 1);
  return { rel, level: rel < OBS_T.texSmooth ? 'smooth' : rel < OBS_T.texNatural ? 'natural' : 'textured' };
}

// Brow height asymmetry (brow-to-eye gap, corrected for roll). `higher` is the person's own side.
export function symmetry(lm, w, h, m) {
  const P = (i) => ({ x: lm[i].x * w, y: lm[i].y * h });
  const roll = Math.atan2(P(LM.eyeOuterB).y - P(LM.eyeOuterA).y, P(LM.eyeOuterB).x - P(LM.eyeOuterA).x);
  const yr = (p) => -p.x * Math.sin(roll) + p.y * Math.cos(roll);
  const gap = (lid, brow) => yr(P(lid)) - yr(P(brow));
  const gA = gap(LM.lidLowA, LM.browA), gB = gap(LM.lidLowB, LM.browB);
  const diff = Math.abs(gA - gB) / m.lengthPx;
  return { diff, higher: gA > gB ? 'right' : 'left', level: diff < OBS_T.symSlight ? 'balanced' : diff < OBS_T.symNoticeable ? 'slight' : 'noticeable' };
}
export function faceObservations(data, w, h, lm, m) {
  const strip = (o) => o && Object.fromEntries(Object.entries(o).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 1000) / 1000 : v]));
  return { eyes: strip(eyeTilt(lm, w, h)), circles: strip(darkCircles(data, w, h, lm, m)), texture: strip(skinTexture(data, w, h, lm, m)), symmetry: strip(symmetry(lm, w, h, m)) };
}

/* ---------- The stylist's spoken review ---------- */
const list = (a) => (a.length <= 1 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a[a.length - 1]}`);
const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
const cap1 = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const STYLIST_NAME = 'Alex';

export function stylistScript(R, p) {
  const o = p.obs || null;
  const S = [];
  const add = (id, title, lines) => lines.length && S.push({ id, title, lines });
  const V = verdict(R, p);
  add('intro', 'Hello', [`Hi, I'm ${STYLIST_NAME}, your personal stylist.`, V.occasionLabel ? `You told me you are styling for ${V.occasionLabel.toLowerCase()}. Let me tell you honestly how you look, and how I would style you.` : 'Let me tell you honestly how you look, and how I would style you.']);
  add('verdict', 'How you look', [`First impression: ${V.headline.replace(/\.$/, '')}.`, `What is working: ${list(V.strengths)}.`, `What I would work on first: ${V.priorities.map((x, i) => `${['One', 'Two', 'Three'][i]}, ${x.charAt(0).toLowerCase() + x.slice(1)}`).join('. ')}.`, V.occasionLine, `The best version of you is ${V.best}.`].filter(Boolean));

  const jaw = { strong: 'Your jawline is strong, which is a real asset. We will show it off.', soft: 'Your jawline is on the softer side, which gives you flexibility. A beard or the right cut can add structure if you want it.', medium: 'Your jawline is nicely defined without being harsh.' }[R.face.jawStrength];
  add('face', 'Your face', [`You have ${an(R.face.name.toLowerCase())} face. ${R.face.blurb}`, jaw]);

  if (o) {
    const eyes = [];
    if (o.eyes) {
      if (o.eyes.level === 'downturned') eyes.push('Now your eyes. They have a soft, gentle shape, which is a lovely, approachable feature.', 'If you want to lift the look, keep the outer ends of your brows neat and slightly raised, and try glasses with a strong top line or an upswept shape.');
      else if (o.eyes.level === 'upturned') eyes.push('Your eyes have a lifted outer corner, which gives you an alert, confident look. Keep your brows neat and do not flatten that lift.');
      else eyes.push('Your eyes sit nicely level, a balanced and friendly shape that suits almost any frame.');
    }
    if (o.circles) {
      if (o.circles.level === 'pronounced') eyes.push('There is some shadow under your eyes, which is very common. Lighting can make it look stronger, so retake your photo facing a window to double check.', 'Sleep, water and daily sunscreen help, and a light eye cream or a peach-toned concealer can soften it. If it is new, only on one side, or very persistent, a doctor can rule things out.');
      else if (o.circles.level === 'noticeable') eyes.push('There is a mild shadow under your eyes. Good sleep, water, sunscreen and a light eye cream will keep it in check.');
      else eyes.push('Under your eyes looks fresh, with little to no dark circles.');
    }
    add('eyes', 'Eyes', eyes);
    const skin = [];
    if (o.texture) {
      if (o.texture.level === 'textured') skin.push('Your skin shows a little texture in this photo, though cameras can exaggerate or hide it.', 'A simple routine goes a long way: gentle cleanser, moisturiser and sunscreen every day. For anything stronger, like retinol or exfoliating acids, ask a pharmacist or dermatologist first, especially if you are pregnant or have sensitive skin.');
      else if (o.texture.level === 'natural') skin.push('Your skin texture looks healthy and natural. Keep up daily sunscreen and moisturiser.');
      else skin.push('Your skin looks smooth and even. Phone cameras can soften skin a little, but the basics still apply: sunscreen daily and keep it moisturised.');
    }
    if (o.symmetry && o.symmetry.level !== 'balanced') skin.push(`Your ${o.symmetry.higher} brow sits a little higher than the other. Everyone has this. Shape your brows so they look level, and a side part can balance it.`);
    add('skin', 'Skin and balance', skin);
  } else add('eyes', 'Eyes and skin', ['I did not get a photo scan, so I cannot comment on your eyes or skin. Do a face scan and I will give you a proper review.']);

  const s = R.season;
  add('colour', 'Your colours', [`Your colour season is ${s.name}. ${s.blurb}`,...(s.info.tentative ? [`This one is a close call: you could also be ${list(s.info.alternatives)}. Check it in daylight and adjust your skin and hair colour if needed.`] : []), `Your best colours are ${list(s.best.slice(0, 4).map((c) => c.n.toLowerCase()))}.`, `${cap1(list(s.metals.map(low)))} jewellery will flatter you. Keep ${list(s.avoid.map((c) => c.n.toLowerCase()))} away from your face.`]);

  const h = R.hair[0], hair = [];
  if (h) hair.push(`For your hair, my top pick is ${low(h.do[0][0])}. ${h.do[0][1]}`, `Another good option is ${low(h.do[1][0])}.`, `One thing to avoid: ${low(h.avoid[0])}`);
  if (R.densityNote) hair.push(R.densityNote);
  add('hair', 'Hair', hair);

  if (R.beard) {
    if (R.beard.show) add('beard', 'Facial hair', [`For facial hair, my top pick is ${low(R.beard.do[0][0])}. ${R.beard.do[0][1]}`, R.beard.jawNote]);
    else add('beard', 'Facial hair', [R.beard.cleanShaven, R.beard.jawNote]);
  }

  const e = R.outfits[0], piece = (slot) => e.pieces.find((x) => x.slot === slot);
  add('outfit', 'Your look', [...(R.personality.known ? [`Your style is ${R.personality.primary.name.replace('The ', '').toLowerCase()}: ${R.personality.primary.tagline.toLowerCase()}`] : []),
    `For everyday, try ${low(piece('Top').item).replace(/^oxford/, 'Oxford')} in ${piece('Top').color.n.toLowerCase()}, with ${low(piece('Bottom').item)} in ${piece('Bottom').color.n.toLowerCase()}.`,
    `Frames to try: ${list(R.accessories.glasses.styles.map((g) => g.name.toLowerCase()))}.`, R.accessories.watch + '.']);
  add('close', 'The best version of you', ['That is the best version of you in a nutshell.', `Ask me what you would like to try, like ${p.presentation === 'women' ? 'shorter or longer hair' : 'a long beard or different hair'}, and I will tell you how it would work on your face.`]);
  return S;
}

// Answers to "what if I ..." questions, tailored to face shape, jaw and hair.
export function whatIf(kind, R, p) {
  const shape = R.face.shape, W = WHATIF[kind];
  if (!W) return [];
  const body = kind === 'hairLong' && p.presentation === 'men' && W.men ? W.men[shape] : W[shape];
  const lines = [W.intro(R.face.name.toLowerCase()), body];
  if (kind === 'beardFull' || kind === 'beardStubble' || kind === 'beardLong') {
    if (p.growth === 'patchy') lines.push('You mentioned patchy growth, so keep it short or grow it for four weeks before deciding.');
    if (R.face.jawStrength === 'strong') lines.push('With a strong jaw, keep it tight so it does not hide your best feature.');
    if (R.face.jawStrength === 'soft') lines.push('Your jaw is soft, so a beard will give you more definition. Keep the neckline sharp.');
  }
  if (kind === 'beardLong' && W.extra) lines.push(W.extra);
  if ((kind === 'hairShort' || kind === 'hairLong') && p.density && ['thinning', 'receding'].includes(p.density)) lines.push(kind === 'hairShort' ? 'Short also suits thinning hair. It looks thicker than length does.' : 'With thinning hair, length can make the thin areas more obvious. Keep it neat and well cut.');
  if (kind === 'hairLong' && p.texture === 'coily') lines.push('With coily hair, length shrinks, so plan for a shape that works at its natural length.');
  return lines;
}

/* ---------- Alex's verdict: how you look, honestly ---------- */
export function verdict(R, p) {
  const o = p.obs || {}, c = p.consult || {}, goals = c.goals || [];
  const strengths = [];
  if (R.face.jawStrength === 'strong') strengths.push('a strong, defined jawline');
  if (o.eyes) strengths.push({ upturned: 'lifted, alert eyes', neutral: 'balanced, level eyes', downturned: 'soft, approachable eyes' }[o.eyes.level]);
  if (o.texture && o.texture.level !== 'textured') strengths.push('healthy, even skin');
  if (o.symmetry && o.symmetry.level === 'balanced') strengths.push('well-balanced features');
  if (R.season.info.contrastLevel === 'high') strengths.push('striking natural contrast');
  strengths.push(FACE_STRENGTH[R.face.shape].charAt(0).toLowerCase() + FACE_STRENGTH[R.face.shape].slice(1));
  strengths.push(`${R.season.name} colouring that glows in the right shades`);
  const pri = {};
  const h = R.hair[0];
  if (h) pri.hair = `Move to ${low(h.do[0][0])}: ${low(h.do[0][1].replace(/\.$/, ''))}`;
  if (R.beard && R.beard.show) pri.beard = `Try ${low(R.beard.do[0][0])}: ${low(R.beard.do[0][1].replace(/\.$/, ''))}`;
  else if (R.beard) pri.beard = 'Keep the clean shave sharp, with a tidy neckline and well-groomed brows';
  pri.wardrobe = `Build your wardrobe around ${list(R.season.best.slice(0, 3).map((x) => x.n.toLowerCase()))}, and keep ${R.season.avoid[0].n.toLowerCase()} away from your face`;
  if (o.circles && o.circles.level !== 'minimal') pri.skin = 'Freshen the under-eye area with sleep, water, sunscreen and a light concealer';
  else if (o.texture && o.texture.level === 'textured') pri.skin = 'Start a simple daily skin routine: cleanser, moisturiser and sunscreen';
  else pri.skin = 'Protect your skin with daily sunscreen and moisturiser to keep it even';
  if (R.body) pri.fit = `Get the fit right for your ${R.body.name.toLowerCase()} shape: ${low(R.body.do[0])}`;
  const order = [];
  const goalMap = { hair: ['hair'], beard: ['beard'], skin: ['skin'], wardrobe: ['wardrobe', 'fit'], confidence: ['hair', 'wardrobe', 'beard'] };
  for (const g of goals) for (const k of goalMap[g] || []) if (pri[k] && !order.includes(k)) order.push(k);
  for (const k of ['hair', 'beard', 'wardrobe', 'skin', 'fit']) if (pri[k] && !order.includes(k)) order.push(k);
  const occ = OCCASIONS.find((x) => x[0] === c.occasion);
  const occasionLine = { everyday: 'For everyday life, simple pieces in your palette colours will do most of the work.', work: 'For work, polish matters most: a sharp cut, clean grooming and well-fitted tailoring in your deeper colours.', events: 'For events, lean on your deepest colours and one standout piece, with grooming at its best.', dating: 'For dates and nights out, confidence and fit beat trends: your best colour near your face, and one detail that is yours.', refresh: 'For a full image refresh, start with hair and colour, then fit, then accessories.' }[c.occasion] || '';
  const best = `${h ? low(h.do[0][0]) : 'a clean, confident look'}${R.beard && R.beard.show ? `, ${low(R.beard.do[0][0])}` : ''}, ${R.season.best[0].n.toLowerCase()} next to your face and ${R.accessories.metals[0].toLowerCase()} accents`;
  return {
    headline: R.personality.known ? `${cap(an(R.face.name.toLowerCase()))} face, ${R.season.name} colouring, and a ${R.personality.primary.name.replace('The ', '').toLowerCase()} spirit.` : `${cap(an(R.face.name.toLowerCase()))} face with ${R.season.name} colouring.`,
    strengths: strengths.slice(0, 3), priorities: order.slice(0, 3).map((k) => pri[k]),
    best, occasionLine, occasionLabel: occ ? occ[1] : '',
    budgetAdvice: BUDGET_ADVICE[c.budget] || '',
  };
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/* ---------- Realistic preview (Google image AI): prompt and response handling ---------- */
export const PREVIEW_KINDS = { beardLong: 'Long beard', beardFull: 'Fuller beard', beardStubble: 'Stubble', cleanShaven: 'Clean-shaven', hairShort: 'Short hair', hairLong: 'Longer hair', hairColour: 'Hair colour for you', topColour: 'Top in your colour', custom: 'My own idea' };
export function previewKinds(p) { return Object.keys(PREVIEW_KINDS).filter((k) => p.presentation !== 'women' || !(k.startsWith('beard') || k === 'cleanShaven')); }
export function previewPrompt(kind, R, p, custom = '') {
  const hair = (HAIR_COLORS.find((x) => x.id === (p.colors && p.colors.hair)) || { name: 'natural' }).name.toLowerCase();
  const shape = R.face.name.toLowerCase();
  const top = R.outfits[0].pieces[0];
  const hairSeason = { spring: 'warm golden brown', summer: 'soft ash brown', autumn: 'rich chestnut brown', winter: 'deep cool espresso brown' }[R.season.family];
  const change = {
    beardLong: `Give the person a long, full, well-groomed beard with a tapered shape and a clean neckline, in a colour that matches their ${hair} hair. Keep it natural, with realistic hair texture.`,
    beardFull: `Give the person a fuller, neatly shaped beard of medium length, in a colour that matches their ${hair} hair.`,
    beardStubble: 'Give the person a short, even, heavy-stubble beard, realistic and natural.',
    cleanShaven: 'Make the person clean-shaven, with smooth natural skin.',
    hairShort: `Give the person a short, neat, modern haircut that suits ${an(shape)} face, in the same hair colour.`,
    hairLong: `Give the person longer hair at a natural length that suits ${an(shape)} face, in the same hair colour, with realistic texture.`,
    hairColour: `Change only the hair colour to ${hairSeason}, keeping the same haircut and texture.`,
    topColour: `Dress the person in a well-fitted ${low(top.item)} in ${top.color.n.toLowerCase()} (${top.color.h}), with the neckline clearly visible. Keep the head, face and background unchanged.`,
    custom: String(custom || '').replace(/[\r\n]+/g, ' ').slice(0, 200),
  }[kind];
  if (!change) return '';
  return `Edit this photograph of a real person. Keep it the SAME person: identical face shape, facial features, skin tone, skin texture, eye colour, expression, head pose, lighting, camera angle and background. Change ONLY this: ${change} The result must be a natural, photorealistic photograph, not a drawing, filter or cartoon.`;
}
export function geminiRequest(prompt, base64Jpeg) {
  return { contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: 'image/jpeg', data: base64Jpeg } }] }], generationConfig: { responseModalities: ['TEXT', 'IMAGE'] } };
}
export function parseGeminiImage(j) {
  if (!j || typeof j !== 'object') return { error: 'Google sent an empty reply. Please try again.' };
  if (j.error) return { error: j.error.message || 'The request failed.', code: j.error.code };
  if (j.promptFeedback && j.promptFeedback.blockReason) return { error: `Google blocked this request (${j.promptFeedback.blockReason}). Try a different photo or wording.` };
  const cand = (j.candidates || [])[0] || {};
  const parts = (cand.content && cand.content.parts) || [];
  const img = parts.find((x) => x.inlineData || x.inline_data);
  if (img) { const d = img.inlineData || img.inline_data; return { mime: d.mimeType || d.mime_type || 'image/png', data: d.data }; }
  const text = parts.map((x) => x.text).filter(Boolean).join(' ');
  return { error: text ? `Google replied with words instead of a picture: "${text.slice(0, 160)}"` : `No picture came back${cand.finishReason ? ` (${cand.finishReason})` : ''}. Please try again.` };
}
export function geminiErrorMessage(status, apiMsg) {
  if (status === 400 && /api key|API_KEY/i.test(apiMsg || '')) return 'Google did not accept that key. Check you pasted it fully.';
  if (status === 400) return `Google could not process this request. ${apiMsg || ''}`.trim();
  if (status === 401 || status === 403) return 'Google rejected the key, or it is not allowed to make pictures. Check the key and that image generation is enabled for it.';
  if (status === 404) return 'That image model name was not found. Change the model name in the settings below.';
  if (status === 429) return 'You have reached the free limit for now. Wait a minute, or enable billing on your Google AI account.';
  if (status >= 500) return 'Google is busy right now. Please try again in a moment.';
  return `Something went wrong (code ${status}). ${apiMsg || ''}`.trim();
}
