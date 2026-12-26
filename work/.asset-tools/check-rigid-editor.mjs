import {chromium} from "playwright-core";
import assert from "node:assert/strict";
const browser=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-webgl"]});
try{
 const p=await browser.newPage({viewport:{width:1330,height:800}}),errors=[];
 p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(8500);
 const q=s=>p.locator(s),c=s=>q(s).click(), play=".we [data-play]",body="[data-payload]";
 const goto=async path=>{await p.goto((process.env.TEST_BASE||"http://127.0.0.1:8771")+path);await q(".we-canvas canvas").waitFor()};
 const until=t=>p.waitForFunction(t=>+document.querySelector(".we [data-state]").textContent.match(/([\d.]+) s/)?.[1]>=t,t);
 const num=async(k,value)=>q('.we [data-key="'+k+'"]').evaluate((n,v)=>{n.value=v;n.dispatchEvent(new Event("change"));},String(value));
  await goto("/create?stage=world");await c("[data-begin]");await c("[data-kind=box]");await num("y",.52);await num("w",3);await num("d",1.2);await num("incline",15);await p.getByRole("button",{name:/在上方放置小球/}).click();
 await c(play);await until(2.6);assert.match(await q(body).innerText(),/地面/);await c(play);
 await c(".we [data-obj=w2]");await num("y",2);await c(".we [data-env]");await num("gravity",0);await c(play);await until(.6);
 assert.match(await q(body).innerText(),/2.16 m/);await c(play);
  await goto("/create?in=pot10k&out=tt&stage=world");
  await c(".we [data-obj=w1]");await c(".we [data-delete]");await c(".we [data-add]");await c('.we [data-kind="box"]');
 await q('[aria-label="物理类型"]').selectOption("motor");await num("mass",.3);await num("thrust",12);await num("elevation",90);
 await c(play);await until(.7);
 const h=+(await q(body).innerText()).match(/高度 ([\d.]+)/)[1];assert.ok(h>.55,h+"m");
 await c(play);await num("mass",1);await c(play);await until(.7);assert.match(await q(body).innerText(),/地面/);
 await c(".we [data-back]");
 await c("[data-start]");await c("[data-stage-open]");await c(play);await until(.5);await c("[data-physics-pause]");await c(".we [data-back]");
 assert.equal(await q("#studio-workbench").getAttribute("data-running"),"true");await c("[data-start]");
 assert.deepEqual(errors,[]);console.log("OK: custom ramp, zero gravity, ESP32 + motor force, altered mass, clock handoff")
}finally{await browser.close()}
