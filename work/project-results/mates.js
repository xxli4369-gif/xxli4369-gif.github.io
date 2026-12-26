// Lightweight, persistent placement mates for the browser CAD editor.
// They are intentionally limited to face contact and centred alignment; they
// are not a general-purpose constraint solver.
const AXES = ["x", "y", "z"];
const SIZE = { x: "w", y: "h", z: "d" };
const FACE = { "x+": "X+ 右面", "x-": "X− 左面", "y+": "Y+ 顶面", "y-": "Y− 底面", "z+": "Z+ 前面", "z-": "Z− 后面" };

export function normalizeMate(raw) {
  if (!raw || typeof raw !== "object") return null;
  if (raw.type === "face" && AXES.includes(raw.axis) && (raw.sign === 1 || raw.sign === -1) && Number.isFinite(raw.gap) && Math.abs(raw.gap) <= 20)
    return { type: "face", axis: raw.axis, sign: raw.sign, gap: raw.gap };
  if (raw.type === "center" && AXES.includes(raw.axis) && Number.isFinite(raw.offset) && Math.abs(raw.offset) <= 20)
    return { type: "center", axis: raw.axis, offset: raw.offset };
  return null;
}

export function mateLabel(mate) {
  if (!mate) return "";
  if (mate.type === "face") return (FACE[mate.axis + (mate.sign > 0 ? "+" : "-")] || mate.axis) + "贴合 · 间隙 " + (mate.gap * 1000).toFixed(1) + " mm";
  return "中心对齐 · " + mate.axis.toUpperCase() + " 轴偏置 " + (mate.offset * 1000).toFixed(1) + " mm";
}

export function solveMates(items) {
  const byId = new Map(items.map((o) => [o.id, o]));
  let changed = 0;
  for (const o of items) {
    if (!o.mate) continue;
    const b = byId.get(o.parent);
    if (!b || b === o || b.dynamic) continue;
    const before = [o.x, o.y, o.z, o.yaw, o.bank, o.incline];
    if (o.mate.type === "face") {
      const { axis, sign, gap } = o.mate;
      const bSize = b[SIZE[axis]], oSize = o[SIZE[axis]];
      const centre = sign * (bSize / 2 + oSize / 2 + gap);
      o.yaw = o.bank = o.incline = 0;
      o.x = 0;
      o.y = (b.h - o.h) / 2;
      o.z = 0;
      if (axis === "x") o.x = centre;
      else if (axis === "y") o.y = centre + (b.h - o.h) / 2;
      else o.z = centre;
    } else if (o.mate.type === "center") {
      const { axis, offset } = o.mate;
      o.x = 0;
      o.y = (b.h - o.h) / 2;
      o.z = 0;
      if (axis === "x") o.x = offset;
      else if (axis === "y") o.y += offset;
      else o.z = offset;
    }
    if (before.some((v, i) => Math.abs(v - [o.x, o.y, o.z, o.yaw, o.bank, o.incline][i]) > 1e-9)) changed++;
  }
  return changed;
}
