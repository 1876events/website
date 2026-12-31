import { rooms, library, contact, disclaimer, projection, restrictions } from "./venue.js";
import { bounds, parts, polygon, summary, roomFor } from "./model.js";
import { draw } from "./drawing.js";

export function temporaryNotes(room, items, tr) {
  const notes = [];
  if (room.temporary) notes.push(tr(["room, doors & fixed elements", "salle, portes et éléments fixes"]));
  const counts = summary(items).counts;
  for (const key of Object.keys(counts)) {
    if (library[key].temporary) notes.push(tr(library[key].name));
    const pair = projection[key];
    if (pair && (!pair.throwRatio || !pair.imageWidth))
      notes.push(tr(["projection distance", "distance de projection"]));
  }
  return [...new Set(notes)];
}

export async function renderPNG(state, numbers, tr) {
  const { key, items } = state,
    room = roomFor(key),
    totals = summary(items);
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  const c = canvas.getContext("2d");
  const font = ' "Hanken Grotesk", sans-serif';
  const lines = [...Object.entries(totals.counts).map(([type, n]) => n + " × " + tr(library[type].name))];
  const notes = temporaryNotes(room, items, tr);
  const rows = Math.ceil(lines.length / 4);
  canvas.width = 3000;
  canvas.height = 2310 + rows * 56;
  const W = canvas.width,
    H = canvas.height;
  const write = (msg, x, y, size, width, color = "#262d32", serif = false) => {
    c.font = serif ? `450 ${size}px Newsreader, Georgia, serif` : "500 " + size + "px" + font;
    c.fillStyle = color;
    c.fillText(msg, x, y, width);
  };
  c.fillStyle = "#f5f2ea";
  c.fillRect(0, 0, W, H);
  c.fillStyle = "#262d32";
  c.fillRect(0, 0, W, 242);
  c.fillStyle = "#c59b47";
  c.fillRect(0, 242, W, 8);
  write("1876  /  BANQUETS & CONFERENCE CENTRE", 100, 84, 42, 1550, "#e2bf7f");
  write(tr(rooms[key]), 100, 190, 86, 2050, "#fffdf7", true);
  c.textAlign = "right";
  write(totals.guests + " " + tr(["guest seats", "places invités"]), 2900, 139, 68, 690, "#fffdf7");
  c.textAlign = "left";
  // Include overhanging items, even when the editor is zoomed in or panned.
  const b = bounds([{ x: 0, y: 0 }, { x: room.w, y: room.h }, ...items.flatMap((o) => parts(o).flatMap(polygon))]);
  const k = Math.min(2640 / (b.right - b.left), 1350 / (b.bottom - b.top));
  draw(
    c,
    room,
    items,
    { k, x: 1540 - (k * (b.left + b.right)) / 2, y: 1040 - (k * (b.top + b.bottom)) / 2, font: 39, numbers },
    tr,
  );
  c.fillStyle = "#fffdf8";
  c.fillRect(0, 1810, W, H - 1810);
  write(tr(["Furniture & equipment", "Mobilier et équipement"]), 100, 1890, 58, 1700, undefined, true);
  write(
    tr(["Guest seating is not approved occupancy.", "Le nombre de places ne constitue pas une capacité autorisée."]),
    1750,
    1880,
    34,
    1150,
  );
  lines.forEach((s, i) => write(s, 100 + (i % 4) * 705, 1960 + Math.floor(i / 4) * 56, 39, 685));
  const flags = [];
  if (totals.counts.stage) flags.push(tr(restrictions.notes.stage));
  if (restrictions.conditionalRooms.includes(key))
    flags.push(tr(["Room subject to availability", "Salle selon disponibilité"]));
  if (flags.length) write(flags.join("   •   "), 100, H - 290, 38, 2800);
  if (notes.length)
    write(
      tr(["Temporary measurements — ", "Mesures provisoires — "]) + notes.join(", "),
      100,
      H - 222,
      38,
      2800,
      "#865820",
    );
  write(disclaimer, 100, H - 135, 43, 2800);
  write("1876events.ca     /     " + contact, 100, H - 57, 40, 2800, "#786132");
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("PNG"))), "image/png"),
  );
}
export async function download(state, numbers, tr) {
  const png = await renderPNG(state, numbers, tr);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(png);
  a.download = "1876-" + state.key + "-layout.png";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
