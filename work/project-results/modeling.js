import { localDelta, capacity, checks, ownerIds, wheelLayout } from "./assembly.js";
import { surface, primitive, booleanShape, decodeMesh, roundedBox, hexPrism, cutFeature, shellFeature, stlBinary } from "./mesh-tools.js";
import { MATERIALS, designReview, designCsv } from "./cad-review.js";
import { mateLabel, matesOf, releaseMates, addMate, removeMate, mateReport, MAX_MATES } from "./mates.js";
import { isBelow, slots, accepts } from "./world-model.js";

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const tidy = (v) => +v.toFixed(5);
export function modeling(api) {
  const {
    stage,
    A,
    q,
    el,
    btn,
    note,
    join,
    field,
    select,
    title,
    message,
    side,
    place,
    attach,
    change,
    selectObject,
    bring,
    current,
    lookup,
  } = api;
  const toolbox = el("div", "cad-tools");
  const overlay = el("div", "cad-axis");
  const dialog = el("dialog", "cad-window");
  const shell = q(".we-viewport");
  shell.append(toolbox, overlay);
  stage.append(dialog);
  const actions = [
    ["g", "移动"],
    ["r", "旋转"],
    ["s", "缩放"],
  ];
  let tool = "g",
    axis = "",
    drag = null,
    extra = new Set(),
    additive = false,
    reviewItems = [],
    lastError = "";
  const toolBtn = (text, fn, attr) => {
    const b = btn(text, fn);
    b.dataset.op = attr;
    toolbox.append(b);
    return b;
  };
  const chosen = () => [current(), ...[...extra].map(lookup)].filter((x, i, all) => x && all.indexOf(x) === i);
  const single = () => {
    extra.clear();
  };
  const marked = (id) => api.selected === id || extra.has(id);
  function pick(id, more = false) {
    if (!id || !current() || api.active || !(more || additive)) return selectObject(id);
    if (id === api.selected) {
      if (extra.size) {
        const prev = [...extra].at(-1);
        extra.delete(prev);
        api.choose(prev);
      }
    } else if (extra.has(id)) extra.delete(id);
    else {
      extra.add(api.selected);
      api.choose(id);
    }
    api.reset();
  }
  function panel(text) {
    dialog.replaceChildren();
    const head = el("div", "cad-head"),
      body = el("div", "cad-content");
    head.append(
      el("strong", null, text),
      btn("关闭", () => dialog.close()),
    );
    dialog.append(head, body);
    if (!dialog.open) dialog.showModal();
    return body;
  }
  function row(...items) {
    const box = el("div", "cad-row");
    box.append(...items);
    return box;
  }
  function report(parent, text) {
    const line = note(text);
    line.classList.add("cad-warning");
    line.setAttribute("role", "status");
    parent.append(line);
    return line;
  }
  function inventory() {
    const doc = api.doc,
      used = doc.items.filter((o) => o.hardware);
    const body = panel(
      "项目清单 · " + A.items.length + " 件硬件 / " + (doc.items.length - used.length) + " 件场景结构",
    );
    const input = el("input");
    input.placeholder = "搜索型号、实例编号、引脚";
    input.setAttribute("aria-label", "搜索硬件");
    const add = btn("放置全部未装配器件", () => {
      change(() => bring());
      dialog.close();
      inventory();
    });
    add.disabled = api.active || used.length === A.items.length;
    const circuit = btn(api.circuit ? "回到三维视图" : "查看实际接线", () => {
      dialog.close();
      api.toggleCircuit();
    });
    circuit.disabled = !A.items.length;
    body.append(row(add, circuit));
    if (api.legacy)
      body.append(
        btn("下载迁移前的场景数据", () => {
          const link = el("a");
          link.href = URL.createObjectURL(new Blob([JSON.stringify(api.legacy)], { type: "application/json" }));
          link.download = "world-before-migration.json";
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        }),
      );
    if (reviewItems.length) {
      const d = el("details", "cad-diff");
      d.open = true;
      d.append(el("summary", null, "与上次场景的差异 · " + reviewItems.length));
      for (const s of reviewItems) d.append(note(s));
      d.append(
        btn("已核对", () => {
          reviewItems = [];
          d.remove();
          sync();
        }),
      );
      body.append(d);
    }
    const warnings = checks(doc, A, api.model);
    if (warnings.length) {
      const d = el("details", "cad-diff");
      d.append(el("summary", null, "装配与接线提示 · " + warnings.length));
      for (const [id, text] of warnings) d.append(btn(text, () => focus(id)));
      body.append(d);
    }
    const list = el("div", "cad-stock");
    body.append(
      note("器件来自当前工作台。缩略贴图和形体为示意，尺寸以属性为准。只有绑定且得到有效信号的器件参与联动。"),
      input,
      list,
    );
    input.oninput = () => {
      list.replaceChildren();
      for (const p of A.items) {
        const m = p.model,
          links = A.wiring?.filter((w) => w.some((k) => k.startsWith(p.id + ":"))) || [];
        if (
          ![m.key, p.id, p.label, ...m.contacts.map((a) => a[0])]
            .join(" ")
            .toLowerCase()
            .includes(input.value.trim().toLowerCase())
        )
          continue;
        const item = used.find((o) => o.hardware === p.id);
        const d = el("details", "cad-unit");
        d.dataset.instance = p.id;
        const label = el("summary");
        label.append(
          el("strong", null, p.label),
          el("small", null, p.id + " · " + links.length + " 根线 · " + (item ? "已放置" : "未装配")),
        );
        const keyInfo = note("型号标识 " + m.key + " · " + m.contacts.length + " 引脚");
        const channels = A.outputs.filter((c) => c.part?.id === p.id);
        d.append(
          label,
          keyInfo,
          note(
            channels.length
              ? channels.map((c) => c.label + " · " + c.id).join(" / ")
              : item?.sensor
                ? "环境探头 · " + item.sensor
                : "无独立动作 · 电路或外形示意",
          ),
        );

        if (m.key === "car-chassis")
          d.append(
            note("双 TT 总成 · 2 只轮胎 · " + wheelLayout.map((w) => w.label + " " + w.port + "±").join(" / ")),
          );
        const refs = doc.items.filter((o) => ownerIds(o, A).includes(p.id));
        for (const o of refs) d.append(btn("定位 " + o.name + " · " + o.id, () => focus(o.id)));
        if (!item && !api.active)
          d.append(
            btn("放入场地", () => {
              change(() => bring(new Set([p.id])));
              focus(api.selected);
            }),
          );
        if (A.locate)
          d.append(
            btn("返回工作台定位", () => {
              dialog.close();
              A.locate(p.id);
            }),
          );
        for (const w of links) d.append(note(w.join(" ↔ ")));
        list.append(d);
      }
      if (!list.children.length)
        list.append(note(A.items.length ? "未找到器件" : "工作台为空，可以先搭建纯机械场景。"));
    };
    input.oninput();
  }
  function exportStl(o) {
    try {
      const name = String(o.name || "part").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").trim().slice(0, 40) || "part";
      A.download(stlBinary(o), name + ".stl", "model/stl");
      message("STL 已导出：毫米单位，零件局部坐标，原点位于包围盒中心。");
    } catch (e) {
      message(e.message);
    }
  }
  function focus(id) {
    dialog.close();
    if (api.circuit) api.toggleCircuit();
    selectObject(id);
    api.view?.view?.("focus");
  }
  function setTool(next, direction = "") {
    api.view?.inspect?.("");
    tool = next;
    axis = direction;
    sync();
    message(
      actions.find((a) => a[0] === tool)[1] +
        " · " +
        (axis ? axis.toUpperCase() + " 轴" : "拖动选择项或轴柄") +
        " · Esc 取消轴锁定",
    );
  }
  for (const [id, text] of actions) toolBtn(text + " " + id.toUpperCase(), () => setTool(id), id);
  for (const k of ["x", "y", "z"]) toolBtn(k.toUpperCase(), () => setTool(tool, axis === k ? "" : k), k);
  toolBtn(
    "多选",
    () => {
      additive = !additive;
      if (!additive) single();
      api.reset();
    },
    "multi",
  );
  toolBtn(
    "吸附",
    () =>
      change(() => {
        api.doc.snap = !api.doc.snap;
      }),
    "snap",
  );
  toolBtn("装配", () => assembly(), "assembly");
  for (const [mode, label] of [
    ["explode", "分解"],
    ["clip", "剖视"],
  ])
    toolBtn(
      label,
      () => {
        const v = api.view;
        if (!v?.inspect) return message("此视图需要 WebGL。");
        v.inspect(v.inspecting === mode ? "" : mode);
        sync();
        message(
          !v.inspecting
            ? "已回到装配视图"
            : mode === "explode"
              ? "按安装层级分开展示，再点分解恢复。"
              : "沿选中零件中心的 X 平面剖切，再点剖视恢复。",
        );
      },
      mode,
    );
  const paths = [];
  for (const [i, k] of ["x", "y", "z"].entries()) {
    const bar = el("div", "cad-axis-arm"),
      b = btn(k.toUpperCase(), () => {});
    b.setAttribute("aria-label", "拖动 " + k.toUpperCase() + " 轴");
    bar.style.setProperty("--axis", ["#d54b54", "#19885e", "#1475ed"][i]);
    b.onpointerdown = (e) => {
      if (!current() || api.active) return;
      e.preventDefault();
      e.stopPropagation();
      b.setPointerCapture(e.pointerId);
      start(e, k);
    };
    b.onpointermove = move;
    b.onpointerup = b.onpointercancel = end;
    bar.append(b);
    overlay.append(bar);
    paths.push(bar);
  }
  function project() {
    const s = api.model.states.get(api.selected),
      v = api.view;
    overlay.hidden = !!v?.inspecting || !s || api.active || api.circuit || !v?.screen;
    if (overlay.hidden) return;
    const pos = [s.x, s.y + s.o.h / 2, s.z],
      origin = v.screen(...pos);
    overlay.style.left = origin[0] + "px";
    overlay.style.top = origin[1] + "px";
    paths.forEach((line, i) => {
      const p = v.screen(...pos.map((x, j) => x + Number(i === j)));
      const angle = Math.atan2(p[1] - origin[1], p[0] - origin[0]);
      line.style.setProperty("--turn", angle + "rad");
      line.hidden = Math.hypot(p[1] - origin[1], p[0] - origin[0]) < 0.018 / v.units();
    });
  }
  function sync() {
    for (const id of extra) if (!lookup(id) || id === api.selected) extra.delete(id);
    toolbox.hidden = api.active || api.circuit;
    if (api.active || api.circuit) overlay.hidden = true;
    const selected = [api.view?.inspecting || "", tool, axis, additive ? "multi" : "", api.doc.snap ? "snap" : ""];
    for (const node of toolbox.children)
      node.setAttribute("aria-pressed", String(selected.includes(node.dataset.op)));
    q("[data-import]").textContent = "器件清单 · " + A.items.length + (reviewItems.length ? " · 待核对" : "");
    q("[data-mesh]").disabled = api.active;
    q("[data-review]").disabled = api.active;
    if (api.circuit) {
      const head = q(".we-circuit-head");
      if (head) head.append(btn("三维装配", () => api.toggleCircuit()));
    }
  }
  function start(e, locked) {
    const group = chosen().filter((o) => !chosen().some((t) => t !== o && isBelow(api.doc, o.parent, t.id)));
    const s = api.model.states.get(api.selected),
      v = api.view;
    if (tool === "s" && group.some((o) => o.sizeLocked)) {
      message("请先在右侧尺寸栏解锁要校准的器件。");
      return;
    }
    let dir = [1, 0];
    if (locked && v.screen) {
      const base = [s.x, s.y, s.z],
        from = v.screen(...base),
        to = v.screen(...base.map((x, j) => x + Number("xyz"[j] === locked)));
      const len = Math.hypot(to[0] - from[0], to[1] - from[1]);
      dir = len < 0.1 ? [0, -1] : [(to[0] - from[0]) / len, (to[1] - from[1]) / len];
    }
    drag = {
      start: [e.clientX, e.clientY],
      locked,
      dir,
      base: group.map((o) => [o, { ...o }]),
      pointer: e.pointerId,
      unit: v.units?.() || 0.01,
      changed: false,
    };
  }
  function begin(id, e) {
    if (!id) return false;
    if (e.shiftKey || (additive && !marked(id))) {
      pick(id, true);
      return true;
    }
    if (!marked(id)) selectObject(id);
    if (tool === "g" && !axis && !extra.size && api.view?.flat) return false;
    start(e, axis);
    return true;
  }
  function move(e) {
    if (!drag || e.pointerId !== drag.pointer) return false;
    const {
        start: [x, y],
        locked,
        dir,
        unit,
        base,
      } = drag,
      dx = e.clientX - x,
      dy = e.clientY - y;
    if (Math.hypot(dx, dy) < 3 && !drag.changed) return true;
    const snap = api.doc.snap && !e.altKey,
      delta = (dir[0] * dx + dir[1] * dy) * unit;
    const steps = (v, inc) => (snap ? Math.round(v / inc) * inc : tidy(v));
    drag.changed = true;
    for (const [o, p] of base) {
      if (tool === "g") {
        const motion = { x: 0, y: 0, z: 0 };
        if (locked) motion[locked] = delta;
        else {
          const v = api.view;
          const a = v.point({ clientX: x, clientY: y }, p.y),
            b = v.point(e, p.y);
          motion.x = b[0] - a[0];
          motion.z = b[1] - a[1];
          if (Math.abs(motion.z) > Math.abs(dy) * unit * 20 + 0.1) {
            motion.z = 0;
            motion.y = -dy * unit;
          }
        }
        const offsets = localDelta(api.model.states.get(p.parent), motion).toArray();
        for (const [i, k] of ["x", "y", "z"].entries())
          o[k] = clamp(tidy(p[k] + steps(offsets[i], 0.1)), k === "y" && !p.parent ? 0 : -30, k === "y" ? 20 : 30);
      } else if (tool === "r") {
        const k = { x: "bank", z: "incline" }[locked] || "yaw";
        o[k] = tidy((p[k] + steps((dx - dy) * 0.8, 5)) % 360);
      } else {
        const factor = Math.exp(clamp(locked ? (delta / unit) * 0.009 : (dx - dy) * 0.007, -5, 5));
        for (const [i, k] of ["w", "h", "d"].entries())
          if (
            !locked ||
            "xyz"[i] === locked ||
            (o.dynamic && o.kind === "ball") ||
            (o.dynamic && o.kind === "cyl" && locked !== "y" && k !== "h")
          )
            o[k] = clamp(tidy(p[k] * factor), 0.001, 20);
      }
    }
    api.refresh();
    return true;
  }
  function cancel() {
    if (!drag) return;
    for (const [o, p] of drag.base) Object.assign(o, p);
    drag = null;
    api.refresh();
    api.reset();
  }
  function end(e) {
    if (!drag || e.pointerId !== drag.pointer) return false;
    if (e.type === "pointercancel") {
      cancel();
      return true;
    }
    const d = drag;
    drag = null;
    if (d.changed) {
      const after = d.base.map(([o]) => ({ ...o }));
      for (const [o, p] of d.base) Object.assign(o, p);
      change(() => d.base.forEach(([o], i) => {
        Object.assign(o, after[i]);
        if (tool === "g" || tool === "r") releaseMates(o);
      }));
    } else if (d.locked) setTool(tool, d.locked);
    return true;
  }
  function key(e) {
    if (dialog.open) return true;
    if (api.active) return false;
    const k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey || e.altKey) return false;
    if (k === "escape") {
      cancel();
      axis = "";
      additive = false;
      single();
      api.reset();
      return false;
    }
    if (e.shiftKey && k === "d") copy();
    else if (!e.shiftKey && ["g", "r", "s"].includes(k)) setTool(k);
    else if (["x", "y", "z"].includes(k)) setTool(tool, k === axis ? "" : k);
    else if (k === "f") api.view?.view?.("focus");
    else if (["1", "3", "7"].includes(k)) api.view?.view?.({ 1: "front", 3: "side", 7: "top" }[k]);
    else return false;
    e.preventDefault();
    e.stopImmediatePropagation();
    return true;
  }
  function batch(count = 1, dir = "x", gap = 0.6, mirror = false) {
    const group = chosen();
    if (!group.length) return;
    if (group.some((o) => o.hardware)) return message("工作台器件须在接线区新增。只选择机械结构可复制。");
    if (!Number.isInteger(count) || count < 1 || count > 30 || !Number.isFinite(gap) || Math.abs(gap) > 20)
      return message("请检查数量和间距。");
    if (
      group.length * count + api.doc.items.length > capacity ||
      group.reduce((s, o) => s + (o.mesh?.length || 0) * count, totalMesh()) > 540000
    )
      return message("超出场景容量，请减少副本数量或简化模型。");
    dialog.close();
    change(() => {
      single();
      for (let i = 1; i <= count; i++) {
        const map = new Map();
        for (const o of group) {
          const props = {
            ...o,
            mounts: o.mounts.map((p) => ({ ...p })),
            name: o.name.slice(0, 19) + " 副本 " + i,
            inputs: [],
            mates: [],
            mate: null,
            sensor: "",
            hardware: "",
          };
          if (mirror) {
            props[dir] = dir === "y" ? o.y + o.h : -o[dir];
            props.yaw = dir === "y" ? o.yaw : -o.yaw;
            if (dir !== "z") props.incline = -o.incline;
            if (dir !== "x") props.bank = -o.bank;
            if (o.mesh) {
              props.mesh = [];
              for (let j = 0; j < o.mesh.length; j += 9)
                for (const t of [0, 6, 3])
                  for (let k = 0; k < 3; k++) props.mesh.push(o.mesh[j + t + k] * ("xyz"[k] === dir ? -1 : 1));
            }
          } else if (!group.some((g) => g.id === o.parent))
            props[dir] = clamp(o[dir] + i * gap, dir === "y" ? 0 : -30, dir === "y" ? 20 : 30);
          const next = place(o.kind, props);
          map.set(o.id, next);
        }
        for (const n of map.values()) {
          for (const k of ["parent", "target", "anchor"]) if (map.has(n[k])) n[k] = map.get(n[k]).id;
          if (i === count && n !== current()) extra.add(n.id);
        }
      }
    });
  }
  const copy = () => batch();
  function remove() {
    const ids = new Set(chosen().map((o) => o.id));
    if (!ids.size) return;
    change(() => {
      for (const o of api.doc.items) {
        if (ids.has(o.parent) && !ids.has(o.id)) {
          attach(o, "");
          releaseMates(o);
        }
        if (ids.has(o.anchor)) {
          o.anchor = "";
          o.link = "";
        }
        if (ids.has(o.target)) o.target = "";
      }
      api.doc.items = api.doc.items.filter((o) => !ids.has(o.id));
      api.choose("");
      single();
    });
  }
  function properties(o) {
    const items = ownerIds(o, A)
      .map((id) => A.items.find((p) => p.id === id))
      .filter(Boolean);
    if (o.hardware) {
      side.append(note(o.hardware + " · " + (o.form ? "器件外形示意，尺寸可校准" : "工作台实例")));
      if (o.kind === "rover")
        for (const w of wheelLayout)
          side.append(note(w.label + " · " + w.port + "± · " + (o.inputs[w.channel] || "未绑定")));
    }
    if (A.locate)
      for (const p of items) side.append(btn("接线图定位 · " + p.label, () => A.locate(p.id), "we-load"));
    if (o.mesh)
      side.append(
        note((o.mesh.length / 9).toLocaleString() + " 个三角面 · " + (o.dynamic ? "凸包碰撞" : "静态三角面")),
      );
    if (o.parent) {
      const ownMates = matesOf(o);
      if (ownMates.length) {
        const info = mateReport.get(o.id);
        let text = "参数化配合 · " + ownMates.map(mateLabel).join("；") + "。参照件改尺寸会自动重算；拖动或修改此件位姿会解除全部配合。";
        if (info) text += " 剩余自由度 " + info.dof + " / 6（按已固定的局部坐标估算）。";
        if (info?.conflicts.length) text += " " + info.conflicts.join("；") + "。";
        if (info?.redundant.length) text += " " + info.redundant.join("；") + "。";
        side.append(note(text));
      }
    }
    if (!o.hardware && (o.mesh || ["box", "cyl", "ball"].includes(o.kind))) {
      const exportButton = btn("导出当前零件 STL · 毫米", () => exportStl(o));
      exportButton.dataset.exportStl = "";
      side.append(exportButton, note("二进制 STL，保留三角网格/基础形状的局部尺寸；不应用场景位姿，不包含材质与贴图，可打印前在切片软件中检查单位、水密性和细节。"));
    }
    if (o.feature?.type === "rounded" && o.mesh && !o.hardware && !o.dynamic) {
      const radius = numeric(o.feature.radius, 0, 20, 0.001);
      radius.setAttribute("aria-label", "圆角半径 m");
      radius.dataset.featureRadius = "";
      radius.onchange = () => {
        const value = radius.valueAsNumber;
        if (!Number.isFinite(value)) {
          radius.value = o.feature.radius;
          return;
        }
        try {
          const data = roundedBox(o.w, o.h, o.d, value);
          ensureReplacement(o, data.mesh.length);
          change(() => {
            o.mesh = data.mesh;
            o.w = data.w;
            o.h = data.h;
            o.d = data.d;
            o.feature = { type: "rounded", radius: Math.min(value, o.w * 0.49, o.d * 0.49, o.h * 0.45) };
          });
          message("已更新圆角特征，可用撤销返回上一个半径。");
        } catch (e) {
          radius.value = o.feature.radius;
          message(e.message);
        }
      };
      side.append(field("圆角半径 m", radius), note("这是可编辑的基础特征。孔、槽和抽壳属于后续加工特征，可逐步撤销。"));
    }
    side.append(
      btn(extra.size ? "装配选中项 · " + chosen().length + " 件" : "装配与几何操作", assembly, "we-load"),
    );
  }
  function assembly() {
    const o = current();
    if (!o) {
      message("先在场景中选择一个零件。");
      stage.dataset.drawer = "list";
      return;
    }
    const body = panel("装配 · " + o.name);
    const others = api.doc.items.filter((p) => p !== o && !isBelow(api.doc, p.id, o.id) && !p.dynamic);
    const sibling = chosen().find((p) => others.includes(p));
    const target = select(
      "参照零件",
      others.map((n) => [n.id, n.name + " · " + n.id]),
      sibling?.id || o.parent || others[0]?.id,
      () => {},
    );
    const dir = select(
      "参照轴",
      [
        ["x", "X"],
        ["y", "Y · 高度"],
        ["z", "Z"],
      ],
      "x",
      () => {},
    );
    const count = numeric(3, 1, 30, 1),
      gap = numeric(0.8, -20, 20, 0.01);
    const alert = report(body, "");
    const run = (fn) => () => {
      try {
        fn();
      } catch (e) {
        alert.textContent = e.message;
      }
    };
    function targetPart() {
      const b = lookup(target.value);
      if (!b) throw Error("请先添加合适的参照零件。");
      return b;
    }
    function mount(where) {
      const b = targetPart();
      if (o.dynamic || ["rover", "flight"].includes(o.kind)) throw Error("运动总成或自由刚体请使用物理关节。");
      change(() => {
        attach(o, b.id);
        releaseMates(o);
        o.yaw = o.bank = o.incline = 0;
        o.x = o.z = 0;
        o.y = (b.h - o.h) / 2;
        if (where === "top") o.y = b.h;
        if (where === "shaft") {
          const k = dir.value;
          o[k] =
            k === "y" ? b.h : (b[k === "x" ? "w" : "d"] + (o.kind === "cyl" ? o.h : o[k === "x" ? "w" : "d"])) / 2;
          if (o.kind === "cyl") {
            if (k === "x") o.incline = 90;
            if (k === "z") o.bank = 90;
          }
        }
      });
      dialog.close();
    }
    body.append(
      note(
        "活动对象为最后选中的零件。可用 Shift 点选或开启多选，G 移动，R 旋转，S 缩放，按 X / Y / Z 锁轴，Alt 暂停吸附。",
      ),
      row(field("参照零件", target), field("操作轴", dir)),
      title("对齐与安装"),
      row(
        btn(
          "居中固定",
          run(() => mount("center")),
        ),
        btn(
          "顶部贴合",
          run(() => mount("top")),
        ),
        btn(
          "端面同轴",
          run(() => mount("shaft")),
        ),
        btn("解除安装", () => {
          change(() => {
            attach(o, "");
            releaseMates(o);
          });
          dialog.close();
        }),
      ),
    );
    if (!o.dynamic && !["rover", "flight"].includes(o.kind)) {
      const existing = o.parent === target.value ? matesOf(o) : [];
      const saved = existing[0] || null;
      const mateType = select(
        "参数化配合类型",
        [
          ["face", "面贴合（自动居中）"],
          ["center", "中心对齐（可沿轴偏置）"],
          ["distance", "距离（面间距，保持朝向）"],
          ["angle", "角度（绕参照轴）"],
          ["coaxial", "同轴（保留滑移与自转）"],
        ],
        saved?.type || "face",
        () => {},
      );
      const face = select(
        "参照面",
        [
          ["x+", "X+ 右面"],
          ["x-", "X− 左面"],
          ["y+", "Y+ 顶面"],
          ["y-", "Y− 底面"],
          ["z+", "Z+ 前面"],
          ["z-", "Z− 后面"],
        ],
        saved?.type === "face" || saved?.type === "distance"
          ? saved.axis + (saved.sign > 0 ? "+" : "-")
          : "y+",
        () => {},
      );
      const savedAmount = saved
        ? saved.type === "face"
          ? saved.gap
          : saved.type === "center"
            ? saved.offset
            : saved.type === "distance" || saved.type === "angle"
              ? saved.value
              : 0
        : 0;
      const amount = numeric(savedAmount, -180, 180, 0.001);
      amount.setAttribute("aria-label", "配合间隙、中心偏置、面间距或角度");
      amount.dataset.mateAmount = "";
      const syncMateType = () => {
        face.disabled = !["face", "distance"].includes(mateType.value);
        amount.disabled = mateType.value === "coaxial";
        amount.title =
          mateType.value === "angle"
            ? "相对参照件绕所选轴的角度（−180° 到 180°）"
            : mateType.value === "distance"
              ? "两个相对面的净间距（0 到 20 m）"
              : "米；中心对齐为沿操作轴的偏置";
      };
      mateType.onchange = syncMateType;
      syncMateType();
      const mateStatus = note(
        existing.length ? "当前配合 · " + existing.map(mateLabel).join("；") : "当前未设置参数化配合。",
      );
      mateStatus.dataset.mateStatus = "";
      const mateAlert = note("");
      mateAlert.classList.add("cad-warning");
      mateAlert.setAttribute("role", "status");
      const applyMate = btn("应用参数化配合", () => {
        try {
          const b = targetPart();
          const type = mateType.value;
          const value = amount.valueAsNumber;
          if (type !== "coaxial" && !Number.isFinite(value)) throw Error("请填写有效的配合数值。");
          let spec;
          if (type === "face") {
            if (Math.abs(value) > 20) throw Error("间隙需在 −20 m 到 20 m 之间。");
            spec = { type, axis: face.value[0], sign: face.value.endsWith("+") ? 1 : -1, gap: value };
          } else if (type === "center") {
            if (Math.abs(value) > 20) throw Error("中心偏置需在 −20 m 到 20 m 之间。");
            spec = { type, axis: dir.value, offset: value };
          } else if (type === "distance") {
            if (value < 0 || value > 20) throw Error("面间距需在 0 m 到 20 m 之间。");
            spec = { type, axis: face.value[0], sign: face.value.endsWith("+") ? 1 : -1, value };
          } else if (type === "angle") {
            if (Math.abs(value) > 180) throw Error("角度需在 −180° 到 180° 之间。");
            spec = { type, axis: dir.value, value };
          } else {
            spec = { type: "coaxial", axis: dir.value };
          }
          change(() => {
            attach(o, b.id);
            addMate(o, spec);
          });
          dialog.close();
        } catch (e) {
          mateAlert.textContent = e.message;
        }
      });
      applyMate.dataset.applyMate = "";
      const clearMate = btn("解除全部参数化配合", () => {
        try {
          if (!matesOf(o).length) throw Error("当前没有可解除的参数化配合。");
          change(() => releaseMates(o));
          assembly();
        } catch (e) {
          mateAlert.textContent = e.message;
        }
      });
      clearMate.dataset.clearMate = "";
      const mateList = el("div", "cad-mate-list");
      mateList.dataset.mateList = "";
      if (existing.length) {
        existing.forEach((m, i) => {
          const remove = btn("移除第 " + (i + 1) + " 条", () => {
            change(() => removeMate(o, i));
            assembly();
          });
          remove.dataset.removeMate = String(i);
          mateList.append(row(note(i + 1 + ". " + mateLabel(m)), remove));
        });
        const info = mateReport.get(o.id);
        const refName = api.doc.items.find((x) => x.id === o.parent)?.name || o.parent;
        mateList.append(note("求解上下文：参照件「" + refName + "」，以下为相对参照件局部坐标的约束；参照件移动或旋转时子件跟随，剩余自由度不变。"));
        if (info) {
          if (info.conflicts.length) mateList.append(el("p", "cad-warning", "配合冲突 · " + info.conflicts.join("；")));
          if (info.redundant.length) mateList.append(el("p", "cad-warning", "过约束 · " + info.redundant.join("；")));
          mateList.append(note("已固定 " + (6 - info.dof) + " / 6 个局部自由度，剩余 " + info.dof + " 个。仅按本表列出的坐标估算，不代表完整六自由度数值求解。"));
        }
      } else mateList.append(note("配合列表为空。可连续应用多条配合，例如“距离 + 角度”或“同轴 + 角度”。"));
      body.append(
        title("参数化配合 · 规则化约束与冲突检查"),
        note("面贴合：相对面贴合、另外两轴居中并摆正朝向；中心对齐：中心按轴偏置且保留朝向；距离：按所选面保持面间距但不改朝向；角度：绕操作轴设定相对转角；同轴：对齐所选轴并保留沿轴滑移与该轴自转。每条配合固定部分局部坐标；相互矛盾时报“冲突”并忽略后一条，重复时报“过约束”。参照件改尺寸后自动重算；拖动或旋转活动件会解除全部配合，删除参照件会保留活动件当前位置并解除配合。"),
        row(field("配合类型", mateType), field("参照面", face), field("数值 · m / °", amount)),
        row(applyMate, clearMate),
        mateStatus,
        mateAlert,
        title("配合列表 · " + existing.length + " / " + MAX_MATES),
        mateList,
      );
    }
    const points = el("details", "cad-diff");
    points.append(
      el("summary", null, "自定义安装点 · " + o.mounts.length),
      note("在当前零件上保存局部坐标，原点位于底面中心，单位为米。用另一件的中心对齐此点。"),
    );
    for (const [i, p] of o.mounts.entries()) {
      points.append(
        row(
          note(p.name + "  (" + [p.x, p.y, p.z].join(", ") + ")"),
          btn("移除点", () => {
            change(() => o.mounts.splice(i, 1));
            assembly();
          }),
        ),
      );
    }
    const label = el("input");
    label.placeholder = "安装点名称";
    label.maxLength = 24;
    const coords = [numeric(0, -30, 30, 0.001), numeric(o.h, -30, 30, 0.001), numeric(0, -30, 30, 0.001)];
    points.append(
      label,
      row(...coords.map((c, i) => field("XYZ"[i], c))),
      btn(
        "保存安装点",
        run(() => {
          const name = label.value.trim(),
            [x, y, z] = coords.map((c) => c.valueAsNumber);
          if (
            !name ||
            o.mounts.some((p) => p.name === name) ||
            o.mounts.length >= 32 ||
            ![x, y, z].every((n) => Number.isFinite(n) && Math.abs(n) <= 30)
          )
            throw Error("请使用不重复的名称和有效坐标，最多 32 个安装点。");
          change(() => o.mounts.push({ name, x, y, z }));
          assembly();
        }),
      ),
    );
    body.append(points);
    const mounts = el("div");
    function showMounts() {
      mounts.replaceChildren();
      const b = lookup(target.value);
      if (!b || !b.mounts.length || o.dynamic || ["flight", "rover"].includes(o.kind)) return;
      const pin = select(
        "参照件安装点",
        b.mounts.map((a, i) => [String(i), a.name]),
        "0",
        () => {},
      );
      mounts.append(
        row(
          pin,
          btn(
            "定位到安装点",
            run(() => {
              const m = b.mounts[pin.value];
              change(() =>
                Object.assign(o, { x: m.x, y: m.y - o.h / 2, z: m.z, parent: b.id, yaw: 0, bank: 0, incline: 0, mates: [], mate: null }),
              );
              dialog.close();
            }),
          ),
        ),
      );
    }
    target.addEventListener("change", showMounts);
    body.append(mounts);
    showMounts();
    if (others.length && ["box", "cyl", "ball"].includes(o.kind) && !o.hardware) {
      const joint = select(
        "新建物理关节",
        [
          ["hinge", "转动关节"],
          ["slide", "滑动关节"],
          ["spring", "弹簧"],
          ["rod", "连杆"],
          ["rope", "绳索"],
        ],
        "hinge",
        () => {},
      );
      body.append(
        row(
          joint,
          btn(
            "与参照件建立关节",
            run(() => {
              const b = targetPart();
              if (api.doc.items.some((c) => c.parent === o.id)) throw Error("请先解除子件的固定安装。");
              change(() => {
                attach(o, "");
                Object.assign(o, {
                  mates: [],
                  mate: null,
                  solid: true,
                  dynamic: true,
                  link: joint.value,
                  axis: dir.value,
                  anchor: b.id,
                  motion: "fixed",
                  inputs: [],
                  shaft: false,
                  propulsion: false,
                });
                if (o.kind === "ball") o.h = o.w;
                if (o.kind !== "box") o.d = o.w;
              });
              dialog.close();
              stage.dataset.drawer = "side";
            }),
          ),
        ),
      );
    }
    const sources = A.outputs.filter(
      (c) => !api.doc.items.some((other) => other !== o && other.inputs.includes(c.id)),
    );
    if (!o.hardware && ["box", "cyl", "ball", "wall"].includes(o.kind) && !o.dynamic && sources.length) {
      const drives = sources.filter((c) => ["wheel", "joint", "step", "load"].includes(c.type));
      if (drives.length) {
        const pick = select(
          "输出源",
          drives.map((c) => [c.id, c.label + " · " + c.id]),
          drives[0].id,
          () => {},
        );
        const type = select(
          "零件动作",
          [
            ["spin", "转轴旋转"],
            ["pivot", "水平转动"],
            ["tilt", "俯仰转动"],
            ["slide", "滑动"],
            ["rise", "升降"],
          ],
          "spin",
          () => {},
        );
        body.append(
          title("输出与传动"),
          row(
            pick,
            type,
            btn(
              "连接执行器",
              run(() => {
                const ch = drives.find((c) => c.id === pick.value);
                if (!accepts({ ...o, motion: type.value }).includes(ch?.type))
                  throw Error("输出类型与动作不匹配。转速用旋转，角度用转动。");
                change(() => {
                  o.motion = type.value;
                  o.inputs = [ch.id];
                });
                dialog.close();
              }),
            ),
          ),
        );
      }
    }
    if (!o.hardware && !o.dynamic && ["box", "cyl", "ball"].includes(o.kind)) {
      const mountable = others.filter(
        (p) => ["motor", "servo"].includes(p.form) && sources.some((c) => c.part?.id === p.hardware),
      );
      if (mountable.length) {
        const motor = select(
          "安装到输出轴",
          mountable.map((p) => [p.id, p.name + " · " + p.hardware]),
          mountable.find((p) => p.id === target.value)?.id || mountable[0].id,
          () => {},
        );
        body.append(
          title("安装到输出轴"),
          row(
            motor,
            btn(
              "同轴安装并绑定",
              run(() => {
                const drive = lookup(motor.value),
                  ch = sources.find((c) => c.part?.id === drive.hardware);
                if (!ch) throw Error("没有可用的驱动通道。");
                const side = drive.form === "motor";
                change(() =>
                  Object.assign(o, {
                    parent: drive.id,
                    x: side ? drive.w * 0.56 + o.h / 2 : drive.w * 0.18,
                    y: side ? (drive.h - o.h) / 2 : drive.h,
                    z: 0,
                    yaw: 0,
                    bank: 0,
                    incline: side ? -90 : 0,
                    motion: side ? "spin" : "pivot",
                    inputs: [ch.id],
                  }),
                );
                dialog.close();
              }),
            ),
          ),
        );
      }
    }
    const group = chosen();
    if (group.length > 1) {
      body.append(
        title("多选 · " + group.length + " 项"),
        row(
          btn(
            "以活动件为父级",
            run(() => {
              const rest = group.slice(1);
              if (
                o.dynamic ||
                rest.some((n) => n.dynamic || ["rover", "flight"].includes(n.kind) || isBelow(api.doc, o.id, n.id))
              )
                throw Error("不能循环安装，或将运动总成固定到其他对象。");
              change(() => rest.forEach((n) => {
                attach(n, o.id);
                releaseMates(n);
              }));
              dialog.close();
            }),
          ),
          btn(
            "沿所选轴对齐",
            run(() => {
              if (group.some((n) => n.parent !== o.parent)) throw Error("请选择同一父级的零件。");
              change(() => group.forEach((n) => (n[dir.value] = o[dir.value])));
              dialog.close();
            }),
          ),
          btn("解除整组安装", () => {
            change(() => group.filter((n) => n.parent).forEach((n) => {
              attach(n, "");
              releaseMates(n);
            }));
            dialog.close();
          }),
        ),
      );
    }
    if (!o.hardware) {
      body.append(
        title("复制与阵列"),
        row(field("副本数量", count), field("间距 m", gap)),
        row(
          btn("线性阵列", () => batch(count.valueAsNumber, dir.value, gap.valueAsNumber)),
          btn("镜像副本", () => batch(1, dir.value, 0, true)),
        ),
      );
      body.append(
        title("布尔运算"),
        note("以活动件为主体，完成后消耗参照件。适用于独立封闭实体，可撤销。"),
        row(
          ...[
            ["union", "并集"],
            ["subtract", "切除 / 打孔"],
            ["intersect", "交集"],
          ].map(([operation, label]) =>
            btn(
              label,
              run(() => {
                const b = targetPart();
                if (api.doc.items.some((n) => n.parent === b.id || n.anchor === b.id || n.target === b.id))
                  throw Error("参照件已被其他零件引用。");
                const data = booleanShape(o, b, operation);
                ensureSize(data.mesh.length);
                change(() => {
                  Object.assign(o, data, { kind: "box", name: o.name.slice(0, 20) + " · " + label.split(" ")[0] });
                  api.doc.items.splice(api.doc.items.indexOf(b), 1);
                  single();
                });
                dialog.close();
              }),
            ),
          ),
        ),
      );
    }
    body.append(alert);
  }
  function numeric(value, min, max, step) {
    const n = el("input");
    Object.assign(n, { type: "number", min, max, step, value });
    return n;
  }
  function totalMesh() {
    return api.doc.items.reduce((s, o) => s + (o.mesh?.length || 0), 0);
  }
  function ensureSize(size) {
    if (size + totalMesh() > 540000) throw Error("场景自定义网格总量上限为 60,000 面。");
  }
  function ensureReplacement(o, size) {
    if (totalMesh() - (o.mesh?.length || 0) + size > 540000)
      throw Error("加工后的网格将超出场景总量，请简化模型或减少零件。");
  }
  function editableBody(o) {
    return !!o && !o.hardware && !o.dynamic && ["box", "cyl", "ball"].includes(o.kind);
  }
  function setFeatureResult(o, data, text) {
    ensureReplacement(o, data.mesh.length);
    change(() => {
      o.mesh = data.mesh;
      o.w = data.w;
      o.h = data.h;
      o.d = data.d;
      o.feature = { type: "derived" };
    });
    dialog.close();
    message(text);
  }
  function featureTool(kind) {
    const o = current();
    if (api.active) return;
    if (!editableBody(o)) return message("请先选择一个未绑定、未设为自由刚体的自建实体。工作台器件保留原始封装尺寸。");
    const names = { hole: "钻孔", slot: "矩形槽", shell: "抽壳" };
    const body = panel(names[kind] + " · " + o.name);
    body.dataset.cadToolDialog = kind;
    const alert = report(body, "");
    const input = (key, value, min, max, step = 0.001) => {
      const n = numeric(+Number(value).toFixed(4), min, max, step);
      n.dataset.cadField = key;
      n.setAttribute("aria-label", names[kind] + " " + key);
      return n;
    };
    body.append(
      note("局部加工特征 · 当前 " + o.w.toFixed(3) + " × " + o.h.toFixed(3) + " × " + o.d.toFixed(3) + " m。单位为米，可撤销。"),
    );
    if (kind === "hole") {
      const diameter = input("diameter", Math.min(0.08, o.w * 0.3, o.d * 0.3), 0.002, 20, 0.001);
      const depth = input("depth", Math.min(0.12, o.h * 0.5), 0.001, 20, 0.001);
      const x = input("x", 0, -20, 20, 0.001);
      const z = input("z", 0, -20, 20, 0.001);
      const through = el("input");
      through.type = "checkbox";
      through.dataset.cadField = "through";
      through.onchange = () => {
        depth.disabled = through.checked;
      };
      const throughLabel = el("label", "we-check");
      throughLabel.append(through, document.createTextNode("通孔（贯穿顶底）"));
      body.append(
        title("孔的位置与尺寸 · 从顶面向下加工"),
        row(field("孔径 m", diameter), field("孔深 m", depth)),
        row(field("X 偏移 m", x), field("Z 偏移 m", z)),
        throughLabel,
        note("孔轴沿局部 Y 方向。先试通孔，再用盲孔做沉头或安装孔。"),
      );
      var apply = () =>
        setFeatureResult(
          o,
          cutFeature(o, { type: "hole", diameter: diameter.valueAsNumber, depth: depth.valueAsNumber, x: x.valueAsNumber, z: z.valueAsNumber, through: through.checked }),
          "已应用钻孔特征，可用撤销返回。",
        );
    } else if (kind === "slot") {
      const width = input("width", Math.min(0.18, o.w * 0.45), 0.002, 20, 0.001);
      const length = input("length", Math.min(0.12, o.d * 0.45), 0.002, 20, 0.001);
      const depth = input("depth", Math.min(0.06, o.h * 0.4), 0.001, 20, 0.001);
      const x = input("x", 0, -20, 20, 0.001);
      const z = input("z", 0, -20, 20, 0.001);
      body.append(
        title("矩形槽 · 从顶面向下切除"),
        row(field("X 向宽度 m", width), field("Z 向长度 m", length)),
        row(field("槽深 m", depth), field("X 偏移 m", x), field("Z 偏移 m", z)),
        note("槽体必须完全位于零件内部。可连续切出按键窗、USB 口或减重槽。"),
      );
      var apply = () =>
        setFeatureResult(
          o,
          cutFeature(o, { type: "slot", width: width.valueAsNumber, length: length.valueAsNumber, depth: depth.valueAsNumber, x: x.valueAsNumber, z: z.valueAsNumber }),
          "已应用矩形槽特征，可用撤销返回。",
        );
    } else {
      const wall = input("wall", Math.max(0.001, Math.min(0.02, o.w * 0.2, o.h * 0.2, o.d * 0.2)), 0.001, 20, 0.001);
      const open = el("input");
      open.type = "checkbox";
      open.dataset.cadField = "open";
      const openLabel = el("label", "we-check");
      openLabel.append(open, document.createTextNode("顶部开口（盒盖式机壳）"));
      body.append(
        title("抽壳 · 生成均匀壁厚"),
        row(field("壁厚 m", wall)),
        openLabel,
        note("关闭顶部可得到封闭腔体；勾选后形成开口机壳。壁厚必须小于最小外形尺寸的一半。"),
      );
      var apply = () =>
        setFeatureResult(
          o,
          shellFeature(o, wall.valueAsNumber, open.checked),
          "已应用抽壳特征，可用撤销返回。",
        );
    }
    body.append(row(btn("应用" + names[kind], apply, "primary"), btn("返回建模菜单", modelingMenu)), alert);
  }
  function reviewDesign() {
    if (api.active) return message("请先停止仿真，再进行静态设计检查。");
    const review = designReview(api.doc, api.model.states);
    const body = panel("设计检查 · " + review.objectCount + " 件");
    body.dataset.designReview = "";
    const metrics = el("div", "cad-metrics");
    const metric = (label, value, hint) => {
      const card = el("div", "cad-metric");
      card.append(el("small", null, label), el("strong", null, value));
      if (hint) card.append(el("span", null, hint));
      metrics.append(card);
    };
    metric("构件总数", review.objectCount + " 件", "工作台器件与 CAD 实体");
    metric("参与质量估算", review.massCount + " 件", "动态刚体用当前质量；自建件按材料密度");
    metric("CAD 估算质量", review.totalMass ? review.totalMass.toFixed(3) + " kg" : "—", "不含工作台电子模块");
    metric(
      "估算质心",
      review.centerOfMass ? "(" + review.centerOfMass.map((n) => n.toFixed(2)).join(", ") + ")" : "—",
      "模型坐标系，单位 m",
    );
    metric(
      "总成包围尺寸",
      review.bounds ? review.bounds.size.map((n) => (n * 1000).toFixed(0)).join(" × ") + " mm" : "—",
      "静态实体 OBB 的世界轴对齐包围盒（X × Y × Z）",
    );
    metric(
      "质心投影",
      review.support && review.support.inside != null ? (review.support.inside ? "支撑内 ✓" : "支撑外 ⚠") : "—",
      review.support && review.support.margin != null
        ? "支撑凸包 " + review.support.hull.length + " 点 · 边界距 " + (review.support.margin * 1000).toFixed(1) + " mm"
        : "无足够静态实体或质量数据",
    );
    body.append(
      metrics,
      note("质量 = 体积 × 材料密度；网格件用三角面有符号体积计算。静态自建件按指定材料或默认 ABS 估算，动态刚体用当前质量；工作台电子模块不计入合计。以下为设计辅助，不等同于实测或有限元认证。"),
      title("静态干涉检查 · " + review.interferences.length),
    );
    if (review.interferences.length) {
      for (const hit of review.interferences) {
        body.append(
          row(
            note(hit.a.name + " × " + hit.b.name + " · 最小重叠约 " + (hit.depth * 1000).toFixed(1) + " mm"),
            btn("定位 A", () => focus(hit.a.id)),
            btn("定位 B", () => focus(hit.b.id)),
          ),
        );
      }
      body.append(note("只检查静态长方体 / 圆柱 / 球体的定向包络盒，间隙小于 2 mm 不报。相互安装的子件和关节端点已排除；正在运动的物体请运行物理仿真检查碰撞。"));
    } else
      body.append(
        el("p", "cad-pass", "未发现超过 2 mm 的静态包围体重叠。此结果不包含工作台器件、动态刚体和已安装的子件。"),
      );
    if (review.support) {
      const s = review.support;
      body.append(
        title("质心投影与支撑多边形"),
        note(
          (s.inside == null
            ? "当前没有足够的静态实体或质量数据判定稳定性。"
            : s.inside
              ? "估算质心投影在支撑多边形内，到支撑边界约 " + (s.margin * 1000).toFixed(1) + " mm。"
              : "估算质心投影位于支撑多边形外（约超出 " + (-s.margin * 1000).toFixed(1) + " mm），存在静态倾覆风险，应加大底盘/配重或降低重心。") +
            " 支持件：" + s.contributors.join("、") + "；取最低点上方 " + (s.tolerance * 1000).toFixed(0) + " mm 内包围盒角点的 XZ 投影凸包（" +
            s.hull.length + " 个顶点，面积 " + s.area.toFixed(3) + " m²）。",
        ),
        note("这是静态几何近似：不计算紧固强度、材料变形、动态冲击、悬挂或地面坡度；只有所有计入质量的物体质心（不是工作台电子模块）参与投影。结果用于设计辅助，不等同于稳定性认证。"),
      );
    }
    const detail = el("details", "cad-unit");
    detail.open = true;
    detail.append(el("summary", null, "材料与质量明细 · " + review.entries.length + " 项"));
    const bom = el("div", "cad-bom");
    const rowEl = (cls, ...cells) => {
      const r = el("div", cls);
      for (const text of cells) r.append(el("span", null, text));
      bom.append(r);
    };
    rowEl("cad-bom-row cad-bom-head", "零件", "材料 / 来源", "体积", "估算质量");
    for (const item of review.entries) {
      rowEl(
        "cad-bom-row",
        item.name + " · " + item.id,
        item.material ? MATERIALS[item.material]?.label || item.material : item.source,
        item.volume >= 0.001 ? (item.volume * 1e6).toFixed(1) + " cm³" : (item.volume * 1e9).toFixed(0) + " mm³",
        item.kg == null ? "—" : item.kg >= 0.01 ? item.kg.toFixed(4) + " kg" : (item.kg * 1000).toFixed(2) + " g",
      );
    }
    detail.append(bom);
    detail.append(
      note("材料分组 · " + review.materialGroups.map((g) => g.label + " " + g.count + " 件 · " + g.mass.toFixed(3) + " kg").join("；")),
    );
    body.append(detail);
    const exportButton = btn("导出设计检查 CSV", () => api.doc && A.download(designCsv(review), "design-review.csv", "text/csv"));
    exportButton.dataset.exportReview = "";
    body.append(
      row(exportButton, btn("返回建模菜单", modelingMenu)),
      note("导出内容包含质量明细、干涉清单、总成包围尺寸、质心投影/支撑多边形与材料分组，可用于设计记录、答辩材料或继续核对手册尺寸。"),
    );
  }
  function modelingMenu() {
    if (api.active) return;
    const body = panel("自由建模");
    const error = report(body, lastError);
    lastError = "";
    function add(data, name, feature) {
      if (api.doc.items.length >= capacity) throw Error("场景已满。");
      ensureSize(data.mesh.length);
      change(() => {
        single();
        place("box", {
          ...data,
          name: name.slice(0, 26),
          solid: true,
          color: "#4288d4",
          material: "abs",
          friction: MATERIALS.abs.friction,
          bounce: MATERIALS.abs.restitution,
          ...(feature ? { feature } : {}),
        });
      });
      dialog.close();
      api.view?.view?.("focus");
      stage.dataset.drawer = "";
    }
    function guard(fn) {
      return async () => {
        try {
          await fn();
        } catch (e) {
          error.textContent = e.message;
          error.scrollIntoView({ block: "nearest" });
        }
      };
    }
    body.append(
      title("尺寸驱动实体库"),
      row(
        btn(
          "圆角盒",
          guard(() => add(roundedBox(0.8, 0.5, 0.6, 0.04), "圆角盒", { type: "rounded", radius: 0.04 })),
        ),
        btn(
          "六角柱",
          guard(() => add(hexPrism(0.6, 0.3, 0.6), "六角柱", { type: "hex" })),
        ),
      ),
      note("先添加，再在右侧「尺寸」中精确修改长宽高；圆角盒的半径也可在属性栏重新编辑。"),
      title("更多常用实体"),
      row(
        ...[
          ["cone", "圆锥"],
          ["tube", "空心管"],
          ["torus", "圆环"],
          ["gear", "齿轮坯"],
          ["rail", "角型材"],
          ["bevel", "倒角块"],
        ].map(([k, n]) =>
          btn(
            n,
            guard(() => add(primitive(k), n, { type: "primitive" })),
          ),
        ),
      ),
    );
    const selected = current();
    body.append(title("当前零件的加工特征"));
    if (editableBody(selected)) {
      const toolsRow = row();
      for (const [kind, label] of [
        ["hole", "钻孔"],
        ["slot", "矩形槽"],
        ["shell", "抽壳"],
      ]) {
        const b = btn(label, () => featureTool(kind));
        b.dataset.cadTool = kind;
        toolsRow.append(b);
      }
      body.append(
        note("活动零件 · " + selected.name + " · " + selected.w.toFixed(3) + " × " + selected.h.toFixed(3) + " × " + selected.d.toFixed(3) + " m。加工会保留外形尺寸，可连续叠加并撤销。"),
        toolsRow,
      );
    } else
      body.append(note("先在三维视窗选择一个自建的固定实体（长方体外壳、圆柱或球），即可钻孔、开槽或抽壳。工作台器件保留原始封装尺寸。"));
    if (selected && !selected.hardware && (selected.mesh || ["box", "cyl", "ball"].includes(selected.kind))) {
      const exportMenu = btn("导出当前零件 STL（毫米）", () => {
        dialog.close();
        exportStl(selected);
      });
      exportMenu.dataset.exportStlMenu = "";
      body.append(note("加工结果可以导出为二进制 STL，便于送入切片软件或外部建模软件继续处理。导出的是当前活动零件的局部尺寸，不包含场景位姿、材质或贴图。"), row(exportMenu));
    }
    const c = el("canvas", "cad-sketch");
    c.width = 640;
    c.height = 290;
    c.setAttribute("aria-label", "逐点绘制 XZ 平面截面");
    const points = [],
      height = numeric(0.15, 0.001, 20, 0.01),
      bevel = numeric(0, 0, 0.15, 0.005);
    const count = note("0 个顶点");
    function paint() {
      const g = c.getContext("2d");
      g.fillStyle = "#f5f9ff";
      g.fillRect(0, 0, c.width, c.height);
      for (let x = 0; x <= 640; x += 20) {
        g.fillStyle = x % 100 ? "#dfe9f5" : "#bdd3ea";
        g.fillRect(x, 0, 1, 290);
        g.fillRect(0, x, 640, 1);
      }
      g.beginPath();
      for (const [x, y] of points) g.lineTo(x, y);
      g.closePath();
      g.fillStyle = "#479cff33";
      g.fill();
      g.strokeStyle = "#116ce2";
      g.lineWidth = 3;
      g.stroke();
      for (const [x, y] of points) {
        g.fillStyle = "#0a5be4";
        g.beginPath();
        g.arc(x, y, 5, 0, 7);
        g.fill();
      }
      count.textContent = points.length + " 个顶点";
    }
    c.onclick = (e) => {
      const b = c.getBoundingClientRect(),
        point = [((e.clientX - b.left) * 640) / b.width, ((e.clientY - b.top) * 290) / b.height].map(
          (v) => Math.round(v / 20) * 20,
        );
      if (points.length < 64 && !points.some((p) => String(p) === String(point))) points.push(point);
      paint();
    };
    body.append(
      title("截面挤出"),
      note("在网格上逐点绘制轮廓，自动闭合。每格 50 mm，最多 64 点。"),
      c,
      row(
        count,
        btn("退一点", () => {
          points.pop();
          paint();
        }),
        btn("清空", () => {
          points.length = 0;
          paint();
        }),
      ),
      row(
        field("挤出高度 m", height),
        field("倒角 m", bevel),
        btn(
          "生成实体",
          guard(() => {
            if (
              !height.checkValidity() ||
              !bevel.checkValidity() ||
              !Number.isFinite(height.valueAsNumber + bevel.valueAsNumber)
            )
              throw Error("请核对高度及倒角。");
            add(
              surface(
                "",
                points.map((p) => p.map((v) => v / 400)),
                +height.value,
                +bevel.value,
              ),
              "自绘挤出件",
              { type: "extrude" },
            );
          }),
        ),
      ),
    );
    height.step = bevel.step = "any";
    paint();
    const unit = select(
      "模型单位",
      [
        ["auto", "GLB 米，其他毫米"],
        ["1", "米"],
        ["0.01", "厘米"],
        ["0.001", "毫米"],
      ],
      "auto",
      () => {},
    );
    const input = el("input");
    input.type = "file";
    input.accept = ".glb,.stl,.obj";
    input.setAttribute("aria-label", "导入三维模型");
    input.onchange = guard(async () => {
      const f = input.files[0];
      if (!f) return;
      input.value = "";
      if (f.size > 12 * 1024 * 1024) throw Error("模型文件限 12 MB。");
      const ext = f.name.split(".").at(-1).toLowerCase(),
        scale = unit.value === "auto" ? (ext === "glb" ? 1 : 0.001) : +unit.value;
      const data = decodeMesh(await f.arrayBuffer(), ext, scale);
      if (!body.isConnected || !dialog.open) return;
      add(data, f.name);
    });
    body.append(
      title("从文件导入"),
      note(
        "GLB / STL / OBJ · 仅静态三角网格，合并节点，保留几何变换。单件 ≤ 20,000 面、12 MB。材质、贴图、骨骼和动画不导入。导入后核对单位与朝向。",
      ),
      row(unit, input),
      error,
    );
  }
  q("[data-mesh]").onclick = modelingMenu;
  return {
    properties,
    sync,
    pick,
    single,
    marked,
    multi: () => !!extra.size,
    copy,
    remove,
    begin,
    end,
    move,
    key,
    project,
    inventory,
    review: (changes) => {
      reviewItems = changes;
    },
    designReview: reviewDesign,
    dispose() {
      dialog.close();
      dialog.remove();
    },
  };
}
