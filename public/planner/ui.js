import { rooms, library, furniture, equipment, restrictions, contact, grid, projection, limits } from "./venue.js";
import { dimensions, table, throwDistance, summary, make } from "./model.js";
import { templates } from "./templates.js";
import { thumbnail } from "./drawing.js";

const fr = document.documentElement.lang.startsWith("fr");
export const tr = (pair) => pair[fr ? 1 : 0];
const t = (en, french) => tr([en, french]);
const esc = (s) => String(s).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;");
export const $ = (id) => document.getElementById("pl-" + id);
const paths = {
  undo: "M9 5 4 10l5 5M4 10h10a6 6 0 0 1 0 12",
  redo: "M15 5l5 5-5 5m5-5H10a6 6 0 0 0 0 12",
  reset: "M4 4v6h6M4 10a8 8 0 1 1 1 7",
  grid: "M3 3h18v18H3zM3 12h18M12 3v18",
  snap: "M4 4v10a8 8 0 0 0 16 0V4h-5v10a3 3 0 0 1-6 0V4zM4 9h5m6 0h5",
  minus: "M5 12h14",
  plus: "M5 12h14M12 5v14",
  fit: "M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6",
  close: "M5 5l14 14M5 19 19 5",
  rotate: "M20 10a8 8 0 1 0-2 8M20 4v6h-6",
  duplicate: "M9 9h12v12H9zM5 15H3V3h12v2",
  remove: "M4 6h16m-14 0 1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7",
  edit: "M4 16 17 3l4 4L8 20l-5 1zM14 6l4 4",
  info: "M12 11v6m0-10v.5M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0",
  list: "M8 6h13M8 12h13M8 18h13M3 6h1M3 12h1M3 18h1",
  seats:
    "M16 20v-2a5 5 0 0 0-5-5H8a5 5 0 0 0-5 5v2M13 7a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0M17 4a3 3 0 0 1 0 6m1 4q4 1 3 6",
  room: "M4 4h16v16H4zM4 12h8V4m0 8v8",
};
const icon = (id) =>
  `<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[id]}"/></svg>`;
const button = (id, label, show = false, svg = id) =>
  `<button data-action="${id}" title="${label}" aria-label="${label}">${icon(svg)}${show ? label : ""}</button>`;
const options = (dict) =>
  Object.entries(dict)
    .map(
      ([key, value]) =>
        `<option value="${key}">${tr(value)}${restrictions.conditionalRooms.includes(key) ? t(" (check availability)", " (à confirmer)") : ""}</option>`,
    )
    .join("");
const select = (key, title, choices) => `<label>${title}<select id="pl-${key}">${options(choices)}</select></label>`;
const check = (key, title) => `<label class="pl-check"><input type="checkbox" data-option="${key}">${title}</label>`;
const name = (type) => tr(library[type].name);
const measure = (o) => {
  const { w, h } = dimensions(o);
  const n = (v) => Number(v.toFixed(1));
  return (library[o.type].circle ? "Ø " + n(w) : n(w) + " × " + n(h)) + " mm";
};
const temp = t("Temporary", "Provisoire");
const close = button("close", t("Close", "Fermer"));
const tab = (id, title) => `<button data-tab="${id}" aria-pressed="${id === "furniture"}">${title}</button>`;
const listButton = button("summary", t("Summary", "Résumé"), true, "list");

export function setup() {
  document.getElementById("planner-root").innerHTML = `
    <div class="pl-work">
      <div class="pl-shade" data-action="close" hidden></div>
      <aside id="pl-library" class="pl-panel" aria-label="${t("Room and objects", "Salle et objets")}">
        <div class="pl-mobile pl-top"><strong>${t("Room & objects", "Salle et objets")}</strong>${close}</div>
        <div class="pl-fields">
          ${select("room", t("Room", "Salle"), rooms)}
          ${select("template", t("Starting layout", "Plan de départ"), templates)}
        </div>
        <div class="pl-tabs">${tab("furniture", t("Furniture", "Mobilier"))}${tab("equipment", t("Equipment", "Équipement"))}</div>
        <div class="pl-cards" id="pl-cards"></div>
      </aside>
      <div class="pl-center">
        <div class="pl-mobile pl-top">
          <button data-action="library">${icon("room")}<span id="pl-current"></span></button>
          <button data-action="summary">${icon("seats")}<span id="pl-mobile-count"></span></button>
        </div>
        <div class="pl-toolbar">
          <div>${button("undo", t("Undo", "Annuler"))}${button("redo", t("Redo", "Rétablir"))}
          ${button("reset", t("Reset", "Vider"), true)}</div>
          <div>${button("grid", t("Grid", "Grille"), true)}${button("snap", t("Snap", "Aimant"), true)}</div>
        </div>
        <div class="pl-board">
          <canvas tabindex="0" id="pl-canvas" aria-label="${t("Floor plan. Select an object from the list and use arrow keys to move it.", "Plan. Choisissez un objet dans la liste et déplacez-le avec les flèches.")}"></canvas>
          <div class="pl-zoom">${button("minus", t("Zoom out", "Réduire"))}<span id="pl-percent"></span>${button("plus", t("Zoom in", "Agrandir"))}${button("fit", t("Fit room", "Centrer"))}</div>
          <div id="pl-warnings" aria-live="polite"></div>
        </div>
        <div class="pl-caption">
          <button data-action="measurements">${icon("info")}<span id="pl-dim"></span></button>
          <span id="pl-scale"></span>
        </div>
        <div class="pl-mobile pl-dock">
          ${button("library", t("Add", "Ajouter"), true, "plus")}
          ${button("edit", t("Edit", "Modifier"), true)}
          ${listButton}
        </div>
      </div>
      <aside id="pl-inspector" class="pl-panel" aria-label="${t("Layout details", "Détails du plan")}">
        <div class="pl-mobile pl-top"><strong>${t("Layout details", "Détails du plan")}</strong>${close}</div>
        <div id="pl-totals" aria-live="polite"></div>
        <div id="pl-properties"></div>
        <div class="pl-view">
          ${check("numbers", t("Table labels", "Noms des tables"))}
          ${check("beams", t("Projection area", "Zone de projection"))}
        </div>
      </aside>
    </div>
    <div class="pl-meta">
      <p>${t("Drag to arrange. Drag empty space to pan. Scroll or pinch to zoom.", "Faites glisser un objet ou le fond du plan. Zoomez avec la molette ou deux doigts.")}</p>
      <p>${t("Attach your downloaded PNG to an email to", "Joignez le fichier PNG téléchargé à un courriel à")} <a class="text-link" href="mailto:${contact}?subject=1876%20%E2%80%93%20${fr ? "Plan%20de%20salle" : "Event%20layout"}">${contact}</a></p>
    </div>
    <p id="pl-status" role="status"></p>
    <dialog id="pl-dialog" aria-labelledby="pl-title">
      <div class="pl-top"><h2 id="pl-title">${t("Temporary measurements", "Mesures provisoires")}</h2>${close}</div>
      <div id="pl-notes"></div>
    </dialog>`;
  cards("furniture");
}

export function cards(category) {
  document.querySelectorAll("[data-tab]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.tab === category));
  const entries = Object.entries(category === "furniture" ? furniture : equipment);
  $("cards").innerHTML = entries
    .map(([type, d]) => {
      const info = restrictions.notes[type]
        ? tr(restrictions.notes[type])
        : d.temporary
          ? temp
          : t(d.seats ? d.seats + " seats" : "", d.seats ? d.seats + " places" : "") || measure({ type });
      return `<button data-add="${type}" title="${name(type)} • ${measure({ type })}${d.temporary ? " • " + temp : ""}">
      <canvas width="210" height="122" aria-hidden="true"></canvas><span>${name(type)}</span><small>${info}${d.temporary && restrictions.notes[type] ? " • " + temp : ""}</small></button>`;
    })
    .join("");
  for (const b of $("cards").children) thumbnail(b.firstElementChild, make(b.dataset.add, 0, 0), tr);
  $("cards").scrollTop = 0;
}

const row = (label, value) => `<div class="pl-row"><span>${label}</span><strong>${value}</strong></div>`;
export function totals(state) {
  const s = summary(state.items);
  const conditional = restrictions.conditionalRooms.includes(state.key);
  $("current").textContent = tr(rooms[state.key]) + (conditional ? t(" • check availability", " • à confirmer") : "");
  $("mobile-count").textContent = s.guests;
  $("totals").innerHTML = `
    <div class="pl-hero">
      <h2>${t("Layout summary", "Résumé du plan")}</h2>
      <div class="pl-guest">${icon("seats")}<strong>${s.guests}</strong> ${t("guest seats", "places invités")}</div>
      <p>${tr(rooms[state.key])}</p>
    </div>
    <div class="pl-stats">
      ${conditional ? `<p class="pl-alert">${t("Subject to operational availability.", "Sous réserve de disponibilité opérationnelle.")}</p>` : ""}
      ${row(t("Round tables", "Tables rondes"), s.rounds)}
      ${row(t("Rectangular tables", "Tables rectangulaires"), s.rectangles)}
      ${row(t("Total chairs", "Total des chaises"), s.chairs)}
      ${s.guests !== s.chairs ? row(t("Non-guest chairs", "Autres chaises"), s.chairs - s.guests) : ""}
      ${s.equipment.length ? s.equipment.map((type) => row(name(type), s.counts[type])).join("") : row(t("Equipment", "Équipement"), "—")}
      <p class="pl-fine">${t("Guest seats are not an approved occupancy limit.", "Les places ne constituent pas une capacité autorisée.")}</p>
    </div>`;
}
const numeric = (key, label, value, min, max) =>
  `<label>${label}<input data-field="${key}" type="number" step="any" min="${min}" max="${max}" value="${Number(value.toFixed(1))}"></label>`;
const choices = (key, label, value, values) =>
  `<label>${label}<select data-field="${key}">${Object.entries(values)
    .map(([k, v]) => `<option value="${k}" ${k === value ? "selected" : ""}>${tr(v)}</option>`)
    .join("")}</select></label>`;
export function properties(state, index) {
  const o = state.items[index];
  const picker = `<label>${t("Selected object", "Objet sélectionné")}
    <select id="pl-picker"><option value="-1">${t("Select an object", "Choisir un objet")}</option>${state.items
      .map(
        (v, i) =>
          `<option value="${i}" ${i === index ? "selected" : ""}>${i + 1}. ${name(v.type)} ${esc(v.label)}</option>`,
      )
      .join("")}</select></label>`;
  if (!o) {
    $("properties").innerHTML =
      picker +
      `<p class="pl-fine">${t("Select an object on the plan or in the list to edit its details.", "Choisissez un objet dans le plan ou la liste pour le modifier.")}</p>`;
    return;
  }
  const def = library[o.type],
    pair = projection[o.type],
    { w, h } = dimensions(o);
  $("properties").innerHTML =
    picker +
    `
    <div class="pl-actions">
      ${button("rotate", t("Rotate 45°", "Tourner de 45°"))}
      ${button("duplicate", t("Duplicate", "Dupliquer"))}
      ${button("remove", t("Delete", "Supprimer"))}
    </div>
    <p class="pl-fine">${measure(o)}${def.temporary ? " • " + temp : ""}${table(o) && library.chair.temporary ? t(" • temporary chairs", " • chaises provisoires") : ""}</p>
    ${restrictions.notes[o.type] ? `<p>${tr(restrictions.notes[o.type])}</p>` : ""}
    ${Number.isFinite(restrictions.inventory[o.type]) ? row(t("In stock", "En stock"), restrictions.inventory[o.type]) : ""}
    ${table(o) ? `<label>${t("Name or number", "Nom ou numéro")}<input data-field="label" value="${esc(o.label)}" maxlength="24"></label>` : ""}
    <div class="pl-pair">
      ${numeric("angle", t("Rotation °", "Angle °"), o.angle, -360, 360)}
      ${table(o) ? numeric("seats", t("Seats", "Places"), o.seats, 0, limits.seats) : ""}
    </div>
    ${table(o) && !def.circle ? choices("side", t("Seating", "Disposition"), o.side, { both: ["Both sides", "Deux côtés"], top: ["Top only", "Haut"], bottom: ["Bottom only", "Bas"] }) : ""}
    ${o.type === "chair" || table(o) ? choices("role", t("Chairs for", "Chaises pour"), o.role, { guest: ["Guests", "Invités"], staff: ["Staff", "Personnel"], speaker: ["Speakers", "Conférenciers"], other: ["Other", "Autre"] }) : ""}
    ${def.custom ? `<div class="pl-pair">${numeric("w", t("Width mm", "Largeur mm"), w, limits.minCustom, limits.length)}${numeric("h", t("Depth mm", "Profondeur mm"), h, limits.minCustom, limits.length)}</div>` : ""}
    ${pair ? numeric("distance", t("Throw distance (mm)", "Distance de projection (mm)"), o.distance ?? throwDistance(o.type), 1, limits.length) + `<p class="pl-fine">${t("Linked projector and table.", "Projecteur et table liés.")} ${!pair.imageWidth || !pair.throwRatio ? t("Temporary distance.", "Distance provisoire.") : ""}</p>` : ""}
    <div class="pl-pair">${numeric("x", "X (mm)", o.x, -limits.length, limits.length)}${numeric("y", "Y (mm)", o.y, -limits.length, limits.length)}</div>`;
}

export function warnings(issues) {
  const messages = {
    overlap: t("Objects overlap", "Chevauchement"),
    outside: t("Outside the room", "Hors de la salle"),
    fixed: t("Fixed element blocked", "Obstacle fixe"),
    door: t("Door obstructed", "Porte obstruée"),
    gap: t("Narrow passage", "Passage étroit"),
    projection: t("Projection obstructed", "Projection obstruée"),
  };
  const html = [...issues]
    .map(([key, ids]) => {
      const id = key.split(":")[1];
      const message = id ? name(id) + t(" exceeds stock", " en quantité insuffisante") : messages[key];
      return `<button data-select="${[...ids][0]}">${message} (${ids.size})</button>`;
    })
    .join("");
  if ($("warnings").innerHTML !== html) $("warnings").innerHTML = html;
}
export function indicators(editor) {
  const { room, options } = editor;
  $("dim").textContent =
    (room.temporary ? t("Temporary measurements", "Mesures provisoires") : t("Measurements", "Mesures")) +
    " · " +
    room.w / 1000 +
    " × " +
    room.h / 1000 +
    " m";
  $("scale").textContent = [options.grid ? "▦ " + grid.step + " mm" : "", options.snap ? "⊹ " + grid.snap + " mm" : ""]
    .filter(Boolean)
    .join("  ·  ");
  const notes = [];
  if (room.temporary)
    notes.push(
      t(
        "The room outline, partitions, windows, doors and fixed obstacles are illustrative.",
        "Le contour, les cloisons, les fenêtres, les portes et les obstacles fixes sont indicatifs.",
      ),
    );
  if (Object.values(library).some((d) => d.temporary))
    notes.push(
      t("Temporary footprints", "Dimensions provisoires") +
        " — " +
        Object.keys(library)
          .filter((k) => library[k].temporary)
          .map(name)
          .join(", "),
    );
  if (Object.values(projection).some((p) => !p.throwRatio || !p.imageWidth))
    notes.push(
      t(
        "Projection distances and image widths are temporary until equipment specifications are confirmed.",
        "Les distances de projection et largeurs d’image sont provisoires en attendant les caractéristiques techniques.",
      ),
    );
  notes.push(
    t(
      "Template spacing and chair placement are illustrative. Only confirmed inventory and clearance limits trigger warnings. This is not a fire safety or accessibility assessment.",
      "Les espacements sont indicatifs. Seules les limites confirmées déclenchent des alertes. Ce plan ne constitue pas une évaluation de sécurité incendie ou d’accessibilité.",
    ),
  );
  $("notes").innerHTML = notes.map((n) => `<p>${n}</p>`).join("");
}
