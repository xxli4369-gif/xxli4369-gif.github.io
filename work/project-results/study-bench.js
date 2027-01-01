// Engineering calculations use the teaching instrument, not a physical claim
// about a peripheral or a fabricated PCB. The reference is editable C. The
// independent oracle is the lesson curve, never the student's source.
(()=>{
"use strict";
const A=window.Academy;
const examples={
  led:"1300.0 / x",button:"x",divider:"33.0 / (x + 10)",
  adc:"round(x / 3.3 * 4095 + 0.000000001)",pwm:"round(x * 255 / 100)",
  i2c:"9000.0 / x",weather:"60.0 / x",servo:"floor(x * 180 / 4095)",
  motor:"5.0 * x / 100",step:"1.8 * x",ble:"x / 10",wifi:"100 * x / 255",
  rover:"x / 0.16",pump:"x - 30",
  "ohm-power":"x * x * 10","series-parallel":"3.3 * x / (10 + x)",
  "rc-time-constant":"x * 0.0000001 * 1000","diode-basics":"(5 - 0.7) / x * 1000",
  "bjt-switch":"x / 20","mosfet-thermal":"x * x * 0.02",
  "opamp-feedback":"1 + x / 1","ldo-thermal":"x * (12 - 5)","buck-duty":"5.0 / x * 100",
  "binary-complement":"x - floor(x / 128) * 256","timer-interrupt":"80000000.0 / ((79 + 1) * (x + 1))",
  "uart-frame":"x / 10 / 1000","spi-bus":"x / 8",
  "sampling-aliasing":"fabs(x - round(x / 1000) * 1000)",
  "sensor-calibration":"100 * (x - 400) / (3600 - 400)","error-budget":"sqrt(3) * x",
  "digital-filter":"(1 - x) / x","pid-basics":"2 * x",
  "battery-internal-resistance":"x * 0.2","gear-ratio":"x / 18",
  "rotor-thrust":"0.1094 * 1.225 * (x / 60) * (x / 60) * 0.2286 * 0.2286 * 0.2286 * 0.2286",
  "rotor-vector":"0.82 * 9.81 / cos(x * LAB_PI / 180)",
  "rotor-moment":"0.82 * 9.81 * 0.4752 * tan(x * LAB_PI / 180)",
  "rotor-response":"100 * exp(-x / 140)",
  "mcu-first":"1000.0 / x","mcu-boards":"12 - x","mcu-power":"50.0 / (x + 10)",
  "mcu-blink":"1000.0 / (2 * x)","mcu-if":"x / 4095 * 100","mcu-serial":"1000.0 / x",
  "mcu-millis":"2 * x","mcu-states":"2 * x","mcu-irq":"x * 8 / 10000",
  "mcu-register":"exp2(x)","mcu-memory":"128 * x / 8","mcu-dma":"x / 10000 * 1000",
  "mcu-rtos":"30 + x / 20 * 100","mcu-watchdog":"x - 300","mcu-port":"exp2(x - 1)",
  "pcb-loop":"3300.0 / x","pcb-divider":"3.3 * x / (10 + 2 * x)","pcb-power":"25.0 / x",
  "pcb-led":"1300.0 / (x + 25 + 10)","pcb-rc":"x * 0.01","pcb-switch":"3.3 / x",
  "pcb-opamp":"0.2 * (1 + x)","pcb-ratings":"x - 2300","pcb-budget":"3.7 * 2000 * 0.85 / (3.3 * x)",
  "pcb-ldo":"1.7 * x / 1000","pcb-decouple":"1000.0 / x","pcb-driver":"x * x * 0.05",
  "pcb-protection":"5 - x / 1000","pcb-inductor":"2244.0 / x","pcb-minimum":"-log(0.3) * x",
  "pcb-pinout":"2 * (x - 3)","pcb-adc":"round(x / 3300 * 4095)","pcb-uart":"x / 10",
  "pcb-i2c":"0.08473 * x","pcb-spi":"8.192 / x","pcb-can":"120.0 / x","pcb-schematic":"x + 1",
  "pcb-erc":"3300.0 / (2 * x)","pcb-footprint":"(x - 1) * 2.54","pcb-holes":"(1800 - x) / 2",
  "pcb-connector":"1300.0 / x","pcb-bom":"ceil(x * 2 * 105 / 100)","pcb-library":"5 + (x - 1) * 2.54",
  "pcb-placement":"x - 6","pcb-trace":"24571.43 / x","pcb-layers":"1600.0 / x","pcb-return":"40 * x",
  "pcb-pair":"6 * x","pcb-drc":"x - 250","pcb-rf":"300000.0 / x","pcb-files":"100 * x / 41",
  "pcb-cam":"1000 + 2 * x","pcb-assembly":"0.5 * x","pcb-startup":"(x - 3300) / 33",
  "pcb-debug":"1000.0 / (2 * x)","pcb-dfm":"x * 5","pcb-project":"3 * x"
};
const spi=new Set(["spi-bus","pcb-spi","mcu-memory","mcu-dma","sampling-aliasing","digital-filter"]);
const serial=new Set(["ble","wifi","uart-frame","pcb-uart","mcu-serial","pcb-debug","mcu-irq","mcu-first","timer-interrupt","mcu-blink","mcu-millis"]);
// The electronics experiment and the older formula exercise are separate modes.
const rigs={
  light:"led pcb-led pcb-connector pwm wifi mcu-blink mcu-millis timer-interrupt pcb-debug",
  switch:"button pcb-switch mcu-first mcu-states mcu-irq pcb-project",
  divider:"divider series-parallel mcu-power pcb-divider",
  channel:"adc pcb-adc sensor-calibration mcu-if mcu-port",
  passive:"pcb-loop pcb-power diode-basics pcb-protection",
  storage:"rc-time-constant pcb-rc pcb-minimum pcb-assembly pcb-i2c",
  power:"ohm-power mosfet-thermal pcb-driver ldo-thermal pcb-ldo buck-duty battery-internal-resistance bjt-switch",
  motion:"servo step motor rover pump gear-ratio",
  bus:"i2c weather ble uart-frame pcb-uart mcu-serial spi-bus pcb-spi",
  amplifier:"opamp-feedback pcb-opamp",
  control:"error-budget digital-filter pid-basics sampling-aliasing mcu-dma mcu-rtos mcu-watchdog mcu-memory",
  rotation:"rotor-thrust rotor-vector rotor-moment rotor-response",
  digital:"binary-complement mcu-register mcu-boards",
  test:"pcb-ratings pcb-budget pcb-decouple pcb-inductor pcb-can pcb-erc pcb-schematic pcb-trace pcb-startup",
  crystal:"pcb-pinout",
  layout:"pcb-footprint pcb-holes pcb-bom pcb-library pcb-placement pcb-layers pcb-return pcb-pair pcb-drc pcb-rf pcb-files pcb-cam pcb-dfm"
};
const circuit=new Map(Object.entries(rigs).flatMap(([group,ids])=>ids.split(" ").map(id=>[id,group])));
const combined=new Set(["control","rotation","digital","crystal","layout"]);
for(const [id,formula] of Object.entries(examples)){
  const u=A.lookup(id);
  if(!u||u.trainer)continue;
  const rig=circuit.get(id);
  u.bench={formula,rig,combined:combined.has(rig),bus:spi.has(id)?"spi":serial.has(id)?"uart":"i2c"};
}
A.hasExercise=u=>!!(u?.trainer||u?.bench);
A.exerciseValue=(u,value)=>{
  if(!A.hasExercise(u))return;
  const [,lo,hi,step,start]=u.dial,n=Number(value);
  const valid=value!=null&&value!==""&&Number.isFinite(n)&&n>=lo&&n<=hi&&Math.abs((n-lo)/step-Math.round((n-lo)/step))<1e-7;
  return valid?n:start;
};
A.exercise=(u,value,trial="")=>{
  const v=A.exerciseValue(u,value);
  if(v==null)return;
  return "/create?exercise="+encodeURIComponent(u.id)+"&value="+v+(trial?"&independent=1&trial="+encodeURIComponent(trial):"");
};
// Electrical paths are logic-level connections to two virtual instruments.
// The injected quantity is a number in the stated unit, never a GPIO voltage.
const buses={
  i2c:[["D21","SDA"],["D22","SCL"]],
  spi:[["D18","SCK"],["D19","MISO"],["D5","CS"]],
  uart:[["RX2","TX"]]
};
const names={i2c:"I²C 量值源 · 内置上拉",spi:"SPI 量值源 · 只读",uart:"串口量值源"};
A.installMeters=card=>{
  for(const [name,pairs] of Object.entries(buses))
    card("course-"+name,names[name],["VCC","GND",...pairs.map(p=>p[1])]);
  card("course-output","串口读数表 · 自供电",["RX","GND"]);
};
A.meterPlan=(u,v,evaluate)=>{
  const [label,lo,hi,step,start,unit,predict]=u.dial;
  const {bus,formula}=u.bench,key="course-"+bus,board="esp";
  const devices=[[board,78,85],[key,518,85,key],["course-output",518,335,"course-output"]];
  const edges=[["3V3","VCC"],["GND-R","GND"],...buses[bus]].map(([p,k])=>[board,p,key,k]);
  edges.push([board,"TX2","course-output","RX"],[board,"GND-R","course-output","GND"]);
  const binary=u.id==="button";
  const number=/^-?\d+(?:\.\d+)?/;
  const suffix=binary?"灯状态（亮 1，灭 0）":String(predict(v)).replace(number,"").trim();
  const meaning="LAB_IN 读取"+label+"（"+lo+" ～ "+hi+" "+unit+"），LAB_OUT 输出"+(suffix||"数值")+"。请用输入计算结果。验证时还会切换测试值。";
  const source=body=>"int main(void) {\n    double x = LAB_IN;\n    "+body+"\n    return 0;\n}";
  const starter=source("// "+meaning+"\n    // LAB_OUT = 在这里写表达式;");
  const reference=source("LAB_OUT = "+formula+";");
  const compile=source=>evaluate(source,v);
  const points=[...new Set([v,lo,hi,start,lo+Math.round((hi-lo)/step/3)*step].map(x=>+x.toPrecision(12)))];
  function at(source,x){
    const n=evaluate(source,x),expected=String(predict(x));
    if(binary)return {ok:n===x,reading:n===0||n===1?predict(n):String(n)};
    const raw=expected.match(number)[0],places=raw.split(".")[1]?.length||0;
    // Require an integer where the course defines a discrete output, e.g. an ADC code.
    const ok=places===0?Math.abs(n-Number(raw))<1e-8:Math.abs(n-Number(raw))<=0.5*10**(-places)+1e-9;
    return {ok,reading:ok?expected:expected.replace(number,String(+n.toPrecision(7)))};
  }
  function measure(source,x){
    const result=at(source,x);
    if(!result.ok)return {...result,detail:"与本课模型不符，检查公式、单位或取整方式"};
    for(const other of points){
      if(other===x)continue;
      let test;
      try{test=at(source,other)}catch(e){return {...result,ok:false,detail:"对照输入 "+other+" "+unit+"，"+e.message}}
      if(!test.ok)return {...result,ok:false,detail:"对照输入 "+other+" "+unit+" 时得到 "+test.reading+"，检查是否只写了固定答案"};
    }
    return {...result,detail:"程序通过多点校验"};
  }
  const signal="课程计算";
  const trainer={signal,goal:String(predict(v)),stimulus:[label,lo,hi,step,v,unit],run:n=>({reading:String(predict(n))})};
  return {board,devices,edges,starter,reference,meaning,compile,measure,trainer,key:false,input:key,
    instructions:"ESP32 接收虚拟量值并通过 TX2 输出。只检查端子连通和数值程序，不模拟通信时序、实际负载或制板工艺。课程 C 数值模式按双精度计算，支持 round、floor、ceil、fabs、sqrt、exp、exp2、log、tan、cos 和 LAB_PI。"};
};
})();
