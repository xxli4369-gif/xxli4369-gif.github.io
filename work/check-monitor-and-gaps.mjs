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
  connection.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.text);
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
  await resize(1024);
  const fragment = await readFile(process.argv[2], "utf8");
  const page = "<!doctype html><meta name='viewport' content='width=device-width,initial-scale=1'><body style='margin:0'>" + fragment;
  await send("Page.navigate", { url: "data:text/html;charset=utf-8;base64," + Buffer.from(page).toString("base64") });
  for (let attempt = 0; attempt < 60; attempt++) {
    if (await evaluate("!!document.querySelector('.device.esp') && !!document.querySelector('[data-catalog-count]').textContent")) break;
    await pause(50);
  }





  const set=(selector,value,event="change")=>evaluate("(el=>{el.value="+JSON.stringify(value)+";el.dispatchEvent(new Event("+JSON.stringify(event)+"));})(document.querySelector("+JSON.stringify(selector)+"))");
  const count=(selector)=>evaluate("document.querySelectorAll("+JSON.stringify(selector)+").length");
  const search=(term)=>set("[data-part-search]",term,"input");
  assert.equal(await count("template[data-photo]"),51);
  assert.equal(await count("[data-ide] option"),17);
  await click("[data-library] > summary");
  await search("蓝牙");
  assert.equal(await count("[data-model=esp]"),1);
  await click("[data-library-view=missing]");
  await search("");
  const missing=await read("[data-catalog-count]");
  assert.match(missing,/^\d+ 条待补目录记录$/);
  await search("ESP32-C3 SuperMini");
  assert.ok((await read("[data-catalog]")).includes("ESP32-C3 SuperMini"));
  assert.equal(await count("[data-catalog] [data-model]"),0);
  await search("不存在的自定义型号123");
  await click("[data-catalog] button");
  assert.equal(await evaluate("document.querySelector('[data-custom-name]').value"),"不存在的自定义型号123");
  await click(".custom-form > summary");
  await click("[data-library] > summary");
  await click("[data-monitor-toggle]");
  assert.equal(await evaluate("document.querySelector('[data-monitor-toggle]').getAttribute('aria-expanded')"),"true");
  assert.equal(await read("[data-monitor-state]"),"待运行");
  await click("[data-flash]");
  await click("[data-run]");
  assert.equal(await read("[data-monitor-state]"),"运行中");
  assert.equal(await read("[data-monitor-fields] dd"),"Hello ESP32");
  await set("[data-monitor-format]","desktop");
  assert.equal(await evaluate("document.querySelector('[data-monitor-preview]').dataset.format"),"desktop");
  await set("[data-monitor-route]","ble");
  assert.ok((await read("[data-monitor-route-note]")).includes("GATT"));
  const b=await evaluate("(()=>{const r=document.querySelector('#studio-monitor').getBoundingClientRect();return{x:r.left,y:r.top+scrollY,width:r.width,height:r.height};})()");
  const shot=await send("Page.captureScreenshot",{format:"png",captureBeyondViewport:true,clip:{...b,scale:1}});
  await writeFile(join(import.meta.dirname,"remote-preview-review.png"),Buffer.from(shot.data,"base64"));
  await click("[data-clear]");
  assert.equal(await read("[data-monitor-state]"),"等待输出");
  assert.equal(await read("[data-monitor-fields] dd"),"—");
  await click("[data-monitor-close]");
  assert.equal(await evaluate("document.querySelector('#studio-monitor').hidden"),true);
  await resize(320);
  assert.equal(await evaluate("document.documentElement.scrollWidth"),await evaluate("document.documentElement.clientWidth"));
  assert.deepEqual(errors,[]);
  console.log("Passed: pending-device search and upload fallback; Wi-Fi/BLE plans; mobile and desktop modes; live OLED result and disconnected wire state.");
} finally {
  connection?.close();
  browser.kill();
}

