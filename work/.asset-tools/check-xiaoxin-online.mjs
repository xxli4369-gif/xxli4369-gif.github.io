// Live DeepSeek integration check. Use only for a configured instance with the owner's authorization.
import {chromium} from "playwright-core";
import assert from "node:assert/strict";
const base=process.env.TEST_BASE||"http://localhost:8765";
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const p=await b.newPage({viewport:{width:1440,height:904}}),errors=[];
p.setDefaultTimeout(8000);p.on('pageerror',e=>errors.push(e.message));
const q=s=>p.locator(s),last="[data-assistant-messages] [data-role=assistant]:last-child";
const ask=async text=>{
 const network=p.waitForResponse(r=>r.url().endsWith("/api/assistant/chat"),{timeout:68500});
 await q("[data-assistant-question]").fill(text);
 await q("[data-assistant-send]").click();
 const r=await network;
 console.log("Chat status",r.status());
 await q("[data-assistant-send]:enabled").waitFor();
 console.log((await q(last).textContent()).slice(0,500));
 assert.ok(r.ok());assert.doesNotMatch(await q(".assistant-heading").innerText(),/DeepSeek|本地指引/i);
};
try{
 await p.goto(base+"/create");
 await q("[data-assistant-toggle]").click();
 await p.waitForFunction(()=>document.querySelector("[data-assistant-mode]").hidden);
 await ask("我想做自动浇水项目，需要哪些器件？请推荐工作台能模拟的方案。");
 await p.waitForTimeout(350);
 await p.screenshot({path:"work/qa-online-parts.png"});
 assert.ok(await q(last+" [data-material]").count()>=3);
 await q(last+" [data-add-missing]").click();
 await ask("请根据当前画布给出接线方式和烧录环境。");
 assert.match(await q(last).textContent(),/Arduino/);
 assert.equal(await q(last+" .assistant-links li").count(),10);
 assert.match(await q(last).textContent(),/D18.*IN1/);
 assert.match(await q(last).textContent(),/适配器 \+ 正极 → 5 V 继电器模块 VCC/);
 const pairs=[["esp","3V3","soil","VCC"],["esp","GND-L","soil","GND"],["esp","D34","soil","AOUT"],["esp","D18","relay1","IN1"],["esp","GND-R","relay1","GND"],["dc5","+ 正极","relay1","VCC"],["dc5","− 负极","relay1","GND"],["dc5","+ 正极","relay1","COM1"],["relay1","NO1","pump","M+"],["dc5","− 负极","pump","M-"]];
 const pin=(m,name)=>q('.device.'+m+' [data-pin$=":'+name+'"]').evaluate(el=>el.click());
 for(const [a,x,c,y] of pairs){await pin(a,x);await pin(c,y);}
 await ask("使用刚才建议的接线，土壤湿度低于 35% 时开泵，达到后关泵。请生成适合工作台的单文件烧录代码。");
 await q(last+" [data-assistant-open]").click();
 console.log((await q("[data-code-body]").textContent()).slice(0,700));
 await p.screenshot({path:"work/qa-online-file.png"});
 await q("[data-file-insert]").click();
 await q("[data-flash]").click();
 console.log((await q("[data-log]").textContent()).slice(0,160));
 assert.equal(await q("[data-run]").isDisabled(),false);
 await q("[data-run]").click();
 for(const [percent,state] of [[34,"已通电"],[35,"未通电"],[20,"已通电"],[80,"未通电"]]){
   await q("[data-level]").fill(String(percent));
   await p.waitForFunction(t=>document.querySelector(".pump .device-output").textContent.includes(t),state);
   console.log("Soil",percent,"Pump",state);
 }
 assert.deepEqual(errors,[]);
}finally{await b.close()}
