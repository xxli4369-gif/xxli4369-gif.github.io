// Use a clean browser profile, synthetic study materials and a stub for model calls.
import {chromium} from "playwright-core";
import assert from "node:assert/strict";
const base=(process.env.TEST_BASE||"http://127.0.0.1:8789").replace(/\/$/,"");
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
try{
  const p=await browser.newPage({viewport:{width:1360,height:850}});
  const q=s=>p.locator(s),click=s=>q(s).click(),go=path=>p.goto(base+path);
  const messages=[],errors=[];
  p.on("pageerror",e=>errors.push(e.message));
  p.setDefaultTimeout(9000);
  await p.route("**/api/assistant/chat",r=>{
    messages.push(r.request().postDataJSON());
    return r.fulfill({json:{text:"资料核验 [1]"}});
  });
  await go("/weather");
  const sketch=q("[data-sketch]"),source=await sketch.inputValue();
  const wrong=source.replace(/DHT_PIN\s+4/,m=>m.slice(0,-1)+"27");
  assert.notEqual(wrong,source);
  await sketch.fill(wrong);
  await click("[data-tutor-open]");
  assert.equal(await q(".tutor-modes button").count(),4);
  for(let i=1;i<=5;i++){
    await click("[data-hint]");
    assert.equal(await q("[data-steps] .seen").count(),i);
    assert.equal(await q("[data-repair]").isVisible(),i===5);
    assert.equal(await sketch.inputValue(),wrong);
  }
  assert.match(await q(".tutor-findings").innerText(),/GPIO 27，实接 GPIO 4/);
  await click("[data-locate]");
  assert.ok(await q(".tutor-focus").count()>=2);
  await click("[data-tutor-open]");
  p.once("dialog",d=>d.dismiss());await click("[data-repair]");
  assert.equal(await sketch.inputValue(),wrong);
  p.once("dialog",d=>d.accept());await click("[data-repair]");
  assert.equal(await sketch.inputValue(),source);
  console.log("OK: five levels, real net, cancelled and confirmed repair");

  await go("/learn?lesson=stm32-gpio");
  await q(".room-flow").waitFor();
  assert.equal(await q(".room-flow li").count(),9);
  await click(".room-flow summary");
  await q("#learn input[type=range]").first().evaluate(e=>{e.value=1;e.dispatchEvent(new Event("input"))});
  await q("[data-forecast]").fill("电流 1.30 mA");
  await click("[data-room-go]");await click("[data-tutor-open]");
  assert.match(p.url(),/exercise=stm32-gpio&value=1/);
  assert.equal(await q("[data-predict]").inputValue(),"电流 1.30 mA");
  const variant=await q("[data-variant]").getAttribute("href");
  assert.match(variant,/8051-gpio.*independent=1/);
  await go(variant);
  await click("[data-tutor-open]");
  assert.match(await q(".tutor-findings").innerText(),/独立验证/);
  assert.equal(await q("[data-memory]").isChecked(),false);
  await q("[data-memory]").check();
  await q("[data-predict]").fill("高电平时熄灭");
  await click(".kit-close");
  for(const id of ["1:VCC","2:1","2:2","3:A 阳极","1:P1.0","3:K 阴极"])
    await q('[data-pin="part-'+id+'"]').evaluate(e=>e.click());
  await sketch.fill("int main(void){ P1 = 0xFF; return 0; }");
  await click("[data-start]");
  await q('.course-strip[data-done="true"]').waitFor();
  await click("[data-tutor-open]");await click("[data-measure]");
  assert.match(await q("[data-capture]").innerText(),/1 次采样 · 未使用提示/);
  await click("[data-journal]");
  const report=await q('[aria-label="编辑实验报告"]').inputValue();
  assert.match(report,/高电平时熄灭/);assert.match(report,/0\.00 mA/);
  await click("[data-archive-report]");
  await p.waitForFunction(()=>document.body.innerText.includes("已保存到本机知识库"));
  await go("/learn");await click('[data-section="1"]');
  assert.match(await q(".learning-room").innerText(),/独立复测达标/);
  await click('[data-section="3"]');
  assert.doesNotMatch(await q(".learning-room").innerText(),/线路连通/);
  p.once("dialog",d=>d.accept());await q(".room-consent input").uncheck();
  assert.equal(await p.evaluate(()=>localStorage.getItem("xc.tutor.v1.visitor")),null);
  console.log("OK: independent 8051 task, readings, report and forgetting");

  await go("/create?in=pot10k&out=servo");
  await q("[data-tutor-open]").waitFor();await click("[data-start]");
  await p.waitForFunction(()=>document.body.innerText.includes("90°"));
  await click("[data-tutor-open]");
  for(const target of ["91","90"]){
    await click("[data-criteria] summary");
    await q("[data-field]").selectOption({label:"SG90 微型舵机 · 1"});
    await q("[data-expect]").fill(target);await click("[data-set-goal]");
    assert.equal(await q("[data-tutor-title]").innerText(),target==="90"?"自定目标达标":"目标验证");
  }
  await click("[data-inquire]");p.once("dialog",d=>d.accept());await click("[data-keep-project]");
  await p.waitForFunction(()=>document.body.innerText.includes("已保存到本机知识库"));
  console.log("OK: user-defined target and project archive");
  await go("/knowledge");
  await q("[data-doc]").filter({hasText:"实验报告"}).waitFor();
  await q("[data-doc]").filter({hasText:"工作台项目"}).click();assert.ok(await q(".kb-page [data-project]").isVisible());
  const doc=await browser.newPage();
  await doc.setContent("<p style='break-after:page'>Background</p><p>STM32 PA5 sample LED</p>");
  const file=await doc.pdf();await doc.close();
  await q('#knowledge input[type=file]').setInputFiles({name:"lesson.pdf",mimeType:"application/pdf",buffer:file});
  await q("[data-progress]").filter({hasText:"已导入 1"}).waitFor();
  assert.equal(await q(".kb-page select option").count(),2);
  await click("[data-new-note]");
  await q(".kb-note input").fill("class notes");await q(".kb-note textarea").fill("PA5 donotsend");
  await click(".kb-note .room-primary");await q(".kb-note").waitFor({state:"hidden"});
  const find=async()=>{
    await q(".kb-search input").fill("STM32 PA5");
    await click(".kb-search button");await q(".kb-quotes article").first().waitFor();
  };
  await find();
  assert.match(await q(".kb-quotes article").first().innerText(),/第 2 页/);
  assert.match(await q(".kb-quotes").innerText(),/donotsend/);
  await click('[data-see="0"]');await q(".kb-page textarea").fill("STM32 PA5 revised");
  await click("[data-save-page]");await q("[data-feedback]").filter({hasText:"已保存"}).waitFor();
  await find();
  await click("[data-answer-sources]");assert.equal(messages.length,0);
  await q('[data-source-index="0"]').check();await click("[data-answer-sources]");
  await q(".kb-answer").filter({hasText:"资料核验"}).waitFor();
  assert.equal(messages.length,1);
  assert.match(JSON.stringify(messages[0]),/revised/);
  assert.doesNotMatch(JSON.stringify(messages[0]),/donotsend|Background|sample LED/);
  p.once("dialog",d=>d.accept());await click("[data-remove]");
  await q("[data-progress]").filter({hasText:"已删除"}).waitFor();
  await find();assert.doesNotMatch(await q(".kb-quotes").innerText(),/lesson.pdf/);
  assert.deepEqual(errors,[]);
  console.log("OK: PDF page, corrected excerpt, selected sources only, deletion");
}finally{await browser.close()}
