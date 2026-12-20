// Fit Studio core logic. Pure functions only (no DOM, no storage) so everything is unit-testable.
// Exercise data: MoveKit (CC BY 4.0). Catalogue entry keys:
//   i id, s slug, n name, a aliases, p primary muscles, q secondary muscles, e equipment,
//   m movement patterns, d difficulty, t clip seconds, met, c mechanic, u unilateral (0/1)

export const GOALS = {
  muscle:   { label: 'Build muscle',    blurb: 'Bigger, shaped muscles with classic sets and reps.' },
  strength: { label: 'Get stronger',    blurb: 'Heavier, lower-rep work on the big lifts.' },
  fatloss:  { label: 'Lose fat',        blurb: 'Faster-paced circuits that keep your heart rate up.' },
  flex:     { label: 'Move & stretch',  blurb: 'Mobility and stretching to loosen up and feel good.' },
  general:  { label: 'Stay fit',        blurb: 'A balanced mix for everyday health and energy.' },
};
export const LEVELS = ['beginner', 'intermediate', 'advanced'];

// What the user can pick. Chairs, walls, towels etc. are always assumed (see ALWAYS).
export const GEAR = [
  { id: 'dumbbell',  label: 'Dumbbells',       items: ['Dumbbell'] },
  { id: 'band',      label: 'Resistance bands', items: ['Band'] },
  { id: 'kettlebell', label: 'Kettlebell',     items: ['Kettlebell'] },
  { id: 'bench',     label: 'Bench',           items: ['Bench'] },
  { id: 'pullup',    label: 'Pull-up bar',     items: ['Pull-up Bar', 'Dip Bars'] },
  { id: 'straps',    label: 'Suspension straps', items: ['Suspension Straps'] },
  { id: 'barbell',   label: 'Barbell & rack',  items: ['Barbell', 'Squat Rack', 'Weight Plate', 'Landmine'] },
  { id: 'machines',  label: 'Gym machines & cables', items: ['Machine', 'Cable Machine', 'Sled', 'Bicycle'] },
  { id: 'smallkit',  label: 'Ball, roller, slider', items: ['Foam Roller', 'Medicine Ball', 'Stability Ball', 'Slider', 'Wrist Roller', 'Battle Ropes', 'Pole', 'Dowel'] },
];
export const ALWAYS = ['Bodyweight', 'Chair', 'Wall', 'Towel', 'Backpack', 'Box'];
export const PRESETS = {
  none:  { label: 'No equipment',  gear: [] },
  home:  { label: 'Home basics',   gear: ['dumbbell', 'band', 'pullup'] },
  gym:   { label: 'Full gym',      gear: GEAR.map((g) => g.id) },
};

export const MUSCLE_GROUPS = {
  Chest: ['Chest'], Back: ['Back', 'Trapezius', 'Lower Back'], Shoulders: ['Shoulders'],
  Arms: ['Biceps', 'Triceps', 'Forearms'], Legs: ['Quadriceps', 'Hamstrings', 'Calves', 'Adductors', 'Tibialis'],
  Glutes: ['Glutes'], Core: ['Core'],
};

export function equipmentSet(gearIds = []) {
  const s = new Set(ALWAYS);
  for (const id of gearIds) { const g = GEAR.find((x) => x.id === id); if (g) g.items.forEach((i) => s.add(i)); }
  return s;
}
export const isAvailable = (ex, eqSet) => ex.e.every((x) => eqSet.has(x));
export const levelOk = (ex, level) => LEVELS.indexOf(ex.d) <= Math.max(0, LEVELS.indexOf(level));
export const availableCount = (cat, gearIds, level = 'advanced') => { const s = equipmentSet(gearIds); return cat.filter((e) => isAvailable(e, s) && levelOk(e, level)).length; };
export const bodyweightOnly = (ex) => ex.e.length === 1 && ex.e[0] === 'Bodyweight';

// ---------- seeded random ----------
export function hashSeed(...parts) {
  let h = 2166136261 >>> 0;
  for (const c of parts.join('|')) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------- session templates ----------
const S = (m, pat) => ({ m, pat });
const QUAD = S(['Quadriceps', 'Glutes'], ['Squat', 'Lunge']);
const HINGE = S(['Hamstrings', 'Glutes'], ['Hinge']);
const PUSH = S(['Chest', 'Shoulders', 'Triceps'], ['Push']);
const PULL = S(['Back'], ['Pull']);
const SHOULDER_ISO = S(['Shoulders'], ['Isolation', 'Push']);
const ARM_ISO = S(['Biceps', 'Triceps'], ['Isolation']);
const CORE = S(['Core'], ['Core']);
const CALF = S(['Calves'], ['Isolation']);

export const TEMPLATES = {
  fullA: { title: 'Full body A', slots: [QUAD, PUSH, PULL, HINGE, SHOULDER_ISO, CORE, CALF, ARM_ISO] },
  fullB: { title: 'Full body B', slots: [HINGE, PULL, PUSH, S(['Quadriceps', 'Glutes'], ['Lunge', 'Squat']), ARM_ISO, CORE, SHOULDER_ISO, CALF] },
  fullC: { title: 'Full body C', slots: [PUSH, QUAD, PULL, S(['Glutes', 'Hamstrings'], ['Hinge', 'Isolation']), CORE, ARM_ISO, SHOULDER_ISO, CALF] },
  upper: { title: 'Upper body', slots: [PUSH, PULL, SHOULDER_ISO, S(['Back', 'Trapezius'], ['Pull', 'Isolation']), S(['Biceps'], ['Isolation']), S(['Triceps'], ['Isolation']), CORE, S(['Chest'], ['Isolation', 'Push'])] },
  lower: { title: 'Lower body', slots: [S(['Quadriceps'], ['Squat']), HINGE, S(['Quadriceps', 'Glutes'], ['Lunge']), S(['Glutes'], ['Hinge', 'Isolation']), CALF, CORE, S(['Adductors', 'Quadriceps'], ['Isolation', 'Hip Abduction']), S(['Hamstrings'], ['Isolation'])] },
  push:  { title: 'Push day', slots: [S(['Chest'], ['Push']), S(['Shoulders'], ['Push']), S(['Chest'], ['Isolation', 'Push']), SHOULDER_ISO, S(['Triceps'], ['Isolation', 'Push']), CORE, S(['Triceps'], ['Isolation']), S(['Chest'], ['Push'])] },
  pull:  { title: 'Pull day', slots: [S(['Back'], ['Pull']), S(['Back'], ['Pull']), S(['Trapezius', 'Back'], ['Pull', 'Isolation']), S(['Biceps'], ['Isolation']), S(['Biceps', 'Forearms'], ['Isolation']), S(['Lower Back', 'Core'], ['Core', 'Hinge']), S(['Back'], ['Isolation']), S(['Forearms'], ['Isolation'])] },
  legs:  { title: 'Leg day', slots: null }, // same as lower
  flow:  { title: 'Mobility flow', slots: [S(['Back', 'Lower Back'], ['Mobility']), S(['Shoulders', 'Chest'], ['Mobility', 'Stretch']), S(['Quadriceps', 'Glutes'], ['Stretch']), S(['Hamstrings', 'Calves'], ['Stretch']), S(['Glutes', 'Adductors'], ['Mobility', 'Stretch']), S(['Core', 'Lower Back'], ['Mobility']), S(['Neck', 'Trapezius'], ['Mobility', 'Stretch']), S(['Forearms', 'Triceps', 'Biceps'], ['Stretch'])], flow: true },
};
TEMPLATES.legs.slots = TEMPLATES.lower.slots;

export const ROTATIONS = {
  1: ['fullA'], 2: ['fullA', 'fullB'], 3: ['fullA', 'fullB', 'fullC'], 4: ['upper', 'lower', 'upper', 'lower'],
  5: ['push', 'pull', 'legs', 'upper', 'lower'], 6: ['push', 'pull', 'legs', 'push', 'pull', 'legs'],
};
export const sessionTemplate = (profile, sessionIndex) => {
  if (profile.goal === 'flex') return 'flow';
  const rot = ROTATIONS[Math.min(6, Math.max(1, profile.days || 3))];
  return rot[sessionIndex % rot.length];
};
export const exerciseCountFor = (minutes) => (minutes <= 20 ? 4 : minutes <= 30 ? 5 : minutes <= 45 ? 6 : minutes <= 60 ? 7 : 8);

// ---------- prescription ----------
const TIMED_NAME = /\b(plank|hold|hang|wall sit|isometric|carry|hollow|bridge hold|l-sit|farmer)\b/i;
export const isTimed = (ex) => ex.m.some((p) => ['Stretch', 'Mobility', 'Cardio'].includes(p)) || TIMED_NAME.test(ex.n);

export function prescribe(ex, goal, level) {
  const perSide = !!ex.u;
  if (isTimed(ex)) {
    if (ex.m.includes('Stretch') || ex.m.includes('Mobility')) {
      const seconds = goal === 'flex' ? 45 : 30;
      return { kind: 'time', sets: goal === 'flex' ? 2 : 1, seconds, rest: 10, perSide };
    }
    if (ex.m.includes('Cardio')) return { kind: 'time', sets: goal === 'fatloss' ? 4 : 3, seconds: 40, rest: 20, perSide };
    return { kind: 'time', sets: 3, seconds: { beginner: 20, intermediate: 30, advanced: 45 }[level] || 30, rest: 45, perSide };
  }
  const compound = ex.c === 'compound';
  let sets, reps, rest;
  switch (goal) {
    case 'strength': [sets, reps, rest] = compound ? [4, 5, 150] : [3, 10, 75]; break;
    case 'fatloss':  [sets, reps, rest] = [3, compound ? 12 : 15, 40]; break;
    case 'muscle':   [sets, reps, rest] = compound ? [3, 10, 90] : [3, 12, 60]; break;
    default:         [sets, reps, rest] = compound ? [3, 10, 75] : [3, 12, 60];
  }
  if (bodyweightOnly(ex)) {
    const floor = goal === 'strength' ? { beginner: 8, intermediate: 10, advanced: 12 } : { beginner: 10, intermediate: 12, advanced: 15 };
    reps = Math.min(20, Math.max(reps, floor[level] || 10));
  }
  if (level === 'beginner') sets = Math.min(sets, 3);
  return { kind: 'reps', sets, reps, rest, perSide };
}

// ---------- time & calories ----------
export const WORK_SECONDS_PER_REP = 3.5;
export function workSeconds(p) { const one = p.kind === 'time' ? p.seconds : p.reps * WORK_SECONDS_PER_REP; return one * p.sets * (p.perSide ? 2 : 1); }
export function restSeconds(p) { return p.rest * Math.max(0, p.sets - 1) + 40; /* + setup / transition */ }
export function estimate(items, weightKg = 70) {
  let sec = 0, kcal = 0;
  for (const it of items) {
    const w = workSeconds(it), r = restSeconds(it);
    sec += w + r;
    kcal += (w / 3600) * (it.met || 4) * weightKg + (r / 3600) * 1.8 * weightKg;
  }
  return { minutes: Math.max(1, Math.round(sec / 60)), kcal: Math.round(kcal) };
}

// ---------- workout generation ----------
const LOADED = new Set(['Barbell', 'Dumbbell', 'Machine', 'Cable Machine', 'Kettlebell']);

function pick(cat, slot, ctx) {
  const { eq, level, used, lastIds, goal, rand, slotIndex, flow, pickedMuscles, pickedPatterns } = ctx;
  const base = cat.filter((e) => isAvailable(e, eq) && levelOk(e, level) && !used.has(e.i)
    && (flow ? e.m.some((p) => p === 'Mobility' || p === 'Stretch')
      : !e.m.some((p) => p === 'Mobility' || p === 'Stretch' || (p === 'Cardio' && !slot.pat.includes('Cardio')) || (p === 'Plyometric' && goal !== 'fatloss'))));
  const tiers = [
    (e) => slot.m.includes(e.p[0]) && e.m.some((p) => slot.pat.includes(p)),
    (e) => e.p.some((p) => slot.m.includes(p)) && e.m.some((p) => slot.pat.includes(p)),
    (e) => e.p.some((p) => slot.m.includes(p)),
  ];
  let pool = [];
  for (const t of tiers) { pool = base.filter(t); if (pool.length) break; }
  if (!pool.length) return null;
  const heavy = goal === 'strength' || goal === 'muscle';
  const scored = pool.map((e) => {
    let s = rand() * 1.2;
    if (slotIndex < 3 && e.c === 'compound' && heavy) s += 1.2;
    if (heavy && e.e.some((x) => LOADED.has(x))) s += 0.6;
    if (goal === 'strength' && e.e.includes('Barbell')) s += 0.6;
    if (goal === 'fatloss' && e.c === 'compound') s += 0.5;
    if (lastIds.has(e.i)) s -= 1.5;
    if (e.e.length > 1) s -= 0.3; // prefer simpler setups
    s += 0.2 * Math.min(e.a.length, 3);              // exercises with common alternative names are usually the well-known ones
    s -= 0.9 * (pickedMuscles.get(e.p[0]) || 0);      // spread work across muscles
    s -= 0.5 * (pickedPatterns.get(e.m[0]) || 0);     // and across movement types
    return { e, s };
  }).sort((a, b) => b.s - a.s);
  return scored[0].e;
}

const asItem = (e, goal, level) => ({ id: e.i, slug: e.s, name: e.n, equipment: e.e, primary: e.p, met: e.met, bw: bodyweightOnly(e), ...prescribe(e, goal, level) });

// extras (warm-up / cool-down / fat-loss finisher) come from a fixed pool so they never reuse main exercises
function extras(cat, eq, level, pattern, count, used, rand, muscles) {
  const pool = cat.filter((e) => isAvailable(e, eq) && levelOk(e, 'beginner') && !used.has(e.i) && e.m.includes(pattern) && (pattern !== 'Mobility' || !e.m.includes('Stretch')) && e.e.length === 1);
  const pref = pool.filter((e) => e.p.some((p) => muscles.includes(p)));
  const src = pref.length >= count ? pref : pool;
  const out = [];
  const bag = [...src];
  while (out.length < count && bag.length) { const k = Math.floor(rand() * bag.length); out.push(bag.splice(k, 1)[0]); }
  return out;
}

export function generateWorkout(cat, profile, history = [], opts = {}) {
  const { goal = 'general', level = 'beginner', gear = [], minutes = 30, weightKg = 70 } = profile;
  const sessionIndex = history.length;
  const tplKey = opts.template || sessionTemplate(profile, sessionIndex);
  const tpl = TEMPLATES[tplKey];
  const rand = rng(hashSeed(profile.seed || 0, sessionIndex, opts.shuffle || 0, tplKey));
  const eq = equipmentSet(gear);
  const lastIds = new Set((history[history.length - 1]?.items || []).map((x) => x.id));
  const used = new Set();
  const flow = !!tpl.flow;
  const base = flow ? Math.max(4, exerciseCountFor(minutes) - 1) : exerciseCountFor(minutes) - (minutes >= 30 ? 1 : 0);
  const cap = flow ? 18 : Math.min(12, base + 6);
  const reserve = flow ? 0 : minutes >= 30 ? 5 : (goal === 'fatloss' ? 4 : 0); // minutes kept for warm-up / cool-down / finisher
  const pickedMuscles = new Map(), pickedPatterns = new Map();
  const main = [];
  const timeOf = () => estimate(main.map((e) => asItem(e, goal, level)), weightKg).minutes;
  for (let i = 0, guard = 0; guard < 60 && main.length < cap; i++, guard++) {
    const minCount = goal === 'strength' ? 2 : 3;
    if (main.length >= minCount && (main.length >= base || timeOf() >= minutes - reserve) && timeOf() >= minutes - reserve) break;
    if (main.length >= base && timeOf() >= minutes - reserve) break;
    const slot = tpl.slots[i % tpl.slots.length];
    const e = pick(cat, slot, { eq, level, used, lastIds, goal, rand, slotIndex: main.length, flow, pickedMuscles, pickedPatterns });
    if (!e) continue;
    used.add(e.i); main.push(e);
    pickedMuscles.set(e.p[0], (pickedMuscles.get(e.p[0]) || 0) + 1);
    pickedPatterns.set(e.m[0], (pickedPatterns.get(e.m[0]) || 0) + 1);
  }
  return finishWorkout(cat, main, { eq, level, goal, weightKg, minutes, used, rand, flow, reserve, tplKey, title: tpl.title, sessionIndex });
}

// shared tail: trims to fit the time, adds warm-up / cool-down / finisher, and estimates time and calories
function finishWorkout(cat, main, { eq, level, goal, weightKg, minutes, used, rand, flow, reserve, tplKey, title, sessionIndex }) {
  const timeOf = () => estimate(main.map((e) => asItem(e, goal, level)), weightKg).minutes;
  // heavy rests can overshoot a short session: drop trailing exercises until it fits (keeping a minimum)
  const minKeep = goal === 'strength' ? 2 : 3;
  while (main.length > minKeep && timeOf() > (minutes - reserve) * 1.2) main.pop();
  let mainItems = main.map((e) => asItem(e, goal, level));
  let warmup = [], cooldown = [];
  if (!flow && minutes >= 30 && mainItems.length) {
    const muscles = [...new Set(main.flatMap((e) => [...e.p, ...e.q]))];
    warmup = extras(cat, eq, level, 'Mobility', 2, used, rand, muscles).map((e) => { used.add(e.i); return { ...asItem(e, goal, level), sets: 1, seconds: 30, rest: 5, kind: 'time', phase: 'warmup' }; });
    cooldown = extras(cat, eq, level, 'Stretch', 2, used, rand, muscles).map((e) => { used.add(e.i); return { ...asItem(e, goal, level), sets: 1, seconds: 30, rest: 5, kind: 'time', phase: 'cooldown' }; });
  }
  if (goal === 'fatloss' && !flow && mainItems.length >= 4) {
    const fin = extras(cat, eq, level, 'Cardio', 1, used, rand, []);
    if (fin.length) { used.add(fin[0].i); mainItems.push({ ...asItem(fin[0], goal, level), phase: 'finisher' }); }
  }
  mainItems = mainItems.map((it) => ({ ...it, phase: it.phase || 'main' }));
  const items = [...warmup, ...mainItems, ...cooldown];
  const est = estimate(items, weightKg);
  return { template: tplKey, title, sessionIndex, items, ...est };
}

// ---------- pick-a-muscle workouts ----------
export const FOCUS_GROUPS = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Glutes', 'Core'];

// Which part of the chest an exercise leans on. The data only says "Chest", so this reads the exercise name.
export function chestRegion(ex) {
  const n = ex.n.toLowerCase();
  if (/incline|low.?to.?high/.test(n)) return 'upper';
  if (/decline|dip|high.?to.?low/.test(n)) return 'lower';
  return 'mid';
}
export const REGION_LABEL = { upper: 'Upper chest', mid: 'Mid chest', lower: 'Lower chest' };

// A short "kind of exercise" label from the name, so a muscle day mixes presses, flys, push-ups and so on.
export function variationOf(ex) {
  const n = ex.n.toLowerCase();
  const tilt = /incline/.test(n) ? 'Incline ' : /decline/.test(n) ? 'Decline ' : '';
  const T = (w) => (tilt ? tilt + w : w[0].toUpperCase() + w.slice(1));
  if (/\b(fly|flye|flyes|crossover|pec deck)\b/.test(n)) return T('fly');
  if (/push.?up|press.?up/.test(n)) return T('push-up');
  if (/calf/.test(n)) return 'Calf raise';
  if (/\bdips?\b(?!-bar)/.test(n)) return 'Dip';
  if (/pullover/.test(n)) return 'Pullover';
  if (/\bpress\b/.test(n)) return T('press');
  if (/pull.?up|chin.?up|pull.?down|pulldown/.test(n)) return 'Pull-up / pulldown';
  if (/\brow\b|\brows\b/.test(n)) return 'Row';
  if (/face pull|reverse fly|rear delt/.test(n)) return 'Rear delt';
  if (/shrug/.test(n)) return 'Shrug';
  if (/curl/.test(n)) return 'Curl';
  if (/extension|pushdown|push-down|kickback|skull|overhead triceps/.test(n)) return 'Extension';
  if (/raise|lateral/.test(n)) return 'Raise';
  if (/squat/.test(n)) return 'Squat';
  if (/lunge|step.?up|split squat/.test(n)) return 'Lunge';
  if (/deadlift|good morning|hinge|rdl/.test(n)) return 'Hinge';
  if (/bridge|hip thrust|donkey/.test(n)) return 'Bridge / thrust';
  if (/crunch|sit.?up|plank|twist|leg raise|knee raise/.test(n)) return 'Core';
  return ex.m[0] || 'Other';
}

// emphasis label shown next to an exercise: Upper chest, Lower chest ...
export function emphasisOf(ex) {
  if (ex.p[0] === 'Chest') return REGION_LABEL[chestRegion(ex)];
  return ex.p[0];
}

const FOCUS_MUSCLES = {
  Chest: ['Chest'], Back: ['Back', 'Trapezius', 'Lower Back'], Shoulders: ['Shoulders'], Arms: ['Biceps', 'Triceps', 'Forearms'],
  Legs: ['Quadriceps', 'Hamstrings', 'Calves', 'Adductors'], Glutes: ['Glutes'], Core: ['Core'],
};
const STAPLES = {
  Chest: ['Press', 'Incline press', 'Fly', 'Push-up'], Back: ['Row', 'Pull-up / pulldown'], Shoulders: ['Press', 'Raise', 'Rear delt'],
  Arms: ['Curl', 'Extension'], Legs: ['Squat', 'Hinge', 'Lunge', 'Calf raise'], Glutes: ['Bridge / thrust', 'Hinge', 'Lunge'], Core: ['Core'],
};
const HOLDS = /\b(carry|farmer|hold|isometric|support)\b/i;
const CHEST_PLAN = ['mid', 'upper', 'mid', 'upper', 'lower', 'mid']; // preferred spread across the chest

export function generateFocusWorkout(cat, profile, group, history = [], opts = {}) {
  const { goal = 'general', level = 'beginner', gear = [], minutes = 30, weightKg = 70 } = profile;
  const muscles = FOCUS_MUSCLES[group] || [group];
  const sessionIndex = history.length;
  const tplKey = `focus-${group}`;
  const rand = rng(hashSeed(profile.seed || 0, sessionIndex, opts.shuffle || 0, tplKey));
  const eq = equipmentSet(gear);
  const lastIds = new Set((history[history.length - 1]?.items || []).map((x) => x.id));
  const heavy = goal === 'strength' || goal === 'muscle';
  const pool = cat.filter((e) => isAvailable(e, eq) && levelOk(e, level) && muscles.includes(e.p[0])
    && !e.m.some((p) => p === 'Mobility' || p === 'Stretch' || p === 'Cardio' || (p === 'Plyometric' && goal !== 'fatloss'))
    && (group === 'Core' || !HOLDS.test(e.n)));
  let limited = false;
  if (pool.length < 4) { limited = true; // a muscle with few exercises for this gear: also use exercises that train it as a helper
    for (const e of cat) if (!pool.includes(e) && isAvailable(e, eq) && levelOk(e, level) && e.q.some((m) => muscles.includes(m)) && e.c === 'compound'
      && !e.m.some((p) => p === 'Mobility' || p === 'Stretch' || p === 'Cardio' || p === 'Plyometric') && !HOLDS.test(e.n)) pool.push(e);
  }
  const base = exerciseCountFor(minutes) - (minutes >= 30 ? 1 : 0);
  const cap = Math.min(10, base + 3);
  const reserve = minutes >= 30 ? 5 : 0;
  const used = new Set(), main = [];
  const seenVar = new Map(), seenMuscle = new Map(), seenEq = new Map(), seenRegion = new Map();
  const timeOf = () => estimate(main.map((e) => asItem(e, goal, level)), weightKg).minutes;
  while (main.length < cap && pool.length) {
    if (main.length >= Math.min(base, 3) && (main.length >= base || timeOf() >= minutes - reserve)) break;
    const wantRegion = group === 'Chest' ? CHEST_PLAN[main.length % CHEST_PLAN.length] : null;
    const scored = pool.filter((e) => !used.has(e.i)).map((e) => {
      let s = rand() * 1.1;
      if (main.length < 2 && e.c === 'compound') s += 1.4;        // big lifts first
      if (main.length >= 3 && e.c !== 'compound') s += 0.5;       // finish with isolation work
      if (heavy && e.e.some((x) => LOADED.has(x))) s += 0.5;
      s += 0.2 * Math.min(e.a.length, 3);                           // well-known exercises have common alternative names
      if (lastIds.has(e.i)) s -= 1.2;
      s -= 1.6 * (seenVar.get(variationOf(e)) || 0);                // a different kind of movement each time
      s -= 0.7 * (seenMuscle.get(e.p[0]) || 0);                     // spread across the muscles of the group
      s -= 0.35 * (seenEq.get(e.e[0]) || 0);                        // and across equipment
      if (e.e.length > 1) s -= 0.2;
      if (e.p[0] === 'Forearms') s -= 0.8;
      if ((STAPLES[group] || []).includes(variationOf(e)) && !seenVar.get(variationOf(e))) s += 1.0;
      if (wantRegion) { if (chestRegion(e) === wantRegion) s += 0.9; s -= 0.5 * (seenRegion.get(chestRegion(e)) || 0); }
      return { e, s };
    }).sort((a, b) => b.s - a.s);
    if (!scored.length) break;
    const e = scored[0].e;
    used.add(e.i); main.push(e);
    const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
    bump(seenVar, variationOf(e)); bump(seenMuscle, e.p[0]); bump(seenEq, e.e[0]); bump(seenRegion, chestRegion(e));
  }
  while (main.length > 3 && timeOf() > (minutes - reserve) * 1.2) main.pop();
  const plan = finishWorkout(cat, main, { eq, level, goal, weightKg, minutes, used, rand, flow: false, reserve, tplKey, title: `${group} day`, sessionIndex });
  const byId = new Map(cat.map((e) => [e.i, e]));
  plan.focus = group; plan.limited = limited;
  plan.items = plan.items.map((it) => { const e = byId.get(it.id); return it.phase === 'main' ? { ...it, variation: variationOf(e), emphasis: emphasisOf(e) } : it; });
  return plan;
}

// ---------- loads & progression ----------
export const loadStep = (ex) => (ex.equipment?.includes('Barbell') || ex.equipment?.includes('Machine') || ex.equipment?.includes('Cable Machine') ? 2.5 : 1);
export const usesLoad = (it) => it.kind === 'reps' && !it.bw && it.equipment.some((x) => ['Dumbbell', 'Barbell', 'Kettlebell', 'Machine', 'Cable Machine', 'Weight Plate', 'Landmine', 'Medicine Ball'].includes(x));
// record = { load, hit } from the previous time; hit = all sets reached target reps
export function nextLoad(record, it) {
  if (!record) return null;
  return record.hit ? Math.round((record.load + loadStep(it)) * 10) / 10 : record.load;
}

// ---------- history ----------
export const dayKey = (d) => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
export function weekStart(d) { const x = new Date(d); x.setHours(0, 0, 0, 0); const wd = (x.getDay() + 6) % 7; x.setDate(x.getDate() - wd); return x; }
export function weeklyCounts(history, now = new Date(), weeks = 8) {
  const start = weekStart(now); const out = [];
  for (let w = weeks - 1; w >= 0; w--) {
    const a = new Date(start); a.setDate(a.getDate() - 7 * w); const b = new Date(a); b.setDate(b.getDate() + 7);
    out.push({ start: a, count: history.filter((h) => { const t = new Date(h.date); return t >= a && t < b; }).length });
  }
  return out;
}
// consecutive weeks (ending this week, or last week if this week is still empty) with at least one workout
export function streakWeeks(history, now = new Date()) {
  const wc = weeklyCounts(history, now, 104).reverse();
  let i = wc[0].count > 0 ? 0 : 1, n = 0;
  while (i < wc.length && wc[i].count > 0) { n++; i++; }
  return n;
}
export function totals(history) {
  return history.reduce((a, h) => ({ sessions: a.sessions + 1, minutes: a.minutes + Math.round((h.seconds || 0) / 60), kcal: a.kcal + (h.kcal || 0), sets: a.sets + (h.sets || 0) }), { sessions: 0, minutes: 0, kcal: 0, sets: 0 });
}

// ---------- library search ----------
export function searchCatalog(cat, { q = '', muscle = '', eqSet = null, level = '', ownOnly = false } = {}) {
  const needle = q.trim().toLowerCase();
  const muscles = muscle ? MUSCLE_GROUPS[muscle] || [muscle] : null;
  return cat.filter((e) => {
    if (ownOnly && eqSet && !isAvailable(e, eqSet)) return false;
    if (level && e.d !== level) return false;
    if (muscles && !e.p.some((p) => muscles.includes(p))) return false;
    if (needle && !(e.n.toLowerCase().includes(needle) || e.a.some((a) => a.toLowerCase().includes(needle)) || e.e.some((x) => x.toLowerCase().includes(needle)))) return false;
    return true;
  });
}

export const fmtClock = (sec) => { sec = Math.max(0, Math.round(sec)); return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; };
export const prescriptionLabel = (it) => it.kind === 'time'
  ? `${it.sets > 1 ? it.sets + ' × ' : ''}${it.seconds}s${it.perSide ? ' each side' : ''}`
  : `${it.sets} × ${it.reps}${it.perSide ? ' each side' : ''}`;
