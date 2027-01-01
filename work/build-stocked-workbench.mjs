import {specifications,addSpecInfo,showSpecs} from "./device-specs.mjs";
import { compileControllers } from "./controller-catalog.mjs";
import { controllerModels } from "./project-results/controller-models.mjs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { Script } from "node:vm";
import { extraParts } from "./real-parts-extra.mjs";
import { environments, boardEnvironments } from "./workbench-environments.mjs";
import { frontModels as originalModels } from "./generated-front-models.mjs";
import {frontLayouts} from "./front-layouts.mjs";
import { createPeripherals } from "./peripheral-catalog.mjs";
const additions=createPeripherals(),frontModels=[...originalModels,...additions];
const pictured=frontModels.filter(m=>!m.card);
if (new Set(frontModels.map(m=>m.key)).size!==frontModels.length) throw new Error("Duplicate device key");
for(const m of additions){
  const names=new Set(m.contacts.map(([name])=>name));
  if(names.size!==m.contacts.length || m.contacts.some(([n,x,y])=>!n||!(x>=0&&x<=100&&y>=0&&y<=100))) throw new Error("Bad terminals: "+m.key);
  if(m.specs&&!m.specs.includes(m.defaultSpec||m.specs[0])) throw new Error("Bad spec: "+m.key);
  if(m.signal&&m.signal.slice(1,5).some(s=>s&&!names.has(s))) throw new Error("Bad signal: "+m.key);
}

const work = import.meta.dirname;
const brandMark=(await readFile(join(work,"project-results","brand.svg"),"utf8")).trim();
const viz = process.env.WORKBENCH_PREVIEWS || join(homedir(),".codex/visualizations/2026/12/09/01a2597d-ae85-7772-b7ee-c42d76aefad8");
const previewEnabled = existsSync(viz);
const [shell, source, previous, rawCatalog, rawSt, rawPacks, weatherSketch, weatherAdapter, weatherEngine, resultsView, resultsCss] = await Promise.all([
  readFile(join(work,"studio-workbench.fragment.html"),"utf8"),
  readFile(join(work,"studio-workbench.js"),"utf8"),
  readFile(join(work,"photo-workbench.fragment.html"),"utf8"),
  readFile(join(work,"catalog-groups.txt"),"utf8"),
  readFile(join(work,"st-mcu-tree.txt"),"utf8"),
  readFile(join(work,"verified-dfp-records.json"),"utf8"),
  readFile(join(work,"weather-station","WeatherStation.ino"),"utf8"),
  readFile(join(work,"weather-station","browser-runtime.js"),"utf8"),
  readFile(join(work,"weather-station","preview-compiled.js"),"utf8"),
  readFile(join(work,"project-results","results-view.js"),"utf8"),
  readFile(join(work,"project-results","results-view.css"),"utf8"),
]);
const [carSketch, interactiveRuntime, assistantRuntime] = await Promise.all([
  readFile(join(work,"SmartCar.ino"),"utf8"),
  readFile(join(work,"interactive-parts.js"),"utf8"),
  readFile(join(work,"project-results","workbench-assistant.js"),"utf8"),
]);

const oledSketch = previous.match(/const sketch = \[[\s\S]*?\.join\("\\n"\);/)[0];
const records = [...rawCatalog.matchAll(/group\("([^"]+)", "([^"]+)", "([^"]+)", "([^"]+)"\);/g)]
  .flatMap(([,family,series,type,parts]) => parts.split("|").map((name) => [name,family,series + " · " + type]));
const listed = new Set(records.map(([name])=>name));
const st = [...new Set(rawSt.split(/\r?\n/).map(line=>line.trim())
  .filter(line=>/^mcu\/STM32[^/]*\.xml$/.test(line))
  .map(line=>line.slice(4,-4)))].filter(name=>!listed.has(name));
if (records.length !== 226 || st.length < 2200) throw new Error("Catalog input changed");

const current = new Set(frontModels.map(({key})=>key));
const awaiting = extraParts.filter(({key})=>!current.has(key));
const existingTitles = new Set(records.map(([name])=>name.toLowerCase()));
const pending = {
  "传感器": ["BME280 温湿度气压传感器","SHT31-D 温湿度模块","BH1750 光照传感器","VL53L0X ToF 测距模块","TCRT5000 反射式红外传感器","MQ-2 烟雾气体检测模块","HX711 称重放大模块","AS5600 磁编码器"],
  "显示": ["TM1637 四位数码管模块","MAX7219 8×8 点阵模块","ST7920 LCD12864 模块","Waveshare 2.13 英寸电子纸模块","ILI9341 2.4 英寸 TFT 彩屏"],
  "驱动": ["Pololu #713 TB6612FNG 双路电机驱动","L298N 双路电机驱动模块","A4988 步进电机驱动","DRV8825 步进电机驱动","TMC2209 步进电机驱动","ULN2003 28BYJ-48 驱动板","PCA9685 16 路 PWM 控制模块","L9110S 双电机驱动板","BTS7960 电机驱动板"],
  "无线与通信": ["ESP32-C3 SuperMini 开发板","ESP32-S3-DevKitC-1 开发板","ESP8266 NodeMCU 开发板","ESP-01S Wi‑Fi 模组","HM-10 BLE 串口模块","nRF24L01+ 无线模块","SX1278 LoRa 模块","MCP2515 SPI CAN 模块","MAX485 RS-485 模块","NEO-6M GPS 模块","W5500 以太网模块","SIM7600 4G 模块","PN532 NFC 模块"],
  "接口与时钟": ["DS3231 实时时钟模块","TCA9548A I²C 多路复用模块","74HC595 移位寄存器","MicroSD SPI 读卡模块"],
  "输入": ["KY-040 旋转编码器","4×4 矩阵键盘","PS2 双轴摇杆","10 kΩ 线性电位器"],
  "电源": ["LM2596 降压板","MT3608 升压板","TP4056 充电模块","AMS1117-3.3 稳压模块","2×AA 镍氢电池盒","6×AA 电池盒","USB 5 V 供电板","3S LiPo 航模电池"],
  "执行器与机械": ["28BYJ-48 步进电机","NEMA 17 步进电机","5 V 继电器模块","SG92R 微型舵机","夹爪机构","小车底盘","车轮与联轴器"],
  "基础与连接": ["10 kΩ 轴向电阻","100 nF 陶瓷电容","1N4007 整流二极管","2N3904 三极管","逻辑电平转换模块","杜邦线"],
  "无焊连接": ["400 孔免焊面包板","830 孔免焊面包板","MB102 面包板电源模块"],
  "音频与信号": ["MAX4466 麦克风模块","INMP441 I²S 麦克风","DFPlayer Mini MP3 模块","PAM8403 功放模块","AD9833 DDS 信号发生器模块","示波器","8 通道逻辑分析仪"],
};
function indexRecord(name,category,status) {
  const normalized = name.toLowerCase();
  if (!existingTitles.has(normalized)) records.push([name,category,status]);
  existingTitles.add(normalized);
}
for (const part of frontModels) indexRecord(part.name,part.category.split(" · ")[0],part.card?(part.contacts.length?"引脚卡":"结构件"):"正面图 · 引脚已标注");
for (const part of awaiting) indexRecord(part.name,"原器件库",part.category);
for (const [category,names] of Object.entries(pending)) {
  for (const name of names) indexRecord(name,category,"器件型号");
}
const packs = JSON.parse(rawPacks.replace(/^\uFEFF/,""));
const names = new Set([...records.map(([name])=>name),...st].map(name=>name.toLowerCase()));
const byVendor = new Map();
for (const {vendor,devices} of packs) {
  for (const name of devices) {
    const id = name.toLowerCase();
    if (names.has(id)) continue;
    names.add(id);
    if (!byVendor.has(vendor)) byVendor.set(vendor,[]);
    byVendor.get(vendor).push(name);
  }
}
const vendors = { GigaDevice:"GD32", NordicSemiconductor:"Nordic nRF", NXP:"NXP", Renesas:"Renesas RA" };
const packedDevices = [...byVendor].map(([key,value])=>[vendors[key] || key, value.sort()]);
const dfp = packedDevices.reduce((n,[,devices])=>n+devices.length,0);
const index = JSON.stringify(records) + ".concat(" + JSON.stringify(st) +
  '.map(name => [name,"STM32 官方引脚配置","ST 开放引脚数据"]), ' +
  JSON.stringify(packedDevices) + '.flatMap(([vendor, names]) => names.map(name => [name,vendor,"厂商器件支持包"])))';
const forBrowser = originalModels.map((model) => ({
  ...model,
  contacts:model.contacts.map(([name,x,y,...rest]) => [name,Number(x.toFixed(2)),Number(y.toFixed(2)),...rest]),
}));
const [logic,projectsUI,studioCss] = await Promise.all(["creation-engine.js","creation-studio.js","creation.css"].map(file=>readFile(join(work,file),"utf8")));
const chipPractice=(await readFile(join(work,"course-circuits.js"),"utf8"))+"\n"+await readFile(join(work,"chip-practice.js"),"utf8");
const runtime=await readFile(join(work,"peripheral-runtime.js"),"utf8");
const remote=await readFile(join(work,"remote-inputs.js"),"utf8");
const examples=await readFile(join(work,"peripheral-examples.js"),"utf8");
const leads=JSON.parse(await readFile(join(work,"component-leads.json"),"utf8"));
const stageBridge=await readFile(join(work,"stage-bridge.js"),"utf8");
const hardwareGuide=await readFile(join(work,"hardware-guide.js"),"utf8");
const assistantProgram=await readFile(join(work,"project-results","assistant-program.js"),"utf8");
const assistantPlans=await readFile(join(work,"project-results","assistant-plans.js"),"utf8");
const [star,petRuntime,petCss]=await Promise.all(["star.svg","pet.js","pet.css"].map(file=>readFile(join(work,"assistant",file),"utf8")));
const inputRows=records.concat(st.map(name=>[name,"STM32","ST 封装配置"]),packedDevices.flatMap(([vendor,list])=>list.map(n=>[n,vendor,"芯片"])));
const {rows,tables,coverage}=await compileControllers(frontModels,inputRows,leads);
// AT89S52, Microchip datasheet, 40-pin PDIP (top view).
if(!rows.some(([key])=>key==="at89s52")){
  const port=n=>Array.from({length:8},(_,i)=>"P"+n+"."+i);
  const pins=[...port(1),"RST",...port(3),"XTAL2","XTAL1","GND",...port(2),"PSEN","ALE","EA",...port(0).reverse(),"VCC"];
  const index=tables.push(pins.map((pin,i)=>(i+1)+"="+pin).join("|"))-1;
  rows.push(["at89s52","AT89S52","Microchip · 51 单片机","DIP40",index,"8051 MCS-51 89S52","",false,true,["https://ww1.microchip.com/downloads/en/DeviceDoc/doc1919.pdf","Microchip · AT89S52 PDIP 引脚图"]]);
}
const pack={rows,tables};
const profileMap={...boardEnvironments};
const extraModels=controllerModels(pack,profileMap);
const allParts=[...frontModels,...extraModels];
if(new Set(allParts.map(m=>m.key)).size!==allParts.length)throw Error("Controller key collision");
for(const m of extraModels){
 if(m.contacts.some(([name,x,y])=>!name||!Number.isFinite(x+y)||x<0||y<0||x>100||y>100)||new Set(m.contacts.map(c=>c[0])).size!==m.contacts.length)throw Error("Check contacts: "+m.key);
}
const targetDir=join(work,"project-results");
const specs=specifications(allParts);
const specRows=addSpecInfo(specs,allParts);
await writeFile(join(targetDir,"controllers.json"),JSON.stringify(pack),"utf8");
await writeFile(join(targetDir,"controllers.js"),"window.chipControllers="+JSON.stringify(pack)+";window.deviceSpecs="+JSON.stringify(specs)+";window.showSpecs="+showSpecs.toString()+";","utf8");
const script = source
  .replace("__CONTROLLER_FACTORY__",()=>controllerModels.toString())
  .replace("__CREATION_ENGINE__",()=>[stageBridge.replace(/^ +/gm,""),logic.replace(/^ +/gm,""),runtime.replace(/^ +/gm,""),remote,examples.replace(/^ +/gm,"")].join("\n"))
  .replace("__CHIP_PRACTICE__",()=>chipPractice)
  .replace("__CREATION_STUDIO__",()=>projectsUI.replace(/^ +/gm,""))
  .replace("__SKETCH__",()=>oledSketch)
  .replace("__WEATHER_SKETCH__",()=>JSON.stringify(weatherSketch))
  .replace("__CAR_SKETCH__",()=>JSON.stringify(carSketch))
  .replace("__WEATHER_RUNTIME__",()=>weatherEngine.replace("function instantiate(", "function instantiateWeather(") + "\n" + weatherAdapter)
  .replace("__INTERACTIVE_PARTS__",()=>interactiveRuntime)
  .replace("__RESULTS_VIEW__",()=>resultsView)
  .replace("__WORKBENCH_ASSISTANT__",()=>[hardwareGuide,assistantPlans,assistantProgram,assistantRuntime,petRuntime].map(c=>c.replace(/^ +/gm,"")).join("\n"))
  .replace("__PART_INDEX__",()=>index).replace("__FRONT_MODELS__",()=>JSON.stringify(forBrowser)+".concat(("+createPeripherals.toString().replace(/^ +/gm,"")+")(__PHOTO_MAP__))")
  .replace("__ENVIRONMENTS__",()=>JSON.stringify(environments))
  .replace("__BOARD_ENVS__",()=>JSON.stringify(boardEnvironments));
new Script(script.replace("__PHOTO_MAP__",()=>JSON.stringify(frontLayouts)));

async function photoData({key},small) {
  const useWebp = small || !["esp","pico","sonar"].includes(key);
  const extension = useWebp ? "webp" : "jpg";
  const image = await readFile(join(work,small?"inline-renders":"front-renders",key + "." + extension));
  const valid = useWebp ? image.toString("ascii",8,12) === "WEBP" : image[0] === 255 && image[1] === 216;
  if (!valid) throw new Error("Unexpected image for " + key);
  return "data:image/" + (useWebp ? "webp" : "jpeg") + ";base64," + image.toString("base64");
}
async function renderPage(small){
  const photos = await Promise.all(pictured.filter(m=>m.photoSet!=="fronts").map(async (model) =>
    '<template data-photo="' + model.key + '"><img src="' + await photoData(model,small) + '" alt=""></template>'
  ));
  return shell.replace("__BRAND_MARK__",()=>brandMark).replace("__PET_STAR__",()=>star).replace("__ASSISTANT_AVATAR__",()=>star.replaceAll("xiaoxin-cut","xiaoxin-avatar-cut"))
    .replace("__STUDIO_SCRIPT__",()=>script.replace("__PHOTO_MAP__",()=>small?"{}":JSON.stringify(frontLayouts))).replace("__CREATION_CSS__",()=>studioCss+"\n"+petCss)
    .replace("__RESULTS_CSS__",()=>resultsCss)
    .replace("__FRONT_PHOTOS__",()=>photos.join("\n  "));
}
const full=await renderPage(false),output=previewEnabled?(await renderPage(true)).replace(/^ +/gm,""):full;
const bytes = Buffer.byteLength(output);
if (previewEnabled && bytes > 1048576) throw new Error("Embed size: " + bytes);
const previews = ["pin-and-toolchain-workbench.html","stocked-workbench.html","studio-workbench.html","photo-workbench.html"];
if (previewEnabled) await Promise.all(previews.map(name=>writeFile(join(viz,name),output,"utf8")));
const projects = [
  ["weather","esp32-weather-workbench.html","workbench.html"],
  ["car","esp32-smart-car-workbench.html","car-workbench.html"],
  ["signals","signal-lab-workbench.html","signal-workbench.html"],
  ["create","creation-workbench.html","create-workbench.html"],
];
await Promise.all(projects.map(async ([kind,preview,siteFile]) => {
  const fragment = output.replace('data-default-project="oled"', 'data-default-project="' + kind + '"');
  const hosted = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>芯创工坊 · 电子仿真工作台</title>' +
    '<link rel="icon" type="image/svg+xml" href="/brand.svg"><link rel="stylesheet" href="/site.css"><link rel="stylesheet" href="/stage.css"><link rel="stylesheet" href="/world.css"><link rel="stylesheet" href="/academy.css"><link rel="stylesheet" href="/studio-kit.css"><link rel="stylesheet" href="/workspace.css"><script src="/workspace.js"></script></head><body class="workbench-page"><!--vault-init--><script src="/vault.js"></script><script src="/academy.js"></script><script src="/mcu-tracks.js"></script><script src="/pcb-engine.js"></script><script src="/pcb-design.js"></script><script src="/pcb-course.js"></script><script src="/study-bench.js"></script><script src="/pcb-fab.js"></script><script src="/pcb-tools.js"></script><script src="/pcb-editor.js"></script><script src="/bench-guide.js"></script><script src="/controllers.js"></script><script src="/library-index.js" defer></script>' +
    full.replace('data-default-project="oled"', 'data-default-project="' + kind + '" data-live-web') +
    '<script type="module" src="/publish.js"></script><script type="module" src="/assistant-provider.js"></script></body></html>';
  if (previewEnabled) await writeFile(join(viz,preview),fragment,"utf8");
  await writeFile(join(work,"project-results",siteFile),hosted,"utf8");
}));
await writeFile(join(work,"project-results","catalog.json"),JSON.stringify(allParts.map(m=>[m.key,m.name,m.category,m.card?0:m.diagram?2:1,m.contacts.length,m.tags?.join(" ")||"",m.note||"",!!(m.controller||boardEnvironments[m.key]),m.variants?.length||0,specs[m.key]?.use||"待核实",specs[m.key]?.vendor||""])),"utf8");
await writeFile(join(work,"front-models-for-cards.json"),JSON.stringify(pictured),"utf8");
const reportDir=join(work,"..","outputs");
await mkdir(reportDir,{recursive:true});
const normalizedName=s=>s.toLowerCase().replace(/[^\p{L}\p{N}+]/gu,"");
const aliases=new Set(frontModels.flatMap(m=>[m.name,m.indexName].filter(Boolean).map(normalizedName)));
const gaps=records.concat(st.map(name=>[name,"STM32 官方引脚配置","ST 开放引脚数据"]),
  packedDevices.flatMap(([vendor,names])=>names.map(name=>[name,vendor,"厂商器件支持包"])))
  .filter(([name])=>!aliases.has(normalizedName(name)));
const grade=m=>m.key==="at89s52"||m.key==="stm32f103c8t6"?"接线与课程外设仿真":specs[m.key]?.diode||specs[m.key]?.photodiode||specs[m.key]?.referenceVoltage?specs[m.key].label:specs[m.key]?.logic?"逻辑仿真":specs[m.key]?.electronic?"直流近似":specs[m.key]?.meter?"自由场景测流":specs[m.key]?.thermal?"模拟测温":m.interactive?"限定行为仿真":m.contacts.length?"仅接线":m.variants?.length?"选择具体封装后可接线":m.kind==="pending"?"可手填引脚":"仅摆放";
const table=[
  ["器件名称","类别","当前能力","接点数","备注或来源"],
  ...frontModels.map(m=>[m.name,m.category,grade(m),m.contacts.length,(m.card?"待配图":"正面生成图")+(m.note?" · "+m.note:"")]),
  ...extraModels.map(m=>[m.name,m.category,grade(m),m.contacts.length,m.note])
];
const csv=rows=>"\ufeff"+rows.map(row=>row.map(field=>'"'+String(field).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(",")).join("\r\n");
await writeFile(join(reportDir,"器件手册覆盖清单.csv"),csv(specRows),"utf8");
await writeFile(join(reportDir,"待核实的器件.csv"),csv([["器件编号","器件名称","目录类别","接点数","需要核实"],...allParts.filter(m=>!specs[m.key]).map(m=>[m.key,m.name,m.category,m.contacts.length,
  m.category.startsWith("待核对")?"核对是否为硬件、别名或软件库名称":m.variants?.length?"选择具体封装并确认对应手册":"确认厂商、完整订货号、载板版本和测试条件"])]),"utf8");
const environmentRows=Object.entries(environments).map(([id,env])=>{
  const targets=allParts.filter(m=>profileMap[m.key]?.includes(id));
  if(!targets.length)throw Error("开发环境未关联主控 "+id);
  return [env.name,env.language,env.file,targets.length,targets.slice(0,3).map(m=>m.name).join(" / "),
    ["arduino","platformio"].includes(id)?"仅 ESP32 30 针开发板支持 Arduino 子集":"仅编写和导出源码",env.build];
});
await writeFile(join(reportDir,"开发环境覆盖清单.csv"),csv([
  ["开发环境或工具链","语言","源码模板","关联条目数（含封装与系列）","示例主控","网页执行范围","实机环境（需另配置）"],
  ...environmentRows
]),"utf8");
await writeFile(join(reportDir,"器件覆盖与缺口.csv"),csv(table),"utf8");
const columns=["系列","文档型号","网站编号","接点数","外观及说明","可选接线封装数","打开"];
const auditRows=coverage.map(([family,name,key])=>{
 const m=allParts.find(m=>m.key===key);
 const variants=m.variants?.length||0;
 return [family,name,key,m.contacts.length,variants?"系列 · 在添加面板选择具体封装":m.diagram?m.category+" · "+m.note:"正面生成图",variants||"",
  "http://localhost:8765/create?"+(variants?"library="+encodeURIComponent(name):"part="+key)];
});
await writeFile(join(reportDir,"主控清单核对.csv"),csv([columns,...auditRows]),"utf8");
await writeFile(join(reportDir,"主控待核对引脚.csv"),csv([columns,...auditRows.filter(r=>!r[3]&&!r[5])]),"utf8");
await writeFile(join(reportDir,"主控厂商手册对照.csv"),csv([["型号及封装","接点数","厂商手册页码","资料链接","工作台"],...extraModels.filter(m=>m.source).map(m=>[m.name,m.contacts.length,m.source[1],m.source[0],"http://localhost:8765/create?part="+m.key])]),"utf8");
await writeFile(join(reportDir,"器件正面图进度.csv"),csv([
  ["编号","名称","分类","图片进度","端子数","逻辑引脚","工作台","图片文件"],
  ...allParts.map(m=>[m.key,m.name,m.category,m.diagram?"已有示意图，待生成正面图":m.card?"待生成":m.photoSet==="fronts"?"已生成并定位":"已有正面图",m.contacts.length,
    m.contacts.map(([name])=>name).join(" / "),"http://localhost:8765/create?library="+m.key,m.card||m.diagram?"":m.key+(["esp","pico","sonar"].includes(m.key)?".jpg":".webp")])
]),"utf8");
const recentPhotos=allParts.filter(m=>m.collection==="specFront");
await writeFile(join(reportDir,"本轮器件正面图与引脚.csv"),csv([
  ["编号","名称","分类","接线点数","端子名称（按项目编号顺序）","仿真能力","资料状态","程序示例或工作台","原图","手册或厂商资料"],
  ...recentPhotos.map(m=>[m.key,m.name,m.category,m.contacts.length,m.contacts.map(c=>c[0]).join(" / "),
    specs[m.key]?.motor?"直流电机":specs[m.key]?.cell?"电池放电":specs[m.key]?.microamps&&!specs[m.key]?.meter?"估算连续转换电流":specs[m.key]?.use==="供电检查"?"供电检查":grade(m),
    specs[m.key]?.use,"http://localhost:8765/create?"+(specs[m.key]?.meter||specs[m.key]?.thermal?"example="+m.key+"&stage=world":"part="+m.key),"../work/image-sources/"+m.key+".png",specs[m.key]?.url])
]),"utf8");
const batch482=JSON.parse(await readFile(join(work,".asset-tools","batch482.json"),"utf8"));
const models482=new Map(allParts.map(m=>[m.key,m]));
await writeFile(join(reportDir,"482款外围器件进度.csv"),csv([
 ["编号","名称","类别","正面图","接线点数","引脚名称","仿真范围","手册状态","厂商","对应型号","参数条件","原厂资料","页码","工作台","图像文件","引脚标注"],
 ...batch482.map(([key,name,group,pins])=>{
   const m=models482.get(key),s=specs[key]||{};
   return [key,name,group,m.card||m.diagram?"待生成":"已接入",pins.length,pins.join("、"),grade(m),s.use||"待核实",s.vendor||"",s.model||"",s.condition||"",s.url||"",s.page||"",
           "http://localhost:8765/create?part="+key,m.card||m.diagram?"":"http://localhost:8765/parts/"+key+".webp",
           m.collection==="peripheral482"?m.contacts.slice().sort((a,b)=>(a[3]||0)-(b[3]||0)).map(([pin,x,y,number])=>(number?number+" · ":"")+pin).join("、"):""];
 })
]),"utf8");
const group482=batch482.map(([key])=>models482.get(key));
const done482=group482.filter(m=>m.collection==="peripheral482");
if(group482.length!==482||new Set(group482).size!==482||done482.some(m=>!m.contacts.every(([pin,x,y])=>pin&&Number.isFinite(x)&&Number.isFinite(y))))throw Error("Incomplete 482 baseline or unmapped pin");
const pinMap=[["器件编号","名称","端子名","脚号（若适用）","横向坐标 %","纵向坐标 %","标注侧","原图","工作台"]];
for(const m of done482){
  for(const [pin,x,y,no,side] of m.contacts)pinMap.push([m.key,m.name,pin,no||"",x,y,({top:"上",left:"左",right:"右",bottom:"下"})[side],frontLayouts[m.key].source+".png","http://localhost:8765/create?part="+m.key]);
}
await writeFile(join(reportDir,"新增正面图接线点.csv"),csv(pinMap),"utf8");
console.log("482 款外围器件",{完成:done482.length,待生成:482-done482.length,引脚:pinMap.length-1,关联手册:group482.filter(m=>specs[m.key]).length,已配图且有资料:done482.filter(m=>specs[m.key]).length});
const photoQueue=allParts.filter(m=>m.card||m.diagram);
await writeFile(join(reportDir,"仍待配图的器件.csv"),csv([
  ["编号","名称","分类","目前显示","端子数","资料状态","工作台"],
  ...photoQueue.map(m=>[m.key,m.name,m.category,m.card?"引脚卡":"示意图",m.contacts.length,specs[m.key]?.use||"待核实","http://localhost:8765/create?library="+m.key])
]),"utf8");
const upgraded=additions.filter(m=>m.io||m.signal?.[0]==="相对量");
await writeFile(join(reportDir,"新增交互仿真器件.csv"),csv([
  ["器件编号","名称","分类","外观","端子数","可调参数","支持范围","在工作台中查找"],
  ...upgraded.map(m=>[m.key,m.name,m.category,m.card?"引脚卡":"正面图",m.contacts.length,
    m.params?.map(([,title])=>title).join(" / ")||(m.signal?"相对量 %":""),m.note,
    "http://localhost:8765/create?library="+m.key])
]),"utf8");
await writeFile(join(reportDir,"新增外围器件与待配图清单.csv"),csv([
  ["编号","分类","器件名称","图片状态","建议文件名","当前能力","端子数","逻辑端子（非实物顺序）","可选规格","说明"],
  ...additions.map(m=>[m.key,m.category,m.name,m.card?"待配图":"已接入生成图",m.key+".webp",grade(m),m.contacts.length,m.contacts.map(([n])=>n).join(" / "),(m.specs||[]).join(" / "),m.note||""])
]),"utf8");
console.log({doc:coverage.length,configs:st.length,addedModels:extraModels.length,stPins:extraModels.filter(m=>m.category.startsWith("STM32")&&m.contacts.length).length,wireable:allParts.filter(m=>m.contacts.length).length});
console.log(JSON.stringify({index:records.length+st.length+dfp,available:allParts.length,generated:allParts.filter(m=>!m.card&&!m.diagram).length,added:extraModels.length,awaiting:extraModels.filter(m=>!m.contacts.length).length,pins:allParts.reduce((sum,part)=>sum+part.contacts.length,0),bytes}));
