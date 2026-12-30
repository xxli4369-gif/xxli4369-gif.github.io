import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {chromium} from "playwright-core";
globalThis.window=globalThis;
await import("../project-results/pcb-engine.js");
await import("../project-results/pcb-design.js");
await import("../project-results/pcb-fab.js");
const db=JSON.parse(readFileSync(new URL("../project-results/pcb-library.json",import.meta.url)));
const {layout,spec,libraryPart,lib,definition,drc,circuit}=XCDesign;
const {inspect,validate}=XCBoard;
const item=(f,x=0)=>({ref:f.prefix+"1",type:f.id,...(f.id==="EXT"?{spec:f}:{}),value:f.value,x,y:0});
const single=f=>layout({parts:[item(f)],wires:[]},"geometry");
const find=title=>db.symbols.find(s=>s[0]===title);
const part=(name,n=0)=>{const s=find(name);assert.ok(s,name);return libraryPart(db,[s[3]].flat()[n],s)};
const restored=b=>validate(JSON.parse(JSON.stringify(b)));
const footprint='(footprint "SENSOR_Test" (layer "F.Cu") (pad "1" smd roundrect (at 1 3 90) (size 2 1) (layers "F.Cu" "F.Mask") (pinfunction "VDD")) (pad "2" thru_hole circle (at 4 3) (size 2 2) (drill 1) (layers "*.Cu")))';
if(!process.env.BROWSER_ONLY){
  assert.ok(db.footprints.length>9500&&db.symbols.length>16500);
  for(let i=0;i<db.footprints.length;i++){
    const f=libraryPart(db,i),b=restored(single(f)),r=inspect(b);
    assert.deepEqual(r.issues,[],f.footprint);
    assert.equal(new Set(r.ids).size,f.pins.length,f.footprint);
    assert.deepEqual(definition(b.sch.parts[0]),f);
  }
  let matches=0;
  for(const row of db.symbols){
    const indices=[row[3]].flat(),padIds=i=>db.footprints[i][1].map(p=>p[0]).join(",");
    assert.equal(db.labels[row[4]].length,db.footprints[indices[0]][1].length);
    for(const i of indices){
      assert.equal(padIds(i),padIds(indices[0]),row[0]);
      const f=libraryPart(db,i,row);
      const b=single(f);
      assert.equal(b.pads.length,f.pins.length,f.title);matches++;
    }
  }
  for(const f of Object.values(lib))restored(single(f));
  console.log(Object.keys(lib).length,"builtins,",db.footprints.length,"packages,",db.symbols.length,"symbols,",matches,"bindings");
  const stm=part("STM32F103C8Tx");
  const read=XCBoard.readFootprint(footprint);
  assert.equal(read.pins[0].label,"VDD");assert.equal(read.pins[0].w,1);assert.equal(read.pins[1].d,1);
  assert.throws(()=>XCBoard.readFootprint(footprint.replace("90","45")),/特殊孔/);
  assert.throws(()=>XCBoard.readFootprint(footprint.replace("drill 1","drill oval 1 2")),/特殊孔/);
  assert.equal(stm.pins[13].label,"PA4");assert.equal(stm.pins[47].label,"VDD");
  assert.equal(part("DHT11").pins[1].label,"DATA");
  assert.equal(part("1N4148").pins[0].name,"2");
  assert.equal(part("TB6612FNG").pins.length,24);
  const b=single(part("AMS1117-3.3"));
  assert.ok(drc(b).errors.some(x=>x.includes("TAB2")));
  const a=part("LM358"),z=part("LM358",1);
  const two=restored(layout({parts:[item(a),{...item(z,360),ref:"U2"}],wires:[]},"LM358"));
  const bom=XCFab.assembly(two)["BOM.csv"];
  assert.ok(bom.includes(a.footprint)&&bom.includes(z.footprint)&&a.footprint!==z.footprint);
  assert.equal(bom.trim().split("\n").length,3);
  for(const bad of [{prefix:"<"},{pins:[a.pins[0],a.pins[0]]},{kind:"esp"},{kind:"constructor"},{pins:[{...a.pins[0],w:Infinity}]}])assert.throws(()=>spec({...a,...bad}));
  const coil=single(lib.LAXIAL),ec=circuit(coil,inspect(coil)),state={};
  const step=()=>ec.solve({},new Set(),state,1e-5,[[0,1],[1,0]]).currents.L1;
  assert.ok(Math.abs(step()-100)<.0001);assert.ok(Math.abs(step()-200)<.0001);
  console.log("Pin mapping, polarity, heat tab, BOM grouping, input limits and inductor passed");
}
if(process.env.NO_BROWSER)process.exit(0);
const base=process.env.TEST_BASE||"http://127.0.0.1:8789",pages=base.includes("github.io");
const b=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"});
try{
  const p=await b.newPage({viewport:{width:1400,height:930}});
  p.setDefaultTimeout(pages?80000:10000);
  const q=x=>p.locator(x),click=x=>q(x).click(),errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  const open=async()=>{
    await p.goto(base+(pages?"/create/":"/create")+"?pcb=schematic",{waitUntil:"domcontentloaded"});
    await click("#sch-reset");
  };
  const select=async title=>{
    await q("#filter").fill(title);
    await q("#shelf button").first().click();
  };
  await open();await q("#db-info a").waitFor({state:"attached"});
  for(const [query,value] of [["10kΩ","10000"],["4.7uF","4700"],["2.2mH","2200"]]){
    await select(query);
    assert.equal(await q("#value").inputValue(),value);
    await click("#sch-reset");
  }
  await select("STM32F103C8T6");
  assert.equal(await q("#part-title").inputValue(),"STM32F103C8Tx");
  assert.match(await q("#part-rows").inputValue(),/PA4/);
  await click("#part-place");
  assert.equal(await q("[data-node]").count(),48);
  await click("#sch-reset");
  await select("74HC595");
  assert.ok(await q("#part-place").isDisabled());
  const dp=await q("#part-pkg option").allTextContents();
  await q("#part-pkg").selectOption({index:dp.findIndex(k=>k.includes("DIP-16_W7.62mm"))});
  await click("#part-place");
  assert.equal(await q("[data-node]").count(),16);
  await click("#sch-reset");
  await select("DHT11");
  await click("#part-place");
  await q("#filter").fill("HDR3");await click("[data-type=HDR3]");
  const first=await q("#diagram [data-part-ref]").first().getAttribute("data-part-ref");
  for(const pin of [first+".1","J1.1"])await click('[data-node="'+pin+'"] circle');
  assert.equal(await q("#diagram [data-wire-index]").count(),1);
  await click("#generate");await q("#checks").waitFor();
  assert.match(await q("#checks").textContent(),/^0 项错误/);
  await click('[data-hit="p1"]');
  assert.match(await q(".pad-part").textContent(),/DATA/);
  await click("#export");
  const [download]=await Promise.all([p.waitForEvent("download"),click("#bom")]);
  assert.ok(readFileSync(await download.path()).includes("DHT11"));
  p.once("dialog",async d=>{assert.match(d.message(),/未连通|尚无导通路径|仅设计/);await d.accept()});
  await click("#insert");await q('[data-layout="pcb"]').waitFor();
  assert.equal(await q('[data-layout="pcb"] .pin').count(),3);
  await click("[data-files]");
  const [file]=await Promise.all([p.waitForEvent("download"),click("[data-export]")]);
  const path=await file.path();
  assert.ok(readFileSync(path,"utf8").includes("Aosong_DHT11"));
  await p.goto(base+(pages?"/create/":"/create"),{waitUntil:"domcontentloaded"});
  await click("[data-files]");
  const [chooser]=await Promise.all([p.waitForEvent("filechooser"),click("[data-import]")]);
  await chooser.setFiles(path);await q("[data-layout=pcb]").waitFor();
  await q("[data-layout=pcb] figcaption").hover();await p.getByText("编辑 PCB",{exact:true}).click();await click("#schematic");
  assert.match(await q("#diagram").textContent(),/DATA/);
  console.log("Search, package selection, DHT11 wiring, BOM, workbench and project restore passed");
  await p.setViewportSize({width:390,height:844});
  await click("#new-part");
  await q("#footprint-file").setInputFiles({name:"SENSOR_Test.kicad_mod",mimeType:"text/plain",buffer:Buffer.from(footprint)});
  await p.waitForFunction(()=>[...document.querySelectorAll("body>div")].some(e=>e.shadowRoot?.querySelector("#part-title")?.value==="SENSOR_Test"));
  assert.match(await q("#part-rows").inputValue(),/VDD/);
  await q("#part-title").fill("我的测试接口");
  await q("#part-rows").fill("1 A 0 0 2 2 1 rect\n1 B 1 0 2 2 1 circle");
  await click("#part-save");assert.match(await q(".part-picker [role=status]").innerText(),/唯一/);
  await q("#part-rows").fill("1 A 0 0 2 2 1 rect\n2 B 3 0 2 2 1 circle");
  await click("#part-save");
  assert.match(await q(".part-picker [role=status]").innerText(),/已保存/);
  await click("#part-close");await q("#scope").selectOption("saved");
  await q("#shelf button").first().click();await click("#part-place");
  assert.match(await q("#diagram").textContent(),/我的测试接口/);
  await q("#scope").selectOption("all");await q("#family").selectOption({label:"传感器"});
  await q("#filter").fill("DHT11");await q("#shelf button").first().waitFor();
  assert.equal(await q(".schematic").evaluate(e=>e.scrollWidth<=e.clientWidth),true);
  if(!pages){
    await p.route("**/pcb-library.json",r=>r.abort());
    await open();await q("#db-info button").waitFor();
    await q("#scope").selectOption("saved");assert.match(await q("#shelf").textContent(),/我的测试接口/);
    await p.unroute("**/pcb-library.json");await click("#db-info button");await q("#db-info a").waitFor({state:"attached"});
  }
  assert.deepEqual(errors,[]);console.log("Mobile filters, custom templates and validation passed",base);
}finally{await b.close()}
