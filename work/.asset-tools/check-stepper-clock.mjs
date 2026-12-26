import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const browser=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
try {
  const page=await browser.newPage({viewport:{width:1600,height:960}});
  const errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(6000);
  const q=s=>page.locator(s);
  const click=s=>q(s).evaluate(e=>e.click());
  const steps=async()=>parseInt(await q(".nema17 .device-output").textContent());
  const log=()=>q("[data-log]").textContent();
  const load=async()=>{
    await page.goto((process.env.TEST_BASE||"http://127.0.0.1:8765")+"/create?example=stepper");
    await q(".nema17").waitFor();
  };
  await page.route("**/api/assistant/chat",r=>r.abort());
  await page.clock.install({time:new Date("2026-01-01T00:00:00Z")});
  await page.clock.pauseAt(new Date("2026-01-01T00:01:00Z"));
  await load();
  const generate=async question=>{
    await click("[data-assistant-toggle]");
    await q("[data-assistant-question]").evaluate((el,text)=>{el.value=text;el.dispatchEvent(new Event("input",{bubbles:true}));},question);
    await click("[data-assistant-send]");
    const reply=q("[data-assistant-messages] [data-role=assistant]").last();
    assert.match(await reply.textContent(),/954\.93 Hz/);
    assert.equal(await reply.locator(".assistant-warning").count(),0);
    await reply.locator("[data-assistant-insert]").evaluate(e=>e.click());
    const source=await q("[data-sketch]").inputValue();
    assert.match(source,/delayMicroseconds\(523\)/);
    assert.match(source,/delayMicroseconds\(524\)/);
    await click("[data-flash]");
    assert.ok(await q("[data-run]").isEnabled(),await log());
    await click("[data-run]");
  };
  await generate("我要让电机顺时针30rad/s转动，生成代码");
  await page.clock.runFor(1000);
  const first=await steps();
  assert.equal(first,956,await log());
  await page.clock.runFor(1000);
  const delta=await steps()-first;
  assert.equal(delta,955);
  console.log("Clockwise:",delta,"steps/s =",delta*Math.PI/100,"rad/s");
  await click("[data-run]");
  const stopped=await steps();
  await page.clock.runFor(100);
  assert.equal(await steps(),stopped);
  await generate("让步进电机逆时针 30 rad/s 转动");
  await page.clock.runFor(1000);
  assert.equal(await steps(),stopped-first);
  await click("[data-run]");

  // Change STEP to GPIO23, then disconnect the motor supply.
  await load();
  await click('[data-wire-index="1"]');
  await click('.esp [data-pin$=":D23"]');
  await click('.a4988 [data-pin$=":STEP"]');
  await generate("我要让电机顺时针转速30rad/s");
  assert.match(await q("[data-sketch]").inputValue(),/STEP_PIN = 23;/);
  await page.clock.runFor(100);
  assert.equal(await steps(),96);
  await click('[data-wire-index="10"]');
  await page.clock.runFor(100);
  assert.match(await q(".a4988 .device-output").textContent(),/供电/);
  await click('.a4988 [data-pin$=":VMOT"]');
  await click('.dc12 [data-pin$=":+ 正极"]');
  assert.equal(await steps(),96);
  await page.clock.runFor(100);
  // The pulse train continues while power is off; the first edge is at 5 µs.
  assert.equal(await steps(),96+Math.floor(299995/1047)-Math.floor(199995/1047));

  // Complete cycles between paints, duplicate HIGH and mid-batch reversals.
  await load();
  const run=async body=>{
    await q("[data-sketch]").fill("void setup(){pinMode(18,OUTPUT);pinMode(19,OUTPUT);} void loop(){"+body+"}");
    await click("[data-start]");
    await page.clock.runFor(100);
  };
  await run("digitalWrite(19,HIGH);digitalWrite(18,HIGH);digitalWrite(18,HIGH);delayMicroseconds(500);digitalWrite(18,LOW);delayMicroseconds(500);");
  assert.equal(await steps(),101,await log());
  await click("[data-run]");
  await run("digitalWrite(19,micros()%1000<500); digitalWrite(18,HIGH);delayMicroseconds(250);digitalWrite(18,LOW);delayMicroseconds(250);");
  assert.equal(await steps(),102,await log());
  await click("[data-run]");
  await run("digitalWrite(19,HIGH);digitalWrite(18,HIGH);delayMicroseconds(500);digitalWrite(18,LOW);delay(1);");
  assert.equal(await steps(),169,await log());
  await click("[data-run]");
  await run("digitalWrite(19,HIGH);digitalWrite(23,HIGH);delayMicroseconds(500);digitalWrite(23,LOW);delayMicroseconds(500);");
  assert.equal(await steps(),169,await log());
  await load();
  await click("[data-start]");
  await page.clock.runFor(4000);
  assert.equal(await steps(),49,await log());
  await page.clock.runFor(400);
  assert.equal(await steps(),44);
  assert.deepEqual(errors,[]);
  console.log("Reverse, stop, edge counting, direction changes, mixed delays, unwired GPIO and original sketch passed.");
} finally {
  await browser.close();
}
