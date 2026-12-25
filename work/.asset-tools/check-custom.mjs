import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {createPeripherals} from "../peripheral-catalog.mjs";
import {frontModels} from "../generated-front-models.mjs";
const library=[...frontModels,...createPeripherals()];
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const p=await b.newPage({viewport:{width:1380,height:840}});
const errors=[]; p.on("pageerror",e=>errors.push(String(e)));
const base=process.env.TEST_BASE||"http://127.0.0.1:8771",q=s=>p.locator(s),click=s=>q(s).click({timeout:2500});
p.setDefaultTimeout(2500);
import {signInForTest} from "./login-isolated.mjs";
try{
await signInForTest(p,base);
await p.goto(base+'/create');await click('[data-add-board]');
await click('[data-library]>summary');
await q('[data-capability]').selectOption('live');
assert.equal(parseInt(await q('[data-catalog-count]').textContent()),library.filter(m=>m.interactive).length);
await q('[data-capability]').selectOption('wire');assert.equal(parseInt(await q('[data-catalog-count]').textContent()),(await (await p.request.get(base+"/catalog.json")).json()).length-library.filter(m=>m.interactive).length);
await q('[data-capability]').selectOption('');
await click('.custom-form>summary');
async function add(type,id){
  if(id>2)await click('[data-library]>summary');
  await q('[data-custom-photo]').setInputFiles('work/front-renders/pot10k.webp');
  await q('[data-custom-name]').fill('自定义'+id);
  await q('[data-custom-behavior]').selectOption(type);
  await click('[data-custom-add]');
  const s='[data-part=part-'+id+']';
  await q(s+" .photo").hover();
  await q(s+" button").filter({hasText:"定位"}).click();
  const bounds=await q(s+" .photo").boundingBox();
  for(const n of [0.66,0.322,0.492])await p.mouse.click(bounds.x+bounds.width*n,bounds.y+bounds.height*.915);
  await q('[data-fit-view]').click();
  const connect=async(a,b)=>{await q('[data-pin="part-1:'+a+'"]').evaluate(b=>b.click());await q('[data-pin="part-'+id+':'+b+'"]').evaluate(b=>b.click());};
  await connect("3V3","VCC");await connect("GND-R","GND");await connect(id===2?"D34":"D18",id===2?"OUT":"IN");
}
await add("analog",2);await add("pwm",3);
await q('[data-sketch]').fill("void setup(){ pinMode(18, OUTPUT); }\nvoid loop(){ analogWrite(18, map(analogRead(34),0,4095,0,255)); delay(50); }");
await click('[data-start]');await q('[data-level]').fill('75');await p.waitForTimeout(180);
assert.equal(await q('[data-part=part-3] .device-output').textContent(),'75%');
await p.waitForTimeout(550);await p.reload();await click('[data-start]');
assert.equal(await q('[data-part=part-3] .device-output').textContent(),'75%');
await q('[data-pin="part-2:VCC"]').evaluate(b=>b.click());await q('[data-pin="part-1:GND-L"]').evaluate(b=>b.click());await click('[data-check]');
assert.match(await q('[data-check-message]').textContent(),/短接/);
assert.deepEqual(errors,[]);console.log('Custom component upload, manual pin mapping, 75% analog to PWM loop, restore, short circuit diagnostic and filters passed.');
}finally{await b.close()}

