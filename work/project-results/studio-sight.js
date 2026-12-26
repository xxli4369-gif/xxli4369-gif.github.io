// Images stay inside the browser. OCR and similarity are suggestions, never a pinout authority.
export function sightTools(api, ui, coach, pen) {
  const { view, esc, open, close, say, library } = ui;
  const host = view("vision"),
    q = (s) => host.querySelector(s);
  host.innerHTML = `<h2>拍照识别</h2><p>默认仅在本机处理照片。请用浅色背景、正面近照，并确保丝印清楚可见。</p>
    <div class="kit-line"><button data-mode="part" aria-pressed="true">器件型号</button><button data-mode="diagram" aria-pressed="false">纸上电路图</button></div>
    <div class="kit-card"><p data-memo>先按外观查找相似器件，再结合英文型号筛选。封装相似时需查证具体后缀。</p>
    <div class="kit-line"><label class="kit-file">拍摄照片<input type="file" accept="image/*" capture="environment"></label>
    <label class="kit-file">选择图片<input type="file" accept="image/*"></label><button data-turn disabled>旋转 90°</button></div>
    <canvas hidden aria-label="待识别照片"></canvas><p role="status" data-ocr></p>
    <div class="kit-line"><button data-read disabled>重新识别</button><button data-vision-cloud hidden disabled>请求在线视觉分析</button><button data-scribble>直接在画布画线</button></div></div>
    <label data-label>核对型号或搜索器件</label><div class="kit-line">
    <textarea rows="2" aria-label="校正识别文字" maxlength="1200" placeholder="例如 ESP32、DHT11、STM32F103"></textarea>
    <button class="go" data-find>匹配器件</button><button data-trace hidden>逐线还原</button></div><div data-candidates></div>`;
  const canvas = q("canvas"),
    ctx = canvas.getContext("2d", { willReadFrequently: true }),
    note = q("[data-ocr]"),
    field = q("textarea");
  let mode = "part",
    image = null,
    rotation = 0,
    rank = [],
    index = null,
    job = 0,
    worker = null;
  function cancel() {
    job++;
    worker?.terminate();
    worker = null;
  }
  function redraw() {
    const scale = Math.min(1, 1700 / Math.max(image.width, image.height)),
      turn = rotation % 2;
    canvas.width = (turn ? image.height : image.width) * scale;
    canvas.height = (turn ? image.width : image.height) * scale;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 2);
    ctx.drawImage(
      image,
      (-image.width * scale) / 2,
      (-image.height * scale) / 2,
      image.width * scale,
      image.height * scale,
    );
    ctx.restore();
    canvas.hidden = false;
    q("[data-turn]").disabled = q("[data-read]").disabled = q("[data-vision-cloud]").disabled = false;
  }
  async function similar() {
    index ??= await fetch("/studio-vision-index.json").then((r) => r.json());
    const { width: w, height: h } = canvas,
      rgba = ctx.getImageData(0, 0, w, h).data;
    let l = w,
      r = 0,
      t = h,
      b = 0;
    for (let i = 0; i < w * h; i += 2) {
      if (Math.min(rgba[4 * i], rgba[4 * i + 1], rgba[4 * i + 2]) > 196) continue;
      const x = i % w,
        y = Math.floor(i / w);
      l = Math.min(l, x);
      r = Math.max(r, x);
      t = Math.min(t, y);
      b = Math.max(b, y);
    }
    if (r <= l || b <= t) return [];
    const small = document.createElement("canvas");
    small.width = small.height = 10;
    const c = small.getContext("2d", { willReadFrequently: true });
    c.imageSmoothingQuality = "high";
    const variants = [];
    for (let i = 0; i < 4; i++) {
      c.save();
      c.translate(5, 5);
      c.rotate((i * Math.PI) / 2);
      c.drawImage(canvas, l, t, r - l + 1, b - t + 1, -5, -5, 10, 10);
      c.restore();
      variants.push([
        i % 2 ? (b - t) / (r - l) : (r - l) / (b - t),
        c.getImageData(0, 0, 10, 10).data.filter((_, j) => j % 4 !== 3),
      ]);
    }
    return Object.entries(index)
      .map(([k, [ratio, blob]]) => {
        const rgb = atob(blob);
        const diff = Math.min(
          ...variants.map(([aspect, data]) => {
            let sum = 0;
            for (let j = 0; j < 300; j++) sum += Math.abs(data[j] - rgb.charCodeAt(j));
            return sum / 300 + 28 * Math.abs(Math.log(ratio / aspect));
          }),
        );
        return [k, diff];
      })
      .sort((a, b) => a[1] - b[1])
      .slice(0, 5)
      .map((v) => v[0]);
  }
  const norm = (s) =>
    String(s)
      .toUpperCase()
      .replace(/[^A-Z0-9\u4e00-\u9fff]+/g, "");
  function matches() {
    const raw = field.value.toUpperCase(),
      terms = [...new Set([...raw.split(/\s+/), raw].map(norm).filter((t) => t.length >= 2))];
    const scored = [];
    for (const m of api.models.values()) {
      const name = norm(m.name),
        key = norm(m.key);
      let score = 0;
      for (const term of terms) {
        if (name === term || key === term) score = Math.max(score, 100 + term.length);
        else if (name.startsWith(term) || name.includes(term) || key.startsWith(term))
          score = Math.max(score, term.length * 3 + (m.generated ? 6 : 0));
        else if (name.length >= 5 && term.includes(name)) score = Math.max(score, name.length * 2);
      }
      if (score) scored.push([m.key, score + (rank.includes(m.key) ? 9 : 0)]);
    }
    const typed = scored
      .sort((a, b) => b[1] - a[1])
      .slice(0, 7)
      .map((v) => v[0]);
    const keys = [...new Set([...typed, ...rank])].filter((k) => api.models.has(k));
    const area = q("[data-candidates]");
    area.replaceChildren();
    for (const k of keys) {
      const m = api.models.get(k),
        row = ui.create("article", "kit-match", ""),
        img = document.createElement("img");
      img.alt = "";
      if (m.src) {
        img.src = m.src;
        row.append(img);
      }
      const desc = ui.create(
        "div",
        "",
        "<strong>" +
          esc(m.name) +
          "</strong><p>" +
          (typed.includes(k) ? "型号匹配" : "外观近似") +
          " · " +
          m.contacts.length +
          " 个引脚</p>",
      );
      row.append(desc);
      const add = ui.create("button", "", "添加");
      add.onclick = () => {
        if (m.variants?.length) {
          say("此条为系列，请在器件库选择具体封装。");
          return;
        }
        close();
        api.toggleAssistant(false, false);
        api.addModel(api.withSpec(m));
      };
      if (m.contacts.length) {
        const pins = ui.create("button", "", "核对引脚");
        pins.onclick = () => {
          if (!m.src || m.card) {
            const labels = m.contacts.map((c) => c[0]);
            desc.lastChild.textContent = labels.join(" · ");
            return;
          }
          close();
          api.inspectFront(m, add);
        };
        row.append(pins);
      }
      row.append(add);
      area.append(row);
    }
    if (!keys.length) area.textContent = "无法确定型号，请补写丝印，或裁掉照片中的其他器件后重试。";
  }
  // Read an explicit connection list separately from templates. Never invent omitted edges.
  function trace() {
    const rows = field.value
      .trim()
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
    const models = new Map(),
      lookup = new Map(),
      wires = [],
      skipped = [];
    for (const m of api.models.values()) {
      if (!m.contacts?.length || m.variants?.length) continue;
      for (const word of [m.key, m.name]) {
        const n = norm(word);
        if (n) lookup.set(n, lookup.has(n) && lookup.get(n) !== m.key ? null : m.key);
      }
    }
    const aliases = new Map(
      Object.entries({
        ESP32: "esp",
        OLED: "oled",
        SSD1306: "oled",
        SG90: "servo",
        POT: "pot10k",
        DHT11: "dht11",
        DHT22: "dht22",
      }),
    );
    function end(label, pin) {
      const [name, num] = label.split("#"),
        key = aliases.get(norm(name)) || lookup.get(norm(name));
      const model = api.models.get(key);
      if (!model || !model.contacts?.length || model.variants?.length) return;
      const text = pin.toUpperCase().replace(/^GPIO(\d+)$/, "D$1");
      let contact = model.contacts.find(([p]) => p.toUpperCase() === text);
      if (!contact && key === "esp" && text === "GND") contact = model.contacts.find(([p]) => p === "GND-R");
      if (!contact || contact[0] === "NC") return;
      return { key, id: num ? key + "#" + num : key, pin: contact[0] };
    }
    for (const row of rows) {
      const cols = row
        .replace(/\s*(?:->|→|—|↔|–|\s-\s)\s*/g, " ")
        .trim()
        .split(/[\s:：]+/);
      if (cols.length !== 4) {
        skipped.push(row);
        continue;
      }
      const a = end(cols[0], cols[1]),
        b = end(cols[2], cols[3]);
      if (!a || !b || (a.id === b.id && a.pin === b.pin)) {
        skipped.push(row);
        continue;
      }
      for (const obj of [a, b]) models.set(obj.id, obj.key);
      wires.push([a.id, a.pin, b.id, b.pin]);
    }
    if (!wires.length)
      return say("未识别到完整的端点对。请按 ESP32 D18 - OLED SDA 的格式分行填写，或使用模板校正。");
    const devices = [...models].map(([slot, key], i) => [
      key,
      100 + (i % 4) * 460,
      90 + Math.floor(i / 4) * 560,
      slot,
    ]);
    const intro =
      "按标注读取 " +
      wires.length +
      " 条线，未添加图外连接。ESP32 按 30 针板、OLED 按 I²C 模块处理。" +
      (skipped.length
        ? "以下标注未能确认，已跳过 " + skipped.join(" / ")
        : "请对照设备型号和端口，特别是供电端。");
    coach.suggest(field.value, { name: "按标注还原电路", devices, wires, intro, exact: true });
  }
  q("[data-trace]").onclick = trace;
  function diagram() {
    let raw = field.value
      .trim()
      .replace(/0LED/gi, "OLED")
      .replace(/DHTII/gi, "DHT11")
      .replace(/SG90/gi, "舵机")
      .replace(/POT(?:10K)?/gi, "旋钮")
      .replace(/BUTTON/gi, "按键")
      .replace(/LDR/gi, "光敏");
    let plan = api.planFromQuestion(raw);
    if (!plan?.wires.length) return say("未匹配到带接线的电路。请补充器件名和引脚文字，或进入手绘接线。");
    // Prefer explicit, same-row terminal labels. Never claim a template edge was observed.
    const mapped = [];
    const rows = raw.toUpperCase().split(/[\n,，;；]/);
    const wires = plan.wires.map(([a, p, b, t]) => {
      if (a === "esp" && /^D\d+$/.test(p)) {
        const token = t.split(" ")[0].toUpperCase();
        const line = rows.find((s) => s.split(/[^A-Z0-9]+/).includes(token) && /\b(?:D|GPIO)\s*\d{1,2}\b/.test(s));
        const n = line?.match(/\b(?:D|GPIO)\s*(\d{1,2})\b/)?.[1];
        if (n && api.models.get("esp").contacts.some(([key]) => key === "D" + n)) {
          mapped.push("D" + n + " → " + token);
          p = "D" + n;
        }
      }
      return [a, p, b, t];
    });
    plan = {
      ...plan,
      reference: plan,
      wires,
      intro:
        "纸图识别 · " +
        (mapped.length ? "同一行读到 " + mapped.join("、") + "。" : "未读到明确的信号引脚对。") +
        "其余线按器件模板推断，不能还原无标记符号或全部交叉线。请逐条核对后应用。",
    };
    coach.suggest(raw, plan);
  }
  async function scan() {
    cancel();
    const id = job;
    redraw();
    field.value = "";
    rank = [];
    q("[data-candidates]").replaceChildren();
    note.textContent = "正在本机加载文字识别…";
    if (mode === "part")
      similar()
        .then((items) => {
          if (job === id) {
            rank = items;
            matches();
          }
        })
        .catch(() => {});
    const timeout = setTimeout(() => {
      if (job === id) {
        cancel();
        note.textContent = "本次识别超时，可手动核对型号。";
      }
    }, 55000);
    try {
      await ui.library("ocr");
      if (id !== job) return;
      const w = await Tesseract.createWorker("eng", 1, {
        workerPath: "/studio-assets/ocr-worker.js",
        corePath: "/studio-assets/ocr-core.js",
        langPath: "/studio-assets",
        logger: (e) => {
          if (id === job && e.status === "recognizing text")
            note.textContent = "识别文字 " + Math.round(100 * e.progress) + "%";
        },
      });
      if (id !== job) {
        w.terminate();
        return;
      }
      worker = w;
      await w.setParameters({ tessedit_pageseg_mode: "11", preserve_interword_spaces: "1" });
      const res = await w.recognize(canvas);
      if (id !== job) return;
      if (!field.value) field.value = res.data.text.trim().slice(0, 1200);
      note.textContent = field.value
        ? "已提取英文与数字，请核对易混字符后继续。"
        : "未读到清晰文字，请手动填写型号。";
      if (mode === "part") matches();
    } catch {
      if (id === job) note.textContent = "文字识别不可用，可按外观或手动输入筛选。";
    } finally {
      clearTimeout(timeout);
      if (id === job) {
        worker?.terminate();
        worker = null;
      }
    }
  }
  for (const b of host.querySelectorAll("[data-mode]"))
    b.onclick = () => {
      mode = b.dataset.mode;
      cancel();
      q("[data-candidates]").replaceChildren();
      for (const k of host.querySelectorAll("[data-mode]")) k.setAttribute("aria-pressed", String(k === b));
      const diagram = mode === "diagram";
      q("[data-trace]").hidden = !diagram;
      q("[data-memo]").textContent = diagram
        ? "逐线还原按每行「ESP32 D18 - OLED SDA」读取，可用 #1、#2 区分同型号器件。模板校正可用简写「ESP32 OLED」「D18 SDA」推断其余线。请在预览中核对，无法可靠读取无字电路。"
        : "外观只是候选，请核实完整型号和引脚。";
      q("[data-find]").textContent = diagram ? "模板校正" : "匹配器件";
      q("[data-label]").textContent = diagram ? "核对器件名和引脚标注" : "核对型号或搜索器件";
      if (image) scan();
    };
  for (const input of host.querySelectorAll("input[type=file]"))
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      input.value = "";
      if (file.size > 16 * 1024 * 1024) return say("图片请控制在 16 MB 内。");
      try {
        const next = await createImageBitmap(file);
        image?.close();
        image = next;
        rotation = 0;
        scan();
      } catch {
        say("无法打开此图片，请换成 JPG、PNG 或 WebP。");
      }
    };
  const cloud = q("[data-vision-cloud]");
  if (!Academy.pages)
    studioVault
      .request("/api/vision/status")
      .then((data) => {
        cloud.hidden = !data.enabled;
      })
      .catch(() => {});
  cloud.onclick = async () => {
    if (
      !image ||
      !confirm("将当前照片发送给此站点配置的第三方视觉模型，仅用于这次识别？请勿上传个人信息、密钥或保密设计。")
    )
      return;
    cancel();
    const id = job;
    cloud.disabled = true;
    note.textContent = "正在请求在线视觉分析…";
    try {
      const payload = { consent: true, image: canvas.toDataURL("image/jpeg", 0.8), mode };
      const response = await fetch("/api/vision/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(33000),
      });
      if (!response.ok) throw Error();
      const data = await response.json();
      if (id !== job) return;
      field.value = data.text;
      note.textContent = "视觉模型建议 · 请对照原图逐项校正。";
      if (mode === "part") matches();
    } catch {
      if (id === job) note.textContent = "在线分析失败，仍可使用本机文字识别和手动校正。";
    } finally {
      cloud.disabled = false;
    }
  };
  q("[data-read]").onclick = scan;
  q("[data-turn]").onclick = () => {
    rotation = (rotation + 1) % 4;
    scan();
  };
  q("[data-find]").onclick = () => {
    say();
    if (mode === "part") matches();
    else diagram();
  };
  q("[data-scribble]").onclick = () => {
    if (api.parts.size >= 2) pen.start("wire");
    else open("pen");
  };
  ui.box.addEventListener("switch", (e) => {
    if (e.detail !== "vision" && worker) {
      cancel();
      note.textContent = "已暂停识别，可重新识别。";
    }
  });
}
