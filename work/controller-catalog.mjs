import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {extraParts} from "./real-parts-extra.mjs";
const normalize=s=>s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}+]/gu,"");
const keyOf=s=>"part-"+createHash("sha256").update(s).digest("hex").slice(0,16);
export async function compileControllers(base,records,leads){
 const read=async file=>readFile(new URL(file,import.meta.url),"utf8");
 const raw=JSON.parse(await read("stm32-pins.json"));
 const ki=JSON.parse(await read("ki-pins.json"));
 const kiByName=new Map(ki.map(r=>[normalize(r[0]),r]));
 const cm=new Map(JSON.parse(await read("cm-pins.json")).map(r=>[r[0],r]));
 const ra=JSON.parse(await read("ra-pins.json"));
 const raByName=new Map(ra.map(r=>[r[0]+" "+r[1],r]));
 const gd=JSON.parse(await read("gd32-pins.json"));
 const gdKey=([,device,pkg])=>device+" "+pkg;
 const gdByName=new Map(gd.map(r=>[gdKey(r),r]));
 const gdByBody=new Map();
 for(const row of gd){
   const key=row[1].replace(/x$/,"");
   if(!gdByBody.has(key))gdByBody.set(key,[]);
   gdByBody.get(key).push(row);
 }
 function gdPart(name){
   if(gdByName.has(name))return gdByName.get(name);
   const match=name.match(/^(GD32[A-Z0-9]{4,5}[A-Z])[A-Z0-9](?:([TU])6)?$/);
   if(!match)return;
   const choices=gdByBody.get(match[1])||[];
   if(match[2])return choices.find(r=>r[2].startsWith(match[2]==="T"?"LQFP":"QFN"));
   // Absence of a QFN/other table cannot be taken as proof that an LQFP is the only option.
 }
 const esp=JSON.parse(await read("esp-pins.json"));
 // Variant-specific flash, PSRAM and strapping restrictions may differ even when the base pinout is shared.
 function espRef(name){
  if(esp[name])return name;
  if(/^ESP32-S[23](?:R|F)(?:H|N)?[0-9]/.test(name))return name.slice(0,8);
  if(/^ESP32-S31NRV/.test(name))return "ESP32-S31";
  if(/^ESP32-S3-PICO-1-N/.test(name))return "ESP32-S3-PICO-1";
  if(/^ESP32-P4NRW/.test(name))return name.endsWith("X")?"ESP32-P4X":"ESP32-P4";
  if(name==="ESP32-C6FH8")return "ESP32-C6FH4";
  if(name==="ESP32-DevKitC V4")return "ESP32-DevKitC";
  if(name==="ESP32-S3-DevKitC-1")return "ESP32-S3-DevKitC";
  if(/^ESP32-(D0WD(Q6)?|S0WD|D2WD)$/.test(name))return "ESP32";
  if(name==="ESP8266EX")return "ESP8266";
 }
 const tables=[],groups=new Map(),stMap=new Map(),aliases=new Map();
 function group(pinString){
  if(!pinString)return -1;
  if(!groups.has(pinString)){groups.set(pinString,tables.length);tables.push(pinString)}
  return groups.get(pinString);
 }
 for(const [ref,family,pkg,str] of raw){
  const map=new Map();
  for(const pin of str.split("|")){
   const pos=pin.slice(0,pin.indexOf("=")),name=pin.slice(pos.length+1);
   if(!map.has(pos))map.set(pos,new Set());
   map.get(pos).add(name);
  }
  const pins=[...map].map(([p,n])=>p+"="+[...n].join(" / ")).join("|");
  const entry={ref,family,pkg,pins:group(pins)};
  stMap.set(ref,entry);
  const values=ref.match(/\(([^)]+)\)/)?.[1].split("-")||[""];
  for(const v of values){
   const name=ref.replace(/\([^)]+\)/,v);
   stMap.set(name,entry);
   if(!aliases.has(ref))aliases.set(ref,[]);
   aliases.get(ref).push(name);
  }
 }
 const piPins=["3V3-1","5V-2","GPIO2/SDA1","5V-4","GPIO3/SCL1","GND-6","GPIO4","GPIO14/TXD","GND-9","GPIO15/RXD","GPIO17","GPIO18","GPIO27","GND-14","GPIO22","GPIO23","3V3-17","GPIO24","GPIO10/MOSI","GND-20","GPIO9/MISO","GPIO25","GPIO11/SCLK","GPIO8/CE0","GND-25","GPIO7/CE1","GPIO0/ID_SD","GPIO1/ID_SC","GPIO5","GND-30","GPIO6","GPIO12","GPIO13","GND-34","GPIO19","GPIO16","GPIO26","GPIO20","GND-39","GPIO21"];
 const pi26=piPins.slice(0,26);
 const range=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
 const pico=["GP0","GP1","GND-3","GP2","GP3","GP4","GP5","GND-8","GP6","GP7","GP8","GP9","GND-13","GP10","GP11","GP12","GP13","GND-18","GP14","GP15","GP16","GP17","GND-23","GP18","GP19","GP20","GP21","GND-28","GP22","RUN","GP26","GP27","AGND","GP28","ADC_VREF","3V3","3V3_EN","GND-38","VSYS","VBUS"];
 const nano=["D13","3V3","AREF","A0","A1","A2","A3","A4","A5","A6","A7","5V","RST-13","GND-14","VIN","D1/TX","D0/RX","RST-18","GND-19",...range(11,i=>"D"+(i+2))];
 const mega=[...range(54,i=>"D"+i),...range(16,i=>"A"+i),"VIN","IOREF","RESET","3V3","5V","GND","AREF","SDA","SCL"];
 const bluePill=["PB12","PB13","PB14","PB15","PA8","PA9","PA10","PA11","PA12","PA15","PB3","PB4","PB5","PB6","PB7","PB8","PB9","5V","GND","3V3","VBAT","PC13","PC14","PC15","PA0","PA1","PA2","PA3","PA4","PA5","PA6","PA7","PB0","PB1","PB10","PB11","NRST","3V3-2","GND-2","GND-3"];
 const named=pins=>group(pins.map((n,i)=>(i+1)+"="+n).join("|"));
 const present=new Map(),keys=new Set(),rows=[],byTitle=new Map();
 function remember(name,key){if(name)present.set(normalize(name),key)}
 for(const m of base){keys.add(m.key);remember(m.name,m.key);remember(m.indexName,m.key)}
 const extras=new Map();
 for(const m of extraParts){
  extras.set(normalize(m.name),m);
  if(m.indexName)extras.set(normalize(m.indexName),m);
 }
 const extrasList=[
  ["GD32F103C8T6","GD32","芯片"],["GD32VF103CBT6","GD32","芯片"],["GD32F303RCT6","GD32","芯片"],
  ["ESP32","Espressif","产品系列"],["ESP32-P4","Espressif","产品系列"],
  ["RA2","Renesas RA","产品系列"],["RA4","Renesas RA","产品系列"],
  ["STM32F103C8T6 Blue Pill","STM32","开发板 · 蓝色小板"],["Raspberry Pi Zero WH","Raspberry Pi","带排针"],
  ["Raspberry Pi Pico H","Raspberry Pi","开发板"],["Raspberry Pi Pico WH","Raspberry Pi","开发板"],
  ["Compute Module 3+","Raspberry Pi","计算模组"],["Compute Module 4S","Raspberry Pi","计算模组"],
  ["ESP32-C3","Espressif","芯片"],["ESP32-S3-DevKitC-1","Espressif","开发板"],
  ["ESP32-WROOM-32","Espressif","模组"],["ESP32-S3-WROOM-1","Espressif","模组"],["ESP32-C3-MINI-1","Espressif","模组"]
 ];
 function add([name,family,detail],lead=false){
  const norm=normalize(name);
  if(present.has(norm))return;
  const extra=extras.get(norm);
  const st=stMap.get(name)||stMap.get(name.replace(/([TUPHIY])6([A-Z]?)$/,"$1x$2"));
  const ref=espRef(name),kiPart=kiByName.get(norm),gdRow=gdPart(name),raRow=raByName.get(name);
  const isPi=/^(Raspberry Pi |Compute Module )/.test(name);
  const isPico=name.startsWith("Raspberry Pi Pico");
  const board=/^(ESP32|ESP8266|ESP8285|ESP868|RP2040|RP2350|STM32|GD32|Arduino |Adafruit (Feather|METRO|HUZZAH|QT Py)|nRF\d|RA\d|MSP430|PIC32|i\.MX|RK35|BL702|K210|T153|FE310|MIMX|R7F)/i.test(name)||isPi||["RP2040 生态","Nordic nRF","GD32","NXP","Renesas RA"].includes(family);
  let key=extra?.key||(/^[a-z0-9-]{4,48}$/i.test(name)&&board?name.toLowerCase():keyOf(name));
  if(keys.has(key))key=keyOf(name);
  if(keys.has(key))throw Error("Duplicate key "+name);
  let cat=isPi?"树莓派 Raspberry Pi":st||name.startsWith("STM32")?"STM32":/^ESP/.test(name)?"Espressif":name.startsWith("Arduino ")?"Arduino":family;
  let groupName=detail||family;
  let pkg="",pinIndex=-1,env="",tags=[],photo=false;
  if(lead)groupName="候选型号 · "+detail;
  if(extra?.contacts?.length){pinIndex=named(extra.contacts.map(p=>p[0]));pkg="logical";}
  if(ref){
   const pads=esp[ref].split("|");
   const quad=!/DevKit|ROOM|ROVER|MINI|Saola|SOLO/.test(ref)&&pads.length%4===1&&pads.every((s,i)=>s.startsWith((i+1)+"="));
   pkg=quad?"QFN":"esp-header";pinIndex=group(esp[ref]);env=/^ESP82/.test(name)?"esp8266":"esp";
   groupName=(ref===name?"乐鑫引脚表":"引脚参照 "+ref)+" · "+(quad?"QFN":"端子");
  }else if(st){
   pinIndex=st.pins;pkg=st.pkg;groupName=st.family+" · "+st.pkg;
   tags=[st.ref,...aliases.get(st.ref)];env="stm";
  }else if(isPi){
   if(isPico){pkg="pico";pinIndex=named(pico);env="pico"}
   else if(name.startsWith("Compute Module")){
    tags.push("CM"+name.slice(15));env="pi";
   }else{
    const early=/^Raspberry Pi Model [AB]$/.test(name);
    pinIndex=named(early?pi26:piPins);pkg=early?"gpio26":"gpio40";env="pi";
    groupName=early?"Rev 2 · 26 针 GPIO":"40 针 GPIO";
   }
   const short=name.replace("Raspberry Pi ","").replace("Compute Module ","CM");tags.push("树莓派"+short,"RPI "+short);
  }else if(name.startsWith("STM32"))env="stm";
  else if(/^ESP32|^ESP8266|^ESP8285/.test(name))env=name.startsWith("ESP32")?"esp":"esp8266";
  else if(/^Arduino /.test(name))env="arduino";
  else if(/RP2040|RP2350/.test(name))env="pico";
  else if(/nRF/i.test(name))env="nrf";
  else if(/^(GD32(?!VF)|RA\d|i\.MX RT|MIMXRT|R7F)/i.test(name))env="arm";
  if(name==="STM32F103C8T6 Blue Pill"){key="bluepill";pinIndex=named(bluePill);pkg="logical";tags=["蓝色小板","蓝丸","最小系统板","bluepill"]}
  if(name==="Arduino Nano"){pkg="logical";pinIndex=named(nano)}
  if(name.startsWith("Arduino ")&&pinIndex<0){
   const io=(digital,analog)=>[...range(digital,i=>"D"+i),...range(analog,i=>"A"+i),"GND"];
   const profile=/^Arduino (Uno |Micro|Leonardo|Pro Mini|Zero|Nano )/i.test(name)?io(14,/Leonardo|Micro/.test(name)?12:/Nano |Pro Mini/.test(name)?8:6):name==="Arduino Due"?io(54,12):null;
   if(profile){pkg="logical";pinIndex=named(profile);groupName="常用 I/O · 不含全部端子"}
  }
  if(key==="mega"){pkg="logical";pinIndex=named(mega)}
  if(name==="K210")tags.push("MAIX K210","Kendryte");
  if(name==="i.MX 8M Nano (i.MX8MN)")tags.push("i.MX8MN");
  if(name.startsWith("Compute Module "))tags.push("树莓派计算模块"+name.replace("Compute Module ",""));
  if(["pi4","pi5","stm32f103c8t6"].includes(key))photo=true;
  if(extra?.name&&extra.name!==name)tags.push(extra.name);
  if(cm.has(name)){
   pinIndex=group(cm.get(name)[1]);pkg="cm";env="pi";groupName="高密度连接器 · 2 × 100 针";
  }
  if(kiPart&&!st&&!ref){
   const [partName,vendor,layout,str,lib]=kiPart;
   pinIndex=group(str);pkg=layout;groupName="KiCad · "+(layout==="pads"?"按位号接线":layout);
   if(!isPi)cat=vendor;
   if(partName==="RP2040")env="pico";
  }
  if(gdRow){
   const [series,body,layout,str]=gdRow;
   pinIndex=group(str);pkg=layout;cat="GD32";groupName=series+" · "+layout;
   tags.push(body,series);
  }
  if(raRow){
   const [series,layout,str]=raRow;
   pkg=layout.includes("LQFP")?"LQFP":"QFN-RA";pinIndex=group(str);cat="Renesas RA";
   groupName=series+" · "+layout;env="arm";
  }
  if(lead&&!board)cat=family;
  const row=[key,name,cat+" · "+groupName,pkg,pinIndex,tags.filter(Boolean).join(" "),env,photo?1:0,board?1:0];
  if(gdRow||raRow||cm.has(name)){
   const [link,page]=(gdRow||raRow||cm.get(name)).slice(-2);
   row.push([link+"#page="+page,"数据手册 · PDF 第 "+page+" 页"]);
  }
  rows.push(row);keys.add(key);remember(name,key);if(extra?.indexName)remember(extra.indexName,key);if(extra?.name)remember(extra.name,key);
  byTitle.set(norm,row);
 }
 // Prefer specific marketed names and package data over family-level rows.
 for(const entry of [...records.slice(0,226),...extrasList,...records.slice(226)])add(entry);
 for(const name of Object.keys(esp))add([name,"Espressif","乐鑫引脚表"]);
 for(const [name,family] of ki)add([name,family,"KiCad"]);
 for(const r of gd)add([gdKey(r),"GD32",r[2]]);
 for(const [name,r] of raByName)add([name,"Renesas RA",r[1]]);
 for(const entry of leads)add(entry,true);
 // Manufacturer memory options are alternatives, not a numeric range.
 for(const [ref,family,pkg] of raw)for(const variant of aliases.get(ref))if(variant!==ref)add([variant,family,pkg]);
 // Resolve family options at build time so loading a canvas does not scan the full catalog for each family.
 const options=rows.filter(r=>r[4]>=0).map(([key,name,category])=>[key,name,category.split(" · ")[1]]);
 for(const r of rows){
  const name=r[1];
  if(r[4]>=0||!/^(STM32[A-Z0-9+]{2,5}|GD32[A-Z0-9]{4,7}|nRF\d+|MSP430|PIC32|FE310|RA\d[A-Z0-9]{0,3})$/.test(name))continue;
  const prefix=/^GD32[A-Z0-9]{6,7}$/.test(name)?name.slice(0,-1)+"x ":name;
  const variants=options.filter(([,model,group])=>group===name||
    (model.startsWith(prefix)&&!(name==="STM32L4"&&group==="STM32L4+"))).map(a=>a[0]);
  if(variants.length)r[10]=variants;
 }
 const verified=records.every(([name])=>present.has(normalize(name)));
 if(!verified)throw Error("Missing a catalog entry");
 const document=(await read("controller-doc.txt")).replace(/[\u200c\ufffc]/g,"");
 // Audit whole names from the supplied list. A prefix such as S31 cannot stand in for S31NRV16.
 const lines=document.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
 const matches=new Map();
 function check(family,names){
  if(!names?.length)throw Error("Missing document group "+family);
  for(const name of names){
   const lookup=name==="i.MX8MN"?"i.MX 8M Nano (i.MX8MN)":name;
   const key=present.get(normalize(lookup));
   if(!key)throw Error("Missing document model "+name);
   if(!matches.has(name))matches.set(name,[family,key]);
  }
 }
 check("Espressif",lines.slice(1,13).filter(line=>!/[系组]/.test(line)).flatMap(line=>line.split("、")));
 for(const i of [14,15,17]){
  const names=lines[i].split("系列").pop().replace(/\s*等$/,"").split("、");
  check("Raspberry Pi",names.map(n=>n.startsWith("Raspberry Pi ")?n:"Raspberry Pi "+n));
 }
 check("Raspberry Pi",lines[16].match(/CM\d+\+?/g).map(n=>n.replace("CM","Compute Module ")));
 check("STM32",lines.slice(19,25).join(" ").match(/STM32[A-Z0-9]+\+?/g));
 check("Arduino",lines[26].split("、"));
 check("RP2040 生态",lines[28].split("、"));
 check("GD32",lines.slice(31,38).join(" ").match(/GD32[A-Z0-9]+/g));
 for(const line of lines.slice(39,42))check("Nordic nRF",line.split("：")[1].split("、"));
 check("Renesas RA",lines[43].match(/RA[A-Z0-9]+/g));
 check("NXP",lines[45].split("、"));
 check("Espressif",lines[47].match(/ESP8266EX|ESP8285/g));
 check("TI",[lines[47].match(/MSP430/)[0]]);
 check("Microchip",[lines[48].match(/PIC32/)[0]]);
 for(const [family,pattern] of [["SiFive",/FE\d+/g],["Kendryte",/K210/g],["Bouffalo Lab",/BL\d+/g],["Rockchip",/RK\d+/g],["Allwinner",/T153/g],["NXP",/i\.MX\w+/g]])check(family,lines[49].match(pattern));
 return {rows,tables,coverage:[...matches].map(([name,[family,key]])=>[family,name,key])};
}

