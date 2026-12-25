import {chromium} from "playwright-core";
import assert from "node:assert/strict";
const browser=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-webgl"]});
const p=await browser.newPage({viewport:{width:1440,height:930}});
const errors=[];p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(9000);
const q=s=>p.locator(s),base=process.env.TEST_BASE||"http://localhost:8765";
const open=s=>p.goto(base+s),shot=k=>p.screenshot({path:"work/.asset-tools/cache/spec-"+k+".png"});
const click=s=>q(s).first().click(), filter=term=>q("[data-part-search]").fill(term);
const play=".we [data-play]";
try{
 await open("/library");await q(".component").first().waitFor();
 await q("#library select").selectOption("#参数参与计算");
 await q("#library input").fill("Pololu");
 assert.equal(await q(".component").count(),1);
 assert.match(await q(".component").first().innerText(),/参数参与计算/);
 await open("/create?library=all");await filter("STM32F103C8T6");
 await click('[data-spec=stm32f103c8t6] > summary');
 const spec=q('[data-spec=stm32f103c8t6]');
 assert.match(await spec.innerText(),/Flash 64 KB/);assert.equal(await spec.locator("a").count(),2);
 await shot("dialog");
 await open("/create?example=bme280&stage=world");
 await q(".we-canvas canvas").waitFor();
 await click(".we [data-specs] > summary");await click(".we [data-spec=bme280] summary");
 assert.match(await q(".we [data-spec=bme280]").innerText(),/1.8 μA/);
 await shot("source");
 const probe=q(".we [data-obj]").filter({hasText:/湿度/}).first();
 await probe.click();
 const per=q('.we input[data-key="period"]');
 assert.equal(await per.inputValue(),"1000");
 await per.evaluate(n=>{n.value=0;n.dispatchEvent(new Event("change"))});
 assert.equal(await per.inputValue(),"0");
 await p.getByRole("button",{name:"恢复型号参数"}).click();
 assert.equal(await per.inputValue(),"1000");
 await click(play);
 await q(".we-meter").waitFor({state:"attached"});
 await p.waitForFunction(()=>document.querySelector("[data-reading=supply-check]")?.textContent.includes("3.300"));
 await click(".we-meter summary");
 const v=q(".we [data-reading=supply-check]").filter({hasText:/BME280/});
 assert.match(await v.first().innerText(),/0.0018 mA/);
 console.log("BME280 supply and overrides OK");
 await open("/create?part=stm32f103c8t6&stage=world");await q(".we-canvas canvas").waitFor();
 await click(play);await p.waitForFunction(()=>document.querySelector("[data-reading=supply-check]")?.textContent.includes("未检测"));
 console.log("unpowered MCU OK");
 const add=async(key,term)=>{
   if(!await q("[data-library]").evaluate(n=>n.open))await click("[data-library]>summary");
   await filter(term);await click('[data-model="'+key+'"]');
 };
 const pin=(id,name)=>q('[data-pin="part-'+id+':'+name+'"]').evaluate(b=>b.click());
 await open("/create?library=all");await add("pololu2381","2381");await add("aa4","aa4");
 await pin(1,"M+");await pin(2,"+ 正极");await pin(1,"M-");await pin(2,"− 负极");
 await click("[data-stage-open]");await q(".we-canvas canvas").waitFor();await click(play);
 await p.waitForFunction(()=>parseFloat(document.querySelector("[data-reading=motor]")?.textContent.match(/(\d+) rpm/)?.[1])>160);
 console.log("powered DC motor without a controller OK");
 await open("/create?example=dyno&stage=world");await q(".we-canvas canvas").waitFor();await click(play);
 await p.waitForFunction(()=>document.querySelector("[data-reading=bridge]")?.textContent.includes("压降"));
 console.log(await q("[data-reading=bridge]").first().innerText());
 await shot("dyno");
 for(const [id,needle] of [["acs712","OUT"],["acs758","OUT"],["ina3221","IN3"],["2n3904","导通估计"],["ao3400","导通估计"],["ld1117","输出"],["1n4001","1N4001"],["hc08","1Y"]]){
   await open("/create?example="+id+"&stage=world");await q(".we-canvas canvas").waitFor();await click(play);
   await p.waitForFunction(word=>document.querySelector(".we-circuit")?.textContent.includes(word),needle);
   if(id==="ina3221")assert.equal(await q(".we-circuit [data-reading=meter]").count(),3);
   await shot(id);console.log("Passed",id);
 }
 for(const id of ["ina219","ina226","ina228","ina229","ina238","ina260"]){
   await open("/create?example="+id+"&stage=world");await q(".we-canvas canvas").waitFor();
   await click(play);
   await p.waitForFunction(()=>document.querySelector("[data-reading=meter]")?.textContent.includes("22.7"));
   const reading=await q("[data-reading=meter]").first().innerText();
   assert.match(reading,/0\.113\d W/);console.log(reading);
   const svg=q(".we-wiring");
   assert.equal(await svg.locator("image").count(),3);
   assert.equal(await svg.locator("path").count(),5);
   assert.match(await q(".we-chart select option:checked").innerText(),/测量电流/);
   if(id==="ina219"){
     await p.waitForTimeout(850);await shot(id);
     const box=await svg.getAttribute("viewBox");
     await click(".we [data-plus]");assert.notEqual(await svg.getAttribute("viewBox"),box);
     await click(".we [data-camera=normal]");assert.equal(await svg.getAttribute("viewBox"),box);
   }
 }
 for(const [key,mv] of [["lm35",250],["tmp36",750]]){
   await open("/create?example="+key+"&stage=world");await q(".we-canvas canvas").waitFor();
   await click(".we [data-env]");
   await q('.we input[data-key="temp"]').evaluate(n=>{n.value=25;n.dispatchEvent(new Event("change"))});
   await click(play);
   await p.waitForFunction(mv=>document.querySelector(".we-value")?.textContent.includes(mv+".0"),mv);
   const raw=Math.round(mv*4095/3300);
   await p.waitForFunction(raw=>document.querySelector("[data-log]").textContent.includes(String(raw)),raw);
   console.log(key,await q(".we-value").textContent(),await q("[data-log]").textContent());
   await p.waitForFunction(raw=>document.querySelector(".we-circuit [data-reading=serial]")?.textContent.includes(String(raw)),raw);
   await shot(key);
 }
 await p.setViewportSize({width:390,height:844});
 await open("/create?example=ina219&stage=world");await q(".we-wiring").waitFor();
 await click(play);
 await p.waitForFunction(()=>document.querySelector(".we-circuit [data-reading=meter]")?.textContent.includes("22.7"));
 await shot("ina219-mobile");
 const bounds=await q(".we-wiring").boundingBox();assert.ok(bounds.x>=0 && bounds.x+bounds.width<=390 && bounds.height>=145);
 await click(".we [data-back]");await q(".we").waitFor({state:"detached"});
 await q(".device.ina219 .photo img").evaluate(im=>im.decode());
 await shot("ina219-bench");
 assert.deepEqual(errors,[]);
} catch(e){console.error(errors,await q("body").innerText().then(x=>x.slice(-290)));await shot("error");throw e;}finally{await browser.close()}

