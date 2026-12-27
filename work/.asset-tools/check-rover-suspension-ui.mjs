import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {chromium} from "playwright-core";

const base=process.env.TEST_BASE||"http://127.0.0.1:8789";
const browser=await chromium.launch({channel:"msedge",args:["--enable-unsafe-swiftshader"]});
try{
  const p=await browser.newPage({viewport:{width:1390,height:865}}),errors=[];
  p.on("pageerror",e=>errors.push(e.message));p.setDefaultTimeout(30000);
  const q=s=>p.locator(s).first(),click=s=>q(s).click();
  const url=base+(base.endsWith(".github.io")?"/create/":"/create/")+"?stage=world";
  await p.goto(url);
  await q(".we-canvas canvas").waitFor();
  await click("[data-begin]");await click("[data-kind=rover]");await click("[data-add]");
  await p.waitForTimeout(300);
  await click("[data-hide]");
  await click(".we-tree [data-obj=w1]");
  const drive=q("[data-drive-model]");
  await drive.waitFor();
  assert.equal(await drive.inputValue(),"kinematic","a new rover defaults to 2-D differential kinematics");
  assert.match(await q(".we-side").innerText(),/不是独立多刚体轮胎/);
  assert.equal(await p.locator(".we-side [data-key=wheelMass]").count(),0);

  await drive.selectOption("rapier");
  await p.waitForTimeout(200);
  for(const k of ["mass","wheelMass","suspensionK","suspensionC","suspensionTravel","incline","wheelTorque","rollResist","balance"])assert.equal(await p.locator(`.we-side [data-key="${k}"]`).count(),1,"field "+k);
  assert.match(await q(".we-side").innerText(),/Rapier 多刚体/);
  // undo/redo keeps the switch inside the document history
  await click(".we [data-undo]");assert.equal(await drive.inputValue(),"kinematic");
  await click(".we [data-redo]");assert.equal(await drive.inputValue(),"rapier");

  // initial 2 deg pitch. With the stabilizer enabled the run must recover and sag on its springs.
  const incline=p.locator('.we-side [data-key="incline"]');
  await incline.fill("2");await incline.blur();
  await p.locator('.we-side [data-key="balance"]').check();
  await click(".we [data-play]");
  const seconds=async n=>p.waitForFunction(n=>+document.querySelector(".we [data-state]")?.textContent.match(/([\d.]+) s/)?.[1]>=n,n);
  await seconds(2.2);
  const series=q('[aria-label="监测量"]');
  const labels=await p.locator('[aria-label="监测量"] option').allTextContents();
  for(const label of ["车速","轮胎滑移","俯仰角","左轮转速","右轮转速","左轮滑移率","右轮滑移率","左悬架压缩","右悬架压缩","平衡力矩"])
    assert.ok(labels.some(s=>s.includes("双轮底盘 "+label)),"missing readout "+label);
  const value=async label=>{
    const option=labels.find(s=>s.includes("双轮底盘 "+label));
    await series.selectOption({label:option});await p.waitForTimeout(500);
    return parseFloat(await q(".we-meter strong.we-value").innerText());
  };
  const pitch=await value("俯仰角");
  assert.ok(Math.abs(pitch)<1.5,"stabilizer holds the chassis near level: "+pitch);
  const compression=await value("左悬架压缩");
  assert.ok(compression>5,"the chassis sags on the suspension: "+compression);
  const speed=await value("车速");
  assert.ok(speed<.2,"idle, no throttle: "+speed);

  const download=p.waitForEvent("download");
  await p.getByRole("button",{name:"导出运行数据 CSV"}).click();
  const csv=await readFile(await (await download).path(),"utf8");
  assert.ok(csv.includes("俯仰角 °")&&csv.includes("左悬架压缩 mm")&&csv.includes("平衡力矩 N·m"),"new readouts reach the CSV");
  assert.ok(csv.split(/\r?\n/).length>4);

  // Same 2 deg initial pitch, stabilizer off: a real two-wheel chassis tips over.
  await click(".we [data-play]");
  await click(".we-tree [data-obj=w1]");
  const box=p.locator('.we-side [data-key="balance"]');assert.equal(await box.isChecked(),true);
  await box.uncheck();
  await click(".we [data-play]");
  await seconds(1.8);
  await series.selectOption({label:labels.find(s=>s.includes("双轮底盘 俯仰角"))});
  await p.waitForTimeout(400);
  const fallen=parseFloat(await q(".we-meter strong.we-value").innerText());
  assert.ok(fallen>5||fallen<-5,"without the stabilizer the chassis falls: "+fallen);

  // The venue panel exposes the equivalent slope used only by the Rapier world.
  await click(".we [data-play]");
  await click("[data-env]");
  const slope=q('[data-key="slope"]');await slope.waitFor();
  assert.equal(await slope.inputValue(),"0");
  assert.match(await q(".we-side").innerText(),/等效坡度/);

  // Optional anti-tip skid assembly: still off by default, then enabled while
  // the stabilizer stays off. The chassis started at 2 deg and would fall
  // (previous step proved that); the skids should let it stand near level.
  await click(".we-tree [data-obj=w1]");
  const skids=p.locator('.we-side [data-key="supportSkids"]');
  await skids.waitFor();
  assert.equal(await skids.isChecked(),false,"skids are an explicit opt-in");
  assert.equal(await p.locator('.we-side [data-key="skidReach"]').count(),0);
  assert.equal(await p.locator('.we-side [data-key="balance"]').isChecked(),false);
  await skids.check();
  await p.waitForTimeout(200);
  assert.equal(await p.locator('.we-side [data-key="skidReach"]').count(),1);
  assert.match(await q(".we-side").innerText(),/防倾滑撬/);
  await click(".we [data-play]");
  await seconds(2.4);
  const skidLabels=await p.locator('[aria-label="监测量"] option').allTextContents();
  for(const label of ["后滑撬支反力","前滑撬支反力"])
    assert.ok(skidLabels.some(s=>s.includes("双轮底盘 "+label)),"missing skid readout "+label);
  await series.selectOption({label:skidLabels.find(s=>s.includes("双轮底盘 俯仰角"))});
  await p.waitForTimeout(400);
  const held=parseFloat(await q(".we-meter strong.we-value").innerText());
  assert.ok(Math.abs(held)<2,"skids hold the unassisted chassis near level: "+held);
  const skidDownload=p.waitForEvent("download");
  await p.getByRole("button",{name:"导出运行数据 CSV"}).click();
  const skidCsv=await readFile(await (await skidDownload).path(),"utf8");
  assert.ok(skidCsv.includes("前滑撬支反力 N")&&skidCsv.includes("后滑撬支反力 N"),"skid readouts reach the CSV");
  assert.deepEqual(errors,[]);
  console.log("OK: opt-in model switch, stabilizer, suspension readouts, CSV, falling without assist, slope panel and anti-tip skids — pitch",pitch,"deg / sag",compression,"mm / no-assist",fallen,"deg / skid-held",held,"deg");
}finally{await browser.close()}
