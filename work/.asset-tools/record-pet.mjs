import {chromium} from "playwright-core";
import {copyFile} from "node:fs/promises";
import assert from "node:assert/strict";
const base=process.env.TEST_BASE||"http://127.0.0.1:8765";
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const size={width:1280,height:800};
const context=await b.newContext({viewport:size,recordVideo:{dir:"work/assistant/preview",size}});
const p=await context.newPage(),video=p.video();
p.setDefaultTimeout(5000);
let sent=false;
await p.route("**/api/assistant/chat",r=>{sent=true;return r.abort()});
// Playwright screencasts omit the system pointer. Show a cursor for the recording only.
await p.addInitScript(()=>{
  document.addEventListener("DOMContentLoaded",()=>{
    const pointer=document.createElement("div");
    pointer.style.cssText="pointer-events:none;position:fixed;left:0;top:0;z-index:100000;display:none;filter:drop-shadow(0 1px 2px #0003)";
    pointer.innerHTML='<svg width="22" height="26" viewBox="0 0 22 26"><path stroke="#fff" stroke-width="1.5" stroke-linejoin="round" fill="#16191c" d="M1,1 L2,22 L7,16 L11,24 L15,22 L11,14 L19,14 Z"/></svg>';
    document.body.appendChild(pointer);
    window.addEventListener("pointermove",e=>{
      pointer.style.display="block";
      pointer.style.transform="translate("+(e.clientX-1)+"px,"+(e.clientY-1)+"px)";
    });
    window.addEventListener("pointerdown",()=>{
      const spot=document.createElement("div");
      spot.style.cssText="position:absolute;left:-14px;top:-14px;width:28px;height:28px;border-radius:50%;border:2px solid #007aff;background:#007aff1f";
      pointer.append(spot);
      spot.animate([{transform:"scale(.4)",opacity:.9},{transform:"scale(1.4)",opacity:0}],{duration:380,easing:"ease-out"}).onfinish=()=>spot.remove();
    });
  });
});
const wait=n=>p.waitForTimeout(n);
const mid=async selector=>{const r=await p.locator(selector).boundingBox();return [r.x+r.width/2,r.y+r.height/2];};
let x=1065,y=210;
async function go(a,b,ms,bend=0){
  const start=performance.now();let t=0;
  while(t<1){
    t=Math.min(1,(performance.now()-start)/ms);
    const u=t*t*(3-2*t);
    await p.mouse.move(x+(a-x)*u,y+(b-y)*u+bend*Math.sin(u*Math.PI));
    if(t<1)await wait(15);
  }
  x=a;y=b;
}
const click=async()=>{await p.mouse.down();await wait(100);await p.mouse.up()};
const pet="[data-assistant-toggle]";
try{
  await p.goto(base+"/weather");
  await p.locator("[data-start]").waitFor();
  await p.mouse.move(x,y);
  await go(...await mid("[data-start]"),450);
  await click();
  await go(570,392,850,-90);
  await wait(900);
  await go(140,610,740,-80);
  await wait(480);
  await go(...await mid(pet),1050,25);
  await wait(790);
  await p.mouse.down();await wait(130);
  await go(761,222,1750,-55);
  await wait(120);await p.mouse.up();await wait(540);
  await go(1045,335,530);await wait(420);
  await go(...await mid(pet),490);await click();await wait(520);
  assert.ok(await p.locator(".assistant-panel").isVisible());
  await go(...await mid("[data-assistant-context]"),510);
  await wait(470);await click();
  await go(1247,540,610);
  await wait(1550);
  await p.screenshot({path:"work/qa-pet-context.png"});
  await go(...await mid("[data-assistant-close]"),550);
  await click();await wait(540);
  await go(...await mid(pet),630);
  await p.mouse.down();await wait(90);await go(794,677,1310,-40);await p.mouse.up();
  await go(656,740,435);await wait(1050);
  assert.ok(!sent);
}finally{await context.close();await b.close()}
await copyFile(await video.path(),"outputs/小芯星轨助手演示.webm");
console.log("Recorded weather workbench, hover, drag, panel and local circuit summary.");

