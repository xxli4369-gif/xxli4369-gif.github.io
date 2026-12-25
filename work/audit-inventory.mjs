// Run after build-stocked-workbench.mjs. Supply --refresh to download fresh public indexes.
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {createHash} from "node:crypto";
import {createPeripherals} from "./peripheral-catalog.mjs";
import {frontModels} from "./generated-front-models.mjs";
const work=new URL("./",import.meta.url),cache=new URL(".asset-tools/cache/",work),out=new URL("../outputs/",work);
await mkdir(cache,{recursive:true});
async function source(name,url){
  const file=new URL(name,cache);
  if(!process.argv.includes("--refresh"))try{return await readFile(file);}catch{}
  const response=await fetch(url,{signal:AbortSignal.timeout(90000)});
  if(!response.ok)throw new Error(name+" "+response.status);
  const data=Buffer.from(await response.arrayBuffer());
  await writeFile(file,data);return data;
}
const libraryUrl="https://downloads.arduino.cc/libraries/library_index.json.gz";
const wokwiUrl="https://docs.wokwi.com/getting-started/supported-hardware";
const archive=await source("library_index.json.gz",libraryUrl);
const wiki=await source("wokwi.html",wokwiUrl);
const references=[...String(wiki).matchAll(/<tr[^>]*><td[^>]*>(.*?)<\/td>/g)].map(x=>x[1].replace(/<.*?>/g,"").replaceAll("&quot;",'"'));
const libraries=JSON.parse(gunzipSync(archive)).libraries;
const byName=new Map(libraries.map(l=>[l.name,l]));
const models=[...frontModels,...createPeripherals()];
const norm=t=>String(t).toUpperCase().replace(/[^A-Z0-9]/g,"");
const known=new Set();
for(const m of models)for(const field of [m.key,m.name,m.indexName,...(m.tags||[]),...(m.specs||[])]){
  for(const token of String(field||"").match(/[a-zA-Z0-9]+(?:[-_.][a-zA-Z0-9]+)*/g)||[])known.add(norm(token));
}
const csv=rows=>"\ufeff"+rows.map(row=>row.map(field=>'"'+String(field).replace(/^\s*[=+@\-\t\r]/,"'$&").replaceAll('"','""')+'"').join(",")).join("\r\n");
const save=(name,rows)=>writeFile(new URL(name+".csv",out),csv(rows));
const prefix="ADXL|AD|ADS|ADG|AHT|AS|AT24C|AXP|BH|BME|BMP|BMI|BMX|BNO|BMA|BQ|CCS|CH|DHT|DRV|DS|ENS|FT|GC|GY|HC|HDC|HMC|HT|HTU|HX|ICM|INA|IS31FL|ILI|LIS|LPS|LSM|LTR|MAX|MCP|MPR|MPU|MLX|MQ|MS|MT|NFC|OLED|OPT|PAJ|PCA|PCF|PN|PMS|QMC|RC|RFM|SCD|SEN|SGP|SH|SHT|SI|SIM|SPS|SSD|ST|SX|TCA|TCS|TFT|TM|TMC|TMP|TSL|VEML|VL|W|W25Q|XPT|ZMPT";
const pattern=new RegExp("(?:^|[^a-z0-9])((?:"+prefix+")[- ]?[0-9]{2,5}[a-z0-9]{0,5})(?=[^a-z0-9]|$)","ig");
const candidates=new Map();
for(const lib of byName.values()){
  for(const match of lib.name.matchAll(pattern)){
    const model=norm(match[1]);
    if(known.has(model)||/^W\d\d$|^OLED|^TFT|^ST32/.test(model))continue;
    const bucket=candidates.get(model)||[];
    bucket.push(lib);candidates.set(model,bucket);
  }
}
const ranked=[...candidates].sort(([a,x],[b,y])=>y.length-x.length||a.localeCompare(b));
await save("待核对器件候选",[["候选标识","关联库数","示例库名","简介","公开项目地址","核对状态"],...ranked.map(([key,list])=>{
  const l=list[0];
  return [key,list.length,l.name,l.sentence||"",/^https?:\/\//i.test(l.website)?l.website:"","型号词未命中可添加库，需复核别名、变体和误匹配"];
})]);
const fresh=models.filter(m=>m.expansion);
await save("本次补充器件",[["器件","分类","可用能力","逻辑端子，非封装顺序","在工作台中查找"],...fresh.map(m=>[m.name,m.category,m.interactive?m.note:"接线规划",m.contacts.map(c=>c[0]).join(" / "),"http://localhost:8765/create?library="+m.key])]);
console.log({libraryVersions:libraries.length,libraries:byName.size,referenceRows:references.length,remaining:ranked.length,added:fresh.length,liveNew:fresh.filter(m=>m.interactive).length,sha256:createHash("sha256").update(archive).digest("hex")});
// Top priorities are checked for exact identifiers in the supported catalog. Aliases and packaging still need review.
const priorities=[
  ["精密采集","称重、信号记录","ADS1256 ADS1232 ADS1118 AD7124 AD7193 HX710B"],
  ["电池与电源","充电管理、便携设备","BQ25798 BQ27427 BQ76952 MAX17055 INA236 INA239"],
  ["运动与机器人","步进驱动、角度反馈、姿态","DRV8434S DRV8874 AS5047P ADXL355 ICM42605 ICM45686"],
  ["人机交互","触控、彩屏、矩阵驱动","FT5336 FT6336U ILI9225 HX8357 IS31FL3731 IS31FL3741"],
  ["环境记录","测量、数据记录、实时时钟","AHT30 HDC1080 BMP581 HTU31D DS3232 DS3234"],
  ["接口与存储","扩展、身份标识、数据存储","CH9329 DS2401 DS2431 DS1841 CH423 ADG728"]
];
const reviewed=priorities.flatMap(([group,usage,ids])=>ids.split(" ").filter(key=>candidates.has(key)).map(key=>[key,group,usage]));
const groups=new Map(reviewed.map(([id,group,usage])=>[id,{group,usage}]));
await save("优先补齐的型号",[["具体型号","分类","项目方向","示例库名","公开项目地址","核对范围"],...reviewed.map(([id,group,usage])=>{
  const l=candidates.get(id)[0];
  return [id,group,usage,l.name,l.website||"","当前可添加库无此精确型号，尚未校对引脚和协议"];
})]);
const rows=ranked.map(([id,list])=>{
  const record=groups.get(id);
  return [id,record?.group||"待核对",((record?.usage||"")+" · "+list[0].name).replace(/^ · /,"").slice(0,86)];
}).sort((a,b)=>Number(groups.has(b[0]))-Number(groups.has(a[0])));
await writeFile(new URL("component-leads.json",work),JSON.stringify(rows));
console.log("priority",reviewed.length);


// Sample mapping by component class. A similar part does not establish simulator parity.
const crosswalk=[
 "atmega esp - pico sonar dht22 ds1307 pir ntc ds18b20",
 "bmp180 gy521 ldr mq2 hx711 rc522 button6 slidespdt dip8 key4",
 "ps2 pot10k slider ky040 redled rgbk ledbar10 ws2812 ring strip",
 "neomatrix neometer nlsf595 lcd1602 lcd2004 pcd8544 tft28 tft28 oled sh1107",
 "max7219 seg1k tm1637 epd29 pal servo nema17 a4988 coaxstep ir-receiver",
 "ir-remote hc04 hc08 hc32 hc86 hc00 mux21 hc74 fdlogic hc595",
 "hc165 resistor ps1240 clkgen relay1 dpdt breadboard830 analyzer microsd -"
].join(" ").split(" ");
if(references.length!==crosswalk.length||references[4]!=="HC-SR04"||references[69]!=="Text")throw new Error("Wokwi list changed. Review the mapping before export.");
const cautions={0:"仅举一个代表型号",1:"仅举一个代表型号",2:"STM32 主控有索引，未适配这套运行引擎",3:"可添加板卡，未适配这套运行引擎",8:"NTC 元件，未覆盖整个温度模块",14:"放大板，需另接称重传感器",36:"带触控的同尺寸屏",69:"工作台文字注释工具，非电气器件"};
await save("Wokwi参考项目对照",[["公开清单条目","相近工作台器件","本站能力","对照说明","参考页"],...references.map((ref,i)=>{
  const m=models.find(model=>model.key===crosswalk[i]);
  if(!m&&crosswalk[i]!=="-")throw new Error("Unknown representative "+crosswalk[i]);
  return [ref,m?.name||"—",!m?(i===2?"仅索引":"未对照"):m.interactive?"限定行为仿真":"仅接线",cautions[i]||"按类型对照，不表示功能、型号或仿真精度相同",wokwiUrl];
})]);
