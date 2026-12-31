import { draw } from "./drawing.js";
import { hit } from "./model.js";
import { grid } from "./venue.js";

// Screen-space camera only. Model coordinates always remain in millimetres.
export function viewport(canvas, editor, tr) {
  const c = canvas.getContext("2d"),
    pointers = new Map();
  let zoom = 1,
    dx = 0,
    dy = 0,
    camera,
    drag,
    pinch,
    scheduled;
  const origin = () => ({ x: canvas.clientWidth / 2, y: canvas.clientHeight / 2 });
  function transform() {
    const { w, h } = editor.room,
      centre = origin();
    const font = canvas.clientWidth < 540 ? 11 : 13;
    const margin = font * 4.8;
    const k = Math.max(0.001, Math.min((canvas.clientWidth - margin) / w, (canvas.clientHeight - 126) / h)) * zoom;
    return { k, x: centre.x + font * 0.65 + dx - (w * k) / 2, y: centre.y - 6 + dy - (h * k) / 2, font };
  }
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
      camera = transform();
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
  const observer = new ResizeObserver(repaint);
  observer.observe(canvas);
  function fit() {
    zoom = 1;
    dx = dy = 0;
    repaint();
  }
  function magnify(factor, at = origin(), target = at) {
    const before = transform();
    zoom = Math.max(0.35, Math.min(8, zoom * factor));
    const after = transform();
    dx += target.x - after.x - ((at.x - before.x) * after.k) / before.k;
    dy += target.y - after.y - ((at.y - before.y) * after.k) / before.k;
    repaint();
  }
  function point(e) {
    const b = canvas.getBoundingClientRect();
    return { x: e.clientX - b.left, y: e.clientY - b.top };
  }
  function pair() {
    const [a, b] = pointers.values();
    return {
      distance: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
      center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  }
  function finish() {
    if (drag?.moved && drag.object) editor.commit(drag.before);
    else if (drag?.object) editor.reveal();
    drag = null;
  }
  canvas.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || !camera) return;
    canvas.setPointerCapture(e.pointerId);
    const p = point(e);
    pointers.set(e.pointerId, p);
    if (pointers.size > 1) {
      finish();
      pinch = pair();
      return;
    }
    const { k, x, y } = camera;
    const world = { x: (p.x - x) / k, y: (p.y - y) / k };
    const items = editor.state.items;
    let i = items.findLastIndex((o) => hit(o, world));
    if (i < 0 && e.pointerType === "touch") i = items.findLastIndex((o) => hit(o, world, 8 / k));
    const object = items[i];
    drag = { start: p, object, x: object?.x ?? dx, y: object?.y ?? dy, before: object ? editor.snapshot() : null };
    editor.select(i);
    canvas.style.cursor = object ? "grabbing" : "move";
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!pointers.has(e.pointerId)) return;
    const p = point(e);
    pointers.set(e.pointerId, p);
    if (pointers.size > 1) {
      const current = pair();
      magnify(current.distance / pinch.distance, pinch.center, current.center);
      pinch = current;
      return;
    }
    if (!drag) return;
    const x = p.x - drag.start.x,
      y = p.y - drag.start.y;
    if (!drag.moved && Math.hypot(x, y) < 3) return;
    drag.moved = true;
    if (drag.object) {
      const snap = (v) => (editor.options.snap ? Math.round(v / grid.snap) * grid.snap : Math.round(v));
      drag.object.x = snap(drag.x + x / camera.k);
      drag.object.y = snap(drag.y + y / camera.k);
      editor.preview();
    } else {
      dx = drag.x + x;
      dy = drag.y + y;
    }
    repaint();
  });
  function end(e) {
    if (!pointers.delete(e.pointerId)) return;
    if (pointers.size >= 2) pinch = pair();
    else {
      finish();
      canvas.style.cursor = "";
    }
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) canvas.addEventListener(type, end);
  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      magnify(Math.exp(-e.deltaY * 0.0015), point(e));
    },
    { passive: false },
  );
  return { fit, magnify, repaint, busy: () => pointers.size > 0 };
}
