// Only the service holds the model key. A new browser can ask immediately.
const root = document.getElementById("studio-workbench");
const pages = document.documentElement.hasAttribute("data-pages");
const hosted = pages && location.origin === "https://xxli4369-gif.github.io";
const api = (hosted ? "https://xinchuang-xiaoxin-4369.xxli4369.chatgpt.site" : "") + "/api/assistant/";
let lastFailure = "",
  recovery = null,
  checking = false,
  delayed,
  attempt = 0;
const hint = document.createElement("p");
// Discard authorization left over from the retired invitation flow.
if (hosted)
  for (const storage of ["localStorage", "sessionStorage"]) {
    try {
      window[storage].removeItem("xiaoxin.team.session.v1");
    } catch {}
  }
const notices = {
  disabled: "在线问答尚未配置。",
  patch: "未能准确匹配原程序，已保留草稿。请缩小改动范围后再试。",
  input: "请精简问题或项目后重试。",
  busy: "当前请求较多，请稍等一分钟再试。",
  balance: "模型服务余额不足，请联系团队负责人。",
  provider_auth: "服务端密钥已失效，请联系团队负责人。",
  provider_denied: "模型服务拒绝了请求，请联系团队负责人。",
  upstream: "模型暂时没有返回有效回答，请稍后重试。",
  timeout: "回答超时，请缩短问题后重试。",
  network: "暂时连不上小芯在线服务。本地功能仍可用。",
  blocked: "在线服务拒绝了连接，请检查网络或站点访问设置。",
};
function note(message, retry = false) {
  clearTimeout(delayed);
  recovery = null;
  attempt = 0;
  lastFailure = message;
  hint.textContent = message;
  hint.hidden = !message;
  if (retry && root) {
    const check = document.createElement("button");
    check.type = "button";
    check.textContent = "重新检测";
    check.onclick = probe;
    hint.append(" ", check);
    recovery = check;
    delayed = setTimeout(probe, 3000);
  }
}
async function query(path, body) {
  const options = {
    method: body ? "POST" : "GET",
    cache: "no-store",
    credentials: hosted ? "omit" : "same-origin",
    redirect: "error",
    headers: {},
    signal: AbortSignal.timeout(path === "chat" ? 69000 : 10000),
  };
  if (body) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(api + path, options);
  } catch (e) {
    throw new Error(e.name === "TimeoutError" ? "timeout" : "network");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new Error(
      Object.hasOwn(notices, data?.error) ? data.error : response.status === 429 ? "busy" : response.status === 403 ? "blocked" : "upstream",
    );
  return data;
}
export const onlineAvailable = hosted;
function use(enabled) {
  if (!root) return;
  root.dispatchEvent(new CustomEvent("workbench-assistant-provider", { detail: enabled ? askDeepSeek : null }));
}
async function askDeepSeek(payload) {
  note("");
  try {
    const answer = await query("chat", payload);
    if (typeof answer.text !== "string" || !answer.text.trim()) throw new Error("upstream");
    return answer;
  } catch (e) {
    // Never replay a paid request automatically. Only re-check service reachability.
    note(notices[e.message] || notices.upstream, ["network", "timeout", "blocked"].includes(e.message));
    throw e;
  }
}
export async function askOnline(payload) {
  if (pages && !hosted) throw new Error("此站点未配置在线问答。");
  try {
    return await askDeepSeek(payload);
  } catch {
    throw new Error(lastFailure);
  }
}
async function probe() {
  if (!root || (pages && !recovery) || checking) return;
  clearTimeout(delayed);
  const check = recovery;
  checking = true;
  if (check) {
    check.disabled = true;
    check.textContent = "检测中…";
  }
  try {
    const data = await query("status");
    if (check !== recovery) return;
    if (!pages) use(data.enabled === true);
    if (check) {
      note(data.enabled === true ? "服务已响应。如需在线回答，请重新提问。" : notices.disabled);
      if (data.enabled === true) delayed = setTimeout(() => note(""), 7000);
    }
    attempt = 0;
  } catch {
    if (check !== recovery) return;
    if (check) {
      check.disabled = false;
      check.textContent = "仍无法连接，重新检测";
    }
    if (!pages || attempt < 5)
      delayed = setTimeout(probe, Math.min(60000, 2000 * 2 ** Math.min(5, attempt++)));
  } finally {
    checking = false;
    if (recovery && recovery !== check) delayed = setTimeout(probe, 3000);
  }
}
if (root && !root.querySelector(".xiaoxin-network")) {
  hint.className = "xiaoxin-network";
  hint.hidden = true;
  hint.setAttribute("role", "status");
  root.querySelector("[data-assistant-form]").after(hint);
  if (hosted) {
    use(true);
    const welcome = root.querySelector(".assistant-welcome p");
    if (welcome) {
      const privacy = document.createElement("small");
      privacy.textContent = "在线提问会发送问题、近期对话和电路信息。勾选源码共享后，改程序时也会发送编辑区内容。请先移除密码与密钥。";
      welcome.after(privacy);
    }
  } else if (!pages) {
    probe();
  }
  if (hosted || !pages) {
    addEventListener("online", probe);
    root.querySelector("[data-assistant-toggle]")?.addEventListener("click", probe);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) probe();
    });
  }
}
