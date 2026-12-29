// Run after node work/build-github-pages.mjs from the repository root.
// PAGES_BASE can target the deployed version without intercepting requests.
import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {resolve,extname,sep} from "node:path";
import {existsSync} from "node:fs";
const root=resolve("work/.github-pages-build");
const origin=process.env.PAGES_BASE||"http://xc.local";
async function mountPages(p){
  if(process.env.PAGES_BASE)return;
  await p.route("http://xc.local/**",r=>{
    const path=new URL(r.request().url()).pathname;
    const file=resolve(root,"."+path+(path.endsWith("/")?"index.html":""));
    if(!file.startsWith(root+sep)||!existsSync(file))return r.fulfill({status:404});
    const type={".mjs":"application/javascript",".js":"application/javascript",".wasm":"application/wasm"}[extname(file)];
    return r.fulfill({path:file,contentType:type});
  });
}
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"});
try{
  const p=await browser.newPage({hasTouch:true,isMobile:true});
  const errors=[],q=s=>p.locator(s);
  p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(process.env.PAGES_BASE?45000:8000);
  await mountPages(p);
  const go=async path=>{const r=await p.goto(origin+path,{waitUntil:"domcontentloaded"});assert.equal(r.status(),200,path)};
  await go("/weather/");
  await q("[data-auto]").waitFor({state:"attached"});
  for(const width of [320,350,360,375,378,390,414,415,540,750,751,768,800,840,841,931,1024,1280]){
    await p.setViewportSize({width,height:800});
    const bad=await p.evaluate(()=>{
      const errors=[];
      for(const group of document.querySelectorAll(".canvas-toolbar,.wiring-footer")){
        const rect=group.getBoundingClientRect();
        for(const el of group.querySelectorAll(":scope > button,:scope > details > summary,.history button,.canvas-actions button,.pin-tools button")){
          const r=el.getBoundingClientRect();
          if(!r.width)continue;
          if(r.left<rect.left-1||r.right>rect.right+1||(getComputedStyle(el).textOverflow!=="ellipsis"&&el.scrollWidth>el.clientWidth+1))errors.push(el.outerHTML.slice(0,85));
        }
      }
      return errors;
    });
    assert.deepEqual(bad,[],String(width));
    assert.ok(await q("[data-redo]").isVisible());
  }
  console.log("No clipped toolbar controls across 18 phone, tablet and desktop widths");
  const keyCount=()=>p.evaluate(()=>Object.keys(sessionStorage).filter(k=>k.startsWith("xc.bench.tab.v1.")).length);
  const source="// session recovery\nvoid setup(){}\nvoid loop(){}";
  await q("[data-sketch]").fill(source);
  const wires=await q("[data-wire-total]").innerText();
  await q("[data-files]").click();
  await q("[data-title]").fill("我的气象站");
  await p.reload({waitUntil:"domcontentloaded"});
  assert.equal(await q("[data-title]").inputValue(),"我的气象站");
  assert.equal(await q("[data-sketch]").inputValue(),source);
  assert.equal(await q("[data-wire-total]").innerText(),wires);
  assert.equal(await q(".device").count(),3);
  assert.match(await q("[data-save-status]").textContent(),/恢复/);
  await q("[data-files]").click();
  await q("[data-tab-draft] input").uncheck();
  assert.equal(await keyCount(),0);
  await p.reload({waitUntil:"domcontentloaded"});
  assert.ok(!await q("[data-tab-draft] input").isChecked());
  assert.notEqual(await q("[data-sketch]").inputValue(),source);
  console.log("Refresh during edit, reset and opt-out passed");
  await go("/create/");
  await q('[data-starter="esp"]').click();
  await q("[data-sketch]").fill(source);
  await p.reload({waitUntil:"domcontentloaded"});
  assert.equal(await q("[data-sketch]").inputValue(),source);
  await go("/");
  await go("/create/");
  assert.equal(await q(".device").count(),0,"New visits must be blank");
  await q('[data-starter="esp"]').click();
  await p.waitForFunction(()=>document.querySelector("[data-save-status]").textContent==="本页暂存");
  await p.evaluate(()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k.startsWith("xc.bench.tab.v1."))throw new DOMException("Full","QuotaExceededError");
      return write.call(this,k,v);
    };
  });
  await q("[data-sketch]").fill(source);
  await p.waitForFunction(()=>document.querySelector("[data-save-status]").textContent==="草稿未保存");
  assert.equal(await q("[data-sketch]").inputValue(),source);
  assert.equal(await keyCount(),1,"Stale copy removed without deleting unrelated page");
  await go("/learn/");
  await p.setViewportSize({width:360,height:740});
  await q(".learning-pet").waitFor();
  const pet=await q(".learning-pet").boundingBox(),heading=await q("#learn h1").first().boundingBox();
  assert.ok(pet.x>=heading.x+heading.width||pet.y+pet.height<=heading.y+heading.height+10);
  await q(".learning-pet").click();
  assert.ok(await q("#learning-chat").isVisible());
  const total=await p.evaluate(()=>Academy.units.length);
  await go("/create/");
  await q(".kit-launch").click();
  await q("[data-tool=coach]").click();
  await p.evaluate(()=>{
    for(const id of ["stm32-alarm","8051-alarm","pcb-led"])
      Academy.write(null,Academy.lookup(id),{wrong:1,setting:330});
  });
  await q("[data-study]").click();
  const report=q("[data-answer-box]");
  assert.ok((await report.innerText()).includes("0 / "+total+" 节自测"));
  for(const id of ["stm32-alarm","8051-alarm"]){
    assert.ok(await report.locator('a[href*="exercise='+id+'&value=330"]').isVisible());
  }
  assert.ok(await report.locator('a[href*="pcbR=330"]').isVisible());
  assert.deepEqual(errors,[]);
  console.log("Separate blank projects, storage failure and mobile tutor passed",origin);
}finally{await browser.close()}
