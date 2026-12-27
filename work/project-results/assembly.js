import { Quaternion, Euler, Vector3 } from "./three.module.min.js";
import { releaseMates } from "./mates.js";
const rad = Math.PI / 180;
export function rotationOf(t) {
  if (t.quat || t.mountQ) return (t.quat || t.mountQ).clone();
  return orientation(t.bank, t.yaw, t.slope, t.o.motion === "spin" ? t.phase : 0);
}
export function orientation(bank, yaw, slope, turn = 0) {
  const q = new Quaternion().setFromEuler(new Euler(-bank, -yaw, slope, "YZX"));
  if (turn) q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -turn));
  return q;
}
export function localDelta(t, delta) {
  const v = new Vector3(delta.x, delta.y, delta.z);
  return t ? v.applyQuaternion(rotationOf(t).invert()) : v;
}
export function reparent(o, state, parent) {
  const center = new Vector3(state.x, state.y + o.h / 2, state.z),
    q = rotationOf(state);
  if (parent) {
    const inv = rotationOf(parent).invert();
    center.sub(new Vector3(parent.x, parent.y + parent.o.h / 2, parent.z)).applyQuaternion(inv);
    center.y += parent.o.h / 2;
    q.premultiply(inv);
  }
  const e = new Euler().setFromQuaternion(q, "YZX");
  const clean = (v) => +v.toFixed(6);
  Object.assign(o, {
    parent: parent?.o.id || "",
    x: clean(center.x),
    y: clean(center.y - o.h / 2),
    z: clean(center.z),
    yaw: clean(-e.y / rad),
    bank: clean(-e.x / rad),
    incline: clean(e.z / rad),
  });
}
// One physical assembly per workbench instance. A signal alone never implies a vehicle.
import { wheelLayout, capacity } from "./stage-model.js";
export { wheelLayout, capacity };
export function identity(p) {
  return [p.id, p.model.key, JSON.stringify([p.model.spec ?? null, p.model.contacts?.map((a) => a[0]) ?? []])];
}
export function inventory(A) {
  return {
    version: 2,
    hardware: A.items.map(identity),
    wiring: (A.wiring || []).map((w) => [...w].sort().join(" ↔ ")).sort(),
  };
}
export function channelOwners(A) {
  const map = new Map();
  for (const c of A.outputs) if (c.part) map.set(c.id, c.part.id);
  return map;
}
export function diffInventory(doc, A) {
  const next = inventory(A),
    prev = doc.inventory,
    previous = new Map((prev?.hardware || []).map((a) => [a[0], a]));
  const changed = [],
    lost = new Set(),
    live = new Set(next.hardware.map((r) => r[0]));
  for (const [id, key] of previous.values())
    if (!live.has(id)) {
      lost.add(id);
      changed.push("移除 " + id + " · " + key);
    }
  for (const [id, key, signature] of next.hardware) {
    const old = previous.get(id);
    if (!old) changed.push("新增 " + id + " · " + key);
    else if (old[1] !== key || old[2] !== signature) {
      changed.push("换型 " + id + " · " + old[1] + " → " + key);
      lost.add(id);
    }
  }
  if (prev && JSON.stringify(next.wiring) !== JSON.stringify(prev.wiring))
    changed.push("接线更新 · " + next.wiring.length + " 条线，保留安装位置");
  return { next, changed, lost, live };
}
export function ownerIds(o, A) {
  const ids = new Set([o.hardware, o.sensor]);
  for (const c of A.outputs) if (o.inputs.includes(c.id)) ids.add(c.part?.id);
  return [...ids].filter(Boolean);
}
// User bodies survive removal of a source. Only its actual hardware proxy is removed.
export function reconcile(doc, A) {
  const { next, changed, lost, live } = diffInventory(doc, A),
    legacy = !doc.inventory,
    seen = new Set(),
    outs = channelOwners(A);
  const byId = new Map(A.items.map((p) => [p.id, p]));
  const retired = new Set();
  for (const o of doc.items) {
    o.inputs = o.inputs.map((id) => (!outs.has(id) || lost.has(outs.get(id)) ? "" : id));
    if (!live.has(o.sensor) || lost.has(o.sensor)) o.sensor = "";
    const ids = ownerIds(o, A);
    if (legacy && !o.hardware && ids.length === 1 && !seen.has(ids[0])) {
      const p = byId.get(ids[0]);
      if (
        (o.kind === "rover" && p?.model.key === "car-chassis") ||
        (o.kind === "flight" && p?.model.key === "quad-demo") ||
        ["screen", "lamp", "buzzer", "probe"].includes(o.kind)
      )
        o.hardware = p.id;
    }
    if (legacy && !o.hardware && ["rover", "flight"].includes(o.kind)) {
      // Old editors inferred a chassis from arbitrary channels. Keep user geometry for review only.
      o.inputs = [];
      changed.push(o.name + " · 旧版结构未匹配到独立总成，已解除驱动，请核对后手动绑定或删除。");
    }
    if (o.hardware) {
      if (!live.has(o.hardware) || lost.has(o.hardware) || seen.has(o.hardware)) {
        retired.add(o.id);
        continue;
      }
      seen.add(o.hardware);
      // A named proxy can only represent its own physical channels.
      if (o.kind === "probe") o.sensor = o.hardware;
      if (["rover", "flight", "screen", "lamp", "buzzer", "fan"].includes(o.kind)) {
        const type = {
          rover: "wheel",
          flight: "rotor",
          screen: "display",
          lamp: "lamp",
          buzzer: "audio",
          fan: "load",
        }[o.kind];
        o.inputs = A.outputs.filter((c) => c.part?.id === o.hardware && c.type === type).map((c) => c.id);
      }
    }
  }
  // Detach surviving parts at their previous world pose before retiring a parent.
  const items = new Map(doc.items.map((o) => [o.id, o]));
  for (const o of doc.items) {
    for (let i = 0; retired.has(o.parent) && i < items.size; i++) {
      const p = items.get(o.parent);
      const pq = orientation(p.bank * rad, p.yaw * rad, p.incline * rad);
      const offset = new Vector3(o.x, o.y + (o.h - p.h) / 2, o.z).applyQuaternion(pq);
      const q = pq.multiply(orientation(o.bank * rad, o.yaw * rad, o.incline * rad));
      reparent(o, { x: p.x + offset.x, y: p.y + offset.y + (p.h - o.h) / 2, z: p.z + offset.z, quat: q });
      o.parent = p.parent;
      releaseMates(o);
    }
    if (retired.has(o.anchor)) {
      o.anchor = "";
      o.link = "";
    }
    if (retired.has(o.target)) o.target = "";
  }
  doc.items = doc.items.filter((o) => !retired.has(o.id));
  doc.power = doc.power.filter((s) => !lost.has(s.id));
  doc.inventory = next;
  return changed;
}
export function present(p, A, doc, senses) {
  const hardware = p.id,
    key = p.model.key,
    name = p.label;
  const signals = A.outputs.filter((c) => c.part?.id === hardware);
  const of = (t) => signals.filter((c) => c.type === t).map((c) => c.id);
  const preset = (kind, inputs = [], props = {}) => [kind, { hardware, name, inputs, ...props }];
  if (key === "car-chassis") return preset("rover", of("wheel"));
  if (key === "quad-demo") return preset("flight", of("rotor"));
  if (of("display").length) return preset("screen", of("display"));
  if (of("audio").length) return preset("buzzer", of("audio"));
  if (of("lamp").length) return preset("lamp", of("lamp"));
  if (senses(p)) return preset("probe", [], { sensor: p.id });
  const part = (form, w, h, d, color) => preset("box", [], { form, w, h, d, color, solid: false });
  if (of("wheel").length) return part("motor", 0.65, 0.35, 0.38, key === "tt" ? "#f4ad27" : "#697f9a");
  if (of("joint").length || of("step").length) return part("servo", 0.45, 0.51, 0.3, "#1476ee");
  if (["pump", "dosing", "peristaltic", "diaphragm", "valve"].includes(key))
    return part("pump", 0.66, 0.54, 0.46, "#1476ee");
  if (["fan2", "exhaust", "peltfan"].includes(key)) return preset("fan", of("load"));
  if (p.model.volts || key === "aa4") return part("battery", 0.84, 0.26, 0.62, "#344962");
  const ratio = Math.max(0.35, Math.min(2.7, p.model.height / p.model.width || 1));
  return part("part", 0.68, 0.08, 0.68 * ratio, "#4174a6");
}
export function normalizeAssembly(raw) {
  if (!raw || raw.version !== 2 || !Array.isArray(raw.hardware) || !Array.isArray(raw.wiring)) return;
  return {
    version: 2,
    hardware: raw.hardware
      .filter((a) => Array.isArray(a) && a.length === 3 && a.every((v) => typeof v === "string"))
      .slice(0, 250),
    wiring: raw.wiring.filter((w) => typeof w === "string").slice(0, 3000),
  };
}
export function checks(doc, A, model) {
  const warnings = [];
  for (const { o, error } of model.states.values()) {
    if (
      o.form &&
      ["motor", "servo"].includes(o.form) &&
      !doc.items.some((n) =>
        n.inputs.some((id) => A.outputs.some((c) => c.id === id && c.part?.id === o.hardware)),
      )
    )
      warnings.push([o.id, o.name + " · 输出轴尚未连接机械负载"]);
    if (error) warnings.push([o.id, o.name + " · " + error]);
    if (o.link && o.anchor && !model.states.has(o.anchor)) warnings.push([o.id, o.name + " · 关节缺少目标"]);
    if (
      o.hardware &&
      A.items.find((p) => p.id === o.hardware)?.model.key !== "ir-remote" &&
      !A.wiring?.some((w) => w.some((k) => k.startsWith(o.hardware + ":")))
    )
      warnings.push([o.id, o.name + " · 未接线"]);
    if (o.kind === "rover")
      warnings.push([o.id, "两只驱动轮 · 需核对支撑或自平衡设计。当前底盘按带轮胎附着上限的差速运动学估算。"]);
    if (o.mesh) warnings.push([o.id, o.name + " · 网格碰撞按" + (o.dynamic ? "凸包" : "三角面") + "近似"]);
  }
  return warnings;
}
