import assert from "node:assert/strict";
import { object, worldData, prepare, advanceScene } from "../project-results/world-model.js";

const near = (a, b, tol = 1e-4) => assert.ok(Math.abs(a - b) < tol, a + " vs " + b);
const output = { id: "pump", type: "load", read: () => 100 };
function scene(props = {}, outputRef = output) {
  const tank = object("tank", "w1", {
    inputs: [outputRef.id], level: 35, capacity: 4, flow: 24, maxHead: 2.5, leak: 0.4, h: 1.28, ...props,
  });
  const doc = worldData({ items: [tank] });
  const A = { items: [], outputs: [outputRef], wiring: [], levels: new Map(), climate: new Map(), tick() {} };
  return { doc, model: prepare(doc, A), A };
}
let { doc, model } = scene();
assert.equal(doc.items[0].fluidMode, "volume");
advanceScene(model, 1 / 120);
let t = model.states.get("w1");
// Independent analytic step: head=0.448 m, inflow=19.6992 L/min, leak=0.14 L/min.
near(t.level, 35.06791388888889, 1e-6);
near(t.head, 0.448, 1e-9);
near(t.flow, 19.6992, 1e-9);
near(t.leakFlow, 0.14, 1e-9);
console.log("OK: volumetric tank applies head curve and fills by litres/capacity");

({ doc, model } = scene({}, { id: "pump", type: "load", read: () => 0 }));
advanceScene(model, 1 / 120);
t = model.states.get("w1");
near(t.level, 34.99951388888889, 1e-6);
near(t.flow, 0, 1e-12);
near(t.leakFlow, 0.14, 1e-9);

({ doc, model } = scene({ level: 35, capacity: 8 }));
advanceScene(model, 1 / 120);
near(model.states.get("w1").level, 35.03395694444444, 1e-6);

({ doc, model } = scene({ level: 70, maxHead: 0.2 }));
advanceScene(model, 1 / 120);
t = model.states.get("w1");
near(t.level, 69.99902777777778, 1e-6);
near(t.flow, 0, 1e-12);
console.log("OK: duty, wetted leak, tank capacity and insufficient pump head all change the result");

({ doc, model } = scene({ level: 35 }));
t = model.states.get("w1");
for (let i = 0; i < 2400; i++) advanceScene(model, 1 / 120);
assert.ok(t.level > 99.9, "pump should reach the overflow level in 20 s with this small reservoir");
assert.ok(t.level <= 100);
for (let i = 0; i < 240; i++) advanceScene(model, 1 / 120);
assert.equal(t.level, 100, "full reservoir must clamp without panicking");
assert.ok(t.flow > t.leakFlow, "pump keeps running at full level until a head cutoff");
// Very weak pump must stay below full: inflow collapses as head approaches maxHead.
({ doc, model } = scene({ level: 95, flow: 0.2, leak: 0, maxHead: 1.22 }));
for (let i = 0; i < 2400; i++) advanceScene(model, 1 / 120);
t = model.states.get("w1");
assert.ok(t.level < 100, "weak pump must not reach 100% against its head limit");
assert.ok(t.level > 95, "weak pump still adds a small amount below its head limit");
console.log("OK: overflow clamp and rising-head equilibrium for a weak pump");

const legacy = worldData({
  items: [{ kind: "tank", id: "w1", inputs: ["pump"], level: 35, rate: 13, loss: 3 },],
});
assert.equal(legacy.items[0].fluidMode, "legacy", "old saved tanks must keep their authored percent/s dynamics");
const legacyModel = prepare(legacy, { ...scene().A });
advanceScene(legacyModel, 1);
near(legacyModel.states.get("w1").level, 45, 1e-9);
assert.equal(legacyModel.states.get("w1").flow, null);
const saved = worldData(JSON.parse(JSON.stringify({ items: [object("tank", "w1", { fluidMode: "volume", inputs: ["pump"] })] })));
assert.equal(saved.items[0].fluidMode, "volume");
console.log("OK: legacy projects retain %/s model while new and resaved tanks use volume mode");
