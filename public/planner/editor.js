import { rooms, revision, library, grid, limits } from "./venue.js";
import { roomFor, make, validate, table, dimensions, throwDistance, placeObject } from "./model.js";
import { layout, templates } from "./templates.js";
import { viewport } from "./viewport.js";
import { $, setup, cards, indicators, properties, totals, tr, warnings } from "./ui.js";

const root = document.getElementById("planner-root");
const storage = "1876-layout-" + revision;
const past = [],
  future = [];
const action = (key) => root.querySelector('[data-action="' + key + '"]');
const mobile = matchMedia("(max-width: 980px)");
setup();

function initial() {
  try {
    const draft = JSON.parse(localStorage.getItem(storage));
    if (
      draft &&
      Object.hasOwn(rooms, draft.key) &&
      Object.hasOwn(templates, draft.template) &&
      Array.isArray(draft.items) &&
      draft.items.every(
        (o) =>
          Object.hasOwn(library, o.type) &&
          [o.x, o.y, o.angle].every(Number.isFinite) &&
          Number.isInteger(o.seats) &&
          o.seats >= 0 &&
          o.seats <= limits.seats &&
          typeof o.label === "string" &&
          ["w", "h", "distance"].every(
            (k) => o[k] === undefined || (Number.isFinite(o[k]) && o[k] > 0 && o[k] <= limits.length),
          ),
      )
    )
      return draft;
  } catch {
    /* Storage may be disabled. */
  }
  return layout("ABC", "banquet");
}
const editor = {
  state: initial(),
  selected: -1,
  options: { grid: false, snap: false, beams: true, numbers: true },
  snapshot: () => structuredClone(editor.state),
  select(index) {
    editor.selected = index;
    inspect();
    if (index < 0) $("inspector").scrollTop = 0;
    view.repaint();
  },
  reveal() {
    if (!mobile.matches) $("inspector").scrollTop = 0;
  },
  preview() {
    editor.issues = validate(editor.room, editor.state.items);
    warnings(editor.issues);
  },
  commit(before, preserveFields = false) {
    past.push(before);
    if (past.length > 80) past.shift();
    future.length = 0;
    refresh(preserveFields);
  },
};
const view = viewport($("canvas"), editor, tr);
const selected = () => editor.state.items[editor.selected];
function inspect() {
  $("inspector").classList.toggle("pl-selected", !!selected());
  properties(editor.state, editor.selected);
  action("edit").disabled = !selected();
}
function refresh(preserveFields = false) {
  const { state, options } = editor;
  editor.room = roomFor(state.key);
  $("room").value = state.key;
  $("template").value = state.template;
  for (const key of ["grid", "snap"]) action(key).setAttribute("aria-pressed", options[key]);
  for (const input of root.querySelectorAll("[data-option]")) input.checked = options[input.dataset.option];
  action("undo").disabled = !past.length;
  action("redo").disabled = !future.length;
  indicators(editor);
  totals(state);
  if (!preserveFields) inspect();
  else {
    const o = selected();
    $("picker").selectedOptions[0].textContent = editor.selected + 1 + ". " + tr(library[o.type].name) + " " + o.label;
    if (library[o.type].custom)
      $("properties").querySelector(".pl-fine").textContent =
        dimensions(o).w +
        " × " +
        dimensions(o).h +
        " mm" +
        (library[o.type].temporary ? tr([" • Temporary", " • Provisoire"]) : "");
  }
  if (editor.selected < 0) $("inspector").scrollTop = 0;
  editor.preview();
  view.repaint();
  try {
    localStorage.setItem(storage, JSON.stringify(state));
  } catch {
    $("status").textContent = tr([
      "This browser could not save your draft.",
      "Impossible de sauvegarder le plan dans ce navigateur.",
    ]);
  }
}
function change(fn) {
  const before = editor.snapshot();
  fn();
  editor.commit(before);
}
function history(from, to) {
  if (!from.length) return;
  to.push(editor.snapshot());
  const old = editor.state.key;
  editor.state = from.pop();
  editor.selected = -1;
  if (old !== editor.state.key) view.fit();
  refresh();
}
function start(key, template) {
  change(() => {
    editor.selected = -1;
    editor.state = layout(key, template);
    view.fit();
  });
}

let opener;
function close() {
  if ($("dialog").open) {
    $("dialog").close();
    return;
  }
  if (!root.dataset.panel) return;
  delete root.dataset.panel;
  root.querySelector(".pl-shade").hidden = true;
  for (const el of root.querySelectorAll(".pl-panel,.pl-center")) el.inert = false;
  opener?.focus({ preventScroll: true });
}
function panel(id, scrollTo) {
  if (!mobile.matches) return;
  opener = document.activeElement;
  root.dataset.panel = id;
  root.querySelector(".pl-shade").hidden = false;
  for (const el of root.querySelectorAll(".pl-panel,.pl-center")) el.inert = el !== $(id);
  $(id).querySelector("button").focus({ preventScroll: true });
  $(id).scrollTop = scrollTo ? $(scrollTo).offsetTop - 60 : 0;
}
mobile.addEventListener("change", close);

function add(type, source) {
  const { room, state } = editor;
  const o = source ? { ...source } : make(type, room.w / 2, room.h / 2);
  if (table(o) && (o.seats || source)) {
    let n = 1;
    while (state.items.some((v) => v.label === String(n))) n++;
    o.label = String(n);
  }
  if (!source && library[type].screen) o.y = (room.h - throwDistance(type)) / 2;
  const placed = placeObject(room, state.items, o, !!source);
  change(() => {
    editor.selected = state.items.push(placed) - 1;
  });
  close();
  editor.reveal();
  $("canvas").focus({ preventScroll: true });
}
const actions = {
  undo: () => history(past, future),
  redo: () => history(future, past),
  reset: () => start(editor.state.key, "empty"),
  rotate: () =>
    change(() => {
      selected().angle = (selected().angle + 45) % 360;
    }),
  remove: () =>
    change(() => {
      editor.state.items.splice(editor.selected, 1);
      editor.selected = -1;
    }),
  duplicate: () => add(selected().type, selected()),
  plus: () => view.magnify(1.25),
  minus: () => view.magnify(0.8),
  fit: view.fit,
  measurements: () => $("dialog").showModal(),
  library: () => panel("library"),
  summary: () => panel("inspector"),
  edit: () => panel("inspector", "properties"),
  close,
};
root.addEventListener("click", (e) => {
  const target = e.target.closest("[data-action],[data-add],[data-tab],[data-select]");
  if (!target || view.busy()) return;
  const { action: key, add: type, tab, select } = target.dataset;
  if (type) return add(type);
  if (tab) return cards(tab);
  if (select !== undefined) {
    editor.select(+select);
    editor.reveal();
    return;
  }
  if (key === "snap" || key === "grid") {
    editor.options[key] = !editor.options[key];
    target.setAttribute("aria-pressed", editor.options[key]);
    indicators(editor);
    view.repaint();
    return;
  }
  actions[key]?.();
  if (key === "rotate") action("rotate")?.focus({ preventScroll: true });
});

root.addEventListener("change", (e) => {
  const input = e.target,
    { field, option } = input.dataset;
  if (input === $("room")) return start(input.value, editor.state.template);
  if (input === $("template")) return start(editor.state.key, input.value);
  if (input === $("picker")) {
    editor.select(+input.value);
    if (!mobile.matches) {
      editor.reveal();
      $("canvas").focus({ preventScroll: true });
    }
    return;
  }
  if (option) {
    editor.options[option] = input.checked;
    view.repaint();
    return;
  }
  if (!field || !selected()) return;
  let value = input.value;
  if (input.type === "number") {
    if (!value) return inspect();
    value = Math.min(+input.max, Math.max(+input.min, +value));
    if (field === "seats") value = Math.round(value);
  }
  // Preserve active controls on blur so the next button's click still fires.
  input.value = value;
  if (selected()[field] === value) return;
  const before = editor.snapshot();
  selected()[field] = value;
  editor.commit(before, true);
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.matches("input[data-field]")) {
    e.target.blur();
    if (!mobile.matches) $("canvas").focus({ preventScroll: true });
    return;
  }
  if (e.key === "Escape") {
    if ($("dialog").open) return;
    if (root.dataset.panel) close();
    else editor.select(-1);
    return;
  }
  if (view.busy() || !root.contains(e.target) || e.target.matches("input,select") || $("dialog").open) return;
  const ctrl = e.ctrlKey || e.metaKey,
    key = e.key.toLowerCase();
  if (ctrl && key === "z") {
    e.preventDefault();
    return e.shiftKey ? actions.redo() : actions.undo();
  }
  if (ctrl && key === "y") {
    e.preventDefault();
    return actions.redo();
  }
  if (!selected()) return;
  if (ctrl && key === "d") {
    e.preventDefault();
    return actions.duplicate();
  }
  if (key === "delete" || key === "backspace") {
    e.preventDefault();
    return actions.remove();
  }
  if (key === "r" && !ctrl) return actions.rotate();
  const delta = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
  if (delta) {
    e.preventDefault();
    const step = e.shiftKey ? grid.step : editor.options.snap ? grid.snap : 10;
    change(() => {
      selected().x += delta[0] * step;
      selected().y += delta[1] * step;
    });
  }
});

$("download").addEventListener("click", async () => {
  $("download").disabled = true;
  try {
    const { download } = await import("./export.js");
    await download(editor.snapshot(), editor.options.numbers, tr);
    $("status").textContent = tr([
      "PNG ready. Attach it to your email for venue review.",
      "PNG prêt. Joignez-le à votre courriel pour examen.",
    ]);
  } catch {
    $("status").textContent = tr([
      "Could not create the PNG. Please retry.",
      "Impossible de créer le PNG. Veuillez réessayer.",
    ]);
  } finally {
    $("download").disabled = false;
  }
});
refresh();
$("download").disabled = false;
