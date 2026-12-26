import assert from "node:assert/strict";
import {
  inventory,
  wheelLayout,
  present,
  reconcile,
  diffInventory,
  reparent,
  rotationOf,
} from "../project-results/assembly.js";
import { object, worldData, prepare, senses, advanceScene, reposition } from "../project-results/world-model.js";
import { primitive, decodeMesh, booleanShape, surface } from "../project-results/mesh-tools.js";

const near = (a, b) => assert.ok(Math.abs(a - b) < 0.00001, [a, b].join(" != "));
function fixture(keys) {
  const items = keys.map((key, i) => ({ id: "part-" + (i + 1), model: { key, contacts: [] }, label: key }));
  const outputs = items.flatMap((part) =>
    (part.model.key === "car-chassis" ? ["wheel", "wheel"] : part.model.key === "tt" ? ["wheel"] : ["load"]).map(
      (type, index) => ({ part, type, index, id: part.id + "-" + index, read: () => 65 }),
    ),
  );
  return { items, outputs, wiring: [], levels: new Map(), climate: new Map() };
}
function build(A) {
  const doc = worldData();
  for (const p of A.items) {
    const [kind, props] = present(p, A, doc, senses);
    doc.items.push(object(kind, "w" + (doc.items.length + 1), props));
  }
  doc.inventory = inventory(A);
  return doc;
}
const bare = fixture(["tt", "tt", "pump"]),
  free = build(bare);
assert.deepEqual(
  free.items.map((o) => o.form),
  ["motor", "motor", "pump"],
);
assert.equal(free.items.length, 3);
assert.ok(!free.items.some((o) => ["rover", "tank", "flight"].includes(o.kind)));
// One set of physical motors can be assigned to any user-created structure.
for (const mode of ["rover", "belt"]) {
  const copy = worldData(free);
  copy.items.push(object(mode, "w4", { inputs: mode === "rover" ? ["part-1-0", "part-2-0"] : ["part-2-0"] }));
  const s = prepare(copy, bare);
  const t = s.states.get("w4");
  assert.equal(t.error, "");
  assert.equal(t.used.at(-1).part.id, "part-2");
  for (let i = 0; i < 100; i++) advanceScene(s, 1 / 120);
  assert.ok(t.vehicle ? t.vehicle.x > 0 : t.phase > 0);
}
const A = fixture(["car-chassis"]);
A.wiring = [
  ["part-1:L+", "part-9:A"],
  ["part-1:R+", "part-9:B"],
];
const doc = build(A),
  car = doc.items[0];
assert.deepEqual(
  wheelLayout.map((w) => [w.label, car.inputs[w.channel]]),
  [
    ["左轮", "part-1-0"],
    ["右轮", "part-1-1"],
  ],
);
A.wiring.reverse();
A.wiring[0].reverse();
assert.deepEqual(diffInventory(doc, A).changed, []);
A.wiring.shift();
A.outputs[1].read = () => undefined;
car.x = 1;
assert.match(reconcile(doc, A).join(""), /接线更新/);
assert.equal(doc.items[0], car);
assert.equal(car.x, 1);
assert.equal(car.sizeLocked, true);
assert.equal(car.locked, false);
const s = prepare(doc, A);
for (let i = 0; i < 50; i++) advanceScene(s, 1 / 120);
assert.ok(s.states.get("w1").vehicle.a[0] > 0);
near(s.states.get("w1").vehicle.a[1], 0);
const old = worldData({ items: [{ kind: "rover", id: "w7", inputs: car.inputs }] });
reconcile(old, A);
assert.equal(old.items[0].hardware, "part-1");
doc.items.push(
  object("box", "w2", {
    name: "support",
    parent: "w1",
    x: 0.4,
    anchor: "w1",
    link: "hinge",
    inputs: ["part-1-1"],
  }),
);
for (const other of [fixture([]), fixture(["tt"])]) {
  const copy = worldData(JSON.parse(JSON.stringify(doc)));
  reconcile(copy, other);
  assert.equal(copy.items.length, 1);
  const support = copy.items[0];
  near(support.x, 1.4);
  assert.equal(support.parent + support.anchor + support.link + support.inputs.join(""), "");
}
const empty = fixture([]),
  frame = object("box", "w5", {
    x: 2,
    y: 3,
    z: -0.4,
    bank: 35,
    incline: -28,
    yaw: 37,
    mounts: [{ name: "pin", x: 0.1, y: 0.2, z: 0 }],
  });
const arm = object("cyl", "w6", { x: 3, y: 2, z: 1, bank: 44, yaw: 59 });
const group = worldData({ items: [frame, arm] });
const tree = prepare(group, empty),
  base = tree.states.get("w5"),
  shaft = tree.states.get("w6");
const initial = rotationOf(shaft);
reparent(shaft.o, shaft, base);
reposition(tree);
near(shaft.x, 3);
near(shaft.y, 2);
near(shaft.z, 1);
near(1 - Math.abs(initial.dot(rotationOf(shaft))), 0);
const restored = worldData(JSON.parse(JSON.stringify(group)));
assert.equal(restored.items[0].mounts[0].name, "pin");
near(prepare(restored, empty).states.get("w6").y, 2);
base.o.bank += 90;
reposition(tree);
assert.ok(Math.abs(shaft.y - 2) > 0.01);
reparent(shaft.o, shaft);
assert.equal(shaft.o.parent, "");
console.log("OK: inventory, two independent axes, rewiring, legacy, removal, replacement and nested mounting");

for (const name of ["rail", "cone", "tube", "gear", "torus", "bevel"]) assert.ok(primitive(name).mesh.length >= 9);
const triangle = surface(
  "",
  [
    [0, 0],
    [1, 0],
    [0, 1],
  ],
  0.24,
);
near(triangle.h, 0.24);
assert.throws(() =>
  surface("", [
    [1, 1],
    [2, 2],
    [3, 3],
  ]),
);
const a = object("box", "w1", { w: 1, d: 1, h: 1 });
const cutter = object("cyl", "w2", { w: 0.4, h: 1.5, d: 0.4 });
for (const op of ["union", "subtract", "intersect"]) {
  const result = booleanShape(a, cutter, op);
  assert.ok(result.mesh.length > 108);
  assert.equal(object("box", "w3", result).mesh.length, result.mesh.length);
}
assert.throws(() => booleanShape({ ...a, hardware: "part-1" }, cutter, "subtract"));
const encoded = (s) => new TextEncoder().encode(s).buffer;
near(decodeMesh(encoded("v 0 0 0\nv 50 0 0\nv 50 0 100\nf 1 2 3"), "obj", 0.001).w, 0.05);
near(decodeMesh(encoded("solid\nvertex 0 0 0\nvertex 20 0 0\nvertex 0 40 0\nendsolid"), "stl", 0.001).h, 0.04);
const stl = new ArrayBuffer(134),
  sv = new DataView(stl);
sv.setUint32(80, 1, true);
sv.setFloat32(96 + 12, 10, true);
sv.setFloat32(96 + 28, 29, true);
near(decodeMesh(stl, "stl", 0.001).h, 0.029);
const scene = {
  asset: { version: "2.0" },
  scene: 0,
  scenes: [{ nodes: [0] }],
  nodes: [
    { children: [1], translation: [0, 1, 0] },
    { mesh: 0, scale: [2, 1, 1] },
  ],
  meshes: [{ primitives: [{ attributes: { POSITION: 0 }, indices: 1 }] }],
  buffers: [{ byteLength: 44 }],
  bufferViews: [
    { buffer: 0, byteLength: 36 },
    { buffer: 0, byteOffset: 36, byteLength: 6 },
  ],
  accessors: [
    { bufferView: 0, componentType: 5126, count: 3, type: "VEC3" },
    { bufferView: 1, componentType: 5123, count: 3, type: "SCALAR" },
  ],
};
function glb() {
  const json = JSON.stringify(scene),
    n = Math.ceil(json.length / 4) * 4;
  const data = new ArrayBuffer(28 + n + 44);
  new Uint32Array(data, 0, 5).set([0x46546c67, 2, data.byteLength, n, 0x4e4f534a]);
  new Uint8Array(data, 20, n).set(new TextEncoder().encode(json.padEnd(n)));
  new Uint32Array(data, 20 + n, 2).set([44, 0x004e4942]);
  new Float32Array(data, n + 28, 9).set([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  new Uint16Array(data, n + 64, 3).set([0, 1, 2]);
  return data;
}
const loaded = decodeMesh(glb(), "glb", 1);
near(loaded.w, 2);
near(loaded.center[1], 1.5);
scene.nodes[0].children.push(0);
assert.throws(() => decodeMesh(glb(), "glb", 1));
console.log("OK: solids, CSG, extrusions, OBJ, text/binary STL, indexed GLB, units and cyclic node rejection");
