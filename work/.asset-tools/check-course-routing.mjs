// Exercise the public controls without injecting the editor API or sending AI requests.
import {chromium} from "playwright-core";
import assert from "node:assert/strict";

const base=(process.env.TEST_BASE||"http://127.0.0.1:8789").replace(/\/$/,"");
const live=base.endsWith("github.io");
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
try{
  const p=await browser.newPage({viewport:{width:1370,height:880}});
  const q=s=>p.locator(s),errors=[],requests=[];
  p.setDefaultTimeout(live?45000:6500);
  p.on("pageerror",e=>errors.push(e.message));
  await p.route("**/*assistant*",r=>{
    if(r.request().method()==="POST"&&r.request().url().includes("assistant")){
      requests.push(r.request().url());return r.abort()
    }
    return r.continue()
  });
  const click=s=>q(s).evaluate(e=>e.click());
  const pin=id=>click('[data-pin="part-'+id+'"]');
  async function open(id,path){
    await p.goto(base+(path||"/create"+(live?"/":"")+"?exercise="+id),{waitUntil:"domcontentloaded",timeout:60000});
    await q(".course-strip").waitFor();
    await q("[data-auto]").waitFor({state:"attached"});
    assert.equal(await q(".course-strip").getAttribute("data-connected"),"false",id);
  }
  async function auto(){
    await click("[data-assistant-toggle]");
    await click("[data-auto]");
  }
  await open("8051-gpio");
  const ids=live?["stm32-adc","8051-gpio","stm32-key","8051-mask","chip-stm32"]:
    await p.evaluate(()=>Academy.units.filter(Academy.hasExercise).map(u=>u.id));
  assert.ok(ids.includes("8051-gpio")&&ids.includes("stm32-adc"));
  if(!live)assert.equal(ids.length,await p.evaluate(()=>Academy.units.length));
  const trials=!live&&process.env.TRIAL_ROUTES==="1"?await p.evaluate(async()=>{
    const {task}=await import("/study-trial.js");
    return Object.fromEntries(Academy.units.filter(Academy.hasExercise).map(u=>{
      const {value,answer}=task(u),id=studioVault.key();
      Academy.write(null,u,{trials:[{id,at:Date.now(),expected:answer,value,choice:answer,seq:0}]});
      return [u.id,{path:Academy.exercise(u,value,id),answer}];
    }));
  }):null;
  const selected=process.env.COURSE_FILTER?ids.filter(id=>new RegExp(process.env.COURSE_FILTER).test(id)):ids;
  assert.ok(selected.length);
  for(const id of selected){
    await open(id,trials?.[id].path);
    const original=await q("[data-sketch]").inputValue();
    const steps=await q(".course-guide ol li").count();
    await auto();
    const rows=await q(".route-line").allTextContents();
    assert.equal(rows.length,steps,id+" "+rows);
    assert.equal(await q(".route-line input:checked").count(),steps,id);
    if(id==="stm32-adc")assert.match(rows.join(" "),/PA0-WKUP.*SIG/);
    if(id==="8051-gpio")assert.match(rows.join(" "),/P1\.0.*K 阴极/);
    assert.ok(!await q("[data-route-build-code]").isDisabled(),id+" "+await q(".route-warn").first().textContent());
    await click("[data-route-build-code]");
    assert.equal(await q(".course-strip").getAttribute("data-connected"),"true",id);
    assert.equal(await q("[data-sketch]").inputValue(),original,id+" preview overwrote draft");
    await q("[data-assistant-run]").waitFor({state:"attached"});
    await click("[data-assistant-run]");
    if(trials){
      assert.equal(await q(".course-strip").getAttribute("data-done"),"true",id+" "+await q(".course-strip").innerText());
      await click("[data-tutor-open]");await click("[data-measure]");
      const row=await p.evaluate(x=>Academy.read(null,Academy.lookup(x)).trials[0],id);
      assert.equal(row.actual,trials[id].answer,id);
      assert.equal(row.independent,false,id+" auto-wiring cannot count as independent");
    }else assert.match(await q(".course-strip").innerText(),/3 \/ 3|实验达标/,id);
    assert.deepEqual(errors,[],id);
    if(live)console.log("Passed",id);
  }
  console.log(selected.length,trials?"parameterized predictions and measurement handoffs passed":"course circuits, local previews and C subset runs passed");
  await open("stm32-adc");
  await pin("1:PA1");await pin("2:SIG");
  await auto();
  assert.match(await q(".route-card").first().innerText(),/PA1.*请先删除/);
  assert.equal(await q(".route-line").count(),0);
  await open("8051-gpio");
  await pin("1:VCC");await pin("3:A 阳极");
  await auto();
  assert.match(await q(".route-card").first().innerText(),/意外连通/);
  assert.equal(await q(".route-line").count(),0);
  await open("stm32-gpio");
  await pin("2:1");await pin("3:A 阳极");
  await auto();
  assert.equal(await q(".route-line").count(),2);
  assert.match(await q(".route-line").first().innerText(),/PA5.* · 2\n/);
  await q(".route-line input").first().evaluate(e=>e.click());
  assert.equal(await q("[data-route-build-code]").isDisabled(),true);
  await click("[data-build]");
  assert.equal(await q(".route-line").count(),1);
  await click("[data-build]");
  assert.equal(await q(".course-strip").getAttribute("data-connected"),"true");
  assert.equal(await q(".route-line").count(),0);
  await click(".kit-close");await click("[data-undo]");
  assert.equal(await q(".course-strip").getAttribute("data-connected"),"false");
  await click("[data-redo]");
  assert.equal(await q(".course-strip").getAttribute("data-connected"),"true");
  await open("stm32-key");
  await pin("1:VSS");await pin("2:A2");await auto();
  assert.equal(await q(".route-line").count(),3);
  await click("[data-build]");
  assert.equal(await q(".course-strip").getAttribute("data-connected"),"true");
  await open("8051-gpio");
  await click("[data-assistant-toggle]");
  await q("[data-assistant-question]").fill("帮我自动接线并生成代码");
  await click("[data-assistant-send]");
  await q(".route-line").first().waitFor();
  assert.equal(await q(".route-line").count(),3);
  assert.equal(await q(".course-strip").getAttribute("data-connected"),"false");
  await click("[data-route-build-code]");
  const draft="int main(void){ P1 = 255; }";
  await q("[data-sketch]").evaluate((el,value)=>{
    el.value=value;el.dispatchEvent(new Event("input",{bubbles:true}));
  },draft);
  await click("[data-assistant-run]");
  assert.equal(await q("[data-sketch]").inputValue(),draft);
  assert.doesNotMatch(await q(".course-strip").innerText(),/3 \/ 3/);
  await p.setViewportSize({width:390,height:844});
  await open("8051-gpio");
  for(const s of ["[data-assistant-toggle]","[data-auto]","[data-route-build-code]","[data-assistant-run]"])
    await q(s).click();
  assert.match(await q(".course-strip").innerText(),/P1\.0 = 0 · 亮/);
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
  console.log("Conflicts, limit resistor, reverse orientation, partial wiring, undo/redo and chat passed");
}finally{await browser.close()}
