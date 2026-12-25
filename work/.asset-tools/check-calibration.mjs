import {chromium} from "playwright-core";
import {signInForTest} from "./login-isolated.mjs";
import assert from "node:assert/strict";
const base="http://127.0.0.1:8771";
const browser=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const p=await browser.newPage({viewport:{width:1440,height:900}});
p.setDefaultTimeout(5000);
const q=selector=>p.locator(selector),txt=s=>q(s).textContent(),click=s=>q(s).click(),fill=(s,v)=>q(s).fill(String(v));
const pet="[data-assistant-toggle]",h="[data-hardware]",panel="[data-hardware-body]",dismiss="[data-hardware-close]",adc="[data-adc-point]",calibrate=".hw-calibration summary";
const link=async(a,pin,b,pad)=>{for(const [id,x] of [[a,pin],[b,pad]])await q('[data-pin="part-'+id+':'+x+'"]').evaluate(el=>el.click())};
const ask=async msg=>{await fill("[data-assistant-question]",msg);await click("[data-assistant-send]");await q("[data-assistant-send]:enabled").waitFor({state:"attached"});};
const problems=[];p.on("pageerror",e=>problems.push(e.message));
try{
 await p.route("**/api/assistant/status",r=>r.fulfill({json:{enabled:false}}));await signInForTest(p,base);
 await p.goto(base+"/create");await click(pet);await ask("我想做自动浇水，需要哪些器件？");await click("[data-add-missing]");await click(pet);
 const links=[[1,"3V3",2,"VCC"],[1,"GND-L",2,"GND"],[1,"D35",2,"AOUT"],[1,"D19",3,"IN1"],[1,"GND-R",3,"GND"],[5,"+ 正极",3,"VCC"],[5,"− 负极",3,"GND"],[5,"+ 正极",3,"COM1"],[3,"NO1",4,"M+"],[5,"− 负极",4,"M-"]];
 for(const l of links)await link(...l);
 for(const [zero,full,comparison] of [[3200,1200,"> 2500"],[100,3100,"< 1150"]]){
   await click(h);await click(calibrate);
   for(const values of [[2000,2000],[4300,0],[zero,full]]){
     for(let i=0;i<values.length;i++)await q(adc).nth(i).fill(String(values[i]));
     await click(".hw-measure button:first-of-type");
     if(values[0]!==zero)assert.match(await txt(panel),/两个不同的整数/);
   }
   assert.match(await txt(panel),/已标定/);await p.screenshot({path:"work/qa-hw-calibration.png"});await click(dismiss);
   await click(pet);await ask("低于 35% 浇水，帮我生成代码文件");await q("[data-assistant-insert]").last().click();
   const source=await q("[data-sketch]").inputValue();assert.ok(source.includes("level "+comparison),source);
   await click("[data-start]");
   for(const [v,state] of [[30,"已通电"],[40,"未通电"]]){
     await fill("[data-level]",v);
     await p.waitForFunction(state=>document.querySelector(".pump .device-output").textContent.includes(state),state);
     assert.ok((await txt("[data-meter]")).includes("ADC "+Math.round((zero*(100-v)+full*v)/100)));
   }
   await click("[data-start]");
 }
 await p.waitForTimeout(850);await p.reload();await click(h);await click(calibrate);assert.equal(await q(adc).nth(0).inputValue(),"100");
 await click(".hw-measure button:last-of-type");assert.equal(await q(adc).nth(0).inputValue(),"");await click(dismiss);
 await p.goto(base+"/weather");await click("[data-library]>summary");await fill("[data-part-search]","BME280");await click("[data-model=bme280]");
 for(const [a,b] of [["D21","SDA"],["D22","SCL"],["3V3","VCC"],["GND-L","GND"]])await link(1,a,4,b);
 await click(h);await click(calibrate);
 await fill('[data-measured-address="part-4"]',"0x3C");await q(".hw-measure").last().locator("button").first().click();
 assert.match(await txt(panel),/同一条 I²C 总线/);assert.match(await txt(panel),/画布地址 0x76 不同/);
 await fill('[data-measured-address="part-4"]',"0x76");await q(".hw-measure").last().locator("button").first().click();
 assert.doesNotMatch(await txt(panel),/同一条 I²C 总线/);await click(dismiss);
 assert.deepEqual(problems,[]);console.log("Both ADC polarities, generated thresholds, simulated pump, saved settings, invalid inputs and I2C collision comparison passed.");
}finally{await browser.close()}

