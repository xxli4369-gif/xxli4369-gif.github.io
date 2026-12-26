// Engineering checks shared by the editor and the Node test-suite.
// Geometry is evaluated at its prepared world pose; this is deliberately a
// transparent approximation, not a certified FEA or metrology package.
import * as T from "./three.module.min.js";
import { rotationOf } from "./assembly.js";

export const MATERIALS = Object.freeze({
  abs: { label: "ABS 塑料", density: 1040, friction: 0.46, restitution: 0.16 },
  pla: { label: "PLA 打印件", density: 1240, friction: 0.5, restitution: 0.12 },
  acrylic: { label: "亚克力", density: 1190, friction: 0.44, restitution: 0.1 },
  carbon: { label: "碳纤维板", density: 1600, friction: 0.48, restitution: 0.12 },
  wood: { label: "松木", density: 500, friction: 0.55, restitution: 0.25 },
  rubber: { label: "橡胶", density: 1100, friction: 1.1, restitution: 0.65 },
  foam: { label: "发泡缓冲材料", density: 65, friction: 0.75, restitution: 0.08 },
  glass: { label: "玻璃", density: 2500, friction: 0.38, restitution: 0.2 },
  aluminum: { label: "铝合金", density: 2700, friction: 0.42, restitution: 0.12 },
  steel: { label: "不锈钢", density: 7900, friction: 0.48, restitution: 0.15 },
});

export function materialSpec(key) {
  return key && Object.hasOwn(MATERIALS, key) ? MATERIALS[key] : null;
}

// Signed-tetrahedron volume for the normalised triangle soup stored on CAD parts.
export function meshVolume(mesh) {
  if (!Array.isArray(mesh) && !ArrayBuffer.isView(mesh)) return 0;
  let sum = 0;
  for (let i = 0; i + 8 < mesh.length; i += 9) {
    const ax = mesh[i], ay = mesh[i + 1], az = mesh[i + 2];
    const bx = mesh[i + 3], by = mesh[i + 4], bz = mesh[i + 5];
    const cx = mesh[i + 6], cy = mesh[i + 7], cz = mesh[i + 8];
    sum += ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx);
  }
  return Math.abs(sum) / 6;
}

export function volumeOf(o) {
  if (!o) return 0;
  const w = Math.max(0, Number(o.w) || 0), h = Math.max(0, Number(o.h) || 0), d = Math.max(0, Number(o.d) || 0);
  if (o.mesh?.length) return meshVolume(o.mesh) * w * h * d;
  if (o.kind === "box" || o.kind === "wall") return w * h * d;
  if (o.kind === "cyl") return Math.PI * (w / 2) * (d / 2) * h;
  if (o.kind === "ball") return (Math.PI / 6) * w * h * d;
  // Hardware and authored assemblies are represented by a proxy envelope.
  const fill = o.hardware ? 0.3 : o.kind === "rover" ? 0.36 : o.kind === "flight" ? 0.15 : 0.42;
  return w * h * d * fill;
}

export function materialMass(o, key = o?.material) {
  const spec = materialSpec(key);
  return spec ? Math.max(0.000001, volumeOf(o) * spec.density) : null;
}

export function materialPatch(o, key) {
  const spec = materialSpec(key);
  if (!spec) return { material: "", friction: o.friction, bounce: o.bounce };
  const estimate = materialMass({ ...o, material: key }, key);
  const patch = {
    material: key,
    friction: Math.min(2, spec.friction),
    bounce: Math.min(1, spec.restitution),
  };
  // An explicit density-driven mass is most useful for bodies that gravity acts on.
  if (o.dynamic) patch.mass = Math.min(500, Math.max(0.001, +estimate.toFixed(4)));
  return patch;
}

export function estimatedMass(o) {
  if (!o) return null;
  if (o.dynamic && Number.isFinite(o.mass)) return { kg: o.mass, source: "当前刚体质量" };
  if (materialSpec(o.material)) return { kg: materialMass(o), source: MATERIALS[o.material].label + " × 体积" };
  if (!o.hardware && (o.mesh || ["box", "cyl", "ball"].includes(o.kind)))
    return { kg: materialMass({ ...o, material: "abs" }, "abs"), source: "默认按 ABS 估算" };
  return null;
}

function axes(q) {
  return [
    new T.Vector3(1, 0, 0).applyQuaternion(q),
    new T.Vector3(0, 1, 0).applyQuaternion(q),
    new T.Vector3(0, 0, 1).applyQuaternion(q),
  ];
}

function overlapDepth(a, b) {
  const delta = b.center.clone().sub(a.center);
  const candidates = [...a.axes, ...b.axes];
  for (const p of a.axes) for (const q of b.axes) {
    const n = new T.Vector3().crossVectors(p, q);
    if (n.lengthSq() > 1e-8) candidates.push(n.normalize());
  }
  let depth = Infinity;
  for (const candidate of candidates) {
    const axis = candidate.clone().normalize();
    if (axis.lengthSq() < 0.5) continue;
    let ra = 0, rb = 0;
    for (let i = 0; i < 3; i++) {
      ra += a.half[i] * Math.abs(axis.dot(a.axes[i]));
      rb += b.half[i] * Math.abs(axis.dot(b.axes[i]));
    }
    const penetration = ra + rb - Math.abs(delta.dot(axis));
    if (penetration <= 0) return 0;
    depth = Math.min(depth, penetration);
  }
  return Number.isFinite(depth) ? depth : 0;
}

function isUnder(byId, id, ancestor) {
  for (let n = 0; id && n < byId.size; n++) {
    if (id === ancestor) return true;
    id = byId.get(id)?.parent || "";
  }
  return false;
}

// Static interference check for the bodies a student has added to the stage.
// Workbench electronic modules are excluded unless they were explicitly made solid.
export function interferencePairs(states) {
  const list = [...states.values()].filter((t) => {
    const o = t.o;
    return !o.dynamic && o.solid && ["box", "cyl", "ball", "wall"].includes(o.kind);
  });
  const byId = new Map([...states.values()].map((t) => [t.o.id, t.o]));
  const found = [];
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j], ao = a.o, bo = b.o;
      if (
        isUnder(byId, ao.id, bo.id) || isUnder(byId, bo.id, ao.id) ||
        ao.anchor === bo.id || bo.anchor === ao.id ||
        ao.parent === bo.id || bo.parent === ao.id
      ) continue;
      const aq = rotationOf(a).normalize(), bq = rotationOf(b).normalize();
      const A = {
        center: new T.Vector3(a.x, a.y + ao.h / 2, a.z),
        axes: axes(aq),
        half: [ao.w / 2, ao.h / 2, ao.d / 2],
      };
      const B = {
        center: new T.Vector3(b.x, b.y + bo.h / 2, b.z),
        axes: axes(bq),
        half: [bo.w / 2, bo.h / 2, bo.d / 2],
      };
      const depth = overlapDepth(A, B);
      if (depth > 0.002) found.push({ a: ao, b: bo, depth });
    }
  return found;
}

export function designReview(doc, states) {
  const entries = [];
  let known = 0, totalMass = 0;
  const com = new T.Vector3();
  for (const t of states.values()) {
    const o = t.o, mass = estimatedMass(o);
    const volume = volumeOf(o);
    entries.push({ id: o.id, name: o.name, kind: o.kind, material: o.material || "", volume, ...(mass || { kg: null, source: "未计入" }) });
    if (mass?.kg != null) {
      known++;
      totalMass += mass.kg;
      com.add(new T.Vector3(t.x, t.y + o.h / 2, t.z).multiplyScalar(mass.kg));
    }
  }
  const interferences = interferencePairs(states).map(({ a, b, depth }) => ({
    a: { id: a.id, name: a.name }, b: { id: b.id, name: b.name }, depth,
  }));
  return {
    entries,
    objectCount: doc.items.length,
    massCount: known,
    totalMass,
    centerOfMass: known ? com.divideScalar(totalMass).toArray() : null,
    interferences,
  };
}

function csvCell(value) {
  let text = String(value ?? "");
  if (/^[=+@\-\s]/.test(text)) text = "'" + text;
  return '"' + text.replaceAll('"', '""') + '"';
}

export function designCsv(review) {
  const rows = [
    ["名称", "编号", "类型", "材料", "体积_cm3", "估算质量_kg", "质量来源"],
    ...review.entries.map((e) => [
      e.name, e.id, e.kind, e.material ? MATERIALS[e.material]?.label || e.material : "",
      (e.volume * 1e6).toFixed(3), e.kg == null ? "" : e.kg.toFixed(5), e.source,
    ]),
    [],
    ["疑似静态干涉", "零件 A", "零件 B", "最小重叠深度_mm"],
    ...review.interferences.map((hit, i) => [i + 1, hit.a.name + " · " + hit.a.id, hit.b.name + " · " + hit.b.id, (hit.depth * 1000).toFixed(2)]),
  ];
  return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}
