import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright-core";

const browser = await chromium.launch({
  executablePath: "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 860 }, acceptDownloads: true });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(10000);
  const q = (s) => page.locator(s).first();
  const click = async (s) => q(s).click();
  const num = async (key, value) =>
    q('.we [data-key="' + key + '"]').evaluate((node, v) => {
      node.value = String(v);
      node.dispatchEvent(new Event("change", { bubbles: true }));
    }, value);
  const openMesh = async () => {
    await click(".we [data-mesh]");
    await q(".cad-content").waitFor();
  };
  await page.goto((process.env.TEST_BASE || "http://127.0.0.1:8771") + "/create?stage=world");
  await q(".we-canvas canvas").waitFor();
  await openMesh();
  assert.match(await q(".cad-window").innerText(), /尺寸驱动实体库/);
  await page.getByRole("button", { name: "圆角盒", exact: true }).click();
  await q(".we-tree button").waitFor();
  assert.equal(await q(".we-tree button").count(), 1);
  assert.equal(await q("[data-feature-radius]").isVisible(), true);

  await num("w", 0.24);
  await num("h", 0.14);
  await num("d", 0.2);
  await q("[data-feature-radius]").evaluate((node) => {
    node.value = "0.03";
    node.dispatchEvent(new Event("change", { bubbles: true }));
  });
  await page.waitForFunction(() => document.querySelector(".we [data-key=d]")?.value === "0.2");
  assert.match(await q(".we-side").innerText(), /圆角半径/);
  const areaBefore = await q(".we-side").innerText();

  await q(".we select[aria-label='材料预设']").selectOption("wood");
  await page.waitForFunction(() => /松木/.test(document.querySelector(".we-side")?.innerText || ""));
  assert.match(await q(".we-side").innerText(), /估算质量/);
  assert.ok((await q(".we-side").innerText()).includes("松木"));
  const [stlDownload] = await Promise.all([page.waitForEvent("download"), click(".we [data-export-stl]")]);
  assert.match(stlDownload.suggestedFilename(), /\.stl$/);
  const stlBuffer = await readFile(await stlDownload.path());
  assert.equal(stlBuffer.subarray(0, 6).toString(), "Xinchu");
  assert.ok(stlBuffer.length > 84 && stlBuffer.readUInt32LE(80) > 0);

  await openMesh();
  const trisBefore = +(areaBefore.match(/([\d,]+) 个三角面/) || [])[1]?.replaceAll(",", "") || 0;
  await click("[data-cad-tool=hole]");
  await q("[data-cad-tool-dialog=hole]").waitFor();
  await q("[data-cad-field=diameter]").fill("0.008");
  await q("[data-cad-field=depth]").fill("0.05");
  await q("[data-cad-field=x]").fill("0.04");
  await q("[data-cad-field=z]").fill("0.02");
  await page.getByRole("button", { name: "应用钻孔", exact: true }).click();
  await page.waitForFunction(() => /已应用钻孔特征/.test(document.querySelector(".we [data-message]")?.textContent || ""));
  const trisAfter = +(await q(".we-side").innerText()).match(/([\d,]+) 个三角面/)[1].replaceAll(",", "");
  assert.ok(trisAfter > trisBefore, `${trisAfter} should exceed ${trisBefore}`);
  assert.equal(await q("[data-feature-radius]").count(), 0, "derived feature must not expose the old base radius edit");

  await openMesh();
  await click("[data-cad-tool=slot]");
  await q("[data-cad-tool-dialog=slot]").waitFor();
  await q("[data-cad-field=width]").fill("0.05");
  await q("[data-cad-field=length]").fill("0.04");
  await q("[data-cad-field=depth]").fill("0.03");
  await q("[data-cad-field=x]").fill("-0.05");
  await q("[data-cad-field=z]").fill("0");
  await page.getByRole("button", { name: "应用矩形槽", exact: true }).click();
  await page.waitForFunction(() => /已应用矩形槽特征/.test(document.querySelector(".we [data-message]")?.textContent || ""));

  // A second, independent block tests shell creation and interference review.
  await click(".we [data-add]");
  await click('.we [data-kind="box"]');
  await num("w", 0.24);
  await num("h", 0.14);
  await num("d", 0.2);
  await num("x", 0.04);
  await num("z", 0);
  await openMesh();
  assert.equal(await q("[data-cad-tool=shell]").isVisible(), true);
  await click("[data-cad-tool=shell]");
  await q("[data-cad-tool-dialog=shell]").waitFor();
  await q("[data-cad-field=wall]").fill("0.008");
  await page.getByRole("button", { name: "应用抽壳", exact: true }).click();
  await page.waitForFunction(() => /已应用抽壳特征/.test(document.querySelector(".we [data-message]")?.textContent || ""));

  await click(".we [data-review]");
  await q("[data-design-review]").waitFor();
  const reviewText = await q("[data-design-review]").innerText();
  assert.match(reviewText, /设计检查/);
  assert.match(reviewText, /静态干涉检查 · [1-9]/);
  assert.match(reviewText, /重叠/);
  assert.match(reviewText, /总成包围尺寸/);
  assert.match(reviewText, /质心投影/);
  assert.match(reviewText, /支撑多边形/);
  assert.match(reviewText, /材料分组/);
  assert.match(reviewText, /导出设计检查 CSV/);
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    click("[data-export-review]"),
  ]);
  const path = await download.path();
  const csv = await readFile(path, "utf8");
  assert.match(csv, /"名称","编号","类型","材料"/);
  assert.match(csv, /疑似静态干涉/);
  assert.match(csv, /总成包围尺寸_mm/);
  assert.match(csv, /质心投影在支撑多边形内/);
  assert.match(csv, /材料分组/);
  await page.screenshot({ path: "work/qa-cad-review.png" });
  await click(".cad-head button");
  assert.deepEqual(errors, []);
  console.log("OK: rounded feature edit, materials/mass, hole, slot, shell, design review and CSV download");
} finally {
  await browser.close();
}
