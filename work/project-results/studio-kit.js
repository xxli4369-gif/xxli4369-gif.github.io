import { mountSpice } from "./studio-spice.js";
import { linkDevices } from "./studio-link.js";
import { penTools } from "./studio-pen.js";
import { coachTools } from "./studio-coach.js";
import { sightTools } from "./studio-sight.js";
import { experimentTutor } from "./studio-tutor.js";

// One controller per editor. Every integration works against the existing circuit, not a second simulator.
export function mount(api) {
  const styles=document.createElement("link");
  styles.rel="stylesheet";styles.href="/study-room.css";document.head.append(styles);
  const { root, toggleAssistant } = api;
  const q = (s) => root.querySelector(s),
    create = (tag, cls, html = "") => {
      const n = document.createElement(tag);
      n.className = cls;
      n.innerHTML = html;
      return n;
    };
  const loaded = new Map();
  async function library(name) {
    if (!loaded.has(name))
      loaded.set(
        name,
        new Promise((resolve, reject) => {
          const s = document.createElement("script");
          s.src = "/studio-assets/" + name + ".js";
          s.onload = resolve;
          s.onerror = () => {
            loaded.delete(name);
            s.remove();
            reject(Error("资源加载失败，请联网后重试。"));
          };
          document.head.append(s);
        }),
      );
    return loaded.get(name);
  }
  const tabs = [
    ["tutor","实验助教"],
    ["link", "多端协同"],
    ["vision", "拍照识别"],
    ["pen", "手绘批注"],
    ["coach", "接线报告"],
  ];
  const box = create(
    "dialog",
    "kit",
    `<div class="kit-top"><div><strong>创作工具</strong><span class="kit-badge"></span></div><button aria-label="关闭创作工具" class="kit-close">×</button></div>
    <div class="kit-tabs">${tabs.map(([key, title]) => '<button data-tool="' + key + '">' + title + "</button>").join("")}</div>
    <div class="kit-body">${tabs.map(([key]) => '<section data-view="' + key + '" hidden></section>').join("")}</div>
    <div class="kit-status" role="status" hidden></div>`,
  );
  document.body.append(box);
  const button = create(
    "button",
    "kit-launch",
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="2" y="4" width="16" height="12" rx="2"/><path d="M10 16v4m-5 0h8"/><rect x="15" y="9" width="7" height="12" rx="1.5" fill="white"/></svg><span>多端协同</span>',
  );
  button.setAttribute("aria-label", "多端协同与创作工具");
  q(".studio-header-actions").prepend(button);
  const status = box.querySelector(".kit-status");
  function say(t = "") {
    status.hidden = !t;
    status.textContent = t;
  }
  function open(key) {
    say();
    if (!box.open) box.showModal();
    for (const tab of box.querySelectorAll("[data-tool]"))
      tab.setAttribute("aria-pressed", String(tab.dataset.tool === key));
    for (const page of box.querySelectorAll("[data-view]")) page.hidden = page.dataset.view !== key;
    box.querySelector(".kit-body").scrollTop = 0;
    box.dispatchEvent(new CustomEvent("switch", { detail: key }));
  }
  const close = () => box.close();
  const ui = {
    box,
    q,
    create,
    library,
    say,
    open,
    close,
    button,
    esc: Academy.esc,
    view: (k) => box.querySelector("[data-view=" + k + "]"),
  };
  button.onclick = () => open("link");
  box.querySelector(".kit-close").onclick = close;
  for (const tab of box.querySelectorAll("[data-tool]")) tab.onclick = () => open(tab.dataset.tool);
  box.addEventListener("close", () => box.dispatchEvent(new CustomEvent("switch", { detail: null })));
  box.addEventListener("keydown", (event) => event.stopPropagation());
  box.addEventListener("click", (e) => {
    if (e.target === box && e.clientX !== 0) {
      const r = box.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
    }
  });
  const tools = create(
    "div",
    "kit-assist",
    "<button data-snap>拍照</button><button data-voice>语音</button><button data-auto>自动接线</button><button data-diagnose>诊断与报告</button>",
  );
  q("[data-assistant-context]").after(tools);
  const coach = coachTools(api, ui);
  api.spice=mountSpice(api,ui);
  const tutor = experimentTutor(api,ui,coach);
  api.registerTutor(tutor);
  coach.notebook=tutor.report;
  const pen = penTools(api, ui);
  sightTools(api, ui, coach, pen);
  const link = linkDevices(api, ui);
  tools.querySelector("[data-snap]").onclick = () => open("vision");
  tools.querySelector("[data-auto]").onclick = () => {
    open("coach");
    const goal=q("[data-assistant-question]").value.trim();
    if(api.parts.size)coach.canvas.show(goal,[],"",!!goal);
    else coach.suggest(goal||coach.lastQuestion());
  };
  tools.querySelector("[data-diagnose]").onclick = () => {
    open("coach");
    coach.inspect();
  };
  const voice = tools.querySelector("[data-voice]");
  let speech;
  voice.onclick = () => {
    const status = q("[data-assistant-status]");
    const show = (t) => {
      status.hidden = !t;
      status.textContent = t;
    };
    if (speech) {
      speech.stop();
      return;
    }
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Recognition) return show("此浏览器不支持语音识别，可用系统键盘的听写功能。");
    if (!confirm("使用浏览器语音识别？音频可能由浏览器的在线语音服务处理。识别后可以修改文字，点击发送才会提问。"))
      return;
    try {
      const r = (speech = new Recognition());
      r.lang = "zh-CN";
      r.interimResults = true;
      const input = q("[data-assistant-question]"),
        prefix = input.value;
      r.onresult = (e) => {
        input.value = (prefix + Array.from(e.results, (v) => v[0].transcript).join("")).slice(0, 1600);
        input.dispatchEvent(new Event("input", { bubbles: true }));
        show("请核对识别的文字后发送。");
      };
      r.onerror = () => show("未能识别，请检查麦克风权限和网络，或使用文字提问。");
      r.onend = () => {
        speech = null;
        voice.textContent = "语音";
      };
      r.start();
      voice.textContent = "停止";
      show("正在聆听…");
    } catch {
      speech = null;
      show("无法启动麦克风，可使用键盘听写。");
    }
  };
  q("[data-assistant-close]").addEventListener("click", () => speech?.abort());
  const shortcuts = create("div", "kit-shortcuts", "<button>手绘接线</button><button>拍照选型</button>");
  q(".work-start")?.append(shortcuts);
  shortcuts.firstChild.onclick = () => open("pen");
  shortcuts.lastChild.onclick = () => open("vision");
  const assist = q("[data-assistant-form]");
  assist.addEventListener(
    "submit",
    () => {
      const question = q("[data-assistant-question]").value.trim();
      if (!api.parts.size&&/自动接线|一键接线|帮我接线|自动布线/.test(question)) {
        setTimeout(() => {
          open("coach");
          coach.suggest(question);
        }, 0);
      }
    },
    true,
  );
  if (api.query.get("collaborate") === "1") open("link");
  if (location.hash.startsWith("#pair=") || location.hash.startsWith("#offer=")) {
    const invite = location.hash.slice(1);
    history.replaceState(null, "", location.pathname + location.search);
    open("link");
    link.receive(invite);
  }
}
