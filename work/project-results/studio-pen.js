const palette = { blue: "#075fe7", red: "#d74330", green: "#008671" };
export function penTools(api, ui) {
  const { world, root, scene, camera, pins, parts, joinPins, draw, strokes } = api;
  const { view, box, open, close, say, create } = ui,
    host = view("pen"),
    q = (s) => host.querySelector(s);
  host.innerHTML = `<h2>在电路上画</h2><p>用触屏笔、手指或鼠标操作。批注会随画布缩放，保存在项目文件内。</p>
    <div class="kit-grid"><section><h3>手绘接线</h3><p>先在工作台摆好器件。从一个引脚画到另一个引脚，识别两端后核对名称，再生成导线。</p>
    <button class="go" data-sketchwire>开始画线</button></section>
    <section><h3>手写批注</h3><p>标出测点或写下疑问。每笔可撤销，批注不改变电路。</p>
    <select aria-label="笔迹颜色"><option value="blue">蓝色</option><option value="red">红色</option><option value="green">绿色</option></select>
    <button data-sketchink>写批注</button></section></div>
    <section class="kit-card" data-ends hidden><h3>确认识别结果</h3><p data-distance></p><div class="kit-line">
      <label>起点<select data-a></select></label><label>终点<select data-b></select></label></div>
      <div class="kit-line"><button data-attach class="go">确认接线</button><button data-repeat>重画</button></div>
    </section><div class="kit-line"><button data-clear-ink>清空批注</button><button data-hide-ink>隐藏批注</button><button data-photo-plan>识别纸上电路图</button></div>`;
  const ns = "http://www.w3.org/2000/svg",
    layer = document.createElementNS(ns, "svg");
  layer.setAttribute("aria-hidden", "true");
  layer.classList.add("pen-layer");
  world.append(layer);
  let mode = "",
    working = null,
    show = true;
  const bar = create("div", "pen-bar", "<span></span><button>撤销</button><button>完成</button>");
  bar.hidden = true;
  scene.append(bar);
  const shield = create("div", "pen-shield", "");
  shield.hidden = true;
  scene.append(shield);
  function path(s, preview = false) {
    const el = document.createElementNS(ns, "polyline");
    el.setAttribute("points", s.points.map((p) => p.join(",")).join(" "));
    el.setAttribute("stroke", palette[s.color]);
    el.setAttribute("stroke-width", preview ? "3" : "2.6");
    el.setAttribute("fill", "none");
    el.setAttribute("stroke-linecap", "round");
    el.setAttribute("stroke-linejoin", "round");
    if (preview) el.setAttribute("stroke-dasharray", "5 6");
    layer.append(el);
  }
  function paint() {
    layer.replaceChildren();
    if (show) for (const s of strokes()) path(s);
    if (working) path(working, mode === "wire");
    q("[data-hide-ink]").textContent = show ? "隐藏批注" : "显示批注";
  }
  root.addEventListener("studio-ink", paint);
  paint();
  const eligible = () => [...pins.values()].filter((p) => !p.control.hidden && p.id !== "NC");
  function start(type) {
    if (type === "wire" && new Set(eligible().map((p) => p.part)).size < 2)
      return say("先在画布添加至少两个带引脚的器件，再手绘接线。");
    close();
    api.toggleAssistant(false, false);
    ui.q("[data-show-scene]").click();
    ui.q("[data-library]").open = false;
    show = true;
    mode = type;
    bar.hidden = shield.hidden = false;
    root.classList.add("ink-edit");
    bar.firstChild.textContent =
      type === "wire" ? "画线 · 从引脚到引脚" : "批注 · " + q("select").selectedOptions[0].text;
    paint();
  }
  function finish() {
    working = null;
    mode = "";
    bar.hidden = shield.hidden = true;
    root.classList.remove("ink-edit");
    paint();
  }
  bar.querySelector("button").onclick = () => ui.q("[data-undo]").click();
  bar.lastChild.onclick = finish;
  q("[data-sketchwire]").onclick = q("[data-repeat]").onclick = () => start("wire");
  q("[data-sketchink]").onclick = () => start("ink");
  q("[data-hide-ink]").onclick = () => {
    show = !show;
    paint();
  };
  q("[data-clear-ink]").onclick = () => {
    if (strokes().length && confirm("清除本项目的所有手写批注？")) draw([]);
  };
  q("[data-photo-plan]").onclick = () => {
    open("vision");
    view("vision").querySelector("[data-mode=diagram]").click();
  };
  function point(e) {
    const r = world.getBoundingClientRect();
    return [Math.round((e.clientX - r.left) / camera.zoom), Math.round((e.clientY - r.top) / camera.zoom)];
  }
  function review(start, end) {
    finish();
    open("pen");
    const options = eligible(),
      label = (p) => parts.get(p.part).label + " · " + p.id;
    const nearest = (pt, select) => {
      const r = world.getBoundingClientRect();
      const ranked = options.map((p) => {
        const b = p.control.getBoundingClientRect();
        return {
          p,
          d: Math.hypot(
            b.x + b.width / 2 - r.left - pt[0] * camera.zoom,
            b.y + b.height / 2 - r.top - pt[1] * camera.zoom,
          ),
        };
      });
      ranked.sort((a, b) => a.d - b.d);
      select.replaceChildren(new Option("请选择引脚", ""), ...options.map((p) => new Option(label(p), p.key)));
      if (ranked[0]?.d < 36) select.value = ranked[0].p.key;
      return select.value;
    };
    const a = nearest(start, q("[data-a]")),
      b = nearest(end, q("[data-b]"));
    q("[data-distance]").textContent =
      a && b ? "已找到最近引脚，可更改。请核对供电和信号方向。" : "部分端点距引脚较远，请手动选择。";
    q("[data-ends]").hidden = false;
    q("[data-ends]").scrollIntoView({ block: "nearest" });
  }
  q("[data-attach]").onclick = () => {
    const a = pins.get(q("[data-a]").value),
      b = pins.get(q("[data-b]").value);
    if (!a || !b) return say("请先选择两个引脚。");
    const n = api.wires.length;
    joinPins(a, b);
    if (api.wires.length === n) return say(ui.q("[data-wire-note]").textContent);
    q("[data-ends]").hidden = true;
    close();
  };
  shield.onpointerdown = (e) => {
    if (working || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    shield.setPointerCapture(e.pointerId);
    working = { points: [point(e)], id: e.pointerId, color: q("select").value };
  };
  shield.onpointermove = (e) => {
    if (!working || e.pointerId !== working.id) return;
    const p = point(e),
      l = working.points.at(-1);
    if (Math.hypot(l[0] - p[0], l[1] - p[1]) * camera.zoom < 1.8) return;
    if (working.points.length >= 498) working.points = working.points.filter((_, i) => i % 2 === 0);
    working.points.push(p);
    paint();
  };
  shield.onpointerup = (e) => {
    if (!working || e.pointerId !== working.id) return;
    const s = working;
    working = null;
    s.points.push(point(e));
    if (mode === "wire") return review(s.points[0], s.points.at(-1));
    const old = strokes();
    draw([...old, s]);
    if (old.length === strokes().length) bar.firstChild.textContent = "已达批注容量，请整理笔迹";
    paint();
  };
  shield.onpointercancel = () => {
    working = null;
    paint();
  };
  document.addEventListener("keydown", (e) => {
    if (mode && e.key === "Escape") finish();
  });
  box.addEventListener("switch", (e) => {
    if (mode && e.detail) finish();
  });
  return { start };
}
