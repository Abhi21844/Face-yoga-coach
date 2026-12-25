// Wardrobe: cataloguing (vision AI response handling), the daily outfit engine, fragrance, outfit-image prompts.
// Pure functions only, so it can be unit-tested in Node.
import { SEASONS } from './data.js';
import { hexToLab, labChroma, labHue, scoreColor } from './logic.js';

export const CATS = { top: 'Tops', bottom: 'Bottoms', onepiece: 'Dresses and one-pieces', outer: 'Jackets and coats', shoes: 'Shoes', belt: 'Belts', accessory: 'Accessories' };
export const W_OCC = ['casual', 'work', 'formal', 'ethnic', 'party', 'date', 'sport', 'travel'];
export const MOODS = [['casual', 'Casual'], ['work', 'Work'], ['formal', 'Formal'], ['ethnic', 'Ethnic'], ['party', 'Party'], ['date', 'Date'], ['sport', 'Active']];
const TARGET = { casual: 2, work: 3, formal: 5, ethnic: 3, party: 4, date: 3, sport: 1, travel: 2 };
export const PATTERNS = ['solid', 'striped', 'checked', 'printed', 'textured', 'embroidered'];

/* ---------- Cataloguing with a vision model (Gemini) ---------- */
export const WARDROBE_SCHEMA = {
  type: 'ARRAY',
  items: {
    type: 'OBJECT',
    properties: {
      photo: { type: 'INTEGER' }, category: { type: 'STRING', enum: Object.keys(CATS) }, name: { type: 'STRING' },
      color_name: { type: 'STRING' }, color_hex: { type: 'STRING' }, pattern: { type: 'STRING', enum: PATTERNS },
      formality: { type: 'INTEGER' }, occasions: { type: 'ARRAY', items: { type: 'STRING', enum: W_OCC } }, warmth: { type: 'INTEGER' },
      box: { type: 'ARRAY', items: { type: 'INTEGER' } },
    },
    required: ['photo', 'category', 'name', 'color_name', 'color_hex', 'formality', 'occasions'],
  },
};
export function wardrobePrompt() {
  return 'You are a fashion stylist cataloguing a wardrobe. Each image (numbered from 0 in the order given) shows one or more clothing items, shoes, belts or accessories. List EVERY distinct wearable item. For each give: photo (the image number), category, a short name such as "navy slim-fit chinos", the colour name, color_hex (the main colour of the item itself as #rrggbb, not the background), pattern, formality from 1 (very casual) to 5 (black-tie), the occasions it suits (casual, work, formal, ethnic for traditional Indian wear such as kurta, sherwani, saree, lehenga, salwar or churidar, party, date, sport, travel), warmth from 1 (light) to 3 (warm), and box = [ymin, xmin, ymax, xmax] of the item inside the image on a 0 to 1000 scale. Ignore people, hangers and background objects.';
}
export function wardrobeRequest(base64Images) {
  return {
    contents: [{ parts: [{ text: wardrobePrompt() }, ...base64Images.map((data) => ({ inlineData: { mimeType: 'image/jpeg', data } }))] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: WARDROBE_SCHEMA },
  };
}
const HEX = /^#?([0-9a-f]{6})$/i;
export function normaliseHex(v) { const m = HEX.exec(String(v || '').trim()); return m ? `#${m[1].toLowerCase()}` : null; }
export function parseWardrobe(j, nPhotos) {
  if (!j || typeof j !== 'object') return { items: [], error: 'Google sent an empty reply. Please try again.' };
  if (j.error) return { items: [], error: j.error.message || 'The request failed.' };
  if (j.promptFeedback && j.promptFeedback.blockReason) return { items: [], error: `Google blocked this request (${j.promptFeedback.blockReason}). Try different photos.` };
  const parts = ((((j.candidates || [])[0] || {}).content || {}).parts) || [];
  let text = parts.map((x) => x.text).filter(Boolean).join('').trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim();
  let arr;
  try { arr = JSON.parse(text); } catch { return { items: [], error: 'Could not read the answer. Please try again.' }; }
  if (!Array.isArray(arr)) arr = arr && Array.isArray(arr.items) ? arr.items : [];
  const items = [];
  for (const r of arr) {
    if (!r || !CATS[r.category]) continue;
    const photo = Number.isInteger(r.photo) && r.photo >= 0 && r.photo < nPhotos ? r.photo : 0;
    let box = Array.isArray(r.box) && r.box.length === 4 ? r.box.map((n) => Math.max(0, Math.min(1000, Math.round(Number(n))))) : null;
    if (box && (box.some(Number.isNaN) || box[2] - box[0] < 30 || box[3] - box[1] < 30)) box = null;
    items.push({
      photo, cat: r.category, name: String(r.name || CATS[r.category]).slice(0, 60), colorName: String(r.color_name || '').slice(0, 30),
      hex: normaliseHex(r.color_hex), pattern: PATTERNS.includes(r.pattern) ? r.pattern : 'solid',
      formality: Math.max(1, Math.min(5, Math.round(Number(r.formality)) || 2)),
      occasions: (Array.isArray(r.occasions) ? r.occasions : []).filter((o) => W_OCC.includes(o)),
      warmth: Math.max(1, Math.min(3, Math.round(Number(r.warmth)) || 2)), box,
    });
  }
  return { items, error: items.length ? null : 'No clothes were recognised. Try a clearer photo with the item laid flat or on a hanger.' };
}

// Without a key: sensible defaults from one tap of category and style.
export function defaultsFor(cat, styles) {
  const f = { casual: 2, work: 3, formal: 5, ethnic: 3, party: 4 };
  const formality = styles.length ? Math.round(styles.map((s) => f[s] || 2).reduce((a, b) => a + b, 0) / styles.length) : 2;
  return { formality, occasions: styles.length ? styles : ['casual'], warmth: cat === 'outer' ? 3 : 2, pattern: 'solid' };
}

/* ---------- Colour families (for pairing) ---------- */
export function colorFamily(hex) {
  if (!hex) return 'grey';
  const lab = hexToLab(hex), C = labChroma(lab), h = labHue(lab), L = lab.L;
  if (C < 9) return L > 88 ? 'white' : L < 22 ? 'black' : L < 45 ? 'charcoal' : 'grey';
  if (h >= 245 && h <= 315) return L < 36 ? 'navy' : L < 62 && C < 32 ? 'denim' : (h > 290 ? 'purple' : 'blue');
  if (h >= 12 && h < 85) {
    if (h < 30 || (h < 50 && C >= 45)) return 'red';
    if (L < 45) return 'brown';
    if (L >= 62 && C < 32) return 'beige';
    if (C < 45 && L < 62) return 'brown';
    return h >= 75 ? 'yellow' : 'orange';
  }
  if (h >= 85 && h < 125) return L < 55 && C < 45 ? 'olive' : (L > 62 && C < 32 ? 'beige' : 'yellow');
  if (h >= 125 && h < 175) return 'green';
  if (h >= 175 && h < 245) return 'teal';
  if (h >= 315 || h < 12) return C > 35 || L > 60 ? 'pink' : 'purple';
  return 'red';
}
const NEUTRAL = new Set(['black', 'charcoal', 'grey', 'white', 'navy', 'denim', 'brown', 'beige', 'olive']);
export const isNeutral = (hex) => NEUTRAL.has(colorFamily(hex));
export function leatherFamily(hex) {
  const f = colorFamily(hex);
  return f === 'black' || f === 'charcoal' ? 'black' : ['brown', 'beige', 'orange'].includes(f) ? 'brown' : f;
}
export function harmony(a, b) {
  if (!a || !b) return 0;
  const fa = colorFamily(a), fb = colorFamily(b), na = NEUTRAL.has(fa), nb = NEUTRAL.has(fb);
  if (na && nb) return (fa === fb ? 0.4 : (fa === 'black' && fb === 'navy') || (fa === 'navy' && fb === 'black') ? -0.2 : 1);
  if (na || nb) return 1.2;
  if (fa === fb) return 0.6;
  const d = Math.abs(((labHue(hexToLab(a)) - labHue(hexToLab(b)) + 540) % 360) - 180);
  const diff = 180 - d; // 0..180
  return diff < 45 ? 1 : diff > 150 ? 0.8 : -1;
}

/* ---------- Fragrance ---------- */
export const FRAGRANCE = {
  casual: { fresh: 'Fresh and easy: citrus, green tea or an aquatic scent', warm: 'Light woods with bergamot', strength: 'light to moderate' },
  work: { fresh: 'Clean and confident: soft woods, light musk, a touch of citrus', warm: 'Smooth amber with cedar', strength: 'moderate; keep it close to the skin' },
  formal: { fresh: 'Refined: sandalwood, iris or a polished woody-amber', warm: 'Rich leather, cedar and amber', strength: 'moderate' },
  ethnic: { fresh: 'Traditional and warm: sandalwood, rose or a light attar (kewda, khus or mogra)', warm: 'Oud, amber or musk attar', strength: 'light; attars are strong, so dab a little' },
  party: { fresh: 'Bold and spicy: warm spice, vanilla and amber, or a dark woody scent', warm: 'Oud, tobacco and vanilla', strength: 'moderate to strong' },
  date: { fresh: 'Warm and inviting: vanilla, soft musk, a hint of florals or sandalwood', warm: 'Amber, vanilla and musk', strength: 'moderate' },
  sport: { fresh: 'Very light: a fresh citrus cologne, or skip it', warm: 'Skip it, or a light citrus', strength: 'very light' },
  travel: { fresh: 'Light and fresh: citrus, mint or aquatic notes', warm: 'Soft woods and musk', strength: 'light' },
};
export function fragranceFor(mood, hot) {
  const f = FRAGRANCE[mood] || FRAGRANCE.casual;
  return { note: hot ? f.fresh : f.warm, strength: f.strength, tip: 'Apply to pulse points (wrists and neck) after dressing, and do not rub.' };
}

/* ---------- The daily outfit engine ---------- */
export function defaultMood(date = new Date()) { const d = date.getDay(); return d === 0 || d === 6 ? 'casual' : 'work'; }
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 1000) / 1000; };
const TONE = { great: 2, good: 1, ok: 0, bad: -2 };
const up = (t) => String(t).charAt(0).toUpperCase() + String(t).slice(1);

function itemScore(it, mood, season, nearFace) {
  const occ = it.occasions.includes(mood) ? 3 : 0;
  const form = Math.max(-2, 2 - Math.abs(it.formality - TARGET[mood]));
  let col = 0;
  if (nearFace && season && it.hex) col = TONE[scoreColor(it.hex, season).tone] ?? 0;
  return occ + form + col;
}
const strict = (mood) => mood === 'ethnic' || mood === 'sport';
const fits = (it, mood) => !strict(mood) || it.occasions.includes(mood);

export function suggestOutfits(items, { mood = 'casual', season = null, history = [], dateKey = '', n = 3, hot = false } = {}) {
  const by = (c) => items.filter((i) => i.cat === c);
  const recent = new Set(history.slice(-3).flatMap((h) => h.ids));
  const s = (it, nf) => itemScore(it, mood, season, nf) - (recent.has(it.id) ? 2 : 0);
  const tops = by('top').filter((i) => fits(i, mood)), bottoms = by('bottom').filter((i) => mood === 'ethnic' || fits(i, mood)), ones = by('onepiece').filter((i) => fits(i, mood));
  const missing = [];
  const bases = [];
  const rank = (arr, nf) => arr.map((it) => ({ it, sc: s(it, nf) })).sort((a, b) => b.sc - a.sc).slice(0, 6);
  for (const t of rank(tops, true)) for (const b of rank(bottoms, false)) {
    const pat = t.it.pattern !== 'solid' && b.it.pattern !== 'solid' ? -1.5 : 0;
    bases.push({ parts: { top: t.it, bottom: b.it }, score: t.sc + b.sc + harmony(t.it.hex, b.it.hex) + pat });
  }
  for (const o of rank(ones, true)) bases.push({ parts: { onepiece: o.it }, score: o.sc + 1 });
  if (!bases.length) {
    if (!by('top').length && !by('onepiece').length) missing.push('Add a few tops so Alex can build outfits.');
    else if (strict(mood)) missing.push(mood === 'ethnic' ? 'Add traditional wear (a kurta, sherwani, saree or similar) to get ethnic outfits.' : 'Add active wear to get sport outfits.');
    else missing.push('Add a top and a bottom (trousers, jeans or a skirt) so Alex can build outfits.');
    return { outfits: [], missing };
  }
  bases.sort((a, b) => b.score - a.score);
  const out = [];
  for (const base of bases.slice(0, 14)) {
    const p = { ...base.parts }; let score = base.score; const why = [];
    const lower = p.bottom || null;
    const face = p.top || p.onepiece;
    // shoes
    const sh = by('shoes').map((x) => ({ it: x, sc: Math.max(-2, 2 - Math.abs(x.formality - TARGET[mood])) * 1.5 + (x.occasions.includes(mood) ? 2 : 0) + harmony(x.hex, (lower || face).hex) * 0.7 - (recent.has(x.id) ? 2 : 0) })).sort((a, b) => b.sc - a.sc)[0];
    if (sh) { p.shoes = sh.it; score += sh.sc; }
    // belt: only with a bottom, and not for sport
    if (lower && mood !== 'sport') {
      const bl = by('belt').map((x) => ({ it: x, sc: (p.shoes ? (leatherFamily(x.hex) === leatherFamily(p.shoes.hex) ? 2.5 : -2) : 0) + (x.occasions.includes(mood) ? 1 : 0) + Math.max(-1, 1 - Math.abs(x.formality - TARGET[mood]) * 0.5) })).sort((a, b) => b.sc - a.sc)[0];
      if (bl && bl.sc > 0) { p.belt = bl.it; score += bl.sc; if (p.shoes && leatherFamily(bl.it.hex) === leatherFamily(p.shoes.hex)) why.push(`The ${bl.it.colorName.toLowerCase() || 'belt'} belt matches your shoes.`); }
    }
    // outer layer for smart moods or cooler wear
    if (mood !== 'sport' && (['work', 'formal', 'party', 'date'].includes(mood) || !hot)) {
      const ou = by('outer').map((x) => ({ it: x, sc: s(x, true) * 0.6 + harmony(x.hex, (lower || face).hex) * 0.5 - (hot ? 2 : 0) })).sort((a, b) => b.sc - a.sc)[0];
      if (ou && ou.sc > 1.2) { p.outer = ou.it; score += ou.sc * 0.6; }
    }
    // accessory (watch, scarf, etc.)
    const ac = by('accessory').filter((x) => x.occasions.includes(mood) || x.formality >= TARGET[mood] - 1).sort((a, b) => Math.abs(a.formality - TARGET[mood]) - Math.abs(b.formality - TARGET[mood]))[0];
    if (ac) { p.accessory = ac; score += 0.5; }
    // reasons
    if (face && season && face.hex) { const t = scoreColor(face.hex, season); if (t.tone === 'great' || t.tone === 'good') why.unshift(`${up(face.name)} is one of your best colours near your face.`); }
    if (p.top && p.bottom && harmony(p.top.hex, p.bottom.hex) >= 1) why.push(`${up(p.top.colorName || 'The top')} with ${(p.bottom.colorName || 'the bottom').toLowerCase()} is a balanced pairing.`);
    if (p.shoes && (p.shoes.occasions.includes(mood))) why.push(`${up(p.shoes.name)} suit a ${mood} day.`);
    if (!why.length) why.push(`A ${mood} look built from your own clothes.`);
    score += hash(`${dateKey}|${mood}|${Object.values(p).map((x) => x.id).join(',')}`) * 0.8;
    out.push({ parts: p, score, why });
  }
  out.sort((a, b) => b.score - a.score);
  const picked = [], seen = new Set();
  for (const o of out) { const key = (o.parts.top || o.parts.onepiece).id; if (seen.has(key) && picked.length < Math.min(n, 3) && out.length > n) continue; seen.add(key); picked.push(o); if (picked.length >= n) break; }
  const best = picked[0];
  if (best) {
    const rec = season && SEASONS[season] ? SEASONS[season] : null;
    if (!best.parts.shoes) missing.push(`Add shoes for ${mood} days${mood === 'formal' || mood === 'work' ? ' (leather shoes in black or brown)' : ''}.`);
    if (best.parts.bottom && !best.parts.belt && mood !== 'sport') missing.push(`A leather belt${best.parts.shoes ? ` in ${leatherFamily(best.parts.shoes.hex) === 'black' ? 'black' : 'brown'} to match your shoes` : ''} would complete this.`);
    if (!best.parts.outer && ['work', 'formal'].includes(mood)) missing.push('A blazer or jacket would sharpen this look.');
    if (rec && !(tops.length > 1)) missing.push(`More tops in your best colours (${rec.best.slice(0, 3).map((c) => c.n.toLowerCase()).join(', ')}) would give you more choice.`);
  }
  return { outfits: picked, missing };
}

/* ---------- Realistic image of the outfit on the person ---------- */
export const PIECE_ORDER = ['top', 'bottom', 'onepiece', 'outer', 'shoes', 'belt', 'accessory'];
export function outfitPieces(outfit) { return PIECE_ORDER.filter((k) => outfit.parts[k]).map((k) => ({ slot: k, item: outfit.parts[k] })); }
export function outfitImagePrompt(outfit, mood) {
  const pcs = outfitPieces(outfit);
  const list = pcs.map((p, i) => `image ${i + 2}: ${p.slot === 'onepiece' ? 'the outfit' : p.slot} - ${p.item.name}`).join('; ');
  const scene = { casual: 'a relaxed city street in soft daylight', work: 'a modern office lobby with natural light', formal: 'an elegant interior, soft warm light', ethnic: 'a tasteful traditional-meets-modern setting with warm light', party: 'a stylish evening venue with warm ambient light', date: 'a cosy upscale cafe at golden hour', sport: 'an outdoor park in morning light', travel: 'a scenic travel location in daylight' }[mood] || 'a clean neutral background';
  return `Image 1 is a photo of a real person. The other images show clothing items they own (${list}). Create ONE photorealistic, full-length lifestyle fashion photograph of THE SAME PERSON from image 1, standing naturally like in a professional influencer photo, 3:4 portrait framing, wearing exactly these items with their real colours, cut and details. Keep the person's face, skin tone, hair and body proportions identical to image 1. Setting: ${scene}. Natural lighting, sharp focus, realistic fabric and shadows. It must look like a real photograph, not a drawing, collage or filter.`;
}
export function outfitImageRequest(selfieB64, pieceB64s, prompt) {
  return {
    contents: [{ parts: [{ text: prompt }, { inlineData: { mimeType: 'image/jpeg', data: selfieB64 } }, ...pieceB64s.map((data) => ({ inlineData: { mimeType: 'image/jpeg', data } }))] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
  };
}
