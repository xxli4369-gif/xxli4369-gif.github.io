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

// Static support review uses world-space corners of the same solid list as the
// interference check. It is an OBB approximation, not a contact solver.
function staticSolids(states) {
  return [...states.values()].filter((t) => {
    const o = t.o;
    return !o.dynamic && o.solid && ["box", "cyl", "ball", "wall"].includes(o.kind);
  });
}

function worldCorners(t) {
  const o = t.o, q = rotationOf(t), out = [];
  for (const sx of [-0.5, 0.5])
    for (const sy of [-0.5, 0.5])
      for (const sz of [-0.5, 0.5]) {
        const v = new T.Vector3(sx * o.w, sy * o.h, sz * o.d).applyQuaternion(q);
        out.push({ x: t.x + v.x, y: t.y + o.h / 2 + v.y, z: t.z + v.z });
      }
  return out;
}

function hull2D(points) {
  const sorted = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const pts = sorted.filter((p, i) => i === 0 || Math.abs(p[0] - sorted[i - 1][0]) > 1e-12 || Math.abs(p[1] - sorted[i - 1][1]) > 1e-12);
  if (pts.length <= 2) return pts;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 1e-12) lower.pop();
    lower.push(p);
  }
  const upper = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 1e-12) upper.pop();
    upper.push(p);
  }
  lower.pop();
  upper.pop();
  const hull = lower.concat(upper);
  let area = 0;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return area < 0 ? hull.reverse() : hull;
}

function pointSegmentDistance(p, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const length = dx * dx + dz * dz;
  const u = length ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / length)) : 0;
  return Math.hypot(p[0] - (a[0] + u * dx), p[1] - (a[1] + u * dz));
}

function supportReview(solids, centerOfMass) {
  if (!solids.length) return null;
  let lowest = Infinity;
  const corners = solids.map((t) => {
    const pts = worldCorners(t);
    for (const p of pts) if (p.y < lowest) lowest = p.y;
    return { t, pts };
  });
  const tolerance = 0.004; // four millimetres: same scale as the interference clearance
  const foot = [], contributors = new Set();
  for (const { t, pts } of corners) {
    let touching = false;
    for (const p of pts)
      if (p.y <= lowest + tolerance) {
        foot.push([p.x, p.z]);
        touching = true;
      }
    if (touching) contributors.add(t.o.name);
  }
  const hull = hull2D(foot);
  let area = 0;
  for (let i = 0; i < hull.length; i++) {
    const a = hull[i], b = hull[(i + 1) % hull.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  area = Math.abs(area) / 2;
  let inside = null, margin = null;
  if (centerOfMass && hull.length >= 3) {
    inside = true;
    let nearest = Infinity;
    for (let i = 0; i < hull.length; i++) {
      const a = hull[i], b = hull[(i + 1) % hull.length];
      const cross = (b[0] - a[0]) * (centerOfMass[2] - a[1]) - (b[1] - a[1]) * (centerOfMass[0] - a[0]);
      if (cross < -1e-10) inside = false;
      nearest = Math.min(nearest, pointSegmentDistance([centerOfMass[0], centerOfMass[2]], a, b));
    }
    margin = inside ? nearest : -nearest;
  }
  return { y: lowest, tolerance, hull, area, inside, margin, points: foot.length, contributors: [...contributors] };
}

function materialGroupsOf(entries) {
  const groups = new Map();
  for (const e of entries) {
    const key = e.material || "";
    if (!groups.has(key)) {
      groups.set(key, {
        key,
        label: e.material ? MATERIALS[e.material]?.label || e.material : e.kg == null ? "未计入质量" : "未指定材料",
        count: 0,
        weighed: 0,
        mass: 0,
      });
    }
    const g = groups.get(key);
    g.count++;
    if (e.kg != null) {
      g.weighed++;
      g.mass += e.kg;
    }
  }
  return [...groups.values()];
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
  const solids = staticSolids(states);
  let bounds = null;
  if (solids.length) {
    const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (const t of solids)
      for (const p of worldCorners(t)) {
        const v = [p.x, p.y, p.z];
        for (let i = 0; i < 3; i++) {
          if (v[i] < min[i]) min[i] = v[i];
          if (v[i] > max[i]) max[i] = v[i];
        }
      }
    bounds = { min, max, size: max.map((v, i) => v - min[i]) };
  }
  const centerOfMass = known ? com.clone().divideScalar(totalMass).toArray() : null;
  const support = supportReview(solids, centerOfMass);
  const materialGroups = materialGroupsOf(entries);
  return {
    entries,
    objectCount: doc.items.length,
    massCount: known,
    totalMass,
    centerOfMass,
    interferences,
    bounds,
    support,
    materialGroups,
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
  if (review.bounds) {
    rows.push([], ["总成包围尺寸_mm", "X", "Y", "Z"], ["", ...review.bounds.size.map((n) => (n * 1000).toFixed(2))]);
  }
  if (review.support) {
    const s = review.support;
    rows.push(
      [],
      ["支撑最低点_Y_mm", (s.y * 1000).toFixed(2), "支撑凸包顶点数", s.hull.length, "支撑投影面积_mm2", (s.area * 1e6).toFixed(1)],
      ["质心投影在支撑多边形内", s.inside == null ? "—" : s.inside ? "是" : "否", "质心投影到支撑边界_mm", s.margin == null ? "—" : (s.margin * 1000).toFixed(2)],
      ["支撑接触件", s.contributors.join("；"), "", ""],
      [],
      ["材料分组", "件数", "计入质量件数", "估算质量_kg"],
      ...review.materialGroups.map((g) => [g.label, g.count, g.weighed, g.mass.toFixed(5)]),
    );
  }
  return "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}
