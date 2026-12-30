import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const dir = await mkdtemp(join(tmpdir(), "chip-server-usage-"));
const secret = "server-usage-admin-secret-0123456789";
const bootstrap = [
  "const real=globalThis.fetch;",
  "globalThis.fetch=async(url,options)=>{",
  " if(String(url)==='https://api.deepseek.com/chat/completions')return Response.json({model:'deepseek-chat',usage:{prompt_tokens:77,completion_tokens:11,total_tokens:88,prompt_cache_hit_tokens:7},choices:[{message:{content:JSON.stringify({text:'模拟回答'})}}]});",
  " return real(url,options);",
  "};",
  "await import('./work/project-results/server.mjs');",
].join("\n");
const child = spawn(process.execPath, ["--input-type=module", "-e", bootstrap], {
  cwd: resolve("."), stdio: ["ignore", "pipe", "pipe"],
  env: {
    ...process.env, WORKBENCH_HOST: "127.0.0.1", WORKBENCH_PORT: "0", WORKBENCH_DATA_DIR: dir,
    WORKBENCH_ADMIN_SECRET: secret, DEEPSEEK_API_KEY: "server-usage-test-key", DEEPSEEK_MODEL: "deepseek-chat",
  },
});
let stdout = "", stderr = "";
child.stdout.on("data", (chunk) => { stdout += chunk; });
child.stderr.on("data", (chunk) => { stderr += chunk; });
try {
  const base = await new Promise((resolveUrl, reject) => {
    const timer = setTimeout(() => reject(new Error("server did not start: " + stderr)), 8000);
    const poll = () => {
      const match = stdout.match(/http:\/\/127\.0\.0\.1:\d+/);
      if (match) { clearTimeout(timer); resolveUrl(match[0]); }
      else setTimeout(poll, 20);
    };
    poll();
  });
  const account = await fetch(base + "/api/account/register", {
    method: "POST", headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ identifier: "server-usage@example.com", name: "集成测试用户", password: "server-usage-pass" }),
  });
  assert.equal(account.status, 200);
  const sid = account.headers.getSetCookie()[0].split(";")[0];
  const answer = await fetch(base + "/api/assistant/chat", {
    method: "POST",
    headers: { "content-type": "application/json", origin: base, cookie: sid },
    body: JSON.stringify({ question: "检查这个电路", context: { parts: [], wires: [] } }),
  });
  assert.equal(answer.status, 200);
  assert.equal((await answer.json()).text, "模拟回答");
  const admin = await fetch(base + "/api/admin/login", {
    method: "POST", headers: { "content-type": "application/json", origin: base },
    body: JSON.stringify({ key: secret }),
  });
  assert.equal(admin.status, 200);
  const ops = admin.headers.getSetCookie()[0].split(";")[0];
  const overview = await (await fetch(base + "/api/admin/overview", { headers: { cookie: ops } })).json();
  assert.equal(overview.apiCalls, 1);
  assert.equal(overview.apiTokens, 88);
  assert.equal(overview.apiInputTokens, 77);
  assert.equal(overview.apiOutputTokens, 11);
  assert.equal(overview.apiUsers, 1);
  assert.equal(overview.apiErrors, 0);
  const list = await (await fetch(base + "/api/admin/list", {
    method: "POST", headers: { "content-type": "application/json", origin: base, cookie: ops },
    body: JSON.stringify({ view: "usage", search: "server-usage@example.com", status: "", page: 1 }),
  })).json();
  assert.equal(list.total, 1);
  assert.equal(list.items[0].display_name, "集成测试用户");
  assert.equal(list.items[0].total_tokens, 88);
  assert.equal(list.items[0].cached_tokens, 7);
  assert.equal(list.items[0].status, "ok");
  console.log("OK: real HTTP account registration → assistant call → SQLite usage → admin overview/list integration passed");
} finally {
  child.kill();
}
