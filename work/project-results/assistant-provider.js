// Only the service holds the model key. A new browser can ask immediately.
const root = document.getElementById("studio-workbench");
const pages = document.documentElement.hasAttribute("data-pages");
const hosted = pages && location.origin === "https://xxli4369-gif.github.io";
const api = (hosted ? "https://xinchuang-xiaoxin-4369.xxli4369.chatgpt.site" : "") + "/api/assistant/";
let lastFailure = "",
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
  input: "请精简问题或项目后重试。",
  busy: "当前请求较多，请稍等一分钟再试。",
  balance: "模型服务余额不足，请联系团队负责人。",
  provider_auth: "服务端密钥已失效，请联系团队负责人。",
  provider_denied: "模型服务拒绝了请求，请联系团队负责人。",
  upstream: "模型暂时没有返回有效回答，请稍后重试。",
  timeout: "回答超时，请缩短问题后重试。",
  network: "网络连接中断，请检查网络后重试。",
};
function note(message) {
  lastFailure = message;
  hint.textContent = message;
  hint.hidden = !message;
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
      Object.hasOwn(notices, data?.error) ? data.error : response.status === 429 ? "busy" : "upstream",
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
    note(notices[e.message] || notices.upstream);
    // Never replay a paid request automatically. Only re-check service reachability.
    if (!pages) probe();
    throw e;
  }
}
export async function askOnline(payload) {
  if (!hosted) throw new Error("此站点未配置在线问答。");
  try {
    return await askDeepSeek(payload);
  } catch {
    throw new Error(lastFailure);
  }
}
async function probe() {
  if (!root || pages || checking) return;
  clearTimeout(delayed);
  checking = true;
  try {
    const data = await query("status");
    use(data.enabled === true);
    attempt = 0;
  } catch {
    delayed = setTimeout(probe, Math.min(60000, 2000 * 2 ** Math.min(5, attempt++)));
  } finally {
    checking = false;
  }
}
if (root) {
  hint.className = "xiaoxin-network";
  hint.hidden = true;
  hint.setAttribute("role", "status");
  root.querySelector("[data-assistant-form]").after(hint);
  if (hosted) {
    use(true);
    const welcome = root.querySelector(".assistant-welcome p");
    if (welcome) {
      const privacy = document.createElement("small");
      privacy.textContent = "在线提问会将问题、近期对话和相关电路信息发给 DeepSeek。请勿输入密钥。";
      welcome.after(privacy);
    }
  } else if (!pages) {
    probe();
    addEventListener("online", probe);
    root.querySelector("[data-assistant-toggle]")?.addEventListener("click", probe);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) probe();
    });
  }
}
