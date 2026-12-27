// Pure Node checks for the expanded AI Learning Center catalog. The academy
// script is a browser IIFE, so give it the tiny globals it reads at load time.
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
globalThis.window = globalThis;
globalThis.document = { documentElement: { hasAttribute: () => false } };
await import(new URL("../project-results/academy.js", import.meta.url));

await import(new URL("../project-results/mcu-tracks.js",import.meta.url));
const { units, lookup, course, launch } = globalThis.window.Academy;
const { path, core, ordered, practice } = globalThis.window.Academy;
assert.equal(path.length,6);
assert.equal(core[0].id,"mcu-first");
assert.equal(core.at(-1).id,"mcu-port");
assert.deepEqual(new Set(ordered),new Set(units));
assert.equal(ordered.length,units.length);
assert.equal(units.filter(u=>u.group==="系列课程").length,97);
assert.equal(core.filter(u=>u.program).length,5);
for(const u of core.filter(u=>u.program)){
  assert.ok(lookup(u.related).route);
  for(const v of [u.dial[1],u.dial[2],u.dial[4]]){
    const e=practice(u,v);
    assert.match(e.code,/void setup\(\)/);
    assert.match(e.code,/void loop\(\)/);
    assert.ok(e.url.endsWith("&practice="+u.id+"&value="+v));
  }
  assert.deepEqual(practice(u,"0);bad()"),practice(u,u.dial[4]));
}
assert.ok(Array.isArray(units));
assert.ok(units.length >= 38, "14 hands-on labs + at least 24 professional seminars");
assert.equal(new Set(units.map((u) => u.id)).size, units.length, "lesson ids must be unique");
assert.ok(new Set(units.map((u) => u.group)).size >= 9, "new knowledge directions are present");

const labs = units.filter((u) => u.experiment !== false);
const seminars = units.filter((u) => u.experiment === false);
assert.equal(labs.length, 14, "the original 14 wiring labs remain valid");
assert.ok(seminars.length >= 24);
for(const id of ["rotor-thrust","rotor-vector","rotor-moment","rotor-response"]){
  const u=lookup(id);
  assert.match(u.scene,/^\/create\?example=quad&stage=world&rotors=6/);
  assert.equal(u.group,"飞行动力学");
}
assert.equal(lookup("rotor-moment").dial[6](-10),"-0.674 N·m");
assert.equal(lookup("rotor-vector").dial[6](20),"8.560 N");
assert.equal(lookup("rotor-thrust").dial[6](5044),"2.586 N");
assert.equal(lookup("rotor-response").dial[6](140),"36.79 %");
const serialized = units.reduce((n, u) => n + JSON.stringify(u).length, 0);
assert.ok(serialized > 30000, "substantial new content exists: " + serialized);

let details = 0;
for (const u of units) {
  for (const key of ["id", "group", "title", "lab", "photo", "concept", "principle", "formula", "question", "why"])
    assert.equal(typeof u[key], "string", u.id + ": missing " + key);
  for (const key of ["title", "concept", "principle", "formula", "question", "why"])
    assert.ok(u[key].length > 3, u.id + ": too short " + key);
  assert.ok(Array.isArray(u.options) && u.options.length === 3, u.id + ": 3 options");
  assert.ok(Number.isInteger(u.correct) && u.correct >= 0 && u.correct < u.options.length, u.id + ": correct option");
  assert.ok(Array.isArray(u.dial) && u.dial.length === 7, u.id + ": dial tuple");
  const [label, min, max, step, start, suffix, compute] = u.dial;
  assert.equal(typeof label, "string");
  assert.ok((u.minutes >= 5 && u.minutes <= 30) && typeof suffix === "string", u.id + ": minutes/unit");
  for (const x of [min, max, start]) assert.ok(Number.isFinite(x), u.id + ": finite dial");
  assert.ok(min < max && step > 0 && start >= min && start <= max, u.id + ": dial bounds");
  for (const x of [min, max, start]) {
    const text = compute(x);
    assert.equal(typeof text, "string", u.id + ": compute returns text");
    if (u.id !== "button") assert.ok(Number.isFinite(parseFloat(text)), u.id + ": prediction parses " + text);
  }
  assert.match(course(u), /^\/learn\?lesson=/);
  if (u.experiment === false) {
    assert.ok(!u.route, u.id + ": seminars have no lab route");
    assert.match(launch(u), /^\/learn\?lesson=/); // launch is harmless without a route
    assert.ok(Array.isArray(u.objectives) && u.objectives.length >= 3, u.id + ": learning objectives");
    assert.ok(Array.isArray(u.terms) && u.terms.length >= 3, u.id + ": terms");
    assert.ok(Array.isArray(u.deep) && u.deep.length >= 2 && u.deep.every((s) => s.length === 2 && s[0].length > 3 && s[1].length > 40), u.id + ": deep sections");
    assert.ok(u.example && u.example.title && Array.isArray(u.example.steps) && u.example.steps.length >= 3 && u.example.result, u.id + ": worked example");
    assert.ok(Array.isArray(u.pitfalls) && u.pitfalls.length >= 2, u.id + ": pitfalls");
    assert.ok(Array.isArray(u.quiz) && u.quiz.length >= 1, u.id + ": extra quiz");
    for (const q of u.quiz) {
      assert.ok(q.question && Array.isArray(q.options) && q.options.length === 3, u.id + ": quiz shape");
      assert.ok(Number.isInteger(q.correct) && q.correct >= 0 && q.correct < 3, u.id + ": quiz answer");
      assert.ok(q.why && q.why.length > 10, u.id + ": quiz explanation");
    }
    if (u.related) {
      const rel = lookup(u.related);
      assert.ok(rel && rel.experiment !== false, u.id + ": related lab must exist: " + u.related);
      assert.ok(launch(rel).includes("lab=" + rel.id));
    }
    details += u.deep.reduce((n, s) => n + s[1].length, 0) + u.principle.length + u.terms.reduce((n, s) => n + s[1].length, 0)
      + u.objectives.join("").length + u.example.steps.join("").length + u.example.result.length
      + u.pitfalls.join("").length + u.quiz.reduce((n, q) => n + q.question.length + q.why.length + q.options.join("").length, 0);
  } else {
    assert.ok(u.route && u.lab, u.id + ": lab route and title");
  }
}
assert.ok(details > 12000, "professional prose is not a stub: " + details);
for (const id of ["led", "divider", "pump", "rc-time-constant", "uart-frame", "sampling-aliasing", "pid-basics", "battery-internal-resistance"])
  assert.ok(lookup(id), "expected lesson " + id);
assert.deepEqual(
  seminars.slice(0, 4).map((u) => u.id),
  ["ohm-power", "series-parallel", "rc-time-constant", "diode-basics"],
);
console.log("OK: " + units.length + " courses (" + labs.length + " labs + " + seminars.length + " seminars), " + details + " chars of professional prose validated");
