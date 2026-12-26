import { createDeepSeekAssistant } from "./project-results/deepseek-assistant.mjs";

const site = "https://xxli4369-gif.github.io";
const encoder = new TextEncoder();
const counters = new Map();
let engine;
function withinLimit(bucket, ceiling) {
  const minute = Math.floor(Date.now() / 60000);
  const prev = counters.get(bucket);
  if (counters.size > 2000) for (const [k, v] of counters) if (v.minute !== minute) counters.delete(k);
  if (!prev && counters.size >= 3000) return false;
  const v = prev?.minute === minute ? prev : { minute, count: 0 };
  counters.set(bucket, v);
  return ++v.count <= ceiling;
}
async function sessionKey(secret) {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}
const stamp = (expires) => encoder.encode("xiaoxin-session-v1/" + expires);
async function issue(secret) {
  const expires = Date.now() + 7 * 86400000;
  const mac = await crypto.subtle.sign("HMAC", await sessionKey(secret), stamp(expires));
  return expires + "." + btoa(String.fromCharCode(...new Uint8Array(mac)));
}
async function valid(secret, token) {
  if (!/^\d{13}\.[a-zA-Z0-9+/]{43}=$/.test(token || "")) return false;
  const [expires, mac] = token.split(".");
  if (Number(expires) <= Date.now()) return false;
  return crypto.subtle.verify(
    "HMAC",
    await sessionKey(secret),
    Uint8Array.from(atob(mac), (c) => c.charCodeAt(0)),
    stamp(expires),
  );
}
async function payload(request) {
  const reader = request.body?.getReader();
  if (!reader) throw Error();
  const decoder = new TextDecoder();
  let bytes = 0,
    s = "";
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) break;
    bytes += chunk.value.length;
    if (bytes > 384 * 1024) {
      await reader.cancel();
      throw Error();
    }
    s += decoder.decode(chunk.value, { stream: true });
  }
  return JSON.parse(s + decoder.decode());
}
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname,
      origin = request.headers.get("origin");
    const headers = new Headers({
      "Cache-Control": "no-store",
      Vary: "Origin",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    });
    const reply = (value, status = 200) => Response.json(value, { status, headers });
    if (origin && origin !== site && origin !== new URL(request.url).origin)
      return reply({ error: "origin" }, 403);
    if (origin === site) headers.set("Access-Control-Allow-Origin", site);
    if (path === "/" && request.method === "GET") {
      headers.set("Content-Type", "text/html; charset=utf-8");
      headers.set(
        "Content-Security-Policy",
        "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'",
      );
      return new Response(
        `<!doctype html><html lang="zh-CN"><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>小芯 · 芯创工坊</title><style>body{font:1rem/1.8 system-ui;color:#182b48;margin:0;padding:10vw}main{max-width:34rem;margin:10vh auto}b{color:#1263c5}a{display:inline-block;margin-top:1rem;border-radius:1.8rem;color:white;background:#0768da;text-decoration:none;padding:.6rem 1.4rem}h1{font-size:2.25rem;line-height:1.3}</style><main><b>芯创工坊</b><h1>小芯团队问答</h1><p>打开创作工作台，点小芯头像，用团队码启用在线问答。小芯会结合画布上的器件、接线和开发环境回答问题。</p><p>只向信任的成员分享团队码。请勿在对话中输入密钥或个人信息。</p><a href="${site}/create/">进入创作工作台</a></main></html>`,
        { headers },
      );
    }
    if (!["/api/assistant/status", "/api/assistant/session", "/api/assistant/chat"].includes(path))
      return reply({ error: "missing" }, 404);
    if (request.method === "OPTIONS") {
      headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
      headers.set("Access-Control-Allow-Headers", "Content-Type, X-Xiaoxin-Session");
      headers.set("Access-Control-Max-Age", "3600");
      return new Response(null, { status: 204, headers });
    }
    const secret = env.TEAM_ACCESS;
    const ready = Boolean(secret?.length >= 20 && env.DEEPSEEK_API_KEY && env.DEEPSEEK_MODEL);
    if (request.method === "GET" && path.endsWith("/status")) return reply({ enabled: ready, team: true });
    if (!ready) return reply({ error: "disabled" }, 503);
    if (request.method !== "POST" || !/^application\/json(?:;|$)/i.test(request.headers.get("content-type") || ""))
      return reply({ error: "input" }, 400);
    const client = request.headers.get("cf-connecting-ip") || "shared";
    if (path.endsWith("/session")) {
      if (!withinLimit("join/" + client, 10)) return reply({ error: "busy" }, 429);
      const input = await payload(request).catch(() => null);
      if (!input || typeof input.code !== "string" || input.code !== secret) return reply({ error: "code" }, 403);
      return reply({ token: await issue(secret) });
    }
    if (!path.endsWith("/chat")) return reply({ error: "missing" }, 404);
    if (!(await valid(secret, request.headers.get("x-xiaoxin-session")))) return reply({ error: "session" }, 401);
    if (!withinLimit("team", 36)) return reply({ error: "busy" }, 429);
    const data = await payload(request).catch(() => null);
    if (!data) return reply({ error: "input" }, 400);
    engine ??= createDeepSeekAssistant({ apiKey: env.DEEPSEEK_API_KEY, model: env.DEEPSEEK_MODEL });
    try {
      return reply(await engine.ask(data, client));
    } catch (e) {
      return reply({ error: e.reason || { 400: "input", 429: "busy" }[e.status] || "upstream" }, e.status || 502);
    }
  },
};
