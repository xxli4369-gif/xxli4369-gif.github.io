import {chromium} from "playwright-core";
import assert from "node:assert/strict";
const base=process.env.TEST_BASE||"http://127.0.0.1:8789";
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"],...(process.env.TEST_PROXY?{proxy:{server:process.env.TEST_PROXY}}:{})});
try{
  const p=await browser.newPage({viewport:{width:1360,height:880}}),errors=[];
  const q=s=>p.locator(s),lab=s=>q(".spice-lab "+s),click=s=>q(s).click(),tap=s=>q(s).evaluate(e=>e.click());
  p.setDefaultTimeout(process.env.TEST_BASE?45000:12500);
  p.on("pageerror",e=>errors.push(e.message));
  const go=async(path="/create")=>{await p.goto(base+(base.endsWith("github.io")?path.replace(/^\/create(?=\?|$)/,"/create/"):path),{waitUntil:"domcontentloaded"});await q("[data-spice-open]").waitFor()};
  const open=()=>click("[data-spice-open]");
  const solve=async()=>{
    await lab("[data-solve]").click();
    await lab("[data-solve]").waitFor({timeout:24000});
    assert.match(await lab("[data-status]").innerText(),/已求解/);
  };
  const example=async kind=>{await open();await lab("[data-example="+kind+"]").click();await open();await solve()};
  const close=()=>lab("[data-close]").click();
  const chat=q("[data-assistant-messages]"),posts=[];
  await p.route("**/api/assistant/chat",r=>{posts.push(r.request().url());return r.abort()});
  await go();await example("led");
  assert.match(await lab("[data-meter]").innerText(),/1\.99\d* V/);
  assert.match(await lab("tbody").innerText(),/9\.11\d* mA/);
  assert.equal(await q(".spice-badge").count(),4);
  await lab("[data-ask]").click();assert.match(await chat.innerText(),/ngspice 46/);
  await q("[data-assistant-question]").fill("LED 的限流电阻应该选多少");
  await tap("[data-assistant-send]");assert.match(await chat.innerText(),/300 Ω/);
  await tap("[data-assistant-toggle]");await open();
  const part=lab('[data-spice-id="part-2"]');
  await part.locator("summary").click();
  await part.locator("[data-option=value]").fill("20");
  assert.equal(await q(".spice-badge").count(),0);
  await solve();assert.match(await lab("[data-warnings]").innerText(),/限流/);
  await close();
  const [project]=await Promise.all([p.waitForEvent("download"),tap("[data-export]")]);
  await tap('[data-wire-index="0"]');
  await open();
  assert.equal(await lab("[data-output]").isVisible(),false);
  await lab("[data-solve]").click();
  assert.match(await lab("[data-status]").innerText(),/缺少/);
  await close();
  await q("[data-load]").setInputFiles({name:"roundtrip.json",mimeType:"application/json",buffer:await (await import("node:fs/promises")).readFile(await project.path())});
  await q('[data-wire-index="4"]').waitFor({state:"attached"});
  await open();await solve();
  assert.match(await lab("[data-warnings]").innerText(),/限流/);
  console.log("LED current, tutor, parameter edits, wire removal and project round trip passed");
  // Pages intentionally restores the current circuit on a same-URL reload.
  // Start a new history entry to exercise the empty-canvas examples.
  await p.goto("about:blank");await go();await example("rc");
  assert.match(await lab("[data-meter]").innerText(),/有效值/);
  await lab("[data-cursor]").fill("250");assert.match(await lab("[data-values]").innerText(),/峰峰/);
  await lab("[data-anchor]").click();await lab("[data-rise]").click();
  assert.match(await lab("[data-delta]").innerText(),/Δt .*4[34]\d.*Hz/);
  await lab("[name=mode]").selectOption("ac");await solve();
  assert.match(await lab("[data-values]").innerText(),/dB/);
  for(const attr of ["csv","cir"]){
    const [download]=await Promise.all([p.waitForEvent("download"),lab("[data-"+attr+"]").click()]);
    assert.ok(download.suggestedFilename().endsWith("."+attr));
    const content=await (await import("node:fs/promises")).readFile(await download.path(),"utf8");
    assert.ok(content.includes(attr==="cir"?".ac dec":"(deg)"));
  }
  await lab("[data-ask]").click();assert.match(await chat.innerText(),/下降 3 dB/);
  console.log("Transient, sweep, scope cursor, cutoff and both exports passed");
  await go("/create?exercise=pcb-led&value=330");
  const pin=id=>tap('[data-pin="part-'+id+'"]');
  for(const pt of ["1:D18","2:1","2:2","3:A 阳极","1:GND-R","3:K 阴极"])await pin(pt);
  await q("[data-sketch]").fill("int main(void){ GPIO18 = HIGH; return 0; }");
  await tap("[data-start]");
  await open();await solve();

  assert.match(await lab("tbody").innerText(),/3\.88\d* mA/);
  await lab("[data-ask]").click();
  assert.match(await chat.innerText(),/课程判分/);
  for(const [id,expected] of [["stm32-gpio&value=1",/1\.40\d* mA/],["8051-gpio&value=0",/1\.41\d* mA/],["pcb-ldo",/-500 mA/],["pcb-opamp",/1\.99\d* V/]]){
    await go("/create?exercise="+id);
    for(const s of ["[data-assistant-toggle]","[data-auto]","[data-route-build-code]","[data-assistant-run]"])await tap(s);
    await open();await solve();assert.match(await lab("tbody").innerText(),expected);
  }
  console.log("Manual GPIO wiring, STM32, 8051, LDO and op amp passed");
  await go("/create?part=esp");
  await open();await lab(".sp-tools summary").click();await lab("[data-meter-add=analyzer]").click();
  for(const pin of ["1:D18","2:D0","1:GND-R","2:GND"])await tap('[data-pin="part-'+pin+'"]');
  await q("[data-sketch]").fill("void setup(){pinMode(18, OUTPUT);}\nvoid loop(){digitalWrite(18,HIGH);delay(1);digitalWrite(18,LOW);delay(1);}");
  await tap("[data-start]");await p.waitForTimeout(180);await open();
  await lab("[name=mode]").selectOption("tran");await lab("[name=replay]").check();await solve();

  assert.match(await lab("pre").textContent(),/PWL/);assert.match(await lab("[data-logic]").innerText(),/10 次跳变/);
  await p.setViewportSize({width:375,height:812});await go();await example("bridge");
  assert.match(await lab("[data-meter]").innerText(),/-833\.\d+ mV/);
  for(const width of [320,375,768,1024]){
    await p.setViewportSize({width,height:812});
    assert.ok(await q(".spice-lab").evaluate(e=>[e,e.querySelector(".spice-main"),e.querySelector("main")].every(el=>el.scrollWidth<=el.clientWidth+2)),String(width));
  }
  assert.deepEqual(posts,[]);assert.deepEqual(errors,[]);
  console.log("Arduino edge replay, logic analyzer and narrow screens passed");
}finally{await browser.close()}
