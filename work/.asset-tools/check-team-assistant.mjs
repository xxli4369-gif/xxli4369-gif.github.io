import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import service from "../team-assistant.mjs";

const secret = randomUUID(),
  origin = "https://xxli4369-gif.github.io";
const env = { TEAM_ACCESS: secret, DEEPSEEK_API_KEY: randomUUID(), DEEPSEEK_MODEL: "test" };
async function send(path, body, params = {}) {
  const method = body ? "POST" : params.method || "GET";
  const headers = { origin: params.origin || origin, "Content-Type": "application/json" };
  if (params.token) headers["X-Xiaoxin-Session"] = params.token;
  return service.fetch(
    new Request("https://service.test/api/assistant/" + path, {
      method,
      headers,
      body: body && JSON.stringify(body),
    }),
    env,
  );
}
const upstream = globalThis.fetch;
try {
  let calls = 0;
  globalThis.fetch = async (url, options) => {
    calls++;
    assert.equal(url, "https://api.deepseek.com/chat/completions");
    assert.equal(options.headers.Authorization, "Bearer " + env.DEEPSEEK_API_KEY);
    const payload = JSON.parse(options.body);
    assert.equal(payload.model, "test");
    assert.ok(!options.body.includes(secret));
    assert.ok(!options.body.includes(env.DEEPSEEK_API_KEY));
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ text: "测试通过", parts: [{ key: "esp", qty: 1 }] }) } }],
    });
  };
  assert.equal((await send("status", null, { origin: "https://example.org" })).status, 403);
  const cors = await send("chat", null, { method: "OPTIONS" });
  assert.equal(cors.status, 204);
  assert.equal(cors.headers.get("access-control-allow-origin"), origin);
  const body = { question: "ESP32 怎么用？", context: {} };
  assert.equal((await send("chat", body)).status, 401);
  assert.equal((await send("session", { code: "wrong" })).status, 403);
  const { token } = await (await send("session", { code: secret })).json();
  assert.ok(token && !token.includes(secret));
  assert.equal((await send("chat", body, { token: "0" + token })).status, 401);
  assert.equal(calls, 0);
  const answer = await (await send("chat", body, { token })).json();
  assert.equal(answer.text, "测试通过");
  assert.equal(calls, 1);
  env.TEAM_ACCESS = randomUUID();
  assert.equal((await send("chat", body, { token })).status, 401);
  assert.equal(calls, 1);
  console.log("OK: restricted origins, team login, expiring session, key isolation and access revocation");
} finally {
  globalThis.fetch = upstream;
}
