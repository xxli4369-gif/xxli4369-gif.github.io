import assert from "node:assert/strict";
import {chromium} from "playwright-core";
globalThis.window=globalThis;
globalThis.document={documentElement:{hasAttribute:()=>false}};
for(const name of ["academy","mcu-tracks","pcb-engine","pcb-design","pcb-course"])
  await import("../project-results/"+name+".js");
const {pcb,units,trackFor}=Academy;
assert.equal(new Set(units.map(u=>u.id)).size,units.length);
assert.equal(pcb.stages.length,6);
for(const s of pcb.stages)assert.equal(s.lessons.length,7);
for(const u of pcb.lessons){
  assert.equal(trackFor(u),pcb);
  assert.equal(u.options.length,3);
  assert.ok(u.options[u.correct]&&u.why&&u.task&&u.hint);
  const [,min,max,step,start,,compute]=u.dial;
  assert.equal((start-min)%step,0);
  for(let v=min;v<=max;v+=step){
    assert.ok(Number.isFinite(parseFloat(compute(v))),u.id);
    assert.doesNotMatch(pcb.diagram(u,v),/NaN|undefined/);
  }
}
const s=XCDesign.demo();
s.parts[1].value=1000;
const b=XCDesign.layout(s,"check");
XCDesign.route(b);
assert.match(pcb.check(b),/1.26 mA/);
assert.throws(()=>pcb.check({...b,traces:[]}),/DRC/);
const wrong=structuredClone(b);
wrong.sch.parts[1].value=330;
assert.throws(()=>pcb.check(wrong),/1000/);
const port=structuredClone(b);
port.pads.find(p=>p.id==="J1.3").port=false;
assert.throws(()=>pcb.check(port),/外接/);
const base=process.env.TEST_BASE||"http://127.0.0.1:8789",online=base.endsWith("github.io");
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu",...(online?["--no-proxy-server"]:[])]});
try{
  const p=await browser.newPage({viewport:{width:1280,height:840}}),q=s=>p.locator(s),errors=[];
  const go=async params=>{
    await p.goto(base+(online?"/learn/?":"/learn?")+params,{waitUntil:"domcontentloaded"});
    await q(params.startsWith("lesson=")?"#learn .lesson h1":"#learn .study-grid .study-tile").first().waitFor()
  };
  p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(online?90000:5000);
  await go("track=pcb");
  assert.equal(await q(".study-tile").count(),42);
  await q("[data-stage='3']").click();
  assert.equal(await q(".study-tile").count(),7);
  await q("[data-stage='3']").click();
  await q("#learn [type=search]").fill("Gerber");
  assert.ok(await q(".study-tile").count()>0);
  await q(".learning-pet").click();await q(".coach-privacy input").uncheck();
  await q(".coach-tools button").first().click();
  assert.match(await q(".coach-log").innerText(),/电压、电流/);
  await p.setViewportSize({width:375,height:812});
  for(const u of pcb.lessons){
    if(online&&!["pcb-led","pcb-project"].includes(u.id))continue;
    await go("lesson="+u.id);
    const name=await q(".lesson h1").textContent();
    assert.equal(name,u.title);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),u.id);
    assert.ok(await q(".lab-card img").evaluate(async img=>{await img.decode();return img.naturalWidth>0}),u.id);
    await q(".dial-box input").fill(String(u.dial[2]));
    assert.equal(await q("#prediction").textContent(),u.dial[6](u.dial[2]));
    assert.equal(await q(".lab-card [data-design]").getAttribute("href"),pcb.link(u,u.dial[2]));
    assert.doesNotMatch(await q("#curve").getAttribute("d"),/NaN|undefined/);
  }
  await p.setViewportSize({width:1280,height:840});
  await go("lesson=pcb-led");
  assert.ok((await q(".pcb-diagram svg").boundingBox()).height>80);
  await q(".dial-box input").fill("1000");
  await q(".dial-box input").press("Tab");
  await q('[data-answer="'+Academy.lookup("pcb-led").correct+'"]').click();
  await q(".answers .yes").waitFor();
  const [editor]=await Promise.all([p.waitForEvent("popup"),q(".lab-card [data-design]").click()]);
  editor.setDefaultTimeout(online?90000:6000);
  await editor.locator("#generate").click();
  await editor.locator("#export").click();
  const [file]=await Promise.all([editor.waitForEvent("download"),editor.locator("#native").click()]);
  await go("lesson=pcb-project");
  const upload=q(".board-test input");
  await upload.setInputFiles({name:"wrong.xcpcb.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(wrong))});
  await q('.board-test [data-ok="no"]').waitFor();
  assert.match(await q(".board-test [role=status]").textContent(),/1000/);
  await upload.setInputFiles(await file.path());
  await q('.board-test [data-ok="yes"]').waitFor();
  await editor.locator("#insert").click();
  await editor.locator("[data-sketch]").fill(await q("[data-board-code]").textContent());
  await editor.locator("[data-start]").click();
  await editor.locator(".pcb-switch").click();
  await editor.locator(".pcb-lamp[data-on=true]").waitFor();
  assert.match(await editor.locator(".device[data-layout=pcb] output").last().textContent(),/1.26 mA/);
  await go("track=pcb");assert.match(await q(".study-progress").innerText(),/1 \/ 42/);
  await go("lesson=pcb-led");assert.equal(await q(".dial-box input").inputValue(),"1000");
  assert.deepEqual(errors,[]);
  console.log("PCB lessons, plots, routing, quiz, offline tutor, check, project and ESP32 LED passed",base);
}finally{await browser.close()}
