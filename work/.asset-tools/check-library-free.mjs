import assert from "node:assert/strict";
import {chromium} from "playwright-core";

const base=process.env.TEST_BASE||"http://127.0.0.1:8789";
const browser=await chromium.launch({executablePath:process.env.EDGE_PATH||"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"],
  ...(process.env.TEST_PROXY?{proxy:{server:process.env.TEST_PROXY}}:{})});
try{
  const p=await browser.newPage({viewport:{width:1440,height:920}}),q=s=>p.locator(s);
  const errors=[],remote=[];
  p.on("pageerror",e=>errors.push(String(e)));
  p.on("request",r=>{if(r.url().includes("ThirdParty"))remote.push(r.url())});
  p.setDefaultTimeout(base.includes("github.io")?60000:6000);
  await p.goto(base+"/create"+(base.includes("github.io")?"/":"")+"?example=ranging",{waitUntil:"domcontentloaded"});
  const sketch=q("[data-sketch]"),start=q("[data-start]"),status=q("[data-log]");
  const steps=async()=>parseInt(await q(".nema17 .device-output").textContent());
  const waitFor=async text=>p.waitForFunction(t=>document.querySelector(".pixels")?.textContent===t,text);
  await q("[data-io=distance]").waitFor({state:"attached"});
  const original=await sketch.inputValue();
  assert.match(original,/Adafruit_VL53L0X/);
  await start.click();await waitFor("420 mm");
  assert.equal(await q(".pixels line").count(),127);
  await q("[data-io=distance]").fill("199");await waitFor("199 mm");
  const paused=await steps();await p.waitForTimeout(280);assert.equal(await steps(),paused);
  await q("[data-io=distance]").fill("1620");await waitFor("1620 mm");
  await p.waitForTimeout(300);assert.ok(await steps()>paused);
  assert.ok(await q(".pixels line").evaluateAll(lines=>lines.some(l=>l.getAttribute("y1")!==l.getAttribute("y2"))));
  await start.click();
  await q("[data-hardware]").click();
  const report=await q("[data-hardware-body]").innerText();
  for(const lib of ["Adafruit SSD1306","Adafruit_VL53L0X","Wire.h","Adafruit GFX Library"])assert.ok(report.includes(lib),lib);
  await q("[data-hardware-close]").click();
  assert.equal(await sketch.inputValue(),original);
  console.log("Wired ranging, threshold, curve, real library list and original source OK");
  const run=async code=>{await sketch.fill(code);await start.click()};
  await run(original.replace(/^#include.*$/gm,""));
  await waitFor("1620 mm");await start.click();
  await q("[data-hardware]").click();
  assert.match(await q("[data-hardware-body]").innerText(),/Adafruit_VL53L0X/);
  await q("[data-hardware-close]").click();
  await run(`#define ACTIVE HIGH
int scale(int x) { if(x<0) return 0; return x*2; }
void setup(){Serial.begin(115200);}
void loop(){ Serial.printf("test=%d",scale(150)+ACTIVE); delay(50); }`);
  assert.match(await status.innerText(),/test=301/);await start.click();
  const pololu=`#include <Wire.h>
# include "VL53L0X.h"
#include <ThirdParty/Any.hpp> // no request
VL53L0X tof;
void setup(){ Wire.begin(); tof.setTimeout(500); tof.init(); tof.startContinuous(); }
void loop(){ Serial.println(tof.readRangeContinuousMillimeters()); delay(100); }`;
  await run(pololu);assert.match(await status.innerText(),/1620/);
  await start.click();
  await run(`#include <ThirdParty.hpp>
#define N (128)
int samples[N];
int n = 123;
void setup(){ store(987); }
void loop(){ Serial.print(n); Serial.print(" "); Serial.println(samples[127]); delay(100); }
void store(int n){ for(int i=0;i<N;++i){ samples[i]=n+i; } }`);
  assert.match(await status.innerText(),/123 1114/);await start.click();
  await run("#include <ThirdParty.h>\nvoid setup(){} void loop(){ fake.read(); }");
  assert.match(await status.innerText(),/fake.read/);
  assert.doesNotMatch(await status.innerText(),/未声明的变量 #/);
  assert.equal(await q("#studio-workbench").getAttribute("data-running"),"false");
  await q("[data-log] [data-adapt-sketch]").click();
  assert.match(await q("[data-assistant-question]").inputValue(),/fake.read/);
  await q("[data-assistant-close]").click();
  await run(original.replace("Wire.begin(21, 22)","Wire.begin(22, 21)"));
  assert.match(await status.innerText(),/VL53L0X 无响应/);
  assert.deepEqual(remote,[]);assert.deepEqual(errors,[]);
  console.log("Pololu, arbitrary headers, scopes, explicit errors, wiring failure OK",base);
}finally{await browser.close()}
