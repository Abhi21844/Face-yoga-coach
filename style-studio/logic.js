// Pure logic for Style Studio: face geometry, colour science, stylist rules.
// No DOM access, so it can be unit-tested in Node.
import {
  HAIR, HAIR_TEXTURE, HAIR_DENSITY, HAIR_COLOR_BY_FAMILY, BEARD, BEARD_JAW, BEARD_GROWTH,
  GLASSES, GLASSES_STYLES, HATS, EARRINGS, SEASONS, HAIR_COLORS, EYE_COLORS,
  ARCHETYPES, QUIZ, BODY_TYPES, BUILD, HEIGHT_NOTES, PROPORTION_NOTES, FACE_SHAPES,
} from './data.js';

/* ---------- Face landmarks (MediaPipe Face Landmarker, 478 points) ---------- */
export const LM = {
  top: 10, chin: 152, cheekA: 234, cheekB: 454, gonA: 58, gonB: 288, templeA: 21, templeB: 251,
  chinA: 172, chinB: 397, nose: 1, eyeOuterA: 33, eyeOuterB: 263, eyeInnerA: 133, eyeInnerB: 362,
  skinA: 205, skinB: 425, forehead: 151, irisA: 468, irisB: 473, irisEdgeA: 469, irisEdgeB: 474,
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
  const h = labHue(lab);
  if (h < UNDERTONE_T.cool) return 'cool';
  if (h > UNDERTONE_T.warm) return 'warm';
  return 'neutral';
}

/* ---------- Season (12-season colour analysis) ---------- */
const SEASON_TABLE = {
  warm: { 'light/bright': 'Bright Spring', 'light/clear': 'Light Spring', 'light/soft': 'Light Spring', 'medium/bright': 'Bright Spring', 'medium/clear': 'True Spring', 'medium/soft': 'Soft Autumn', 'deep/bright': 'Deep Autumn', 'deep/clear': 'Deep Autumn', 'deep/soft': 'True Autumn' },
  cool: { 'light/bright': 'Bright Winter', 'light/clear': 'Light Summer', 'light/soft': 'Light Summer', 'medium/bright': 'Bright Winter', 'medium/clear': 'True Winter', 'medium/soft': 'True Summer', 'deep/bright': 'Deep Winter', 'deep/clear': 'Deep Winter', 'deep/soft': 'Soft Summer' },
};
export function pickSeason({ skinLab, undertone, hairId, eyeId, depth: depthOverride }) {
  const hairHex = (HAIR_COLORS.find((x) => x.id === hairId) || HAIR_COLORS[2]).hex;
  const eyeHex = (EYE_COLORS.find((x) => x.id === eyeId) || EYE_COLORS[1]).hex;
  const hairL = hexToLab(hairHex).L, eyeL = hexToLab(eyeHex).L;
  const depthScore = 0.5 * skinLab.L + 0.35 * hairL + 0.15 * eyeL;
  const value = depthOverride || (depthScore >= 58 ? 'light' : depthScore <= 38 ? 'deep' : 'medium');
  const contrast = skinLab.L - hairL;
  const contrastLevel = contrast >= 45 ? 'high' : contrast >= 28 ? 'medium' : 'low';
  const chroma = labChroma(skinLab);
  const clarity = contrast >= 52 || chroma >= 32 ? 'bright' : contrast >= 38 || chroma >= 26 ? 'clear' : 'soft';
  // Neutral undertone: lean by hue + hair + eye warmth
  let temp = undertone;
  let lean = null;
  if (undertone === 'neutral') {
    const hairW = (HAIR_COLORS.find((x) => x.id === hairId) || {}).warm || 0;
    const eyeW = (EYE_COLORS.find((x) => x.id === eyeId) || {}).warm || 0;
    const score = (labHue(skinLab) - 55) / 5 + hairW * 0.6 + eyeW * 0.4;
    temp = score >= 0 ? 'warm' : 'cool';
    lean = temp;
  }
  const season = SEASON_TABLE[temp][`${value}/${clarity}`];
  return { season, temp, value, clarity, contrast, contrastLevel, lean, depthScore };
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
  return { primary: ranked[0][0], secondary: ranked[1][1] > 0 ? ranked[1][0] : null, score };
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
  const boldish = archKey === 'bold' || archKey === 'creative';
  const lowContrast = p.contrastLevel === 'low';
  const topEveryday = boldish ? vivid[0] : calm[Math.min(1, calm.length - 1)];
  const accent = vivid[Math.min(2, vivid.length - 1)];

  const work = {
    men:   { top: 'Crisp shirt with a spread collar', bottom: 'Tailored trousers or suit', layer: 'Tailored blazer or suit jacket', shoes: 'Leather derbies or loafers', extra: 'Tie or pocket square' },
    women: { top: 'Silk blouse or fine knit', bottom: 'Tailored trousers or a pencil skirt', layer: 'Structured blazer', shoes: 'Loafers or pointed flats', extra: 'Scarf or statement earrings' },
    mix:   { top: 'Crisp shirt or fine knit', bottom: 'Tailored trousers', layer: 'Structured blazer', shoes: 'Leather loafers', extra: 'Pocket square, scarf or tie' },
  }[set];
  const eve = {
    men:   { top: 'Fine-gauge knit or fitted dark shirt', bottom: 'Slim dark trousers', layer: 'Leather jacket or unstructured blazer', shoes: 'Chelsea boots', extra: 'A good watch' },
    women: { top: 'Silk cami or draped top', bottom: 'Satin skirt or tailored trousers (or a dress in one deep colour)', layer: 'Sharp blazer or leather jacket', shoes: 'Heels or ankle boots', extra: 'Statement jewellery' },
    mix:   { top: 'Fine knit or silk shirt', bottom: 'Slim dark trousers', layer: 'Sharp jacket', shoes: 'Boots', extra: 'Statement accessory' },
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
    metalNote: `${S.metals.join(' or ')} flatter your ${S.temp} undertone. Avoid ${warm ? 'cold, shiny silver' : 'yellow gold'} near your face.`,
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
  const hair = sets.map((s) => ({ set: s, ...HAIR[s][shape] }));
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
    personality: { primary: ARCHETYPES[q.primary], primaryKey: q.primary, secondary: q.secondary ? ARCHETYPES[q.secondary] : null, secondaryKey: q.secondary },
    body: body && { ...body, build: BUILD[p.build || 'average'], height: hClass && HEIGHT_NOTES[hClass], proportion: p.proportion && PROPORTION_NOTES[p.proportion.key] },
    bodyFallback: !body ? { build: BUILD[p.build || 'average'], height: hClass && HEIGHT_NOTES[hClass], proportion: p.proportion && PROPORTION_NOTES[p.proportion.key] } : null,
    outfits: buildOutfits(prof, seasonInfo.season, q.primary),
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
