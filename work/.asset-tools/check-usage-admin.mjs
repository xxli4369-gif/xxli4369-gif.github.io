import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createAccounts } from "../project-results/accounts.mjs";

const dir = await mkdtemp(join(tmpdir(), "chip-usage-"));
const secret = "usage-admin-secret-0123456789abcdef";
const env = { WORKBENCH_DATA_DIR: dir, WORKBENCH_ADMIN_SECRET: secret };
const service = createAccounts({
  publicOrigin: null, env, send: (res, status, data) => Object.assign(res, { status, data }),
  json: (req) => req.data, checkOrigin: () => {},
});
const reply = () => ({ setHeader(k, v) { this.cookie = v; }, headers: {} });
async function account(op, data = {}, cookie = "") {
  const res = reply();
  await service.auth({ method: op ? "POST" : "GET", data, headers: { cookie, host: "127.0.0.1:8765" }, socket: { remoteAddress: "127.0.0.1" } }, res, op);
  return res;
}
async function admin(path, data, cookie = "") {
  const res = reply();
  try {
    await service.admin({
      method: data ? "POST" : "GET", data,
      headers: { cookie, host: "localhost:8765" }, socket: { remoteAddress: "127.0.0.1" },
    }, res, path, { shares: 0, assistant: true, providers: service.providers(), up: 10 });
  } catch (e) {
    if (!e.status) throw e;
    res.status = e.status; res.data = { error: e.publicMessage || e.message };
  }
  return res;
}
try {
  assert.equal((await admin("overview", undefined, "")).status, 401);
  assert.equal((await admin("login", { key: "wrong-secret-but-long-enough-to-check" })).status, 401);
  const login = await admin("login", { key: secret });
  assert.equal(login.status, 200);
  const cookie = login.cookie.split(";")[0];
  const first = await account("register", { identifier: "owner@example.com", name: "用量用户", password: "usage-test-password" });
  const second = await account("register", { identifier: "second@example.com", name: "另一位用户", password: "usage-test-password" });
  const uid = first.data.user.id, uid2 = second.data.user.id;
  service.recordUsage({ uid, kind: "assistant-chat", endpoint: "/api/assistant/chat", model: "deepseek-chat", status: "ok", inputTokens: 120, outputTokens: 30, totalTokens: 150, cachedTokens: 10, durationMs: 820 });
  service.recordUsage({ uid, kind: "assistant-chat", endpoint: "/api/assistant/chat", model: "deepseek-chat", status: "error", durationMs: 35, error: "timeout" });
  service.recordUsage({ uid: uid2, kind: "vision-analyze", endpoint: "/api/vision/analyze", model: "vision-test", status: "ok", inputTokens: 70, outputTokens: 20, totalTokens: 90, durationMs: 400 });
  service.recordUsage({ uid: null, kind: "assistant-chat", endpoint: "/api/assistant/chat", model: "deepseek-chat", status: "ok", inputTokens: 2, outputTokens: 3, totalTokens: 5 });

  const overview = await admin("overview", undefined, cookie);
  assert.equal(overview.status, 200);
  assert.equal(overview.data.apiCalls, 4);
  assert.equal(overview.data.apiErrors, 1);
  assert.equal(overview.data.apiTokens, 245);
  assert.equal(overview.data.apiInputTokens, 192);
  assert.equal(overview.data.apiOutputTokens, 53);
  assert.equal(overview.data.apiUsers, 2);
  assert.equal(overview.data.apiToday, 4);
  const list = await admin("list", { view: "usage", search: "", status: "", page: 1 }, cookie);
  assert.equal(list.data.total, 4);
  assert.equal(list.data.items[0].uid, null);
  assert.equal(list.data.items[0].display_name, null);
  assert.equal(list.data.items[0].total_tokens, 5);
  assert.ok(list.data.items[0].at > 0);
  const filtered = await admin("list", { view: "usage", search: "用量用户", status: "ok", page: 1 }, cookie);
  assert.equal(filtered.data.total, 1);
  assert.equal(filtered.data.items[0].display_name, "用量用户");
  assert.equal(filtered.data.items[0].input_tokens, 120);
  assert.equal(filtered.data.items[0].total_tokens, 150);
  assert.match(filtered.data.items[0].email, /\*\*\*@example\.com$/);
  assert.equal((await admin("list", { view: "usage", search: "second@example.com", status: "", page: 1 }, cookie)).data.total, 1);
  assert.equal((await admin("list", { view: "usage", search: "", status: "error", page: 1 }, cookie)).data.items[0].error, "timeout");
  const users = await admin("list", { view: "users", search: "owner@example.com", status: "", page: 1 }, cookie);
  assert.equal(users.data.total, 1);
  assert.equal(users.data.items[0].display_name, "用量用户");
  assert.equal(users.data.items[0].apiCalls, 2);
  assert.equal(users.data.items[0].apiTokens, 150);
  const exportRows = await admin("usage-export", {}, cookie);
  assert.equal(exportRows.status, 200);
  assert.equal(exportRows.data.length, 4);
  const exported = exportRows.data.find((r) => r.uid === uid);
  assert.match(exported.email || "", /^o\*\*\*@example\.com$/);
  assert.equal(exported.display_name, "用量用户");
  assert.equal((await admin("user", { id: uid, action: "reveal" }, cookie)).data.email, "owner@example.com");
  console.log("OK: admin overview, usage list filters/search, per-user call+token totals, masked export and audited contact reveal work");
} finally {
  service.close();
}
