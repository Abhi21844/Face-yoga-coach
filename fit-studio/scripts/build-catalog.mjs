// Builds the slim catalogue the app loads: node scripts/build-catalog.mjs <path-to-exercises.json>
// Source: MoveKit exercise database (CC BY 4.0, https://movekit.com). Data only: no media is copied.
import { readFileSync, writeFileSync } from 'node:fs';
const src = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const out = {
  attribution: 'Exercise data by MoveKit (https://movekit.com), licensed under CC BY 4.0.',
  source: src.source, count: src.exercises.length,
  ex: src.exercises.map((e) => ({
    i: e.id, s: e.slug, n: e.name,
    a: (e.aliases || []).slice(0, 3),
    p: e.primaryMuscles, q: e.secondaryMuscles || [],
    e: e.equipment, m: e.movementPattern, d: e.difficulty,
    t: e.durationSeconds, met: e.met, c: e.mechanic, u: e.isUnilateral ? 1 : 0,
  })),
};
writeFileSync(new URL('../catalog.json', import.meta.url), JSON.stringify(out));
console.log('wrote', out.count, 'exercises');
