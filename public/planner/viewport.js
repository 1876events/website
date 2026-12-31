import { draw } from "./drawing.js";
import { hit } from "./model.js";
import { grid } from "./venue.js";

// The rulers extend 2.17 font heights beyond the top and left walls.
// Fit both axes with one scale so furniture keeps its physical proportions.
export function fitRoom(room, width, height, zoom = 1) {
  const font = width < 540 ? 11 : 13;
  const ruler = Math.ceil(2.2 * font);
  const padding = Math.max(8, Math.min(16, Math.min(width, height) * 0.025));
  const available = (size) => Math.max(1, size - ruler - 2 * padding);
  const k = Math.min(available(width) / room.w, available(height) / room.h) * zoom;
  return { k, x: (width + ruler - room.w * k) / 2, y: (height + ruler - room.h * k) / 2, font };
}

// Screen-space camera only. Model coordinates always remain in millimetres.
export function viewport(canvas, editor, tr) {
  const c = canvas.getContext("2d"),
    pointers = new Map();
  let zoom = 1,
    camera,
    drag,
    pinch,
    scheduled;
  function repaint() {
    if (scheduled) return;
    scheduled = requestAnimationFrame(() => {
      scheduled = null;
      const ratio = Math.min(devicePixelRatio, 3);
      const w = canvas.clientWidth,
        h = canvas.clientHeight;
      if (!w || !h) return;
      if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) {
        canvas.width = Math.round(w * ratio);
        canvas.height = Math.round(h * ratio);
      }
      c.setTransform(ratio, 0, 0, ratio, 0, 0);
      c.clearRect(0, 0, w, h);
      camera = fitRoom(editor.room, w, h, zoom);
      draw(
        c,
        editor.room,
        editor.state.items,
        { ...camera, ...editor.options, selected: editor.selected, issues: editor.issues },
        tr,
      );
      document.getElementById("pl-percent").textContent = Math.round(zoom * 100) + "%";
    });
  }
  const observer = new ResizeObserver(fit);
  observer.observe(canvas);
  function fit() {
    zoom = 1;
    repaint();
  }
  function magnify(factor) {
    zoom = Math.max(0.35, Math.min(8, zoom * factor));
    repaint();
  }
  function point(e) {
    const b = canvas.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  }
  function pinchDistance() {
    const [a, b] = pointers.values();
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  }
  function objectAt(p, touch = false) {
    const { k, x, y } = camera;
    const world = { x: (p.x - x) / k, y: (p.y - y) / k };
    const items = editor.state.items;
    const index = items.findLastIndex((o) => hit(o, world));
    return index < 0 && touch ? items.findLastIndex((o) => hit(o, world, 8 / k)) : index;
  }
  function finish() {
    if (drag?.moved) editor.commit(drag.before);
    else if (drag) editor.reveal();
    drag = null;
    canvas.style.cursor = "";
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !camera) return;
    canvas.setPointerCapture(e.pointerId);
    const p = point(e);
    pointers.set(e.pointerId, p);
    if (pointers.size > 1) {
      finish();
      pinch = pinchDistance();
      return;
    }
    const i = objectAt(p, e.pointerType === "touch");
    editor.select(i);
    const object = editor.state.items[i];
    if (!object) return;
    drag = { start: p, object, x: object.x, y: object.y, before: editor.snapshot() };
    canvas.style.cursor = "grabbing";
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) {
      if (camera && !pointers.size && e.pointerType === "mouse")
        canvas.style.cursor = objectAt(point(e)) < 0 ? "" : "grab";
      return;
    }
    const p = point(e);
    pointers.set(e.pointerId, p);
    if (pointers.size > 1) {
      const current = pinchDistance();
      magnify(current / pinch);
      pinch = current;
      return;
    }
    if (!drag) return;
    const x = p.x - drag.start.x,
      y = p.y - drag.start.y;
    if (!drag.moved && Math.hypot(x, y) < 3) return;
    drag.moved = true;
    const snap = (v) => (editor.options.snap ? Math.round(v / grid.snap) * grid.snap : Math.round(v));
    drag.object.x = snap(drag.x + x / camera.k);
    drag.object.y = snap(drag.y + y / camera.k);
    editor.preview();
    repaint();
  });
  function end(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size >= 2) pinch = pinchDistance();
    else finish();
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(type, end);
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      magnify(Math.exp(-e.deltaY * 0.0015));
    },
    { passive: false },
  );
  return { fit, magnify, repaint, busy: () => pointers.size > 0 };
}
