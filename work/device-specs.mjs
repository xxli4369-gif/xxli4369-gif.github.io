// The build embeds this snapshot. No third-party requests while opening or running a project.
import {addPeripheralData} from "./specs-482.mjs";
import {readFileSync} from "node:fs";
const json=file=>JSON.parse(readFileSync(new URL(file,import.meta.url),"utf8"));
const links=Object.assign({},...["docs","loads","st","add","aux","other","482","482b","482c"].map(x=>json("./.asset-tools/official-"+x+".json")));
export function specifications(parts){
 const records=json("./controller-specs.json");
 const add=(keys,vendor,model,source,page,params)=>{
   for(const key of keys.split(" ")){
     const url=links[source];
     if(!url||records[key])throw Error("Invalid source or duplicate: "+key);
     records[key]={vendor,model,kind:page?"厂商手册":"厂商规格页",url,page,...params};
   }
 };
 addPeripheralData(add);
 // Test point columns: supply volts, stall kgf·cm, seconds per 60 degrees.
 const servo=(key,model,source,points,extra={})=>add(key,"TowerPro",model,source,null,{
   servo:points,condition:points.map(([v,t,s])=>v+" V 下 "+t+" kgf·cm，"+s+" s/60°").join("；")+"。在给定电压点间插值，电流和传动损耗仍为估算。",...extra});
 servo("servo","SG90 Analog","sg90a",[[4.8,1.8,.12]],{reference:true});
 servo("mg90","MG90S","mg90",[[4.8,1.8,.1]]);
 for(const k of ["mg995","mg996"])servo(k,k==="mg995"?"MG995":"MG996R",k,[[4.8,9.4,.19],[6,11,.15]],{vmin:4.8,vmax:6.6});
 add("pololu2381","Pololu","#2381 MP 6V","pololu100",null,{motor:{volts:6,rpm:220,idle:.07,stall:.67,torque:.94,gear:100.37},
   condition:"6 V，减速比 100.37∶1，空载 220 rpm / 70 mA，理论堵转 0.67 A / 0.94 kgf·cm。由两端点拟合电阻、反电动势、效率和摩擦。惯量与热参数为估算。"});
 add("energizer2032","Energizer","CR2032","ecr2032a",1,{cell:{capacity:235,volts:3,cutoff:2},
   condition:"21 °C、15 kΩ 放电至 2.0 V 的典型容量 235 mAh，标称 3 V。内阻与曲线为估算，不适用于大电流续航预测。"});
 add("tb6612","Toshiba","TB6612FNG","tb6612",3,{vmin:2.5,vmax:13.5,pins:["VM","GND-A"],bridge:{r:.5,over:1,low:.4,threshold:4.5},
   condition:"第 1、3、5 页。VM ≥ 5 V 时上下桥合计典型 0.5 Ω。无 PWM 时 VM ≥ 4.5 V 按 1 A 检查，否则 0.4 A。低压下电阻近似。"});
 add("tb713","Toshiba","TB6612FNG","tb6612",3,{vmin:2.5,vmax:13.5,pins:["VMOT","GND"],condition:"芯片 VM 范围，板上外围保护需另行核实。"});
 add("drv8833","TI","DRV8833","drv8833",6,{vmin:2.7,vmax:10.8,pins:["VM","GND"],bridge:{r:.36,lowR:.45,idle:.0017},
   condition:"第 5–6 页。25 °C、0.5 A，VM 为 2.7 / 5 V 时上下桥合计 0.45 / 0.36 Ω。5 V 双低输入静态电流典型 1.7 mA。未模拟芯片结温。"});
 add("l298n","ST","L298N","l298",5,{bridge:{sat:[[1,2.55],[2,3.7]],over:2},
   condition:"第 5 页表 4，25 °C。按上下管典型压降相加，1 A 为 2.55 V，2 A 为 3.7 V，低于 1 A 使用过原点近似。载板稳压与散热未建模。"});
 add("mq2","Winsen","MQ-2","mq2b",null,{vmin:4.9,vmax:5.1,heater:30,reference:true,
   condition:"室温加热电阻 30 ± 3 Ω，加热电压 5 ± 0.1 V。仅估算加热负载，气体浓度仍为相对量。"});
 for(const k of ["sht30","sht31","sht35"])add(k,"Sensirion",k.toUpperCase()+"-DIS","sht31",2,{vmin:2.15,vmax:5.5,
   sensing:{temp:{quantum:.01,noise:.04/3,period:15},rh:{quantum:.01,noise:.08/3,period:15,lag:8000}},
   condition:"第 2、6–7 页。高重复性模式，≥2.4 V 按 15 ms 采样，分辨率 0.01。重复性按 3σ 换算，湿度 τ63 为 8 s（25 °C、1 m/s）。温度热耦合待标定。"});
 add("aht20","ASAIR","AHT20","aht20",2,{vmin:2.2,vmax:5.5,
   sensing:{temp:{period:80,quantum:.01},rh:{period:80,quantum:.024,lag:8000}},
   condition:"第 2、9、12 页。按测量等待 80 ms 采样，温度分辨率 0.01 °C，湿度分辨率 0.024 %RH，湿度 τ63 为 8 s。"});
 add("bme280","Bosch Sensortec","BME280","bme280",9,{vmin:1.71,vmax:3.6,
   sensing:{temp:{period:1000,quantum:.01,noise:.005},rh:{period:1000,quantum:.008,noise:.07,lag:1000}},microamps:1.8,
   condition:"第 2、9、12、21 页。温湿度 ×1 强制模式 1 Hz，典型 1.8 μA。温度噪声 0.005 °C，湿度噪声 0.07 %RH，湿度 τ63 为 1 s。未计气压测量电流。"});
 add("bmp280","Bosch Sensortec","BMP280","bmp280",7,{vmin:1.71,vmax:3.6,
   sensing:{temp:{period:1000,quantum:.005,noise:.005}},microamps:2.8,
   condition:"第 7、13、15 页。低功耗 1 Hz 温压采样 2.8 μA，温度 ×1、无 IIR 滤波，分辨率与 RMS 噪声均为 0.005 °C。"});
 add("ds18b20","Analog Devices","DS18B20","ds18b20",3,{vmin:3,vmax:5.5,
   sensing:{temp:{period:750,quantum:.0625}},condition:"第 2–5 页。外部供电，按 12 位分辨率 0.0625 °C 及最长转换时间 750 ms 模拟温度探头。未包含寄生供电。"});
 add("dht11","ASAIR","DHT11","asair11",null,{vmin:3.3,vmax:5.5,range:[-20,60,5,95],condition:"按厂商当前版本校验，温度 −20 至 60 °C，湿度 5–95 %RH。旧版 DHT11 的量程可能不同。"});
 add("dht20","ASAIR","DHT20","dht20",null,{vmin:2.2,vmax:5.5,condition:"25 °C 时精度 ±0.5 °C、±3 %RH，仅检查供电。"});
 add("ds3231","Analog Devices","DS3231","ds3231",2,{vmin:2.3,vmax:5.5,condition:"仅校验主电源，不含后备电池。"});
 add("ds1307","Analog Devices","DS1307","ds1307",2,{vmin:4.5,vmax:5.5,condition:"仅校验主电源，不含后备电池。"});
 add("max7219","Analog Devices","MAX7219","max7219",2,{vmin:4,vmax:5.5});
 add("max485","Analog Devices","MAX485","max485",2,{vmin:4.75,vmax:5.25});
 add("tmp102","TI","TMP102","tmp102",1,{vmin:1.4,vmax:3.6,sensing:{temp:{period:250,quantum:.0625}},microamps:3.2,condition:"第 1、5 页。按 12 位、每秒 4 次，步进 0.0625 °C，总线空闲时典型 3.2 μA。"});
 add("hc595","TI","SN74HC595","hc595",1,{vmin:2,vmax:6,reference:true});
 add("tca9548","TI","TCA9548A","tca9548a",4,{vmin:1.65,vmax:5.5,pins:["VIN","GND"],condition:"按 VIN 直接接芯片电源检查，环境温度不高于 85 °C。载板上的稳压和电平转换未建模。"});
 for(const [key,ua] of [["ina219",700],["ina226",330],["ina260",310],["ina228",640],["ina229",640],["ina238",640]]){
   const [milliohm,maxDrop,maxBus]=({ina219:[100,.32,26],ina226:[10,.08192,36],ina260:[2,.03,36]})[key]||[10,.16384,85];
   const pins=parts.find(p=>p.key===key).contacts.some(([name])=>name==="VIN+")?"VIN":"IN";
   const meter={milliohm,maxDrop,maxBus,pins};
   add(key,"TI",key.toUpperCase(),key,key==="ina260"?7:6,{vmin:key==="ina219"?3:2.7,vmax:5.5,microamps:ua,meter,
     condition:"静态 "+ua+" μA。"+(key==="ina260"?"片内 2 mΩ，连续电流 ±15 A。":"载板按 "+milliohm+" mΩ 分流电阻估算，默认量程 ±"+maxDrop*1000+" mV。")+"自由场景中将 "+pins+"+ 接电源正端，"+pins+"− 接负载，VCC 供电并共地。按负载侧电压估算功率，未模拟总线寄存器。"});
 }
 for(const [key,min,max,page,pins,extra] of [
   ["lm2596",4.5,40,5,["IN+","IN-"],{condition:"仅检查芯片输入，载板电容耐压和输出调节未建模。"}],["pcf8574",2.5,6,4],
   ["ads1115",2,5.5,1,null,{microamps:150,condition:"连续转换模式典型电流 150 μA。"}],
   ["ads1015",2,5.5,1,null,{microamps:150,condition:"连续转换模式典型电流 150 μA。"}],
   ["drv8871",6.5,45,4,["VM","GND"]],["drv8825",8.2,45,3,["VMOT","GND-M"]],
   ["lm35",4,30,1,null,{thermal:{zero:0,slope:.01,min:2,max:100},condition:"按 LM35DZ 单电源基本接法，取第 1 页电路和第 4 页 D 型范围的交集 2–100 °C。OUT 斜率 10 mV/°C，25 °C 时 250 mV。高阻采样，未模拟输出负载。"}],["ne555",4.5,16,3],["lm358",3,30,1,["V+","V-"]],["lm393",2,30,4,["V+","V-"]]
 ])add(key,"TI",key.toUpperCase(),key,page,{vmin:min,vmax:max,pins,...extra});
 add("tmp36","Analog Devices","TMP36","tmp36",1,{vmin:2.7,vmax:5.5,thermal:{zero:.5,slope:.01,min:-40,max:125},condition:"−40 至 125 °C，OUT 零点 500 mV，斜率 10 mV/°C，25 °C 时 750 mV。高阻采样，未模拟输出负载。"} );
 add("a4988","Allegro","A4988","a4988",4,{vmin:3,vmax:5.5,pins:["VDD","GND"],condition:"仅检查逻辑侧电源。"});
 add("pca9685","NXP","PCA9685","pca9685",1,{vmin:2.3,vmax:5.5,pins:["VCC-L","GND-L"],condition:"逻辑电源，舵机 V+ 独立供电。"});
 add("pico","Raspberry Pi","Pico","pico",9,{vmin:1.8,vmax:5.5,pins:["VSYS","GND-3"],condition:"VSYS 输入范围，排针 3V3 为另一电源域。"});
 add("esp","Espressif","ESP32-WROOM-32","esp32wroom",26,{reference:true,vmin:3,vmax:3.6,pins:["3V3","GND-R"],condition:"按 WROOM-32 模组的 3V3 电源检查。USB 稳压、射频电流与载板差异未建模。"});
 for(const [keys,model,source,page] of [
   ["pico2","Pico 2","pico-2",5],["picow","Pico W","pico-w",5],["part-50e28f7b398260b7","Pico 2 W","pico-2-w",5]
 ])add(keys,"Raspberry Pi",model,source,page,{vmin:1.8,vmax:5.5,pins:["VSYS","GND-3"],condition:"只校验 VSYS 输入电源，未校验 USB 供电路径。"});
 for(const [key,page] of [["rp2040",599],["rp2350",1341]])add(key,"Raspberry Pi",key.toUpperCase(),key,page,{vmin:1.62,vmax:3.63,pins:["IOVDD","GND"],condition:"只适用于数字 I/O 电源 IOVDD。内核、USB 等电源域须独立核对。"});
 for(const [keys,source,page] of [
   ["esp32-wroom-32","esp32wroom",26],["esp32-wroom-32d esp32-wroom-32u","esp32-wroom-32d_esp32-wroom-32u",2],
   ["esp32-wroom-32e","esp32-wroom-32e_esp32-wroom-32ue",2],["esp32-s3-wroom-1","esp32-s3-wroom-1_wroom-1u",2],
   ["esp32-s3-wroom-2","esp32-s3-wroom-2",2],["esp32-c3-mini-1 esp32-c3-mini-1u","esp32-c3-mini-1",3],
   ["esp32-wroom-da","esp32-wroom-da",2],["esp32-wrover-e","esp32-wrover-e_esp32-wrover-ie",2],
   ["esp32-c3-wroom-02","esp32-c3-wroom-02",3],["esp32-c6-wroom-1","esp32-c6-wroom-1",3],
   ["part-154a4e6d68bc6533","esp32-c6-mini-1",3],
   ["esp32-s3-pico-1 esp32-s3-pico-1-n8r2 esp32-s3-pico-1-n8r8","esp32-s3-pico-1",4],["esp32-pico-d4","esp32-pico-d4",4]
 ])for(const key of keys.split(" ")){
   add(key,"Espressif",parts.find(p=>p.key===key).name,source,page,{vmin:3,vmax:3.6,pins:["VDD|3V3|VDD3P3","GND"]});
 }
 for(const key of ["esp32-d0wd","esp32-d0wdq6","esp32-d0wd-v3","esp32-s0wd","esp32-u4wdh"]){
   add(key,"Espressif",key.toUpperCase(),"esp32",51,{vmin:key==="esp32-u4wdh"?3:2.3,vmax:3.6,pins:["VDD3P3","GND"],condition:"表 5-2 注 2，按封装内是否带 3.3 V 存储器区分。外接 Flash 可能要求更高电压。"});
 }
 for(const [key,page,pin] of [["esp32-c61",56,"VDDPST1"],["esp32-c5",70,"VDDPST1"],["esp32-s31 esp32-s31nrv16 esp32-s31nrv32",89,"VDDA1"]]){
   add(key,"Espressif",key.split(" ")[0].toUpperCase(),key==="esp32-c61"?key:key.split(" ")[0].replace("-",""),page,{vmin:3,vmax:3.6,pins:[pin,"GND"],kind:"系列手册",condition:"仅校验 "+pin+" 供电域。"});
 }
 for(const [group,page] of [["S3",64],["S2",48],["C3",55],["C6",64],["H2",53],["P4",88]]){
   const prefix="ESP32-"+group;
   for(const part of parts.filter(p=>p.name===prefix||["S3R8","S3R16V","S3FN8","S3FH4R2","S3RH2","S2R2","S2FH4","S2FN4R2","C6FH4","C6FH8","P4NRW16X","P4NRW32X","P4NRW16","P4NRW32"].some(n=>n.startsWith(group)&&p.name==="ESP32-"+n))){
     add(part.key,"Espressif",prefix,"esp32"+group.toLowerCase(),page,{vmin:group==="S2"?2.8:3,vmax:3.6,kind:"系列手册",pins:[({P4:"VDD_LP",C6:"VDDA3P3",H2:"VDDPST1"})[group]||"VDD3P3","GND"],condition:group==="S2"?"只核对 VDD3P3。VDD3P3_RTC_IO 最低 3.0 V。":"仅核对手册指定的 3.3 V 供电域。"});
   }
 }
 const keys=new Set(parts.map(p=>p.key));
 for(const [key,s] of Object.entries(records))if(!keys.has(key)||!/^https:\/\//.test(s.url))throw Error("Check device mapping: "+key);
 return records;
}

export function addSpecInfo(specs,parts){
 const rows=[["器件编号","器件名称","自动应用","厂商","对应型号或系列","来源类别","应用或参考值","条件与限制","资料网址","PDF页","器件数据网址"]];
 for(const m of parts){
   const s=specs[m.key];
   if(!s){rows.push([m.key,m.name,"待核实","","","","","未绑定厂商参数，已有模型沿用平台值。","","",""]);continue;}
   const contacts=m.contacts.map(([name])=>name);
   if(s.vmin){
     const [pos,neg]=s.pins||["VDD|VCC|DVCC","VSS|GND|DVSS"];
     const group=str=>contacts.filter(id=>str.split("|").some(base=>id.split("/").some(pin=>pin===base||(/^DV(?:CC|SS)$/.test(base)&&new RegExp("^"+base+"[1-4]$").test(pin))||new RegExp("^"+base.replace(/[+]/g,"\\+")+"[-_][A-Z]?\\d+$").test(pin))));
     const plus=group(pos),minus=group(neg);
     if(plus.length&&minus.length)s.rails=[plus,minus];
   }
   const dynamics=(s.sensing&&["sht30","sht31","sht35","aht20","bme280","bmp280","ds18b20","tmp102"].includes(m.key))||s.motor||s.cell||s.servo||s.bridge||s.thermal||s.logic||s.electronic||s.meter||s.diode||s.photodiode||s.referenceVoltage||(s.rails&&s.microamps)||s.heater;
   s.use=dynamics?"参数参与计算":s.rails?"供电检查":"资料参考";
   if(s.sensing&&!dynamics)delete s.sensing;
   const fields=[s.core,s.pkg,s.clock&&s.clock+" MHz",s.ram&&"RAM "+s.ram+" KB",s.flash&&"Flash "+s.flash+" KB",
     s.range&&"温湿度量程",s.vmin&&(s.rails?s.rails.map(a=>a[0]).join(" / ")+" ":"供电 ")+s.vmin+"–"+s.vmax+" V",
     s.motor&&"电机转速、扭矩与电流",s.cell&&"电池容量与终止电压",s.servo&&"堵转扭矩与角速度",s.sensing&&"探头采样",s.heater&&"加热电流",s.bridge&&"桥路损耗",s.meter&&"串联测流",s.photodiode&&"反偏光电流",s.diode&&(s.diode.tvs?"反向电压检查":"单向导通估计"),s.referenceVoltage&&"参考电压对比",s.thermal&&"温度输出电压",s.logic&&"逻辑电平与输出",s.electronic&&(s.electronic.type==="linear"?"直流稳压估算":"开关导通与损耗"),s.secondary&&"双电源检查",s.microamps&&(s.atVolts?"参考负载":"工作电流")];
   s.label=fields.filter(Boolean).join(" · ");
   if(s.reference)s.kind+="（参考版本）";
   rows.push([m.key,m.name,s.use,s.vendor,s.model,s.kind,s.label,s.condition||"",s.url,s.page||"",s.xml||""]);
 }
 const counts={};for(const row of rows.slice(1))counts[row[2]]=(counts[row[2]]||0)+1;
 console.log("型号资料",counts);
 return rows;
}

// Serialized into controllers.js, shared by the parts dialog and the scene inspector.
export function showSpecs(host,model){
 const s=window.deviceSpecs?.[model.key];
 const add=(parent,tag,text)=>{
   const e=document.createElement(tag);e.textContent=text;parent.append(e);return e;
 };
 const panel=add(host,"details","");panel.className="device-spec";panel.dataset.spec=model.key;
 add(panel,"summary",s?s.use+" · "+s.vendor:"型号资料待核实");
 if(!s){add(panel,"p","未绑定可核对的厂商参数。已有仿真沿用平台默认值或项目设置。");return;}
 add(panel,"b",s.model+" · "+s.kind);
 if(s.label)add(panel,"p",s.label);
 if(s.condition)add(panel,"p",s.condition);
 if(s.use==="供电检查"&&!s.range)add(panel,"p","运行时核对接线网络电压。其余规格供查阅。");
 if(s.use==="资料参考")add(panel,"p","当前条目缺少可验证的供电条件或接点，以上参数供查阅。");
 const link=(text,url)=>{const a=add(panel,"a",text+" ↗");a.href=url;a.target="_blank";a.rel="noopener noreferrer";};
 link(s.page?"手册第 "+s.page+" 页":"厂商原文",s.url+(s.page?"#page="+s.page:""));
 if(s.xml)link("器件数据",s.xml);
}

