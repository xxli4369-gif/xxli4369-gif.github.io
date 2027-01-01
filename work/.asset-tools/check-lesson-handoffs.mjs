import assert from "node:assert/strict";
import {chromium} from "playwright-core";
const base=(process.env.TEST_BASE||"http://127.0.0.1:8789").replace(/\/$/,"");
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
try{
  const p=await browser.newPage({viewport:{width:1360,height:880}}),errors=[],posts=[];
  const q=s=>p.locator(s),click=s=>q(s).evaluate(e=>e.click());
  p.setDefaultTimeout(12000);
  p.on("pageerror",e=>errors.push(e.message));
  await p.route("**/api/assistant/chat",r=>{posts.push(r.request().url());return r.abort()});
  const go=id=>p.goto(base+"/learn?lesson="+id,{waitUntil:"domcontentloaded"});
  await go("led");await q("[data-lesson-workbench]").waitFor();
  const ids=await p.evaluate(()=>Academy.units.map(u=>u.id));
  for(const id of ids){
    await go(id);await q("#trial").waitFor();
    const result=await p.evaluate(()=>{
      const unit=Academy.lookup(new URL(location.href).searchParams.get("lesson"));
      const slider=document.querySelector(".dial-box input");
      const maxima=unit.dial[2];slider.value=maxima;slider.dispatchEvent(new Event("input",{bubbles:true}));
      const link=document.querySelector("[data-lesson-workbench]").getAttribute("href");
      const curve=document.querySelector("#curve").getAttribute("d");
      document.querySelector("[data-pick]").click();
      const trial=Academy.read(null,unit).trials.at(-1);
      return [link===Academy.exercise(unit,maxima),!/NaN|Infinity/.test(curve),
        document.querySelector("#trial a").getAttribute("href")===Academy.exercise(unit,trial.value,trial.id)];
    });
    assert.deepEqual(result,[true,true,true],id);
  }
  console.log(ids.length,"course pages, slider links, curves and prediction IDs passed");
  await go("pcb-led");await q("#trial a").click();
  await q("[data-auto]").waitFor({state:"attached"});
  const run=async body=>{
    await q("[data-sketch]").fill("int main(void){ LAB_OUT = "+body+"; return 0; }");
    await click("[data-start]");
  };
  const pin=id=>click('[data-pin="part-'+id+'"]');
  for(const pt of ["1:3V3","2:VCC","1:GND-R","2:GND","1:D21","2:SDA","1:D22","2:SCL","1:TX2","3:RX","1:GND-R","3:GND"])await pin(pt);
  assert.equal(await q(".course-strip").getAttribute("data-connected"),"true");
  await run("0.64");
  assert.match(await q(".course-strip output").innerText(),/对照输入/);
  assert.equal(await q(".course-strip").getAttribute("data-done"),"false");
  await run("1300.0 / (LAB_IN + 35)");
  assert.equal(await q(".course-strip").getAttribute("data-done"),"true");
  const number=q(".meter-settings input[type=number]");
  await number.fill("330");await number.press("Enter");
  assert.match(await q(".course-strip output").innerText(),/3\.56 mA/);
  assert.equal(await q(".course-strip").getAttribute("data-done"),"false");
  await number.fill("2000");await number.press("Enter");
  await click("[data-assistant-toggle]");
  await q("[data-assistant-question]").fill("当前读数是多少？");
  await click("[data-assistant-send]");
  await q("[data-assistant-messages]").filter({hasText:"工作台检查"}).waitFor();
  assert.match(await q("[data-assistant-messages]").innerText(),/0\.64 mA/);
  assert.deepEqual(posts,[]);
  await click("[data-assistant-toggle]");
  await click("[data-tutor-open]");await click("[data-measure]");
  const record=await p.evaluate(()=>Academy.read(null,Academy.lookup("pcb-led")).trials.at(-1));
  assert.equal(record.actual,"0.64 mA");
  assert.ok(record.independent);
  for(const width of [320,375,768,1024,1280]){
    await p.setViewportSize({width,height:812});
    assert.ok(await p.evaluate(()=>[...document.querySelectorAll(".course-strip input,.course-strip button")].every(el=>{
      const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1;
    })),"viewport "+width);
  }
  assert.deepEqual(errors,[]);
  console.log("PCB manual wiring, false pass prevention, sensor change, exact answer, sampling and widths passed");
}finally{await browser.close()}
