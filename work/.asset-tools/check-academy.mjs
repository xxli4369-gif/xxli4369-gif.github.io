// Run locally with TEST_BASE pointing to the Pages export or an isolated Node server.
import {chromium} from "playwright-core";
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
const base=process.env.TEST_BASE||"http://127.0.0.1:8789";
const b=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
try{
  const p=await b.newPage({viewport:{width:1380,height:870}}),q=s=>p.locator(s);
  p.setDefaultTimeout(11000);
  const errors=[],go=url=>p.goto(new URL(url,base).href);
  p.on("pageerror",e=>errors.push(e.message));
  p.on("response",r=>{if(r.status()>=400)errors.push(r.url()+" "+r.status())});
  const download=async selector=>{
    const [file]=await Promise.all([p.waitForEvent("download"),q(selector).click()]);
    return readFile(await file.path(),"utf8");
  };
  await go("/learn");await q(".study-tile").first().waitFor();
  assert.equal(await q("#main-menu a").count(),10);
  await q('#main-menu a[href="/knowledge"]').waitFor({state:"attached"});
  const all=await q(".study-tile").count();assert.ok(all>=34);
  await q("#learn [type=search]").fill("I²C");assert.ok(await q(".study-tile").count()>=1);
  await q("#learn [type=search]").fill("奈奎斯特");assert.ok(await q(".study-tile").count()>=1);
  assert.match(await q(".study-tile").first().innerText(),/采样定理/);
  await go("/learn?lesson=led");await q(".dial-box input").fill("470");
  assert.match(await q("#prediction").textContent(),/2.77/);
  await q("[data-answer='0']").click();await q(".answers .no").waitFor();
  await q("[data-answer='1']").click();await q(".answers .yes").waitFor();
  await q("#star").click();await q(".side-note textarea").fill("470 Ω <test>");
  await q(".tutor form input").fill("怎么接线");await q(".tutor form button").click();
  assert.match(await q(".tutor-reply").textContent(),/D18/);
  await go("/learn?lesson=rc-time-constant");
  await q(".study-goals li").first().waitFor();
  assert.equal(await q(".study-goals li").count(),3);
  assert.ok(await q(".study-terms dl>div").count()>=3);
  assert.ok(await q(".study-deep").count()>=2);
  assert.ok(await q(".study-example li").count()>=3);
  assert.ok(await q(".study-pitfalls li").count()>=2);
  await q(".dial-box input").fill("10000");
  assert.match(await q("#prediction").textContent(),/1\.000 ms/);
  await q("[data-extra-answer='0']").click();await q(".study-quiz .no").waitFor();
  await q("[data-extra-answer='2']").click();await q(".study-quiz .yes").waitFor();
  assert.match(await q(".study-quiz .feedback").textContent(),/99\.3%/);
  await go("/lab");await q(".study-tile").first().waitFor();
  const labTiles=await q(".study-tile").count();assert.ok(labTiles>=14&&labTiles<all);
  const pairs=await q(".study-tile").evaluateAll(els=>els.map(el=>[...el.querySelectorAll(".tile-actions a")].slice(0,2).map(a=>a.href)));
  assert.equal(pairs.length,labTiles);
  for(const [a,c] of pairs){
    await go(a);
    await q(".experiment-strip").waitFor();
    const n=await q(".wires path").count();assert.ok(n>0);
    await q("[data-start]").click();await q('#studio-workbench[data-running="true"]').waitFor();
    await p.waitForTimeout(230);await q(".experiment-strip button").click();
    assert.ok(await q("[data-record]").isEnabled(),a);
    await go(c);
    await q(".experiment-manual").waitFor();
    assert.equal(await q(".wires path").count(),n-1,c);
    assert.ok(await q("[data-record]").isDisabled());
    assert.match(await q("[data-circuit]").textContent(),/接通/);
  }
  console.log(labTiles,"guided runs and wiring challenges passed.");
  await go(pairs[0][1]);await q("[data-back]").click();
  await q('.device.esp [data-pin$=":D18"]').click();await q(".device.resistor220 .pin").first().click();
  await q("[data-start]").click();await p.waitForTimeout(230);await q(".experiment-strip button").click();
  assert.ok(await q("[data-record]").isEnabled());
  await q("[data-sample]").click();assert.equal(await q("[data-samples] li").count(),2);
  await q(".experiment-manual textarea").fill("补回信号线，观察闪烁");
  await q("[data-record]").click();assert.match(await q("[data-tip]").textContent(),/已记录/);
  assert.match(await download("[data-report]"),/补回信号线/);
  await q("[data-back]").click();
  await q("[data-files]").click();
  const doc=await download("[data-export]");
  await go("/profile");await q(".study-records").waitFor();
  const log=await q(".study-records").innerText();assert.match(log,/补回信号线/);assert.match(log,/470 Ω <test>/);assert.match(log,/自测通过/);
  await go("/team");const file={name:"test.json",mimeType:"application/json",buffer:Buffer.from(doc)};
  await q("#team-file").setInputFiles(file);await q("#team-name").getByText(/导线/).waitFor();
  await q("#compare input").setInputFiles(file);await q("#changes").getByText(/新增 0/).waitFor();
  await q("#review input").first().fill("甲");await q("#review input").last().fill("<复核 D18>");
  await q("#review button").click();
  const copy=JSON.parse(await download("#share"));assert.equal(copy.review[0].author,"甲");
  await q("#take").click();await q(".device.esp").waitFor();
  await q("[data-files]").click();await q(".bench-review input").check();
  const checked=JSON.parse(await download("[data-export]"));assert.equal(checked.review[0].done,true);assert.equal(checked.wires.length,3);
  console.log("Guidance, wiring repair, lab evidence and file review roundtrip passed.");
  for(const width of [390,820,1150]){
    await p.setViewportSize({width,height:822});
    for(const path of ["/","/learn","/learn?lesson=divider","/learn?lesson=sampling-aliasing","/lab","/profile","/team","/create",pairs[0][0]]){
      await go(path);await p.waitForTimeout(140);
      assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width,path+width);
      if(path==="/create")assert.equal(await p.evaluate(()=>document.documentElement.scrollHeight),822);
      if(width===390&&path==="/"){
        await q(".menu-btn").click();await q('#main-menu a[href="/learn"]').waitFor();
      }
    }
  }
  assert.deepEqual(errors,[]);console.log("Responsive layouts passed.");
}finally{await b.close()}
