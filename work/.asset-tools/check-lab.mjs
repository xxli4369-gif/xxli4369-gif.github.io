import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const browser=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--enable-unsafe-swiftshader"]});
const p=await browser.newPage({viewport:{width:1450,height:875}}),errors=[];
p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(9500);
const q=s=>p.locator(s),c=s=>q(s).first().click(),play=".we [data-play]",back=".we [data-back]",pause="[data-physics-pause]";
const go=async demo=>{await p.goto((process.env.TEST_BASE||"http://127.0.0.1:8771")+"/create?example="+demo+"&stage=world");await q(".we-canvas canvas").waitFor()};
const until=t=>p.waitForFunction(t=>+document.querySelector(".we [data-state]").textContent.match(/([\d.]+) s/)?.[1]>=t,t);
const num=async(k,value)=>q('.we [data-key="'+k+'"]').first().evaluate((n,v)=>{n.value=v;n.dispatchEvent(new Event("change"));},String(value));
const motor=async()=>{const v=await q("[data-reading=motor]").innerText();const [,rpm,amps,torque,temp]=v.match(/(-?[\d.]+) rpm · (-?[\d.]+) A\s+(-?[\d.]+) N·m · ([\d.]+) °C/);return [+rpm,+amps,+torque,+temp]};
const pack=async()=>{const v=await q("[data-reading=source]").first().innerText();return +v.match(/([\d.]+) V ·/)[1]};
try{
 await go("dyno");await c(play);await until(2.4);await c(pause);
 const free=await motor(),normal=await pack();console.log("moving: rpm A Nm C V",free,normal);assert.ok(free[0]>45&&free[1]>.01);
 const gear=await q("[data-reading=joint]").allTextContents();assert.equal(gear.length,2);const rates=gear.map(s=>+s.match(/(-?[\d.]+) rpm/)[1]);assert.ok(Math.abs(rates[0]+2*rates[1])<.2);
 await p.screenshot({path:"work/dyno-check.png"});
 await c(pause);await c("[data-lock-motor]");await until(4.2);await c(pause);
 const blocked=await motor(),sagged=await pack();console.log("locked: rpm A Nm C V",blocked,sagged);
 assert.ok(blocked[0]===0&&blocked[1]>free[1]&&blocked[3]>free[3]&&sagged<normal);
 await c(".we-compare summary");await q(".we-compare textarea").fill("0.3,1\n0.5,2\n1,5");
 await p.getByRole("button",{name:"计算偏差"}).click();assert.match(await q(".we-compare").innerText(),/对齐 3 点/);
 const fetching=p.waitForEvent("download");await p.getByRole("button",{name:"导出运行数据 CSV"}).click();
 const text=await readFile(await (await fetching).path(),"utf8");assert.ok(text.includes("N·m")&&text.split("\n").length>40);
 await c(play);await c(".we [data-env]");await num("soc",0);await c(play);await until(1.1);
 assert.ok((await motor())[0]===0);assert.match(await q(".we-results").innerText(),/电量耗尽/);console.log("battery cutoff, calibration, CSV passed");
 await go("quad");await c(play);await until(.5);
 await q(".we-remote input").first().evaluate(n=>{n.value=58;n.dispatchEvent(new Event("change"))});
 await until(1.7);const flight=await q("[data-reading=flight]").innerText();console.log(flight);assert.ok(+flight.match(/升力 ([\d.]+)/)[1]>9);
 await p.screenshot({path:"work/flight-physics.png"});
 await c(back);await c("[data-delete-wire]");await q(".wire-row").filter({hasText:"VBAT"}).locator("button").first().click();await c("[data-stage-open]");await c(play);await until(1.35);
 assert.match(await q("[data-reading=flight]").innerText(),/升力 0.00 N/);
 await go("room");await q(".we-tree button").filter({hasText:"气温"}).click();await num("bias",-7);await c(play);await until(2.8);
 assert.match(await q(".we-feedback").innerText(),/22 °C/);assert.match(await q(".we-feedback").innerText(),/通风扇\s+0%/);
 console.log("VBAT open circuit and DHT bias reaching fan control passed");
 await p.setViewportSize({width:390,height:844});await go("dyno");await c(play);await until(.5);await c(".we [data-props]");await c("[data-lock-motor]");await until(1.8);
 assert.equal((await motor())[0],0);assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.deepEqual(errors,[]);console.log("mobile passed")
}catch(err){console.log(errors, (await q(".we-side").textContent({timeout:600}).catch(()=>"")).slice(-325));throw err}finally{await browser.close()}

