import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const base=process.env.TEST_BASE||"http://127.0.0.1:8789";
const pages=base.endsWith(".github.io");
const b=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
try{
  const p=await b.newPage({viewport:{width:1360,height:850}});
  p.setDefaultTimeout(15000);
  const q=s=>p.locator(s),errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  const learn=async id=>{
    await p.goto(base+"/learn"+(pages?"/":"")+(id?"?lesson="+id:""),{waitUntil:"domcontentloaded"});
    await q(id?".lesson":".mcu-path").waitFor();
  };
  await learn();
  assert.equal(await q(".study-tile").count(),150+42);
  assert.match(await q(".study-feature .primary").getAttribute("href"),/mcu-first/);
  await q("[data-stage='1']").click();
  assert.equal(await q(".study-tile").count(),5);
  await q("#learn .tabs button").getByText("系列课程",{exact:true}).click();
  assert.equal(await q(".study-tile").count(),97);
  await q("#learn [type=search]").fill("STM32F103");
  assert.equal(await q(".study-tile").count(),10);
  await learn("mcu-first");
  await q(".tutor form input").fill("Flash 是什么");
  await q(".tutor form button").click();
  assert.match(await q(".tutor-reply").innerText(),/掉电/);
  await q("[data-answer='1']").click();
  await learn();
  assert.match(await q(".study-feature .primary").getAttribute("href"),/mcu-boards/);
  assert.equal(await q("[data-stage='0'] progress").getAttribute("value"),"1");
  const light=v=>p.waitForFunction(x=>document.querySelector(".redled").style.getPropertyValue("--light")===x,String(v));
  for(const [id,v] of [["mcu-blink",250],["mcu-if",2867],["mcu-serial",100],["mcu-millis",1500],["mcu-states",80]]){
    await learn(id);
    await q(".dial-box input").fill(String(v));
    const expected=await q(".mcu-code code").textContent();
    assert.ok(expected.includes(String(v)));
    await q(".mcu-code a").click();
    await q(".experiment-strip").waitFor();
    assert.equal(await q("[data-sketch]").inputValue(),expected);
    await q("[data-start]").click();
    assert.equal(await q("#studio-workbench").getAttribute("data-running"),"true",await q("[data-log]").innerText());
    if(id==="mcu-blink"){await light(1);await light(0);}
    if(id==="mcu-if"){await light(0);await q("[data-level]").fill("90");await light(1);}
    if(id==="mcu-serial")assert.match(await q("[data-log]").innerText(),/ADC = 2048/);
    if(id==="mcu-millis"||id==="mcu-states"){
      await light(0);await q(".press-pad").focus();await p.keyboard.down("Space");await light(1);
      await p.keyboard.up("Space");await p.waitForTimeout(200);
      await light(id==="mcu-states"?1:0);
      if(id==="mcu-states"){await p.keyboard.down("Space");await light(0);await p.keyboard.up("Space");}
    }
    console.log(id,"parameter and runtime OK");
  }
  await p.setViewportSize({width:375,height:812});
  for(const id of ["","mcu-states","chip-stm32","mcu-port"]){
    await learn(id);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),id);
  }
  assert.deepEqual(errors,[]);
  console.log("MCU course navigation, local tutor, progress and mobile layout OK");
}finally{await b.close()}
