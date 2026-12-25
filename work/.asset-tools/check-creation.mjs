import { chromium } from 'playwright-core';
import assert from "node:assert/strict";
import {readFile} from 'node:fs/promises';
const browser=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const p=await browser.newPage({viewport:{width:1366,height:768}});
const errors=[];
p.on("pageerror",e=>errors.push(String(e)));
const base=process.env.TEST_BASE||"http://127.0.0.1:8771";
const goto=path=>p.goto(base+path,{waitUntil:"load"});
const q=s=>p.locator(s);
const read=s=>q(s).textContent();
const send=(s,v)=>q(s).evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event('input',{bubbles:true}));},v);
const click=s=>q(s).click({timeout:2500});
const run=()=>click('[data-start]');
const state=()=>read('[data-log]');
const output=s=>read('.device.'+s+' .device-output');
import {signInForTest} from "./login-isolated.mjs";
try{
await goto('/create');
await click('[data-files]');await click('[data-recompose]');
const [ins,,outs]=await p.evaluate(()=>[...document.querySelectorAll("[data-rules] section:first-child select")].map(sel=>[...sel.options].map(o=>o.value)));
let count=0;
for(const input of ins) for (const output of outs) {
  await goto('/create?in='+input+'&out='+output);
  await q('[data-start]').evaluate(b=>b.click());
  const info=await p.evaluate(()=>[document.querySelector('[data-log]').textContent,document.querySelector('#studio-workbench').dataset.running,document.querySelectorAll('.wires path').length]);
  assert.equal(info[1],"true", input+" => "+output+" "+info[0]);
  assert.ok(info[0].includes("串口"),info[0]);
  const v=Number(info[0].split(" · ")[1]);
  if(input==="pot10k")assert.equal(v,2048);
  if(input==="ldr")assert.ok(v>0&&v<4095);
  if(input==="dht11")assert.equal(v,26.5);
  if(input==="humidity")assert.equal(v,58);
  if(output==="oled")assert.ok((await read('.pixels')).includes(String(v)));
  if(output==="servo")assert.match(await read('.servo .device-output'),/°/);
  if(output==="redled"&&v>0)assert.match(await read('.redled .device-output'),/点亮/);
  if(output==="tt"&&v>0)assert.match(await read('.tt .device-output'),/正转/);
  if(output==="ps1240"&&v>0)assert.match(await read('.ps1240 .device-output'),/Hz/);
  count++;
}
console.log(count,'combinations running');
await goto('/create?in=button6&out=redled');
await run();
assert.equal(await output("redled"),"");
const pad=await q('.press-pad').boundingBox();
await p.mouse.move(pad.x+10,pad.y+10);
await p.mouse.down();await p.waitForTimeout(180);
assert.match(await output("redled"),/100%/);
await p.mouse.up();await p.waitForTimeout(180);
assert.equal(await output("redled"),"");
await run();
await q('[data-sketch]').fill('const int led = 18;\nvoid setup(){ pinMode(led, OUTPUT); }\nvoid loop(){digitalWrite(led,HIGH);delay(500);digitalWrite(led,LOW);delay(500);}');
await run();assert.match(await output("redled"),/100%/);await p.waitForTimeout(600);assert.equal(await output("redled"),"");
await run();
await q('[data-sketch]').fill('void setup(){} void loop(){ window.alert(1); }');
await run();assert.match(await state(),/不支持/);assert.equal(await q('#studio-workbench').getAttribute("data-running"),'false');
await signInForTest(p,base);
await goto('/create?in=pot10k&out=servo');
await run();await send('[data-level]',100);await p.waitForTimeout(200);assert.equal(await output('servo'),'180°');
await q('[data-wire-index="3"]').evaluate(b=>b.click());assert.equal(await output('servo'),'等待 PWM');
await click('[data-undo]');assert.equal(await q('.wires path').count(),7);
await run();assert.equal(await output('servo'),'180°');
await run();
await q('[data-sketch]').fill((await q('[data-sketch]').inputValue()).replace("0, 180","0, 120"));
await run();assert.equal(await output('servo'),'120°');
await click('[data-project-name]');await q('[data-title]').fill('自建旋钮');await click('[data-save]');
const dl=p.waitForEvent('download');await click('[data-export]');const file=await (await dl).path();
const doc=JSON.parse(await readFile(file,'utf8'));assert.equal(doc.parts.length,4);assert.equal(doc.wires.length,7);
await click('[data-dismiss]');await goto('/projects');await q('.project-row a').filter({hasText:"自建旋钮"}).first().click();await p.waitForLoadState('load');
assert.match(await q('[data-sketch]').inputValue(),/0, 120/);await run();assert.equal(await output('servo'),'120°');
await goto('/projects');await q('#import').setInputFiles(file);await p.waitForURL('**/create?cloud=*');await run();assert.equal(await output('servo'),'120°');
await goto('/create');await q('[data-add-board]').click();assert.equal(await q('.device.esp').count(),1);
await click('[data-undo]');assert.equal(await q('.device.esp').count(),0);await click('[data-redo]');assert.equal(await q('.device.esp').count(),1);
await click('[data-library]>summary');await q('[data-part-search]').fill("电位器");await click('[data-model=pot10k]');
assert.equal(await q('.device.pot10k').count(),1);
await p.waitForTimeout(600);await p.reload();assert.equal(await q('.device.pot10k').count(),1);
for (const width of [320,390,768,1024,1440]) {
  await p.setViewportSize({width,height:740});
  for (const path of ["/","/create?in=pir&out=white-led","/car","/weather","/signals"]) {
    await goto(path);assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,path+width);
    if(path!=="/")assert.equal(await p.evaluate(()=>document.documentElement.scrollHeight),740,path+width);
    if (width<750&&path.includes("pir")) {
      await click('[data-show-code]');await run();await q('[data-level]').check();await p.waitForTimeout(150);
      await click('[data-show-scene]');assert.match(await output("white-led"),/100%/);
    }
  }
}
assert.deepEqual(errors,[]);console.log("Handwritten program, GPIO timing, controls, incomplete wiring, persistence, download, import, recovery and responsive screens passed.");
} finally {await browser.close()}

