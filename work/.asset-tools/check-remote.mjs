import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import sharp from "sharp";
const base=process.env.TEST_BASE||"http://127.0.0.1:8765";
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const host=await b.newPage({viewport:{width:1440,height:920}}),phone=await b.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
const errors=[];
for(const p of [host,phone]){p.setDefaultTimeout(6000);p.on("pageerror",e=>errors.push(e.message));}
const h=s=>host.locator(s),m=s=>phone.locator(s),click=s=>h(s).click();
const until=(page,s,text)=>page.waitForFunction(([s,t])=>document.querySelector(s)?.textContent.includes(t),[s,text]);
const command=(id,value,token="")=>fetch(base+path+"/command",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},body:JSON.stringify({id,value})}).then(r=>r.status);
let path;
try{
for(const [ex,output,v,expected] of [["wifi",".device.redled .device-output",128,"50%"],["ble",".device.servo .device-output",73,"73°"],["car","[data-monitor-fields]",1,"正转"],["in=pot10k&out=redled",".device.redled .device-output",70,"70%"]]){
  await host.goto(base+(ex==="car"?"/car":"/create?"+(ex.includes("=")?ex:"example="+ex)));
  await click("[data-start]");await click("[data-monitor-toggle]");await click("[data-share-start]");
  await h("[data-grant]:enabled").waitFor();
  const read=new URL(await h("[data-share-url]").inputValue());assert.equal(read.hash,"");
  path="/api/projects/"+read.pathname.split("/").pop();
  await phone.goto(read.href);await until(phone,"[data-view-link]","已连接");
  assert.equal(await m("[data-remote-controls]").isVisible(),false);
  await click("[data-grant]");
  await h('[data-grant][aria-pressed=true]').waitFor();const address=new URL(await h("[data-share-url]").inputValue());
  assert.equal(address.pathname,read.pathname);
  const token=new URLSearchParams(address.hash.slice(1)).get("control");assert.equal(token.length,43);
  assert.equal(await m("[data-remote-controls]").isVisible(),false);
  await phone.goto(address.href);await m("[data-remote-controls]").waitFor();
  const pad="[data-remote-controls] ";
  if(ex==="wifi"||ex==="ble"){
    await m(pad+"button").first().click();await m(pad+"input").waitFor();
    await until(phone,"[data-command-status]","已接收");
  }
  const id=await m(pad+"[data-control]").last().getAttribute("data-control");
  assert.equal(await command(id,v),403);
  assert.equal(await command("absent",0,token),400);
  assert.equal(await command(id,999,token),400);
  if(ex==="car")await m(".drive-1").click();
  else await m(pad+"input").evaluate((el,v)=>{el.value=v;el.dispatchEvent(new Event("change"));},v);
  await until(host,output,expected);await until(phone,"[data-monitor-fields]",expected);
  assert.ok(await phone.evaluate(()=>document.body.scrollWidth<=innerWidth));
  const visual=ex==="car"?".motor-readout .ahead":ex==="ble"?".dial-readout i":".led-readout";
  await m(visual).first().waitFor();
  if(ex==="car")await until(host,output,"停止 / 停止");
  if(ex==="ble"){
    await until(phone,"[data-monitor-fields]","应答 73");
    await sharp(await phone.screenshot()).toFile("work/qa-phone.png");
  }
  if(ex==="wifi"){
    await click("[data-monitor-close]");await click("[data-start]");
    await until(phone,"[data-command-status]","失效");await click("[data-monitor-toggle]");
  }else await click("[data-grant]");
  await h('[data-grant][aria-pressed=false]').waitFor();
  await until(phone,"[data-command-status]","失效");assert.equal(await command(id,v,token),403);
  await phone.reload();await until(phone,"[data-command-status]","失效");
  assert.equal(await m("[data-remote-controls]").isVisible(),false);
  await click("[data-share-stop]");await until(phone,"[data-view-link]","结束");
  console.log(ex,"readonly, allowed, echoed, revoked, closed");
}
await host.goto(base+"/create?example=ble");await click("[data-start]");
await h('[data-wire-index="2"]').evaluate(el=>el.click());
await until(host,"[data-monitor-fields]","交叉");assert.equal(await h("[data-local-remote]").isVisible(),false);
for(const [name,channel] of [["hc12",2],["zigbee",22]]){
  await host.goto(base+"/create?example="+name);await click("[data-start]");
  await until(host,"[data-log]","#0");await h("[data-io=channel]").first().fill(String(channel));await until(host,"[data-log]","No packet");
}
assert.deepEqual(errors,[]);console.log("wiring and channel mismatch passed");
} catch(error){console.log(host.url(),errors,await h("[data-log]").textContent(),await h("[data-monitor-fields]").textContent(),await m("body").textContent().then(s=>s.slice(0,350)));throw error;}
finally{await b.close();}
