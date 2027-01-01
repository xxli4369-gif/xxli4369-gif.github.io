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
    await q("[data-sketch]").fill("int main(void){ GPIO18 = "+body+"; return 0; }");
    await click("[data-start]");
  };
  const pin=id=>click('[data-pin="part-'+id+'"]');
  for(const pt of ["1:D18","2:1","2:2","3:A 阳极","1:GND-R","3:K 阴极"])await pin(pt);
  assert.equal(await q(".course-strip").getAttribute("data-connected"),"true");
  await run("LOW");
  assert.match(await q(".course-strip output").innerText(),/0\.00 mA/);
  assert.equal(await q(".course-strip").getAttribute("data-done"),"false");
  await run("HIGH");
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
  await p.setViewportSize({width:375,height:812});
  const launch=async course=>{
    await p.goto(base+"/create?exercise="+course,{waitUntil:"domcontentloaded"});
    await q("[data-auto]").waitFor({state:"attached"});
    for(const control of ["[data-assistant-toggle]","[data-auto]","[data-route-build-code]","[data-assistant-run]"])await click(control);
    assert.equal(await q(".course-strip").getAttribute("data-done"),"true",course);
  };
  await launch("pcb-rc&value=100");await click(".course-strip output");
  const cursor=q(".course-scope[open] b");
  assert.match(await cursor.innerText(),/2\.086 V/);
  await q(".course-scope input").fill("1000");
  assert.match(await cursor.innerText(),/3\.278 V/);
  await launch("pcb-led&value=330&mode=calc");
  assert.match(await q("[data-sketch]").inputValue(),/LAB_OUT/);
  await launch("button&value=0");
  await run("LOW");
  assert.equal(await q(".course-strip").getAttribute("data-done"),"false");
  assert.match(await q(".course-strip output").innerText(),/KEY27/);
  await launch("mcu-power&value=6");
  await number.fill("5");await number.press("Enter");
  assert.equal(await q(".course-strip").getAttribute("data-done"),"false");
  assert.match(await q(".course-strip output").innerText(),/超出 3\.3 V/);
  await launch("pcb-led&value=330");
  if(!await q("[data-assistant-question]").isVisible())await click("[data-assistant-toggle]");
  const ask=async question=>{
    await q("[data-assistant-question]").fill(question);await click("[data-assistant-send]");
    return (await q("[data-assistant-messages]").innerText()).split(question).at(-1);
  };
  assert.match(await ask("当前电流是多少？"),/当前仿真.*3\.56 mA/);
  assert.match(await ask("如果换成 1 千欧，电流是多少？"),/1\.26 mA[\s\S]*仍为 3\.56 mA/);
  await q("[data-sketch]").fill("int main(void){GPIO18=LOW;}");
  assert.match(await ask("现在实际电流是多少？"),/没有可核对的运行读数/);
  await click("[data-start]");
  assert.match(await ask("为什么灯不亮？"),/GPIO18 当前为 LOW/);
  assert.deepEqual(posts,[]);
  console.log("Scope cursor, legacy mode, control changes, overvoltage and live tutor evidence passed");
  assert.deepEqual(errors,[]);
  console.log("PCB manual wiring, false pass prevention, sensor change, exact answer, sampling and widths passed");
}finally{await browser.close()}
