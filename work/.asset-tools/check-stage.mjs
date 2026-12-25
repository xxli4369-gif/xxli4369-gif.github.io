import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {signInForTest} from "./login-isolated.mjs";
import {compareRun,pilot,advance,settings,createWorld,validSnapshot,snapshot} from "../project-results/stage-model.js";
const base="http://127.0.0.1:8771";
const result=compareRun([[0,2],[1,6],[2,10]],"0,2\n0.5,3\n1,8\n3,0",1);
assert.equal(result.mean,1);assert.equal(result.peak,2);assert.equal(result.ignored,1);
const cfg=settings({speed:2}),w=createWorld("rover");
for(let i=0;i<3000;i++){
 const d=pilot(w,cfg);if(d==="done")break;
 const [l,r]=({forward:[65,65],left:[-65,65],right:[65,-65]})[d];
 advance(w,cfg,[l,r,0,0],1/90);
}
assert.equal(w.goal,4);assert.ok(validSnapshot(snapshot(w,cfg,true,false)));
assert.ok(!validSnapshot({...snapshot(w,cfg,true,false),route:[[1000,1]]}));
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--enable-unsafe-swiftshader"]});
const p=await b.newPage({viewport:{width:1440,height:900},acceptDownloads:true}),phone=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const q=s=>p.locator(s),m=s=>phone.locator(s),click=s=>q(s).click(),text=s=>q(s).textContent();
const failures=[];
for(const pg of [p,phone]){pg.on("pageerror",e=>failures.push(e.message));pg.setDefaultTimeout(7000);}
const go=async url=>{await p.goto(base+url);await q(".stage-canvas canvas").waitFor();await q("[data-view=normal]").waitFor();};
const wait=(pg,s,str,timeout=7000)=>pg.waitForFunction(([s,str])=>document.querySelector(s)?.textContent.includes(str),[s,str],{timeout});
const metric=i=>".stage-stats div:nth-child("+i+") strong";
const read=async i=>parseFloat(await text(metric(i)));
const adjust=(el,v)=>el.evaluate((node,v)=>{node.value=v;node.dispatchEvent(new Event("change"));},v);
const exit="[data-stage-exit]",reset="[data-stage-reset]",cruise="[data-cruise]",pause="[data-stage-pause]";
try{
 await signInForTest(p,base);
 await go("/car?stage=rover");assert.equal(await q("[data-stage-mode]").inputValue(),"rover");
 const code=await q("[data-sketch]").inputValue();
 await click("[data-stage-share]");await click("[data-share-start]");await q("[data-grant]:enabled").waitFor();
 const view=await q("[data-share-url]").inputValue();await phone.goto(view);await m("[data-stage-map]").waitFor();assert.ok(!await m("[data-remote-controls]").isVisible());
 await click("[data-grant]");await q('[data-grant][aria-pressed=true]').waitFor();
 await phone.goto(await q("[data-share-url]").inputValue());await m(".drive-1").click();await wait(phone,"[data-command-status]","已接收");
 await wait(p,".stage-readout","正转");
 await phone.screenshot({path:"work/sim-phone.png"});await p.waitForTimeout(800);
 assert.ok(await read(2)>.15);
 await click("[data-grant]");await wait(phone,"[data-command-status]","已失效");
 await click("[data-share-stop]");await click("[data-monitor-close]");console.log("Phone: read-only, authorized drive, live view, revoke passed");
 await click(reset);
 await click(".stage-tabs button:last-child");await q("[data-stage-param=speed]").fill("3");await q("[data-stage-param=speed]").blur();await click(".stage-tabs button:first-child");
 await click(cruise);await wait(p,".stage-status","最后一个航点",45000);assert.equal(await text(metric(4)),"4/4");
 await click(pause);
 const csv=p.waitForEvent("download");await click(".stage-tabs button:last-child");await click(".stage-export");assert.ok((await readFile(await (await csv).path(),"utf8")).split("\n").length>50);
 await click(".stage-compare summary");await q(".stage-compare textarea").fill("0,0\n1,1.5\n2,3.2");
 await p.getByRole("button",{name:"计算偏差"}).click();await wait(p,".compare-result","已对齐 3");
 await p.screenshot({path:"work/sim-comparison.png"});await click(pause);
 await click(".stage-tabs button:first-child");await click(reset);
 await q(".stage-check input").last().check();await click(cruise);await wait(p,".stage-status","黑线");await wait(p,".stage-readout","停止 / 停止");
 assert.ok(await read(2)<3);console.log("Actual drive outputs reached all 4 waypoints, CSV exported and line feedback stopped car");
 await click(reset);
 await click("[data-edit=route]");await p.waitForTimeout(200);
 const surf=await q(".stage-canvas canvas").boundingBox();
 await p.mouse.click(surf.x+surf.width*.46,surf.y+surf.height*.4);await click("[data-edit=route]");await wait(p,metric(4),"0/5");
 await click(pause);const before=await read(2);await p.waitForTimeout(300);assert.equal(await read(2),before);
 await click(exit);assert.equal(await q("[data-sketch]").inputValue(),code);assert.equal(await q("[data-wire-index]").count(),23);
 await wait(p,"[data-save-status]","已同步");await p.goto(base+"/projects");await q(".project-row .open-demo").first().click();await wait(p,metric(4),"0/5");await click(exit);
 await q('[data-wire-index="21"]').evaluate(e=>e.click());await click("[data-stage-open]");await click("[data-direction=forward]");await wait(p,".stage-readout","正转 65% / 停止");
 await p.waitForTimeout(800);assert.ok(await read(3)>1);console.log("Scene persisted, code and wiring preserved; disconnected wheel changed heading");
 await go("/create?example=quad&stage=flight");await p.getByRole("button",{name:"清空障碍"}).click();await adjust(q(".stage-inputs input").first(),62);await p.waitForTimeout(1400);assert.ok(await read(1)>.05);
 await click("[data-direction=forward]");await p.waitForTimeout(850);assert.ok(await read(2)>.05);await adjust(q(".stage-inputs input").first(),0);await wait(p,metric(1),"0.00 m");
 await go("/create?example=pca9685&stage=arm");await adjust(q(".stage-inputs input").first(),80);await p.waitForTimeout(1350);assert.ok(await read(1)>115&&await read(2)<70);
 await go("/create?example=relay&stage=tank");await wait(p,".stage-readout","已通电");await wait(p,".stage-readout","未通电");
 console.log("Virtual PWM flight, real servo model changes, level feedback passed");
 await go("/weather?stage=bench");await wait(p,".stage-readout","ESP32");await click(exit);await q("[data-language]").selectOption("MicroPython");await click("[data-stage-open]");
 await wait(p,"[data-stage-state]","项目未运行");assert.equal(await q("[data-stage-source]").count(),0);await q("[data-stage-mode]").selectOption("rover");assert.ok(await q("[data-cruise]").isDisabled());assert.equal(await read(2),0);
 await p.setViewportSize({width:390,height:844});await p.screenshot({path:"work/sim-mobile.png"});assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await click(exit);await p.screenshot({path:"work/sim-mobilework.png"});
 assert.deepEqual(failures,[]);console.log("Bench output, unsupported source remains stationary and mobile passed");
}catch(e){console.log(await p.locator(".sim-stage").allInnerTexts().then(a=>a[0]?.slice(-440)),failures);throw e}
finally{await b.close()}

