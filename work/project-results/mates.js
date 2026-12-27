// Rule-based, persistent placement mates for the browser CAD editor.
// Each mate fixes a small set of local degrees of freedom relative to one
// reference part. Several mates can be stacked on the same part; conflicting
// or redundant constraints are reported instead of silently overwriting each
// other. This is a lightweight placement checker, not a general 6-DOF solver.
const AXES = ["x", "y", "z"];
const SIZE = { x: "w", y: "h", z: "d" };
const FACE = { "x+": "X+ 右面", "x-": "X− 左面", "y+": "Y+ 顶面", "y-": "Y− 底面", "z+": "Z+ 前面", "z-": "Z− 后面" };
const DOF_LABEL = { cx: "X 位置", cy: "Y 位置", cz: "Z 位置", rx: "绕 X 转角", ry: "绕 Y 转角", rz: "绕 Z 转角" };
const TOL = 1e-7;
export const MAX_MATES = 8;

export function normalizeMate(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.type === "face" && AXES.includes(raw.axis) && (raw.sign === 1 || raw.sign === -1) && Number.isFinite(raw.gap) && Math.abs(raw.gap) <= 20)
    return { type: "face", axis: raw.axis, sign: raw.sign, gap: raw.gap };
  if (raw.type === "center" && AXES.includes(raw.axis) && Number.isFinite(raw.offset) && Math.abs(raw.offset) <= 20)
    return { type: "center", axis: raw.axis, offset: raw.offset };
  if (raw.type === "distance" && AXES.includes(raw.axis) && (raw.sign === 1 || raw.sign === -1) && Number.isFinite(raw.value) && raw.value >= 0 && raw.value <= 20)
    return { type: "distance", axis: raw.axis, sign: raw.sign, value: raw.value };
  if (raw.type === "angle" && AXES.includes(raw.axis) && Number.isFinite(raw.value) && Math.abs(raw.value) <= 180)
    return { type: "angle", axis: raw.axis, value: raw.value };
  if (raw.type === "coaxial" && AXES.includes(raw.axis)) return { type: "coaxial", axis: raw.axis };
  return null;
}

export function mateLabel(mate) {
  if (!mate) return "";
  if (mate.type === "face")
    return (FACE[mate.axis + (mate.sign > 0 ? "+" : "-")] || mate.axis) + "贴合 · 间隙 " + (mate.gap * 1000).toFixed(1) + " mm";
  if (mate.type === "center") return "中心对齐 · " + mate.axis.toUpperCase() + " 轴偏置 " + (mate.offset * 1000).toFixed(1) + " mm";
  if (mate.type === "distance")
    return (FACE[mate.axis + (mate.sign > 0 ? "+" : "-")] || mate.axis) + "距离 · 面间距 " + (mate.value * 1000).toFixed(1) + " mm";
  if (mate.type === "angle") return "绕 " + mate.axis.toUpperCase() + " 轴角度 · " + mate.value.toFixed(1) + "°";
  if (mate.type === "coaxial") return mate.axis.toUpperCase() + " 轴同轴 · 轴线重合（可滑移、可自转）";
  return "";
}

// All valid mates on a part. Old projects only carry the single `mate` field;
// new projects additionally keep the ordered `mates` list, with `mate` mirrored
// to its first entry so older readers keep seeing a familiar value.
export function matesOf(o) {
  const source = Array.isArray(o?.mates) ? o.mates : o?.mate ? [o.mate] : [];
  const list = [];
  for (const raw of source) {
    const mate = normalizeMate(raw);
    if (mate && list.length < MAX_MATES) list.push(mate);
  }
  return list;
}

export function releaseMates(o) {
  if (!o) return;
  o.mate = null;
  o.mates = [];
}

export function addMate(o, raw) {
  const mate = normalizeMate(raw);
  if (!mate) throw Error("配合参数或范围无效。");
  const list = matesOf(o);
  if (list.length >= MAX_MATES) throw Error("每个零件最多保存 " + MAX_MATES + " 条配合，请先移除一条。");
  list.push(mate);
  o.mates = list;
  o.mate = list[0];
  return mate;
}

export function removeMate(o, index) {
  const list = matesOf(o);
  list.splice(index, 1);
  o.mates = list;
  o.mate = list[0] || null;
}

function constraintsOf(mate, o, b) {
  const out = new Map();
  const axis = mate.axis;
  const extent = (a) => (b[SIZE[a]] + o[SIZE[a]]) / 2;
  const pin = (a, value) => out.set("c" + a, value);
  if (mate.type === "face") {
    for (const a of AXES) pin(a, a === axis ? mate.sign * (extent(a) + mate.gap) : 0);
    for (const a of AXES) out.set("r" + a, 0);
  } else if (mate.type === "distance") {
    // Same face-to-face spacing as a contact mate, but orientation is left
    // alone so an angle mate can be combined with it.
    for (const a of AXES) pin(a, a === axis ? mate.sign * (extent(a) + mate.value) : 0);
  } else if (mate.type === "center") {
    for (const a of AXES) pin(a, a === axis ? mate.offset : 0);
  } else if (mate.type === "angle") {
    out.set("r" + axis, mate.value);
  } else if (mate.type === "coaxial") {
    for (const a of AXES) if (a !== axis) {
      pin(a, 0);
      out.set("r" + a, 0);
    }
  }
  return out;
}

function poseOf(o, b) {
  return {
    cx: o.x,
    cy: o.y + (o.h - b.h) / 2,
    cz: o.z,
    rx: o.bank,
    ry: o.yaw,
    rz: o.incline,
  };
}

function applyPose(o, b, pose) {
  // Remove binary noise such as 0.6499999999999999 from the editable fields.
  // The unit is metres / degrees, so a 1e-9 step is far below display precision.
  const tidy = (v) => Math.round(v * 1e9) / 1e9;
  o.x = tidy(pose.cx);
  o.y = tidy(pose.cy + (b.h - o.h) / 2);
  o.z = tidy(pose.cz);
  o.incline = tidy(pose.rz);
  o.yaw = tidy(pose.ry);
  o.bank = tidy(pose.rx);
}

// Solved status of the last solveMates() call, keyed by object id. The editor
// reads this after prepare() to show remaining DOF and conflicts. It is
// derived data and is never serialised.
export const mateReport = new Map();

export function solveMates(items) {
  mateReport.clear();
  let changed = 0;
  const byId = new Map(items.map((o) => [o.id, o]));
  for (const o of items) {
    const list = matesOf(o);
    if (!list.length) continue;
    const b = byId.get(o.parent);
    if (!b || b === o || b.dynamic) continue;
    const locked = new Map();
    const conflicts = [];
    const redundant = [];
    for (let i = 0; i < list.length; i++) {
      const wanted = constraintsOf(list[i], o, b);
      let clash = "";
      for (const [key, value] of wanted)
        if (locked.has(key) && Math.abs(locked.get(key).value - value) > TOL) {
          clash = key;
          break;
        }
      if (clash) {
        conflicts.push("第 " + (i + 1) + " 条「" + mateLabel(list[i]) + "」与第 " + (locked.get(clash).at + 1) + " 条在" + DOF_LABEL[clash] + "上冲突，已忽略该条");
        continue;
      }
      let added = false;
      for (const [key, value] of wanted)
        if (!locked.has(key)) {
          locked.set(key, { value, at: i });
          added = true;
        }
      if (!added) redundant.push("第 " + (i + 1) + " 条「" + mateLabel(list[i]) + "」是重复约束（过约束）");
    }
    const before = poseOf(o, b);
    const next = { ...before };
    for (const [key, it] of locked) next[key] = it.value;
    if (!Object.values(next).every(Number.isFinite)) continue;
    if (Object.keys(next).some((key) => Math.abs(before[key] - next[key]) > 1e-9)) {
      applyPose(o, b, next);
      changed++;
    }
    mateReport.set(o.id, {
      count: list.length,
      applied: list.length - conflicts.length,
      dof: Math.max(0, 6 - locked.size),
      conflicts,
      redundant,
    });
  }
  return changed;
}
