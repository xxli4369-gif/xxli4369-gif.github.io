import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 900 } });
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
  const setMate = async (type) => q('.cad-window select[aria-label="参数化配合类型"]').selectOption(type);
  const applyMate = async () => {
    await click(".cad-window [data-apply-mate]");
    await q(".cad-window").waitFor({ state: "hidden" });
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

  // 1) distance mate on the top face: gap only, orientation stays authored.
  await openAssembly();
  await q('.cad-window select[aria-label="参照零件"]').selectOption("w1");
  await setMate("distance");
  await q('.cad-window select[aria-label="参照面"]').selectOption("y+");
  await q(".cad-window [data-mate-amount]").fill("0.05");
  await applyMate();
  let side = await q(".we-side").innerText();
  assert.match(side, /Y\+ 顶面距离 · 面间距 50\.0 mm/);
  assert.match(side, /剩余自由度 3 \/ 6/);
  assert.equal(await q('.we [data-key="y"]').inputValue(), "0.65");
  assert.equal(await q('.we [data-key="x"]').inputValue(), "0");

  // 2) stack an angle mate about X on the same part (the "绕 X" field is bank).
  await openAssembly();
  let list = await q(".cad-window [data-mate-list]").innerText();
  assert.match(list, /1\. Y\+ 顶面距离 · 面间距 50\.0 mm/);
  await setMate("angle");
  await q('.cad-window select[aria-label="参照轴"]').selectOption("x");
  await q(".cad-window [data-mate-amount]").fill("15");
  await applyMate();
  side = await q(".we-side").innerText();
  assert.match(side, /绕 X 轴角度 · 15\.0°/);
  assert.match(side, /剩余自由度 2 \/ 6/);
  assert.equal(await q('.we [data-key="bank"]').inputValue(), "15");

  // 3) reference resize re-solves both mates.
  await click(".we [data-obj=w1]");
  await num("h", 0.8);
  await click(".we [data-obj=w2]");
  assert.equal(await q('.we [data-key="y"]').inputValue(), "0.85");
  assert.equal(await q('.we [data-key="bank"]').inputValue(), "15");
  assert.match(await q(".we-side").innerText(), /剩余自由度 2 \/ 6/);

  // 4) an inconsistent centre mate is flagged as a conflict and ignored.
  await openAssembly();
  await setMate("center");
  await q('.cad-window select[aria-label="参照轴"]').selectOption("x");
  await q(".cad-window [data-mate-amount]").fill("0.3");
  await applyMate();
  side = await q(".we-side").innerText();
  assert.match(side, /冲突/);
  assert.match(side, /剩余自由度 2 \/ 6/);
  assert.equal(await q('.we [data-key="x"]').inputValue(), "0");

  // 5) the dialog lists all constraints with per-mate removal buttons.
  await openAssembly();
  list = await q(".cad-window [data-mate-list]").innerText();
  assert.match(list, /配合列表|1\. Y\+|1\. /);
  assert.match(list, /2\. 绕 X 轴角度/);
  assert.match(list, /中心对齐/);
  assert.match(list, /配合冲突/);
  await setMate("distance");
  await q('.cad-window select[aria-label="参照面"]').selectOption("y+");
  await q(".cad-window [data-mate-amount]").fill("0.05");
  await applyMate();
  side = await q(".we-side").innerText();
  assert.match(side, /过约束/);
  assert.match(side, /冲突/);

  // 6) removing the conflicting constraint clears only that warning.
  await openAssembly();
  await click('.cad-window [data-remove-mate="2"]');
  list = await q(".cad-window [data-mate-list]").innerText();
  assert.doesNotMatch(list, /中心对齐/);
  assert.match(list, /3\. Y\+ 顶面距离/);
  assert.match(await q(".cad-window").innerText(), /配合列表 · 3 \/ 8/);
  await page.keyboard.press("Escape");
  await q(".cad-window").waitFor({ state: "hidden" });
  side = await q(".we-side").innerText();
  assert.doesNotMatch(side, /冲突/);
  assert.match(side, /过约束/);

  // 7) manual pose edits release the whole stack, undo brings it back.
  await num("z", 0.4);
  assert.equal(await q('.we [data-key="z"]').inputValue(), "0.4");
  assert.doesNotMatch(await q(".we-side").innerText(), /参数化配合 ·/);
  await click(".we [data-undo]");
  side = await q(".we-side").innerText();
  assert.match(side, /参数化配合 ·/);
  assert.match(side, /剩余自由度 2 \/ 6/);
  assert.equal(await q('.we [data-key="z"]').inputValue(), "0");

  // 8) remove the angle + duplicate from the list, then stack a coaxial mate.
  await openAssembly();
  await click('.cad-window [data-remove-mate="2"]');
  await click('.cad-window [data-remove-mate="1"]');
  list = await q(".cad-window [data-mate-list]").innerText();
  assert.match(list, /1\. Y\+ 顶面距离/);
  assert.doesNotMatch(list, /绕 X 轴角度/);
  await setMate("coaxial");
  await q('.cad-window select[aria-label="参照轴"]').selectOption("y");
  await applyMate();
  side = await q(".we-side").innerText();
  assert.match(side, /Y 轴同轴 · 轴线重合（可滑移、可自转）/);
  assert.match(side, /剩余自由度 1 \/ 6/);
  assert.equal(await q('.we [data-key="bank"]').inputValue(), "0");
  assert.equal(await q('.we [data-key="z"]').inputValue(), "0");

  assert.deepEqual(errors, []);
  console.log(
    "OK: distance + angle + coaxial stack, resize re-solve, conflict/over-constraint warnings, list removal and undo all pass in Edge",
  );
} finally {
  await browser.close();
}
