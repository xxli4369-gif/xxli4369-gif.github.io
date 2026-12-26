import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import service from "../team-assistant.mjs";

const origin = "https://xxli4369-gif.github.io";
const env = { DEEPSEEK_API_KEY: randomUUID(), DEEPSEEK_MODEL: "test" };
async function send(path, body, params = {}) {
  const method = body ? "POST" : params.method || "GET";
  const headers = {
    origin: params.origin ?? origin,
    "Content-Type": "application/json",
    "cf-connecting-ip": params.ip || "192.0.2.1",
  };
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
    assert.equal(JSON.parse(options.body).model, "test");
    assert.ok(!options.body.includes(env.DEEPSEEK_API_KEY));
    return Response.json({
      choices: [{ message: { content: JSON.stringify({ text: "测试通过", parts: [{ key: "esp", qty: 1 }] }) } }],
    });
  };
  assert.deepEqual(await (await send("status")).json(), { enabled: true });
  assert.equal((await send("session", { code: "old" })).status, 404);
  const cors = await send("chat", null, { method: "OPTIONS" });
  assert.equal(cors.status, 204);
  assert.equal(cors.headers.get("access-control-allow-origin"), origin);
  const body = { question: "我要让电机顺时针转速30rad/s", context: {} };
  for (const other of ["", "https://example.org"])
    assert.equal((await send("chat", body, { origin: other })).status, 403);
  assert.equal(calls, 0);
  for (let i = 0; i < 12; i++) {
    const answer = await (await send("chat", body)).json();
    assert.equal(answer.text, "测试通过");
    assert.ok(!JSON.stringify(answer).includes(env.DEEPSEEK_API_KEY));
  }
  assert.equal((await send("chat", body)).status, 429);
  assert.equal(calls, 12);
  assert.equal((await send("chat", body, { ip: "192.0.2.2" })).status, 200);
  console.log("OK: anonymous chat, allowed origins, session endpoint removed, key isolation and limits");
} finally {
  globalThis.fetch = upstream;
}
