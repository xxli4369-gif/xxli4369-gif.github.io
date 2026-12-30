import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomInt } from "node:crypto";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { createAccounts } from "../project-results/accounts.mjs";

const base = process.env.TEST_BASE || "http://127.0.0.1:8772";
const dataDir = process.env.AUTH_DATA_DIR;
assert.ok(dataDir, "Set AUTH_DATA_DIR to the isolated full-server data directory");
const browser = await chromium.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1240, height: 850 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(10000);
  const q = (s) => page.locator(s).first();
  const email = `member${randomInt(100000, 999999)}@example.com`;
  const password = "auth-ui-test-pass";
  const name = "芯创参赛者";
  const renamed = "升级后的名字";
  await page.goto(base + "/projects");
  await q("[data-login]").click();
  await q("#switch-auth").click();
  assert.equal(await q("#code-login").isVisible(), false, "local preview explains that verification codes are off");
  await q('#signin [name="name"]').fill(name);
  await q('#signin [name="identifier"]').fill(email);
  await q('#signin [name="password"]').fill(password);
  await q("#auth .submit").click();
  await q("#auth").waitFor({ state: "hidden" });
  assert.match(await q("[data-login]").innerText(), new RegExp(name));
  const who = await page.evaluate(async () => (await (await fetch("/api/account")).json()).user);
  assert.equal(who.name, name);
  assert.equal(who.email, email[0] + "***@" + email.split("@")[1]);
  assert.equal(who.phone, "");

  await q("[data-login]").click();
  await q(".signed").waitFor();
  assert.match(await q("#signed-note").innerText(), new RegExp(name));
  await q("#display-name").fill(renamed);
  await q("#profile-form button").click();
  await page.waitForFunction((wanted) => document.querySelector("[data-login]")?.textContent.includes(wanted), renamed);
  assert.match(await q("#signed-note").innerText(), new RegExp(renamed));
  await page.keyboard.press("Escape");
  await page.screenshot({ path: "work/qa-auth-named.png" });

  // Record usage through the same SQLite/WAL database as the running full server.
  const service = createAccounts({
    publicOrigin: null, env: { WORKBENCH_DATA_DIR: dataDir },
    send: () => {}, json: () => {}, checkOrigin: () => {},
  });
  try {
    service.recordUsage({ uid: who.id, kind: "assistant-chat", endpoint: "/api/assistant/chat", model: "deepseek-chat", status: "ok", inputTokens: 120, outputTokens: 30, totalTokens: 150, cachedTokens: 8, durationMs: 604 });
    service.recordUsage({ uid: who.id, kind: "assistant-chat", endpoint: "/api/assistant/chat", model: "deepseek-chat", status: "error", durationMs: 22, error: "timeout" });
  } finally { service.close(); }

  const opsContext = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const ops = await opsContext.newPage();
  ops.on("pageerror", (e) => errors.push(e.message));
  ops.setDefaultTimeout(10000);
  await ops.goto(base + "/admin");
  const secret = (await readFile(join(dataDir, "admin-local-key.txt"), "utf8")).trim();
  await ops.locator("form input").fill(secret);
  await ops.locator("form button").click();
  await ops.locator("#stats article").first().waitFor();
  const stats = await ops.locator("#stats").innerText();
  assert.match(stats, /API 调用/);
  assert.match(stats, /Token 消耗/);
  await ops.locator('[data-tab="usage"]').click();
  await ops.locator("tbody tr").first().waitFor();
  await ops.fill("#search", email);
  await ops.locator("#total").getByText("共 2 条", { exact: true }).waitFor();
  const usageText = await ops.locator("tbody").innerText();
  assert.match(usageText, new RegExp(renamed));
  assert.match(usageText, /小芯问答/);
  assert.match(usageText, /deepseek-chat/);
  assert.match(usageText, /150/);
  assert.match(usageText, /失败/);
  await ops.screenshot({ path: "work/qa-auth-admin-usage.png" });
  assert.deepEqual(errors, []);
  console.log("OK: email registration, editable display name, admin API/token dashboard and per-user usage search passed in a real browser");
} finally {
  await browser.close();
}
