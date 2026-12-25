import {chromium} from "playwright-core";
import {readFile} from "node:fs/promises";
import assert from "node:assert/strict";
import {settings,fitRun,compareRun} from "../project-results/stage-model.js";
const config=settings();
for (const [duty,actual,target] of [[100,16,"fill"],[0,5,"drain"]]){
  const trace=Array.from({length:41},(_,i)=>{
    const t=i/10;
    return [t,0,0,0,0,0,35+(duty?10:-3)*t,duty,0,0,0,0];
  });
  const csv=trace.map(([t])=>t+","+(35+(duty?13:-5)*t)).join("\n");
  const {points}=compareRun(trace,csv,6);
  const value=fitRun("tank",6,points,trace,config);
  assert.equal(value.name,target);assert.equal(value.value,actual);
  assert.ok(value.after<1e-8);
  trace[13][7]=40;assert.equal(fitRun("tank",6,points,trace,config),null);
}
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-webgl"]});
try{
 const p=await b.newPage({viewport:{width:1360,height:850},acceptDownloads:true});
 p.setDefaultTimeout(5000);
 const el=s=>p.locator(s), click=s=>el(s).click();
 const btn=name=>p.getByRole("button",{name,exact:true}).click();
 await p.goto("http://127.0.0.1:8771/car?stage=rover");
 await click("[data-stage-reset]");await click("[data-direction=forward]");
 await p.waitForFunction(()=>parseFloat(document.querySelector(".stage-stats div:nth-child(2) strong").innerText)>.55);
 await p.waitForTimeout(1000);await click("[data-stage-pause]");
 await btn("绑定与参数");
 const download=p.waitForEvent("download");await click(".stage-export");
 const matrix=(await readFile(await (await download).path(),"utf8")).trim().split("\n").slice(1).map(s=>s.split(",").map(Number));
 const raw=matrix.map(r=>r[0]+","+(r[11]*1.2/1.45).toFixed(4)).join("\n");
 await click(".stage-compare summary");await el(".stage-compare textarea").fill(raw);await btn("计算偏差");
 await el(".stage-fit").waitFor();
 assert.match(await el(".stage-fit").textContent(),/1.45 → 1.2/);
 const speed=el("[data-stage-param=speed]");
 await btn("应用建议值");assert.equal(await speed.inputValue(),"1.2");
 await btn("撤销参数修改");assert.equal(await speed.inputValue(),"1.45");
 await btn("应用建议值");await click("[data-stage-reset]");
 assert.equal(await el(".stage-compare textarea").inputValue(),raw);
 assert.equal(await speed.inputValue(),"1.2");
 console.log("Synthetic rover and tank calibration, invalid inputs, apply, undo and retained measurements passed.");
}finally{await b.close();}

