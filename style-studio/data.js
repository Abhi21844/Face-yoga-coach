// Style knowledge base: everything the stylist engine "knows". Pure data, no logic.
const C = (arr) => arr.map(([n, h]) => ({ n, h }));

/* ---------- Face shapes ---------- */
export const FACE_SHAPES = {
  oval:   { name: 'Oval',   blurb: 'Balanced proportions with a gently rounded jaw. The most versatile shape: almost any cut works.' },
  round:  { name: 'Round',  blurb: 'Width and length are close, with soft angles. Styles that add height and angles make the face look longer and more defined.' },
  square: { name: 'Square', blurb: 'A strong, angular jaw about as wide as the forehead. Softer textures and curves balance the angles.' },
  oblong: { name: 'Oblong', blurb: 'Noticeably longer than wide. Styles that add width and break up the length keep things balanced.' },
  heart:  { name: 'Heart',  blurb: 'A broader forehead tapering to a narrower chin. Add fullness around the jaw to balance the top.' },
  diamond:{ name: 'Diamond',blurb: 'Cheekbones are the widest point, with a narrower forehead and jaw. Soften the cheekbones and add width at the forehead and jaw.' },
};

/* ---------- Hair ---------- */
export const HAIR = {
  men: {
    oval: {
      do: [['Textured quiff', 'Your balanced face carries height on top without distorting proportions.'],
           ['Classic side part', 'Clean and polished; works for office and evening.'],
           ['Medium-length swept back', 'Shows off the balanced forehead and jaw.']],
      avoid: ['Heavy fringes that cover the forehead completely; they hide your best proportion.'],
    },
    round: {
      do: [['High fade + textured quiff', 'Height on top and tight sides lengthen the face.'],
           ['Pompadour or faux hawk', 'Vertical volume adds length and angles.'],
           ['Side part with volume', 'The diagonal line breaks up the roundness.']],
      avoid: ['Bowl cuts, blunt fringes and full, round volume at the sides: they widen the face.'],
    },
    square: {
      do: [['Textured crop', 'Soft, broken-up texture on top balances a strong jaw.'],
           ['Side-swept longer top', 'Gentle movement softens the angles.'],
           ['Short, tapered sides with a natural top', 'Keeps the focus on your jawline without boxing it in.']],
      avoid: ['Flat tops and razor-sharp geometric cuts: they stack angles on angles.'],
    },
    oblong: {
      do: [['Side-swept fringe', 'A fringe visually shortens the forehead and the face.'],
           ['Medium length with side volume', 'Adds width where the face is narrow.'],
           ['Textured crop with a fringe', 'Low-profile on top so you do not add extra height.']],
      avoid: ['Tall pompadours and high-volume quiffs; they lengthen the face further.'],
    },
    heart: {
      do: [['Textured fringe', 'Covers part of the broad forehead and balances the chin.'],
           ['Medium length with soft sides', 'Fullness at ear level adds weight where you need it.'],
           ['Side part with layers', 'Layering around the jaw balances the narrower chin.']],
      avoid: ['Very short sides combined with a big top: it exaggerates the top-heavy shape.'],
    },
    diamond: {
      do: [['Fringe / forward-styled top', 'Adds width at the forehead, balancing the cheekbones.'],
           ['Textured crop', 'Soft texture keeps the temples from looking narrow.'],
           ['Medium layered length', 'Fills in the sides so the cheekbones do not dominate.']],
      avoid: ['Slicked-back styles that expose a narrow forehead and make cheekbones look sharper.'],
    },
  },
  women: {
    oval: {
      do: [['Long layers', 'Frame the face without hiding it.'],
           ['Blunt bob or lob', 'Your proportions carry a sharp line well.'],
           ['Pixie or soft crop', 'You can go short and still look balanced.']],
      avoid: ['Nothing is off-limits; just avoid a heavy fringe that hides your balanced forehead.'],
    },
    round: {
      do: [['Long layers past the chin', 'Vertical lines lengthen the face.'],
           ['Asymmetric lob or side part', 'The diagonal breaks up the roundness.'],
           ['Height at the crown', 'Volume on top adds length.']],
      avoid: ['Chin-length blunt bobs and full, round volume at the cheeks.'],
    },
    square: {
      do: [['Soft waves and long layers', 'Curves soften a strong jaw.'],
           ['Side-swept bangs', 'Break up the straight forehead line.'],
           ['Lob with texture', 'Collarbone length with wavy ends softens the angles.']],
      avoid: ['Blunt, jaw-length cuts and severe center parts.'],
    },
    oblong: {
      do: [['Chin-to-shoulder bob with side volume', 'Adds width and shortens the face.'],
           ['Curtain bangs', 'Frame the face and cut the vertical length.'],
           ['Waves or curls', 'Width at the sides balances the length.']],
      avoid: ['Very long, flat, center-parted hair; it drags the face down.'],
    },
    heart: {
      do: [['Chin-length bob', 'Adds fullness at the jaw to balance the forehead.'],
           ['Side-swept bangs', 'Soften the wider forehead.'],
           ['Layers starting at the chin', 'Volume below the cheeks balances the narrow chin.']],
      avoid: ['Short crops with heavy volume on top.'],
    },
    diamond: {
      do: [['Fringe + side-swept bangs', 'Add width at the forehead.'],
           ['Chin-length bob with volume', 'Builds width at the jaw to balance the cheekbones.'],
           ['Tucked-behind-ear styles with soft ends', 'Show off cheekbones while keeping them in balance.']],
      avoid: ['Slicked-back styles and volume at the cheeks.'],
    },
  },
};

export const HAIR_TEXTURE = {
  straight: { name: 'Straight', note: 'Straight hair shows precise cuts best. Ask for texturizing to add movement, and use a light product for body.' },
  wavy:     { name: 'Wavy',     note: 'Wavy hair gives natural volume and texture. Keep length at least a finger-width longer than you want it to sit, since waves spring up.' },
  curly:    { name: 'Curly',    note: 'Let the curl pattern do the volume work. Cut dry or with curl in mind, taper the sides, and keep it moisturised.' },
  coily:    { name: 'Coily',    note: 'Coily hair gives exceptional shape and structure. Sharp tapers, defined twists or a rounded shape-up all look intentional; hydration is the key to a polished finish.' },
};

export const HAIR_DENSITY = {
  full:      { name: 'Full', note: '' },
  fine:      { name: 'Fine / thin strands', note: 'Fine hair looks fuller with a blunt or lightly layered cut, matte texture powder, and avoiding heavy oils.' },
  thinning:  { name: 'Thinning', note: 'Keep it shorter and textured on top: a crop or short quiff looks thicker than length does. Avoid combing long strands across the thin area.' },
  receding:  { name: 'Receding hairline', note: 'A short textured crop with a forward-swept fringe, or a close-cropped all-over cut, makes a receding hairline look deliberate.' },
  bald:      { name: 'Shaved / bald', note: 'A clean shave is a strong look. Make facial hair, glasses and fit do the styling work.' },
};

export const HAIR_COLOR_BY_FAMILY = {
  spring: 'If you colour your hair, warm golden tones lift you: honey, golden brown or strawberry-blond highlights. Avoid ashy or blue-black shades.',
  summer: 'If you colour your hair, cool soft tones suit you: ash brown, soft taupe or cool blond. Avoid brassy gold or orange-red.',
  autumn: 'If you colour your hair, rich warm tones flatter you: chestnut, copper, caramel or warm espresso. Avoid ashy, icy tones.',
  winter: 'If you colour your hair, high-contrast cool depth works: blue-black or deep espresso. If you go grey, silver suits you; keep it crisp and bright. Avoid warm golden highlights.',
};

/* ---------- Facial hair (men / mix) ---------- */
export const BEARD = {
  oval: {
    do: [['Short boxed beard', 'Keeps balanced proportions and defines the jaw.'],
         ['Heavy stubble', 'Low-maintenance and keeps the natural shape.'],
         ['Full beard, medium length', 'Your face carries it comfortably.']],
    avoid: ['Extreme shapes like a long pointed goatee; you do not need to correct anything.'],
  },
  round: {
    do: [['Angular full beard (longer on the chin, shorter on the sides)', 'Adds length and defines a sharper jaw.'],
         ['Goatee or Van Dyke', 'Draws the eye down the center of the face.'],
         ['Short boxed beard with sharp cheek lines', 'The crisp edge adds structure.']],
    avoid: ['Wide, bushy beards that are fuller at the cheeks: they add more width.'],
  },
  square: {
    do: [['Heavy stubble', 'Shows off your natural jaw without adding bulk.'],
         ['Short, even beard that follows the jaw', 'Highlights the angles you already have.'],
         ['Clean-shaven with a sharp neckline', 'A strong jaw rarely needs help.']],
    avoid: ['Long, boxy beards that make the face look even more square.'],
  },
  oblong: {
    do: [['Fuller sides, shorter chin', 'Width at the cheeks and a short chin shortens the face.'],
         ['Full beard kept at moderate length', 'Adds balance and presence.'],
         ['Rounded-bottom beard line', 'Avoid anything pointed.']],
    avoid: ['Long, pointed chin beards and goatees: they lengthen the face further.'],
  },
  heart: {
    do: [['Full beard, fuller on the chin and jaw', 'Builds weight where the face tapers.'],
         ['Short boxed beard', 'Adds structure to a narrower chin.'],
         ['Heavy stubble with a defined neckline', 'Subtle fullness around the jaw.']],
    avoid: ['Thin goatees and chin-only beards: they emphasise the narrow chin.'],
  },
  diamond: {
    do: [['Full beard with a rounded bottom', 'Fills in the jaw so it matches the cheekbones.'],
         ['Heavy stubble', 'Soft, even coverage keeps proportions natural.'],
         ['Beard kept fuller at the jaw than at the cheeks', 'Balances the width at the cheekbones.']],
    avoid: ['Beards that are trimmed away at the cheeks and sharp at the chin: they make the face look narrower.'],
  },
};
export const BEARD_JAW = {
  soft:   'A softer jaw gives you flexibility. If you want more structure, a well-groomed beard kept tight along the neck defines it nicely.',
  medium: 'Your jaw is well-defined; choose a beard for style rather than structure.',
  strong: 'You have a strong jawline. Stubble or a clean shave shows it off; a big beard hides your best feature.',
};
export const BEARD_GROWTH = {
  none:    { name: 'I prefer clean-shaven', note: 'Clean-shaven can look sharp and young; keep skincare, brows and haircut precise.' },
  patchy:  { name: 'Patchy / light', note: 'With patchy growth, keep it short (2-4 mm stubble) with a clean neckline, or grow it for a month to see where it fills.' },
  medium:  { name: 'Medium', note: '' },
  full:    { name: 'Full / dense', note: 'With dense growth you can try any of the shapes above; keep the cheek line and neckline sharp.' },
};

/* ---------- Glasses & hats ---------- */
export const GLASSES = {
  oval:   { styles: ['rectangle', 'square', 'aviator'], note: 'Most frames work. Keep the width about the same as the widest part of your face.' },
  round:  { styles: ['rectangle', 'square', 'cateye'],  note: 'Angular frames add definition. Avoid small round frames.' },
  square: { styles: ['round', 'oval', 'aviator'],       note: 'Rounded frames soften a strong jaw. Avoid boxy, angular frames.' },
  oblong: { styles: ['aviator', 'round', 'square'],     note: 'Choose frames that are deeper than they are wide, with a strong top bar.' },
  heart:  { styles: ['oval', 'round', 'rectangle'],     note: 'Frames that are wider at the bottom (or rimless) balance a narrow chin.' },
  diamond:{ styles: ['cateye', 'oval', 'round'],        note: 'Frames with a strong brow line or rounded shapes soften the cheekbones.' },
};
export const GLASSES_STYLES = {
  round: 'Round', rectangle: 'Rectangular', square: 'Square', oval: 'Oval', aviator: 'Aviator', cateye: 'Cat-eye',
};
export const HATS = {
  oval: 'Almost anything: fedora, flat cap or beanie.',
  round: 'Structured hats with a higher crown and some angle (fedora, trilby).',
  square: 'Soft, rounded crowns (flat cap, beanie, bucket hat) to soften angles.',
  oblong: 'Wider brims and low crowns; avoid tall hats.',
  heart: 'Medium brims and soft crowns; avoid hats that sit too narrow on top.',
  diamond: 'Wider brims or slightly slouchy beanies that add width at the forehead.',
};
export const EARRINGS = {
  oval: 'Almost any earring works: studs, hoops or drops.',
  round: 'Long, angular or linear drops to elongate the face.',
  square: 'Round hoops and curved drops to soften angles.',
  oblong: 'Wide studs and hoops to add width; avoid long dangly drops.',
  heart: 'Drops that widen toward the bottom (teardrops, triangle shapes).',
  diamond: 'Studs, huggies and small drops; avoid wide statement pieces at the cheek.',
};

/* ---------- Colour palettes (12 seasons) ---------- */
export const SEASONS = {
  'Light Spring': { family: 'spring', temp: 'warm', blurb: 'Delicate, warm and fresh. Your colouring is light with a golden glow, so soft warm brights beat anything heavy or dark.',
    best: C([['Peach','#ffb59a'],['Coral','#ff8f7a'],['Warm pink','#ff9eb6'],['Aqua','#7fd8cf'],['Buttercup','#ffe27a'],['Apple green','#a8d86a'],['Sky blue','#7fb7e6'],['Light orange','#ffb066']]),
    neutrals: C([['Ivory','#fbf1dc'],['Light camel','#d9b98a'],['Warm grey','#a39b8f'],['Soft navy','#4a5d84']]),
    avoid: C([['Black','#111111'],['Burgundy','#5a1a2b'],['Dark grey','#3a3a3a']]), metals: ['Yellow gold', 'Rose gold'] },
  'True Spring': { family: 'spring', temp: 'warm', blurb: 'Warm, bright and lively. Clear warm colours make you glow.',
    best: C([['Coral','#ff6f5e'],['Golden yellow','#ffc82e'],['Turquoise','#1fc1b8'],['Leaf green','#5cb85c'],['Warm periwinkle','#5d8fe0'],['Orange','#ff9a1f'],['Warm pink','#ff6f9a'],['Aqua','#2dd4c5']]),
    neutrals: C([['Cream','#f6e9c9'],['Camel','#c19a65'],['Warm brown','#7a4f2d'],['Navy','#223a73']]),
    avoid: C([['Black','#111111'],['Cool grey','#8a8f98'],['Dusty mauve','#a58a9b']]), metals: ['Yellow gold', 'Copper'] },
  'Bright Spring': { family: 'spring', temp: 'warm', blurb: 'Vivid and high-energy. Clear, saturated colours match your high contrast.',
    best: C([['Bright coral','#ff4b3a'],['Hot aqua','#00c9c8'],['Bright yellow','#ffdc1f'],['Lime green','#7ed321'],['Vivid blue','#1e6fe0'],['Hot pink','#ff4f9a'],['Warm violet','#8a4ff0'],['Orange','#ff7a00']]),
    neutrals: C([['Warm black','#241a15'],['Ivory','#fffaf0'],['Navy','#162a55'],['Warm charcoal','#4d4a47']]),
    avoid: C([['Dusty rose','#c9a0a8'],['Muddy olive','#6b6b3a'],['Greige','#a89f95']]), metals: ['Bright yellow gold', 'Polished silver'] },
  'Light Summer': { family: 'summer', temp: 'cool', blurb: 'Soft, cool and airy. Pastels and powdery cool tones suit you best.',
    best: C([['Powder blue','#a7c8ea'],['Soft rose','#e8a6b8'],['Lavender','#bfaee0'],['Mint','#a8dcc5'],['Soft aqua','#8fd0d4'],['Light raspberry','#d37a9b'],['Periwinkle','#8f9fe0'],['Pale lilac','#cdb8e6']]),
    neutrals: C([['Soft white','#f4f1f2'],['Light grey','#c9ccd1'],['Rose beige','#b99d97'],['Soft navy','#4b5a7a']]),
    avoid: C([['Black','#111111'],['Orange','#f28a1d'],['Deep brown','#4a2e1b']]), metals: ['Silver', 'Rose gold', 'White gold'] },
  'True Summer': { family: 'summer', temp: 'cool', blurb: 'Cool, soft and elegant. Dusty cool tones with moderate contrast are your signature.',
    best: C([['Dusty rose','#c97b95'],['Raspberry','#b4456d'],['Cornflower','#6f8fd0'],['Lavender','#9b86c4'],['Soft teal','#4a8f94'],['Plum','#7d4a7a'],['Sea green','#4f9d8f'],['Powder pink','#e6a8c0']]),
    neutrals: C([['Cool grey','#8e949c'],['Slate navy','#34476b'],['Rose brown','#8a6a6a'],['Soft white','#f1eff0']]),
    avoid: C([['Orange','#f28a1d'],['Mustard','#d1a01f'],['Tan','#c2a074']]), metals: ['Silver', 'White gold'] },
  'Soft Summer': { family: 'summer', temp: 'cool', blurb: 'Muted, cool-neutral and gentle. Dusty, blended colours beat anything harsh or neon.',
    best: C([['Dusty blue','#7d97b5'],['Sage','#8fa58d'],['Mauve','#a58a9b'],['Dusty teal','#5f8d8c'],['Soft plum','#7c5d7d'],['Rose beige','#cba8a0'],['Blue-grey','#7f8c99'],['Heather','#9a8fb8']]),
    neutrals: C([['Taupe','#9c8b84'],['Soft grey','#a7a9ad'],['Charcoal blue','#46505e'],['Oatmeal','#e6dccd']]),
    avoid: C([['Neon colours','#00ff88'],['Pure black','#000000'],['Bright orange','#ff7a00']]), metals: ['Matte silver', 'Rose gold'] },
  'Soft Autumn': { family: 'autumn', temp: 'warm', blurb: 'Muted, warm and earthy. Blended, softly golden colours flatter you most.',
    best: C([['Sage olive','#8f9a6a'],['Dusty peach','#e1a98f'],['Warm teal','#4f8a80'],['Soft terracotta','#c9795a'],['Soft mustard','#c9a548'],['Warm mauve','#a9788a'],['Khaki','#b5a77e'],['Salmon','#e58f78']]),
    neutrals: C([['Oatmeal','#efe4cf'],['Camel','#b58d5e'],['Soft brown','#7b5e49'],['Warm taupe','#a09384']]),
    avoid: C([['Pure black','#000000'],['Stark white','#ffffff'],['Neon colours','#00ff88']]), metals: ['Muted gold', 'Rose gold', 'Bronze'] },
  'True Autumn': { family: 'autumn', temp: 'warm', blurb: 'Warm, rich and earthy. Deep spiced colours make your skin and hair glow.',
    best: C([['Rust','#b5502b'],['Mustard','#d1a01f'],['Olive','#6b7a2e'],['Pumpkin','#d9742a'],['Teal','#1f7a7a'],['Brick red','#a63d2f'],['Forest green','#2f5d3a'],['Burnt gold','#c8921f']]),
    neutrals: C([['Cream','#f2e4c4'],['Camel','#b78649'],['Chocolate','#5a3a24'],['Olive khaki','#7d7448']]),
    avoid: C([['Fuchsia','#d1177a'],['Icy blue','#cfe8f7'],['Silver grey','#a9acb2']]), metals: ['Gold', 'Copper', 'Bronze'] },
  'Deep Autumn': { family: 'autumn', temp: 'warm', blurb: 'Deep, warm and intense. Dark rich colours are your strength.',
    best: C([['Warm burgundy','#7a2430'],['Forest','#24472f'],['Deep teal','#0f5558'],['Burnt orange','#b54a1a'],['Dark chocolate','#3e2518'],['Warm aubergine','#5d2f48'],['Gold','#c8921f'],['Tomato red','#b8352a']]),
    neutrals: C([['Espresso','#2f1d14'],['Deep olive','#4a4a2a'],['Warm ivory','#f1e6cc'],['Dark camel','#8a5c32']]),
    avoid: C([['Pastels','#d8c8e6'],['Icy tones','#cfe8f7'],['Cool grey','#8e949c']]), metals: ['Antique gold', 'Bronze', 'Copper'] },
  'Deep Winter': { family: 'winter', temp: 'cool', blurb: 'Deep, cool and dramatic. Dark, rich colours with sharp contrast look powerful on you.',
    best: C([['Emerald','#0f7d5a'],['Royal blue','#1f3fa8'],['Burgundy','#6e1030'],['True red','#c0132b'],['Deep plum','#4a1f55'],['Icy pink','#f7d6e4'],['Pine','#0b4a3a'],['Cobalt','#1c3fd0']]),
    neutrals: C([['Black','#111218'],['Charcoal','#33363d'],['Navy','#14214a'],['Optic white','#ffffff']]),
    avoid: C([['Orange','#f28a1d'],['Camel','#c19a65'],['Muted khaki','#9a9570']]), metals: ['Silver', 'Platinum', 'White gold'] },
  'True Winter': { family: 'winter', temp: 'cool', blurb: 'Cool, clear and crisp. High-contrast, true colours are made for you.',
    best: C([['Royal blue','#1c4fd8'],['Fuchsia','#d1177a'],['Emerald','#12906a'],['True red','#d4152d'],['Icy lemon','#f7f4a8'],['Pine','#0b5345'],['Purple','#6a2fb0'],['Icy blue','#cfe8f7']]),
    neutrals: C([['Black','#111218'],['Pure white','#fcfcfd'],['Charcoal','#3a3d46'],['Navy','#0f1f4d']]),
    avoid: C([['Orange','#f28a1d'],['Mustard','#d1a01f'],['Earth brown','#8a5a35']]), metals: ['Silver', 'Platinum'] },
  'Bright Winter': { family: 'winter', temp: 'cool', blurb: 'Vivid, cool and striking. Intense saturated colours match your high contrast.',
    best: C([['Electric blue','#1769ff'],['Hot pink','#ff2d8e'],['Vivid emerald','#00b377'],['Bright red','#e1062b'],['Violet','#7a2cf0'],['Lemon','#ffee3d'],['Turquoise','#00b8c8'],['Magenta','#c2188c']]),
    neutrals: C([['Black','#0d0d12'],['Pure white','#ffffff'],['Charcoal','#3a3d46'],['Dark navy','#0b1635']]),
    avoid: C([['Dusty tones','#b9a6a0'],['Earth brown','#8a5a35'],['Camel','#c19a65']]), metals: ['Bright silver', 'White gold'] },
};

/* ---------- Hair / eye colour options (for the confirm step) ---------- */
export const HAIR_COLORS = [
  { id: 'black',     name: 'Black',                 hex: '#1a1614', warm: -1 },
  { id: 'darkbrown', name: 'Dark brown',            hex: '#3b2a20', warm: 0 },
  { id: 'brown',     name: 'Medium brown',          hex: '#5c4033', warm: 0 },
  { id: 'lightbrown',name: 'Light brown',           hex: '#8a6a4a', warm: 0.5 },
  { id: 'blond',     name: 'Blond',                 hex: '#d7b878', warm: 0.5 },
  { id: 'red',       name: 'Red / auburn',          hex: '#9b4a2a', warm: 1 },
  { id: 'grey',      name: 'Grey / silver',         hex: '#a7a7a7', warm: -1 },
  { id: 'white',     name: 'White',                 hex: '#e8e8e8', warm: -0.5 },
];
export const EYE_COLORS = [
  { id: 'darkbrown', name: 'Dark brown', hex: '#3a2a20', warm: 0.5 },
  { id: 'brown',     name: 'Brown',      hex: '#6b4a2a', warm: 0.5 },
  { id: 'hazel',     name: 'Hazel',      hex: '#8a7040', warm: 0.5 },
  { id: 'green',     name: 'Green',      hex: '#5d7f4a', warm: 0 },
  { id: 'blue',      name: 'Blue',       hex: '#5b86b5', warm: -1 },
  { id: 'grey',      name: 'Grey',       hex: '#8a9aa5', warm: -1 },
];

/* ---------- Personality quiz ---------- */
export const ARCHETYPES = {
  classic: {
    name: 'The Classic', tagline: 'Polished, dependable, timeless.',
    fabrics: 'Oxford cotton, fine wool, structured cotton', fit: 'tailored and clean',
    metalStyle: 'Understated: a slim watch and a simple chain or studs.',
    everyday: {
      men:   { top: 'Oxford shirt with the sleeves rolled', bottom: 'Chinos', layer: 'Fine knit or unstructured blazer', shoes: 'Leather loafers or minimal leather sneakers' },
      women: { top: 'Crisp cotton shirt or fine knit', bottom: 'Straight-leg trousers', layer: 'Trench coat or tailored blazer', shoes: 'Loafers or ballet flats' },
      mix:   { top: 'Crisp shirt or fine knit', bottom: 'Chinos or straight trousers', layer: 'Blazer or trench', shoes: 'Loafers or clean leather sneakers' },
    },
    accessories: { watch: 'Slim dress watch on a leather strap', bag: 'Structured leather tote or briefcase', belt: 'Plain leather belt matching your shoes', jewelry: 'Small gold or silver studs, a thin chain', scarf: 'Fine wool scarf in a solid colour' },
  },
  minimal: {
    name: 'The Minimalist', tagline: 'Clean lines, quiet confidence.',
    fabrics: 'Heavyweight cotton, merino, crisp poplin', fit: 'relaxed-tailored with clean lines',
    metalStyle: 'Few pieces, simple shapes.',
    everyday: {
      men:   { top: 'Heavyweight crew-neck tee or fine merino', bottom: 'Straight trousers or clean denim', layer: 'Clean-lined overcoat or bomber', shoes: 'Minimal leather sneakers' },
      women: { top: 'Fitted rib knit or heavyweight tee', bottom: 'Wide-leg trousers or straight jeans', layer: 'Long single-breasted coat', shoes: 'Minimal sneakers or sleek flats' },
      mix:   { top: 'Heavyweight tee or fine knit', bottom: 'Straight trousers', layer: 'Clean-lined coat', shoes: 'Minimal sneakers' },
    },
    accessories: { watch: 'Minimal dial watch on a mesh or leather strap', bag: 'Smooth leather crossbody or slim tote', belt: 'Thin leather belt, no logos', jewelry: 'One simple ring or bangle', scarf: 'Plain cashmere scarf' },
  },
  creative: {
    name: 'The Creative', tagline: 'Original, expressive, curious.',
    fabrics: 'Textured knits, linen, patterned weaves', fit: 'slightly relaxed with interesting details',
    metalStyle: 'Mix of metals, sculptural or vintage pieces.',
    everyday: {
      men:   { top: 'Patterned camp-collar shirt or textured knit', bottom: 'Pleated trousers or tapered cords', layer: 'Overshirt or unusual-cut jacket', shoes: 'Retro sneakers or suede boots' },
      women: { top: 'Patterned blouse or textured knit', bottom: 'Pleated midi skirt or wide-leg trousers', layer: 'Statement jacket or kimono-style layer', shoes: 'Chunky loafers or retro sneakers' },
      mix:   { top: 'Patterned shirt or textured knit', bottom: 'Pleated trousers', layer: 'Overshirt or statement jacket', shoes: 'Retro sneakers or suede boots' },
    },
    accessories: { watch: 'Vintage-style or colour-dial watch', bag: 'Canvas or leather satchel with character', belt: 'Woven or colourful belt', jewelry: 'Sculptural rings, layered chains or an interesting pin', scarf: 'Printed silk scarf or bandana' },
  },
  bold: {
    name: 'The Trendsetter', tagline: 'Confident, memorable, a little daring.',
    fabrics: 'Statement textures: leather, satin, bold knits', fit: 'sharp and slightly dramatic',
    metalStyle: 'Statement pieces: chunky chains, bold watches or earrings.',
    everyday: {
      men:   { top: 'Fitted knit polo or bold-colour tee', bottom: 'Slim tailored trousers or sleek denim', layer: 'Leather jacket or sharp bomber', shoes: 'Statement sneakers or Chelsea boots' },
      women: { top: 'Bold-colour knit or sleek bodysuit', bottom: 'Leather-look trousers or high-waisted denim', layer: 'Statement coat or leather jacket', shoes: 'Chunky boots or sleek heels' },
      mix:   { top: 'Bold-colour knit or tee', bottom: 'Slim trousers or sleek denim', layer: 'Leather jacket', shoes: 'Statement sneakers or boots' },
    },
    accessories: { watch: 'Large statement watch or a bold bracelet', bag: 'Sculptural bag in a bright or metallic finish', belt: 'Wide statement belt', jewelry: 'Chunky chain, bold earrings or stacked rings', scarf: 'Oversized scarf in a strong colour' },
  },
  relaxed: {
    name: 'The Easygoing', tagline: 'Comfortable, warm, approachable.',
    fabrics: 'Soft jersey, brushed cotton, linen', fit: 'relaxed and comfortable, not baggy',
    metalStyle: 'Casual and friendly: leather cuffs, simple pendants.',
    everyday: {
      men:   { top: 'Soft henley or linen shirt', bottom: 'Relaxed-fit jeans or chinos', layer: 'Denim or cotton overshirt', shoes: 'Canvas sneakers or suede desert boots' },
      women: { top: 'Soft knit or linen shirt', bottom: 'Relaxed straight jeans or soft trousers', layer: 'Denim jacket or oversized cardigan', shoes: 'Clean sneakers or casual loafers' },
      mix:   { top: 'Soft henley or linen shirt', bottom: 'Relaxed jeans', layer: 'Denim or cotton overshirt', shoes: 'Canvas sneakers' },
    },
    accessories: { watch: 'Casual field watch on a canvas or NATO strap', bag: 'Canvas tote or soft backpack', belt: 'Woven or canvas belt', jewelry: 'Leather or woven bracelet, small pendant', scarf: 'Soft cotton scarf' },
  },
  rugged: {
    name: 'The Outdoorsy', tagline: 'Grounded, adventurous, authentic.',
    fabrics: 'Flannel, denim, waxed cotton, wool', fit: 'sturdy and slightly relaxed',
    metalStyle: 'Matte, functional pieces: steel, bronze, leather.',
    everyday: {
      men:   { top: 'Flannel or chamois overshirt', bottom: 'Denim or utility chinos', layer: 'Waxed jacket or field coat', shoes: 'Leather boots' },
      women: { top: 'Chunky knit or flannel shirt', bottom: 'Denim or utility trousers', layer: 'Waxed jacket or shearling-lined coat', shoes: 'Leather boots' },
      mix:   { top: 'Flannel or chunky knit', bottom: 'Denim', layer: 'Waxed or field jacket', shoes: 'Leather boots' },
    },
    accessories: { watch: 'Rugged field or dive watch', bag: 'Waxed canvas or leather backpack', belt: 'Thick leather belt with a matte buckle', jewelry: 'Leather cord bracelet, matte steel or bronze ring', scarf: 'Wool or flannel scarf' },
  },
};

export const QUIZ = [
  { q: 'How do you want people to see you at first glance?',
    o: [['Polished and dependable', 'classic'], ['Clean and effortless', 'minimal'], ['Interesting and original', 'creative'], ['Confident and memorable', 'bold'], ['Easygoing and approachable', 'relaxed'], ['Grounded and adventurous', 'rugged']] },
  { q: 'Pick the closet that sounds most like yours.',
    o: [['Well-fitting basics in navy, white and grey', 'classic'], ['Few pieces, all the same quiet palette', 'minimal'], ['Vintage finds, prints and unusual cuts', 'creative'], ['Standout pieces I build outfits around', 'bold'], ['Soft, comfy things I live in', 'relaxed'], ['Denim, boots, flannel and layers', 'rugged']] },
  { q: 'Your ideal Saturday is…',
    o: [['Brunch followed by a gallery or shopping', 'classic'], ['A quiet coffee, a good book, a walk', 'minimal'], ['A market, a workshop, or making something', 'creative'], ['Out with friends: dinner, then a venue', 'bold'], ['Home with family or friends, no plans', 'relaxed'], ['A hike, a ride or a day outdoors', 'rugged']] },
  { q: 'How do you feel about being noticed?',
    o: [['I like looking sharp, but not flashy', 'classic'], ['I prefer to stay subtle', 'minimal'], ['I like clothes that start conversations', 'creative'], ['I enjoy standing out', 'bold'], ['I would rather blend in comfortably', 'relaxed'], ['I dress for function, not attention', 'rugged']] },
];
export const SETTINGS = [
  ['Formal office (suits)', 'formal'], ['Smart casual office', 'smart'], ['Creative or casual workplace', 'casual'], ['Mostly remote / at home', 'home'], ['Active or outdoors', 'active'],
];

/* ---------- Body types ---------- */
export const BODY_TYPES = {
  men: {
    trapezoid: { name: 'Trapezoid', blurb: 'Shoulders somewhat wider than hips with a defined but not extreme waist: the classic balanced build.',
      do: ['Well-fitted, tailored clothes: nearly everything works', 'Slim or regular fit in both tops and trousers', 'Show your waist with a tucked-in shirt or fitted jacket'],
      avoid: ['Very baggy tops that hide your proportions', 'Extremely skinny trousers that look out of balance'] },
    invertedTriangle: { name: 'Inverted triangle (V-shape)', blurb: 'Broad shoulders and chest tapering to a narrow waist and hips: the athletic build.',
      do: ['Straight or tapered trousers with a little room in the thigh', 'Plain, dark tops with minimal shoulder detail', 'Horizontal stripes or patterns on the lower half to balance'],
      avoid: ['Padded shoulders, bold patterns on top, very skinny jeans'] },
    rectangle: { name: 'Rectangle', blurb: 'Shoulders, waist and hips are close in width: a straight, even build.',
      do: ['Layering (jackets, overshirts, knits) to build shape', 'Structured shoulders and textured fabrics on top', 'Tapered trousers to define the lower half'],
      avoid: ['Boxy, shapeless cuts that add to the straight line'] },
    triangle: { name: 'Triangle', blurb: 'Hips or thighs wider than the chest and shoulders.',
      do: ['Structured jackets with shoulders defined', 'Lighter or patterned tops, darker trousers', 'Straight-leg trousers (not tapered or skinny)'],
      avoid: ['Tight trousers, long jackets that end at the widest point'] },
    oval: { name: 'Oval (round midsection)', blurb: 'Fuller midsection, with the weight carried around the middle.',
      do: ['Single-breasted jackets in structured fabrics', 'V-necks and open collars to lengthen the torso', 'Dark, vertical lines: darker shades through the middle'],
      avoid: ['Tight T-shirts, horizontal stripes across the middle, clingy knits'] },
  },
  women: {
    hourglass: { name: 'Hourglass', blurb: 'Bust and hips are balanced with a clearly defined waist.',
      do: ['Wrap dresses and fitted waists that follow your shape', 'High-waisted trousers and skirts', 'Soft, drapey fabrics that move with the curves'],
      avoid: ['Boxy, shapeless cuts and oversized layers that hide your waist'] },
    pear: { name: 'Pear (triangle)', blurb: 'Hips wider than the bust and shoulders.',
      do: ['Detail, colour or pattern on top: structured shoulders, boat or off-the-shoulder necklines', 'A-line skirts and straight or bootcut trousers', 'Darker colours on the bottom half'],
      avoid: ['Tight, light-coloured trousers; hip pockets and heavy detail at the hip'] },
    apple: { name: 'Apple (round)', blurb: 'Fuller midsection, with slimmer legs.',
      do: ['Empire-line dresses and tops that fall from the bust', 'V-necks and open collars', 'Straight-leg trousers to show off your legs'],
      avoid: ['Clingy fabrics across the waist and tight belts at the narrowest point'] },
    rectangle: { name: 'Rectangle', blurb: 'Bust, waist and hips are close in measurement.',
      do: ['Create a waist with belts, wrap tops and peplums', 'Layering and texture to add dimension', 'Ruffles and prints to add curves'],
      avoid: ['Boxy, straight-cut tops and dresses'] },
    invertedTriangle: { name: 'Inverted triangle', blurb: 'Shoulders and bust broader than the hips.',
      do: ['Wide-leg or flared trousers and A-line skirts to add volume below', 'Scoop or V-necklines that soften the shoulders', 'Plain tops with detail on the bottom half'],
      avoid: ['Shoulder pads, boat necks and heavy detail on the shoulders'] },
  },
};
export const BUILD = {
  lean:     'Lean build: add volume with layers, textured fabrics and structured shoulders. Avoid clothes that hang loose.',
  average:  'Average build: you can wear most fits; focus on a good tailor and the right sizing.',
  athletic: 'Athletic build: choose tapered cuts with a little stretch; size up for the shoulders and have the waist taken in.',
  fuller:   'Fuller build: structured fabrics, clean vertical lines, darker shades in the middle, and well-tailored fit (not tight, not baggy).',
};
export const HEIGHT_NOTES = {
  short: 'Shorter frame: keep proportions tidy; high-waisted trousers, monochrome columns, and hems that end at the ankle visually lengthen your legs. Avoid oversized, long layers.',
  tall:  'Taller frame: you can carry longer layers, wide-leg trousers and horizontal detail. Avoid very short jackets that cut off proportions awkwardly.',
};
export const PROPORTION_NOTES = {
  longLegs:  'Your legs are long relative to your torso. Mid-rise trousers, tucked-in tops and cropped jackets show off your balance; avoid very high-rise bottoms.',
  longTorso: 'Your torso is long relative to your legs. High-rise trousers, tucked tops, cropped jackets and shoes that match your trousers lengthen your legs.',
  balanced:  'Your torso and legs are well balanced, so most rises and jacket lengths will work. Fit matters more than cut.',
};

/* ---------- "What if I..." answers ---------- */
export const an = (w) => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;
export const WHATIF = {
  beardFull: { label: 'A fuller beard', intro: (f) => `A fuller beard on ${an(f)} face:`,
    oval: 'Works well. Keep the sides medium and the neckline sharp.', round: 'Works if you keep the sides short and the chin longer. That lengthens the face. Avoid wide fullness at the cheeks.',
    square: 'Possible, but it can add boxiness. Keep it short and tight, or go for stubble instead.', oblong: 'Keep it fuller at the cheeks and shorter on the chin, so it does not lengthen your face further.',
    heart: 'One of the best choices for you. It builds fullness along the jaw to balance a narrower chin.', diamond: 'A good choice. Fill the jaw so it matches your cheekbones, and keep the cheeks neat.' },
  beardLong: { label: 'A long beard', intro: (f) => `A long beard on ${an(f)} face:`,
    oval: 'Works with almost any length. Taper it, and keep a defined neckline about a hand-width above your Adam\'s apple.',
    round: 'A good fit if it is tapered and squared or slightly pointed at the chin, with the cheeks kept short. It lengthens the face. Keep your hair swept back, not full at the sides.',
    square: 'Works if the bottom of the beard is soft and rounded, not a block. A blunt beard with blunt hair makes a helmet effect, so add some wave or texture to your hair.',
    oblong: 'Go carefully. A long beard with long straight hair doubles the vertical length. Keep the beard full at the cheeks, under three or four centimetres at the chin, rounded not pointed, and add side volume or waves to your hair.',
    heart: 'One of your best looks. A full chin balances a broader forehead. Keep the hair soft at the sides, and do not pair it with a thin beard.',
    diamond: 'Make it fullest at the jaw and keep the cheeks tidy. Wear your hair longer at the sides to soften the cheekbones, and avoid slicking it back.',
    extra: 'A long beard needs care: beard oil, a trim every six to eight weeks, and keep hair and beard at different lengths so one of them stays the focus.' },
  beardStubble: { label: 'Stubble', intro: (f) => `Stubble on ${an(f)} face:`,
    oval: 'A safe, sharp choice. It adds a little edge without changing your balance.', round: 'It adds some definition. Keep it a touch longer on the chin and shave the cheek line cleanly.',
    square: 'Excellent. Heavy stubble shows off your jaw without adding bulk.', oblong: 'Fine, but keep it even. Avoid a long, pointed chin.',
    heart: 'Helpful. Keep it even along the jaw to add some weight at the chin.', diamond: 'Good. Keep it even across the jaw so the cheekbones do not dominate.' },
  cleanShaven: { label: 'Clean-shaven', intro: (f) => `Clean-shaven on ${an(f)} face:`,
    oval: 'Looks sharp and balanced.', round: 'Fine, but you lose the definition a beard adds. Pair it with a haircut that has height.',
    square: 'Great. A clean shave shows off your strong jaw.', oblong: 'Fine. Pair it with a fringe or side volume to balance the length.',
    heart: 'Okay, but your chin will look narrower. Add some volume at the sides of your hair.', diamond: 'Okay. Add a fringe so the forehead looks wider.' },
  hairShort: { label: 'Short hair', intro: (f) => `Short hair on ${an(f)} face:`,
    oval: 'Suits you. Almost any short cut works.', round: 'Go short on the sides with height on top. Avoid a uniform buzz that emphasises roundness.',
    square: 'A short textured crop looks strong. A buzz cut shows off the jaw if you like a sharp look.', oblong: 'Short sides can lengthen the face, so keep a fringe or some volume at the sides.',
    heart: 'Keep some length at the sides or a fringe. Very short can emphasise a narrow chin.', diamond: 'A short crop works well with a fringe or texture at the front to add width at the forehead.' },
  hairLong: { label: 'Longer hair', intro: (f) => `Longer hair on ${an(f)} face:`,
    oval: 'Suits you. Layers keep it balanced.', round: 'Long layers past the chin lengthen the face. Avoid fullness at the cheeks.',
    square: 'Soft waves and layers soften the jaw.', oblong: 'Keep volume at the sides and avoid flat, very long hair, which pulls the face down.',
    heart: 'Layers that start at the chin add weight where you need it.', diamond: 'Keep it fuller at the jaw and forehead, and tuck it behind the ears to show your cheekbones.',
    men: {
      oval: 'Suits you. Shoulder length with a little wave looks relaxed and masculine. Keep the ends healthy.',
      round: 'Swept back or tied up so there is height on top and the sides stay slim. Avoid fullness at the cheeks.',
      square: 'A great match. Some wave or texture softens the jaw. Avoid a blunt, one-length cut.',
      oblong: 'Add waves or volume at the sides and use a side part or fringe. Very long, flat, straight hair drags the face down.',
      heart: 'Good for you. Layers that sit at the jaw add weight at the chin. Keep the top from being too heavy.',
      diamond: 'Wear it long at the sides, over the ears, to soften the cheekbones. Avoid slicking it straight back.' } },
};

/* Men with thinning or receding hair: shorter, textured cuts look fuller than length. */
export const HAIR_THINNING_MEN = {
  do: [['Short textured crop', 'Short, messy texture on top looks thicker than length does.'],
       ['Close-cropped sides with a forward-swept top', 'Brings the eye away from the hairline.'],
       ['Buzz cut or a clean shave', 'A confident, low-maintenance option that many men find suits them best.']],
  avoid: ['Combing long strands across the thin area, and tall quiffs or pompadours that need a lot of density.'],
};

/* ---------- Consultation (what Alex asks you) ---------- */
export const OCCASIONS = [['everyday', 'Everyday life'], ['work', 'Work and meetings'], ['events', 'Events and weddings'], ['dating', 'Dates and nights out'], ['refresh', 'A full image refresh']];
export const GOALS = [['hair', 'My hair'], ['beard', 'Beard and grooming'], ['skin', 'Skin and face'], ['wardrobe', 'Wardrobe and colours'], ['confidence', 'Overall confidence']];
export const AVOIDS = [['bold', 'Loud colours'], ['fitted', 'Tight or fitted clothes'], ['formal', 'Very formal looks'], ['highmaint', 'High-maintenance styling']];
export const BUDGETS = [['low', 'Keep it affordable'], ['mid', 'Mid-range'], ['high', 'Invest in quality']];
export const BUDGET_ADVICE = {
  low: 'Spend on what is seen most: one great-fitting pair of shoes and a good haircut. Buy basics (tees, knitwear) cheap, in your palette colours, and have one key piece tailored. Cheap clothes look expensive when they fit well.',
  mid: 'Invest in a well-cut jacket or coat and good shoes, which you wear most. Buy mid-range basics in your palette colours, and add one or two statement pieces each season.',
  high: 'Invest in tailoring and quality fabrics (wool, cotton, leather), starting with outerwear, shoes and a watch. A smaller wardrobe of excellent pieces in your palette colours beats a large one.',
};
export const FACE_STRENGTH = {
  oval: 'Versatile, balanced oval proportions that suit almost any style',
  round: 'Soft, youthful features that photograph warmly',
  square: 'A strong, structured face that carries sharp, confident styling',
  oblong: 'Elegant length that suits refined, classic styling',
  heart: 'Striking cheekbones and an expressive upper face',
  diamond: 'Distinctive, high cheekbones that give your face character',
};
