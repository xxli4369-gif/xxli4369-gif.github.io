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
  await resize(1100);
  const base = "http://127.0.0.1:8765";
  await send("Page.navigate",{url:base+"/weather"});
  const until = async (label,predicate) => {
    for (let attempt = 0; attempt < 100; attempt++) {
      if (await predicate()) return;
      await pause(75);
    }
    const status = await evaluate("document.querySelector('[data-view-link]')?.textContent");
    assert.fail(label+" | "+status+" | "+errors.concat(diagnostics).join(" | "));
  };
  const readValue = (selector) => evaluate("document.querySelector("+JSON.stringify(selector)+").value");
  const set = (selector,value) => evaluate("(el=>{el.value="+JSON.stringify(value)+";el.dispatchEvent(new Event('input'));})(document.querySelector("+JSON.stringify(selector)+"))");
  const viewerText = (selector) => evaluate("document.querySelector('iframe')?.contentDocument?.querySelector("+JSON.stringify(selector)+")?.textContent");
  await until("Workstation loaded",()=>evaluate("!!document.querySelector('.device.dht11') && document.querySelector('[data-monitor-context]').textContent.includes('Wi')"));
  await click("[data-flash]");
  await click("[data-run]");
  await click("[data-monitor-toggle]");
  await click("[data-share-start]");
  await until("Share generated",()=>evaluate("Boolean(document.querySelector('[data-share-url]').value)"));
  const viewUrl = await readValue("[data-share-url]");
  const viewPath = new URL(viewUrl).pathname;
  assert.match(viewPath,/^\/view\/[\w-]{24}$/);
  const id = viewPath.split("/").at(-1);
  const qr = await fetch(base+"/api/projects/"+id+"/qr");
  assert.equal(qr.status,200);
  assert.match(await qr.text(),/<svg\b/);
  await evaluate("(()=>{const f=document.createElement('iframe');f.width=390;f.height=690;f.src="+JSON.stringify(viewPath)+";document.body.prepend(f);})()");
  await until("Mobile browser first snapshot",async () => (await viewerText("[data-monitor-fields]"))?.includes("26.5 °C"));
  await set("[data-weather-temperature]","31.2");
  await set("[data-weather-humidity]","67");
  await until("Live temperature update",async () => (await viewerText("[data-monitor-fields]"))?.includes("31.2 °C"));
  assert.match(await viewerText("[data-monitor-fields]"),/67\.0 %/);
  assert.equal(await evaluate("document.querySelector('iframe').contentDocument.querySelectorAll('[data-monitor-charts] polyline').length"),2);
  assert.equal(await evaluate("(()=>{const d=document.querySelector('iframe').contentDocument.documentElement;return d.scrollWidth === d.clientWidth;})()"),true);
  const clip = await evaluate("(()=>{const r=document.querySelector('iframe').getBoundingClientRect();return {x:r.left,y:r.top+scrollY,width:r.width,height:r.height};})()");
  const image = await send("Page.captureScreenshot",{format:"png",captureBeyondViewport:true,clip:{...clip,scale:1}});
  await writeFile(join(import.meta.dirname,"project-results","mobile-results-review.png"),Buffer.from(image.data,"base64"));
  await click("[data-share-stop]");
  await until("Open viewer told share ended",async () => (await viewerText("[data-view-link]")) === "分享已结束");
  assert.equal((await fetch(base+viewPath)).status,404);

  const create = await fetch(base+"/api/projects",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({source:"device"})});
  const {id:deviceId,writeToken} = await create.json();
  const endpoint = base+"/api/projects/"+deviceId;
  const packet = JSON.stringify({board:"ESP32 实物",metrics:[{name:"小车速度",value:0.38,unit:"m/s"}]});
  const telemetry = {method:"POST",headers:{"Content-Type":"application/json"},body:packet};
  assert.equal((await fetch(endpoint+"/readings",telemetry)).status,403);
  telemetry.headers.Authorization = "Bearer "+writeToken;
  assert.equal((await fetch(endpoint+"/readings",telemetry)).status,200);
  await evaluate("document.querySelector('iframe').src="+JSON.stringify("/view/"+deviceId));
  await until("Physical Wi-Fi data rendered",async () => (await viewerText("[data-monitor-fields]"))?.includes("小车速度0.38 m/s"));
  assert.equal((await fetch(endpoint,{method:"DELETE",headers:telemetry.headers})).status,200);

  await send("Page.navigate",{url:base+"/ble"});
  await until("BLE UI enabled",()=>evaluate("!!document.querySelector('[data-ble-connect]') && !document.querySelector('[data-ble-controls]').hidden"));
  await evaluate("(" + (() => {
    const characteristics = [
      {id:"2a6e",reading:2750},
      {id:"2a6f",reading:6250},
    ].map(({id,reading}) => {
      const char = new EventTarget();
      char.uuid = "0000"+id+"-0000-1000-8000-00805f9b34fb";
      char.properties = {notify:true,read:true};
      char.startNotifications = async () => char;
      char.update = (value) => {
        char.value = new DataView(new ArrayBuffer(2));
        char.value.setInt16(0,value,true);
        char.dispatchEvent(new Event("characteristicvaluechanged"));
      };
      char.update(reading);
      char.readValue = async () => char.value;
      return char;
    });
    const device = new EventTarget();
    device.name = "ESP32 BLE 测试设备";
    device.gatt = {
      connected:false,
      async connect() { this.connected=true; return this; },
      disconnect() { this.connected=false;device.dispatchEvent(new Event("gattserverdisconnected")); },
      async getPrimaryService(uuid) {
        if (uuid !== "environmental_sensing") throw new Error("Unexpected service");
        return { getCharacteristics: async () => characteristics };
      },
    };
    Object.defineProperty(navigator,"bluetooth",{value:{ requestDevice:async({filters}) => {
      if (filters[0].services[0] !== "environmental_sensing") throw new Error("Unexpected filter");
      return device;
    }}});
    globalThis.emitBluetooth = (value) => characteristics[0].update(value);
  }).toString() + ")()");
  await click("[data-ble-connect]");
  await until("BLE characteristic reading shown",async () => (await read("[data-monitor-fields]")).includes("27.5 °C"));
  assert.match(await read("[data-monitor-fields]"),/62.5 %/);
  await evaluate("emitBluetooth(-525)");
  await until("BLE temperature notification updated",async () => (await read("[data-monitor-fields]")).includes("-5.25 °C"));
  await click("[data-ble-disconnect]");
  assert.match(await read("[data-view-link]"),/已断开/);
  assert.deepEqual(errors,[]);
  console.log("Passed: workbench live Wi-Fi sharing, QR, mobile layout, live physical telemetry API and token authorization, revocation, mock BLE read/notification/disconnect.");
} finally {
  connection?.close();
  browser.kill();
}
