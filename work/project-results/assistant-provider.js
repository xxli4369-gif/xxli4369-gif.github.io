// The browser never receives a model-provider key. Team codes are exchanged once for expiring sessions.
const root = document.getElementById("studio-workbench");
const pages = document.documentElement.hasAttribute("data-pages");
const hosted = pages && location.origin === "https://xxli4369-gif.github.io";
const api = (hosted ? "https://xinchuang-xiaoxin-4369.xxli4369.chatgpt.site" : "") + "/api/assistant/";
const slot = "xiaoxin.team.session.v1";
let token = "",
  lastFailure = "",
  checking,
  delayed,
  attempt = 0;
const control = document.createElement("button");
const hint = document.createElement("p");
function restore() {
  if (!hosted) return;
  try {
    token = localStorage.getItem(slot) || sessionStorage.getItem(slot) || "";
  } catch {}
  if (token && !(Number(token.split(".")[0]) > Date.now())) clear();
}
function clear() {
  token = "";
  try {
    localStorage.removeItem(slot);
    sessionStorage.removeItem(slot);
  } catch {}
}
restore();
const notices = {
  code: "团队码不正确，请确认后再试。",
  session: "团队登录已过期，请重新输入团队码。",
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
async function query(path, body, session) {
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
  if (session) options.headers["X-Xiaoxin-Session"] = session;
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
export function teamReady() {
  return hosted && Number(token.split(".")[0]) > Date.now();
}
function use(enabled) {
  if (!root) return;
  control.textContent = enabled ? "团队设置" : "团队码登录";
  root.dispatchEvent(new CustomEvent("workbench-assistant-provider", { detail: enabled ? askDeepSeek : null }));
}
async function askDeepSeek(payload) {
  note("");
  try {
    const answer = await query("chat", payload, token);
    if (typeof answer.text !== "string" || !answer.text.trim()) throw new Error("upstream");
    return answer;
  } catch (e) {
    if (e.message === "session") {
      clear();
      use(false);
    }
    note(notices[e.message] || notices.upstream);
    // Never replay a paid request automatically. Only re-check service reachability.
    if (!pages) probe();
    throw e;
  }
}
export async function askTeam(payload) {
  if (!teamReady()) throw new Error("请在工作台打开小芯，用团队码登录。");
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
function setupLogin() {
  control.type = "button";
  control.className = "xiaoxin-team";
  control.dataset.teamLogin = "";
  root.querySelector(".assistant-close").before(control);
  const dialog = document.createElement("dialog");
  dialog.className = "xiaoxin-join";
  dialog.setAttribute("aria-labelledby", "xiaoxin-access-title");
  dialog.innerHTML = `<form>
  <h2 id="xiaoxin-access-title">小芯团队问答</h2>
  <p>在线提问会把问题、最近对话与项目的器件、接线和开发环境发送给 DeepSeek。请勿输入密钥或个人信息。</p>
  <div data-auth>
    <label>团队码<input type="password" maxlength="64" placeholder="输入负责人分享的团队码" data-team-code autocomplete="off" spellcheck="false" required></label>
    <label class="remember"><input type="checkbox" data-team-remember> 在这台私人设备上记住 7 天</label>
  </div>
  <p data-until></p><p role="alert" hidden></p>
  <footer><button type="button" data-dismiss>关闭</button><button type="submit" data-confirm>启用在线问答</button></footer>
 </form>`;
  document.body.append(dialog);
  const find = (s) => dialog.querySelector(s);
  const input = find("[data-team-code]"),
    submit = find("[data-confirm]"),
    err = find('[role="alert"]');
  const update = () => {
    const ok = teamReady();
    use(ok);
    find("[data-auth]").hidden = ok;
    input.disabled = ok;
    find("[data-until]").textContent = ok
      ? "此设备授权至 " +
        new Date(Number(token.split(".")[0])).toLocaleString("zh-CN") +
        "。退出后仍可使用本地指引。"
      : "";
    submit.textContent = ok ? "退出团队问答" : "启用在线问答";
  };
  control.onclick = () => {
    if (submit.disabled) return;
    err.hidden = true;
    update();
    dialog.showModal();
    if (!input.disabled) input.focus();
  };
  dialog.onclose = () => {
    input.value = "";
  };
  find("[data-dismiss]").onclick = () => dialog.close();
  find("form").onsubmit = async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    if (input.disabled) {
      clear();
      use(false);
      note("");
      dialog.close();
      return;
    }
    const code = input.value.trim();
    input.value = "";
    if (!code || code.startsWith("sk-")) {
      err.textContent = "这里只接受团队码，请勿填写 API 密钥。";
      err.hidden = false;
      return;
    }
    submit.disabled = true;
    err.hidden = true;
    submit.textContent = "正在验证…";
    try {
      const data = await query("session", { code });
      if (!dialog.open) return;
      if (!data.token || !Number.isFinite(Number(data.token.split(".")[0]))) throw new Error("upstream");
      clear();
      token = data.token;
      try {
        (find("[data-team-remember]").checked ? localStorage : sessionStorage).setItem(slot, token);
      } catch {}
      use(true);
      note("");
      dialog.close();
      root.querySelector("[data-assistant-question]")?.focus();
    } catch (e) {
      err.textContent = notices[e.message] || notices.network;
      err.hidden = false;
      input.focus();
    } finally {
      submit.disabled = false;
      submit.textContent = "启用在线问答";
    }
  };
  use(teamReady());
}
if (hosted) {
  addEventListener("storage", (e) => {
    if (e.key === slot) {
      restore();
      use(teamReady());
    }
  });
  addEventListener("pageshow", () => {
    restore();
    use(teamReady());
  });
}
if (root) {
  hint.className = "xiaoxin-network";
  hint.hidden = true;
  hint.setAttribute("role", "status");
  root.querySelector("[data-assistant-form]").after(hint);
  if (hosted) setupLogin();
  else if (!pages) {
    probe();
    addEventListener("online", probe);
    root.querySelector("[data-assistant-toggle]")?.addEventListener("click", probe);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) probe();
    });
  }
}
