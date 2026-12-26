import assert from "node:assert/strict";
import { object } from "../project-results/world-model.js";
import { decodeMesh, stlBinary, cutFeature } from "../project-results/mesh-tools.js";

const box = object("box", "w1", { w: 0.05, h: 0.1, d: 0.2 });
const buffer = stlBinary(box);
assert.equal(buffer.byteLength, 84 + 12 * 50);
assert.equal(new TextDecoder().decode(new Uint8Array(buffer, 0, 6)), "Xinchu");
const view = new DataView(buffer);
assert.equal(view.getUint32(80, true), 12);
let min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
for (let off = 84; off < buffer.byteLength; off += 50) {
  const n = [view.getFloat32(off, true), view.getFloat32(off + 4, true), view.getFloat32(off + 8, true)];
  assert.ok(Math.abs(Math.hypot(...n) - 1) < 1e-5, "triangle normals should be unit length");
  for (let k = 0; k < 9; k++) {
    const val = view.getFloat32(off + 12 + k * 4, true);
    min[k % 3] = Math.min(min[k % 3], val);
    max[k % 3] = Math.max(max[k % 3], val);
  }
}
for (const [actual, expected] of [[min, [-25, -50, -100]], [max, [25, 50, 100]]])
  actual.forEach((n, i) => assert.ok(Math.abs(n - expected[i]) < 1e-5, n + " != " + expected[i]));
const back = decodeMesh(buffer, "stl", 0.001);
assert.ok(Math.abs(back.w - 0.05) < 1e-7);
assert.ok(Math.abs(back.h - 0.1) < 1e-7);
assert.ok(Math.abs(back.d - 0.2) < 1e-7);

const base = { kind: "box", w: 0.4, h: 0.2, d: 0.3 };
const drilled = cutFeature(base, { type: "hole", diameter: 0.05, through: true });
const cutStl = stlBinary(drilled);
assert.equal(new DataView(cutStl).getUint32(80, true), drilled.mesh.length / 9);
const cutBack = decodeMesh(cutStl, "stl", 0.001);
assert.ok(Math.abs(cutBack.w - 0.4) < 1e-6);
assert.ok(Math.abs(cutBack.h - 0.2) < 1e-6);
assert.ok(Math.abs(cutBack.d - 0.3) < 1e-6);
assert.throws(() => stlBinary(null));
assert.throws(() => stlBinary({ kind: "box", w: 0, h: 0.1, d: 0.2 }));
assert.throws(() => stlBinary({ kind: "wall", w: 1, h: 1, d: 1 }));
console.log("OK: binary STL export preserves millimetre bounds after hole machining and round-trips through the importer");
