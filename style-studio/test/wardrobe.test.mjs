import test from 'node:test';
import assert from 'node:assert/strict';
import * as W from '../wardrobe.js';

let id = 0;
const it = (cat, name, hex, colorName, formality, occasions, extra = {}) => ({ id: `i${++id}`, cat, name, hex, colorName, formality, occasions, pattern: 'solid', warmth: 2, ...extra });
const wardrobe = () => [
  it('top', 'white oxford shirt', '#f4f4f2', 'White', 4, ['work', 'formal']),
  it('top', 'navy polo', '#1f2f55', 'Navy', 2, ['casual', 'work']),
  it('top', 'olive t-shirt', '#6b6e3c', 'Olive', 1, ['casual', 'sport', 'travel']),
  it('top', 'cream kurta', '#efe3c8', 'Cream', 3, ['ethnic', 'party']),
  it('top', 'maroon silk kurta', '#6e1f2b', 'Maroon', 4, ['ethnic', 'formal', 'party']),
  it('bottom', 'charcoal trousers', '#383b40', 'Charcoal', 4, ['work', 'formal']),
  it('bottom', 'blue jeans', '#35507a', 'Blue', 2, ['casual', 'travel', 'date']),
  it('bottom', 'white churidar', '#f2f0ea', 'White', 3, ['ethnic', 'formal']),
  it('bottom', 'black track pants', '#18181a', 'Black', 1, ['sport']),
  it('outer', 'navy blazer', '#1b2748', 'Navy', 4, ['work', 'formal', 'party', 'date']),
  it('shoes', 'black leather oxfords', '#141414', 'Black', 5, ['formal', 'work']),
  it('shoes', 'tan leather loafers', '#a06a3c', 'Tan', 3, ['work', 'date', 'casual', 'ethnic']),
  it('shoes', 'white sneakers', '#f4f4f4', 'White', 1, ['casual', 'travel', 'sport']),
  it('belt', 'black leather belt', '#101010', 'Black', 4, ['formal', 'work']),
  it('belt', 'brown leather belt', '#6a4326', 'Brown', 3, ['casual', 'work', 'date']),
  it('accessory', 'silver watch', '#c0c4cc', 'Silver', 4, ['work', 'formal']),
];
const ids = (o) => Object.values(o.parts).map((x) => x.id);

test('colour families and harmony', () => {
  const fam = (h) => W.colorFamily(h);
  assert.equal(fam('#101010'), 'black'); assert.equal(fam('#f4f4f2'), 'white'); assert.equal(fam('#1f2f55'), 'navy');
  assert.equal(fam('#6a4326'), 'brown'); assert.equal(fam('#efe3c8'), 'beige'); assert.equal(fam('#c0392b'), 'red');
  assert.ok(['green', 'olive'].includes(fam('#2e8b57'))); assert.equal(fam('#808080'), 'grey');
  assert.equal(W.leatherFamily('#141414'), 'black'); assert.equal(W.leatherFamily('#a06a3c'), 'brown');
  assert.ok(W.harmony('#101010', '#c0392b') >= 1); // neutral + colour works
  assert.ok(W.harmony('#c0392b', '#2e8b57') < 0 || W.harmony('#c0392b', '#2e8b57') <= 0.8); // clashing colours are not rewarded
  assert.ok(W.harmony('#c0392b', '#c0392b') < W.harmony('#c0392b', '#f4f4f2'));
});

test('every mood yields sensible outfits from a full wardrobe', () => {
  for (const [mood] of W.MOODS) {
    const r = W.suggestOutfits(wardrobe(), { mood, season: 'True Autumn', dateKey: '2026-12-25' });
    assert.ok(r.outfits.length >= 1, mood);
    for (const o of r.outfits) {
      assert.ok(o.parts.top || o.parts.onepiece, mood);
      assert.ok(o.why.length >= 1 && o.why.every((w) => w && !/undefined/.test(w)), mood);
    }
  }
});

test('ethnic and sport moods only use matching pieces', () => {
  const eth = W.suggestOutfits(wardrobe(), { mood: 'ethnic', season: 'True Autumn', dateKey: 'a' }).outfits[0];
  assert.ok(eth.parts.top.occasions.includes('ethnic')); assert.ok(eth.parts.bottom.occasions.includes('ethnic'));
  assert.notEqual(eth.parts.shoes.name, 'white sneakers');
  const sport = W.suggestOutfits(wardrobe(), { mood: 'sport', dateKey: 'a' }).outfits[0];
  assert.ok(sport.parts.top.occasions.includes('sport')); assert.equal(sport.parts.bottom.name, 'black track pants'); assert.ok(!sport.parts.belt);
});

test('formal look: smart shoes, matching belt, blazer, no sneakers', () => {
  const o = W.suggestOutfits(wardrobe(), { mood: 'formal', season: 'Deep Winter', dateKey: 'x' }).outfits[0];
  assert.equal(o.parts.shoes.name, 'black leather oxfords');
  assert.equal(o.parts.belt.name, 'black leather belt');
  assert.ok(o.parts.outer && /blazer/.test(o.parts.outer.name));
  assert.ok(o.why.some((w) => /belt matches your shoes/i.test(w)));
});

test('belt always matches shoes when both are leather', () => {
  for (const day of ['1', '2', '3', '4', '5', '6']) for (const mood of ['work', 'casual', 'date']) {
    const o = W.suggestOutfits(wardrobe(), { mood, dateKey: day }).outfits[0];
    if (o.parts.belt && o.parts.shoes && o.parts.shoes.name !== 'white sneakers') assert.equal(W.leatherFamily(o.parts.belt.hex), W.leatherFamily(o.parts.shoes.hex), `${mood}/${day}`);
  }
});

test('deterministic for a day, varies across days, avoids what was worn lately', () => {
  const w = wardrobe();
  const a = W.suggestOutfits(w, { mood: 'casual', dateKey: '2026-12-25' }), b = W.suggestOutfits(w, { mood: 'casual', dateKey: '2026-12-25' });
  assert.deepEqual(a.outfits.map(ids), b.outfits.map(ids));
  const top = a.outfits[0].parts.top.id;
  const c = W.suggestOutfits(w, { mood: 'casual', dateKey: '2026-12-26', history: [{ date: '2026-12-25', ids: ids(a.outfits[0]) }] });
  assert.notEqual(c.outfits[0].parts.top.id, top, 'yesterday\'s top is not repeated');
  const variety = new Set(['1', '2', '3', '4', '5', '6', '7', '8'].map((d) => ids(W.suggestOutfits(w, { mood: 'work', dateKey: d }).outfits[0]).join()));
  assert.ok(variety.size >= 2, 'different days give some variety');
});

test('missing pieces produce shopping hints, not crashes', () => {
  const only = [it('top', 'white tee', '#f4f4f4', 'White', 1, ['casual']), it('bottom', 'blue jeans', '#35507a', 'Blue', 2, ['casual'])];
  const r = W.suggestOutfits(only, { mood: 'work', season: 'True Summer', dateKey: 'z' });
  assert.equal(r.outfits.length, 1);
  assert.ok(r.missing.some((m) => /shoes/i.test(m))); assert.ok(r.missing.some((m) => /blazer|jacket/i.test(m)));
  const none = W.suggestOutfits([], { mood: 'casual' });
  assert.deepEqual(none.outfits, []); assert.ok(none.missing.length);
  const noEthnic = W.suggestOutfits(only, { mood: 'ethnic' });
  assert.deepEqual(noEthnic.outfits, []); assert.match(noEthnic.missing[0], /traditional wear/);
});

test('a kurta works with plain trousers when there is no matching churidar', () => {
  const w = [it('top', 'maroon kurta', '#6e1f2b', 'Maroon', 4, ['ethnic']), it('bottom', 'charcoal trousers', '#383b40', 'Charcoal', 4, ['work', 'formal']), it('shoes', 'black leather shoes', '#141414', 'Black', 5, ['formal', 'work'])];
  const r = W.suggestOutfits(w, { mood: 'ethnic', season: 'Deep Autumn', dateKey: 'k' });
  assert.equal(r.outfits.length, 1); assert.equal(r.outfits[0].parts.bottom.name, 'charcoal trousers'); assert.ok(r.outfits[0].parts.shoes);
});

test('one-pieces and patterned clashes', () => {
  const w = [it('onepiece', 'emerald saree', '#0f7d5a', 'Emerald', 4, ['ethnic', 'party', 'formal']), it('shoes', 'gold sandals', '#c9a24b', 'Gold', 3, ['ethnic', 'party'])];
  const r = W.suggestOutfits(w, { mood: 'ethnic', season: 'Deep Winter', dateKey: 'q' });
  assert.equal(r.outfits[0].parts.onepiece.name, 'emerald saree'); assert.ok(!r.outfits[0].parts.bottom); assert.ok(!r.outfits[0].parts.belt);
  const two = [it('top', 'striped shirt', '#ffffff', 'White', 3, ['work'], { pattern: 'striped' }), it('top', 'plain shirt', '#ffffff', 'White', 3, ['work']), it('bottom', 'checked trousers', '#444444', 'Grey', 3, ['work'], { pattern: 'checked' })];
  const o = W.suggestOutfits(two, { mood: 'work', dateKey: 'q' }).outfits[0];
  assert.equal(o.parts.top.name, 'plain shirt', 'does not stack two patterns');
});

test('colour fit near the face influences the choice', () => {
  const w = [it('top', 'orange tee', '#f28a1d', 'Orange', 2, ['casual']), it('top', 'royal blue tee', '#1c4fd8', 'Royal blue', 2, ['casual']), it('bottom', 'jeans', '#35507a', 'Blue', 2, ['casual'])];
  assert.equal(W.suggestOutfits(w, { mood: 'casual', season: 'True Winter', dateKey: 'k' }).outfits[0].parts.top.name, 'royal blue tee');
  assert.equal(W.suggestOutfits(w, { mood: 'casual', season: 'True Autumn', dateKey: 'k' }).outfits[0].parts.top.name, 'orange tee');
});

test('fragrance suggestions exist for every mood and both weathers', () => {
  for (const [m] of W.MOODS) for (const hot of [true, false]) { const f = W.fragranceFor(m, hot); assert.ok(f.note && f.strength && f.tip, m); }
  assert.match(W.fragranceFor('ethnic', true).note, /attar|sandalwood/i);
  assert.equal(W.defaultMood(new Date('2026-12-25T09:00:00')), 'work'); // Friday
  assert.equal(W.defaultMood(new Date('2026-12-26T09:00:00')), 'casual'); // Saturday
});

test('parsing the vision model answer', () => {
  const wrap = (obj) => ({ candidates: [{ content: { parts: [{ text: typeof obj === 'string' ? obj : JSON.stringify(obj) }] } }] });
  const good = [{ photo: 0, category: 'top', name: 'navy polo', color_name: 'Navy', color_hex: '1F2F55', pattern: 'solid', formality: 2, occasions: ['casual', 'bogus'], warmth: 2, box: [100, 100, 600, 500] },
    { photo: 5, category: 'shoes', name: 'sneakers', color_name: 'White', color_hex: '#ffffff', formality: 9, occasions: ['casual'], box: [0, 0, 5, 5] },
    { photo: 0, category: 'spaceship', name: 'x' }, null];
  const r = W.parseWardrobe(wrap('```json\n' + JSON.stringify(good) + '\n```'), 2);
  assert.equal(r.items.length, 2); assert.equal(r.error, null);
  assert.equal(r.items[0].hex, '#1f2f55'); assert.deepEqual(r.items[0].occasions, ['casual']); assert.deepEqual(r.items[0].box, [100, 100, 600, 500]);
  assert.equal(r.items[1].photo, 0, 'out-of-range photo index is clamped'); assert.equal(r.items[1].formality, 5); assert.equal(r.items[1].box, null, 'tiny boxes are dropped');
  assert.equal(W.parseWardrobe(wrap({ items: good }), 2).items.length, 2);
  assert.match(W.parseWardrobe(wrap('nope'), 1).error, /Could not read/); assert.match(W.parseWardrobe(wrap([]), 1).error, /No clothes/);
  assert.match(W.parseWardrobe({ promptFeedback: { blockReason: 'SAFETY' } }, 1).error, /blocked/); assert.match(W.parseWardrobe(null, 1).error, /empty/);
  assert.equal(W.normaliseHex('#ABCDEF'), '#abcdef'); assert.equal(W.normaliseHex('red'), null);
  const req = W.wardrobeRequest(['AAA', 'BBB']);
  assert.equal(req.contents[0].parts.length, 3); assert.equal(req.generationConfig.responseMimeType, 'application/json'); assert.equal(req.generationConfig.responseSchema.type, 'ARRAY');
  assert.deepEqual(W.defaultsFor('top', ['formal']), { formality: 5, occasions: ['formal'], warmth: 2, pattern: 'solid' });
  assert.equal(W.defaultsFor('outer', []).warmth, 3);
});

test('outfit image prompt keeps identity and lists every piece', () => {
  const o = W.suggestOutfits(wardrobe(), { mood: 'work', dateKey: 'p' }).outfits[0];
  const prompt = W.outfitImagePrompt(o, 'work');
  assert.match(prompt, /THE SAME PERSON/); assert.match(prompt, /photorealistic/); assert.doesNotMatch(prompt, /undefined/);
  assert.equal(W.outfitPieces(o).length, Object.keys(o.parts).length);
  for (const p of W.outfitPieces(o)) assert.ok(prompt.includes(p.item.name));
  assert.doesNotMatch(prompt, /\b(he|she|his|her|him)\b/i);
  const req = W.outfitImageRequest('SELF', W.outfitPieces(o).map(() => 'PIECE'), prompt);
  assert.equal(req.contents[0].parts.length, 2 + W.outfitPieces(o).length);
});
