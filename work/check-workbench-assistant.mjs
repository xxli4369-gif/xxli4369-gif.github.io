import { readFile, mkdtemp, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { join } from "node:path";
import assert from "node:assert/strict";

const profile = await mkdtemp(join(import.meta.dirname, "edge-preview-"));
const browser = spawn("C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", [
  "--headless=new", "--disable-gpu", "--no-first-run", "--disable-extensions",
  "--remote-debugging-port=0", "--user-data-dir=" + profile, "about:blank",
], { windowsHide: true, stdio: "ignore" });
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let connection;
try {
  const portFile = join(profile, "DevToolsActivePort");
  let port;
  for (let attempt = 0; attempt < 65 && !port; attempt++) {
    try { port = (await readFile(portFile, "utf8")).split(/\r?\n/)[0]; }
    catch { await pause(80); }
  }
  assert.ok(port);
  const targets = await (await fetch("http://127.0.0.1:" + port + "/json/list")).json();
  connection = new WebSocket(targets.find((target) => target.type === "page").webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    connection.onopen = resolve;
    connection.onerror = reject;
  });
  let nextId = 0;
  const pending = new Map();
  const errors = [];
  const diagnostics = [];
  connection.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
    if (message.method === "Runtime.consoleAPICalled") diagnostics.push(...message.params.args.map((arg) => arg.description || arg.value));
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    if (message.error) request.reject(new Error(message.error.message));
    else request.resolve(message.result);
  };
  function send(method, params = {}) {
    const id = ++nextId;
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      connection.send(JSON.stringify({ id, method, params }));
    });
  }
  async function evaluate(expression) {
    const response = await send("Runtime.evaluate", { expression, returnByValue: true });
    assert.equal(response.exceptionDetails, undefined);
    return response.result.value;
  }
  const click = (selector) => evaluate("document.querySelector(" + JSON.stringify(selector) + ").click()");
  const read = (selector) => evaluate("document.querySelector(" + JSON.stringify(selector) + ").textContent");
  const resize = (width) => send("Emulation.setDeviceMetricsOverride", {
    width, height: 800, deviceScaleFactor: 1, mobile: false,
  });



  await send("Runtime.enable");
  await resize(1120);
  const base = process.env.TEST_BASE||"http://127.0.0.1:8765";
  const waitFor = async (label,check) => {
    for (let attempt=0; attempt<80; attempt++) {
      if (await check()) return;
      await pause(50);
    }
    assert.fail(label + " | " + errors.join(" | "));
  };
  const count = (selector) => evaluate("document.querySelectorAll("+JSON.stringify(selector)+").length");
  const lastReply = "[data-assistant-messages] [data-role=assistant]:last-child";
  const value = () => evaluate("document.querySelector('[data-sketch]').value");
  const edit = (source) => evaluate("((editor)=>{editor.value="+JSON.stringify(source)+";editor.dispatchEvent(new Event('input',{bubbles:true}));})(document.querySelector('[data-sketch]'))");
  const ask = (question) => evaluate("document.querySelector('[data-assistant-question]').value="+JSON.stringify(question)+";document.querySelector('[data-assistant-form]').requestSubmit()");
  const choose = (ide) => evaluate("((control)=>{control.value="+JSON.stringify(ide)+";control.dispatchEvent(new Event('change'));})(document.querySelector('[data-ide]'))");

  assert.deepEqual(await (await fetch(base+"/api/assistant/status")).json(),{enabled:false});
  const blocked = await fetch(base+"/api/assistant/chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question:"状态检查"})});
  assert.equal(blocked.status,503);
  const module = await import("./project-results/deepseek-assistant.mjs");
  const mock = module.createDeepSeekAssistant({apiKey:"fixture-key",model:"fixture-model",request:async (url,options)=>{
    const payload = JSON.parse(options.body);
    assert.equal(url,"https://api.deepseek.com/chat/completions");
    assert.equal(options.headers.Authorization,"Bearer fixture-key");
    assert.equal(payload.model,"fixture-model");
    assert.equal(payload.response_format.type,"json_object");
    assert.ok(!options.body.includes("fixture-key"));
    const context = JSON.parse(payload.messages.at(-1).content);
    assert.equal(context.context.board,"ESP32");
    assert.ok(context.catalog.some(({key,pins})=>key==="tb6612"&&pins.includes("STBY")));
    const result = {text:"测试连接",code:{label:"测试程序",content:"void setup() {}\nvoid loop() {}"}};
    return Response.json({choices:[{message:{content:JSON.stringify(result)}}]});
  }});
  assert.equal(mock.enabled,true);
  const answer = await mock.ask({question:"给我例程",context:{board:"ESP32",environment:"Arduino",file:"sketch.ino",parts:[null]}}, "test");
  assert.equal(answer.code.label,"测试程序");
  await assert.rejects(mock.ask({question:""}, "test"), {status:400});

  await send("Page.navigate",{url:base+"/car"});
  await waitFor("Car workbench loaded",async () => await count(".device.car-chassis") === 1);
  assert.equal(await evaluate("getComputedStyle(document.querySelector('[data-assistant-toggle]')).position"),"fixed");
  await click("[data-assistant-toggle]");
  assert.equal(await read("[data-assistant-mode]"),"本地指引");
  assert.match(await read("[data-assistant-context]"),/ESP32.*Arduino IDE/);
  await click("[data-assistant-prompt*='需要']");
  assert.match(await read(lastReply),/TB6612FNG/);
  assert.match(await read(lastReply),/4×AA/);
  await ask("检查当前项目的接线");
  assert.match(await read(lastReply),/共检查 23 项/);
  await click("[data-wire-index='9']");
  await ask("检查当前项目的接线");
  assert.match(await read(lastReply),/还没接通/);
  assert.match(await read(lastReply),/正极.*→.*VM/);

  const draft = "// 用户工程\nvoid setup() {}\nvoid loop() {}\n";
  await edit(draft);
  await ask("给我小车程序，先预览。");
  assert.equal(await value(),draft);
  await click(lastReply+" [data-assistant-open]");
  assert.match(await read("[data-code-body]"),/CAR_SPEED/);
  await click("[data-file-insert]");
  assert.match(await value(),/IRremote/);
  assert.equal(await evaluate("document.querySelector('#studio-assistant').hidden"),true);
  assert.equal(await evaluate("document.querySelector('[data-run]').disabled"),true);
  await click("[data-assistant-undo]");
  assert.equal(await value(),draft);

  await click("[data-assistant-toggle]");
  await ask("请把小车速度改成128并填入编辑器。");
  assert.match(await value(),/CAR_SPEED = 128/);
  assert.match(await read("[data-log]"),/已填入 sketch\.ino/);
  await click("[data-flash]");
  assert.match(await read("[data-log]"),/智能小车已载入虚拟 Flash/);
  await choose("micropython");
  const pythonDraft = await value();
  assert.match(pythonDraft,/def main/);
  await click("[data-assistant-toggle]");
  assert.equal(await evaluate("document.querySelectorAll('[data-assistant-insert]:not(:disabled)').length"),0);
  await ask("给我这个项目的示例代码");
  assert.match(await read(lastReply),/选择|选中/);
  assert.equal(await value(),pythonDraft);
  await choose("arduino");
  assert.match(await value(),/CAR_SPEED = 128/);

  await evaluate("document.querySelector('#studio-workbench').dispatchEvent(new CustomEvent('workbench-assistant-provider',{detail:(payload)=>{window.assistantPayload=payload;return new Promise(resolve=>{ window.resolveAssistant=resolve; });}}));");
  await ask("不用原程序，生成全新小车代码并填入编辑器");
  await waitFor("Provider received request",()=>evaluate("!!window.assistantPayload"));
  const payload = await evaluate("assistantPayload");
  assert.ok(payload.context.parts.some(({key})=>key==="tb6612"));
  assert.ok(payload.context.wires.some((wire)=>wire.includes("STBY")));
  assert.ok(!JSON.stringify(payload).includes("CAR_SPEED = 128"));
  const newer = "// 等待回复时的手动修改\n";
  await edit(newer);
  await evaluate("resolveAssistant({text:'<img src=broken onerror=alert(1)>',code:{label:'草稿',content:'void setup(){}'}})");
  await waitFor("Mock provider reply",async () => (await read(lastReply)).includes("已保留最新内容"));
  assert.equal(await count(lastReply+" img"),0);
  assert.equal(await value(),newer);

  await send("Page.navigate",{url:base+"/weather"});
  await waitFor("Weather workbench loaded",async () => await count(".device.dht11") === 1);
  await click("[data-assistant-toggle]");
  await ask("天气站需要什么器件，怎么接线？");
  assert.match(await read(lastReply),/DHT11/);
  assert.match(await read(lastReply),/GPIO21.*SDA/);
  assert.match(await read(lastReply),/GPIO4.*DATA/);
  const scene = await send("Page.captureScreenshot",{format:"png"});
  await writeFile(join(import.meta.dirname,"workbench-assistant-review.png"),Buffer.from(scene.data,"base64"));
  await resize(320);
  assert.equal(await evaluate("document.documentElement.scrollWidth"),await evaluate("document.documentElement.clientWidth"));
  assert.equal(await evaluate("document.querySelector('#studio-assistant').getBoundingClientRect().right <= innerWidth"),true);
  assert.deepEqual(errors,[]);
  console.log("Passed: current parts and wiring, code preview and insertion, undo, IDE isolation, async edit protection, provider JSON contract, and responsive assistant.");
} finally {
  connection?.close();
  browser.kill();
}
