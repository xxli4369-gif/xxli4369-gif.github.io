import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 850 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(12000);
  const q = (s) => page.locator(s).first();
  const click = (s) => q(s).click();
  await page.goto((process.env.TEST_BASE || "http://127.0.0.1:8771") + "/create?example=relay&stage=world");
  await q(".we-canvas canvas").waitFor();
  await click(".we [data-obj=w1]");
  const side = await q(".we-side").innerText();
  assert.match(side, /容量 L/);
  assert.match(side, /满占空比流量 L\/min/);
  assert.match(side, /最大扬程 m/);
  assert.match(side, /满液位泄漏 L\/min/);
  assert.equal(await q('.we [data-key="capacity"]').inputValue(), "1.5");
  assert.equal(await q('.we [data-key="flow"]').inputValue(), "24");
  await click(".we [data-play]");
  await page.waitForFunction(() => /L \/ 1\.50 L/.test(document.querySelector(".we-feedback")?.innerText || ""));
  await page.waitForFunction(() => {
    const text = document.querySelector(".we-feedback")?.innerText || "";
    return +(text.match(/蓄水箱\s+100% · ([\d.]+)%/) || [])[1] > 35.5;
  });
  const text = await q(".we-feedback").innerText();
  const match = text.match(/蓄水箱\s+100% · ([\d.]+)% · ([\d.]+) L \/ 1\.50 L/);
  assert.ok(match, text);
  assert.ok(+match[1] > 35.5 && +match[1] <= 100, text);
  assert.ok(+match[2] > 0.53 && +match[2] <= 1.5, text);
  console.log("OK: relay example shows volume, capacity, head and live litre readout in browser");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
