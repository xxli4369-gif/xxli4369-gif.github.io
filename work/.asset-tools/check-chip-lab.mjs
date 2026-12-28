import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {chromium} from "playwright-core";
import {boardEnvironments, environments} from "../workbench-environments.mjs";
import {controllerModels} from "../project-results/controller-models.mjs";
import {frontModels} from "../generated-front-models.mjs";
import {createPeripherals} from "../peripheral-catalog.mjs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const models=[...frontModels,...createPeripherals(),...controllerModels(JSON.parse(read("project-results/controllers.json")),boardEnvironments)];
for(const m of models){
  const env=boardEnvironments[m.key];
  if(m.controller)assert.ok(env?.length,m.name);
  for(const id of env||[])assert.ok(environments[id]?.source&&environments[id].file&&environments[id].build,m.key+" "+id);
}
for(const id of Object.keys(environments))assert.ok(models.some(m=>boardEnvironments[m.key]?.includes(id)),id);
console.log(Object.keys(environments).length,"profiles for",models.filter(m=>boardEnvironments[m.key]).length,"entries");
globalThis.window=globalThis;
globalThis.document={documentElement:{hasAttribute:()=>false}};
await import("../project-results/academy.js");
await import("../project-results/mcu-tracks.js");
const {tracks,lookup,practice,trackFor}=Academy;
const lessonPlan=runInNewContext(read("chip-practice.js")+"\nlessonPlan");
const lessons=tracks.slice(1).flatMap(t=>t.lessons);
for(const u of lessons){
  const [,min,max,step]=u.dial;
  for(let n=min;n<=max;n+=step){
    const d=lessonPlan(u,trackFor(u),n);
    assert.equal(d.compile(d.reference,n),n,u.id);
    if(n===min){
      assert.throws(()=>d.compile(d.starter));
      assert.throws(()=>d.compile("int main(void){ while(1) {} }"));
    }
  }
}
for(const id of ["stm32-gpio","8051-gpio"])for(const v of [0,1]){
  const r=lookup(id).trainer.run(v);
  assert.ok(r.detail.endsWith(r.light?"亮":"灭"));
}
const base=process.env.TEST_BASE||"http://127.0.0.1:8789",pages=base.endsWith("github.io");
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"],...process.env.TEST_PROXY?{proxy:{server:process.env.TEST_PROXY}}:{}});
try{
  const p=await browser.newPage({viewport:{width:1420,height:930}}),q=s=>p.locator(s),errors=[];
  p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(10000);
  const go=path=>p.goto(base+(pages?path.replace("?","/?"):path),{waitUntil:"domcontentloaded"});
  for(const id of ["stm32-gpio","8051-gpio"]){
    await go("/learn?lesson="+id);
    await q(".mcu-code [data-exercise]").click();
    await q(".course-strip").waitFor();
    const click=pin=>q('[data-pin="'+pin+'"]').evaluate(e=>e.click());
    await click("part-1:"+(id==="8051-gpio"?"P1.1":"PA1"));await click("part-2:1");
    await q("[data-inspect]").click();
    assert.match(await q("[data-assistant-messages]").innerText(),/实际接到/);
    assert.equal(await q("[data-start]").evaluate(e=>{e.click();return e.textContent}),"烧录并运行");
    assert.ok((await q("[data-ide] option:enabled").allTextContents()).includes(id==="8051-gpio"?"Keil µVision · C51":"STM32CubeIDE"));
  }
  for(const u of lessons.filter(u=>!pages||["stm32-gpio","stm32-adc","8051-gpio","chip-8051"].includes(u.id))){
    let n=u.dial[1];while(n<=u.dial[2]&&u.trainer.run(n).reading!==u.trainer.goal)n+=u.dial[3];
    assert.ok(n<=u.dial[2],u.id);
    await go(practice(u,n).exercise);await q(".course-strip").waitFor();
    const test=await p.evaluate(({n,adc})=>{
      const $=s=>document.querySelector(s),h=()=>$(".course-strip").innerText;
      let count=0;
      while($(".lab-tip")&&count++<10)document.querySelectorAll(".lab-tip").forEach(e=>e.click());
      const before=h();
      if(adc){
        const pot=$("input[data-level]");pot.value=n;pot.dispatchEvent(new Event("input"));
      }
      $("[data-manual]").click();$("[data-copy]").click();$("[data-start]").click();
      const out={before,after:h(),done:$(".course-strip").dataset.done};
      $("[data-sketch]").value="int main(void){ BAD = 7; }";
      $("[data-sketch]").dispatchEvent(new Event("input"));
      out.bad=h();return out;
    },{n,adc:u.id.endsWith("-adc")});
    assert.match(test.before,/编程/,u.id+" "+JSON.stringify(test));
    assert.equal(test.done,"true",u.id+" "+JSON.stringify(test));
    assert.match(test.bad,/BAD/,u.id+" "+JSON.stringify(test));
    assert.deepEqual(errors,[],u.id);
    if(u===trackFor(u).lessons.at(-1)||pages)console.log("Passed",u.id);
  }
}finally{await browser.close()}
