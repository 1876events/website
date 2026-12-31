import { sections, library, equipment, projection, restrictions, spacing } from "./venue.js";

export const radians = (a) => (a * Math.PI) / 180;
export function local(parent, x, y, angle = 0) {
  const a = radians(parent.angle),
    c = Math.cos(a),
    s = Math.sin(a);
  return { x: parent.x + x * c - y * s, y: parent.y + x * s + y * c, angle: parent.angle + angle };
}

export function roomFor(key) {
  const room = {
    key,
    w: 0,
    h: sections[key[0]].h,
    doors: [],
    fixed: [],
    windows: [],
    leftPartition: key.startsWith("B") || key.startsWith("C"),
    rightPartition: key.endsWith("A") || key.endsWith("B"),
  };
  for (const id of key) {
    const section = sections[id];
    room.temporary ||= section.temporary;
    for (const [side, at, w, leaves, inset = 0, reverse] of section.doors) {
      const horizontal = side === "top" || side === "bottom";
      const x = horizontal ? at + w / 2 : side === "left" ? inset : section.w - inset;
      const y = !horizontal ? at + w / 2 : side === "top" ? inset : section.h - inset;
      const angle = { top: 0, bottom: 180, left: -90, right: 90 }[side];
      const origin = { x: x + room.w, y, angle };
      room.doors.push({
        ...origin,
        w,
        leaves,
        reverse: !!reverse !== (side === "bottom" || side === "left"),
        zone: { ...local(origin, 0, w / leaves / 2), w, h: w / leaves },
      });
    }
    for (const [x, y, w, h] of section.fixed) room.fixed.push({ x: room.w + x + w / 2, y: y + h / 2, w, h, angle: 0 });
    for (const [x, w] of section.windows) room.windows.push([room.w + x, w]);
    room.w += section.w;
  }
  return room;
}

export function make(type, x, y, options = {}) {
  const def = library[type];
  return {
    type,
    x,
    y,
    angle: def.orientation ?? 0,
    seats: def.seats ?? 0,
    side: def.side ?? "both",
    role: "guest",
    label: "",
    ...options,
  };
}
export const dimensions = (o) => ({ w: o.w ?? library[o.type].w, h: o.h ?? library[o.type].h });
export const table = (o) => library[o.type].seats !== undefined;
export function throwDistance(type) {
  const p = projection[type];
  return p.imageWidth && p.throwRatio ? p.imageWidth * p.throwRatio : p.previewDistance;
}

// Children are derived, never stored. Moving, cloning or deleting the parent
// therefore always includes all its chairs and any linked projection equipment.
export function parts(o) {
  const { w, h } = dimensions(o);
  const result = [{ ...o, w, h }];
  function add(type, x, y, angle) {
    result.push({ type, ...dimensions({ type }), ...local(o, x, y, angle), role: o.role });
  }
  if (projection[o.type]) {
    const distance = o.distance ?? throwDistance(o.type);
    add("stand", 0, distance, 0);
    // Throw is measured to the lens on the front edge, not the case centre.
    add("projector", 0, distance + library.projector.h / 2, 0);
  }
  const gap = spacing.chairGap + library.chair.h / 2;
  if (o.type === "round") {
    for (let i = 0; i < o.seats; i++) {
      const a = (360 * i) / o.seats;
      add("chair", -Math.sin(radians(a)) * (w / 2 + gap), Math.cos(radians(a)) * (w / 2 + gap), a);
    }
  } else if (table(o)) {
    const top = o.side === "both" ? Math.floor(o.seats / 2) : o.side === "top" ? o.seats : 0;
    for (const [n, sign] of [
      [top, -1],
      [o.seats - top, 1],
    ]) {
      for (let i = 0; i < n; i++) add("chair", w * ((i + 0.5) / n - 0.5), (h / 2 + gap) * sign, sign === 1 ? 0 : 180);
    }
  }
  return result;
}
export function beam(o) {
  const p = projection[o.type];
  const half = (p.imageWidth ?? library[o.type].w) / 2;
  return [local(o, -half, 0), local(o, half, 0), local(o, 0, o.distance ?? throwDistance(o.type))];
}
export function polygon(p) {
  const w = p.w / 2,
    h = p.h / 2;
  if (library[p.type]?.circle)
    return Array.from({ length: 32 }, (_, i) =>
      local(p, w * Math.cos((i * Math.PI) / 16), h * Math.sin((i * Math.PI) / 16)),
    );
  return [local(p, -w, -h), local(p, w, -h), local(p, w, h), local(p, -w, h)];
}
export function bounds(points) {
  const xs = points.map((p) => p.x),
    ys = points.map((p) => p.y);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}
export function hit(o, point, tolerance = 0) {
  return parts(o).some((p) => {
    const { x, y } = local({ x: 0, y: 0, angle: -p.angle }, point.x - p.x, point.y - p.y);
    return library[p.type].circle
      ? Math.hypot(x, y) <= p.w / 2 + tolerance
      : Math.abs(x) <= p.w / 2 + tolerance && Math.abs(y) <= p.h / 2 + tolerance;
  });
}
export function summary(items) {
  const counts = {};
  let guests = 0,
    rectangles = 0;
  for (const o of items) {
    if (table(o) && o.type !== "round") rectangles++;
    for (const p of parts(o)) {
      counts[p.type] = (counts[p.type] || 0) + 1;
      if (p.type === "chair" && p.role === "guest") guests++;
    }
  }
  return {
    counts,
    guests,
    rectangles,
    chairs: counts.chair || 0,
    rounds: counts.round || 0,
    equipment: Object.keys(counts).filter((type) => equipment[type]),
  };
}

const shape = (points) => ({ ...bounds(points), points });
function near(a, b, gap) {
  return a.right + gap > b.left && b.right + gap > a.left && a.bottom + gap > b.top && b.bottom + gap > a.top;
}
// Separating axes of the two convex footprints, including rotated chairs.
function overlaps(a, b) {
  if (!near(a, b, 0)) return false;
  for (const points of [a.points, b.points]) {
    for (let i = 0; i < points.length; i++) {
      const u = points[i],
        v = points[(i + 1) % points.length];
      const project = (p) => (p.x - u.x) * (u.y - v.y) + (p.y - u.y) * (v.x - u.x);
      const ap = a.points.map(project),
        bp = b.points.map(project);
      if (Math.max(...ap) <= Math.min(...bp) + 1e-5 || Math.max(...bp) <= Math.min(...ap) + 1e-5) return false;
    }
  }
  return true;
}

// Test just the new group against cached obstacles. The full validator still
// runs after placement, including warnings that users are free to ignore.
export function placeObject(room, items, object, duplicate = false) {
  const obstacles = [...items.flatMap(parts), ...room.fixed, ...room.doors.map((d) => d.zone)].map((p) =>
    shape(polygon(p)),
  );
  const cones = items.filter((o) => projection[o.type]).map((o) => shape(beam(o)));
  const group = parts({ ...object, x: 0, y: 0 }).map((p) => polygon(p));
  const box = bounds(group.flat());
  const pitch = Math.max(spacing.seat / 2, Math.min(box.right - box.left, box.bottom - box.top) / 3);
  const candidates = [];
  for (let x = -box.left; x <= room.w - box.right; x += pitch)
    for (let y = -box.top; y <= room.h - box.bottom; y += pitch)
      candidates.push({ x: Math.round(x), y: Math.round(y) });
  const distance = (p) => Math.hypot(p.x - object.x, p.y - object.y);
  candidates.sort((a, b) => distance(a) - distance(b));
  if (!duplicate) candidates.unshift({ x: object.x, y: object.y });
  let fallback;
  for (const { x, y } of candidates) {
    if (x + box.left < 0 || x + box.right > room.w || y + box.top < 0 || y + box.bottom > room.h) continue;
    const occupied = group.map((points) => shape(points.map((p) => ({ x: x + p.x, y: y + p.y }))));
    if (occupied.some((a) => obstacles.some((b) => overlaps(a, b)))) continue;
    fallback ??= { x, y };
    if (occupied.some((a) => cones.some((b) => overlaps(a, b)))) continue;
    if (projection[object.type]) {
      const cone = shape(beam({ ...object, x, y }));
      if (obstacles.some((b) => overlaps(cone, b))) continue;
    }
    return { ...object, x, y };
  }
  return { ...object, ...(fallback ?? (duplicate ? { x: object.x + spacing.seat, y: object.y + spacing.seat } : {})) };
}
function tooClose(a, b, limit) {
  if (!near(a, b, limit)) return false;
  function vertexEdge(p, q) {
    return p.points.some((v) =>
      q.points.some((s, i) => {
        const e = q.points[(i + 1) % q.points.length],
          dx = e.x - s.x,
          dy = e.y - s.y;
        const t = Math.max(0, Math.min(1, ((v.x - s.x) * dx + (v.y - s.y) * dy) / (dx * dx + dy * dy)));
        return Math.hypot(v.x - s.x - t * dx, v.y - s.y - t * dy) < limit;
      }),
    );
  }
  return vertexEdge(a, b) || vertexEdge(b, a);
}

export function validate(room, items, rules = restrictions) {
  const issues = new Map();
  function flag(key, ...ids) {
    if (!issues.has(key)) issues.set(key, new Set());
    for (const id of ids) issues.get(key).add(id);
  }
  const doors = room.doors.map((d) => shape(polygon(d.zone)));
  const fixed = room.fixed.map((f) => shape(polygon(f)));
  const beams = items.flatMap((o, i) => (projection[o.type] ? [{ ...shape(beam(o)), i }] : []));
  const bodies = items.flatMap((o, i) => parts(o).map((p) => ({ ...shape(polygon(p)), i, type: p.type })));
  const gap = rules.clearance ?? 0;
  bodies.sort((a, b) => a.left - b.left);
  for (const [index, a] of bodies.entries()) {
    if (a.left < -0.001 || a.top < -0.001 || a.right > room.w + 0.001 || a.bottom > room.h + 0.001)
      flag("outside", a.i);
    if (doors.some((d) => overlaps(a, d))) flag("door", a.i);
    if (fixed.some((f) => overlaps(a, f))) flag("fixed", a.i);
    if (gap && fixed.some((f) => tooClose(a, f, gap))) flag("gap", a.i);
    for (const b of beams) if (b.i !== a.i && overlaps(a, b)) flag("projection", a.i, b.i);
    for (let j = index + 1; j < bodies.length && bodies[j].left < a.right + gap; j++) {
      const b = bodies[j];
      if (
        a.i === b.i &&
        projection[items[a.i].type] &&
        [a.type, b.type].includes("projector") &&
        [a.type, b.type].includes("stand")
      )
        continue;
      if (overlaps(a, b)) flag("overlap", a.i, b.i);
      else if (gap && a.i !== b.i && tooClose(a, b, gap)) flag("gap", a.i, b.i);
    }
  }
  for (const [type, n] of Object.entries(summary(items).counts)) {
    const limit = rules.inventory[type];
    if (Number.isFinite(limit) && n > limit) for (const b of bodies) if (b.type === type) flag("limit:" + type, b.i);
  }
  return issues;
}
