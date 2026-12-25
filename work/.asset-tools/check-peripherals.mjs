import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {createPeripherals} from "../peripheral-catalog.mjs";
import {frontModels} from "../generated-front-models.mjs";
const all=createPeripherals(),photos=all.filter(m=>!m.card);
const browser=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const p=await browser.newPage({viewport:{width:1440,height:920}});
p.setDefaultTimeout(3200);
const errors=[];
p.on("pageerror",e=>{errors.push(String(e));console.log(e.message)});
const url=process.env.TEST_BASE||"http://127.0.0.1:8765",q=s=>p.locator(s);
const goto=path=>p.goto(url+path);
const get=sel=>q(sel).textContent(),click=sel=>q(sel).click();
const filter=async term=>{if(!await q("[data-library]").evaluate(e=>e.open))await click("[data-library]>summary");await q("[data-part-search]").fill(term)};
const add=async(key,term=key)=>{await filter(term);await click('[data-model="'+key+'"]');};
const pin=(id,name)=>q('[data-pin="part-'+id+':'+name+'"]').evaluate(b=>b.click());
const connect=async(a,ap,b,bp)=>{await pin(a,ap);await pin(b,bp)};
const shot=name=>p.screenshot({path:"work/qa-"+name+".png"});
try{
await goto("/create?library=all");
assert.equal(parseInt(await get("[data-catalog-count]")),all.length+frontModels.length);
await q('[data-appearance]').selectOption("photo");
assert.equal(parseInt(await get("[data-catalog-count]")),frontModels.length+photos.length);
await q('[data-appearance]').selectOption("card");
assert.equal(parseInt(await get("[data-catalog-count]")),all.length-photos.length);
await q('[data-appearance]').selectOption("");
const ids=await p.evaluate(()=>{
  const read=s=>document.querySelector(s),rows=[];
  do {
    rows.push(...[...document.querySelectorAll("[data-model]")].map(e=>e.dataset.model));
    if(read("[data-next]").disabled)break;
    read("[data-next]").click();
  }while(rows.length<1000);
  return rows;
});
assert.equal(new Set(ids).size,all.length+frontModels.length);
for(const m of all)assert.ok(ids.includes(m.key),m.key);
for(const [term,key] of [["步进电机","nema17"],["编码器","ky040"],["多轴驱动器","cnc3"],["烟雾传感器","mq2"],["水位传感器","water"],["土壤湿度传感器","soil"],["GPS","gps"],["LoRa","lora"],["4G","sim7600"],["NFC","pn532"],["CAN","mcp2515"],["RS485","max485"],["电子墨水屏","epd213"],["LED 点阵","max7219"],["数码管","tm1637"],["触摸屏","ili9341"],["MOSFET","ao3400"],["三极管","2n3904"],["稳压芯片","lm7805"],["4.7kΩ 电阻","resistor"],["100nF 电容","ceramic"]]){
  await filter(term);assert.ok(await q('[data-model="'+key+'"]').count(),term+" "+await get("[data-catalog-count]"));
}
console.log("All catalog pages, filters and requested searches passed");
await filter("步进");await shot("lib");
await goto("/create?library=photos");
// New mapped photos are individually checked in check-fronts.mjs. Keep this test for the original catalog.
const legacy=photos.filter(m=>m.photoSet!=="fronts");
for(const m of legacy){
  await add(m.key);
  const device=q('.device[class~="'+m.key+'"]');
  const dim=await device.locator(".photo img").evaluate(async im=>{await im.decode();return im.naturalWidth/im.naturalHeight;});
  assert.ok(Math.abs(dim-m.ratio)<.06,m.key+": "+dim);
  assert.deepEqual(await device.locator(".pin").evaluateAll(bs=>bs.map(b=>b.dataset.pin.split(":")[1])),m.contacts.map(c=>c[0]));
}
await click('[data-fit-view]');await shot("photos");
console.log(legacy.length,"original photos decoded, named pins match");
await goto("/create");
await add("resistor","4.7kΩ 电阻");await add("ceramic","100nF 电容");
await add("mcp2515");await add("a4988");await click('[data-fit-view]');
assert.match(await get('.device.resistor .device-caption'),/4.7 kΩ/);
await connect(1,"2",2,"1");await shot("card");
await p.waitForTimeout(650);await p.reload();
assert.match(await get('.device.resistor .device-caption'),/4.7 kΩ/);
assert.equal(await q("[data-wire-list] button").count(),1);
await add("breadboard830");assert.equal(await q(".breadboard830 .pin").count(),830);
await shot("rail");
await p.waitForTimeout(650);await p.reload();assert.equal(await q(".breadboard830 .pin").count(),830);
console.log("Cards, specs, wiring & save/restore passed");
for(const [key,value] of [["water",3071],["soil",1024]]){
  await goto("/create?in="+key+"&out=oled");await click("[data-start]");
  await q("[data-level]").fill("75");await p.waitForTimeout(180);
  assert.ok((await get(".pixels")).includes(String(value)),await get("[data-log]"));
  if(key==="water")await shot("water-live");
}
await goto("/create");
await add("esp");await add("mq2");await add("ky040");
for(const [a,b,pinName] of [["VIN",2,"VCC"],["GND-R",2,"GND"],["D34",2,"AO"],["D27",2,"DO"],["3V3",3,"+"],["GND-L",3,"GND"],["D26",3,"DT"]])await connect(1,a,b,pinName);
await q("[data-sketch]").fill("void setup(){Serial.begin(115200);} void loop(){Serial.println(analogRead(34)+digitalRead(27)+digitalRead(26));delay(50);}");
await click("[data-start]");await q('[data-level="part-2"]').fill("75");await p.waitForTimeout(180);
assert.match(await get("[data-log]"),/3072/);await click('[title="顺时针一相"]');await p.waitForTimeout(180);assert.match(await get("[data-log]"),/3073/);
console.log("Powered ADC and encoder readings passed");
await goto("/create");for(const k of ["esp","a4988","nema17","dc12"])await add(k);
for(const [a,b,pinName] of [[1,"3V3","VDD"],[1,"GND-R","GND"],[1,"3V3","SLP"],[1,"3V3","RST"],[1,"D18","STEP"],[1,"D19","DIR"],[4,"+ 正极","VMOT"],[4,"− 负极","GND-M"],[3,"A+","1A"],[3,"A-","1B"],[3,"B+","2A"],[3,"B-","2B"]])await connect(a,b,2,pinName);
await q("[data-sketch]").fill("void setup(){pinMode(18,OUTPUT);pinMode(19,OUTPUT);digitalWrite(19,HIGH);} void loop(){digitalWrite(18,HIGH);delay(120);digitalWrite(18,LOW);delay(120);}");
await click("[data-fit-view]");await click("[data-start]");await p.waitForTimeout(630);
assert.ok(parseInt(await get(".nema17 .device-output"))>=2,await get(".a4988 .device-output"));
await shot("stepper");console.log("NEMA17 and A4988 step/direction passed");
await goto("/create?library=recent");assert.equal(await q("[data-model]").count(),8);await shot("recent");
await goto("/create?example=stepper");await click("[data-start]");await p.waitForTimeout(450);
assert.ok(parseInt(await get(".nema17 .device-output"))>=3,await get("[data-log]"));
await shot("auto-stepper");
await p.waitForTimeout(3760);
const steps=parseInt(await get(".nema17 .device-output"));
await p.waitForTimeout(400);
assert.ok(parseInt(await get(".nema17 .device-output"))<steps);
console.log("Ready-to-run example and automatic reversal passed");
for(let start=0;start<all.length;start+=100){
  await goto("/create");
  const group=all.slice(start,start+100);
  const data={version:1,name:"外围器件批量导入测试",type:"create",custom:[],wires:[],drafts:[],preferences:[],values:{},target:"",ide:"",
    parts:group.map((m,i)=>({id:"part-"+(i+1),key:m.key,x:i%10*500,y:Math.floor(i/10)*520}))};
  await q("[data-load]").setInputFiles({name:"load.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
  await p.waitForURL("**/create?project=*",{timeout:10000});
  const devices=await q(".device[data-part]").evaluateAll(items=>items.map(d=>({
    key:d.classList[1],names:[...d.querySelectorAll(".pin")].map(b=>b.hidden?null:b.dataset.pin.split(":")[1]),
    labels:[...d.querySelectorAll(".pin")].every(pin=>pin.getAttribute("aria-label")&&pin.querySelector(".pin-label")?.textContent),
    visible:d.dataset.layout!=="terminal"||[...d.querySelectorAll(".pin-label")].every(el=>getComputedStyle(el).display!=="none"),
    imgs:d.querySelectorAll(".photo img").length
  })));
  assert.equal(devices.length,group.length);
  for(const [i,m] of group.entries()){
    const d=devices[i];assert.equal(d.key,m.key);assert.deepEqual(d.names,m.contacts.map(([n])=>n),m.name);
    assert.equal(d.imgs,Number(!m.card));assert.ok(d.labels&&d.visible,m.key);
  }
}
console.log(all.length,"models checked on canvas with",all.reduce((n,m)=>n+m.contacts.length,0),"named terminals");
await p.setViewportSize({width:390,height:844});await goto("/create?library=cards");await shot("lib-mobile");
assert.ok(await q(".library-body").evaluate(e=>e.getBoundingClientRect().right<=window.innerWidth&&e.scrollWidth<=e.clientWidth+1));
assert.deepEqual(errors,[]);
console.log("Mobile and page errors passed");
}finally{await browser.close()}
