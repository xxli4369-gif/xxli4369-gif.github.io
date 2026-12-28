import assert from "node:assert/strict";
import { chromium } from "playwright-core";
globalThis.window=globalThis;
globalThis.document={documentElement:{hasAttribute:()=>false}};
await import("../project-results/academy.js");
await import("../project-results/mcu-tracks.js");
const {tracks,units,lookup,practice}=Academy;
assert.equal(tracks.length,15);
const lessons=tracks.slice(1).flatMap(t=>t.lessons);
assert.equal(new Set(lessons).size,97);
assert.equal(units.filter(u=>u.trainer).length,lessons.length);
for(const track of tracks.slice(1)){
  assert.equal(track.lessons[0].level,"入门");
  assert.equal(track.lessons.at(-1).level,"综合");
  for(const [i,u] of track.lessons.entries()){
    assert.equal(u.order,i+1);
    const [,lo,hi,step,start,,compute]=u.dial;
    assert.equal(practice(u,"NaN").value,start);
    assert.equal(practice(u,hi+1).value,start);
    assert.equal(practice(u,lo+.5).value,start);
    const {run,stimulus,goal}=u.trainer;
    assert.notEqual(run(start).reading,goal);
    for(let n=lo;n<=hi;n+=step){
      assert.equal(run(n).reading,compute(n));
      assert.ok(Number.isFinite(parseFloat(compute(n))));
      assert.ok(practice(u,n).code);
      for(const x of stimulus?[stimulus[1],stimulus[2],stimulus[4]]:[undefined]){
        const result=run(n,x);
        assert.ok(result.bits?.every(bit=>bit===0||bit===1)||result.duty>=0&&result.duty<=1,u.id);
        assert.doesNotMatch(result.reading+result.detail,/NaN|undefined|Infinity/);
      }
    }
  }
}
assert.equal(lookup("chip-8051").trainer.run(10).reading,"55536 计数");
assert.equal(lookup("stm32-timer").trainer.run(999).reading,"1000 Hz");
assert.equal(lookup("8051-pwm").trainer.run(25).duty,.75);
assert.equal(lookup("8051-gpio").trainer.run(0).light,1);
assert.equal(lookup("stm32-gpio").trainer.run(0).light,0);
assert.deepEqual(lookup("8051-uart").trainer.run(65).bits,[0,1,0,0,0,0,0,1,0,1]);
assert.match(lookup("stm32-dma").trainer.run(160,10).detail,/覆盖/);
assert.equal(lookup("stm32-alarm").trainer.run(300,9).duty,0);
assert.equal(lookup("stm32-alarm").trainer.run(300,10).duty,1);
console.log("97 model ranges and boundary conditions OK");
const base=process.env.TEST_BASE||"http://127.0.0.1:8789";
const pages=base.endsWith("github.io");
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"],...process.env.TEST_PROXY?{proxy:{server:process.env.TEST_PROXY}}:{}});
try{
  const p=await browser.newPage(),q=s=>p.locator(s);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(15000);
  const go=(route,param)=>p.goto(base+"/"+route+(pages?"/":"")+param,{waitUntil:"domcontentloaded"});
  const fits=async selector=>assert.ok(await q(selector).evaluate(el=>el.scrollWidth<=el.clientWidth+1),selector+" overflow");
  for(const t of tracks.slice(1)){
    await go("learn","?track="+t.id);
    await q(".study-tile").first().waitFor();
    assert.equal(await q(".study-tile").count(),t.lessons.length);
    assert.equal(await q(".study-feature .primary").getAttribute("href"),"/learn?lesson="+t.lessons[0].id);
  }
  for(const id of ["chip-stm32","chip-8051","stm32-dma","8051-uart","rp2040-project","bl702-project"]){
    const u=lookup(id);
    await p.setViewportSize({width:id==="chip-stm32"?1360:375,height:812});
    await go("learn","?lesson="+id);
    await q(".lesson").waitFor();await fits("html");
    await q(".dial-box input").fill(String(u.dial[2]));
    await q(".mcu-code [data-practice]").click();
    await q("dialog.trainer[open]").waitFor();
    await fits(".trainer");
    assert.equal(await q("#tr-value").inputValue(),String(u.dial[2]));
    assert.equal(await q(".trainer pre").innerText(),practice(u,u.dial[2]).code);
    const tr=s=>q(".trainer "+s);
    await tr("[data-probe]").click();
    assert.ok(await tr("[data-save]").isDisabled());
    await tr("[data-reset]").click();
    if(u.trainer.stimulus)await tr("#tr-input").fill(String(u.trainer.stimulus[2]));
    await tr("[data-run]").click();assert.ok(await tr("[data-save]").isDisabled());
    await tr("[data-run]").click();
    await tr("[data-save]").click();
    assert.match(await tr("[data-message]").innerText(),/已保存/);
    assert.ok(await tr("[data-history]").innerText());
    await tr("[data-reset]").click();
    await tr("[data-verify]").click();
    assert.match(await tr("[data-message]").innerText(),/未达标/);
    let value=u.dial[1];
    while(value<=u.dial[2]&&u.trainer.run(value).reading!==u.trainer.goal)value+=u.dial[3];
    await q("#tr-value").fill(String(value));
    await tr("[data-verify]").click();
    assert.match(await tr("[data-message]").innerText(),/达标！/);
    await tr("[data-close]").click();
    await q(".experiment-strip button").click();
    assert.ok(await tr("[data-history]").innerText());
  }
  await go("profile","");await q(".study-records").waitFor();
  assert.match(await q(".study-records").innerText(),/TH0|目标定时时间/);
  await go("learn","?track=8051");await q(".track-bar").waitFor();await fits("html");
  await q(".track-bar select").selectOption("stm32");
  await q('.track-bar a[href$="track=stm32"][aria-current]').waitFor();
  await fits("html");
  assert.deepEqual(errors,[]);
  console.log("Routes, lessons, parameter handoff, probes, mobile and records OK",base);
}finally{await browser.close()}
