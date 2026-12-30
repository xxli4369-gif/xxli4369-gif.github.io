// Shared shell smoke test. Use only isolated browser storage, no sign-in or AI calls.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const base=process.env.TEST_BASE||"http://127.0.0.1:8789";
const pages=base.includes("github.io");
const b=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"});
try{
  const p=await b.newPage({viewport:{width:1440,height:900}});
  const q=s=>p.locator(s),errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(pages?60000:8000);
  const go=async path=>{
    await p.goto(base+path,{waitUntil:"domcontentloaded"});
    await q("#ws-rail").waitFor({state:"attached"});
  };
  await go("/");
  const rail=q("#ws-rail");
  assert.equal(await q("html").getAttribute("data-theme"),"dark");
  assert.equal(await q("#main-menu a[aria-current]").innerText(),"首页");
  assert.equal(await q("#home .ws-sketch").count(),3);
  assert.equal(await p.evaluate(async()=>{const i=new Image();i.src="/project-art.svg";await i.decode();return i.naturalWidth>0}),true);
  assert.equal(await q(".ws-mobile-brand").isVisible(),false);
  await q(".ws-theme").click();
  await q(".ws-fold").click();
  assert.ok((await rail.boundingBox()).width<80);
  await q('#main-menu a[href="/learn"]').click();
  await q(".study-tile").first().waitFor();
  assert.equal(await q("html").getAttribute("data-theme"),"light");
  assert.ok((await rail.boundingBox()).width<80);
  await q(".ws-fold").click();
  await q(".ws-theme").click();
  await q('.ws-paths [href="/learn?track=8051"]').click();
  await q('.ws-paths a[aria-current]').waitFor();
  assert.equal(await q('.ws-paths a[aria-current]').innerText(),"51 单片机");
  await p.keyboard.press("Control+k");
  const field=q("#ws-finder input");
  await field.fill("PA5");
  await q('#ws-finder a[href*="lesson=stm32-gpio"]').click();
  await q(".lesson").waitFor();
  assert.equal(await q("html").getAttribute("data-theme"),"dark");
  await q(".ws-search").click();
  await field.fill("DHT11");
  await q('#ws-finder a[href*="library?q=DHT11"]').click();
  await q(".component").first().waitFor();
  assert.equal(await q("#library input").inputValue(),"DHT11");
  assert.match(await q(".component").first().innerText(),/DHT11/i);
  console.log("Navigation, route selection, keyboard search, part lookup and appearance passed");
  await go(pages?"/weather/":"/weather");
  const scene=q(".scene");
  await q(".kit-launch").waitFor();
  const count=await q(".device[data-part]").count(),source=await q("[data-sketch]").inputValue();
  const initial=await scene.boundingBox();
  await q(".ws-fold").click();
  assert.ok((await scene.boundingBox()).width>initial.width+75);
  await q(".ws-fold").click();
  assert.equal(await q(".device[data-part]").count(),count);
  assert.equal(await q("[data-sketch]").inputValue(),source);
  for(const width of [320,390,768,970,1179,1180,1220,1280,1366,1440,1920]){
    await p.setViewportSize({width,height:840});
    const bad=await p.evaluate(()=>{
      const list=[];
      for(const parent of document.querySelectorAll(".studio-header,.canvas-toolbar,.wiring-footer")){
        const edge=parent.getBoundingClientRect();
        for(const el of parent.querySelectorAll(":scope > button,:scope > details > summary,.studio-header-actions > button,.history button,.canvas-actions button,.pin-tools button")){
          const r=el.getBoundingClientRect();
          if(r.width&&(r.left<edge.left-1||r.right>edge.right+1))list.push(el.outerHTML.slice(0,72));
        }
      }
      if(document.documentElement.scrollWidth>innerWidth)list.push("overflow");
      return list;
    });
    assert.deepEqual(bad,[],String(width));
    assert.equal(await rail.isVisible(),width>=1180);
  }
  await p.setViewportSize({width:390,height:844});
  await q(".menu-btn").click();
  await q("#main-menu").waitFor();
  await p.keyboard.press("Escape");
  assert.ok(!await rail.isVisible());
  await q(".menu-btn").click();
  await q('#main-menu a[href="/"]').click();
  await q("#home").waitFor();
  await q(".menu-btn").click();
  await q(".ws-search").click();
  await field.fill("气象站");
  assert.ok(await q("#ws-finder a").first().isVisible());
  await p.keyboard.press("Escape");
  await q("#ws-finder").waitFor({state:"hidden"});
  await p.waitForFunction(()=>document.activeElement.classList.contains("menu-btn"));
  assert.deepEqual(errors,[]);
  console.log("Canvas retention, toolbar bounds, 11 widths and mobile drawer passed",base);
}finally{await b.close()}
