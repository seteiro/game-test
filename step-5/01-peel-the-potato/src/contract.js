// Frozen shared contract for 《剥烤土豆 · Peel the Potato》 (Step 5 MAX multi-agent build).
// Coordinate system:
//   - Kraft paper tabletop plane is Y = TABLE_Y (-0.58)
//   - Potato rests centered at POTATO_CENTER = [0, 0.0, 0] (radius ~1.18 along X, ~0.60 along Y/Z)
//   - Warm afternoon sunlight direction SUN_DIR = normalized [-0.45, 0.85, 0.35]

export const TABLE_Y = -0.58;
export const POTATO_CENTER = [0.0, 0.0, 0.0];
export const SUN_DIR = [-0.44, 0.83, 0.34]; // warm afternoon window sunlight

export const PEEL_COMPLETE_THRESHOLD = 92; // % peeled to unlock 8 toppings & brag card

// 4 Authentic Roasted Potato Varieties (matching peel-the-goguma's 4 cozy varietals)
export const VARIETIES = [
  {
    id: 'golden',
    key: 's0',
    skinDark: [0.38, 0.25, 0.14],
    skinLight: [0.64, 0.48, 0.28],
    skinInner: [0.85, 0.72, 0.48],
    fleshBase: [0.96, 0.82, 0.38],
    fleshWarm: [0.99, 0.90, 0.56],
    charAmount: 0.22,
    elongation: 1.48,
    bumpAmp: 0.085,
  },
  {
    id: 'red',
    key: 's1',
    skinDark: [0.38, 0.12, 0.12],
    skinLight: [0.66, 0.24, 0.22],
    skinInner: [0.88, 0.66, 0.58],
    fleshBase: [0.95, 0.91, 0.78],
    fleshWarm: [0.99, 0.96, 0.87],
    charAmount: 0.18,
    elongation: 1.32,
    bumpAmp: 0.075,
  },
  {
    id: 'purple',
    key: 's2',
    skinDark: [0.16, 0.10, 0.22],
    skinLight: [0.34, 0.22, 0.42],
    skinInner: [0.62, 0.45, 0.72],
    fleshBase: [0.56, 0.32, 0.72],
    fleshWarm: [0.76, 0.56, 0.88],
    charAmount: 0.20,
    elongation: 1.42,
    bumpAmp: 0.095,
  },
  {
    id: 'charcoal',
    key: 's3',
    skinDark: [0.11, 0.08, 0.06],
    skinLight: [0.32, 0.21, 0.13],
    skinInner: [0.72, 0.52, 0.28],
    fleshBase: [0.97, 0.78, 0.24],
    fleshWarm: [1.00, 0.89, 0.46],
    charAmount: 0.62,
    elongation: 1.56,
    bumpAmp: 0.11,
  },
];

// 8 Post-Peel 3D Toppings (t0..t7)
export const TOPPINGS = [
  { id: 'butter', key: 't0', color: [0.98, 0.89, 0.46] },
  { id: 'cheese', key: 't1', color: [0.98, 0.68, 0.16] },
  { id: 'bacon', key: 't2', color: [0.58, 0.16, 0.12] },
  { id: 'sourcream', key: 't3', color: [0.97, 0.96, 0.93] },
  { id: 'saltpepper', key: 't4', color: [0.92, 0.91, 0.88] },
  { id: 'chili', key: 't5', color: [0.80, 0.22, 0.10] },
  { id: 'ketchup', key: 't6', color: [0.78, 0.09, 0.08] },
  { id: 'caviar', key: 't7', color: [0.10, 0.11, 0.14] },
];

export const KRAFT_PALETTE = {
  paperBase: '#d8bc93',
  paperShadow: '#b9976b',
  inkDark: '#3a2414',
  inkSoft: '#6a4b32',
  creamPill: 'rgba(255, 248, 234, 0.86)',
  accentWarm: '#c85a1c',
};
