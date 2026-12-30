import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = process.env.TEST_BASE || "http://127.0.0.1:8772";
const browser = await chromium.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  args: ["--disable-gpu"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1240, height: 850 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(10000);
  await page.route("**/api/account", async (route) => {
    if (route.request().method() === "GET")
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ user: null, mode: "sms+email", providers: { sms: true, email: true } }) });
    return route.continue();
  });
  await page.route("**/api/account/code", (route) =>
    route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true, channel: "email", expiresIn: 300 }) }),
  );
  const q = (s) => page.locator(s).first();
  await page.goto(base + "/projects");
  await q("[data-login]").click();
  assert.equal(await q("#code-login").isVisible(), true);
  assert.equal(await q("#verify").isVisible(), false);
  await q("#code-login").click();
  assert.equal(await q("#auth-title").innerText(), "验证码登录");
  assert.equal(await q("#pass-wrap").isVisible(), false);
  assert.equal(await q("#verify").isVisible(), true);
  await q("#code-login").click();
  assert.equal(await q("#auth-title").innerText(), "登录芯创工坊");
  await q("#switch-auth").click();
  assert.equal(await q("#name-label").isVisible(), true);
  assert.equal(await q("#verify").isVisible(), true);
  assert.match(await q("#verify-label").innerText(), /短信验证码/);
  await q('#signin [name="identifier"]').fill("creator@example.com");
  assert.match(await q("#verify-label").innerText(), /邮箱验证码/);
  await q("#send-code").click();
  await page.waitForFunction(() => /已向该邮箱发送验证码/.test(document.querySelector("#signin .error")?.textContent || ""));
  await page.waitForFunction(() => /秒/.test(document.querySelector("#send-code")?.textContent || ""));
  assert.equal(await q("#mode-note").innerText().then((s) => /邮箱 \/ 手机/.test(s)), true);
  assert.deepEqual(errors, []);
  console.log("OK: verification-aware login/register UI reveals code fields and code-login, switches email/SMS label and handles cooldown");
} finally {
  await browser.close();
}
