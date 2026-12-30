// Browser regression for full-canvas routing. Only expose the editor API in this test tab.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";

const base = process.env.TEST_BASE || "http://127.0.0.1:8789";
const b = await chromium.launch({
  executablePath: process.env.EDGE_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  args: ["--disable-gpu"],
});
try {
  const p = await b.newPage({viewport:{width:1280,height:820}});
  const q = s => p.locator(s), errors = [];
  p.on("pageerror", e => errors.push(e.message));
  await p.route("**/studio-kit.js", async route=>{
    const h=await route.fetch();
    await route.fulfill({response:h,body:(await h.text()).replace("export function mount(api) {","export function mount(api) {window.qa=api;")});
  });
  await p.route("**/api/assistant/status", r=>r.fulfill({json:{enabled:false}}));
  const init=async list=>{
    await p.goto(base+(base.includes("github.io")?"/create/":"/create"),{waitUntil:"domcontentloaded"});
    await q("[data-auto]").waitFor({state:"attached"});
    await p.evaluate(list=>{
      for(const k of list.split(" "))qa.addModel(qa.models.get(k));
      qa.toggleAssistant(true);
    },list);
  };
  const auto=()=>q("[data-auto]").click();
  const ask=text=>p.evaluate(s=>qa.askAssistant(s),text);
  const checked=()=>q(".route-line input:checked").count();
  const wires=()=>p.evaluate(()=>qa.wires.map(w=>w.map(t=>t.key).join(" ")));
  const apply=()=>q("[data-answer-box] [data-build]").click();
  const close=()=>q(".kit-close").click();
  const nine="esp oled bme280 soil water dht11 vl53l0x servo usb5v";
  await init(nine);
  await auto();
  assert.equal(await checked(),25);
  await q(".route-line input").first().uncheck();
  await apply();
  const before=await wires();
  assert.equal(before.length,24);
  assert.equal(await checked(),1);
  await apply();
  assert.equal((await wires()).length,25);
  assert.deepEqual((await wires()).slice(0,24),before);
  assert.equal(await checked(),0);
  await close();
  await q("[data-undo]").click();
  assert.deepEqual(await wires(),before);
  console.log("Partial application, preservation, re-scan and undo passed");

  await init("esp oled dht11");
  await ask("把 ESP32 D18 接 OLED SDA，#1.D19 接 #2.SCL");
  assert.equal(await checked(),2);
  await apply();
  assert.deepEqual(await wires(),["part-1:D18 part-2:SDA","part-1:D19 part-2:SCL"]);
  await close();
  await ask("还有哪些没接线？");
  await q("[data-review-routes]").last().click();
  assert.equal(await checked(),5);
  await apply();
  assert.equal((await wires()).length,7);
  assert.equal(await checked(),0);
  await close();
  await auto();
  await q("[data-route-code]").click();
  await q("[data-assistant-open]").last().click();
  assert.match(await q("[data-code-body]").innerText(),/I2C_SDA_PIN\s+18\s+#define I2C_SCL_PIN\s+19/);
  console.log("Named pins, chat review, remapped I2C, code preview passed");

  await init("esp oled");
  await p.evaluate(()=>qa.editor.value="#define SDA_PIN 18\nvoid setup(){Wire.begin(SDA_PIN,19);}");
  await auto();
  await apply();
  assert.ok((await wires()).includes("part-1:D18 part-2:SDA"));
  assert.ok((await wires()).includes("part-1:D19 part-2:SCL"));
  await init("esp dht11 dht11 oled bme280");
  await auto();
  assert.equal(await checked(),14);
  await apply();
  assert.equal(new Set((await wires()).filter(s=>s.endsWith(":DATA")).map(s=>s.split(" ")[0])).size,2);
  assert.equal(await checked(),0);
  await init("esp dht11 dht11");
  await ask("DHT11 DATA 接 GPIO4");
  assert.equal(await checked(),0);
  assert.match(await q(".route-result").innerText(),/无法唯一匹配/);
  await close();
  await ask("#1.D34 接 #2.DATA");
  assert.ok(await q("[data-build]").isDisabled());
  assert.match(await q(".route-warn").innerText(),/仅可输入/);
  await init("esp oled");
  await auto();
  await q(".route-select select").nth(1).selectOption("part-1:D18");
  await q(".route-select select").nth(3).selectOption("part-2:SDA");
  await q(".route-card button").filter({hasText:"加入待接清单"}).click();
  assert.equal(await checked(),4);
  await apply();
  assert.ok((await wires()).includes("part-1:D18 part-2:SDA"));
  console.log("Source hints, manual override, input-only pins and duplicate sensors passed");

  await init("esp dht11");
  await p.evaluate(()=>{
    qa.root.dispatchEvent(new CustomEvent("workbench-assistant-provider",{detail:async payload=>{
      window.probe=payload;
      return {text:"检查完成",connections:["#1.D4 → #2.DATA","#1.3V3 → #2.GND","#1.D21 → #2.NC","#99.D7 → #2.DATA"]}
    }}));
  });
  await auto();
  await q("[data-ai-route]").click();
  await q(".route-result").filter({hasText:"检查完成"}).waitFor();
  const request=await p.evaluate(()=>probe);
  assert.equal(request.context.parts[0].pins.length,30);
  assert.equal(request.context.parts[1].ref,"#2");
  assert.equal(request.context.wires.length,0);
  assert.ok(!request.program);
  assert.equal(await q(".route-line").count(),5);
  assert.equal(await checked(),2);
  await q(".route-line").last().locator("input").check();
  assert.ok(await q("[data-build]").isDisabled());
  assert.match(await q(".route-warn").innerText(),/电源短接/);
  await q(".route-line").last().locator("input").uncheck();
  await q(".route-line").nth(3).locator("input").check();
  await apply();
  assert.ok((await wires()).includes("part-1:D4 part-2:DATA"));
  assert.equal((await wires()).length,3);
  console.log("Provider payload, invalid pins, short circuit and alternate signal passed");

  await init("esp oled");
  await auto();
  await p.evaluate(()=>qa.editor.value="changed draft");
  await apply();
  assert.match(await q(".kit-status").innerText(),/已变化/);
  assert.equal((await wires()).length,0);
  for(const [list,count] of [["esp a4988 dc12 nema17",13],["pico oled bme280",8],["bluepill oled bme280",8],
    ["esp l298n tt tt aa4 usb5v",15],["esp uln2003 byj48 usb5v",12],
    ["esp32-s3-devkitc-1 oled bme280",8],["esp32-c3-devkitm-1 oled dht11",7],
    ["picow oled bme280",8],["esp st7735 oled",11],["at89s52 usb5v button6",5]]){
    await init(list);
    await auto();
    assert.equal(await checked(),count,list);
    await apply();
    assert.equal(await checked(),0,list);
    assert.equal((await wires()).length,count,list);
  }
  await init("esp oled breadboard170");
  await p.evaluate(()=>{
    for(const ends of [["part-1:D21","part-3:A1"],["part-3:E1","part-2:SDA"]])qa.wires.push(ends.map(k=>qa.pins.get(k)));
    qa.refresh();
  });
  await auto();
  assert.equal(await checked(),3);
  await apply();
  assert.equal((await wires()).length,5);
  await p.goto(base+(base.includes("github.io")?"/create/":"/create")+"?pcb=schematic",{waitUntil:"domcontentloaded"});
  for (const sel of ["#sch-sample","#generate","#insert"])await q(sel).click();
  await p.evaluate(()=>{
    for(const k of ["oled","servo","usb5v"])qa.addModel(qa.models.get(k));
    qa.toggleAssistant(true);
  });
  await auto();
  await apply();
  const pcb=await wires();
  assert.ok(pcb.some(s=>s.includes("U1.D21")&&s.includes("SDA")));
  assert.ok(pcb.some(s=>s.includes("PWM")&&!s.includes("U1.D18")));
  console.log("Breadboard continuity and PCB onboard GPIO reservation passed");

  await init("esp oled dht11");
  await p.evaluate(()=>{
    window.probe=null;
    qa.root.dispatchEvent(new CustomEvent("workbench-assistant-provider",{detail:async payload=>{
      window.probe=payload;
      return {text:"<img src=broken>项目验证",connections:["#1.D4 → #3.DATA"]}
    }}));
  });
  await q("[data-assistant-question]").fill("每三秒记录一次温度");
  await q("[data-assistant-suggestions] button").filter({hasText:"完整方案"}).click();
  await q("[data-review-routes]").last().waitFor();
  const query=await p.evaluate(()=>probe.question);
  assert.match(query,/每三秒记录一次温度/);
  assert.match(query,/完整方案、器件清单、接线、开发环境/);
  assert.equal(await q(".assistant-message img[src=broken]").count(),0);
  // Exercise the actual catalog against a fixed counterpart. This checks
  // reference integrity, not completeness of a physical wiring diagram.
  const coverage=await p.evaluate(async()=>{
    const {routing}=await import("/studio-routing.js");
    const {models,portKey}=qa;
    const graph=()=>false;
    graph.net=portKey;
    const api={models,portKey,pins:new Map(),parts:new Map(),wires:[],powerSources:()=>[],editor:{value:""},
      circuitGraph:()=>graph,planFromCanvas:()=>null,preset:()=>null,driverPlans:()=>[],target:()=>"b",oledSetting:()=>60};
    const planner=routing(api,{},document,()=>{});
    const totals={entries:0,contacts:0,pending:0,noPort:0,any:0,signal:0,other:0};
    function mount(id,m){
      api.parts.set(id,{id,model:m,label:m.name});
      for(const [pin] of m.contacts){
        const key=portKey(id,pin);
        api.pins.set(key,{key,part:id,id:pin})
      }
    }
    const rowKeys=new Set((await (await fetch("/catalog.json")).json()).map(row=>row[0]));
    for(const key of rowKeys){
      const m=models.get(key);
      if(!m)throw Error("Catalog entry not in workspace "+key);
      totals.entries++;
      const board=m.controller||["esp","pico","atmega"].includes(key);
      api.parts.clear();api.pins.clear();
      mount("b",board?m:models.get("esp"));
      mount("p",board?models.get("aht20"):m);
      const info=planner.info();
      if(!m.contacts.length){
        if(!info.notes.length)throw Error("Missing terminal guidance "+key);
        if(m.kind==="pending")totals.pending++;else totals.noPort++;
        continue
      }
      totals.contacts++;
      if(new Set(info.lines).size!==info.lines.length)throw Error("Duplicate "+key);
      for(const line of info.lines){
        const [a,b]=line.split(" → ");
        if(![a,b].every(e=>api.pins.has(portKey(e.startsWith("#1.")?"b":"p",e.slice(3)))))throw Error("Unknown contact "+key+" "+line)
      }
      if(info.lines.length)totals.any++;else totals.other++;
      if(info.lines.some(s=>!/GND|VCC|VSS|VDD|3V3|5V|地线/.test(s)))totals.signal++;
    }
    return totals
  });
  console.log("Catalog + ESP32 or AHT20 fixture",coverage);
  assert.ok(coverage.entries>=6295);
  assert.equal(coverage.entries,coverage.contacts+coverage.pending+coverage.noPort);
  assert.ok(coverage.signal>3000);
  await init("stm32f407vgt6 aht20 dc33");
  await auto();
  assert.equal(await q(".route-line").filter({hasText:"软件总线候选"}).count(),2);
  assert.equal(await q(".route-line").filter({hasText:"软件总线候选"}).locator("input:checked").count(),0);
  await q(".route-controls button").filter({hasText:"选用软件总线"}).click();
  await apply();
  assert.equal((await wires()).length,5);
  assert.equal(await checked(),0);
  console.log("Explicit software bus and external 3.3 V passed");

  await init("esp soil water dht11 bme280 bh1750 greenled resistor220");
  await auto();
  await apply();
  assert.equal((await wires()).length,20);
  await q("[data-link-code]").click();
  await q("[data-assistant-run]").click();
  const green=q(".device.greenled .io-indicator");
  await p.waitForFunction(()=>qa.running());
  assert.equal(await green.getAttribute("data-on"),"false");
  await q('[data-level="part-2"]').evaluate(el=>{el.value=10;el.dispatchEvent(new Event("input"))});
  await p.waitForFunction(()=>document.querySelector(".greenled .io-indicator").dataset.on==="true");
  assert.match(await q("[data-log]").innerText(),/LightLevel/);
  console.log("Multi-input ADC, DHT, I2C and series LED threshold passed");

  await init("esp dht11 oled mg90 usb5v");
  await auto();await apply();
  await q('[aria-label="读取信号"]').selectOption({index:1});
  await q('[aria-label="阈值"]').fill("50");
  await q("[data-link-code]").click();await q("[data-assistant-run]").click();
  await p.waitForFunction(()=>qa.monitorSnapshot().fields.some(([name,text])=>name.includes("MG90")&&text==="90°"));
  assert.match(await q(".device.oled").innerText(),/RH%: 58/);
  console.log("Actual humidity output to OLED and servo passed");

  // Digital-only GPIO must not produce a convincing ADC result, even when a
  // wire was drawn manually or imported before planner checks were introduced.
  const connect=async pairs=>p.evaluate(pairs=>{
    for(const [a,b] of pairs)qa.joinPins(qa.pins.get(a),qa.pins.get(b))
  },pairs);
  await init("esp soil");
  await p.evaluate(()=>qa.editor.value='#define IN 39\nvoid loop(){Serial.println("analogRead(32)");analogRead(IN); /* analogRead(18) */}');
  await auto();
  const analogLine=q(".route-line").filter({hasText:"AOUT"});
  assert.match(await analogLine.innerText(),/VN .*AOUT/);
  await close();
  await q("[data-assistant-question]").fill("用 GPIO 35 读取土壤湿度");
  await auto();
  assert.match(await analogLine.innerText(),/D35 .*AOUT/);
  await close();
  await q("[data-assistant-question]").fill("用 GPIO18 读取土壤湿度");
  await auto();
  assert.match(await analogLine.innerText(),/不支持 ADC/);
  assert.ok(!await analogLine.locator("input").isChecked());
  assert.ok(await q("[data-route-build-code]").isDisabled());
  await analogLine.locator("input").check();
  assert.ok(await q("[data-route-build-code]").isEnabled());
  await init("esp soil dht11");
  await connect([["part-1:D32","part-3:DATA"]]);
  await p.evaluate(()=>qa.editor.value="const uint8_t inputPin = 32; void loop(){analogRead(inputPin);}");
  await auto();
  assert.match(await analogLine.innerText(),/已占用/);
  assert.ok(!await analogLine.locator("input").isChecked());
  await init("esp soil");
  await p.evaluate(()=>qa.editor.value="const int pinA=35+1; void loop(){analogRead(pinA);}");
  await auto();
  assert.doesNotMatch(await analogLine.innerText(),/原程序指定/);
  console.log("Source ADC declarations, aliases, goal precedence and occupied pin checks passed");
  const soilPower=[["part-1:3V3","part-2:VCC"],["part-1:GND-L","part-2:GND"]];
  const badAdc=["part-1:D18","part-2:AOUT"];
  await init("esp soil");
  await ask("#1.D18 接 #2.AOUT");
  assert.ok(await q("[data-build]").isDisabled());
  assert.match(await q(".route-warn").innerText(),/GPIO 18 不支持 ADC/);
  assert.equal((await wires()).length,0);
  await close();
  await connect([...soilPower,badAdc]);
  const draft="void setup(){Serial.begin(115200);} void loop(){Serial.println(analogRead(18));delay(100);}";
  await q("[data-sketch]").fill(draft);
  await q("[data-start]").click();
  assert.equal(await p.evaluate(()=>qa.running()),false);
  assert.match(await q("[data-log]").innerText(),/GPIO 18 不支持 ADC/);
  await q("[data-check]").click();
  assert.match(await q("[data-check-message]").innerText(),/不支持 ADC/);
  await q("[data-close-check]").click();
  await auto();
  assert.equal(await q("[data-sample-code]").count(),0);
  assert.ok(await q("[data-route-code]").isDisabled());
  const repair=q("[data-repair-adc]");
  const oldWires=await wires();
  await q('select[aria-label*="改接 ADC1"]').selectOption("part-1:D35");
  await repair.click();
  assert.equal(await q("[data-sketch]").inputValue(),draft);
  assert.deepEqual((await wires()).slice(0,2),oldWires.slice(0,2));
  assert.equal((await wires())[2],"part-1:D35 part-2:AOUT");
  await close();await q("[data-undo]").click();
  assert.deepEqual(await wires(),oldWires);
  await q("[data-redo]").click();await auto();
  await q("[data-adc-edit]").click();
  assert.equal(await q("[data-sketch]").inputValue(),draft);
  await q("[data-assistant-run]").click();
  assert.equal(await q("[data-sketch]").inputValue(),draft.replace("18","35"));
  await p.waitForFunction(()=>document.querySelector("[data-log]").innerText.includes("2048"));
  await init("esp soil breadboard170 water");
  await connect([...soilPower,["part-1:D18","part-3:A1"],["part-3:E1","part-2:AOUT"],["part-1:D34","part-4:S"]]);
  await auto();
  assert.equal(await q('select[aria-label*="改接 ADC1"] option[value="part-1:D34"]').count(),0);
  await connect([["part-1:D35","part-3:A2"]]);
  await repair.click();
  assert.match(await q(".kit-status").innerText(),/已变化/);
  assert.ok((await wires()).includes("part-1:D18 part-3:A1"));
  await close();await auto();await repair.click();
  assert.ok((await wires()).includes("part-1:D32 part-3:A1"));
  assert.ok((await wires()).includes("part-3:E1 part-2:AOUT"));
  await init("esp soil water");
  await connect([...soilPower,badAdc,["part-1:D18","part-3:S"]]);
  await auto();
  assert.equal(await repair.count(),0,"Shared GPIO cannot be silently moved");
  await init("esp rain");
  await ask("#1.D18 接 #2.DO");
  assert.ok(await q("[data-build]").isEnabled(),"Digital output remains compatible");
  await init("esp mq2 usb5v");
  await connect([["part-1:GND-L","part-3:GND"],["part-3:5V","part-2:VCC"],["part-3:GND","part-2:GND"],["part-1:D34","part-2:AO"]]);
  await auto();
  assert.match(await q(".route-card").first().innerText(),/分压或转换电平/);
  assert.equal(await repair.count(),0);
  await close();
  await q("[data-sketch]").fill(draft.replace("18","34"));
  await q("[data-start]").click();
  assert.equal(await p.evaluate(()=>qa.running()),false);
  assert.match(await q("[data-log]").innerText(),/分压或转换电平/);
  const patch=await p.evaluate(async()=>{
    const {adcPinEdit}=await import("/studio-pin-planner.js");
    const source='#define PAD 18\n// analogRead(18)\nvoid loop(){Serial.print("analogRead(18)");Serial.println(analogRead(PAD));delay(180);}';
    const skip=[
      source+" void foo(){digitalWrite(PAD,HIGH);}",
      "void loop(){analogRead(18);analogRead(35);}",
      "void loop(){analogRead(18);analogRead(18+1);}",
      "void setup(){pinMode(18,OUTPUT);}void loop(){analogRead(18);}",
      "int pin=18; void loop(){pin=35;analogRead(pin);}",
    ];
    return {source,changed:adcPinEdit(source,35)?.content,ambiguous:skip.some(s=>adcPinEdit(s,35))};
  });
  assert.equal(patch.changed,patch.source.replace("PAD 18","PAD 35"));
  assert.equal(patch.ambiguous,false);
  console.log("Classic ESP32 ADC, live voltage checks, undoable correction, source-preserving edits and breadboard isolation passed");

  await init("esp mq2 usb5v resistor10k resistor10k");
  await auto();await apply();
  assert.equal((await wires()).length,7);
  assert.equal(await checked(),0);
  await q("[data-sample-code]").click();
  await q("[data-assistant-run]").click();
  await p.waitForFunction(()=>document.querySelector("[data-log]").innerText.includes("1551"));
  await init("esp mq2");
  await ask("#1.D34 接 #2.AO");
  assert.ok(await q("[data-build]").isDisabled());
  assert.match(await q(".route-warn").innerText(),/分压/);
  await init("esp bme280 bmp280");await auto();await apply();
  assert.equal(await q("[data-sample-code]").count(),0);
  assert.match(await q(".route-card").first().innerText(),/共用地址/);
  console.log("Divider readout, high-voltage and I2C collision checks passed");

  await init("esp32-c2 oled");
  await p.evaluate(()=>qa.root.dispatchEvent(new CustomEvent("workbench-assistant-provider",{detail:async()=>({
    text:"Fixture",connections:["GPIO4","GPIO5","SDA","SCL","3V3","GND"]
  })})));
  await auto();
  await q("[data-suggest-pins]").click();
  assert.equal((await wires()).length,0);
  assert.equal(await q("[data-define-pins] input").inputValue(),"GPIO4, GPIO5, SDA, SCL, 3V3, GND");
  await q("[data-define-pins] button:last-child").click();
  assert.equal(await checked(),4);
  await apply();
  assert.equal((await wires()).length,4);
  console.log("Explicit pin confirmation for previously unconfigured part passed");

  await init("esp water");
  await auto();await apply();
  await q("[data-sample-code]").click();
  await p.evaluate(()=>qa.addModel(qa.models.get("soil")));
  await q("[data-assistant-run]").click();
  assert.equal(await p.evaluate(()=>qa.running()),false);
  console.log("Stale launch blocked");
  await init("esp soil");
  await p.evaluate(()=>qa.root.dispatchEvent(new CustomEvent("workbench-assistant-provider",{detail:async payload=>{
    window.requests??=[];window.requests.push(payload);
    return payload.program
      ?{text:"ADC",code:{label:"ADC",content:"void setup(){Serial.begin(115200);} void loop(){Serial.println(analogRead("+(payload.program.failed?"35":"34")+"));delay(100);}"}}
      :{text:"分析",connections:["#1.D35 → #2.AOUT","#1.3V3 → #2.VCC","#1.GND-R → #2.GND"]}
  }})));
  await ask("帮我自动接线并生成代码，用35号脚读取土壤湿度");
  await q(".route-result").filter({hasText:"分析"}).waitFor();
  await q("[data-route-build-code]").click();
  await q("[data-assistant-run]").click();
  const requests=await p.evaluate(()=>window.requests);
  assert.equal(requests.length,3);
  assert.equal(requests[0].context.wires.length,0);
  assert.ok(requests[1].context.wires.includes("#1.D35 → #2.AOUT"));
  assert.match(requests[2].program.error,/实接 GPIO 35/);
  assert.match(await q("[data-sketch]").inputValue(),/analogRead\(35\)/);
  assert.equal(await p.evaluate(()=>qa.running()),true);
  console.log("Goal-based wiring, actual netlist and firmware correction passed");
  assert.deepEqual(errors,[]);
  console.log("Stale draft, stepper, Pico, STM32 passed",base);
} finally {
  await b.close();
}
