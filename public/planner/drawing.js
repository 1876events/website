import { library, grid, projection } from "./venue.js";
import { parts, radians, beam, polygon, bounds, table } from "./model.js";

const ink = "#30393c",
  gold = "#ac843e",
  edge = "#9a845e",
  white = "#fffdf7";
const tau = 2 * Math.PI;
function paint(c, fill, stroke, line) {
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = line;
    c.stroke();
  }
}
function box(c, x, y, w, h, r, fill, stroke, line = 20) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  paint(c, fill, stroke, line);
}
function circle(c, x, y, r, fill, stroke, line = 20) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  paint(c, fill, stroke, line);
}
function line(c, x, y, x2, y2, color, width) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  paint(c, null, color, width);
}
function text(c, value, x, y, size, width, color = ink) {
  c.fillStyle = color;
  c.font = `600 ${size}px "Hanken Grotesk", sans-serif`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(value, x, y, width);
}
function place(c, p) {
  c.save();
  c.translate(p.x, p.y);
  c.rotate(radians(p.angle));
}
function wash(c, w, h, a, b) {
  const grad = c.createLinearGradient(-w / 2, -h / 2, w / 2, h / 2);
  grad.addColorStop(0, a);
  grad.addColorStop(1, b);
  return grad;
}

function chair(c, p) {
  const { w, h } = p;
  place(c, p);
  const guest = p.role === "guest";
  box(c, -w / 2 + 22, -h / 2 + 38, w, h, 95, "#17232426");
  box(c, -w / 2, -h / 2, w, h, 95, guest ? "#3d4a4c" : "#997033", "#303735", 17);
  box(
    c,
    -w * 0.4,
    -h * 0.42,
    w * 0.8,
    h * 0.65,
    75,
    wash(c, w, h, guest ? "#94a1a0" : "#f3d7a1", guest ? "#53605e" : "#ab8244"),
    "#ffffff55",
    12,
  );
  box(c, -w * 0.44, h * 0.26, w * 0.88, h * 0.19, 46, guest ? "#253439" : "#755023");
  line(c, -w * 0.31, h * 0.31, w * 0.31, h * 0.31, "#ebd9b4", 12);
  c.restore();
}
function tabletop(c, o, chairs, label) {
  const { w, h } = o,
    round = o.type === "round";
  place(c, o);
  const r = round ? w / 2 : 45;
  box(c, -w / 2 + 22, -h / 2 + 45, w, h, r, "#33261928");
  box(c, -w / 2, -h / 2, w, h, r, wash(c, w, h, "#fffefa", "#eadfc8"), edge, 24);
  box(c, -w / 2 + 44, -h / 2 + 44, w - 88, h - 88, Math.max(10, r - 44), null, "#cdb688", 12);
  c.restore();
  for (const p of chairs) {
    place(c, p);
    const y = -library.chair.h / 2 - 230;
    circle(c, 0, y, 117, "#faf8f0", "#b49a6b", 13);
    circle(c, 0, y, 75, "#ffffff", "#e0d5be", 9);
    for (const sign of [-1, 1]) line(c, sign * 150, y - 70, sign * 150, y + 85, edge, 16);
    c.restore();
  }
  place(c, o);
  if (round) {
    for (let i = 0; i < 10; i++) {
      c.rotate(tau / 10);
      circle(c, 0, 170, 72, i % 2 ? "#a4a68b" : "#758675");
    }
    circle(c, 0, 0, 185, white, gold, 18);
  } else if (o.type === "buffet") {
    for (let i = -1; i <= 1; i++) box(c, i * w * 0.3 - 250, -180, 500, 360, 70, "#b1b4aa", "#747a72");
  } else if (o.type === "cake") {
    circle(c, 0, 0, 260, "#f7e4bc", gold);
    circle(c, 0, 0, 155, white, gold);
  } else if (o.type === "gift") {
    box(c, -204, -205, 408, 410, 10, "#af9273");
    line(c, 0, -205, 0, 205, white, 48);
    line(c, -204, 0, 204, 0, white, 48);
  }
  if (label) {
    c.rotate(-radians(o.angle));
    const max = round ? w * 0.76 : Math.min(w * 0.84, h * 1.25);
    if (label.length > 2) box(c, -max / 2, -148, max, 296, 65, "#fffdf7ee");
    text(c, label, 0, 8, round ? 270 : 204, label.length <= 2 ? 340 : max * 0.94);
  }
  c.restore();
}
function symbol(c, p, name) {
  const { w, h, type } = p;
  place(c, p);
  const x = -w / 2,
    y = -h / 2;
  if (type === "floor" || type === "stage") {
    const floor = type === "floor";
    box(c, x, y, w, h, 15, floor ? "#e2c99d" : ink, ink);
    const cols = Math.ceil(w / 500),
      rows = Math.ceil(h / 500);
    for (let i = 0; i < cols; i++)
      for (let j = 0; j < rows; j++) {
        const a = x + (i * w) / cols,
          b = y + (j * h) / rows;
        box(c, a, b, w / cols, h / rows, 0, (i + j) % 2 ? "#ffffff17" : "#00000008", "#fffcf658", 12);
        if (floor)
          for (let k = 1; k <= 3; k++) {
            const dx = w / cols,
              dy = h / rows;
            if ((i + j) % 2) line(c, a + (dx * k) / 4, b, a + (dx * k) / 4, b + dy, "#aa814e48", 9);
            else line(c, a, b + (dy * k) / 4, a + dx, b + (dy * k) / 4, "#aa814e48", 9);
          }
      }
    box(c, x + 35, y + 35, w - 70, h - 70, 0, null, "#fff6d9", 18);
    text(c, name, 0, 0, Math.min(290, h * 0.4), w * 0.84, floor ? "#624526" : white);
  } else if (projection[type] || type === "tv") {
    if (type === "tv") box(c, -w * 0.24, y, w * 0.48, h, 40, "#757d7d");
    box(c, x, y, w, h * 0.55, 40, ink);
    box(c, x + 40, 0, w - 80, h * 0.35, 10, "#acd1d8", ink);
    for (const sign of [-1, 1]) box(c, w * sign * 0.44 - 40, y, 80, h, 20, ink);
  } else if (type === "mic") {
    circle(c, 0, 0, w / 2, ink);
    circle(c, 0, 0, w * 0.27, "#90999b");
    line(c, 0, 0, 0, y, ink, 50);
  } else if (type === "speaker") {
    box(c, x, y, w, h, 54, ink);
    circle(c, 0, 0, Math.min(w, h) * 0.36, "#141b20", "#889292");
    circle(c, 0, 0, w * 0.16, "#42494d");
  } else if (type === "projector") {
    box(c, x, y, w, h, 40, white, ink);
    box(c, -w * 0.18, y, w * 0.36, h * 0.3, 8, ink);
    for (let i = -1; i <= 1; i++) line(c, -w * 0.25, i * 36 + 36, w * 0.25, i * 36 + 36, ink, 15);
  } else {
    box(c, x, y, w, h, 45, type === "bar" ? "#856347" : "#b49b77", ink);
    box(c, x + 40, y + 40, w - 80, h * 0.53, 23, type === "board" ? white : "#eeddbc", ink);
    if (type === "bar") text(c, name, 0, 0, 260, w * 0.75);
    if (type === "podium") line(c, -w * 0.3, 0, w * 0.3, 0, ink, 44);
  }
  c.restore();
}

function object(c, o, numbers, tr) {
  const [main, ...children] = parts(o);
  if (table(o)) {
    for (const p of children) chair(c, p);
    const fallback = ["head", "registration"].includes(o.type) ? tr(library[o.type].name) : "";
    tabletop(c, main, children, (numbers && o.label) || fallback);
  } else if (o.type === "chair") chair(c, main);
  else for (const p of [main, ...children]) symbol(c, p, tr(library[p.type].name));
}
export function thumbnail(canvas, o, tr) {
  const c = canvas.getContext("2d");
  const b = bounds(parts(o).flatMap(polygon));
  const k = Math.min((canvas.width - 12) / (b.right - b.left), (canvas.height - 12) / (b.bottom - b.top));
  c.translate(canvas.width / 2, canvas.height / 2);
  c.scale(k, k);
  c.translate(-(b.left + b.right) / 2, -(b.top + b.bottom) / 2);
  object(c, o, false, tr);
}

function architecture(c, room, k, showGrid) {
  const { w, h } = room,
    wall = Math.max(110, 3 / k);
  box(c, wall * 0.6, wall, w, h, 0, "#41382218");
  box(c, 0, 0, w, h, 0, "#fffdf8");
  if (showGrid) {
    for (let x = grid.step; x < w; x += grid.step) line(c, x, 0, x, h, "#e9e5db", 0.8 / k);
    for (let y = grid.step; y < h; y += grid.step) line(c, 0, y, w, y, "#e9e5db", 0.8 / k);
  }
  box(c, 0, 0, w, h, 0, null, ink, wall);
  for (const [x, length] of room.windows) {
    line(c, x, 0, x + length, 0, "#c0d2d2", wall * 0.68);
    for (let j = 1; j < 4; j++)
      line(c, x + (j * length) / 4, -wall / 2, x + (j * length) / 4, wall / 2, ink, wall * 0.25);
  }
  for (const [active, x] of [
    [room.leftPartition, 0],
    [room.rightPartition, w],
  ])
    if (active) {
      c.setLineDash([180, 70]);
      line(c, x, 0, x, h, "#dab980", wall * 0.65);
      c.setLineDash([]);
    }
  for (const f of room.fixed) box(c, f.x - f.w / 2, f.y - f.h / 2, f.w, f.h, 0, "#767975", ink, 36);
  for (const d of room.doors) {
    place(c, d);
    line(c, -d.w / 2, 0, d.w / 2, 0, "#fffdf8", wall + 1 / k);
    for (let j = 0; j < d.leaves; j++) {
      c.save();
      if (d.leaves === 2 ? j : d.reverse) c.scale(-1, 1);
      c.translate(-d.w / 2, 0);
      const r = d.w / d.leaves;
      line(c, 0, 0, 0, r, ink, Math.max(42, 1 / k));
      c.beginPath();
      c.arc(0, 0, r, 0, Math.PI / 2);
      paint(c, null, "#808984", Math.max(16, 0.8 / k));
      c.restore();
    }
    c.restore();
  }
}
function measure(c, length, k, font, temp) {
  const size = font / k,
    offset = -1.55 * size;
  line(c, 0, offset, length, offset, "#999586", 1 / k);
  for (const x of [0, length]) line(c, x, offset - size * 0.3, x, offset + size * 0.3, "#878477", 1 / k);
  const label = (temp ? "≈ " : "") + Number((length / 1000).toFixed(3)) + " m";
  const width = Math.min(length * 0.8, size * (label.length * 0.54 + 1));
  box(c, (length - width) / 2, offset - size * 0.62, width, size * 1.24, 0, "#f5f2ea");
  text(c, label, length / 2, offset, size, width, "#63635d");
}
export function draw(c, room, items, view, tr) {
  const { k, x, y, selected = -1, issues = new Map(), numbers = true, font = 13 } = view;
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  architecture(c, room, k, view.grid);
  measure(c, room.w, k, font, room.temporary);
  c.save();
  c.translate(0, room.h);
  c.rotate(-Math.PI / 2);
  measure(c, room.h, k, font, room.temporary);
  c.restore();
  if (view.beams)
    for (const o of items)
      if (projection[o.type]) {
        const [a, b, d] = beam(o);
        c.beginPath();
        c.moveTo(a.x, a.y);
        c.lineTo(b.x, b.y);
        c.lineTo(d.x, d.y);
        c.closePath();
        c.setLineDash([6 / k, 5 / k]);
        paint(c, "#c69b4624", gold, 1.3 / k);
        c.setLineDash([]);
      }
  const flagged = new Set([...issues.values()].flatMap((ids) => [...ids]));
  for (const [i, o] of items.entries()) {
    object(c, o, numbers, tr);
    if (flagged.has(i) || i === selected) {
      const color = flagged.has(i) ? "#ad482e" : gold;
      for (const p of parts(o)) {
        place(c, p);
        if (library[p.type].circle) circle(c, 0, 0, p.w / 2 + 2 / k, null, color, 2 / k);
        else box(c, -p.w / 2 - 2 / k, -p.h / 2 - 2 / k, p.w + 4 / k, p.h + 4 / k, 60, null, color, 2 / k);
        c.restore();
      }
    }
  }
  c.restore();
}
