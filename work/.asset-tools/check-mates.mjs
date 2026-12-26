import assert from "node:assert/strict";
import { object, worldData, prepare } from "../project-results/world-model.js";
import { normalizeMate, solveMates, mateLabel } from "../project-results/mates.js";

const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) < tol, a + " vs " + b);
const A = { items: [], outputs: [], levels: new Map(), climate: new Map() };
const ref = object("box", "w1", { w: 1, h: 0.2, d: 0.4, x: 1.3, y: 0.5, z: 0.7, yaw: 45 });
const child = () => object("box", "w2", { w: 0.2, h: 0.1, d: 0.2, parent: "w1" });

let doc = worldData({ items: [ref, { ...child(), mate: { type: "face", axis: "y", sign: 1, gap: 0.01 } }] });
prepare(doc, A);
let c = doc.items[1];
near(c.x, 0); near(c.z, 0); near(c.y, 0.21); assert.equal(c.yaw, 0);
assert.equal(mateLabel(c.mate), "Y+ 顶面贴合 · 间隙 10.0 mm");
// Resize the reference part: the mated child must move to the new top face.
doc.items[0].h = 0.4;
prepare(doc, A);
near(c.y, 0.41);
c = doc.items[0];
c.w = 1.2;
prepare(doc, A);
near(doc.items[1].x, 0);
console.log("OK: face mate persists, follows parent size changes and centres on the face");

for (const [axis, sign, gap, expected, label] of [
  ["y", -1, 0.01, -0.11, "bottom"],
  ["x", 1, 0.01, 0.61, "right"],
  ["x", -1, 0, -0.6, "left"],
  ["z", 1, 0.02, 0.32, "front"],
  ["z", -1, 0.02, -0.32, "back"],
]) {
  const d = worldData({ items: [ref, { ...child(), mate: { type: "face", axis, sign, gap } }] });
  prepare(d, A);
  const m = d.items[1];
  near(m[axis], expected, 1e-8);
  for (const other of ["x", "y", "z"].filter((k) => k !== axis)) {
    const centered = other === "y" ? (d.items[0].h - m.h) / 2 : 0;
    near(m[other], centered, 1e-8);
  }
  assert.ok(mateLabel(m.mate).length > 0, label);
}
console.log("OK: all six faces clamp on the correct side and centre the remaining axes");

let centered = worldData({ items: [ref, { ...child(), mate: { type: "center", axis: "y", offset: 0.2 } }] });
prepare(centered, A);
near(centered.items[1].x, 0); near(centered.items[1].z, 0); near(centered.items[1].y, 0.25);
let offsetX = worldData({ items: [ref, { ...child(), yaw: 30, mate: { type: "center", axis: "x", offset: 0.3 } }] });
prepare(offsetX, A);
near(offsetX.items[1].x, 0.3); near(offsetX.items[1].z, 0); near(offsetX.items[1].y, 0.05);
assert.equal(offsetX.items[1].yaw, 30, "centre mate preserves the part's rotation");
assert.match(mateLabel(offsetX.items[1].mate), /中心对齐/);
console.log("OK: centred-axis mate supports offsets and preserves rotation");

assert.equal(normalizeMate(null), null);
assert.equal(normalizeMate({ type: "face", axis: "q", sign: 1, gap: 0 }), null);
assert.equal(normalizeMate({ type: "face", axis: "y", sign: 2, gap: 0 }), null);
assert.equal(normalizeMate({ type: "face", axis: "y", sign: 1, gap: 99 }), null);
assert.equal(normalizeMate({ type: "center", axis: "x", offset: NaN }), null);
const dyn = object("box", "w3", { dynamic: true, parent: "w1", mate: { type: "face", axis: "y", sign: 1, gap: 0 } });
assert.equal(dyn.mate, null);
const orphan = worldData({ items: [{ ...child(), parent: "missing", mate: { type: "face", axis: "y", sign: 1, gap: 0 } }] });
assert.equal(orphan.items[0].parent, "");
assert.equal(orphan.items[0].mate, null);
const resaved = worldData(JSON.parse(JSON.stringify(doc)));
prepare(resaved, A);
near(resaved.items[1].y, 0.41);
assert.equal(resaved.items[1].mate.type, "face");
assert.equal(solveMates(doc.items), 0, "second solve is idempotent");
const cycle = [{ id: "a", parent: "b", mate: {}, w: 1, h: 1, d: 1, x: 0, y: 0, z: 0 }, { id: "b", parent: "a", mate: {}, w: 1, h: 1, d: 1, x: 0, y: 0, z: 0 }];
assert.doesNotThrow(() => solveMates(cycle));
console.log("OK: mate validation, dynamic/orphan cleanup, serialisation, idempotence and malformed input are safe");
