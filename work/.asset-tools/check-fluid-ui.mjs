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
  await click(".we [data-play]");
  await click(".we [data-obj=w1]");
  const input=k=>q('.we-side [data-key="'+k+'"]');
  const set=async(k,v)=>{
    await input(k).fill(String(v));
    await input(k).blur();
  };
  await input("autoCapacity").check();
  await set("wallMM",10);
  await set("w",.12);await set("d",.07);await set("h",.31);
  await set("leak",0);
  assert.match(await q(".we-tank-preview").innerText(),/1\.5 L/);
  await input("usePipe").check();
  const preview=()=>q(".we-tank-preview > div:nth-child(3) strong").innerText().then(parseFloat);
  const wide=await preview();
  await set("pipeMM",6);
  const narrow=await preview();
  assert.ok(narrow>0&&narrow<wide);
  await click(".we [data-undo]");
  assert.equal(await preview(),wide);
  await set("deliveryRise",3);
  assert.equal(await preview(),0);
  assert.match(await q(".we-side").innerText(),/扬程不足/);
  await set("deliveryRise",0);
  await input("customCurve").check();
  await set("halfFlow",18);
  assert.ok(await preview()>wide);
  console.log("OK: geometry, undo, pressure cutoff, pump curve. 12 vs 6 mm L/min:",wide,narrow);
  await page.setViewportSize({width:390,height:844});
  await click(".we [data-props]");
  await q(".we-tank-preview").scrollIntoViewIfNeeded();
  assert.ok(await q(".we-side").evaluate(e=>e.clientWidth>0&&e.scrollWidth<=e.clientWidth+1));
  await click(".we [data-props]");
  await page.setViewportSize({width:1360,height:850});
  await page.locator(".we-tree [data-obj]").filter({hasText:"水位"}).first().click();
  await input("geometricProbe").check();
  await page.getByRole("button",{name:/安装到蓄水箱/}).click();
  if(await input("h").isDisabled())await page.getByRole("button",{name:/点击校准/}).click();
  await set("h",.1);
  for(const y of [.10,.16]){
    await set("y",y);
    await click(".we [data-play]");
    await page.waitForFunction(()=>/蓄水箱\s+0% · [\d.]+% · .*管损/.test(document.querySelector(".we-feedback")?.innerText||""));
    const readout=await q(".we-feedback").innerText();
    const level=+(readout.match(/蓄水箱\s+0% · ([\d.]+)%/)||[])[1];
    const expected=(y+.05-.01)/.30*100;
    assert.ok(level>=expected-.1&&level<expected+3,readout);
    console.log("OK: sketch switched the relay off at",level,"% with probe base",y,"m");
    await click(".we [data-play]");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
