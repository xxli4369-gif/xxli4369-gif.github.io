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
  page.setDefaultTimeout(10000);
  const q = (s) => page.locator(s).first();
  await page.goto((process.env.TEST_BASE || "http://127.0.0.1:8771") + "/car?stage=world");
  await q(".we-canvas canvas").waitFor();
  await q(".we [data-env]").click();
  await q(".we [data-floor-preset]").selectOption("ice");
  await page.waitForFunction(() => document.querySelector('.we [data-key="floor"]')?.value === "0.04");
  assert.equal(await q(".we [data-floor-preset]").inputValue(), "ice");
  await q(".we [data-floor-preset]").selectOption("rubber");
  await page.waitForFunction(() => document.querySelector('.we [data-key="floor"]')?.value === "1");
  assert.equal(await q(".we [data-floor-preset]").inputValue(), "rubber");
  await q('.we [data-key="floor"]').evaluate((node) => {
    node.value = "0.3";
    node.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForFunction(() => document.querySelector(".we [data-floor-preset]")?.value === "");
  assert.deepEqual(errors, []);
  console.log("OK: ground material presets update friction, round-trip their selected preset and fall back to custom values");
} finally {
  await browser.close();
}
