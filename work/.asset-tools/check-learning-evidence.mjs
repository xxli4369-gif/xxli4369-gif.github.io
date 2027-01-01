// Reproducible browser tests for the learning loop. All model traffic is intercepted.
import assert from "node:assert/strict";
import {chromium} from "playwright-core";
const base=(process.env.TEST_BASE||"http://127.0.0.1:8789").replace(/\/$/,"");
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
try{
  const context=await browser.newContext({viewport:{width:1360,height:850}});
  const p=await context.newPage();
  const q=s=>p.locator(s),click=s=>q(s).click(),go=path=>p.goto(base+path);
  const errors=[],calls=[];
  let ungrounded="";
  p.setDefaultTimeout(10000);
  p.on("pageerror",e=>errors.push(e.message));
  await p.route("**/api/assistant/status",r=>r.fulfill({json:{enabled:true}}));
  await p.route("**/api/assistant/chat",r=>{
    calls.push(r.request().postDataJSON());return r.fulfill({json:{text:ungrounded||"课堂引导 "+calls.length}});
  });
  const lesson="/learn?lesson=stm32-gpio";
  await go(lesson);await q("#trial").waitFor();
  const coverage=await p.evaluate(async()=>{
    const {task,contrast}=await import("/study-trial.js");
    const count={lessons:0,problems:0,bench:0};
    for(const u of Academy.units){
      count.lessons++;if(Academy.hasExercise(u))count.bench++;
      for(let i=0;i<6;i++){
        const t=task(u,i);
        if(!t||!t.answers.includes(t.answer)||t.answers.length<2||new Set(t.answers).size!==t.answers.length||
          String(u.dial[6](t.value))!==t.answer||u.trainer&&Academy.practice(u,t.value).value!==t.value)
          throw Error("预测与课程设置不匹配 "+u.id+" "+i);
        for(const choice of t.answers){
          const test=contrast(u,{value:t.value,expected:t.answer,choice});
          const result=String(u.dial[6](test.value));
          if(result===t.answer||choice!==t.answer&&result!==choice)throw Error("无效对照 "+u.id);
        }
        count.problems++;
      }
    }
    return count;
  });
  assert.ok(coverage.lessons>=192&&coverage.bench===coverage.lessons);
  console.log("Course model checks",coverage);
  const data=()=>p.evaluate(()=>Academy.read(null,Academy.lookup("stm32-gpio")));
  const quiz=await p.evaluate(()=>{const u=Academy.lookup("stm32-gpio");return [u.correct,u.quiz[0].correct]});
  await click('[data-answer="'+quiz[0]+'"]');
  await click('[data-quiz="0"][data-extra-answer="'+(quiz[1]===0?1:0)+'"]');
  assert.equal((await data()).mastered,false);assert.equal((await data()).needsReview,true);
  await click('[data-quiz="0"][data-extra-answer="'+quiz[1]+'"]');
  assert.equal((await data()).mastered,true);assert.equal((await data()).needsReview,false);
  await click(".room-flow [href='#trial']");
  await q("[data-pick]").filter({hasText:"0.00 mA"}).click();
  await q("#learn .dial-box input").fill("0");
  await click("[data-trial-explain]");
  await q(".coach-answer").filter({hasText:"课堂引导 1"}).waitFor();
  assert.match(calls[0].study.materials.join(" "),/输出位 1.*1\.30 mA/);
  assert.match(calls[0].question,/固定题设.*候选读数.*禁止推断/);
  assert.match(await q(".coach-context").innerText(),/本轮题设.*输出位 1/);
  assert.match(await q(".coach-contrast").innerText(),/输出位 1 → 1\.30 mA[\s\S]*输出位 0 → 0\.00 mA/);
  const answerLink=q(".coach-answer").last().locator("a").last();
  assert.equal(await answerLink.getAttribute("href"),await q("#trial a").getAttribute("href"));
  await q("#learning-chat textarea").fill("为什么要减去 2 伏？");
  await click("#learning-chat form button");await q("#learning-chat form button:enabled").waitFor();
  assert.equal(calls.at(-1).history.length,2);
  assert.match(calls.at(-1).study.materials.join(" "),/输出位 1.*1\.30 mA/);
  await click("#learning-chat [data-close]");
  ungrounded="你把输出位填成了 0。";await click("[data-trial-explain]");
  await q("#learning-chat form button:enabled").waitFor();
  const reply=await q(".coach-answer").last().innerText();
  assert.doesNotMatch(reply,/你把输出位填成/);
  assert.match(reply,/本机课程参考/);assert.match(reply,/1\.30 mA/);
  await click("#learning-chat [data-close]");
  ungrounded="验证办法：再串入 100 Ω 采样电阻，电流不变。";
  await click("[data-trial-explain]");await q("#learning-chat form button:enabled").waitFor();
  assert.doesNotMatch(await q(".coach-answer").last().innerText(),/采样电阻/);
  await q(".coach-contrast button").last().click();
  assert.equal(await q("#learn .dial-box input").inputValue(),"0");
  assert.equal((await data()).trials.at(-1).value,1);
  ungrounded="";
  await click("[data-trial-next]");await q("[data-pick]").filter({hasText:"0.00 mA"}).click();
  assert.match(await answerLink.getAttribute("href"),/#trial$/);
  await click("[data-trial-explain]");await q("#learning-chat form button:enabled").waitFor();
  assert.deepEqual(calls.at(-1).history,[]);
  assert.equal(await answerLink.getAttribute("href"),await q("#trial a").getAttribute("href"));
  await answerLink.click();await click("[data-tutor-open]");
  assert.match(await q(".tutor-findings").innerText(),/目标读数 0\.00 mA/);
  await click(".kit-close");
  const pin=id=>q('[data-pin="part-'+id+'"]').evaluate(e=>e.click());
  for(const id of ["1:PA5","2:1","2:2","3:A 阳极","1:VSS","3:K 阴极"])await pin(id);
  const start=async op=>{
    await q("[data-sketch]").fill("int main(void){ GPIOA->BSRR = 1 << "+op+"; return 0; }");
    await click("[data-start]");
  };
  await start(5);
  assert.equal(await q(".course-strip").getAttribute("data-done"),"false");
  await click("[data-tutor-open]");await click("[data-measure]");
  assert.ok(!(await data()).trials.at(-1).measuredAt);
  await click(".kit-close");await start(21);
  await q('.course-strip[data-done="true"]').waitFor();
  await click("[data-tutor-open]");await click("[data-measure]");await click("[data-measure]");
  const rows=(await data()).trials;
  assert.equal(rows.length,2);assert.equal(rows[1].actual,"0.00 mA");assert.equal(rows[1].independent,true);
  assert.equal(rows[0].measuredAt,undefined);
  await go(lesson);await q("#trial").filter({hasText:"独立验证通过"}).waitFor();
  console.log("Quiz corrections, AI context, changed target and duplicate sampling passed");

  // These two lessons have the same title but different chips and registers.
  for(const family of ["8051","stm32"]){
    await go("/learn?lesson="+family+"-uart");
    await click(".coach-explain");await q("#learning-chat form button:enabled").waitFor();
    assert.deepEqual(calls.at(-1).history,[]);
  }
  assert.equal(calls.at(-1).study.topic,calls.at(-2).study.topic);
  assert.notEqual(calls.at(-1).study.board,calls.at(-2).study.board);
  console.log("Same-title courses keep separate MCU contexts");
  await go("/learn?lesson=led");
  const sendReading=async text=>{
    await q("#learning-chat textarea").fill(text);
    await click("#learning-chat form button");
    await q("#learning-chat form button:enabled").waitFor();
    return q(".coach-answer").last().innerText();
  };
  await click(".learning-pet");
  ungrounded="电流是 200 mA。";
  const checked=await sendReading("如果串联电阻改成 0.33 kΩ，读数是多少？");
  assert.doesNotMatch(checked,/200 mA/);assert.match(checked,/3\.94 mA/);
  assert.match(calls.at(-1).study.materials[0],/330 Ω/);
  assert.match(calls.at(-1).study.materials[1],/页面滑块仍为 串联电阻 220 Ω/);
  assert.match(checked,/页面.*220 Ω.*5\.91 mA[\s\S]*假设.*330 Ω.*3\.94 mA/);
  assert.match(await answerLink.getAttribute("href"),/exercise=led&value=330/);
  ungrounded="把串联电阻从 330 Ω 改为 0.33 kΩ，电流为 3.94 mA。";
  const wrongOrigin=await sendReading("如果电阻变成 330 Ω，读数多少？");
  assert.doesNotMatch(wrongOrigin,/从 330 Ω/);
  assert.match(wrongOrigin,/本机课程参考/);
  assert.equal(await q("#learn .dial-box input").inputValue(),"220");
  const before=calls.length;
  assert.match(await sendReading("如果改为 10 kΩ，电流是多少？"),/不在本课/);
  assert.equal(calls.length,before);
  ungrounded="";
  console.log("Explicit units, contradictory answer and out-of-range input passed");

  await go("/create?exercise=8051-gpio&value=0");await click("[data-tutor-open]");await click("[data-discussion]");
  const ask=async text=>{
    const n=calls.length;
    await q("[data-assistant-question]").fill(text);await click("[data-assistant-send]");
    await q("[data-assistant-messages]").filter({hasText:"课堂引导 "+(n+1)}).waitFor();
  };
  await ask("为什么这样接线？");
  await ask("那反过来呢？");
  assert.equal(calls.at(-1).history.length,2);
  await pin("1:VCC");await pin("2:1");await ask("现在呢？");
  assert.equal(calls.at(-1).history.length,0);
  console.log("Teaching question routing, follow-up and circuit change passed");
  await go("/knowledge");await q("[data-new-note]").waitFor();
  const result=await p.evaluate(async()=>{
    const {rankSources}=await import("/study-library.js");
    const lookup=(term,text)=>rankSources([{name:term+".pdf",id:"a",pages:text.map(s=>({text:s}))}],term).map(x=>x.index);
    const docs=Array.from({length:20},(_,i)=>({name:"参考手册 "+i,id:"d"+i,pages:Array.from({length:50},(_,n)=>({loc:"P"+n,text:"微控制器输入输出端口初始化，定时器和总线参数。".repeat(17)+" GPIO"+n+" 引脚"}))}));
    const times=[];
    for(let n=0;n<=20;n++){
      const t=performance.now();rankSources(docs,"GPIO"+(n%9)+" 如何配置");if(n)times.push(performance.now()-t);
    }
    times.sort((a,b)=>a-b);
    return {median:times[10],p95:times[18],matches:rankSources(docs,"GPIO4").map(x=>x.loc),
      pin:lookup("GPIO 4",["GPIO40","GPIO 4","x".repeat(414)+" GPIO41","GPIO4/D4"]),
      bit:lookup("P1.0",["P1.01","P1.0"]),address:lookup("I2C 0x3C",["I2C 0x3D","0x3C","0x3CF"]),
      part:lookup("STM32F103C8T6",["STM32F103CBT6","STM32F103C8T6"])};
  });
  assert.deepEqual(result.matches,Array(8).fill("P4"));assert.deepEqual(result.pin,[1,3]);
  for(const key of ["bit","address","part"])assert.deepEqual(result[key],[1]);
  console.log("1,000 synthetic pages, ranking only, ms",result);
  await click("[data-new-note]");
  await q(".kb-note input").fill("电路测试");
  await q(".kb-note textarea").fill("GPIO4 引脚用于测试。");
  await click(".kb-note .room-primary");
  await q(".kb-note").waitFor({state:"hidden"});
  const other=await p.context().newPage();
  await other.goto(base+"/knowledge");await other.locator("[data-doc]").first().click();
  await q(".kb-search input").fill("GPIO4");await click(".kb-search button");
  await q('[data-source-index="0"]').check();
  const count=calls.length;
  await other.locator(".kb-page textarea").fill("GPIO4 更新说明");
  await other.locator("[data-save-page]").click();
  await other.locator("[data-feedback]").filter({hasText:"已保存"}).waitFor();
  await click("[data-answer-sources]");
  await q(".kb-answer").filter({hasText:"已变化"}).waitFor();
  assert.equal(calls.length,count);
  await q(".kb-page textarea").fill("过期的修改");await click("[data-save-page]");
  await q("[data-feedback]").filter({hasText:"未覆盖"}).waitFor();
  await p.reload();await click("[data-doc]");
  assert.equal(await q(".kb-page textarea").inputValue(),"GPIO4 更新说明");
  await q(".kb-search input").fill("GPIO4");await click(".kb-search button");
  await q('[data-source-index="0"]').check();await click("[data-answer-sources]");
  await q(".kb-answer").filter({hasText:"缺少有效引用"}).waitFor();
  ungrounded="请把 GPIO40 接到 12 V [1]";
  await click("[data-answer-sources]");
  await q(".kb-answer").filter({hasText:"引用原文中未核实"}).waitFor();
  assert.doesNotMatch(await q(".kb-answer").innerText(),/请把/);
  ungrounded="";
  other.once("dialog",d=>d.accept());await other.locator("[data-remove]").click();
  await other.locator("[data-progress]").filter({hasText:"已删除"}).waitFor();
  await click("[data-save-page]");await q("[data-feedback]").filter({hasText:"未覆盖"}).waitFor();
  await other.close();await p.reload();
  await q("[data-docs]").filter({hasText:"还没有资料"}).waitFor();
  console.log("Stale citations, uncited answers, edit and delete conflicts passed");
  for(const width of [320,375,390,768,1024,1360]){
    await p.setViewportSize({width,height:840});await go(lesson+"#trial");
    await q("#trial").waitFor();
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"viewport "+width);
    assert.ok(await q("#trial").evaluate(e=>e.scrollWidth<=e.clientWidth+1),"card "+width);
  }
  assert.deepEqual(errors,[]);
  console.log("Narrow tablet and desktop layouts passed");
}finally{await browser.close()}
