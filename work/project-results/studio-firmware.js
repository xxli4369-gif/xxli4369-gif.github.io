// Build code from the connected nets. Pending lines never enter this module.
import {deviceAddress,inferController,softPorts} from "./studio-pin-planner.js";

const number=id=>({VP:36,VN:39,TX2:17,RX2:16,TX0:1,RX0:3}[id]??(/^D\d+$/.test(id)?Number(id.slice(1)):undefined));
const i2cDrivers={
  bme280:["Adafruit_BME280",["Temperature","Humidity","Pressure"]],
  bmp280:["Adafruit_BMP280",["Temperature","Pressure"]],
  sht31:["Adafruit_SHT31",["Temperature","Humidity"]],
  bh1750:["BH1750",["LightLevel"]],
  aht20:["AHTxx",["Temperature","Humidity"]],
  vl53l0x:["Adafruit_VL53L0X",["Range"]]
};
const hex=n=>"0x"+n.toString(16).toUpperCase();
const portId=t=>t?.id||"";
export function bindFirmware(api,c){
  const board=c.board,ctx=api.assistantEditorContext();
  const esp=board?.model.key==="esp"||!!board?.model.electrical?.cpu;
  const live=esp&&ctx&&["arduino","platformio"].includes(ctx.environment);
  const net=(p,id)=>{const t=c.get(p,id);return t&&c.net(t)};
  const gpio=(p,id)=>{
    const t=c.seen.get(net(p,id));
    if(t?.part===board?.id&&t)return number(c.pinName(t))
  };
  const base=id=>net(board,c.mark(board)+id);
  const voltage=base("3V3"),earth=base("GND-R");
  const powered=(p,v="VCC",g="GND")=>voltage&&earth&&voltage!==earth&&net(p,v)===voltage&&net(p,g)===earth;
  const peers=c.parts.filter(p=>p!==board&&!p.model.breadboard);
  let screen;
  const hints=[],lines=[],devices=[],outputs=[],unavailable=[],dhtPins=[],servoPins=[],adcPins=[],buses=[],uartPairs=[];
  const addresses=new Map(),problems=[];
  if(board)for(const p of peers){
    const names=c.pins(p);
    const mapped=[];
    for(const t of names){
      const pin=c.seen.get(c.net(t));
      if(pin?.part===board.id)mapped.push(t.id+"="+c.pinName(pin))
    }
    const addr=deviceAddress(p,api);
    if(mapped.length)hints.push(c.refs.get(p.id)+" "+p.label+" "+mapped.join(" ")+(addr!=null?" "+hex(addr):""));
    if(!esp)continue;
    const {key,io,signal,behavior}=p.model;
    const ref=c.refs.get(p.id);
    const add=(role,fields)=>devices.push({role,ref,label:p.label,key,...fields});
    const data=gpio(p,"DATA");
    const pwm=gpio(p,key==="servo"?"PWM 橙线":"PWM");
    if(pwm!=null&&(io==="servo"||key==="servo")){
      servoPins.push(pwm);
      const power=net(p,key==="servo"?"VCC 红线":"VCC");
      if(key!=="fs90r"&&pwm<34&&earth&&net(p,key==="servo"?"GND 棕线":"GND")===earth&&
        api.powerSources().some(s=>s.volts===5&&c.graph.net(s.id,s.positive)===power&&c.graph.net(s.id,s.negative)===earth))
        outputs.push({pin:pwm,ref,label:p.label,servo:true})
    }
    const tx=gpio(p,"TX")??gpio(p,"TXD"),rx=gpio(p,"RX")??gpio(p,"RXD");
    if(tx!=null&&rx!=null)uartPairs.push([tx,rx]);
    const sda=gpio(p,"SDA"),scl=gpio(p,"SCL");
    if(sda!=null&&scl!=null){
      buses.push([sda,scl]);
      if(key==="oled"&&powered(p)&&[60,61].includes(addr))screen={ref,addr};
      if(addr!=null){
        const id=[sda,scl,addr].join("/");
        if(addresses.has(id))problems.push(ref+" 与 "+addresses.get(id)+" 共用地址 "+hex(addr)+"，请先改地址或分总线");
        addresses.set(id,ref)
      }
    }
    if(["dht11","dht22","am2301"].includes(key)&&data!=null){
      dhtPins.push(data);
      if(powered(p,"VDD")&&data<34)add("dht",{pin:data,driver:key==="dht11"?"DHT11":key==="dht22"?"DHT22":"DHT21"});
      else unavailable.push(ref)
    }else if(i2cDrivers[key]&&sda!=null&&scl!=null&&powered(p)&&addr!=null){
      add("i2c",{sda,scl,addr})
    }else if(key==="button6"||io==="switch"){
      const id=key==="button6"?"A2":names.find(t=>gpio(p,t.id)!=null)?.id;
      const pin=id&&gpio(p,id);
      if(pin!=null&&pin<34&&names.some(t=>net(p,t.id)===earth))add("pullup",{pin});
      else unavailable.push(ref)
    }else if(key==="ldr"||key==="pir"||key==="line-sensor"){
      const light=key==="ldr",id=light?"端子 2":key==="pir"?"OUT":"DO";
      const pin=gpio(p,id);
      const ready=light?net(p,"端子 1")===voltage&&peers.some(r=>r.model.key==="resistor10k"&&
        c.pins(r).some(t=>c.net(t)===net(p,id))&&c.pins(r).some(t=>c.net(t)===earth)):powered(p);
      if(ready&&pin!=null)add(light?"analog":"digital",{pin});
      else unavailable.push(ref)
    }else if(signal||key==="pot10k"||behavior==="analog"||behavior==="digital"){
      const [v,g,s]=names.map(portId);
      const [_,a,d,pos,neg]=signal||[null,behavior==="digital"?null:key==="pot10k"?"SIG":s,behavior==="digital"?s:null,key==="pot10k"?"VCC":v,key==="pot10k"?"GND":g];
      const analog=a?gpio(p,a):null,digital=d?gpio(p,d):null;
      if(signal?.[5]===5){
        const divider=api.dividerNode?.(p,a,board.id,c.graph);
        const pad=divider&&gpio(api.parts.get(divider.id),divider.port);
        const supplied=api.powerSources().some(s=>s.volts===5&&c.graph(s.id,s.positive,p.id,pos)&&c.graph(s.id,s.negative,p.id,neg));
        if(pad!=null&&supplied&&net(p,neg)===earth){
          adcPins.push(pad);add("analog",{pin:pad});
          hints.push(ref+" "+a+" 经两个 10 kΩ 电阻分压接 D"+pad+"，理想满量程约 3102 / 4095");
        }else unavailable.push(ref);
        continue
      }
      if(analog!=null)adcPins.push(analog);
      if(!powered(p,pos,neg)){unavailable.push(ref);continue}
      if(analog!=null)add("analog",{pin:analog});
      else if(digital!=null)add("digital",{pin:digital});
      else unavailable.push(ref)
    }else if(io==="led"||["redled","white-led"].includes(key)){
      const pad=net(p,io==="led"?"A":"A 阳极");
      const cathode=net(p,io==="led"?"K":"K 阴极");
      for(const r of peers.filter(x=>x.model.key==="resistor220")){
        const ends=c.pins(r),a=ends.find(t=>c.net(t)===pad);
        if(!a||!pad||!earth||cathode!==earth||pad===earth||pad===voltage)continue;
        const other=ends.find(t=>t!==a),pin=other&&gpio(r,other.id);
        if(pin==null||pin>=34||c.desc.get(c.net(other)).some(t=>!t.board&&t.p!==r&&!t.p.model.breadboard))continue;
        outputs.push({pin,ref,label:p.label});
        hints.push(ref+" LED 经 "+c.refs.get(r.id)+" 限流接 D"+pin);break
      }
    }
  }
  if(board&&!esp){
    const map=inferController(board);
    if(map&&softPorts(board,c.pins(board)).length){
      const wires=hints.join(" ");
      if(!map.i2c.length&&wires.includes("SDA="))hints.unshift("SDA / SCL 仅确认 GPIO 连通，未验证硬件复用时请使用开漏软件 I²C 并说明上拉要求。");
      if(!map.spi.length&&wires.includes("MOSI="))hints.unshift("SPI 只确认 GPIO 连通，未验证复用时按 GPIO 软件时序实现。")
    }
  }
  if(hints.length)lines.push("由当前主控和连通网络解析的实接信号（含中转孔组和板载铜线）。严格按此编程，未接线的方案不能视作实接。",...hints);
  const bus=buses[0];
  if(buses.some(([a,b])=>a!==bus[0]||b!==bus[1]))problems.push("检测到多组 I²C，单条 Wire 总线不能同时驱动，请核对总线分配");
  function verify(source){
    if(!live)return "";
    const clean=source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"/g," ");
    const defs=new Map([...clean.matchAll(/(?:#\s*define\s+|\b(?:int|byte|uint8_t|auto)\s+)(\w+)\s*(?:=\s*)?(\d+)\b/g)].map(m=>[m[1],+m[2]]));
    const val=s=>/^\d+$/.test(s)?+s:defs.get(s);
    function check(label,pattern,options){
      if(!options.length)return;
      for(const m of clean.matchAll(pattern)){
        const pins=m.slice(1).map(val);
        if(pins.includes(undefined)||options.some(actual=>actual.every((n,i)=>pins[i]===n)))continue;
        return label+" 程序使用 GPIO "+pins.join("/")+"，实接 GPIO "+options.map(pair=>pair.join("/")).join(" 或 ")+"，请按实际连线修正。"
      }
    }
    const single=pins=>pins.map(n=>[n]);
    const adc=new Set(adcPins);
    for(const [n,t] of c.seen)if(t.part===board.id&&c.actual.has(n)){
      const value=number(c.pinName(t));
      if([0,2,4,12,13,14,15,25,26,27,32,33,34,35,36,39].includes(value))adc.add(value)
    }
    return check("I²C SDA/SCL",/\bWire\.begin\(\s*(\w+)\s*,\s*(\w+)\s*[,)]/g,buses)||
      check("串口 RX/TX",/\.begin\(\s*\w+\s*,\s*SERIAL_\w+\s*,\s*(\w+)\s*,\s*(\w+)\s*[,)]/g,uartPairs)||
      check("DHT 数据",/\bDHT\s+\w+\s*\(\s*(\w+)\s*,/g,single(dhtPins))||
      check("舵机 PWM",/\b\w+\.attach\(\s*(\w+)\s*[,)]/g,single(servoPins))||
      check("模拟输入",/\banalogRead\(\s*(\w+)\s*\)/g,single([...adc]))||
      (buses.length&&/\bWire\.begin\(\s*\)/.test(clean)&&!buses.some(([a,b])=>a===21&&b===22)?"Wire.begin() 默认 GPIO 21/22 与实接不符，请显式传入 "+bus.join(", "):"")
  }
  const fields=devices.flatMap((d,i)=>{
    const names=d.role==="i2c"?i2cDrivers[d.key][1]:d.role==="dht"?["Temperature","Humidity"]:[d.role];
    return names.map((name,j)=>({ref:d.ref,label:d.label,unit:({Temperature:"温度 °C",Humidity:"湿度 %",Pressure:"气压 Pa",LightLevel:"照度 lx",Range:"距离 mm",analog:"ADC 原始值",digital:"0 或 1",pullup:"0 或 1"})[name],
      variable:"reading"+i+(j?"_"+j:""),threshold:({Temperature:25,Humidity:60,Pressure:101325,Range:300,LightLevel:100,analog:2048})[name]??0.5}))
  });
  function sketch(index=-1,threshold=2048,below=false,output=0){
    const chosen=fields[index],actuator=outputs[output];
    if(!live||!devices.length||problems.length||chosen&&!actuator)return;
    const includes=new Set(),decl=[],setup=["Serial.begin(115200);"],loop=[];
    if(ctx.environment==="platformio")includes.add("Arduino.h");
    if(screen||devices.some(d=>d.role==="i2c")){
      includes.add("Wire.h");setup.push("Wire.begin("+bus[0]+", "+bus[1]+");")
    }
    if(screen){
      includes.add("Adafruit_GFX.h");includes.add("Adafruit_SSD1306.h");
      decl.push("Adafruit_SSD1306 screen(128, 64, &Wire, -1);");
      setup.push("screen.begin(SSD1306_SWITCHCAPVCC, "+hex(screen.addr)+");","screen.setTextColor(SSD1306_WHITE);","screen.setTextSize(1);");
      loop.push("screen.clearDisplay();","screen.setCursor(0, 0);")
    }
    let row=0;
    devices.forEach((dev,i)=>{
      const id="sensor"+i,varName="reading"+i;
      const read=(title,expr,variable=varName)=>{
        if(screen&&row++<8){
          const short=({Temperature:"C",Humidity:"RH%",Pressure:"Pa",LightLevel:"lx",Range:"mm"})[title]||"D"+dev.pin;
          loop.push('screen.print("'+dev.ref+" "+short+': ");')
        }
        loop.push("float "+variable+" = "+expr+";",'Serial.print("'+dev.ref+" "+title+': ");',"Serial.println("+variable+");");
        if(screen&&row<=8)loop.push("screen.println("+variable+");")
      };
      if(dev.role==="i2c"||dev.role==="dht"){
        const [driver,methods]=dev.role==="i2c"?i2cDrivers[dev.key]:["DHT",["Temperature","Humidity"]];
        includes.add(driver+".h");
        const ctor=dev.role==="dht"?"("+dev.pin+", "+dev.driver+")":driver==="AHTxx"?"("+hex(dev.addr)+", AHT2x_SENSOR)":driver==="BH1750"?"("+hex(dev.addr)+")":"";
        decl.push(driver+" "+id+ctor+";");
        const address=dev.role==="i2c"&&!ctor?hex(dev.addr):"";
        setup.push(id+".begin("+address+");");
        methods.forEach((method,j)=>read(method,id+".read"+method+"()",varName+(j?"_"+j:"")))
      }else{
        setup.push("pinMode("+dev.pin+", "+(dev.role==="pullup"?"INPUT_PULLUP":"INPUT")+");");
        read(dev.role+" GPIO "+dev.pin,(dev.role==="analog"?"analogRead":"digitalRead")+"("+dev.pin+")")
      }
    });
    if(screen)loop.push("screen.display();");
    if(chosen){
      if(actuator.servo){
        includes.add("ESP32Servo.h");decl.push("Servo arm;");setup.push("arm.attach("+actuator.pin+");")
      }else setup.push("pinMode("+actuator.pin+", OUTPUT);");
      const command=on=>actuator.servo?"  arm.write("+(on?90:0)+");":"  digitalWrite("+actuator.pin+", "+(on?"HIGH":"LOW")+");";
      loop.push("if ("+chosen.variable+(below?" < ":" > ")+threshold+") {",command(true),"} else {",command(false),"}")
    }
    loop.push("delay("+(devices.some(d=>d.role==="dht")?2000:500)+");");
    const fn=(name,body)=>"void "+name+"() {\n  "+body.join("\n  ")+"\n}";
    const content=[...[...includes].map(n=>"#include <"+n+">"),...decl,"",fn("setup",setup),"",fn("loop",loop),""].join("\n");
    const label=chosen?(actuator.servo?"传感器联动舵机":"传感器联动指示灯"):"多路采集自检";
    return {text:"按实接生成独立程序，串口 115200。采集 "+devices.map(d=>d.ref+" "+d.label).join("、")+"。"+(screen?screen.ref+" OLED 显示前 8 项。":"")+(chosen?"用 "+chosen.ref+" 的"+chosen.unit+"控制 "+actuator.ref+"。":"")+"其余器件不在此程序内。",code:{content,label}}
  }
  return {devices,fields,outputs,screen,live,lines,verify,sketch,problems,unavailable}
}
