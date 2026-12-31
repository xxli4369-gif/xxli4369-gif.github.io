// The local tutor uses the same verified plans, signal graph and hardware checks as the editor.
import {routing} from "./studio-routing.js";
import {memory} from "./study-data.js";
import {putDocument} from "./study-library.js";
export function coachTools(api, ui) {
  const { view, open, close, esc, say, box } = ui,
    host = view("coach"),
    q = (s) => host.querySelector(s);
  const { parts, models, wires, pins, root, serialize, monitorSnapshot, editor } = api;
  const { units, course, read, download } = Academy;
  host.innerHTML = `<h2>小芯实验指导</h2><p>按当前器件与可验证方案分析。接线和写入程序都由你确认。</p>
    <form class="kit-line" data-request><input maxlength="500" aria-label="创作目标" placeholder="例如，旋钮控制舵机、气象站、自动浇水"><button class="go">选型与接线</button></form>
    <div class="kit-line kit-actions"><button data-canvas-plan>按画布配线</button><button data-checkup>故障诊断</button><button data-teach>原理与步骤</button><button data-records>实验报告</button><button data-study>学习分析</button></div>
    <div data-answer-box></div>`;
  const out = q("[data-answer-box]"),
    entries = [];
  const stamp = () => new Date().toLocaleTimeString("zh-CN", { hour12: false });
  function log(t) {
    if (entries.at(-1)?.line === t) return;
    entries.push({ time: stamp(), line: t });
    if (entries.length > 80) entries.shift();
  }
  const reading = () =>
    [
      ...monitorSnapshot()
        .fields.filter(([k, v]) => v !== "" && v !== "—")
        .map(([k, v]) => k + " " + v),
      ui.q("[data-log]").textContent.trim(),
    ]
      .filter(Boolean)
      .join(" / ")
      .slice(0, 640);
  let last = serialize(),
    run = false;
  function track() {
    const doc = serialize(),
      count = doc.parts.length - last.parts.length;
    if (count) log((count > 0 ? "添加" : "移除") + Math.abs(count) + " 个器件 · " + doc.parts.length + " 件");
    if (doc.wires.length !== last.wires.length)
      log("接线 " + last.wires.length + " → " + doc.wires.length + " 条");
    if (doc.ink?.length !== last.ink?.length) log("手写批注 " + (doc.ink?.length || 0) + " 笔");
    if (JSON.stringify(doc.drafts) !== JSON.stringify(last.drafts))
      log("调整程序 · " + editor.value.split("\n").length + " 行");
    if (
      JSON.stringify(doc.values) !== JSON.stringify(last.values) ||
      doc.parts.some((p, i) => p.id === last.parts[i]?.id && p.level !== last.parts[i].level)
    )
      log("调整实验输入 · " + reading());
    last = doc;
  }
  log("打开「" + last.name + "」 · " + last.parts.length + " 件 · " + last.wires.length + " 条线");
  root.addEventListener("studio-edit", track);
  const observeRun = () => {
    const next = root.dataset.running === "true";
    if (next !== run) {
      log(next ? "开始仿真 · " + reading() : "停止仿真");
      run = next;
    }
  };
  new MutationObserver(observeRun).observe(root, { attributes: true, attributeFilter: ["data-running"] });
  ui.q("[data-start]").addEventListener("click", () =>
    setTimeout(() => {
      if (!api.current() && /错误|失败|不支持|未加载/.test(reading())) log("程序反馈 · " + reading());
    }, 120),
  );
  const lastQuestion = () =>
    Array.from(root.querySelectorAll('.assistant-message[data-role="user"] p')).at(-1)?.textContent || "";
  const output = (s) => {
    out.innerHTML = s;
    ui.say();
    box.querySelector(".kit-body").scrollTop = 0;
  };
  const list = (lines) => "<ul>" + lines.map((t) => "<li>" + esc(t) + "</li>").join("") + "</ul>";
  const tile = (name, desc) => '<section class="kit-card"><h3>' + esc(name) + "</h3>" + desc + "</section>";
  function question(text) {
    close();
    api.toggleAssistant(true);
    const input = ui.q("[data-assistant-question]");
    input.value = text.slice(0, 1600);
    input.focus();
  }
  const canvas=routing(api,ui,host,log);
  api.registerRouting(canvas);
  function suggest(text = "", specified = null) {
    if(!specified&&parts.size&&text&&out.querySelector(".route-card"))return canvas.show(text,[],"",true);
    if(!specified&&parts.size&&(!text||canvas.specified(text)||/当前画布|按画布|现有器件|漏接|漏线|补线|自动接线|帮我接线/.test(text)))return canvas.show(text);
    open("coach");
    q("input").value = text;
    let plan =
      specified || (text ? api.planFromQuestion(text) : api.planFromCanvas()) || (!text ? api.assistant() : null);
    if (!plan?.devices?.length) {
      if(parts.size)return canvas.show(text);
      output(
        tile(
          "尚未匹配到可靠的接线方案",
          '<p>请描述输入和输出，或选择一个起点。已在画布上的器件也可单独诊断。</p><div class="kit-line">' +
            ["旋钮控制舵机", "智能小车", "气象站", "蓝牙显示屏", "光控灯", "自动浇水"]
              .map((n) => "<button data-example>" + n + "</button>")
              .join("") +
            "</div><button data-ask>继续问小芯</button>",
        ),
      );
      for (const b of out.querySelectorAll("[data-example]")) b.onclick = () => suggest(b.textContent);
      q("[data-ask]").onclick = () => question(text || "我需要规划一个硬件项目，请告诉我器件清单和连接方式。");
      return;
    }
    if (!specified) plan = api.followCanvasPins(plan);
    const slots = api.planOnCanvas(plan);
    const needed = plan.devices.filter(([k, , , slot = k]) => !slots.get(slot));
    const missing = api.planDevices({ devices: needed });
    const material = api
      .planDevices(plan)
      .map(({ key, qty }) => {
        const lack = missing.find((m) => m.key === key)?.qty || 0;
        return (
          '<div class="kit-mat"><span>' +
          esc(models.get(key)?.name || key) +
          " × " +
          qty +
          "</span><b>" +
          (lack ? "补 " + lack + " 件" : "已有") +
          "</b></div>"
        );
      })
      .join("");
    const linked = api.planWiring(plan);
    const count = linked.filter((w) => w.state !== "已接").length;
    output(
      tile(
        plan.name || "接线方案",
        "<p>" + esc(plan.intro || plan.note || "按引脚列表核对，现有导线会保留。") + "</p>" + material,
      ) +
        tile(
          "待连接 " + count + " / " + linked.length + " 条",
          '<div class="kit-wiring"></div><div class="kit-line"><button class="go" data-build></button><button data-program>预览配套程序</button></div><p>调整了引脚后，请同步修改代码。实机还需核对电源和具体板卡。</p>',
        ),
    );
    const pairs = plan.wires.map((w) => [...w]);
    const build = q("[data-build]");
    build.textContent = needed.length ? "确认补件并接线" : "确认接线";
    build.disabled = !plan.wires.length || (!count && !needed.length);
    if (!plan.wires.length) say("只有选型建议，未找到可核对的引脚表，不会自动接线。");
    for (const [i, pair] of pairs.entries()) {
      const line = ui.create("div", "kit-pair", ""),
        cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = linked[i].state !== "已接";
      cb.disabled = !cb.checked;
      cb.setAttribute("aria-label", "应用第 " + (i + 1) + " 条线");
      line.append(cb);
      for (const j of [0, 2]) {
        const slot = pair[j],
          dev = plan.devices.find(([key, , , s = key]) => s === slot);
        const model = slots.get(slot)?.model || models.get(dev[0]);
        const label = document.createElement("label");
        label.textContent = slots.get(slot)?.label || (slot !== dev[0] ? slot : model.name);
        const select = document.createElement("select");
        for (const [pin] of model.contacts) if (pin !== "NC") select.add(new Option(pin, pin));
        select.value = pair[j + 1];
        select.disabled = cb.disabled;
        select.onchange = () => (pair[j + 1] = select.value);
        label.append(select);
        line.append(label);
      }
      q(".kit-wiring").append(line);
    }
    q("[data-program]").onclick = () => {
      const context = api.assistantEditorContext();
      if (!context) return say("请先确认添加主控，再预览配套程序。");
      const reference = plan.reference || (plan.exact ? api.planFromCanvas() : plan);
      const reply = reference && api.localPlanReply(text, { code: true }, reference, context);
      if (!reply?.code) return question("请用当前语言为" + plan.name + "生成程序并列出实机所需库。");
      const code = { ...context, ...reply.code };
      close();
      api.toggleAssistant(true);
      api.appendAssistantMessage("assistant", { text: reply.text, code });
      api.openProgram(code);
    };
    const before = JSON.stringify([serialize().parts, serialize().wires]);
    build.onclick = () => {
      if (api.active() || api.current()) return say("请先关闭演示空间并停止仿真，再调整接线。");
      const doc = serialize();
      if (JSON.stringify([doc.parts, doc.wires]) !== before) return say("画布已改变。请重新选择方案并核对。");
      const selected = pairs.filter((_, i) => q(".kit-wiring").children[i].querySelector("input").checked);
      if (!selected.length && !needed.length) return say("请勾选要添加的导线。");
      if (parts.size + needed.length > 250 || wires.length + selected.length > 3000)
        return say("方案超出工作台容量。");
      try {
        const blank = parts.size === 0;
        for (const [key, x, y, slot = key] of needed) {
          const model = models.get(key);
          slots.set(slot, api.addPart(model, blank ? { x, y } : api.findSpace(model)));
        }
        const get = (s, p) => pins.get(api.portKey(slots.get(s).id, p));
        for (const [a, x, b, y] of selected) {
          const l = get(a, x),
            r = get(b, y);
          if (!l || !r || l === r || l.id === "NC" || r.id === "NC") throw Error("端点无效，请更换引脚。");
          if (api.circuitGraph()(l.part, l.id, r.part, r.id)) continue;
          for (const pin of [l, r]) {
            if (
              pin.model.key === "esp" &&
              /^D\d+$/.test(pin.id) &&
              wires.some((w) => w.includes(pin)) &&
              !plan.wires.some(
                ([s, p, t, z]) =>
                  s === a &&
                  p === x &&
                  t === b &&
                  z === y &&
                  plan.wires.filter((w) => w[0] === a && w[1] === x).length > 1,
              )
            )
              throw Error("GPIO 已占用，请核对 " + pin.id + "。");
          }
          wires.push([l, r]);
        }
        const check = api.checkPresetWiring({ devices: [], wires: [] });
        if (check.inputFault || check.items?.length && /短接|不同电压/.test(check.text)) throw Error(check.text);
        const applied = api.followCanvasPins(plan.reference || plan);
        api.savePlan(applied);
        api.refresh();
        api.fitView();
        log("确认接线 · " + plan.name);
        suggest(text, { ...plan, wires: pairs, reference: plan.reference || (!plan.exact ? plan : undefined) });
        say(
          "已增加 " +
            needed.length +
            " 个器件、" +
            (wires.length - doc.wires.length) +
            " 条导线。可预览程序，也可用撤销恢复。",
        );
      } catch (error) {
        api.restore(doc);
        say("未应用，已恢复画布。" + error.message);
      }
    };
  }
  function diagnostic() {
    const r = api.report(),
      code = api.readHardwareCode();
    const hw = code ? api.hwChecks(code) : { issues: [], manual: [], evidence: [] };
    const issues = new Set(hw.issues);
    if (!r.matched && (r.items?.length || r.connections?.length || !parts.size)) issues.add(r.text);
    if (!code) issues.add("未选可编程主控，请检查目标板和开发环境。");
    if (!api.current() && root.dataset.running === "true")
      issues.add("编辑区与运行程序不一致，请停止后重新烧录。");
    const msg = ui.q("[data-log]").textContent;
    if (/报错|失败|不支持|未加载|错误|断开|异常|超压/.test(msg)) issues.add(msg);
    const plan = api.planFromCanvas();
    const missing = plan?.wires?.length
      ? api
          .planWiring(api.followCanvasPins(plan))
          .filter((x) => x.state === "待接")
          .map((x) => x.text)
      : [];
    const lesson=api.lessonWiring();
    const lines = lesson ? (lesson.issue?[lesson.issue]:lesson.pairs.map(pair=>pair.map(p=>parts.get(p.part).label+" · "+p.id).join(" → "))) :
      [...new Set([...(r.items || []), ...(r.connections || []), ...missing])];
    if (lines.length && !r.connections?.length) issues.add("以下端点与参考方案不一致，请核对自定义设计。");
    return {
      issues: [...issues],
      lines,
      manual: hw.manual,
      measures: hw.evidence.map((t) => (typeof t === "string" ? t : JSON.stringify(t))),
      reading: reading(),
    };
  }
  const historyKey = () => "xinchuang.review.v1." + (api.owner()?.id || "visitor");
  function history() {
    if(!memory(api.owner()).enabled())return {};
    try {
      return JSON.parse(localStorage.getItem(historyKey())) || {};
    } catch {
      return {};
    }
  }
  const kinds = [
    ["供电与极性", /供电|电压|短接|共地|电流|电源/, "led"],
    ["总线与寻址", /I²C|SDA|SCL|OLED|地址/, "i2c"],
    ["程序与引脚", /代码|程序|GPIO|编译|烧录|主控/, "button"],
    ["线路连通", /连接|导线|接线|端点|器件/, "divider"],
  ];
  function inspect() {
    open("coach");
    const d = diagnostic(),
      all = [...d.issues, ...d.lines].join(" "),
      counts = history();
    for (const [n, re] of kinds) if (re.test(all)) counts[n] = (counts[n] || 0) + 1;
    try {
      if(memory(api.owner()).enabled())localStorage.setItem(historyKey(), JSON.stringify(counts));
    } catch {}
    log("诊断 · " + (d.issues.join(" / ") || "未发现已知异常").slice(0, 280));
    output(
      tile(
        "接线、电压和程序",
        list(d.issues.length ? d.issues : ["未发现规则覆盖范围内的异常。实机电流和未建模器件需另行验证。"]) +
          list(d.lines),
      ) +
        tile("当前运行反馈", "<p>" + esc(d.reading) + "</p>" + list(d.measures)) +
        (d.manual.length ? tile("需复核", list(d.manual)) : "") +
        '<div class="kit-line"><button data-fix>核对接线方案</button><button data-discuss>请小芯解释</button></div>',
    );
    q("[data-fix]").onclick = () => suggest();
    q("[data-discuss]").onclick = () => question("请根据当前画布和检查结果分步解释原因和修复方法。" + all);
  }
  function teach() {
    const doc = serialize(),
      preset = api.preset(),
      plan = api.planFromCanvas() || api.assistant();
    const corpus = (doc.parts.map((p) => p.key).join(" ") + " " + doc.name).toLowerCase();
    const u =
      Academy.lookup(api.query.get("lab")) ||
      units.find((u) => u.route?.includes("example=" + doc.example) && doc.example) ||
      units.find((u) => doc.input && u.route?.includes("in=" + doc.input + "&out=" + doc.output)) ||
      units.find((u) => u.photo !== "esp" && corpus.includes(u.photo)) ||
      units[0];
    const tokens = [
      ["pinMode", "先声明输入或输出模式。"],
      ["digitalRead", "读取高低电平，上拉按键按下通常读到低电平。"],
      ["analogRead", "读取 ADC 量化值，检查量程、分压和校准。"],
      ["analogWrite", "用 PWM 占空比控制平均输出。"],
      ["digitalWrite", "输出逻辑电平，实机需要核对负载电流。"],
      ["Wire.begin", "初始化 I²C，核对 SDA 与 SCL 的顺序。"],
      ["delay(", "阻塞等待可能影响其他输入响应。"],
      ["millis(", "比较毫秒计时，可实现非阻塞的定时逻辑。"],
      ["Serial.", "串口信息可以区分程序故障和外设故障。"],
    ];
    const used = tokens.filter(([token]) => editor.value.includes(token)).map((pair) => pair.join("　"));
    const stages = [
      ["选型与供电", "核对器件、供电电压和公共地线。"],
      ["接线", "先按手册检查电源，再核对信号线。"],
      ["烧录", "选择主控和语言，运行当前版本。"],
      ["观察与验证", u.watch],
    ];
    const checked = diagnostic(),
      index = !parts.size ? 0 : checked.lines.length || !wires.length ? 1 : !api.current() ? 2 : 3;
    output(
      tile(
        "相关原理 · " + u.title,
        "<p>" +
          esc(u.principle) +
          "</p><code>" +
          esc(u.formula) +
          '</code><p><a target="_blank" rel="noopener" href="' +
          course(u) +
          '">学习与随堂自测 →</a></p>',
      ) +
        tile(
          "当前程序",
          list(used.length ? used : ["未发现可讲解的常用 Arduino 调用，请选中主控或使用在线答疑。"]),
        ) +
        tile(
          "分步指导 · " + (plan?.name || preset.name),
          stages
            .map(
              ([title, t], i) =>
                '<p class="' +
                (i === index ? "kit-step" : "") +
                '">' +
                (i === index ? "建议从这里开始 · " : "") +
                (i + 1) +
                "　" +
                title +
                "<br>" +
                esc(t) +
                "</p>",
            )
            .join(""),
        ) +
        '<button data-next-step class="go">继续下一步</button>',
    );
    q("[data-next-step]").onclick = () => (index < 2 ? suggest() : index === 2 ? close() : report());
  }
  function report() {
    const doc = serialize(),
      d = diagnostic(),
      u = api.course();
    log("采样 · " + d.reading);
    const text = [
      "芯创工坊 · " + doc.name,
      new Date().toLocaleString("zh-CN"),
      u?.task || "自由创作实验",
      "开发环境　" + (doc.ide || "尚未选择"),
      "器件和接线",
      ...[...parts.values()].map((p) => p.id + "　" + p.label),
      ...doc.wires.map((w) => w.join(" ↔ ")),
      ...(service.notebook?.()||[]),
      "本次操作（最近 80 条）",
      ...entries.map((e) => e.time + "　" + e.line),
      "仿真状态　" + (api.current() ? "当前程序正在运行" : "未运行或版本已更改"),
      "需核对　" + ([...d.issues, ...d.lines].join(" / ") || "暂未发现已知异常"),
      "实验观察　" + (u ? read(api.owner(), u).observation || "" : ""),
      "本记录来源于浏览器仿真，不能证明实物已经通过测试。",
    ].join("\n");
    output(
      tile(
        "实验报告草稿",
        '<p>按本次操作和读数整理。补充实验结论后再导出。</p><textarea rows="12" aria-label="编辑实验报告"></textarea><div class="kit-line"><button class="go" data-export-note>导出报告</button><button data-archive-report>存入我的知识库</button><button data-report-help>请小芯分析</button></div>',
      ),
    );
    q("textarea").value = text;
    q("[data-export-note]").onclick = () => download(doc.name + "-实验报告.txt", q("textarea").value);
    q("[data-archive-report]").onclick=async e=>{
      const text=q("textarea").value.trim(),button=e.currentTarget;
      if(!text)return say("请先填写报告。");
      if(text.length>5000000)return say("报告过长，请分段导入。");
      button.disabled=true;
      try{
        const name=doc.name+" · 实验报告";
        const file=new File([text],name+".txt",{type:"text/plain"});
        const pages=text.match(/[\s\S]{1,8000}/g).map((s,i)=>({loc:"报告段 "+(i+1),text:s}));
        await putDocument(api.owner(),{name,type:"实验报告",pages,file});
        say("已保存到本机知识库，可以按器件或读数查找。");
      }catch{say("本机保存失败，请导出报告。")}finally{button.disabled=false}
    };
    q("[data-report-help]").onclick = () =>
      question("请分析以下实验记录，区分观测和推断，指出需要补测的内容。\n" + q("textarea").value.slice(-1400));
  }
  function lessonLinks(u) {
    const track=Academy.trackFor(u);
    const title=track?track.name+" · "+u.title:u.title;
    const lesson='<a target="_blank" rel="noopener" href="'+course(u)+'">'+Academy.esc(title)+'</a>';
    const value=read(api.owner(),u).setting;
    let href,label;
    if(u.pcb){
      href=Academy.pcb.link(u,value);label=Academy.pcb.label(u);
    }else if(u.trainer||u.program){
      const practice=Academy.practice(u,value);
      href=practice.exercise||practice.url;label="进入工作台练习";
    }else if(u.route&&u.experiment!==false){
      href=Academy.launch(u,true);label="缺线挑战";
    }
    return "<p>"+lesson+(href?' · <a target="_blank" rel="noopener" href="'+Academy.esc(href)+'">'+Academy.esc(label)+' ↗</a>':"")+"</p>";
  }
  function study() {
    const counts = history(),
      wrong = units.filter((u) => read(api.owner(), u).wrong||read(api.owner(),u).quizWrong?.length),
      done = units.filter((u) => read(api.owner(), u).mastered);
    const cards = kinds.filter(([key]) => counts[key]).sort((a, b) => counts[b[0]] - counts[a[0]]);
    const targets = [
      ...new Set([
        ...wrong,
        ...cards.map(([, re, key]) => Academy.lookup(key)),
        ...units.filter((u) => !done.includes(u)),
      ]),
    ].filter(Boolean).slice(0, 4);
    output(
      tile(
        "学习分析 · 本机",
        "<p>已通过 " +
          done.length +
          " / " +
          units.length +
          " 节自测，待复习 " +
          wrong.length +
          " 节。"+(memory(api.owner()).enabled()?"下方按诊断命中次数统计，同一次检查每类最多计一次。":"在实验助教中允许本机记忆后，可以统计常见诊断问题。")+"</p>" +
          list(cards.map(([key]) => key + "　" + counts[key] + " 次")),
      ) +
        tile(
          "针对性练习",
          targets.map(lessonLinks).join("") || "<p>已完成所有自测，试试自由创作。</p>",
        ),
    );
  }
  q("[data-request]").onsubmit = (e) => {
    e.preventDefault();
    suggest(q("input").value.trim());
  };
  q("[data-canvas-plan]").onclick = () => suggest();
  q("[data-checkup]").onclick = inspect;
  q("[data-teach]").onclick = teach;
  q("[data-records]").onclick = report;
  q("[data-study]").onclick = study;
  output(
    tile(
      "从当前画布开始",
      "<p>输入想做的项目选择器件，或用故障诊断检查已有线路。原理与步骤会结合当前代码给出操作建议。</p>",
    ),
  );
  const service={ suggest, inspect, lastQuestion,canvas,report,log };
  return service;
}
