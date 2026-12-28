import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base=process.env.TEST_BASE||"http://127.0.0.1:8789";
const browser=await chromium.launch({
  executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  args:["--disable-gpu"],...(process.env.TEST_PROXY?{proxy:{server:process.env.TEST_PROXY}}:{})
});
try {
  const p=await browser.newPage({viewport:{width:1440,height:960}});
  const q=s=>p.locator(s),errors=[],chat=[];
  p.setDefaultTimeout(base.includes("github.io")?45000:7500);
  p.on("pageerror",e=>errors.push(e.message));
  let reachable=true,probes=0;
  const headers={"Access-Control-Allow-Origin":"*"};
  await p.route("**/api/assistant/status",r=>{
    probes++;
    return reachable?r.fulfill({headers,json:{enabled:true}}):r.abort();
  });
  await p.route("**/api/assistant/chat",r=>{
    chat.push(r.request().postDataJSON());
    return reachable?r.fulfill({headers,json:{text:"模拟在线回答"}}):r.abort();
  });
  const load=async example=>{
    await p.goto(base+"/create"+(base.includes("github.io")?"/":"")+"?example="+example,{waitUntil:"domcontentloaded"});
    await q("[data-assistant-toggle]").click();
  };
  const input=q("[data-assistant-question]"),send=q("[data-assistant-send]");
  const sketch=q("[data-sketch]"),start=q("[data-start]");
  const ask=async question=>{
    if(!await input.isVisible())await q("[data-assistant-toggle]").click();
    await input.fill(question);
    await send.click();
    await q("[data-assistant-send]:enabled").waitFor({state:"attached"});
    return q("[data-assistant-messages] [data-role=assistant]").last();
  };
  const steps=async()=>parseInt(await q(".nema17 .device-output").textContent());
  const checkFace=async()=>{
    await q(".pixels svg circle").first().waitFor({state:"attached"});
    assert.equal(await q(".pixels circle").count(),2);
    assert.equal(await q(".pixels rect").count(),2);
    assert.equal(await q(".pixels line").count(),12);
    assert.equal(await q(".pixels line").first().getAttribute("y2"),"34");
  };
  await load("ranging");
  const original=await sketch.inputValue(),question="如何让距离小于 200 mm 时显示笑脸？";
  reachable=false;
  const before=probes;
  const offline=await ask(question);
  assert.match(await offline.innerText(),/重新提问/);
  await offline.locator(".assistant-retry").click();
  assert.equal(await input.inputValue(),question);
  assert.equal(chat.length,1);
  await p.waitForFunction(()=>document.querySelector(".xiaoxin-network button")?.textContent.includes("仍无法连接"));
  assert.ok(probes>before);
  const answer=await ask("我要屏幕上能出现一个笑脸");
  assert.match(await answer.innerText(),/保留测距和电机控制/);
  assert.doesNotMatch(await answer.innerText(),/预检未通过|无法完整仿真/);
  assert.equal(await sketch.inputValue(),original);
  await answer.locator("[data-assistant-insert]").click();
  assert.match(await sketch.inputValue(),/rangingTest/);
  await start.click();
  await checkFace();
  const distance=async mm=>p.waitForFunction(x=>document.querySelector(".pixels")?.textContent===x,mm+" mm");
  await distance(420);
  await q("[data-io=distance]").fill("150");await distance(150);
  const stopped=await steps();
  await p.waitForTimeout(280);assert.equal(await steps(),stopped);
  await q("[data-io=distance]").fill("620");await distance(620);
  await p.waitForTimeout(280);assert.ok(await steps()>stopped);
  await start.click();
  assert.match(await (await ask("换成哭脸")).innerText(),/保留测距和电机控制/);
  reachable=true;
  await p.evaluate(()=>window.dispatchEvent(new Event("online")));
  await p.waitForFunction(()=>document.querySelector(".xiaoxin-network")?.textContent.includes("服务已响应"));
  assert.equal(chat.length,1);
  assert.match(await (await ask(question)).innerText(),/模拟在线回答/);
  assert.equal(chat.length,2);
  assert.ok(!JSON.stringify(chat[1].history).includes("在线服务暂时不可用"));
  assert.ok(await q(".xiaoxin-network").isHidden());
  console.log("OK: connection checks without message replay, local face, distance, stop/resume and reconnection");
  await load("smile");
  const source=await sketch.inputValue();
  await sketch.fill(source.replace("screen.begin(SSD1306_SWITCHCAPVCC, 0x3C);","if (!screen.begin(SSD1306_SWITCHCAPVCC, 0x3C)) while(true);"));
  await start.click();
  await q(".pixels svg circle").first().waitFor({state:"attached"});
  assert.equal(await q(".pixels rect").count(),2);
  await start.click();
  const reply=await ask("画一个笑脸");
  assert.match(await reply.innerText(),/独立的显示示例/);
  const click=selector=>q(selector).evaluate(el=>el.click());
  await click('[data-wire-index="0"]');
  const missing=await ask("画一个笑脸");
  assert.match(await missing.innerText(),/请核对/);
  assert.equal(await missing.locator("[data-assistant-insert]").count(),0);
  await click('[data-pin$=":D23"]');
  await click('[data-pin$=":SDA"]');
  const custom=await ask("画一个笑脸");
  assert.match(await custom.innerText(),/GPIO23/);
  await custom.locator("[data-assistant-insert]").click();
  assert.match(await sketch.inputValue(),/Wire.begin\(23, 22\)/);
  await start.click();
  await q(".pixels svg circle").first().waitFor({state:"attached"});
  assert.equal(chat.length,2);
  assert.deepEqual(errors,[]);
  console.log("OK: standalone OLED and empty while statement");
} finally {
  await browser.close();
}
