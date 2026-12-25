import {chromium} from "playwright-core";
import assert from "node:assert/strict";
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--enable-unsafe-swiftshader"]});
try{
const p=await b.newPage({viewport:{width:1440,height:870}});p.setDefaultTimeout(5500);
const q=s=>p.locator(s);
p.on("pageerror",e=>console.log("error",e.message,e.stack?.slice(0,200)));
await p.goto((process.env.TEST_BASE||"http://127.0.0.1:8771")+"/create?example=room&stage=world");
await q(".we-canvas canvas").waitFor();
await p.waitForTimeout(520);await q(".we [data-play]").click();await p.waitForTimeout(1150);
console.log((await q(".we-side").innerText()).slice(0,240),await q(".we [data-message]").innerText());
await p.screenshot({path:"work/world-room.png"});
if(!await q(".we-feedback").count()) console.log((await q("[data-sketch]").inputValue()).slice(-950));
assert.match(await q(".we-feedback").innerText(),/90°/);
await q(".we [data-key=temp]").fill("21");await q(".we [data-key=temp]").blur();
await q('.we [data-camera=top]').click();await p.waitForTimeout(255);
const f=await q('.we-canvas').boundingBox(),unit=Math.min(f.width/8,f.height/6)/1.11;
await p.mouse.move(f.x+f.width*.5+1.04*unit,f.y+f.height*.5+1.96*unit);
await p.mouse.down();await p.mouse.move(f.x+f.width*.5+3.1*unit,f.y+f.height*.5+2.1*unit,{steps:12});await p.mouse.up();
await p.waitForTimeout(2450);const result=await q(".we-feedback").innerText();console.log(result);
assert.match(result,/无目标/);assert.match(result,/通风扇\s+0%/);assert.match(result,/舵机门\s+0°/);assert.match(result,/入室照明\s+0%/);
await q('.we [data-camera=normal]').click();await q(".we [data-play]").click();await q(".we [data-add]").click();await p.waitForTimeout(400);
await p.screenshot({path:"work/world-palette.png"});
}finally {await b.close();}
