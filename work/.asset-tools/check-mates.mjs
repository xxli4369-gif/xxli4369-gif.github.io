import assert from "node:assert/strict";
import { object, worldData, prepare } from "../project-results/world-model.js";
import {
  normalizeMate,
  solveMates,
  mateLabel,
  matesOf,
  addMate,
  removeMate,
  releaseMates,
  mateReport,
  MAX_MATES,
} from "../project-results/mates.js";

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

// --- Stacked mates: distance, angle, coaxial, conflicts and remaining DOF ---
const stackedRef = () => object("box", "w1", { w: 1, h: 0.6, d: 0.7, x: 1.3, y: 0.5, z: 0.7, yaw: 45 });
const stackedChild = (extra = {}) => object("box", "w2", { w: 0.2, h: 0.1, d: 0.2, parent: "w1", ...extra });

// Distance: same face-to-face spacing as contact, but orientation is untouched.
let distanceDoc = worldData({
  items: [stackedRef(), stackedChild({ yaw: 30, mate: { type: "distance", axis: "y", sign: 1, value: 0.12 } })],
});
prepare(distanceDoc, A);
let dc = distanceDoc.items[1];
near(dc.y, 0.72, 1e-9);
near(dc.x, 0, 1e-9);
near(dc.z, 0, 1e-9);
assert.equal(dc.yaw, 30, "distance mate keeps the part's authored orientation");
assert.equal(mateReport.get("w2").dof, 3, "distance fixes 3 translations only");
assert.match(mateLabel(dc.mate), /面间距 120\.0 mm/);
const distanceX = worldData({
  items: [stackedRef(), stackedChild({ mate: { type: "distance", axis: "x", sign: -1, value: 0.04 } })],
});
prepare(distanceX, A);
near(distanceX.items[1].x, -0.64, 1e-9);
assert.equal(normalizeMate({ type: "distance", axis: "y", sign: 1, value: -1 }), null);
assert.equal(mateLabel({ type: "distance", axis: "x", sign: -1, value: 0.04 }), "X− 左面距离 · 面间距 40.0 mm");
console.log("OK: distance mate keeps surface spacing, centres other axes and leaves rotation free");

// Angle: constrains one rotational axis and leaves translation / other axes alone.
let angleDoc = worldData({
  items: [stackedRef(), stackedChild({ yaw: 10, bank: 12, incline: 18, mate: { type: "angle", axis: "y", value: 75 } })],
});
prepare(angleDoc, A);
let ac = angleDoc.items[1];
assert.equal(ac.yaw, 75);
assert.equal(ac.bank, 12);
assert.equal(ac.incline, 18);
assert.equal(mateReport.get("w2").dof, 5, "angle fixes a single rotation DOF");
assert.equal(mateLabel(ac.mate), "绕 Y 轴角度 · 75.0°");
assert.equal(normalizeMate({ type: "angle", axis: "y", value: 181 }), null);
console.log("OK: angle mate sets the chosen relative rotation and fills one DOF");

// Coaxial: collapse the other two centre coordinates and tilt rotations, keep
// sliding along the axis and spinning about it.
const coax = (axis, extra = {}) =>
  worldData({ items: [stackedRef(), stackedChild({ x: 0.4, y: 0.15, z: 0.3, yaw: 25, bank: 12, incline: 9, mate: { type: "coaxial", axis }, ...extra })] });
let cy = coax("y");
prepare(cy, A);
let cc = cy.items[1];
near(cc.x, 0, 1e-9);
near(cc.z, 0, 1e-9);
near(cc.y, 0.15, 1e-9);
assert.equal(cc.yaw, 25);
assert.equal(cc.bank, 0);
assert.equal(cc.incline, 0);
assert.equal(mateReport.get("w2").dof, 2);
let cx = coax("x");
prepare(cx, A);
cc = cx.items[1];
near(cc.y, 0.25, 1e-9);
near(cc.z, 0, 1e-9);
near(cc.x, 0.4, 1e-9);
assert.equal(cc.bank, 12, "X-axis coaxial leaves the spin about X (bank) free");
assert.equal(cc.incline, 0);
assert.equal(cc.yaw, 0);
let cz = coax("z");
prepare(cz, A);
cc = cz.items[1];
near(cc.x, 0, 1e-9);
near(cc.y, 0.25, 1e-9);
near(cc.z, 0.3, 1e-9);
assert.equal(cc.incline, 9, "Z-axis coaxial leaves the spin about Z (incline) free");
assert.equal(cc.bank, 0);
assert.equal(cc.yaw, 0);
assert.match(mateLabel(cz.items[1].mate), /同轴/);
console.log("OK: coaxial keeps one slide + one spin DOF for each of X/Y/Z");

// Stacking: distance + angle coexist; the union of fixed DOFs is reported.
let combined = worldData({
  items: [stackedRef(), stackedChild({ yaw: 0, mates: [
    { type: "distance", axis: "y", sign: 1, value: 0.05 },
    { type: "angle", axis: "x", value: 15 },
  ] })],
});
prepare(combined, A);
cc = combined.items[1];
near(cc.y, 0.65, 1e-9);
assert.equal(cc.bank, 15, "the X-axis angle lands on the editor's 绕 X field (bank)");
assert.equal(cc.incline, 0);
assert.equal(cc.yaw, 0);
assert.equal(matesOf(cc).length, 2);
assert.equal(cc.mate, cc.mates[0], "legacy mate field mirrors the first list entry");
let info = mateReport.get("w2");
assert.equal(info.count, 2);
assert.equal(info.dof, 2);
assert.deepEqual(info.conflicts, []);
assert.deepEqual(info.redundant, []);
console.log("OK: distance + angle stack on one part and report 2 / 6 DOF remaining");

// Conflict: a centre offset that disagrees with the already locked X position
// is ignored, the first constraint stays solved and the clash is reported.
let conflict = worldData({
  items: [stackedRef(), stackedChild({ mates: [
    { type: "face", axis: "y", sign: 1, gap: 0 },
    { type: "center", axis: "x", offset: 0.3 },
  ] })],
});
prepare(conflict, A);
cc = conflict.items[1];
near(cc.x, 0, 1e-9);
near(cc.y, 0.6, 1e-9);
info = mateReport.get("w2");
assert.equal(info.conflicts.length, 1);
assert.match(info.conflicts[0], /冲突/);
assert.match(info.conflicts[0], /第 2 条/);
assert.equal(info.dof, 0);
console.log("OK: conflicting mate is reported and ignored instead of silently overriding the first");

// Redundant: a centre-y mate that asks for exactly the same value as the face
// mate is consistent but over-constrained.
let redundant = worldData({
  items: [stackedRef(), stackedChild({ mates: [
    { type: "face", axis: "y", sign: 1, gap: 0 },
    { type: "center", axis: "y", offset: 0.35 },
  ] })],
});
prepare(redundant, A);
info = mateReport.get("w2");
assert.equal(info.conflicts.length, 0);
assert.equal(info.redundant.length, 1);
assert.match(info.redundant[0], /过约束/);
near(redundant.items[1].y, 0.6, 1e-9);
const angleClash = worldData({
  items: [stackedRef(), stackedChild({ mates: [
    { type: "angle", axis: "y", value: 30 },
    { type: "angle", axis: "y", value: 45 },
  ] })],
});
prepare(angleClash, A);
assert.equal(angleClash.items[1].yaw, 30);
assert.equal(mateReport.get("w2").conflicts.length, 1);
console.log("OK: duplicate constraint is flagged as over-constrained; conflicting angles keep the first");

// Persistence round-trip and per-object helpers.
const roundTrip = JSON.parse(JSON.stringify(combined));
const reloaded = worldData(roundTrip);
prepare(reloaded, A);
assert.equal(matesOf(reloaded.items[1]).length, 2);
assert.equal(reloaded.items[1].bank, 15);
near(reloaded.items[1].y, 0.65, 1e-9);
const edited = object("box", "w3", { w: 0.2, h: 0.1, d: 0.2, parent: "w1" });
addMate(edited, { type: "distance", axis: "y", sign: 1, value: 0.05 });
addMate(edited, { type: "angle", axis: "x", value: 15 });
assert.equal(matesOf(edited).length, 2);
removeMate(edited, 0);
assert.equal(matesOf(edited).length, 1);
assert.equal(edited.mates[0].type, "angle");
assert.equal(edited.mate.type, "angle");
releaseMates(edited);
assert.equal(matesOf(edited).length, 0);
assert.equal(edited.mate, null);
const full = object("box", "w4", { w: 0.2, h: 0.1, d: 0.2, parent: "w1" });
for (let i = 0; i < MAX_MATES; i++) addMate(full, { type: "angle", axis: "y", value: i * 5 });
assert.throws(() => addMate(full, { type: "angle", axis: "y", value: 99 }), /最多保存/);
console.log("OK: stacked mates serialise, reload, add/remove, cap at 8 and clear both mirrors");

// Moving or rotating the reference part keeps the local constraint satisfied
// and the same remaining-DOF count. The child follows in world space.
let following = worldData({
  items: [stackedRef(), stackedChild({ yaw: 0, mates: [
    { type: "distance", axis: "y", sign: 1, value: 0.05 },
    { type: "angle", axis: "y", value: 30 },
  ] })],
});
let scene = prepare(following, A);
const first = scene.states.get("w2");
const startX = first.x, startZ = first.z;
near(first.y, 0.5 + 0.65, 1e-7);
following.items[0].x += 0.6;
following.items[0].yaw = 135;
scene = prepare(following, A);
const moved = scene.states.get("w2");
assert.ok(Math.hypot(moved.x - startX, moved.z - startZ) > 0.05, "child world position follows the moved reference");
assert.ok(Math.abs(((moved.yaw - 135 * Math.PI / 180) - 30 * Math.PI / 180 + Math.PI * 3) % (Math.PI * 2) - Math.PI) < 1e-6,
  "child world yaw follows reference yaw plus the 30 degree angle mate");
near(moved.y, 0.5 + 0.65, 1e-7);
assert.equal(mateReport.get("w2").dof, 2);
assert.equal(solveMates(following.items), 0);
console.log("OK: moving/rotating the reference updates the child world pose and preserves the DOF count");
