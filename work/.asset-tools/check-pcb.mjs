import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {readFileSync} from "node:fs";
globalThis.window=globalThis;
await import("../project-results/pcb-engine.js");
const {fresh,pad,line,load,inspect,toKi}=XCBoard;
const board=fresh();
board.pads.push(pad("A",2,12),pad("B",40,12),pad("C",20,2),pad("D",20,26));
board.traces.push(line(2,12,40,12),line(20,2,20,26,.5,2));
assert.deepEqual(inspect(board).groups,[["A","B"],["C","D"]]);
board.pads.push(pad("V",20,12,1,1,.4,0,"circle",0,"",false));
assert.equal(inspect(board).links.length,3);
board.pads[0].net="3V3";board.pads[1].net="GND";
assert.match(inspect(board).issues[0],/短接/);
board.pads[1].net="3V3";
const [round]=await load(new File([toKi(board)],"round.kicad_pcb"));
assert.equal(inspect(round).links.length,3);
const [rot]=await load(new File(['(kicad_pcb (footprint "P" (at 12 15 90) (property "Reference" "J1") (pad "1" thru_hole circle (at 5 0) (size 2 2) (drill 1) (layers "*.Cu" "*.Mask"))(pad "2" smd rect (at 0 0) (size 2 2) (layers "F.Cu")))(segment (start 12 10)(end 12 15)(width 0.3)(layer "F.Cu")))'],"rot.kicad_pcb"));
assert.deepEqual(inspect(rot).links,[["J1.1","J1.2"]]);
const [std]=await load(new File([JSON.stringify({head:{docType:"3"},shape:["PAD~ELLIPSE~10~10~6~6~11~A~P1~2~~0~id","PAD~RECT~90~10~6~6~11~A~P2~2~~0~id2","TRACK~1~1~A~10 10 90 10~id3"]})],"test.json"));
assert.deepEqual(inspect(std).links,[["P1","P2"]]);
const [pro]=await load(new File(['["PAD","ie1",0,"",12,"1",0,0,0,["ROUND",35,35],["ELLIPSE",60,60]]\n["PAD","ie2",0,"",12,"2",0,100,0,["ROUND",35,35],["ELLIPSE",60,60]]\n["LINE","t",0,"",1,0,0,0,100,10,0]'],"test.epcb"));
assert.equal(inspect(pro).links.length,1);
assert.equal(pro.pads[0].y-pro.pads[1].y,2.54);
if(process.env.BOARD){
 const [real]=await load(new File([readFileSync(process.env.BOARD)],"test.epro2"));
 assert.ok(real.traces.length&&real.pads.length);
 console.log("Pro archive",real.traces.length,real.pads.length,inspect(real).issues.length);
}
const base=process.env.TEST_BASE||"http://127.0.0.1:8789",pages=base.endsWith("github.io");
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"],...process.env.TEST_PROXY?{proxy:{server:process.env.TEST_PROXY}}:{}});
try{
  const p=await browser.newPage({viewport:{width:1360,height:888}}),q=s=>p.locator(s),errors=[];
  p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(15000);
  const go=query=>p.goto(base+"/create"+(pages?"/":"")+query,{waitUntil:"domcontentloaded"});
  const click=async s=>q(s).click();
  await go("?pcb=1");await click('[data-mode=pad]');
  const pos=await q("#board").boundingBox();
  for(const x of [.2,.8])await p.mouse.click(pos.x+pos.width*x,pos.y+pos.height*.5);
  await click('[data-mode=trace]');
  for(const i of [0,1])await click('[data-hit=p'+i+'] circle');
  await click('[data-tab=nets]');
  assert.match(await q("dialog[open] section").innerText(),/P1 ↔ P2/);
  await click('#undo');assert.equal(await q('[data-hit=t0]').count(),0);
  await click('#redo');await click('#save');await click('#new');await click('[data-tab=files]');await click('[data-read="0"]');
  await click('#export');
  const [download]=await Promise.all([p.waitForEvent("download"),click("#ki")]);
  await q("#file").setInputFiles({name:"round.kicad_pcb",mimeType:"application/octet-stream",buffer:readFileSync(await download.path())});
  await q('[data-hit=o0]').waitFor({state:"attached"});
  await click('[data-tab=nets]');assert.match(await q("dialog[open] section").innerText(),/P1 ↔ P2/);
  await go("?exercise=stm32-gpio&value=1");
  await click("[data-pcb]");await click("#example");await click("#insert");
  assert.equal(await q("[data-layout=pcb] .pin").count(),8);
  await p.evaluate(()=>{
    for(const id of ["part-1:PA5","part-4:J1.SDA","part-4:J2.SDA","part-2:1","part-2:2","part-3:A 阳极","part-1:VSS","part-3:K 阴极"])
      document.querySelector('[data-pin="'+id+'"]').click();
    for(const id of ["manual","copy","start"])document.querySelector("[data-"+id+"]").click();
  });
  const passed=async()=>assert.match(await q(".course-strip").innerText(),/实验达标.*\s+1.30 mA · PA5 = 1 · 亮/);
  await passed();await click("[data-start]");
  await q("[data-layout=pcb] figcaption").hover();await p.getByText("编辑 PCB",{exact:true}).click();
  await q("#title").fill("更新后的转接板");await q("#title").press("Tab");await click("#insert");
  await click("[data-start]");await passed();
  await click("[data-files]");
  const [saved]=await Promise.all([p.waitForEvent("download"),click("[data-export]")]);
  const path=await saved.path();
  await go("");await click("[data-files]");
  const [chooser]=await Promise.all([p.waitForEvent("filechooser"),click("[data-import]")]);
  await chooser.setFiles(path);await q("[data-layout=pcb]").waitFor();
  await click("[data-start]");await passed();
  await p.setViewportSize({width:375,height:812});await click("[data-pcb]");await click("#example");
  assert.ok(await q("dialog[open]").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
  assert.deepEqual(errors,[]);
  console.log("PCB geometry, layers, files, editing, workbench LED, project restore and phone passed",base)
}finally{await browser.close()}
