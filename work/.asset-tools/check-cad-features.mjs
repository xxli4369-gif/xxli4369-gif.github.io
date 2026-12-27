import assert from "node:assert/strict";
import { roundedBox, hexPrism, cutFeature, shellFeature } from "../project-results/mesh-tools.js";
import { object, worldData, prepare } from "../project-results/world-model.js";
import {
  MATERIALS,
  materialPatch,
  materialMass,
  estimatedMass,
  volumeOf,
  designReview,
  designCsv,
} from "../project-results/cad-review.js";

const near = (a, b, tol = 1e-4) => assert.ok(Math.abs(a - b) < tol, a + " vs " + b);
const volume = (o) => volumeOf({ ...o, kind: "box", material: "" });

const rounded = roundedBox(0.8, 0.5, 0.6, 0.04);
assert.equal(rounded.w, 0.8);
assert.equal(rounded.h, 0.5);
assert.equal(rounded.d, 0.6);
assert.ok(rounded.mesh.length > 9);
assert.ok(volume(rounded) > 0.2 && volume(rounded) < 0.24);
const hex = hexPrism(0.6, 0.3, 0.6);
near(volume(hex), 0.6 * 0.3 * 0.6 * 0.75, 0.002);
console.log("OK: dimension-driven rounded box and hexagonal prism");

const blank = { kind: "box", w: 0.4, h: 0.2, d: 0.3 };
const base = 0.4 * 0.2 * 0.3;
const hole = cutFeature(blank, { type: "hole", diameter: 0.05, depth: 0.1, x: 0.05, z: 0.02 });
near(volume(hole), base - Math.PI * 0.025 ** 2 * 0.1, 2e-5);
const through = cutFeature(blank, { type: "hole", diameter: 0.05, through: true });
near(volume(through), base - Math.PI * 0.025 ** 2 * 0.2, 6e-5);
assert.equal(through.w, 0.4);
assert.equal(through.h, 0.2);
assert.equal(through.d, 0.3);
const slot = cutFeature(blank, { type: "slot", width: 0.1, length: 0.08, depth: 0.06, x: 0, z: 0 });
near(volume(slot), base - 0.1 * 0.08 * 0.06, 5e-5);
const shell = shellFeature(blank, 0.02, false);
near(volume(shell), base - 0.36 * 0.16 * 0.26, 1e-4);
const openShell = shellFeature(blank, 0.02, true);
near(volume(openShell), base - 0.36 * 0.18 * 0.26, 2e-4);
assert.throws(() => cutFeature(blank, { type: "hole", diameter: 0.6, through: true }));
assert.throws(() => cutFeature(blank, { type: "slot", width: 0.1, length: 0.08, depth: 0.3 }));
assert.throws(() => shellFeature(blank, 0.2, false));
// A feature can be applied repeatedly, as long as the new feature lies inside the envelope.
const counterBored = cutFeature({ ...hole, kind: "box" }, { type: "hole", diameter: 0.08, depth: 0.04, x: 0.05, z: 0.02 });
assert.ok(volume(counterBored) < volume(hole));
console.log("OK: hole, through hole, slot, closed/open shell, validation and subsequent features");

const saved = object("box", "w1", {
  w: 0.8, h: 0.5, d: 0.6, mesh: rounded.mesh, material: "abs",
  feature: { type: "rounded", radius: 0.04 },
});
assert.equal(saved.material, "abs");
assert.equal(saved.feature.type, "rounded");
assert.equal(saved.feature.radius, 0.04);
const reloaded = worldData(JSON.parse(JSON.stringify({ items: [saved] }))).items[0];
assert.deepEqual(reloaded.feature, { type: "rounded", radius: 0.04 });
assert.equal(reloaded.material, "abs");
assert.equal(reloaded.mesh.length, rounded.mesh.length);
console.log("OK: material and feature metadata survive object/worldData serialisation");

const cube = { kind: "box", w: 0.1, h: 0.1, d: 0.1 };
near(materialMass(cube, "abs"), MATERIALS.abs.density * 0.001, 1e-9);
const dynamic = object("box", "w2", { ...cube, dynamic: true });
const patched = materialPatch(dynamic, "aluminum");
assert.equal(patched.material, "aluminum");
near(patched.friction, MATERIALS.aluminum.friction);
near(patched.bounce, MATERIALS.aluminum.restitution);
near(patched.mass, 2.7, 1e-4);
near(estimatedMass({ ...cube, material: "wood" }).kg, 0.5, 1e-9);
assert.equal(estimatedMass(dynamic).kg, dynamic.mass);
console.log("OK: material presets update friction, restitution and density-driven rigid-body mass");

const A = { items: [], outputs: [], levels: new Map(), climate: new Map() };
const overlapping = worldData({
  items: [
    object("box", "w1", { name: "外壳", w: 1, h: 1, d: 1, material: "abs", solid: true }),
    object("box", "w2", { name: "电池", w: 1, h: 1, d: 1, x: 0.5, material: "aluminum", solid: true }),
    object("box", "w3", { name: "远处零件", w: 1, h: 1, d: 1, x: 3, solid: true }),
  ],
});
const model = prepare(overlapping, A);
const report = designReview(overlapping, model.states);
assert.equal(report.interferences.length, 1);
assert.deepEqual([report.interferences[0].a.name, report.interferences[0].b.name], ["外壳", "电池"]);
near(report.interferences[0].depth, 0.5);
assert.equal(report.massCount, 3);
near(report.totalMass, 1040 + 2700 + materialMass({ kind: "box", w: 1, h: 1, d: 1 }, "abs"));
near(report.centerOfMass[0], (0 * 1040 + 0.5 * 2700 + 3 * 1040) / (1040 + 2700 + 1040), 1e-6);
near(report.centerOfMass[1], 0.5);
assert.match(designCsv(report), /疑似静态干涉/);
assert.match(designCsv(report), /电池/);
const separated = worldData({ items: [{ kind: "box", id: "w1", w: 1, h: 1, d: 1 }, { kind: "box", id: "w2", w: 1, h: 1, d: 1, x: 3 }] });
assert.equal(designReview(separated, prepare(separated, A).states).interferences.length, 0);
const mounted = worldData({ items: [{ kind: "box", id: "w1", w: 1, h: 1, d: 1 }, { kind: "box", id: "w2", w: 0.2, h: 0.2, d: 0.2, parent: "w1", x: 0.2, y: 0.2 }] });
assert.equal(designReview(mounted, prepare(mounted, A).states).interferences.length, 0);
// Assembly envelope, support polygon and material grouping.
near(report.bounds.size[0], 4, 1e-9);
near(report.bounds.size[1], 1, 1e-9);
near(report.bounds.size[2], 1, 1e-9);
assert.equal(report.support.inside, true);
near(report.support.area, 4, 1e-9);
assert.equal(report.support.hull.length, 4);
assert.deepEqual(report.support.contributors, ["外壳", "电池", "远处零件"]);
assert.equal(report.materialGroups.length, 3);
const absGroup = report.materialGroups.find((g) => g.key === "abs");
assert.equal(absGroup.label, "ABS 塑料");
assert.equal(absGroup.count, 1);
near(absGroup.mass, 1040, 1e-9);
assert.match(designCsv(report), /总成包围尺寸_mm/);
assert.match(designCsv(report), /质心投影在支撑多边形内/);
assert.match(designCsv(report), /材料分组/);
const tipped = worldData({
  items: [
    object("box", "w1", { name: "小底座", w: 0.4, h: 0.2, d: 0.4, material: "foam", solid: true }),
    object("box", "w2", { name: "偏置重块", w: 0.3, h: 0.3, d: 0.3, x: 0.6, y: 0.2, material: "steel", solid: true }),
  ],
});
const tip = designReview(tipped, prepare(tipped, A).states);
assert.equal(tip.support.inside, false, "a heavy overhang outside the base footprint must be flagged");
assert.ok(tip.support.margin < -0.3);
assert.deepEqual(tip.support.contributors, ["小底座"]);
assert.match(designCsv(tip), /质心投影在支撑多边形内/);
const rotated = worldData({ items: [object("box", "w1", { w: 1, h: 0.5, d: 1, yaw: 45, solid: true, material: "abs" })] });
const rotatedReview = designReview(rotated, prepare(rotated, A).states);
near(rotatedReview.bounds.size[0], Math.SQRT2, 1e-7);
near(rotatedReview.bounds.size[2], Math.SQRT2, 1e-7);
assert.equal(rotatedReview.support.inside, true);
const emptyDoc = worldData({});
const emptyReview = designReview(emptyDoc, prepare(emptyDoc, A).states);
assert.equal(emptyReview.bounds, null);
assert.equal(emptyReview.support, null);
assert.equal(emptyReview.materialGroups.length, 0);
console.log("OK: assembly bounds, support polygon, centre-of-mass projection and material grouping (including a tipping case)");
console.log("OK: mass, centre of mass, static interference, installed-child exclusion and CSV export");
