import * as T from "./three.module.min.js";
import { CSG } from "./solid-csg.js";

// Only the triangle soup is persisted. No executable content, remote buffers or shader programs.
const LIMIT = 20000;
function requireMesh(ok, message = "模型数据损坏，需使用未压缩的三角网格。") {
  if (!ok) throw Error(message);
}
function numbers(a) {
  return a.map((n) => +n.toFixed(6));
}
function positions(g) {
  const a = g.index ? g.toNonIndexed() : g;
  return Array.from(a.getAttribute("position").array);
}
export function normalizeMesh(vertices, sourceUnit = 1) {
  requireMesh(
    vertices.length > 0 && vertices.length % 9 === 0 && vertices.every(Number.isFinite),
    "结果为空或网格不完整。",
  );
  requireMesh(vertices.length <= LIMIT * 9, "网格超过 20,000 个三角面，请先在建模软件中减面。");
  const bounds = new T.Box3().setFromArray(vertices);
  const center = bounds.getCenter(new T.Vector3()).toArray(),
    size = bounds.getSize(new T.Vector3()).toArray();
  const dims = size.map((n) => n * sourceUnit);
  requireMesh(Math.max(...dims) <= 20 && Math.max(...dims) >= 0.001, "尺寸超出 1 mm 至 20 m，请检查导入单位。");
  const [w, h, d] = dims.map((n) => Math.max(0.001, +n.toFixed(6)));
  return { w, h, d, mesh: numbers(vertices.map((v, i) => (v - center[i % 3]) / (size[i % 3] || 1))), center };
}
export function geometry(o) {
  if (o.mesh) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(o.mesh, 3));
    g.computeVertexNormals();
    return g;
  }
  if (o.kind === "cyl") return new T.CylinderGeometry(0.5, 0.5, 1, 32);
  if (o.kind === "ball") return new T.SphereGeometry(0.5, 16, 10);
  return new T.BoxGeometry();
}
// Binary STL in millimetres, in the part's local frame (origin at its centre).
// Only triangle positions are needed, so hardware proxy bodies are not exported.
export function stlBinary(o, unit = 1000) {
  requireMesh(
    o && (o.mesh || ["box", "cyl", "ball"].includes(o.kind)) && [o.w, o.h, o.d].every((n) => Number.isFinite(n) && n > 0),
    "请选择一个自建 CAD 实体再导出 STL。",
  );
  const g = geometry(o), source = g.index ? g.toNonIndexed() : g, pos = source.getAttribute("position").array;
  const count = pos.length / 9;
  requireMesh(Number.isInteger(count) && count > 0 && count <= LIMIT, "网格为空或超过 20,000 个三角面。");
  const out = new ArrayBuffer(84 + count * 50), v = new DataView(out);
  const title = "Xinchuang Workshop binary STL - millimetres - local part frame";
  for (let i = 0; i < title.length; i++) v.setUint8(i, title.charCodeAt(i));
  v.setUint32(80, count, true);
  let off = 84;
  for (let t = 0; t < count; t++) {
    const p = [];
    for (let k = 0; k < 9; k++) p.push(pos[t * 9 + k] * [o.w, o.h, o.d][k % 3] * unit);
    const ux = p[3] - p[0], uy = p[4] - p[1], uz = p[5] - p[2];
    const wx = p[6] - p[0], wy = p[7] - p[1], wz = p[8] - p[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    const len = Math.hypot(nx, ny, nz);
    if (len > 1e-12) {
      nx /= len; ny /= len; nz /= len;
    } else nx = ny = nz = 0;
    v.setFloat32(off, nx, true); v.setFloat32(off + 4, ny, true); v.setFloat32(off + 8, nz, true); off += 12;
    for (const n of p) { v.setFloat32(off, n, true); off += 4; }
    v.setUint16(off, 0, true); off += 2;
  }
  g.dispose();
  if (source !== g) source.dispose();
  return out;
}
export function surface(kind, points, height = 0.18, bevel = 0) {
  const p = points.map(([x, y]) => new T.Vector2(x, -y));
  requireMesh(p.length >= 3 && Math.abs(T.ShapeUtils.area(p)) > 0.00001, "请画出至少三个不共线的点。");
  const shape = new T.Shape(p);
  shape.closePath();
  if (kind === "ring") {
    const hole = new T.Path();
    hole.absarc(0, 0, 0.29, 0, Math.PI * 2, false);
    shape.holes.push(hole);
  }
  const g = new T.ExtrudeGeometry(shape, {
    depth: height,
    steps: 1,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 3,
    curveSegments: 16,
  });
  g.rotateX(-Math.PI / 2);
  const data = normalizeMesh(positions(g));
  g.dispose();
  return data;
}
// A dimension-driven rounded block. The caller keeps the requested envelope;
// the generated triangle soup is normalised to that envelope for the renderer
// and the physics colliders.
export function roundedBox(w = 0.8, h = 0.5, d = 0.6, r = 0.04) {
  requireMesh(
    [w, h, d, r].every(Number.isFinite) && w > 0 && h > 0 && d > 0 && r >= 0,
    "请填写有效的圆角盒尺寸与半径。",
  );
  const radius = Math.min(r, w * 0.49, d * 0.49, h * 0.45);
  let points;
  if (radius <= 1e-6) {
    points = [
      [-w / 2, -d / 2],
      [w / 2, -d / 2],
      [w / 2, d / 2],
      [-w / 2, d / 2],
    ];
  } else {
    points = [];
    const segments = 6;
    for (const [cx, cz, start] of [
      [w / 2 - radius, d / 2 - radius, 0],
      [-w / 2 + radius, d / 2 - radius, Math.PI / 2],
      [-w / 2 + radius, -d / 2 + radius, Math.PI],
      [w / 2 - radius, -d / 2 + radius, Math.PI * 1.5],
    ])
      for (let i = 0; i <= segments; i++) {
        const angle = start + (Math.PI / 2) * (i / segments);
        points.push([cx + radius * Math.cos(angle), cz + radius * Math.sin(angle)]);
      }
  }
  const data = surface("", points, h, radius);
  return { ...data, w, h, d };
}
export function hexPrism(w = 0.6, h = 0.3, d = 0.6) {
  requireMesh(
    [w, h, d].every(Number.isFinite) && w > 0 && h > 0 && d > 0,
    "请填写有效的六角柱尺寸。",
  );
  const points = Array.from({ length: 6 }, (_, i) => {
    const angle = Math.PI / 6 + (i * Math.PI * 2) / 6;
    return [(Math.cos(angle) * w) / 2, (Math.sin(angle) * d) / 2];
  });
  return { ...surface("", points, h), w, h, d };
}
// Local features for a single CAD body. All coordinates are in the body's
// lower-centre editor space, so a feature stays attached when the part moves.
function localMesh(o) {
  const mesh = new T.Mesh(geometry(o));
  mesh.scale.set(o.w, o.h, o.d);
  mesh.updateMatrix();
  return mesh;
}
function subtractLocal(base, cutter) {
  let result;
  try {
    result = CSG.subtract(base, cutter);
    result.geometry.applyMatrix4(result.matrix);
    return normalizeMesh(positions(result.geometry));
  } finally {
    base.geometry.dispose();
    cutter.geometry.dispose();
    result?.geometry.dispose();
  }
}
export function cutFeature(o, spec = {}) {
  requireMesh(
    o && ["box", "cyl", "ball"].includes(o.kind) && [o.w, o.h, o.d].every(n => Number.isFinite(n) && n > 0),
    "请选择一个可加工的自建实体。",
  );
  const x = Number(spec.x || 0), z = Number(spec.z || 0);
  let cutter, height, width;
  if (spec.type === "hole") {
    const diameter = Number(spec.diameter);
    requireMesh(Number.isFinite(diameter) && diameter >= 0.002, "孔径至少为 2 mm。");
    const through = spec.through === true;
    const depth = Number(spec.depth);
    requireMesh(
      through || (Number.isFinite(depth) && depth > 0),
      "请填写有效的孔深，或勾选通孔。",
    );
    requireMesh(
      diameter < Math.min(o.w, o.d) * 0.92,
      "孔径必须小于零件的最小水平尺寸，避免切穿侧壁。",
    );
    height = through ? o.h + 0.004 : Math.min(depth, o.h - 0.004) + 0.002;
    requireMesh(through || depth < o.h - 0.0001, "盲孔深度必须小于零件高度；贯穿请使用通孔。");
    width = diameter;
    const radius = diameter / 2;
    requireMesh(
      Math.abs(x) + radius < o.w / 2 - 0.0001 && Math.abs(z) + radius < o.d / 2 - 0.0001,
      "孔必须完整位于零件内部。",
    );
    cutter = new T.Mesh(new T.CylinderGeometry(radius, radius, height, 28));
    cutter.position.set(x, through ? 0 : o.h / 2 - height / 2 + 0.001, z);
  } else if (spec.type === "slot") {
    width = Number(spec.width);
    const length = Number(spec.length);
    const depth = Number(spec.depth);
    requireMesh(
      [width, length, depth].every(n => Number.isFinite(n) && n > 0),
      "请填写有效的槽宽、槽长与槽深。",
    );
    requireMesh(
      width < o.w * 0.96 && length < o.d * 0.96 && depth < o.h - 0.0001,
      "槽必须位于零件内部且浅于零件高度。",
    );
    requireMesh(
      Math.abs(x) + width / 2 < o.w / 2 - 0.0001 && Math.abs(z) + length / 2 < o.d / 2 - 0.0001,
      "矩形槽必须完整位于零件内部。",
    );
    height = depth + 0.002;
    cutter = new T.Mesh(new T.BoxGeometry(width, height, length));
    cutter.position.set(x, o.h / 2 - height / 2 + 0.001, z);
  } else throw Error("暂不支持该特征类型。");
  cutter.updateMatrix();
  return subtractLocal(localMesh(o), cutter);
}
export function shellFeature(o, thick = 0.02, openTop = false) {
  requireMesh(
    o && ["box", "cyl", "ball"].includes(o.kind) && [o.w, o.h, o.d].every(n => Number.isFinite(n) && n > 0),
    "请选择一个可抽壳的自建实体。",
  );
  const t = Number(thick), limit = Math.min(o.w, o.h, o.d) / 2;
  requireMesh(Number.isFinite(t) && t >= 0.001 && t < limit, "壁厚必须小于最小外形尺寸的一半。");
  const cutter = new T.Mesh(
    new T.BoxGeometry(
      Math.max(0.001, o.w - 2 * t),
      Math.max(0.001, openTop ? o.h - t + 0.004 : o.h - 2 * t),
      Math.max(0.001, o.d - 2 * t),
    ),
  );
  if (openTop) cutter.position.y = t / 2 + 0.001;
  cutter.updateMatrix();
  return subtractLocal(localMesh(o), cutter);
}
export function primitive(kind) {
  const approximate = (r, count) =>
    Array.from({ length: count }, (_, i) => [
      r(i) * Math.cos((2 * Math.PI * i) / count),
      r(i) * Math.sin((2 * Math.PI * i) / count),
    ]);
  if (kind === "cone") {
    const g = new T.ConeGeometry(0.5, 1, 40);
    return normalizeMesh(positions(g));
  }
  if (kind === "torus")
    return normalizeMesh(positions(new T.TorusGeometry(0.4, 0.1, 12, 48).rotateX(Math.PI / 2)));
  if (kind === "gear")
    return surface(
      "ring",
      approximate((i) => (i % 4 < 2 ? 0.44 : 0.52), 72),
      0.13,
    );
  if (kind === "tube")
    return surface(
      "ring",
      approximate(() => 0.5, 48),
      0.9,
    );
  if (kind === "rail")
    return surface(
      "",
      [
        [-0.45, -0.45],
        [0.45, -0.45],
        [0.45, -0.36],
        [-0.36, -0.36],
        [-0.36, 0.45],
        [-0.45, 0.45],
      ],
      1.7,
    );
  if (kind === "bevel")
    return surface(
      "",
      [
        [-0.45, -0.45],
        [0.45, -0.45],
        [0.45, 0.45],
        [-0.45, 0.45],
      ],
      0.62,
      0.05,
    );
  throw Error("未知实体");
}
export function booleanShape(a, b, op) {
  requireMesh(
    [a, b].every(
      (o) =>
        ["box", "ball", "cyl", "wall"].includes(o.kind) &&
        !o.hardware &&
        !o.parent &&
        !o.dynamic &&
        !o.inputs.some(Boolean),
    ),
    "请使用两个独立、未绑定的基础形状。",
  );
  requireMesh(
    (a.mesh?.length || 0) + (b.mesh?.length || 0) <= 23040,
    "布尔运算请使用合计不超过 2,560 个三角面的简单模型。",
  );
  const build = (o) => {
    const g = geometry(o);
    const m = new T.Mesh(g);
    m.position.set(o.x, o.y + o.h / 2, o.z);
    m.rotation.set((-o.bank * Math.PI) / 180, (-o.yaw * Math.PI) / 180, (o.incline * Math.PI) / 180, "YZX");
    m.scale.set(o.w, o.h, o.d);
    m.updateMatrix();
    return m;
  };
  const l = build(a),
    r = build(b);
  try {
    const result = CSG[op](l, r);
    result.geometry.applyMatrix4(result.matrix);
    const data = normalizeMesh(positions(result.geometry));
    const [x, y, z] = data.center;
    return { ...data, x, y: y - data.h / 2, z, bank: 0, incline: 0, yaw: 0 };
  } finally {
    l.geometry.dispose();
    r.geometry.dispose();
  }
}
// Static glTF 2.0 scenes, preserving transforms, indexed primitives and instancing.
function glb(buf) {
  const d = new DataView(buf),
    u = (off) => d.getUint32(off, true);
  requireMesh(u(0) === 0x46546c67 && u(4) === 2 && u(8) === buf.byteLength && u(16) === 0x4e4f534a);
  const scene = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, u(12))));
  const base = 28 + u(12);
  requireMesh(
    u(base - 4) === 0x004e4942 &&
      base + u(base - 8) <= buf.byteLength &&
      scene.buffers.length === 1 &&
      !scene.buffers[0].uri,
  );
  requireMesh(!scene.skins?.length && !scene.extensionsRequired?.length, "请导出不带骨骼和压缩扩展的静态 GLB。");
  function reader(i, point) {
    const a = scene.accessors[i],
      b = scene.bufferViews[a.bufferView];
    const bytes = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
    const length = point ? 3 : 1,
      stride = b.byteStride || bytes * length,
      start = (b.byteOffset || 0) + (a.byteOffset || 0);
    requireMesh(
      !a.sparse &&
        bytes &&
        b.buffer === 0 &&
        Number.isInteger(a.count) &&
        a.count >= 0 &&
        Number.isInteger(stride) &&
        stride >= bytes * length &&
        start >= 0 &&
        start + (a.count - 1) * stride + bytes * length <= u(base - 8),
    );
    requireMesh(
      point ? a.type === "VEC3" && a.componentType === 5126 : a.type === "SCALAR" && a.componentType !== 5126,
    );
    return {
      count: a.count,
      get(j, k = 0) {
        requireMesh(j < a.count && j >= 0);
        const offset = base + start + j * stride + k * bytes;
        return point
          ? d.getFloat32(offset, true)
          : bytes === 1
            ? d.getUint8(offset)
            : bytes === 2
              ? d.getUint16(offset, true)
              : u(offset);
      },
    };
  }
  const result = [],
    seen = new Set();
  function walk(i, parent, level) {
    requireMesh(level <= 64 && !seen.has(i) && seen.size < 4096);
    seen.add(i);
    const n = scene.nodes[i],
      local = new T.Matrix4();
    if (n.matrix) local.fromArray(n.matrix);
    else
      local.compose(
        new T.Vector3(...(n.translation || [0, 0, 0])),
        new T.Quaternion(...(n.rotation || [0, 0, 0, 1])),
        new T.Vector3(...(n.scale || [1, 1, 1])),
      );
    const m = parent.clone().multiply(local),
      mirror = m.determinant() < 0;
    if (n.mesh != null)
      for (const p of scene.meshes[n.mesh].primitives) {
        requireMesh((p.mode ?? 4) === 4 && !p.extensions?.KHR_draco_mesh_compression);
        const pts = reader(p.attributes.POSITION, true),
          indices = p.indices == null ? null : reader(p.indices, false),
          count = indices?.count ?? pts.count;
        requireMesh(count % 3 === 0 && result.length + count * 3 <= LIMIT * 9, "只支持 20,000 面以内的三角网格。");
        for (let j = 0; j < count; j++) {
          const k = mirror ? j + 1 - (j % 3) + (1 - (j % 3)) : j;
          const idx = indices ? indices.get(k) : k;
          const point = new T.Vector3(pts.get(idx), pts.get(idx, 1), pts.get(idx, 2)).applyMatrix4(m);
          result.push(point.x, point.y, point.z);
        }
      }
    for (const c of n.children || []) walk(c, m, level + 1);
  }
  for (const i of scene.scenes[scene.scene || 0].nodes) walk(i, new T.Matrix4(), 0);
  return result;
}
export function decodeMesh(buffer, format, unit) {
  requireMesh(buffer.byteLength <= 12 * 1024 * 1024 && buffer.byteLength > 12, "文件限 12 MB。");
  const v = new DataView(buffer),
    a = [];
  if (format === "glb") return normalizeMesh(glb(buffer), unit);
  if (format === "stl" && buffer.byteLength >= 84 && 84 + v.getUint32(80, true) * 50 === buffer.byteLength) {
    requireMesh(v.getUint32(80, true) <= LIMIT, "STL 超过 20,000 个三角面。");
    for (let off = 84; off < buffer.byteLength; off += 50)
      for (let j = 0; j < 9; j++) a.push(v.getFloat32(off + 12 + 4 * j, true));
  } else {
    requireMesh(["stl", "obj"].includes(format), "需选择 GLB、STL 或 OBJ 文件。");
    const points = [];
    for (const line of new TextDecoder().decode(buffer).split(/\r?\n/)) {
      const [k, ...args] = line.trim().split(/\s+/);
      if (format === "obj" && k === "v") points.push(args.slice(0, 3).map(Number));
      if (format === "obj" && k === "f") {
        const ids = args.map((s) => Number(s.split("/")[0])).map((n) => points[n < 0 ? points.length + n : n - 1]);
        for (let j = 2; j < ids.length; j++) {
          requireMesh(a.length < LIMIT * 9);
          a.push(...ids[0], ...ids[j - 1], ...ids[j]);
        }
      }
      if (format === "stl" && k === "vertex") a.push(...args.slice(0, 3).map(Number));
      requireMesh(a.length <= LIMIT * 9 && points.length <= 100000);
    }
  }
  return normalizeMesh(a, unit);
}
