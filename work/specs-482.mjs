// Key, manufacturer, selected part number, PDF page, recommended operating range.
// A module may use a regulator. No extrapolation beyond the specified supply rail.
export function addPeripheralData(add){
 const register=(key,vendor,part,page,min,max,extra={},source=key)=>{
   const params={...extra};
   if(min!=null)Object.assign(params,{vmin:min,vmax:max});
   add(key,vendor,part,"wb_"+source,page,params);
 };
 for(const [suffix,mode] of Object.entries({"00":"NAND","02":"NOR","04":"NOT","08":"AND","14":"SCHMITT","32":"OR","86":"XOR","74":"DFF","165":"PISO"})){
   const schmitt=mode==="SCHMITT";
   const thresholds=schmitt?[[2,.6,1.2],[4.5,1.6,2.5],[6,2,3.3]]:[[2,.5,1.5],[4.5,1.35,3.15],[6,1.8,4.2]];
   register("hc"+suffix,"TI","SN74HC"+suffix+"N",4,2,6,{logic:{mode,thresholds},condition:
     "N 封装按第 3 页顶视图编号。"+(schmitt?"第 5 页典型施密特门限，4.5 V 时下降 1.6 V、上升 2.5 V。":"4.5 V 时低电平上限 1.35 V，高电平下限 3.15 V。")+
     "门限在 2、4.5、6 V 三个测试点间插值。自由场景按稳态逻辑计算，悬空或不确定输入显示问号。未模拟纳秒级延时和输出限流。"});
 }
 register("cd4017","TI","CD4017BE",1,3,18,{condition:"十进制计数器，芯片电源 VDD 与 VSS。5 V 下时钟频率上限按首页工作条件为 2.5 MHz。"});
 register("cd4051","TI","CD4051BE",1,3,20,{condition:"按单电源接法检查 VDD 与 VSS，VEE 应接 VSS。未模拟开关导通电阻。"});
 register("4067","TI","CD74HC4067",6,2,6,{condition:"仅适用于 HC 版本，HCT 版本需 4.5–5.5 V。"});
 for(const [key,part,page,min,max,note] of [
   ["lm324","LM324N",6,3,30,"普通型，未采用 B 版 36 V 上限。"],
   ["lm339","LM339N",6,2,30,"非 B、非 V 版本，输出为开集电极，实物需要上拉。"],
   ["ne5532","NE5532P",3,10,30,"按对称 ±5 至 ±15 V 计算总压差，未检查中点。"],
   ["tl072","TL072CP",11,4.5,40,"PDIP 封装，NS 和 PS 版本的范围不同。"]
 ])register(key,"TI",part,page,min,max,{pins:["V+","V-"],condition:note+"仅检查电源脚压差。"});
 register("l293d","TI","L293D",4,4.5,7,{pins:["VCC1","GND1|GND2|GND3|GND4"],secondary:["VCC2","GND1",4.5,36,"track"],
   condition:"逻辑供电 4.5–7 V，输出级电源不得低于逻辑供电，最高 36 V。四个地脚都应接地。"});
 register("mcp9700","Microchip","MCP9700 · TO-92",1,2.3,5.5,{thermal:{zero:.5,slope:.01,min:-40,max:125},microamps:6,
   condition:"第 1–3 页。0 °C 为 500 mV，每 °C 典型 10 mV，工作电流典型 6 µA。0–70 °C 精度上限 ±4 °C。按高阻输入计算理想静态值。"});
 register("mcp3008","Microchip","MCP3008-I/P",5,2.7,5.5,{pins:["VDD","AGND|DGND"],condition:"检查两个地脚和 VDD。10 位 ADC，另需 VREF。未模拟 SPI 转换。"});
 for(const [key,part,page,min,max,cond,source] of [
   ["tca9534","TCA9534",5,1.65,5.5],["pca9536","PCA9536",4,2.3,5.5],
   ["tca6416a","TCA6416A",6,1.65,5.5,"按两路电源共用 VCC 且工作温度不高于 85 °C。"],
   ["pcf8575","PCF8575",4,2.5,5.5],["sn65","SN65HVD230",6,3,3.6],
   ["ads7128","ADS7128",5,2.35,5.5,"模拟和数字电源并接，采用二者范围交集。"],
   ["ads1219","ADS1219",1,2.3,5.5],["ads1220","ADS1220",1,2.3,5.5],
   ["ads7828","ADS7828",1,2.7,5],["ads7830","ADS7830",1,2.7,5],
   ["drv2605","DRV2605",5,2.5,5.5],["drv8830","DRV8830",4,2.75,6.8],

 ])register(key,"TI",part,page,min,max,{condition:cond||"按芯片供电检查。载板上的稳压和电平转换取决于具体板型。"},source);
 register("ina3221","TI","INA3221",5,2.7,5.5,{meter:{channels:["IN1","IN2","IN3"],milliohm:100,maxBus:26,maxDrop:.1638},condition:"三个独立通道，母线范围 0–26 V，分流压降约 ±163.8 mV。按图上 R100 载板估算，各通道外接 0.1 Ω。供电条件见第 4 页。"});
 register("bq25896","TI","BQ25896",7,3.9,14,{pins:["IN+","IN-"],condition:"检查 VBUS 工作电压，未模拟充电或电池保护。"});
 register("max3232","TI","MAX3232",4,3,5.5,{bands:[[3,3.6],[4.5,5.5]],condition:"手册列出 3–3.6 V 和 4.5–5.5 V 两个工作区间。电荷泵电容应按原理图选择。"});
 register("txs0108","TI","TXS0108E",6,1.4,3.6,{pins:["VCCA","GND"],secondary:["VCCB","GND",1.65,5.5,"track"],condition:"B 端 1.65–5.5 V，且不得低于 A 端。"});
 register("iso1042","TI","ISO1042",5,1.71,5.5,{pins:["VCC1","GND1"],bands:[[1.71,1.89],[2.25,5.5]],secondary:["VCC2","GND2",4.5,5.5],
   condition:"侧 1 为 1.71–1.89 V 或 2.25–5.5 V，侧 2 独立检查 4.5–5.5 V。未模拟隔离耐压。"});
 for(const [key,part,page,min] of [["mcp3208","MCP3208",1,2.7],["mcp23008","MCP23008",24,1.8],["mcp23s08","MCP23S08",24,1.8],["mcp23017","MCP23017",4,1.8]])
   register(key,"Microchip",part,page,min,5.5,{condition:"检查芯片电源。接口时钟和负载应按数据手册另行选择。"},key==="mcp23s08"?"mcp23008":key);
 for(const [key,model,page,min,max,cond] of [
   ["vl53l0x","VL53L0X",3,2.6,3.5],["vl53l1x","VL53L1X",4,2.6,3.5],
   ["vl53l4cd","VL53L4CD",3,2.6,3.5],["vl6180","VL6180X",10,2.6,3],
   ["vl53l5","VL53L5CX",17,3,3.6,"按 3.3 V AVDD 配置。"],["vl53l7cx","VL53L7CX",17,3,3.6,"按 3.3 V AVDD 配置。"],
   ["vl53l8cx","VL53L8CX",20,3.13,3.47,"仅检查 AVDD，另需 1.8 V 内核电源。"]
 ])register(key,"ST",model,page,min,max,{condition:(cond||"")+"按传感器芯片电源脚校验，不适用于自带稳压器的 VIN 输入。"},model.toLowerCase());
 // Datasheet limits are used as warning levels only. Switching uses the listed test points.
 for(const [key,part,source,page,pnp,maxV,maxI,ic,ib,sat] of [
  ["2n3904","2N3904","2n3904",2,0,40,.2,.01,.001,.2],
  ["2n3906","2N3906","2n3906",4,1,40,.2,.01,.001,.25],
  ["2n2222","P2N2222A","2n2222",2,0,40,.6,.15,.015,.3],
  ["s8050","SS8050","s8050",2,0,25,1.5,.8,.08,.5],
  ["s8550","SS8550","s8550",2,1,25,1.5,.8,.08,.5],
  ["bc547","BC547B","bc547a",2,0,45,.1,.01,.0005,.25],
  ["bc557","BC557B","bc557a",2,1,45,.1,.01,.0005,.3],
  ["tip122","TIP122","tip122",3,0,100,5,3,.012,2],
  ["tip127","TIP127","tip127",3,1,100,5,3,.012,2]
 ]){
   const drop=key.startsWith("tip")?1.4:.7;
   register(key,"onsemi",part,page,null,null,{electronic:{type:"bjt",sign:pnp?-1:1,maxV,maxI,force:ic/ib,satR:sat/ic,drop},
     condition:"按 "+part+" 的封装建模。|IC|="+ic*1000+" mA、|IB|="+ib*1000+" mA 时，|VCE(sat)| 上限 "+sat+" V。开关近似以该点估算导通电阻和所需基极电流。BE 压降假设 "+drop+" V。|VCEO| "+maxV+" V、|IC| "+maxI+" A 为单项极限，不代表安全工作区。"},source);
 }
 for(const [key,vendor,part,page,sign,maxV,points,source] of [
   ["irf9540","Infineon","IRF9540N",2,-1,100,[[10,.117]],"irf9540b"],
   ["irfz44","Infineon","IRFZ44N",2,1,55,[[10,.0175]],"irfz44a"],
   ["irlz44","Infineon","IRLZ44N",2,1,55,[[4,.035],[5,.025],[10,.022]],"irlz44a"],
   ["2n7000","onsemi","2N7000",3,1,60,[[4.5,6],[10,5]]],
   ["bss138","onsemi","BSS138",1,1,50,[[4.5,6],[10,3.5]]],
   ["irf520","Vishay","IRF520",2,1,100,[[10,.27]]],["irf540","Vishay","IRF540",2,1,100,[[10,.077]]],
   ["ao3400","Alpha & Omega Semiconductor","AO3400A",1,1,30,[[2.5,.048],[4.5,.032],[10,.0265]]],
   ["ao3401","Alpha & Omega Semiconductor","AO3401A",1,-1,30,[[2.5,.085],[4.5,.06],[10,.05]]]
 ])register(key,vendor,part,page,null,null,{electronic:{type:"mos",sign,maxV,points},
   condition:part+"，导通电阻上限测试点 "+points.map(([v,r])=>sign*v+" V 时 "+r+" Ω").join("、")+"。按已达到的最近测试点计算，驱动不足按关断估算。|VDS| 极限 "+maxV+" V，未模拟体二极管和开关瞬态。"},source);

 for(const [key,vendor,part,page,source,sign,vout,minimum,maximum,amps,dropout] of [
   ["lm7805","TI","LM7805",6,"lm7805",1,5,7.5,20,1,2],
   ["lm7809","ST","L7809CV",17,"lm7809st",1,9,11.5,22,1,2],
   ["lm7812","TI","LM7812",7,"lm7805",1,12,14.5,27,1,2],
   ["lm7905","TI","LM7905C",2,"lm7905",-1,5,7,20,1,1.1],
   ["ld1117","ST","LD1117#33",12,"ld1117",1,3.3,4.75,10,.8,1.1]
 ])register(key,vendor,part,page,null,null,{electronic:{type:"linear",sign,vout,minimum,maximum,amps,dropout},condition:
   "输入 "+(sign>0?minimum: -maximum)+" 至 "+(sign>0?maximum:-minimum)+" V，标称输出 "+sign*vout+" V，"+amps+" A 时典型压差 "+dropout+" V。直流近似，假设 20 mΩ 输出阻抗，未模拟静态电流、过流保护和散热。"+(key==="ld1117"?"散热片与 OUT 相通。":"")},source);
 for(const [key,part,maxV,maxI,vf,src] of [
   ["1n4001","1N4001",50,1,1.1,"1n4001v"],["ss34","SS34",40,3,.5,"ss34v"]
 ])register(key,"Vishay",part,2,null,null,{diode:{maxV,maxI,vf},condition:
   "正向 "+maxI+" A 下瞬时压降上限 "+vf+" V，以该点和假设的 30 mΩ 斜率估算正向压降。反向峰值 "+maxV+" V，未模拟击穿、漏电与恢复时间。"},src);
 register("smbj","Vishay","SMBJ5.0A",2,null,null,{diode:{tvs:true,standby:5,knee:6.4,clamp:9.2,peak:65.2},condition:"反向工作 5 V，10 mA 击穿范围 6.40–7.07 V，65.2 A 脉冲箝位上限 9.2 V。直流只检测反向电压风险，不计算浪涌吸收。"});
 register("tl431","TI","TL431",6,null,null,{referenceVoltage:2.495,condition:"阴极电流 10 mA、VKA=Vref 时参考电压典型值 2.495 V。只显示 REF 与阳极之间的电压差，不模拟闭环调节。"});
 register("st25r3916","ST","ST25R3916",1,2.6,5.5,{condition:"采用 −40 至 105 °C 工作区间。若环境不低于 −20 °C，手册另列出 2.4 V 下限。"});
 register("si5351","Skyworks","Si5351A/B/C-B",8,2.25,3.6,{bands:[[2.25,2.75],[3,3.6]],condition:"仅校验内核 VDD，手册规定的工作区间为 2.25–2.75 V 或 3.0–3.6 V，输出缓冲器供电另计。"});
 register("hall","Allegro","A3144",3,4.5,24,{microamps:4400,condition:"典型值条件为 8 V、25 °C、输出关断，工作电流约 4.4 mA。按芯片供电检查，载板上的指示灯和限流电阻可能限制电压。"},"a3144");
 register("bpw34","Vishay","BPW34",2,null,null,{photodiode:{light:75e-6,dark:2e-9},condition:"25 °C 下，反偏 5 V、照度 1 klx 的典型反向光电流为 75 µA。反偏 10 V 时暗电流典型值 2 nA。按环境照度 0–100% 对应 0–1 klx 线性估计，限反偏电路，未模拟光谱和结电容。"});
 register("tcs3200","ams OSRAM","TCS3200",7,2.7,5.5,{microamps:1400,condition:"芯片正常工作典型电流 1.4 mA，不含载板照明 LED。未模拟光谱和输出频率。"},"tc1");
 register("w5500","WIZnet","W5500",59,2.97,3.63,{condition:"检查芯片 VDD 和 AVDD 共用 3.3 V 的情形，I/O 的耐压另计。"});
 register("bq27441","TI","BQ27441-G1",7,null,null,{pkg:"BAT 电压测量 2.45–4.5 V",condition:"该范围针对分压器开启时的 BAT 测量，不能用作电池充放电保护限值。"},"bq27441a");
 register("cc1101","TI","CC1101",8,1.8,3.6);
 register("mcp4725","Microchip","MCP4725",3,2.7,5.5,{microamps:210,condition:"数字输入接地、输出开路、代码 000h 时的典型电流。"});
 register("mcp2551","Microchip","MCP2551",9,4.5,5.5);
 register("mcp4018","Microchip","MCP4018",4,2.7,5.5,{condition:"按模拟性能有保证的供电范围检查。仅数字特性适用 1.8–5.5 V。"});
 register("pcm5102","TI","PCM5102A",6,null,null,{pkg:"AVDD 3–3.46 V（VCOM）",condition:"载板只有 VIN，未确定板载稳压电路。电压仅指芯片 AVDD，VREF 模式下为 3.2–3.46 V。"},"pcm5102a");
 register("uln2003","TI","ULN2003A",5,null,null,{pkg:"七路达林顿阵列",condition:"输入 250 µA、集电极电流 100 mA 时，VCE(sat) 典型值 0.9 V，上限 1.1 V。载板 COM 接线与 VCC 电压取决于负载。"},"uln2003a");
 register("mcp9600","Microchip","MCP9600",1,2.7,5.5,{microamps:300,condition:"热电偶正常工作典型电流，休眠模式另计。"});
 for(const k of ["mcp3421","mcp4728"])register(k,"Microchip",k.toUpperCase(),1,2.7,5.5);
 register("enc28","Microchip","ENC28J60",1,3.1,3.6);
 register("bmi088","Bosch Sensortec","BMI088",7,2.4,3.6,{condition:"VDD 和 VDDIO 并接的交集。"});
 register("esp01","Espressif","ESP8266EX",7,2.5,3.6,{pins:["3V3","GND"],microamps:80000,condition:"按芯片平均 80 mA 估算，不含射频发射瞬态。"});
 register("acs712","Allegro","ACS712ELCTR-05B-T",6,4.5,5.5,{microamps:10000,meter:{pins:"IP",milliohm:1.2,hall:.185,span:5},condition:"按 ±5 A 版本建模，5 V、25 °C 灵敏度典型值 185 mV/A。第 5 页输出开路电流典型值 10 mA，一次导体 1.2 mΩ。OUT 按供电比例近似，未模拟带宽和零点漂移。"});
 register("acs758","Allegro","ACS758ECB-200B",11,3,5.5,{microamps:10000,meter:{pins:"IP",milliohm:.1,hall:.010,span:200},condition:"按 ±200 A 双向版本建模，5 V 灵敏度典型值 10 mV/A。第 7 页输出开路电流典型值 10 mA，一次导体 0.1 mΩ。OUT 按供电比例近似，未模拟带宽和零点漂移。"});
 register("lm337","TI","LM337",4,2.5,37,{pins:["OUT","IN"],condition:"按输入输出差值检查，未模拟反馈或生成输出。"});
 register("lm317","TI","LM317",6,3,40,{pins:["IN","OUT"],condition:"按输入输出差值检查，未模拟反馈或生成输出。"});
}
