import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import sharp from "sharp";
import {createPeripherals} from "../peripheral-catalog.mjs";
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const p=await b.newPage({viewport:{width:1440,height:910}}),errors=[];
const base=process.env.TEST_BASE||"http://127.0.0.1:8765",q=s=>p.locator(s),click=s=>q(s).click();
p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(4800);
const wait=(s,text)=>p.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[s,text]);
const pad="[data-local-remote] ";
try{
  await p.goto(base+"/create?library=new");
  assert.equal(parseInt(await q("[data-catalog-count]").textContent()),createPeripherals().filter(m=>m.expansion).length);
  await click('[data-library-view=leads]');
  await q("[data-part-search]").fill("ADS1256");await wait("[data-catalog]","ADS1256");
  await sharp(await p.screenshot()).resize(920).toFile("work/qa-candidates.png");
  await click("[data-catalog] button");assert.equal(await q("[data-custom-name]").inputValue(),"ADS1256");
  await q("[data-custom-name]").fill("测试压力板");await q("[data-custom-behavior]").selectOption("analog");
  await click("[data-custom-add]");
  await click("[data-add-board]");
  const connect=async(a,b)=>{for(const key of ["part-1:"+a,"part-2:"+b])await q('[data-pin="'+key+'"]').evaluate(el=>el.click());};
  await connect("VCC","3V3");await connect("GND","GND-L");await connect("OUT","D34");
  await q("[data-sketch]").fill("void setup(){ Serial.begin(115200); } void loop(){ Serial.println(analogRead(34)); delay(50); }");
  await click("[data-start]");await q("[data-level]").fill("75");await wait("[data-log]","3071");
  await p.waitForTimeout(740);await p.reload();await click("[data-start]");await wait("[data-log]","3071");console.log("candidate search, no-photo analog card, 3 nets, ADC persistence passed");
  const rules=[{input:"wifi",output:"redled",condition:"follow",threshold:0},{input:"ble",output:"servo",condition:"follow",threshold:0},{input:"wifi",output:"oled",condition:"above",threshold:120}];
  await p.goto(base+"/create?rules="+encodeURIComponent(JSON.stringify(rules)));await click("[data-start]");
  for(const id of ["wifi","bt"]){
    await click(pad+'[data-control$="-'+id+'-link"] button');
    await q(pad+'[data-control$="-'+id+'-byte"] input').fill("255");
  }
  await wait(".device.redled .device-output","100%");await wait(".device.servo .device-output","180°");await wait(".pixels","255");
  await q(pad+'[data-control$="-wifi-byte"] input').fill("32");await wait(".pixels","0");await wait(".device.redled .device-output","13%");
  console.log("Wi-Fi + BLE 3-channel independent routing, threshold and direct control passed");
  assert.deepEqual(errors,[]);
}catch(e){console.log(errors,await q("[data-log]").textContent(),await q("[data-monitor-fields]").textContent());throw e;}
finally{await b.close()}
