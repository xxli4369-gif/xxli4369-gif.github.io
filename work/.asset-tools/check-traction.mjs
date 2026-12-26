import assert from "node:assert/strict";
import { createWorld, settings, advance } from "../project-results/stage-model.js";

const DT = 1 / 120;
const cfg = (grip) => ({ ...settings({ speed: 1.45, track: 0.46, response: 0.05 }), grip, gravity: 9.81 });
function fresh(grip, overrides = {}) {
  const w = createWorld("rover");
  Object.assign(w, { x: 0, z: 0, ...overrides });
  return { w, c: cfg(grip) };
}
const near = (a, b, tol = 1e-5) => assert.ok(Math.abs(a - b) < tol, a + " vs " + b);

let { w, c } = fresh(0.8);
advance(w, c, [100, 100], DT);
near(w.speed, 0.8 * 9.81 * DT, 1e-7);
assert.ok(w.slip > 0.5, "full throttle from rest must exceed the grip-limited acceleration");
near(w.slip, w.slipLong);
assert.equal(w.slipTurn, 0);

const high = fresh(0.8);
const low = fresh(0.05);
for (let i = 0; i < 36; i++) {
  advance(high.w, high.c, [100, 100], DT);
  advance(low.w, low.c, [100, 100], DT);
}
assert.ok(low.w.speed < high.w.speed * 0.3, `${low.w.speed} vs ${high.w.speed}`);
assert.ok(low.w.slip > high.w.slip, "low grip continues to show wheel slip");
assert.ok(high.w.speed > 1.1, "normal tyre grip reaches the commanded speed after wheel lag");
assert.ok(low.w.a[0] * 0.14 > Math.abs(low.w.x) * 2, "wheels can rotate farther than the chassis on a low-grip surface");

const ice = fresh(0);
for (let i = 0; i < 60; i++) advance(ice.w, ice.c, [100, 100], DT);
assert.equal(ice.w.speed, 0);
assert.equal(ice.w.slip, 1);
assert.ok(ice.w.l > 1, "drive command still reaches the spinning wheels on ice");

const brakeHigh = fresh(0.8, { l: 1.5, r: 1.5, speed: 1.5 });
const brakeLow = fresh(0.05, { l: 1.5, r: 1.5, speed: 1.5 });
for (let i = 0; i < 12; i++) {
  advance(brakeHigh.w, brakeHigh.c, [0, 0], DT);
  advance(brakeLow.w, brakeLow.c, [0, 0], DT);
}
assert.ok(brakeHigh.w.speed < 1.05, "good grip brakes hard");
assert.ok(brakeLow.w.speed > 1.4, "ice extends the stopping distance");
assert.ok(brakeHigh.w.speed < brakeLow.w.speed - 0.45);

const turnHigh = fresh(0.8, { l: 1.5, r: 0, speed: 1.2 });
const turnLow = fresh(0.05, { l: 1.5, r: 0, speed: 1.2 });
advance(turnHigh.w, turnHigh.c, [100, 0], DT);
advance(turnLow.w, turnLow.c, [100, 0], DT);
assert.equal(turnHigh.w.slipTurn, 0);
assert.ok(turnLow.w.slipTurn > 0.5, "low grip limits the skid-steer yaw rate");
assert.ok(turnLow.w.yaw < turnHigh.w.yaw * 0.3);
console.log("OK: tyre grip limits launch, braking and skid-steer yaw; ice spins wheels without motion; normal grip still works");
