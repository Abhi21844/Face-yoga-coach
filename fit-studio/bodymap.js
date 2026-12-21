// Muscle map: a front and a back body drawn as simple shapes. Main muscles light up bright, helper muscles dimmer.
// Pure string output (no DOM) so it can be tested in Node.
import { chestRegion } from './logic.js';

const BASE = '#262b36', EDGE = '#3a4152', MAIN = '#c6ff3d', HELP = '#6b8a1f';
let uid = 0;

// every muscle: [view, svg element template]. {f} is replaced with the fill colour.
const mirror = (d) => d; // shapes below are drawn per side explicitly
const FRONT = {
  Neck: ['<rect x="45" y="28" width="10" height="9" rx="3" fill="{f}"/>'],
  Trapezius: ['<path d="M45 35 L31 43 L38 46 L46 40Z" fill="{f}"/>', '<path d="M55 35 L69 43 L62 46 L54 40Z" fill="{f}"/>'],
  Shoulders: ['<ellipse cx="27" cy="49" rx="8" ry="9.5" fill="{f}"/>', '<ellipse cx="73" cy="49" rx="8" ry="9.5" fill="{f}"/>'],
  Biceps: ['<ellipse cx="21" cy="68" rx="6.2" ry="12" transform="rotate(5 21 68)" fill="{f}"/>', '<ellipse cx="79" cy="68" rx="6.2" ry="12" transform="rotate(-5 79 68)" fill="{f}"/>'],
  Forearms: ['<path d="M13 82 Q10 100 13 112 L20 112 Q23 98 22 82Z" fill="{f}"/>', '<path d="M87 82 Q90 100 87 112 L80 112 Q77 98 78 82Z" fill="{f}"/>'],
  Core: ['<rect x="40" y="70" width="20" height="37" rx="6" fill="{f}"/>', '<path d="M38 70 L34 74 Q32 92 37 107 L40 107 L40 70Z" fill="{f}"/>', '<path d="M62 70 L66 74 Q68 92 63 107 L60 107 L60 70Z" fill="{f}"/>'],
  Quadriceps: ['<path d="M34 111 Q28 134 34 158 L47 158 Q51 134 49 111Z" fill="{f}"/>', '<path d="M66 111 Q72 134 66 158 L53 158 Q49 134 51 111Z" fill="{f}"/>'],
  Adductors: ['<path d="M45 114 Q48 134 46 152 L49.5 152 Q51 134 49.5 114Z" fill="{f}"/>', '<path d="M55 114 Q52 134 54 152 L50.5 152 Q49 134 50.5 114Z" fill="{f}"/>'],
  Tibialis: ['<path d="M35 163 Q32 186 37 208 L44 208 Q48 186 46 163Z" fill="{f}"/>', '<path d="M65 163 Q68 186 63 208 L56 208 Q52 186 54 163Z" fill="{f}"/>'],
};
const BACK = {
  Neck: ['<rect x="45" y="28" width="10" height="9" rx="3" fill="{f}"/>'],
  Trapezius: ['<path d="M50 33 L33 45 L50 70 L67 45Z" fill="{f}"/>'],
  Shoulders: ['<ellipse cx="27" cy="49" rx="8" ry="9.5" fill="{f}"/>', '<ellipse cx="73" cy="49" rx="8" ry="9.5" fill="{f}"/>'],
  Back: ['<path d="M47 66 L36 52 Q28 62 33 84 L45 94 L47 88Z" fill="{f}"/>', '<path d="M53 66 L64 52 Q72 62 67 84 L55 94 L53 88Z" fill="{f}"/>'],
  'Lower Back': ['<rect x="42" y="92" width="16" height="16" rx="5" fill="{f}"/>'],
  Triceps: ['<ellipse cx="21" cy="68" rx="6.2" ry="12" transform="rotate(5 21 68)" fill="{f}"/>', '<ellipse cx="79" cy="68" rx="6.2" ry="12" transform="rotate(-5 79 68)" fill="{f}"/>'],
  Forearms: ['<path d="M13 82 Q10 100 13 112 L20 112 Q23 98 22 82Z" fill="{f}"/>', '<path d="M87 82 Q90 100 87 112 L80 112 Q77 98 78 82Z" fill="{f}"/>'],
  Glutes: ['<ellipse cx="42" cy="121" rx="9.5" ry="10" fill="{f}"/>', '<ellipse cx="58" cy="121" rx="9.5" ry="10" fill="{f}"/>'],
  Hamstrings: ['<path d="M34 133 Q30 146 35 160 L47 160 Q50 146 49 133Z" fill="{f}"/>', '<path d="M66 133 Q70 146 65 160 L53 160 Q50 146 51 133Z" fill="{f}"/>'],
  Calves: ['<path d="M35 164 Q31 182 37 204 L45 204 Q49 182 46 164Z" fill="{f}"/>', '<path d="M65 164 Q69 182 63 204 L55 204 Q51 182 54 164Z" fill="{f}"/>'],
};
void mirror;

// silhouette (head, torso, arms, legs) drawn under the muscles
const SIL = `<g fill="${BASE}" stroke="${EDGE}" stroke-width="1" stroke-linejoin="round">
  <ellipse cx="50" cy="15" rx="10.5" ry="13"/>
  <path d="M44 28 L56 28 L56 36 L72 41 Q82 44 82 56 L90 84 L92 116 L84 118 L79 92 L72 76 L68 112 L66 140 L68 164 L66 208 L72 214 L53 214 L52 160 L50 150 L48 160 L47 214 L28 214 L34 208 L32 164 L34 140 L32 112 L28 76 L21 92 L16 118 L8 116 L10 84 L18 56 Q18 44 28 41 L44 36Z"/>
</g>`;

const norm = (m) => (m === 'Lats' ? 'Back' : m);

function fillFor(name, main, help) { return main.has(name) ? MAIN : help.has(name) ? HELP : BASE; }

function view(map, main, help, id, region) {
  let out = '';
  for (const [name, parts] of Object.entries(map)) {
    const f = fillFor(name, main, help);
    out += `<g data-m="${name}"${f === BASE ? '' : ' class="on"'}>${parts.map((p) => p.replace('{f}', f)).join('')}</g>`;
  }
  return out;
}

// the front chest is two halves so "upper chest" can light up on its own
function chest(main, help, region, id) {
  const isMain = main.has('Chest'), isHelp = help.has('Chest');
  if (!isMain && !isHelp) return `<g data-m="Chest">${chestShape(BASE, BASE, id)}</g>`;
  if (!isMain) return `<g data-m="Chest" class="on">${chestShape(HELP, HELP, id)}</g>`;
  const up = region === 'lower' ? HELP : MAIN, lo = region === 'upper' ? HELP : MAIN;
  return `<g data-m="Chest" class="on">${chestShape(up, lo, id)}</g>`;
}
function chestShape(up, lo, id) {
  const L = 'M50 43 L50 69 Q37 73 31 63 Q29 50 38 45 Q44 42 50 43Z', R = 'M50 43 L50 69 Q63 73 69 63 Q71 50 62 45 Q56 42 50 43Z';
  return `<defs><clipPath id="cu${id}"><rect x="0" y="0" width="100" height="56"/></clipPath><clipPath id="cl${id}"><rect x="0" y="56" width="100" height="40"/></clipPath></defs>`
    + `<path d="${L}" fill="${lo}" clip-path="url(#cl${id})"/><path d="${R}" fill="${lo}" clip-path="url(#cl${id})"/>`
    + `<path d="${L}" fill="${up}" clip-path="url(#cu${id})"/><path d="${R}" fill="${up}" clip-path="url(#cu${id})"/>`;
}

// opts: { region: 'upper'|'mid'|'lower' (chest only), height: px }
const BACK_ONLY = new Set(['Back', 'Lower Back', 'Triceps', 'Glutes', 'Hamstrings', 'Calves']);
const FRONT_ONLY = new Set(['Chest', 'Biceps', 'Quadriceps', 'Core', 'Adductors', 'Tibialis']);

// one small body (front or back, whichever shows the muscles best) for thumbnails
export function miniMap(ex, opts = {}) {
  const main = ex.p.slice(0, 2), back = main.filter((m) => BACK_ONLY.has(m)).length, front = main.filter((m) => FRONT_ONLY.has(m)).length;
  return mapForExercise(ex, { ...opts, view: back > front ? 'back' : 'front' });
}

export function bodyMap(primary = [], secondary = [], opts = {}) {
  const main = new Set(primary.map(norm)), help = new Set(secondary.map(norm).filter((m) => !main.has(m)));
  const id = ++uid, region = opts.region || 'mid', h = opts.height || 150;
  const front = view(FRONT, main, help, id, region) + chest(main, help, region, id);
  const back = view(BACK, main, help, id, region);
  const label = [...main].join(', ');
  if (opts.view === 'front' || opts.view === 'back') {
    const g = opts.view === 'front' ? front : back;
    return `<svg class="bodymap mini" viewBox="2 0 96 216" height="${h}" role="img" aria-label="Muscle map (${opts.view}). Main muscles: ${label || 'none'}">${SIL}${g}</svg>`;
  }
  return `<svg class="bodymap" viewBox="0 0 230 222" height="${h}" role="img" aria-label="Muscle map. Main muscles: ${label || 'none'}">`
    + `<g transform="translate(4 0)">${SIL}${front}</g><g transform="translate(126 0)">${SIL}${back}</g>`
    + `<text x="54" y="221" text-anchor="middle" font-size="9" fill="#9aa0ad" font-family="system-ui,sans-serif">FRONT</text>`
    + `<text x="176" y="221" text-anchor="middle" font-size="9" fill="#9aa0ad" font-family="system-ui,sans-serif">BACK</text></svg>`;
}

// convenience: map for one exercise from catalogue fields (p = main muscles, q = helpers)
export function mapForExercise(ex, opts = {}) {
  return bodyMap(ex.p.slice(0, 2), ex.q, { region: ex.p.includes('Chest') ? chestRegion(ex) : undefined, ...opts });
}
// map for a whole workout: muscles trained most are "main", the rest "help"
export function mapForWorkout(exercises, opts = {}) {
  const main = new Set(exercises.flatMap((e) => e.p.slice(0, 2)));
  const help = new Set(exercises.flatMap((e) => e.q).filter((m) => !main.has(m)));
  return bodyMap([...main], [...help], opts);
}
