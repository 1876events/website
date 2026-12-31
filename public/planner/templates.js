import { furniture as f, spacing as s } from "./venue.js";
import { make, roomFor, table, validate } from "./model.js";

export const templates = {
  banquet: ["Banquet dinner", "Banquet"],
  ceremony: ["Wedding ceremony", "Cérémonie de mariage"],
  cocktail: ["Cocktail reception", "Cocktail"],
  classroom: ["Classroom training", "Formation en classe"],
  theatre: ["Theatre seating", "Théâtre"],
  boardroom: ["Boardroom meeting", "Conseil"],
  u: ["U-shaped meeting", "En U"],
  empty: ["Empty room", "Salle vide"],
};

export function layout(key, template) {
  const room = roomFor(key),
    items = [];
  const { w, h } = room,
    cx = w / 2,
    cy = h / 2;
  const add = (type, x, y, opts) => items.push(make(type, x, y, opts));
  const row = (n, pitch, center, fn) => {
    for (let i = 0; i < n; i++) fn(center + (i - (n - 1) / 2) * pitch, i);
  };
  // Keep a perimeter for the door swings. These are editable examples,
  // not occupancy targets or verified passage widths.
  if (template === "banquet") {
    const wide = w >= f.floor.w + 4 * s.banquetPitch;
    if (wide) {
      add("floor", cx, cy + s.row / 2);
      add("head", cx, s.serviceInset);
      for (const center of [(w - f.floor.w) / 4, w - (w - f.floor.w) / 4])
        row(2, s.banquetPitch, center, (x) => row(3, s.banquetPitch, cy, (y) => add("round", x, y)));
    } else {
      const cols = Math.max(1, Math.floor(w / s.banquetPitch));
      const rows = Math.max(1, Math.floor((h - s.edge) / s.banquetPitch));
      row(rows, s.banquetPitch, cy, (y) => row(cols, s.banquetPitch, cx, (x) => add("round", x, y)));
    }
  }
  if (template === "ceremony" || template === "theatre") {
    const ceremony = template === "ceremony";
    const aisle = ceremony ? s.aisle * 1.4 : s.aisle;
    const seats = Math.floor((w - aisle - s.edge) / (2 * s.seat));
    const rows = Math.floor((h - 2 * s.edge) / s.row);
    row(rows, s.row, cy, (y) => {
      for (let i = 0; i < seats; i++)
        for (const sign of [-1, 1]) add("chair", cx + sign * (aisle / 2 + (i + 0.5) * s.seat), y);
    });
    add(ceremony ? "small" : "podium", cx, s.serviceInset, { seats: 0, angle: 180 });
  }
  if (template === "cocktail") {
    add("bar", cx, s.serviceInset);
    add("buffet", s.serviceInset, cy, { angle: 90 });
    add("gift", w - s.serviceInset, cy, { angle: 90 });
    row(Math.max(1, Math.floor((w - 2 * s.edge) / s.banquetPitch)), s.banquetPitch, cx, (x) => {
      for (const y of [h / 3, (h * 2) / 3]) add("round", x, y, { seats: 0 });
    });
  }
  if (template === "classroom") {
    const pitch = f.large.w + s.trainingGap;
    const cols = Math.max(1, Math.floor((w - s.edge) / pitch));
    row(Math.floor((h - 2 * s.edge) / s.trainingRow), s.trainingRow, cy, (y) =>
      row(cols, pitch, cx, (x) => add("large", x, y, { seats: 4, side: "bottom" })),
    );
    add("board", cx, s.serviceInset, { angle: 180 });
  }
  if (template === "boardroom" || template === "u") {
    const u = template === "u";
    const n = Math.max(1, Math.floor((h - 2 * s.edge - (u ? f.large.h : 0)) / f.large.w));
    const offset = u ? (f.large.w - f.large.h) / 2 : f.large.h / 2;
    row(n, f.large.w, cy - (u ? f.large.h / 2 : 0), (y) => {
      for (const sign of [-1, 1]) add("large", cx + sign * offset, y, { angle: sign * 90, seats: 4, side: "top" });
    });
    if (u) add("large", cx, cy + (n * f.large.w) / 2, { seats: 4, side: "bottom" });
  }
  // Remove any candidates that land on an exit or existing structure.
  const issues = validate(room, items);
  let number = 1;
  const usable = items.filter((o, i) => !["door", "outside", "fixed"].some((k) => issues.get(k)?.has(i)));
  for (const o of usable) if (table(o) && o.seats && o.type !== "head") o.label = String(number++);
  return { key, template, items: usable };
}
