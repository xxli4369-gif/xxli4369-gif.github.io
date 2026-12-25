import {readFile} from "node:fs/promises";
import {chromium} from "playwright-core";
import assert from "node:assert/strict";
const web=process.env.TEST_BASE||"http://127.0.0.1:8771";
const rows=(await readFile("outputs/主控清单核对.csv","utf8")).split(/\r?\n/).slice(1).map(s=>s.slice(1,-1).split('","'));
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const p=await b.newPage({viewport:{width:1440,height:900}});
const failed=[];
p.on("pageerror",err=>failed.push(err.message));
try{
 await p.goto(web+"/create?library=all");await p.locator("[data-part-search]").waitFor();
 let missing=await p.evaluate(rows=>{
   const field=document.querySelector("[data-part-search]");
   const missing=[];
   for(const [family,name,key] of rows){
      field.value=name;field.dispatchEvent(new Event("input",{bubbles:true}));
      const item=document.querySelector('[data-model="'+key+'"]');
      if(!item||item.disabled)missing.push(name);
   }
   return missing;
 },rows);
 console.log("Sheet checked",rows.length,"not found on the first search page",missing);
 await p.goto(web+"/create?library=STM32F1");
 await p.locator('select[aria-label="STM32F1 具体型号"]').focus();
 await p.locator('select[aria-label="STM32F1 具体型号"]').selectOption("stm32f103c8t6");
 await p.locator("[data-front-add]").click({timeout:3500});
 assert.equal(await p.locator(".device.stm32f103c8t6 .pin").count(),48);
 for(const [name,key,pins] of [["GD32F103","gd32f103c8t6",48],["RA4M1","part-a27ec19a3f29db79",100],["MSP430","msp430afe221ipw",24]]){
   await p.goto(web+"/create?library="+name);
   const dropdown=p.locator('select[aria-label="'+name+' 具体型号"]');
   await dropdown.focus({timeout:3500});await dropdown.selectOption(key,{timeout:3000});
   await p.locator("[data-front-add]").click({timeout:3500});
   assert.equal(await p.locator(".device."+key+" .pin").count(),pins);
 }
 for(const [key,pins] of [["nrf52840",74],["esp32-pico-d4",49],["part-acffbb99fb26ec84",200],["part-72c09b5241898e84",200],["part-26546316f044be3f",200]]){
   await p.goto(web+"/create?part="+key);assert.equal(await p.locator(".device."+key+" .pin").count(),pins);
 }
 await p.goto(web+"/create?part=pi4");
 assert.equal(await p.locator(".device.pi4 .pin").count(),40);
 await p.goto(web+"/create?part=esp32-s3");
 assert.equal(await p.locator(".device.esp32-s3 .pin").count(),57);
 assert.deepEqual(failed,[]);assert.deepEqual(missing,[]);
 console.log("Family selection and Pi 4, STM32F103C8T6 and ESP32-S3 pin counts passed.");
}finally{await b.close()}

