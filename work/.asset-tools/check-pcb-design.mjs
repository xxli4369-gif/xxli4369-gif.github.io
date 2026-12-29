import assert from "node:assert/strict";
import {chromium} from "playwright-core";
import {readFileSync} from "node:fs";
globalThis.window=globalThis;
await import("../project-results/pcb-engine.js");
await import("../project-results/pcb-design.js");
await import("../project-results/pcb-fab.js");
const {layout,demo,route,circuit,drc,lib}=XCDesign;
const {inspect,load,fresh,pad,line,toKi,model}=XCBoard;
const {pair,pour,fabrication}=XCFab;
const linked=s=>{
  const b=layout(s,"test",6);
  assert.deepEqual(route(b),[]);
  assert.deepEqual(drc(b).errors,[]);
  return b
};
const b=linked(demo()),ec=circuit(b,inspect(b));
const ma=ec.solve({D18:1}).currents.D1;
assert.ok(Math.abs(ma-3.56)<.02);
assert.ok(Math.abs(ec.solve({D18:0}).currents.D1)<.0001);
assert.ok(ec.solve({},new Set(["SW1"])).voltage("D4")<.01);
assert.ok(ec.solve({}).voltage("D4")>3);
assert.ok(ec.solve({},undefined,{},.01,[],undefined,["D19"]).voltage("D19")>3);
assert.ok(fabrication(b)["In4_Cu.gbr"]);
b.sch.parts.find(p=>p.ref==="R1").value=1000;
assert.ok(Math.abs(circuit(b,inspect(b)).solve({D18:1}).currents.D1-1.26)<.02);
const [a,z]=b.pads.slice(1,3);
b.traces.push(line(a.x,a.y,z.x,z.y));
assert.throws(()=>model(b,"pcb"),/独立/);
b.traces=[];
assert.throws(()=>model(b,"pcb"),/接通|断开|断路|分离|未连接/);
assert.throws(()=>fabrication(b),/DRC/);
const sch=demo();
Object.assign(sch.parts.find(p=>p.ref==="D1"),{ref:"C1",type:"RADIAL",value:100});
sch.wires=sch.wires.map(w=>w.map(k=>k==="D1.A"?"C1.1":k==="D1.K"?"C1.2":k));
const rc=linked(sch),cap=circuit(rc,inspect(rc)),state={};
const step=()=>cap.solve({D18:1},new Set(),state,1e-5);
step();assert.ok(state.C1>.7&&state.C1<.8);
for(let i=0;i<30;i++)step();
assert.ok(state.C1>3.29);
const board=fresh();
board.layers=4;
board.pads.push(pad("A",4,5),pad("B",36,5),pad("C",4,9),pad("D",36,9));
pair(board,board.pads,3,.25,.25);
assert.equal(board.traces.length,6);
const [copy]=await load(new File([toKi(board)],"inner.kicad_pcb"));
assert.equal(copy.layers,4);
assert.equal(copy.traces[0].side,3);
assert.equal(inspect(copy).links.length,2);
assert.ok(pour(board,0,4,.3)>0);
assert.deepEqual(drc(board).errors,[]);
console.log(Object.keys(lib).length,"footprints, DC, RC, switch, DRC, CAM, inner layers and copper passed");
const base=process.env.TEST_BASE||"http://127.0.0.1:8789",pages=base.endsWith("github.io");
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"],...process.env.TEST_PROXY?{proxy:{server:process.env.TEST_PROXY}}:{}});
try{
  const p=await browser.newPage({viewport:{width:1360,height:888}}),q=s=>p.locator(s),errors=[];
  p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(15000);
  const go=query=>p.goto(base+"/create"+(pages?"/":"")+query,{waitUntil:"domcontentloaded"});
  const click=async s=>q(s).click();
  await go("?pcb=schematic");
  for(const id of ["#sch-reset","[data-type=ESP30]","[data-type=AXIAL]",'[data-node="U1.D18"] circle','[data-node="R1.1"] circle'])await click(id);
  assert.match(await q("#sch-info").textContent(),/U1.D18 ↔ R1.1/);
  await click("#sch-sample");
  await click("#generate");
  assert.match(await q("#checks").textContent(),/^0 项错误/);
  await click("#three");await q(".three canvas").waitFor();await click("#back3");
  await click("#export");
  const [cam]=await Promise.all([p.waitForEvent("download"),click("#pack")]);
  assert.ok(readFileSync(await cam.path()).includes("Plated.drl"));
  if(process.env.CAM_TEST_PATH)await cam.saveAs(process.env.CAM_TEST_PATH);
  await click("#insert");
  const code="void setup() { pinMode(4, INPUT); pinMode(18, OUTPUT); } void loop() { digitalWrite(18, !digitalRead(4)); delay(25); }";
  await q("[data-sketch]").fill(code);
  async function run(){
    await click("[data-start]");
    await q('.pcb-lamp[data-on=false]').waitFor();
    await click(".pcb-switch");
    await q('.pcb-lamp[data-on=true]').waitFor();
    assert.match(await q(".device[data-layout=pcb] output").last().textContent(),/3.56 mA/);
    await click(".pcb-switch");
    await q('.pcb-lamp[data-on=false]').waitFor()
  }
  await run();
  await click("[data-files]");
  const [saved]=await Promise.all([p.waitForEvent("download"),click("[data-export]")]);
  const path=await saved.path();
  await go("");await click("[data-files]");
  const [chooser]=await Promise.all([p.waitForEvent("filechooser"),click("[data-import]")]);
  await chooser.setFiles(path);await q(".pcb-switch").waitFor();
  assert.equal((await q("[data-sketch]").inputValue()).trim(),code);
  await run();
  await click("[data-start]");
  for(const [text,k] of [["电阻","resistor220"],["LED","redled"]]){
    await click("[data-library]>summary");await q("[data-part-search]").fill(text);await click("[data-model="+k+"]")
  }
  await p.evaluate(()=>{
    for(const id of ["part-1:J1.2","part-2:端子 1","part-2:端子 2","part-3:A 阳极","part-3:K 阴极","part-1:J1.3"])
      document.querySelector('[data-pin="'+id+'"]').click()
  });
  await click("[data-start]");await click(".pcb-switch");
  await q('.pcb-lamp[data-on=true]').waitFor();
  assert.match(await q(".device.redled").innerText(),/LED 点亮/);
  assert.deepEqual(errors,[]);
  console.log("Schematic editing, generation, 3D, ZIP, ESP32 flash, button / LED and project restore passed",base)
}finally{await browser.close()}
