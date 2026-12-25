import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {signInForTest} from "./login-isolated.mjs";
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"});
const base=process.env.TEST_BASE||"http://127.0.0.1:8771";
const errors=[];
try{
for(const mobile of [false,true]){
const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1370,height:858},isMobile:mobile,hasTouch:mobile});
p.on("pageerror",e=>{errors.push(e.message);console.log(e.message)});p.setDefaultTimeout(4100);
if(base.endsWith(":8771")&&!mobile)await signInForTest(p,base);
const q=s=>p.locator(s),click=s=>mobile?q(s).tap():q(s).click(),picker=q('#wire-picker'),list=()=>q(".wire-row span").allTextContents();
await p.goto(base+"/car");await q("[data-delete-wire]:enabled").waitFor();
await click("[data-delete-wire]");await picker.waitFor();
const initial=await list(),code=await q("[data-sketch]").inputValue();
assert.equal(initial.length,23);
const index=9,selector='[data-wire-index="'+index+'"]';
if(!mobile){await q(selector).hover();assert.equal(await q(".wires .traced").getAttribute("data-path-index"),String(index));}
await q("[data-wire-search]").fill(initial[index].split(" · ").at(-1));
assert.ok(await q(selector).isVisible());
await p.screenshot({path:"work/wire-"+(mobile?"mobile":"list")+".png"});
await click(selector);await picker.waitFor({state:"hidden"});
const after=initial.toSpliced(index,1);
assert.deepEqual(await list(),after);
assert.equal(await q("[data-sketch]").inputValue(),code);
assert.equal(await q(".wires path").count(),22);
await click("[data-undo]");assert.deepEqual(await list(),initial);
await click("[data-redo]");assert.deepEqual(await list(),after);
await p.waitForTimeout(220);
const point=await p.evaluate(()=>{
 const scene=document.querySelector(".scene"),rect=scene.getBoundingClientRect();
 for(const path of document.querySelectorAll(".wires path")){
   for(let t=.25;t<.95;t+=.08){
     const {x,y}=path.getPointAtLength(t*path.getTotalLength()).matrixTransform(path.getScreenCTM());
     if(x<rect.left+20||x>rect.right-20||y<rect.top+20||y>rect.bottom-20||[-11,0,11].some(a=>[-11,0,11].some(b=>document.elementFromPoint(x+a,y+b)!==scene)))continue;
     return [x,y,path.dataset.pathIndex];
   }
 }
});
assert.ok(point);const [x,y,hit]=point;
if(mobile)await p.touchscreen.tap(x,y);else await p.mouse.click(x,y);
await picker.waitFor();
assert.ok(await q('[data-wire-index="'+hit+'"]').isVisible());assert.equal(await q("[data-wire-search]").isVisible(),false);
await p.screenshot({path:"work/wire-"+(mobile?"touch":"pick")+".png"});
await click('[data-wire-index="'+hit+'"]');
const final=after.toSpliced(Number(hit),1);
assert.deepEqual(await list(),final);
await click("[data-delete-wire]");
await click("[data-close-wire]");assert.deepEqual(await list(),final);
if(!mobile){
 await click("[data-delete-wire]");await p.keyboard.press("Escape");assert.ok(!await picker.isVisible());
 await p.mouse.move(x,y);await p.mouse.down();await p.mouse.move(x+62,y+35,{steps:9});await p.mouse.up();assert.ok(!await picker.isVisible());
 if(base.endsWith(":8771")){
   await p.waitForFunction(()=>document.querySelector("[data-save-status]").textContent.includes("已同步"));
   await p.goto(base+"/projects");await p.locator(".project-row .open-demo").first().click();await q("[data-stage-exit]").click();assert.deepEqual(await list(),final);
 }
}
assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
if(!mobile){
 await p.goto(base+"/create?in=pot10k&out=servo");
 await click("[data-start]");
 await q("[data-level]").first().evaluate(el=>{el.value=100;el.dispatchEvent(new Event("input",{bubbles:true}));});
 await p.waitForFunction(()=>document.querySelector(".servo .device-output").textContent==="180°");
 await click("[data-delete-wire]");await q("[data-wire-search]").fill("PWM");
 assert.equal(await q(".wire-row:visible").count(),1);
 await click(".wire-row:visible button");
 assert.equal(await q(".servo .device-output").textContent(),"等待 PWM");
 assert.equal(await q(".wires path").count(),6);
 console.log("Live servo PWM disconnection passed");
}
await p.goto(base+"/create");await q("[data-delete-wire]").waitFor();assert.ok(await q("[data-delete-wire]").isDisabled());
console.log(mobile?"Touch":"Desktop","filtered middle deletion, undo / redo, canvas targeting, close and empty state passed.");
await p.close();
}
assert.deepEqual(errors,[]);
}finally{await b.close()}

