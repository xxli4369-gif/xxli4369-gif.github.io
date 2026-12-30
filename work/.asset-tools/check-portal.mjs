import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {randomInt} from "node:crypto";
const base=process.env.TEST_BASE||"http://127.0.0.1:8771";
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const errors=[];
async function make(viewport={width:1440,height:900},mobile=false){
 const p=await b.newPage({viewport,hasTouch:mobile,isMobile:mobile});
 p.setDefaultTimeout(5000);
 p.on("pageerror",e=>errors.push(e.message+" "+p.url()));
 p.on("response",r=>{if(r.status()>=400&&!r.url().includes("/api/"))errors.push(r.url()+" "+r.status())});
 await p.route("**/api/assistant/chat",r=>r.abort());
 return p;
}
const snap=(p,n)=>p.screenshot({path:"work/qa-portal-"+n+".png"});
const guest=await make();
 const phone=()=>"199"+String(randomInt(10000000,99999999)),one=phone(),two=phone(),password="test-login-"+randomInt(99999999);
async function sign(p,num,register){
 if(!await p.locator("[data-login]").isVisible())await p.click(".menu-btn");
 await p.click("[data-login]");
 if(register)await p.click("#switch-auth");
 if(register)await p.fill('#signin [name="name"]',"测试用户"+num.slice(-4));
 await p.fill('#signin [name="identifier"]',num);
 await p.fill('#signin [name="password"]',password);
 await p.click("#auth .submit");
 await p.waitForSelector("#auth",{state:"hidden"});
 assert.match(await p.locator("[data-login]").textContent(),new RegExp("测试用户"+num.slice(-4)));
}
async function expectNoPet(p){assert.equal(await p.locator("[data-assistant-toggle]").count(),0)}
try{
 await guest.goto(base+"/");await expectNoPet(guest);await snap(guest,"home");
 await guest.click("[data-login]");await snap(guest,"login");await guest.keyboard.press("Escape");
 await guest.click("a.main-entry");await guest.waitForURL("**/create");
 assert.equal(await guest.locator(".device[data-part]").count(),0);
 await guest.locator("[data-assistant-toggle]").waitFor();
 await snap(guest,"blank");
 await guest.click("[data-all-parts]");await guest.locator("[data-library][open]").waitFor();
 await guest.goto(base+"/explore");await expectNoPet(guest);await snap(guest,"square");
 const cards=await guest.locator(".example").evaluateAll(nodes=>nodes.map(n=>n.href));
 assert.equal(cards.length,25);
 assert.equal(new Set(cards).size,cards.length);
 await guest.fill("#explore input","气象站");assert.equal(await guest.locator(".example").count(),1);
 await guest.click(".example");await guest.waitForURL("**/weather");
 await guest.click("[data-files]");await guest.fill("[data-title]","本机天气");const download=guest.waitForEvent("download");await guest.click("[data-export]");
 const oldFile=await (await download).path(),oldDoc=await (await import("node:fs/promises")).readFile(oldFile,"utf8");
 await guest.click("[data-save]");await guest.locator(".save-login iframe").waitFor();
 assert.equal(await guest.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith(window.studioVault.prefix)).length),0);
 if(!process.env.SKIP_AUTH)await guest.evaluate(doc=>localStorage.setItem(window.studioVault.prefix+"legacy",doc),oldDoc);
 await guest.goto(base+"/projects");await expectNoPet(guest);await guest.getByText("还未登录，请先登录或注册。").waitFor();
 assert.equal(await guest.getByText("本机天气").count(),0);
 await guest.goto(base+"/library");await expectNoPet(guest);await guest.locator(".component").first().waitFor();await snap(guest,"parts");
 await guest.fill("#library input","ESP32 30");await guest.click(".component");
 await guest.locator(".device.esp").waitFor();
 assert.ok(guest.url().includes("part=esp"));
 const mobile=await make({width:390,height:844},true);
 for(const route of ["/","/explore","/projects","/library"]){
  await mobile.goto(base+route);await expectNoPet(mobile);
  assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),route);
  await snap(mobile,route==="/"?"mobile":"m"+route.slice(1));
 }
 console.log("Landing, blank workshop, example search, guest gating and export, component library and mobile layouts passed.");
 if(!process.env.SKIP_AUTH){
  assert.equal(new URL(base).hostname,"127.0.0.1","Use isolated test server for registrations");
  assert.equal((await guest.evaluate(()=>window.studioVault.request("/api/account"))).mode,"local");
  await guest.goto(base+"/projects");await sign(guest,one,true);
  guest.once("dialog",d=>d.accept());await guest.locator("[data-space=local]").click();
  await guest.locator(".project-row").filter({hasText:"本机天气"}).getByText("复制到账号").click();
  await guest.locator("[data-space=account].active").waitFor();
  const record=guest.locator(".project-row a").first();await record.waitFor();
  const cloudURL=await record.getAttribute("href");
  assert.ok(cloudURL.includes("cloud="));await record.click();
  await guest.locator(".device.esp").waitFor();
  await guest.click("[data-files]");await guest.fill("[data-title]","我的桌面气象站");
  await guest.click("[data-save]");await guest.getByText(/已保存至账号/).waitFor();
  await guest.click("[data-dismiss]");await guest.fill("[data-sketch]","// test "+one.slice(-4)+"\nvoid setup(){}\nvoid loop(){}");
  await guest.locator("[data-save-status]").filter({hasText:"已同步"}).waitFor();
  await mobile.goto(base+"/projects");await sign(mobile,one,false);
  await mobile.getByText("我的桌面气象站").click();await mobile.waitForURL("**/create?cloud=*");
  assert.equal(await mobile.locator(".device[data-part]").count(),3);
  assert.ok((await mobile.locator("[data-sketch]").inputValue()).includes(one.slice(-4)));
  assert.equal(await mobile.evaluate(()=>window.studioVault.localList().length),0);
  await guest.goto(base+"/projects");await guest.locator(".project-row").waitFor();await snap(guest,"saved");
  await guest.click("[data-login]");await guest.click("#logout");await guest.waitForSelector("#auth",{state:"hidden"});
  await sign(guest,two,true);
  await guest.locator(".empty").waitFor();
  assert.equal(await guest.locator(".project-row").count(),0);
  await guest.goto(base+cloudURL);await guest.waitForURL("**/projects*");
  assert.ok(!await guest.locator("body").textContent().then(t=>t.includes("我的桌面气象站")));
  await guest.goto(base+"/create");await guest.click("[data-add-board]");await guest.waitForURL("**/create?cloud=*");
  await guest.goto(base+"/projects");await guest.locator(".project-row").waitFor();
  guest.once('dialog',d=>d.accept());await guest.click(".remove");await guest.locator(".empty").waitFor();
  console.log("Two users, native login and logout, explicit migration, cross-device restore of code and circuit, cloud autosave and deletion passed.");
 }
 for(const href of cards){
  await guest.goto(href);
  await guest.locator("[data-assistant-toggle]").waitFor();
  assert.ok(await guest.locator(".device[data-part]").count(),href);
 }
 assert.deepEqual(errors,[]);console.log("All",cards.length,"example routes populated. No page errors.");
}finally{
 if(errors.length)console.log(errors.slice(0,8));
 await snap(guest,"last");await b.close();
}
