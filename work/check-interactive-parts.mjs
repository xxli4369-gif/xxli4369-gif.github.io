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
  const base = "http://127.0.0.1:8765";
  const waitFor = async (label,check) => {
    for (let attempt=0; attempt<65; attempt++) {
      if (await check()) return;
      await pause(50);
    }
    assert.fail(label + " | " + errors.join(" | "));
  };
  const count = (selector) => evaluate("document.querySelectorAll("+JSON.stringify(selector)+").length");
  const set = (selector,value,event = "change") => evaluate("(el=>{el.value="+JSON.stringify(value)+";el.dispatchEvent(new Event("+JSON.stringify(event)+"));})(document.querySelector("+JSON.stringify(selector)+"))");
  const box = (selector) => evaluate("document.querySelector("+JSON.stringify(selector)+").getBoundingClientRect().toJSON()");
  const center = ({x,y,width,height}) => ({x:x+width/2,y:y+height/2});
  const wheel = (point,deltaY) => send("Input.dispatchMouseEvent",{type:"mouseWheel",...point,deltaY,deltaX:0});
  async function drag(point,dx,dy,button = "left") {
    const buttons = button === "left" ? 1 : 4;
    const end = {x:point.x+dx,y:point.y+dy};
    await send("Input.dispatchMouseEvent",{type:"mouseMoved",...point});
    await send("Input.dispatchMouseEvent",{type:"mousePressed",...point,button,buttons,clickCount:1});
    await send("Input.dispatchMouseEvent",{type:"mouseMoved",...end,buttons});
    await send("Input.dispatchMouseEvent",{type:"mouseReleased",...end,button,clickCount:1});
  }
  const near = (actual,expected) => assert.ok(Math.abs(actual-expected)<1,actual+" ≈ "+expected);
  const car = ".device.car-chassis .device-output";
  await send("Page.navigate",{url:base+"/car"});
  await waitFor("Car workbench loaded",async () => await count(".device.car-chassis") === 1);
  assert.equal(await count("template[data-photo]"),51);
  assert.equal(await count(".device.breadboard170 .pin"),170);
  assert.equal(await count("[data-wire-list] button"),23);
  const scene = await box(".scene");
  const pageScroll = await evaluate("scrollY");
  const pin = "[data-pin='part-1:3V3']";
  const anchor = center(await box(pin));
  const board = await box(".device.esp");
  await wheel(anchor,-120);
  await waitFor("Wheel zoom in",async () => (await box(".device.esp")).width > board.width);
  const zoomed = center(await box(pin));
  near(zoomed.x,anchor.x);
  near(zoomed.y,anchor.y);
  await wheel(anchor,120);
  await waitFor("Wheel zoom out",async () => Math.abs((await box(".device.esp")).width-board.width) < .5);
  assert.equal(await evaluate("scrollY"),pageScroll);
  assert.equal(await evaluate("document.querySelector('.scene').scrollTop"),0);

  const panPoint = {x:scene.x+10,y:scene.y+10};
  assert.equal(await evaluate("document.elementFromPoint("+panPoint.x+","+panPoint.y+").className"),"scene");
  await drag(panPoint,42,23);
  const panned = center(await box(pin));
  near(panned.x,anchor.x+42);
  near(panned.y,anchor.y+23);
  await drag(panned,16,11,"middle");
  const middlePanned = center(await box(pin));
  near(middlePanned.x,panned.x+16);
  near(middlePanned.y,panned.y+11);
  await click("[data-fit-view]");
  near((await box(".device.esp")).x,board.x);
  await click("[data-zoom-in]");
  const beforeDrag = center(await box(pin));
  await drag(center(await box(".device.esp .photo")),37,-24);
  const afterDrag = center(await box(pin));
  near(afterDrag.x,beforeDrag.x+37);
  near(afterDrag.y,beforeDrag.y-24);
  const endpoint = await evaluate("((path)=>{const p=path.getPointAtLength(0).matrixTransform(path.getScreenCTM());return{x:p.x,y:p.y};})(document.querySelector('.wires path'))");
  near(endpoint.x,afterDrag.x);
  near(endpoint.y,afterDrag.y);
  await click("[data-fit-view]");

  await click("[data-flash]");
  assert.match(await read("[data-log]"),/智能小车已载入/);
  await click("[data-run]");
  await click("[data-remote-control=forward]");
  assert.equal(await read(car),"正转 65% / 正转 65%");
  assert.equal(await count(".car-wheel:not([hidden])"),2);
  const shot = await send("Page.captureScreenshot",{format:"png",captureBeyondViewport:true});
  await writeFile(join(import.meta.dirname,"smart-car-review.png"),Buffer.from(shot.data,"base64"));
  await click("[data-car-command=left]");
  assert.equal(await read(car),"反转 65% / 正转 65%");
  await click("[data-car-command=forward]");
  await set("[data-car-surface]","dark");
  assert.equal(await read(car),"停止 / 停止");
  assert.match(await read(".device.line-sensor .device-output"),/黑线.*LOW/);
  await set("[data-car-surface]","light");
  await click("[data-car-command=forward]");
  assert.equal(await read(car),"正转 65% / 正转 65%");

  await click("[data-wire-index='0']");
  assert.equal(await read(car),"停止 / 停止");
  await click("[data-pin='part-1:3V3']");
  await click("[data-pin='part-8:F2']");
  assert.equal(await read(car),"停止 / 停止");
  await click("[data-pin='part-8:F2']");
  await click("[data-pin='part-8:A2']");
  assert.equal(await read(car),"正转 65% / 正转 65%");
  await set("[data-sketch]",(await evaluate("document.querySelector('[data-sketch]').value")).replace("CAR_SPEED = 165","CAR_SPEED = 128"),"input");
  await click("[data-flash]");
  await click("[data-run]");
  await click("[data-car-command=reverse]");
  assert.equal(await read(car),"反转 50% / 反转 50%");
  await click("[data-wire-index='8']");
  assert.equal(await read(car),"停止 / 停止");

  const addPart = async (query,key) => {
    await click("[data-library] > summary");
    await set("[data-part-search]",query,"input");
    await click("[data-model='"+key+"']");
  };
  const pageHeight = await evaluate("document.documentElement.scrollHeight");
  for (let i=0;i<4;i++) {
    await addPart("400 孔","breadboard400");
    assert.equal(await count(".device.breadboard400"),i+1);
    near((await box(".scene")).height,scene.height);
    const board = await box("[data-part='part-"+(9+i)+"']");
    assert.ok(board.x >= scene.x && board.right <= scene.right);
    assert.ok(board.y >= scene.y && board.bottom <= scene.bottom);
  }
  assert.equal(await evaluate("document.documentElement.scrollHeight"),pageHeight);
  await click("[data-fit-view]");
  assert.equal(await evaluate("(() => {const scene=document.querySelector('.scene').getBoundingClientRect();return [...document.querySelectorAll('.device')].every(device=>{const b=device.getBoundingClientRect();return b.left>=scene.left && b.right<=scene.right && b.top>=scene.top && b.bottom<=scene.bottom;});})()"),true);

  await send("Page.navigate",{url:base+"/signals"});
  await waitFor("Signal workbench loaded",async () => await count(".device.speaker8") === 1);
  assert.equal(await evaluate("document.querySelector('[data-programming]').hidden"),true);
  await click("[data-generator-run]");
  assert.match(await read(".device.speaker8 .device-output"),/发声.*440 Hz/);
  assert.equal(await count(".generator-wave:not([hidden]) polyline"),1);
  assert.match(await read(".device.ir-led .device-output"),/红外发射/);
  await set("[data-generator-shape]","triangle","input");
  await set("[data-generator-frequency]","880","input");
  assert.match(await read(".device.generator .device-output"),/三角波.*880 Hz/);
  assert.match(await read(".device.speaker8 .device-output"),/880 Hz/);
  assert.equal(await read("[data-monitor-state]"),"运行中");
  assert.match(await read("[data-monitor-fields]"),/三角波.*880 Hz/);
  const audio = await send("Runtime.evaluate",{expression:"document.querySelector('[data-sound]').click()",userGesture:true});
  assert.equal(audio.exceptionDetails,undefined);
  await waitFor("Audio enabled",()=>evaluate("document.querySelector('[data-sound]').getAttribute('aria-pressed') === 'true'"));
  const scope = await send("Page.captureScreenshot",{format:"png"});
  await writeFile(join(import.meta.dirname,"signal-lab-review.png"),Buffer.from(scope.data,"base64"));
  await click("[data-wire-index='2']");
  assert.equal(await read(".device.speaker8 .device-output"),"");
  assert.match(await read(".device.ir-led .device-output"),/红外发射/);
  await click("[data-generator-run]");
  assert.equal(await count(".generator-wave:not([hidden])"),0);

  const wire = async (from,to) => {
    await click("[data-pin='"+from+"']");
    await click("[data-pin='"+to+"']");
  };
  await addPart("L298N","l298n");
  assert.equal(await count(".device.l298n .pin"),13);
  await addPart("400 孔","breadboard400");
  assert.equal(await count(".device.breadboard400 .pin"),400);
  await addPart("MAX4466","mic-max4466");
  await addPart("LiPo","lipo1s");
  assert.equal(await read(".device.mic-max4466 .device-output"),"麦克风未供电");
  await wire("part-9:+ 正极","part-7:上+1");
  await wire("part-7:上+25","part-8:VCC");
  await wire("part-9:− 负极","part-7:上−1");
  await wire("part-7:上−25","part-8:GND");
  assert.equal(await read(".device.mic-max4466 .device-output"),"OUT · 0.89 Vpp");
  await set("[data-mic-level]","75","input");
  assert.equal(await read(".device.mic-max4466 .device-output"),"OUT · 2.22 Vpp");
  await resize(320);
  assert.equal(await evaluate("document.documentElement.scrollWidth"),await evaluate("document.documentElement.clientWidth"));
  assert.deepEqual(errors,[]);
  console.log("Passed: bounded canvas, cursor-centered wheel zoom without scrolling, panning, aligned wire endpoints after drag, repeated part additions, motor and signal projects, and mobile layout.");
} finally {
  connection?.close();
  browser.kill();
}

