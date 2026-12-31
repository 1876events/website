// Single source for physical data and operational restrictions. Units: mm.
// This public file contains no private information. Change revision when replacing
// geometry so old browser drafts don't silently acquire a different scale.
export const revision = 1;
export const restrictions = {
  clearance: null, // verified minimum passage between separate groups only
  inventory: {}, // keyed by item id; missing = unknown, zero = unavailable
  conditionalRooms: ["BC"],
  notes: { stage: ["External rental • venue does not supply", "Location externe • non fournie par la salle"] },
};

// TEMPORARY development drawings only, adapted from the illustrative src/plan.mjs.
// The published areas (957 and 1,965 sq ft) do not verify dimensions or exits.
// Doors: [wall, start from left/top, opening, leaves, inward inset, hinge at end].
// Fixed rectangles: [left, top, width, depth]. Windows: [left, width] on north wall.
// Each Carlton section uses local coordinates. Joined rooms omit internal partitions.
export const sections = {
  F: {
    temporary: true,
    w: 9430,
    h: 9430,
    doors: [
      ["top", 245, 915, 1, 610],
      ["top", 3550, 915, 1],
      ["bottom", 5770, 1520, 2],
    ],
    fixed: [
      [0, 0, 1400, 610],
      [7900, 8510, 1530, 920],
    ],
    windows: [
      [1980, 1400],
      [4650, 2770],
    ],
  },
  A: {
    temporary: true,
    w: 6040,
    h: 10070,
    doors: [
      ["left", 305, 915, 1],
      ["bottom", 2560, 920, 1],
    ],
    windows: [[305, 5430]],
    fixed: [],
  },
  B: {
    temporary: true,
    w: 6040,
    h: 10070,
    doors: [["bottom", 2105, 1830, 2]],
    windows: [[305, 5430]],
    fixed: [],
  },
  C: {
    temporary: true,
    w: 6040,
    h: 10070,
    doors: [
      ["right", 305, 915, 1],
      ["bottom", 2560, 920, 1, 0, true],
    ],
    windows: [[305, 5430]],
    fixed: [],
  },
};
export const rooms = {
  F: ["Fitzroy", "Fitzroy"],
  A: ["Carlton A", "Carlton A"],
  B: ["Carlton B", "Carlton B"],
  C: ["Carlton C", "Carlton C"],
  AB: ["Carlton A + B", "Carlton A + B"],
  BC: ["Carlton B + C", "Carlton B + C"],
  ABC: ["Carlton Full Ballroom — A + B + C", "Salle de bal Carlton — A + B + C"],
};

const inch = 25.4;
const small = { w: 48 * inch, h: 30 * inch };
const large = { w: 96 * inch, h: 30 * inch };
// TEMPORARY silhouettes for preview only. Replace preview(w,h) with { w, h }
// when measured. Default seat counts for the three dining tables come from the brief.
const preview = (w, h) => ({ w, h, temporary: true });
export const furniture = {
  round: { name: ["Round table", "Table ronde"], w: 60 * inch, h: 60 * inch, seats: 8, circle: true },
  small: { name: ["Small table", "Petite table"], ...small, seats: 4 },
  large: { name: ["Large table", "Grande table"], ...large, seats: 8 },
  chair: { name: ["Banquet chair", "Chaise"], ...preview(460, 485) },
  buffet: { name: ["Buffet table", "Buffet"], ...large, seats: 0 },
  registration: { name: ["Registration", "Accueil"], ...large, seats: 0 },
  cake: { name: ["Cake table", "Table à gâteau"], ...small, seats: 0 },
  gift: { name: ["Gift table", "Table à cadeaux"], ...small, seats: 0 },
  bar: { name: ["Bar", "Bar"], ...preview(2100, 900) },
  head: { name: ["Head table", "Table d’honneur"], ...large, seats: 4, side: "top" },
  floor: { name: ["Dance floor", "Piste de danse"], ...preview(4000, 4000), custom: true },
  stage: { name: ["External stage", "Scène externe"], ...preview(3600, 1800), custom: true },
};
// No manufacturer specifications available yet. Equipment preview symbols are
// deliberately schematic. Set orientation in degrees clockwise and add notes above.
export const equipment = {
  screenL: { name: ["Large screen", "Grand écran"], ...preview(2800, 240), screen: true },
  screenS: { name: ["Small screen", "Petit écran"], ...preview(1800, 240), screen: true },
  projector: { name: ["Projector", "Projecteur"], ...preview(360, 270) },
  stand: { name: ["Projector table", "Table de projection"], ...preview(700, 600) },
  tv: { name: ["TV display", "Téléviseur"], ...preview(1400, 320) },
  speaker: { name: ["Speaker", "Haut-parleur"], ...preview(420, 420) },
  mic: { name: ["Microphone stand", "Pied de micro"], ...preview(375, 375), circle: true },
  podium: { name: ["Podium", "Lutrin"], ...preview(650, 520) },
  board: { name: ["Flip chart / whiteboard", "Tableau"], ...preview(900, 450) },
};
export const library = { ...furniture, ...equipment };
// Pair data for the linked projector. Measure image width (not casing) and
// effective lens throw ratio. The fallback distances are TEMPORARY examples.
export const projection = {
  screenL: { imageWidth: null, throwRatio: null, previewDistance: 3500 },
  screenS: { imageWidth: null, throwRatio: null, previewDistance: 2500 },
};
// TEMPORARY layout spacing, never used as an approved clearance requirement.
export const spacing = {
  chairGap: 65,
  edge: 1550,
  banquetPitch: 3100,
  aisle: 1600,
  row: 900,
  seat: 620,
  trainingRow: 1900,
  trainingGap: 650,
  serviceInset: 1000,
};
export const grid = { step: 500, snap: 100 };
// Editor input bounds only. These never imply venue inventory or seating approval.
export const limits = { seats: 40, length: 50000, minCustom: 100 };
export const contact = "events@owomanagement.ca";
export const disclaimer = "Proposed event layout. Final configuration is subject to venue review and approval.";
