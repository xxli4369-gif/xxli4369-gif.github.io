import assert from "node:assert/strict";
import { createDeepSeekAssistant } from "../project-results/deepseek-assistant.mjs";

const calls = [];
const engine = createDeepSeekAssistant({
  apiKey: "test-key-not-real", model: "deepseek-chat",
  request: async () => {
    calls.push(1);
    return Response.json({
      model: "deepseek-chat-cache",
      usage: { prompt_tokens: 321, completion_tokens: 45, total_tokens: 366, prompt_cache_hit_tokens: 100 },
      choices: [{ message: { content: JSON.stringify({ text: "接线检查完成" }) } }],
    });
  },
});
let telemetry = null, callbacks = 0;
const answer = await engine.ask({ question: "检查一下接线", context: {} }, "tester", (value) => { callbacks++; telemetry = value; });
assert.equal(answer.text, "接线检查完成");
assert.equal(calls.length, 1);
assert.equal(callbacks, 1);
assert.deepEqual(telemetry, { status: "ok", model: "deepseek-chat-cache", inputTokens: 321, outputTokens: 45, totalTokens: 366, cachedTokens: 100 });

const failing = createDeepSeekAssistant({
  apiKey: "test-key-not-real", model: "deepseek-chat",
  request: async () => Response.json({ error: { message: "rate limited" } }, { status: 429 }),
});
let failure = null;
await assert.rejects(failing.ask({ question: "检查", context: {} }, "tester", (value) => { failure = value; }), { reason: "busy" });
assert.deepEqual(failure, { status: "error", model: "deepseek-chat", error: "busy" });

let invalidCalled = false;
await assert.rejects(engine.ask({ question: "", context: {} }, "tester", () => { invalidCalled = true; }), { status: 400 });
assert.equal(invalidCalled, false, "invalid requests rejected before the provider call must not create usage");
let parseFailure = null;
const malformed = createDeepSeekAssistant({
  apiKey: "test-key-not-real", model: "deepseek-chat",
  request: async () => Response.json({ model: "deepseek-chat", usage: { prompt_tokens: 5, completion_tokens: 2, total_tokens: 7 }, choices: [{ message: { content: "not json" } }] }),
});
await assert.rejects(malformed.ask({ question: "帮我", context: {} }, "tester", (value) => { parseFailure = value; }));
assert.equal(parseFailure.status, "ok");
assert.equal(parseFailure.totalTokens, 7);
console.log("OK: provider token usage is reported once for billing even on malformed output; upstream errors are marked; pre-provider validation is not billed");
