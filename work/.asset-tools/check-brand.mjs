import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const base=process.env.TEST_BASE||'http://localhost:8765',err=[];
try{
 const p=await b.newPage({viewport:{width:1366,height:768}});
 p.setDefaultTimeout(5000);p.on("pageerror",error=>err.push(error.message));
 const q=s=>p.locator(s);
 let calls=0;
 await p.route("**/api/assistant/chat",async r=>{
   calls++;
   if(calls===2)return r.fulfill({status:503,json:{error:"Service unavailable"}});
   await r.fulfill({json:{text:"测试答复"+calls}});
 });
 const brand=await p.request.get(base+"/brand.svg");
 assert.ok(brand.ok()&&brand.headers()["content-type"].includes("image/svg+xml"));
 for(const path of ["/","/projects","/library","/explore","/admin","/ble","/weather","/car","/signals","/create"]){
   await p.goto(base+path);assert.equal(await q('link[rel="icon"]').getAttribute('href'),'/brand.svg');
   const logo=q(".brand-mark,.site-mark,.studio-mark svg").first();
   assert.ok(await logo.evaluate(e=>e.tagName==="svg"?e.getBoundingClientRect().width>25:e.naturalWidth>0),path);
   if(path==="/"){
     await p.screenshot({path:'work/qa-brand-home.png',clip:{x:0,y:0,width:1366,height:100}});
     await q("[data-login]").click();assert.ok(await q("#auth .badge").evaluate(e=>e.naturalWidth>0));await p.keyboard.press('Escape');
   }
   for(const width of [320,390,1366]){
     await p.setViewportSize({width,height:768});
     if(!await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))err.push("overflow "+path+" "+width);
   }
 }
 await q("[data-assistant-toggle]").click();
 await p.waitForFunction(()=>document.querySelector("[data-assistant-mode]").hidden);
 const check=async()=>assert.doesNotMatch(await q(".assistant-heading").innerText(),/DeepSeek|已连接|已配置|本地指引/i);
 await check();
 await p.screenshot({path:"work/qa-brand-chat.png"});
 for(const question of ["请介绍一下物联网项目","给我推荐几个不同的物联网项目","介绍一个创意的入门项目"]){
   await q("[data-assistant-question]").fill(question);await q("[data-assistant-send]").click();
   await q("[data-assistant-send]:enabled").waitFor();
   const msg=await q("[data-assistant-messages] [data-role=assistant]").last().innerText();
   assert.ok(msg.includes(calls===2?"在线服务暂时不可用":"测试答复"+calls));
   await check();await q("[data-assistant-close]").click();await q("[data-assistant-toggle]").click();await check();
 }
 assert.equal(calls,3);assert.deepEqual(err,[]);
 console.log("10 site routes and brand marks, login, responsive widths and assistant mock response, fallback and recovery passed.");
}finally{await b.close()}
