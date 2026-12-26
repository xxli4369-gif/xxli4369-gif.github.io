import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 860 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(12000);
  const q = (s) => page.locator(s).first();
  const click = (s) => q(s).click();
  const num = (key, value) =>
    q('.we [data-key="' + key + '"]').evaluate((node, v) => {
      node.value = String(v);
      node.dispatchEvent(new Event("change", { bubbles: true }));
    }, value);
  const openAssembly = async () => {
    await page.getByRole("button", { name: /^装配与几何操作$/ }).click();
    await q(".cad-window").waitFor();
  };
  await page.goto((process.env.TEST_BASE || "http://127.0.0.1:8771") + "/create?stage=world");
  await q(".we-canvas canvas").waitFor();
  await click(".we [data-add]");
  await click('.we [data-kind="box"]');
  await click(".we [data-add]");
  await click('.we [data-kind="box"]');
  await num("w", 0.2);
  await num("h", 0.1);
  await num("d", 0.2);
  await openAssembly();
  assert.equal(await q('.cad-window select[aria-label="参照零件"]').inputValue(), "w1");
  await q('.cad-window select[aria-label="参照零件"]').selectOption("w1");
  await q('.cad-window select[aria-label="参数化配合类型"]').selectOption("face");
  await q('.cad-window select[aria-label="参照面"]').selectOption("y+");
  await q(".cad-window [data-mate-amount]").fill("0.01");
  await click(".cad-window [data-apply-mate]");
  await q(".cad-window").waitFor({ state: "hidden" });
  let side = await q(".we-side").innerText();
  assert.match(side, /参数化配合/);
  assert.match(side, /Y\+ 顶面贴合 · 间隙 10\.0 mm/);
  assert.equal(await q('.we [data-key="y"]').inputValue(), "0.61");

  await click(".we [data-obj=w1]");
  await num("h", 0.8);
  await click(".we [data-obj=w2]");
  assert.equal(await q('.we [data-key="y"]').inputValue(), "0.81", "reference resize must refresh the mated child");
  assert.match(await q(".we-side").innerText(), /Y\+ 顶面贴合/);

  await num("x", 0.2);
  assert.equal(await q('.we [data-key="x"]').inputValue(), "0.2");
  assert.doesNotMatch(await q(".we-side").innerText(), /参数化配合 ·/, "manual pose edit must release the mate");
  await click(".we [data-undo]");
  assert.match(await q(".we-side").innerText(), /参数化配合 ·/);
  assert.equal(await q('.we [data-key="x"]').inputValue(), "0");

  await click(".we [data-obj=w1]");
  await click(".we [data-delete]");
  assert.equal(await q(".we-tree button").count(), 1);
  await click(".we [data-obj=w2]");
  assert.doesNotMatch(await q(".we-side").innerText(), /参数化配合 ·/);
  assert.deepEqual(errors, []);
  console.log("OK: face mate applies, updates after reference resize, releases on move/undo and cleans up after parent deletion");
} finally {
  await browser.close();
}
