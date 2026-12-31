import test from "node:test";
import assert from "node:assert/strict";
import { rooms, library, projection } from "../public/planner/venue.js";
import {
  parts,
  roomFor,
  make,
  summary,
  hit,
  validate,
  throwDistance,
  polygon,
  bounds,
  placeObject,
} from "../public/planner/model.js";
import { layout, templates } from "../public/planner/templates.js";
import { temporaryNotes } from "../public/planner/export.js";
import { fitRoom } from "../public/planner/viewport.js";

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, actual + " ≠ " + expected);
test("automatic fit keeps both rulers and walls visible and zoom centred", () => {
  for (const key in rooms) {
    const room = roomFor(key);
    for (const [width, height] of [[286, 212], [356, 480], [786, 294], [714, 419], [920, 780]]) {
      const { x, y, k, font } = fitRoom(room, width, height);
      assert.ok(x >= 2.17 * font && y >= 2.17 * font);
      const right = width - x - room.w * k;
      const bottom = height - y - room.h * k;
      assert.ok(right >= 7 && bottom >= 7);
      assert.ok(Math.min(right, bottom) <= 17, "one dimension should fill the available space");
      const zoom = fitRoom(room, width, height, 2);
      close(zoom.k, k * 2);
      close(zoom.x + (room.w * zoom.k) / 2, x + (room.w * k) / 2);
      close(zoom.y + (room.h * zoom.k) / 2, y + (room.h * k) / 2);
    }
  }
});
test("table sizes stay in mm and rotation includes the attached chairs", () => {
  close(library.round.w, 1524);
  close(library.large.w, 2438.4);
  close(library.small.w, 1219.2);
  close(library.small.h, 762);
  close(library.large.h, 762);
  const original = make("large", 4000, 3000);
  const rotated = { ...original, angle: 90 };
  close(bounds(polygon(parts(rotated)[0])).right, 4381);
  parts(original).forEach((p, i) => {
    const r = parts(rotated)[i];
    close(r.x, 4000 - (p.y - 3000));
    close(r.y, 3000 + p.x - 4000);
    assert.ok(hit(rotated, r));
  });
  assert.equal(parts({ ...rotated, seats: 3, side: "bottom" }).length, 4);
});
test("guest counts exclude support chairs and include adjustable seating", () => {
  const items = [
    make("round", 0, 0),
    make("large", 0, 0, { role: "staff" }),
    make("small", 0, 0),
    make("chair", 0, 0, { role: "speaker" }),
    make("chair", 0, 0),
    make("round", 0, 0, { seats: 6 }),
  ];
  const totals = summary(items);
  assert.equal(totals.guests, 19);
  assert.equal(totals.chairs, 28);
  assert.equal(totals.rounds, 2);
  assert.equal(totals.rectangles, 2);
});
test("sections compose without internal partitions or duplicated exits", () => {
  const abc = roomFor("ABC"),
    bc = roomFor("BC"),
    ab = roomFor("AB");
  assert.equal(abc.w, roomFor("A").w + bc.w);
  assert.equal(abc.leftPartition || abc.rightPartition, false);
  assert.equal(ab.rightPartition, true);
  assert.equal(bc.leftPartition, true);
  assert.equal(abc.doors.length, roomFor("A").doors.length + bc.doors.length);
  assert.equal(bc.doors[0].x + roomFor("A").w, abc.doors[roomFor("A").doors.length].x);
});
test("all room-specific templates avoid walls, doors, obstacles and collisions", () => {
  for (const key in rooms)
    for (const t in templates) {
      const { items } = layout(key, t);
      assert.equal(items.length === 0, t === "empty", key + " " + t);
      const issues = validate(roomFor(key), items);
      for (const rule of ["outside", "fixed", "door", "overlap", "projection"])
        assert.ok(!issues.has(rule), [key, t, rule].join(" "));
    }
});
test("linked projection follows its parent and never accompanies a TV", () => {
  const screen = make("screenL", 4800, 3000, { angle: 90, distance: 2200 });
  const [, stand, projector] = parts(screen);
  close(stand.x, 2600);
  close(projector.y, 3000);
  close(projector.angle, 90);
  close(projector.x + projector.h / 2, stand.x);
  assert.ok(hit(screen, stand));
  const tv = make("tv", 1000, 1000);
  const items = [screen, tv];
  assert.deepEqual(summary(items).counts, { screenL: 1, stand: 1, projector: 1, tv: 1 });
  assert.ok(validate(roomFor("ABC"), [screen, make("chair", 3500, 3000)]).has("projection"));
  items.shift();
  assert.deepEqual(summary(items).counts, { tv: 1 });
  assert.equal(parts(tv).length, 1);
});
test("adding a table avoids the occupied centre and leaves existing items untouched", () => {
  const room = roomFor("ABC");
  const { items } = layout("ABC", "banquet");
  const before = structuredClone(items);
  const added = placeObject(room, items, make("small", room.w / 2, room.h / 2));
  assert.deepEqual(items, before);
  assert.equal(validate(room, [...items, added]).has("overlap"), false);
});
test("verified throw ratio × image width overrides preview distance", () => {
  const saved = projection.screenS;
  try {
    projection.screenS = { imageWidth: 2000, throwRatio: 1.65, previewDistance: 50 };
    close(throwDistance("screenS"), 3300);
    close(parts(make("screenS", 1200, 900))[1].y, 4200);
  } finally {
    projection.screenS = saved;
  }
});
test("unknown limits stay inactive and configured limits include linked inventory", () => {
  const room = roomFor("ABC");
  const items = [
    make("chair", 2500, 2500),
    make("chair", 2500 + library.chair.w + 1, 2500),
    make("screenS", 9000, 900),
  ];
  assert.equal(validate(room, items, { inventory: {}, clearance: null }).size, 0);
  const issues = validate(room, items, { inventory: { chair: 1, projector: 0 }, clearance: 100 });
  assert.deepEqual([...issues.get("limit:chair")], [0, 1]);
  assert.ok(issues.has("limit:projector"));
  assert.ok(issues.has("gap"));
});
test("warnings flag fixed elements, blocked exit, rotated overhang and overlapping chairs", () => {
  const room = roomFor("F");
  const blocked = room.doors[0].zone;
  const issues = validate(room, [
    make("chair", blocked.x, blocked.y),
    make("chair", 100, 100),
    make("large", 4500, 1000, { angle: 90 }),
    make("round", 4500, 5000, { seats: 18 }),
  ]);
  for (const key of ["outside", "door", "fixed", "overlap"]) assert.ok(issues.has(key), key);
});
test("export flags temporary measurements from children as well as the room", () => {
  const notes = temporaryNotes(
    roomFor("F"),
    [make("round", 3000, 3000), make("screenS", 4000, 1000)],
    (pair) => pair[0],
  );
  if (library.chair.temporary) assert.ok(notes.includes("Banquet chair"));
  if (library.projector.temporary) assert.ok(notes.includes("Projector"));
  if (roomFor("F").temporary) assert.ok(notes.some((s) => s.includes("doors")));
});
