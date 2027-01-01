import {namedIO,inferController,softPorts,inputPad,deviceAddress,noContacts,routeByRole,sourcePins,adcPinEdit} from "./studio-pin-planner.js";
import {bindFirmware} from "./studio-firmware.js";

// A route is a pair of live pin objects. No generated text is executed or treated as HTML.
const boards={
  esp:["3V3","GND-R","D21 D22","D18 D23 D19","TX2 RX2","D34 D35 D32 D33 VP VN","D27 D26 D25 D32 D33 D13 D14 D18 D19 D23 D4 D21 D22"],
  pico:["3V3","GND-3","GP4 GP5","GP18 GP19 GP16","GP0 GP1","GP26 GP27 GP28","GP15 GP14 GP13 GP12 GP11 GP10 GP9 GP8 GP7 GP6 GP3 GP2 GP20 GP21 GP22"],
  bluepill:["3V3","GND","PB7 PB6","PA5 PA7 PA6","PA9 PA10","PA0 PA1 PA2 PA3 PA4","PB12 PB13 PB14 PB15 PB8 PB9 PA8 PA4 PA3 PA2 PA1 PA0"],
  mega:["5V","GND","SDA SCL","D52 D51 D50","D18 D19","A0 A1 A2 A3 A4 A5","D22 D23 D24 D25 D26 D27 D28 D29 D30 D31 D32 D33"],
  nano:["5V","GND-14","A4 A5","D13 D11 D12","D1/TX D0/RX","A0 A1 A2 A3","D4 D5 D6 D7 D8 D9 D10 D3 D2"],
  espkit:["3V3","GND","GPIO21 GPIO22","GPIO18 GPIO23 GPIO19","GPIO17 GPIO16","GPIO34 GPIO35 GPIO32 GPIO33","GPIO27 GPIO26 GPIO25 GPIO32 GPIO33 GPIO13 GPIO14 GPIO18 GPIO19 GPIO23 GPIO4"],
  s3:["3V3","GND","GPIO8 GPIO9","GPIO12 GPIO11 GPIO13","GPIO17 GPIO18","GPIO4 GPIO5 GPIO6 GPIO7","GPIO15 GPIO16 GPIO17 GPIO18 GPIO21 GPIO10 GPIO14 GPIO4 GPIO5 GPIO6 GPIO7"],
  c3:["3V3","GND","GPIO4 GPIO5","GPIO6 GPIO7 GPIO3","GPIO21 GPIO20","GPIO0 GPIO1 GPIO3","GPIO10 GPIO6 GPIO7 GPIO3 GPIO0 GPIO1 GPIO4 GPIO5"],
  at89s52:["VCC","GND","P2.0 P2.1","","P3.1 P3.0","","P1.0 P1.1 P1.2 P1.3 P1.4 P2.2 P2.3 P2.4 P2.5 P2.6 P2.7"],
  uno:["5V","GND-1","SDA SCL","D13 D11 D12","D1/TX D0/RX","A0 A1 A2 A3","D4 D5 D6 D7 D8 D9 D10 D3 D2"]
};
const groupNames=["v","g","i2c","spi","uart","analog","digital"];
const banned=s=>/^(?:N\.?C\.?|DNC|RESERVED|保留|空脚)(?:[-_ ]?\d+)?$/i.test(s.trim());
const ground=s=>/^(?:GND(?:-.*)?|AGND|DGND|VSS|− 负极|GND 棕线)$/i.test(s);
const supply=s=>/^(?:VCC(?:-.*)?|VDD|VIN|VCC 红线|3V3|5V|3\.3V|\+ 正极|VMOT|VM|VBUS|V\+(?:-.*)?)$/i.test(s);
const bus=s=>/^(SDA|SCL|MOSI|MISO|SCK|SCLK)(?:-[LR])?$/.exec(s)?.[1]?.replace("SCLK","SCK");
const chipIO=s=>namedIO(s)||s.split("/").some(id=>/^GPIO\d+$/.test(id))||/^P[0-3]\.[0-7]$/.test(s)||/^(?:D\d+(?:\/.*)?|GPIO\d+|GP\d+|P[A-K]\d+|A\d+|VP|VN|TX\d*|RX\d*|SDA|SCL)$/i.test(s);
function keyOf(p){
  if(p.model.electrical?.cpu)return "esp";
  const {name,key}=p.model;
  if(/^Raspberry Pi Pico(?: 2)?(?: W| WH| H)?$/.test(name))return "pico";
  if(name==="Arduino Nano")return "nano";
  if(/^ESP32-S3-DevKitC/.test(name))return "s3";
  if(/^ESP32-C3-DevKit[CM]/.test(name))return "c3";
  if(/^ESP32-DevKit[CM]/.test(name))return "espkit";
  return key
}
const isBoard=p=>p.model.key==="atmega"||!!(boards[keyOf(p)]||p.model.controller);
const outputPin=s=>/^(?:TXD?\d*|ECHO|AOUT|DOUT|OUT|AO|DO|RO|INT|DT|DQ|DATA|SIG|MISO)$/i.test(s);
const excluded=(p,id)=>banned(id)&&!(id==="NC"&&["switch","relay"].includes(p.model.io));
const busRole=t=>bus(t.id)||(t.p.model.contacts.some(([s])=>s==="CS")&&({CLK:"SCK",SO:"MISO",DIN:"MOSI"})[t.id]);
const same=(a,b)=>a.length===b.length&&a.every((e,i)=>e===b[i]);
const unknown="未识别到可核对的接法，请确认引脚、电压和用途。";
function read(api){
  const parts=[...api.parts.values()],refs=new Map(parts.map((p,i)=>[p.id,"#"+(i+1)]));
  const get=(p,s)=>p&&api.pins.get(api.portKey(p.id,s));
  const name=p=>refs.get(p.id)+" "+p.label;
  const ref=t=>refs.get(t.part)+"."+t.id;
  const label=t=>name(api.parts.get(t.part))+" · "+t.id;
  const pins=p=>p.model.contacts.map(([s])=>get(p,s)).filter(t=>t&&!excluded(p,t.id));
  const lookup=new Map(),graph=api.circuitGraph(api.course?.()?.mode==="circuit");
  const net=t=>graph.net(t.part,t.id)||t.key;
  const actual=new Set(api.wires.flatMap(w=>w.map(net)));
  const board=api.parts.get(api.target())||parts.find(isBoard);
  const mark=p=>p?.model.electrical?.cpu?p.model.electrical.cpu.ref+".":"";
  const pinName=t=>t.id.replace(mark(api.parts.get(t.part)),"");
  const desc=new Map(),seen=new Map();
  for(const p of parts){
    for(const t of pins(p)){
      lookup.set(ref(t),t);
      const n=net(t),s=pinName(t);
      if(!desc.has(n))desc.set(n,[]);
      const record={pin:t,id:s,p,board:isBoard(p)};
      desc.get(n).push(record);
      if(isBoard(p)&&chipIO(s))seen.set(n,t)
    }
  }
  const parse=line=>{
    const m=String(line).trim().replace(/^[•*\-\d.、)\s]+(?=#)/,"").replace(/[。；;]$/,"").match(/^(#\d+\..+?)\s*(?:→|->|↔|<->|=>|接到|连接到)\s*(#\d+\..+?)$/);
    if(!m)return;
    const a=lookup.get(m[1].trim()),b=lookup.get(m[2].trim());
    if(a&&b)return [a,b]
  };
  // Local commands may use names. Model responses must use exact, numbered pin references.
  const resolve=raw=>{
    const clean=s=>s.toUpperCase().replace(/[\s·.。:：的]/g,"");
    const value=clean(raw);
    const hits=[];
    for(const p of parts)for(const t of pins(p)){
      const ids=[t.id,...t.id.split("/").filter(s=>/^GPIO\d+$/.test(s))];
      if(isBoard(p)&&/^D\d+$/.test(t.id))ids.push(t.id.replace("D","GPIO"));
      for(const id of ids){
        const suffix=clean(id);
        if(!value.endsWith(suffix))continue;
        const part=value.slice(0,-suffix.length);
        if(!part||part===refs.get(p.id)||part===clean(p.model.key)||part.length>=3&&clean(p.label).includes(part))hits.push(t)
      }
    }
    if(new Set(hits).size===1)return hits[0]
  };
  function commands(text){
    const pairs=[];let skipped=0;
    for(const s of text.split(/[，,；;\n]/)){
      const match=s.trim().replace(/^(?:请|帮我|小芯|把|将|给我|自动|连接|\s)+/,"").match(/^(.+?)\s*(?:→|->|↔|<->|=>|接到|连接到|连到|连接|接)\s*(.+?)\s*$/);
      if(!match||!/[A-Za-z]/.test(match[1])||!/[A-Za-z]/.test(match[2]))continue;
      const a=resolve(match[1]),b=resolve(match[2]);
      if(a&&b)pairs.push([a,b]);else if(a||b||/#\d+\./.test(s))skipped++
    }
    return {pairs,skipped}
  }
  return {parts,board,refs,pins,get,net,name,ref,label,desc,seen,actual,graph,pinName,parse,mark,commands}
}
// Check complete proposed nets (including breadboards and PCB bridges), without touching the canvas.
function validate(api,c,rows,lesson=null){
  const groups=new Map(c.desc),parent=new Map(),added=[],blocked=[];
  const find=n=>{while(parent.has(n))n=parent.get(n);return n};
  const supplyNets=api.powerSources();
  const voltages=new Map();
  for(const {id,positive,negative,volts} of supplyNets){
    for(const [pin,v] of [[positive,volts],[negative,0]]){
      const n=c.graph.net(id,pin);
      if(n){if(!voltages.has(n))voltages.set(n,new Set());voltages.get(n).add(v)}
    }
  }
  // Passive models also label fixed-voltage rails even if they are not simulated power sources.
  for(const [net,list] of c.desc){
    for(const {id} of list){
      const v=/^(3V3|3\.3V)(?:-\d+)?$/.test(id)?3.3:/^5V(?:-\d+)?$/.test(id)?5:null;
      if(v===null)continue;
      if(!voltages.has(net))voltages.set(net,new Set());
      voltages.get(net).add(v)
    }
  }
  function conflict(list,values){
    const g=list.some(t=>ground(t.id)||t.p.model.signal?.[4]===t.id)||values.has(0);
    const v=list.some(t=>supply(t.id)||t.p.model.signal?.[3]===t.id)||[...values].some(v=>v>0);
    if(g&&v||values.size>1)return "电源短接或电压冲突";
    const io=list.filter(t=>t.board&&chipIO(t.id));
    const devices=list.filter(t=>!t.board&&!t.p.model.breadboard&&!t.p.model.pcb);
    if(io.length&&devices.length&&io.some(t=>t.p.model.pcb?.sch?.wires.some(w=>w.includes(t.pin.id))))
      return "该 GPIO 已连接板载电路，请核对 PCB 原理图";
    if(io.length&&devices.some(t=>/^(?:OUT[1-4]|1A|1B|2A|2B)$/.test(t.id)&&/^(?:l298n|uln2003|a4988)$/.test(t.p.model.key)))return "电机驱动输出不能直接连接 GPIO";
    if(io.some(t=>!["uno","mega","nano","at89s52"].includes(keyOf(t.p)))&&devices.some(t=>t.p.model.signal?.[5]>3.3&&t.p.model.signal.slice(1,3).includes(t.id)))return "5 V 传感器输出需要分压或电平转换";
    if(io.length&&(g||v))return "不能把 GPIO 直接接到电源或地";
    if(api.classicAdc&&devices.some(t=>t.id===api.analogPad(t.p.model))){
      for(const t of io)if(keyOf(t.p)==="esp"){
        const n=api.classicGpio(t.id);
        if(n!=null&&!api.classicAdc.has(n))return "GPIO "+n+" 不支持 ADC，请改用空闲的 ADC1 引脚";
      }
    }
    if(io.length>1&&io.some(t=>t.p===io[0].p&&t.id!==io[0].id))return "同一主控的多个 GPIO 被并接";
    // The AT89S52 lab deliberately sinks LED current through P1.0. Only allow
    // this exact pair in the verified 2.2 kΩ classroom circuit, never free mode.
    const sink=io.length===1&&keyOf(io[0].p)==="at89s52"&&io[0].id==="P1.0"&&
      devices.length===1&&devices[0].p.model.key==="redled"&&devices[0].id==="K 阴极"&&
      lesson?.pairs.some(pair=>pair.includes(io[0].pin)&&pair.includes(devices[0].pin));
    if(!sink&&io.length&&devices.some(t=>/^(?:M[12] |A[+-]$|B[+-]$|A 阳极|K 阴极)/.test(t.id)||t.p.model.io==="led"||t.id==="ECHO"&&!io.every(x=>["uno","mega","nano","at89s52"].includes(keyOf(x.p)))))
      return "检查驱动、限流或电平转换，不能直接接 GPIO";
    const signals=devices.map(busRole).filter(Boolean);
    if(signals.length&&devices.some(t=>!busRole(t)))return "总线不能和其他用途的信号共用一脚";
    if(new Set(signals).size>1)return "不同总线信号不可并接";
    if((g||v)&&devices.some(t=>bus(t.id)||outputPin(t.id)))return "数据线或输出与电源冲突";
    if(io.length&&devices.length>1&&!signals.length&&devices.filter(t=>outputPin(t.id)||t.p.model.signal?.slice(1,3).includes(t.id)).length>1)
      return "多个信号源共用同一引脚";
    if(io.some(t=>keyOf(t.p)==="esp"&&/^(D3[45]|VP|VN)$/.test(t.id)||keyOf(t.p)==="espkit"&&/GPIO3[4-9]\b/.test(t.id))&&devices.some(t=>!(/^(AO|AOUT|OUT|SIG|DO|ECHO|TX|TXD|INT|MISO)$/.test(t.id)||t.p.model.signal?.slice(1,3).includes(t.id)||["resistor10k","ldr"].includes(t.p.model.key)||lesson&&!lesson.issue&&api.course?.()?.mode==="circuit"&&["resistor","carbon","header2","ceramic","resistor220","lm358"].includes(t.p.model.key)||t.p.model.behavior==="analog")))
      return "ESP32 该脚仅可输入";
    for(const t of list){
      const s=t.id;
      const spec=globalThis.deviceSpecs?.[t.p.model.key];
      if(/^(?:VCC|VDD|3V3|5V)$/.test(s)&&spec&&[...values].some(v=>v>0&&(v<spec.vmin||v>spec.vmax)))return "供电超出该型号参数范围";
      const need=s==="3V3"||s==="3.3V"?3.3:s==="5V"||s==="VCC 红线"?5:t.p.model.signal?.[3]===s?t.p.model.signal[5]:0;
      if(/^(VDD|VCC)$/.test(s)&&["oled","bme280","vl53l0x","aht20","bh1750","rc522","pn532"].includes(t.p.model.key)&&[...values].some(n=>n>3.3))
        return "该模块未确认支持 5 V，请核对板型与电平转换";
      if(need&&values.size&&!values.has(need))return "供电电压与标注不符";
      if(/^(VCC|VDD|3V3|5V|VCC 红线)$/.test(s)&&[...values].some(n=>n>5))return "高压不能直接接逻辑电源";
      if(t.p.model.key==="relay1"&&s==="VCC"&&values.size&&!values.has(5))return "继电器需要独立 5 V 供电";
    }
  }
  for(const row of rows){
    const [a,b]=row.pair;
    if(!a||!b||a===b||[a,b].some(t=>api.pins.get(t.key)!==t||excluded(api.parts.get(t.part),t.id))||
      (a.part===b.part&&!api.parts.get(a.part).model.breadboard)){
      blocked.push({...row,reason:"端点无效或不允许同器件短接"});continue
    }
    const x=find(c.net(a)),y=find(c.net(b));
    if(x===y)continue;
    const list=[...groups.get(x),...groups.get(y)],values=new Set([...(voltages.get(x)||[]),...(voltages.get(y)||[])]);
    const reason=conflict(list,values);
    if(reason){blocked.push({...row,reason});continue}
    parent.set(y,x);groups.set(x,list);voltages.set(x,values);added.push(row)
  }
  return {added,blocked}
}

function propose(api,c,goal=""){
  const lesson=api.lessonWiring?.();
  if(lesson){
    const rows=lesson.pairs.map(pair=>({pair,why:"实验手册 · "+lesson.title}));
    const requirements=new Map(lesson.pairs.flat().map(t=>[t.key,t]));
    return {rows,requirements,notes:lesson.issue?[lesson.issue]:[],lesson}
  }
  const {board,parts,get,net,pins,actual,seen,name}=c;
  const notes=new Set(),rows=[],requirements=new Map(),addressed=new Map(),used=new Set(),processed=new Set();
  const note=(p,s)=>notes.add(name(p)+" · "+s);
  const need=t=>{if(t)requirements.set(t.key,t)};
  // Reserve GPIOs already in use by components on a user-built board.
  if(board?.model.electrical?.cpu){
    const active=new Set(board.model.pcb.sch.wires.flat());
    for(const t of pins(board))if(active.has(t.id)&&chipIO(c.pinName(t)))used.add(net(t))
  }
  const software=new Set();
  const occupied=t=>actual.has(net(t))||used.has(net(t));
  const pair=(a,b,why)=>{
    if(!a||!b)return;
    need(a);need(b);
    if(net(a)===net(b))return;
    used.add(net(a));used.add(net(b));
    const review=software.has(a)||software.has(b);
    rows.push({pair:[a,b],why:review?"软件总线候选 · 先核对引脚能力":why,review})
  };
  const boardPin=s=>get(board,c.mark(board)+s)||(/^GPIO\d+$/.test(s)?pins(board).find(t=>t.id.split("/").includes(s)):undefined);
  const known=board&&boards[keyOf(board)],profile=known||inferController(board),map={};
  if(profile)groupNames.forEach((n,i)=>map[n]=(known?known[i].split(" ").filter(Boolean):profile[n]).map(boardPin).filter(Boolean));
  if(board&&!known)note(board,profile?"按端子推断信号，须核对复用、启动脚、电源、时钟和封装。裸芯片的 VDD 不是供电输出。":"未识别到通用端口，按手册确认接口或使用在线规划");
  const five=profile&&["5V","VCC"].includes(profile[0]);
  const g=map.g?.[0];
  let v=map.v?.[0];
  const candidates=parts.filter(p=>p!==board&&!isBoard(p)&&!p.model.breadboard);
  const spare=(k,p)=>candidates.find(t=>t!==p&&t.model.key===k&&!processed.has(t.id)&&!pins(t).some(occupied));
  const rail=(p,pad,base)=>{
    const t=get(p,pad);if(!t)return;
    need(t);
    if(!base)return note(p,pad+" 缺少已确认的供电端");
    if(actual.has(net(t))&&net(t)!==net(base)){
      // A jumper to an otherwise floating breadboard strip still needs a supply.
      const peers=c.desc.get(net(t)).filter(x=>x.p!==p&&!x.p.model.breadboard);
      if(peers.length)return note(p,pad+" 已接其他网络，需核对供电和共地")
    }
    pair(base,t,"供电与共地")
  };
  if(!known&&board&&!v&&g){
    const external=candidates.find(p=>p.model.key==="dc33");
    if(external){
      v=get(external,"+ 正极");
      pair(g,get(external,"− 负极"),"外接 3.3 V 共地");
      note(board,"外接 3.3 V 仅用于外设。请按芯片手册补齐主控各供电域、地、复位和去耦")
    }else note(board,"可添加 3.3 V 直流电源为兼容外设供电，另行核对主控供电")
  }
  const usb=candidates.find(p=>p.model.key==="usb5v");
  const ground5=()=>{if(usb)pair(g,get(usb,"GND"),"外部 5 V 共地")};
  const signal=(p,s,preferred,kind="digital",shared=false,divider=false)=>{
    const pin=get(p,s);if(!pin)return;
    need(pin);
    const linked=seen.get(net(pin));
    if(linked){
      if(preferred&&preferred!==linked&&shared)note(p,s+" 已接其他引脚，检查总线与程序");
      used.add(net(linked));return
    }
    if(!divider&&actual.has(net(pin))&&c.desc.get(net(pin)).some(t=>t.p!==p&&!t.p.model.breadboard)){
      note(p,s+" 已接中间网络，保留原线，请核对");return
    }
    const target=shared?preferred:[preferred,...(map[kind]||[])].find(t=>t&&!occupied(t));
    if(!target)return note(p,s+" 没有可用的兼容引脚");
    pair(target,pin,shared?"共享总线":kind==="analog"?"模拟输入":"独立信号")
  };
  const keys=parts.map(p=>p.model.key).sort();
  const preset=api.preset(),base=api.planFromCanvas();
  const exact=[preset,base].find(plan=>plan?.wires?.length&&same(plan.devices.map(d=>d[0]).sort(),keys));
  function recipe(plan,partial=false){
    const slots=api.planOnCanvas(plan);
    if(!partial&&[...slots.values()].some(p=>!p))return;
    if(slots.has("esp")&&slots.get("esp")!==board)return;
    for(const [a,x,b,y] of plan.wires){
      const left=slots.get(a),right=slots.get(b);
      if(!left||!right)continue;
      const l=get(left,x),r=get(right,y);
      if(!l||!r)continue;
      if(left===board&&chipIO(x)){
        const live=seen.get(net(r));
        if(live&&live!==l){need(r);continue}
        if(!bus(y)&&occupied(l)&&net(l)!==net(r)){need(r);note(right,y+" 的参考引脚 "+x+" 已占用");continue}
      }
      pair(l,r,"现有项目参考接法")
    }
    for(const p of slots.values())if(p&&p!==board)processed.add(p.id)
  }
  const overrides=/常闭|开关量|数字量|数字输出|\bDO\b/i.test(goal)||board?.model.key==="esp"&&/\b(?:Wire\.begin\s*\(|DHT\s+\w+\s*\()/.test(api.editor.value);
  const unsafeLevel=candidates.some(p=>p.model.signal?.[5]>3.3)&&!five;
  if(exact&&!overrides&&!unsafeLevel)recipe(api.followCanvasPins(exact));
  else if(board?.model.key==="esp"){
    for(const plan of api.driverPlans()){
      recipe(plan,true);
      for(const [key] of plan.devices)if(!keys.includes(key)&&key!=="esp"&&api.models.has(key))
        notes.add("参考接法还需要 "+api.models.get(key).name+"，请按项目需要核对。")
    }
  }
  if(profile){

    if(keyOf(board)==="at89s52"){
      note(board,"裸芯片需另接 5 V、EA、时钟、复位和去耦。I²C 须软件模拟，核对上拉和电平。");
      if(usb){ground5();rail(board,"VCC",get(usb,"5V"));rail(board,"EA",get(usb,"5V"))}
    }
    const buses=new Map();
    const routeBus=(p,s,target,k=bus(s))=>{
      const pin=get(p,s);
      if(!pin)return;
      const existing=seen.get(net(pin));
      if(existing?.part===board){
        if(buses.has(k)&&buses.get(k)!==existing)note(p,s+" 已分配到另一组引脚，请核对总线");
        else buses.set(k,existing)
      }
      if(!target)return;
      const pick=buses.get(k)||target;
      if(!pick||occupied(pick)&&net(pin)!==net(pick)&&!buses.has(k)&&!c.desc.get(net(pick)).some(t=>bus(t.id)===k)){
        need(pin);note(p,s+" 默认引脚已被占用");return
      }
      buses.set(k,pick);signal(p,s,pick,"digital",true)
    };
    for(const p of candidates)for(const t of pins(p))if(bus(t.id))routeBus(p,t.id);
    if(!known){
      const wanted=/软件\s*I[²2]C|模拟\s*I[²2]C|softwire/i.test(goal);
      const reserved=new Set([...map.spi,...map.uart,...map.i2c]);
      const free=softPorts(board,map.digital).filter(t=>!occupied(t)&&!reserved.has(t));
      const planSoftware=(kind,ports,title)=>{
        if(map[kind].length||!candidates.some(p=>ports.slice(0,2).every(id=>get(p,id))))return;
        const missing=ports.filter(s=>!buses.has(s));
        if(free.length<missing.length)return;
        map[kind]=ports.map(s=>buses.get(s)||free.shift());
        for(const t of map[kind])software.add(t);
        note(board,title+" 使用普通 GPIO 模拟时序，未验证硬件复用。请核对板级占用与电平，I²C 还需开漏和上拉。")
      };
      if(!/仅硬件|只用硬件/.test(goal)){
        planSoftware("i2c",["SDA","SCL"],"软件 I²C");
        planSoftware("spi",["SCK","MOSI","MISO"],"软件 SPI")
      }
      if(wanted&&!map.i2c.length)note(board,"未找到可核对的软件 I²C 端口，请指定两只可用 GPIO")
    }
    if(keyOf(board)==="esp"){
      // Read numeric pin declarations locally. No source is sent by this planner.
      const {clean:src,val}=sourcePins(api.editor.value);
      const m=src.match(/\bWire\.begin\(\s*(\w+)\s*,\s*(\w+)\s*\)/);
      if(m)for(let i=0;i<2;i++){
        const t=boardPin("D"+val(m[i+1]));
        if(t&&/^D\d+$/.test(c.pinName(t))&&+c.pinName(t).slice(1)<34)map.i2c[i]=t
      }
      const dht=src.match(/\bDHT\s+\w+\s*\(\s*(\w+)/)?.[1];
      if(dht)map.dht=boardPin("D"+val(dht))
    }
    const has=(p,s)=>!!get(p,s);
    const logic=(p,t="VCC")=>{
      rail(p,"GND",g);
      if(five)note(p,"请核对 5 V 逻辑与模块电压，必要时加电平转换");
      else rail(p,t,v)
    };
    for(const p of candidates){
      const i2c=has(p,"SDA")&&has(p,"SCL");
      if(i2c){
        const address=deviceAddress(p,api);
        const tag=address==null?p.model.key:"地址 "+Number(address);
        if(addressed.has(tag))note(p,"与 "+name(addressed.get(tag))+" 可能存在 I²C 地址冲突，检查地址或使用多路复用器");
        addressed.set(tag,p)
      }
      if(processed.has(p.id))continue;
      if(i2c){
        if(!five||p.model.key==="oled"){
          if(!map.i2c[0]||!map.i2c[1])note(p,"需核对主控的 SDA / SCL 复用映射");
          routeBus(p,"SDA",map.i2c[0]);routeBus(p,"SCL",map.i2c[1])
        }
        logic(p,has(p,"VCC")?"VCC":has(p,"3V3")?"3V3":"VDD");
        if(has(p,"INT")&&/中断|INT\b/i.test(goal))signal(p,"INT");
        processed.add(p.id)
      }else if(has(p,"MOSI")&&(has(p,"SCK")||has(p,"SCLK"))&&!five){
        routeBus(p,has(p,"SCK")?"SCK":"SCLK",map.spi[0]);routeBus(p,"MOSI",map.spi[1]);routeBus(p,"MISO",map.spi[2]);
        for(const s of ["CS","DC","RST","BUSY","IRQ"])signal(p,s);
        if(/^(st7735|st7789|st7796|ili9341|ili9488|tft28|rc522)$/.test(p.model.key))rail(p,"VCC",v);
        rail(p,"GND",g);note(p,"请核对 SPI 模式、供电、片选及背光限流");processed.add(p.id)
      }
    }
    for(const p of candidates){
      if(processed.has(p.id))continue;
      const k=p.model.key;
      if(!p.model.signal&&routeByRole(p,{signal,rail,v,g,usb,ground5,has,get,note,routeBus,map,five,goal}))continue;
      if(k==="ldr"){
        const divider=get(p,"端子 2");
        const r=candidates.find(m=>m.model.key==="resistor10k"&&pins(m).some(t=>net(t)===net(divider)))||spare("resistor10k",p);
        if(!r){note(p,"请添加 10 kΩ 电阻组成分压器");continue}
        const [a,b]=pins(r),reverse=net(b)===net(divider);
        rail(p,"端子 1",v);signal(p,"端子 2",null,"analog");
        pair(divider,reverse?b:a,"光敏电阻分压");rail(r,(reverse?a:b).id,g);processed.add(r.id)
      }else if(["ir-receiver","pir","mic-max4466"].includes(k)&&!five){
        rail(p,"GND",g);rail(p,k==="ir-receiver"?"VS":"VCC",v);
        signal(p,"OUT",null,k==="mic-max4466"?"analog":"digital")
      }else if(k==="uln2003"||k==="l298n"){
        const step=k==="uln2003";
        const link=(key,output)=>candidates.find(m=>m.model.key===key&&!processed.has(m.id)&&pins(m).some(t=>net(t)===net(get(p,output))))||spare(key,p);
        const attach=(m,s,t)=>{
          const a=get(p,s),b=get(m,t);
          if(!a||!b||net(a)===net(b))return;
          if(occupied(a)||occupied(b))return note(p,s+" 已有其他连接，请核对绕组");
          pair(a,b,"驱动输出")
        };
        if(usb){ground5();rail(p,step?"VCC":"5V",get(usb,"5V"));rail(p,"GND",get(usb,"GND"))}
        else note(p,"请确认外接 5 V 逻辑电源和共地，核对负载电流");
        if(step){
          const m=link("byj48","OUT1");
          if(!m){note(p,"未找到空闲的 28BYJ-48，请核对电机");continue}
          for(let i=1;i<=4;i++){signal(p,"IN"+i);attach(m,"OUT"+i,"IN"+i)}
          attach(m,"COM","COM");processed.add(m.id);
          note(p,"请确认 28BYJ-48 为 5 V 版本并核对相序")
        }else{
          const battery=candidates.find(t=>t.model.key==="aa4");
          if(battery){rail(p,"VM",get(battery,"+ 正极"));pair(g,get(battery,"− 负极"),"电机电源共地")}
          else note(p,"请核对 VM 电机电源，可用 4×AA 电池盒并共地");
          note(p,"按外接 5 V 逻辑供电接线，检查稳压和使能跳帽、驱动压降及电机额定电流");
          for(const i of [1,3]){
            const m=link("tt","OUT"+i);
            if(!m){if(i===1)note(p,"请添加直流电机或指定负载");continue}
            for(const s of [i===1?"ENA":"ENB","IN"+i,"IN"+(i+1)])signal(p,s);
            attach(m,"OUT"+i,"M1 红线");attach(m,"OUT"+(i+1),"M2 黑线");processed.add(m.id)
          }
        }
      }else if(k==="servo"){
        signal(p,"PWM 橙线",boardPin("D18"));
        if(usb){ground5();rail(p,"VCC 红线",get(usb,"5V"));rail(p,"GND 棕线",get(usb,"GND"))}
        else note(p,"需添加 USB 5 V 供电板并共地，核对舵机峰值电流");
      }else if(["dht11","dht22","am2301","ds18b20"].includes(k)){
        const data=k==="ds18b20"?"DQ":"DATA";
        rail(p,"VDD",v);rail(p,"GND",g);signal(p,data,map.dht||boardPin("D27"));
        note(p,"裸传感器需按数据手册为 "+data+" 配置上拉，核对模块是否已集成")
      }else if(k==="button6"){
        signal(p,"A2",boardPin("D27"));rail(p,"B2",g);note(p,"按键使用 INPUT_PULLUP，按下读低电平")
      }else if(k==="pot10k"){
        rail(p,"VCC",v);rail(p,"GND",g);signal(p,"SIG",null,"analog")
      }else if(k==="tm1637"||k==="ky040"){
        rail(p,k==="ky040"?"+":"VCC",v);rail(p,"GND",g);
        for(const s of ["CLK","DIO","DT","SW"])signal(p,s)
      }else if(k==="ps1240"){
        rail(p,"端子 2",g);signal(p,"端子 1",boardPin("D18"))
      }else if(["redled","white-led","ir-led"].includes(k)||p.model.io==="led"){
        const a=get(p,p.model.io==="led"?"A":"A 阳极");
        rail(p,p.model.io==="led"?"K":"K 阴极",g);
        const r=a&&candidates.find(t=>/^resistor/.test(t.model.key)&&pins(t).some(pin=>net(pin)===net(a)))||spare("resistor220",p);
        if(!a||!r||actual.has(net(a))&&!pins(r).some(t=>net(t)===net(a))){note(p,"请确认串联限流电阻，可添加 220 Ω 电阻");continue}
        const [one,two]=pins(r);
        const reverse=net(a)===net(one);
        pair(reverse?one:two,a,"串联限流电阻");
        signal(r,(reverse?two:one).id,boardPin("D18"));processed.add(r.id)
      }else if(p.model.signal){
        const [,,,pos,neg,volts]=p.model.signal;
        rail(p,neg,g);
        if(volts===5&&!five&&p.model.signal[1]&&keyOf(board)==="esp"&&inputPad(p,goal).kind==="analog"){
          const ao=p.model.signal[1],out=get(p,ao);
          const existing=api.dividerNode?.(p,ao,board.id,c.graph);
          if(usb){ground5();rail(p,pos,get(usb,"5V"))}
          else note(p,"请添加 USB 5 V 供电板并确认供电能力");
          if(existing){
            signal(api.parts.get(existing.id),existing.port,null,"analog",false,true);
            continue
          }
          const resistors=candidates.filter(t=>t.model.key==="resistor10k"&&!pins(t).some(occupied)&&!processed.has(t.id));
          if(!out||occupied(out)||resistors.length<2){
            note(p, out&&occupied(out)?"已有输出连线，未确认有效分压，请检查上、下两臂":"添加两只 10 kΩ 电阻可自动组成 1:1 分压，禁止将 5 V 输出直连 GPIO");
            continue
          }
          const [upper,lower]=resistors,[a,b]=pins(upper),[x,y]=pins(lower);
          pair(out,a,"分压上臂");pair(b,x,"分压中点");rail(lower,y.id,g);signal(upper,b.id,null,"analog");
          processed.add(upper.id);processed.add(lower.id);
          note(p,"按理想 1:1 分压计算，5 V 满量程对应 2.5 V。实机核对输出阻抗和 ADC 校准");
          continue
        }
        if(volts>3.3&&!five||five&&volts===3.3){
          note(p,"需要核对 "+volts+" V 供电与信号电平，暂不直连");continue
        }
        const input=inputPad(p,goal);
        rail(p,pos,v);signal(p,input.name,null,input.kind)
      }else if((has(p,"TX")&&has(p,"RX")||has(p,"TXD")&&has(p,"RXD"))&&!five){
        const [tx,rx]=map.uart;
        for(const [t,s] of [[tx,has(p,"RX")?"RX":"RXD"],[rx,has(p,"TX")?"TX":"TXD"]]){
          if(t&&(!occupied(t)||net(t)===net(get(p,s))))pair(t,get(p,s),"串口交叉接线");
          else note(p,"串口被占用或已改接，请核对 TX / RX")
        }
        rail(p,"GND",g);
        if(p.model.io==="gps"||["gps","hm10","hc12","lora","zigbee"].includes(k))rail(p,"VCC",v);
        if(k==="lora"){rail(p,"M0",g);rail(p,"M1",g)}
        if(k==="hc05"||k==="hc06"){
          if(usb){ground5();rail(p,"VCC",get(usb,"5V"))}
          note(p,"仅带稳压的 5 V 底板可接 USB 电源，裸模块请核对 3.3 V 供电")
        }
        note(p,"核对模块供电和串口逻辑电平")
      }
    }
  }
  // Honor a single unambiguous ADC assignment in either a request or a
  // sketch. Never assume the order of two different sensors or rewire a net.
  if(board?.model.key==="esp"&&api.analogPad&&api.classicAdc){
    const pads=candidates.flatMap(p=>{
      const id=api.analogPad(p.model);
      if(!id||p.model.signal?.[5]>3.3||p.model.signal&&inputPad(p,goal).kind!=="analog")return [];
      const t=get(p,id);
      return t?[t]:[];
    });
    if(pads.length===1){
      const pad=pads[0],part=api.parts.get(pad.part);
      const names=[...goal.matchAll(/(?:^|[^A-Za-z0-9_])(?:GPIO\s*|D)(\d{1,2})(?!\d)|(?:^|\D)(\d{1,2})\s*号(?:引)?脚/gi)];
      const direct=names.length===1&&/(?:读取|采集|采样|模拟量|ADC|analogRead)/i.test(goal)&&
        (candidates.length===1||/(?:模拟量|ADC|analogRead|AOUT|电位器|土壤|水位)/i.test(goal))&&
        !/(?:别用|不用|不要|不能|避免|除外|不接|更换|改掉|换掉|不使用|引脚冲突|SDA|SCL|PWM|舵机|电机|LED|串口引脚|数字量)/i.test(goal);
      const gpio=direct?Number(names[0][1]||names[0][2]):sourcePins(api.editor.value).adc;
      if(gpio!=null){
        const requested=pins(board).find(t=>api.classicGpio(t.id)===gpio);
        const reason=(direct?"需求":"原程序")+"指定 GPIO "+gpio;
        const row=rows.find(r=>r.pair.includes(pad)&&r.pair.some(t=>t.part===board.id));
        const current=seen.get(net(pad));
        if(current&&current!==requested)note(part,reason+"，保留已有 "+c.ref(current)+"，请核对代码。");
        else if(row){
          const index=row.pair.findIndex(t=>t.part===board.id);
          if(!requested||!api.classicAdc.has(gpio)||requested!==row.pair[index]&&occupied(requested)){
            const why=!requested?"本板未引出该引脚":!api.classicAdc.has(gpio)?"此脚不支持 ADC":"该引脚已占用";
            row.why=reason+"，"+why+"。请核对备选引脚后勾选。";
            row.confirm=true;
            note(part,row.why);
          }else{
            requirements.delete(row.pair[index].key);
            row.pair[index]=requested;need(requested);
            row.why=reason+(gpio<32?" · ADC2 与 Wi-Fi 可能冲突":"");
          }
        }
      }
    }
  }
  const result=validate(api,c,rows);
  for(const {pair:[a,b],reason} of result.blocked)notes.add(c.ref(a)+" → "+c.ref(b)+" · "+reason);
  return {rows:result.added,notes:[...notes],requirements}
}

export function routing(api,ui,host,log){
  const q=s=>host.querySelector(s),out=q("[data-answer-box]"),{say,box}=ui;
  const tag=(name,text,cls="")=>{const el=document.createElement(name);el.textContent=text;el.className=cls;return el};
  const snapshot=()=>JSON.stringify([api.target(),api.editor.value,api.wireSignature(),api.assistantEditorContext()?.identity]);
  let session=0;
  const firmware=()=>bindFirmware(api,read(api));
  const info=(goal="")=>{
    const c=read(api),r=propose(api,c,goal);
    const open=c.parts.filter(p=>p.model.contacts.length&&!c.pins(p).some(t=>c.actual.has(c.net(t))));
    const faults=api.espInputAudit?.(c.board,c.graph).issues||[];
    return {notes:[...faults.map(issue=>issue.text),...r.notes,...c.parts.filter(p=>!p.model.contacts.length).map(p=>c.name(p)+" · "+noContacts(p))],lines:r.rows.map(({pair:[a,b]})=>c.ref(a)+" → "+c.ref(b)),
      connections:r.rows.map(({pair:[a,b]})=>({state:"待接",text:c.label(a)+" → "+c.label(b)})),
      isolated:open.map(c.name)}
  };
  function show(text="",remote=[],feedback="",requestPlan=false){
    const id=++session,before=snapshot(),c=read(api),r=propose(api,c,text);
    ui.open("coach");q("input").value=text;
    out.replaceChildren();box.querySelector(".kit-body").scrollTop=0;
    const card=(title)=>{
      const el=tag("section","","kit-card route-card");
      el.append(tag("h3",title));out.append(el);return el
    };
    const {lesson}=r;
    const top=card(lesson?"课程接线 · "+lesson.title:"全画布接线检查");
    const isolated=c.parts.filter(p=>p.model.contacts.length&&!c.pins(p).some(t=>c.actual.has(c.net(t))));
    const stats=tag("div","","route-stats");
    for(const [n,l] of [[c.parts.length,"器件"],[api.wires.length,"已有导线"],[isolated.length,"未接入"]]){
      const el=tag("span",l);el.prepend(tag("strong",n));stats.append(el)
    }
    top.append(stats);
    const jumpToList=tag("button","","route-jump");
    top.append(jumpToList);
    const summary=tag("details","");
    summary.append(tag("summary","逐件查看引脚与已有导线"));
    for(const p of c.parts){
      const list=c.pins(p),open=list.filter(t=>!c.actual.has(c.net(t))),pending=open.filter(t=>r.requirements.has(t.key));
      const details=tag("details","");
      details.append(tag("summary",c.name(p)+" · "+(list.length?(list.length-open.length)+" / "+list.length+" 已接入":"未配置引脚")));
      if(pending.length)details.append(tag("p","建议核对　"+pending.map(t=>t.id).join("、")));
      if(open.length)details.append(tag("p","未使用　"+open.map(t=>t.id).join("、")));
      for(const [a,b] of api.wires)if(a.part===p.id||b.part===p.id)details.append(tag("p",c.ref(a)+" → "+c.ref(b)));
      summary.append(details)
    }
    top.append(summary);
    if(isolated.length)top.append(tag("p","未接入　"+isolated.slice(0,4).map(c.name).join("、")+(isolated.length>4?" 等 "+isolated.length+" 个":"")));
    if(lesson)top.append(tag("p",lesson.issue||(!r.rows.length?"本课要求的端子已连通。可以预览参考程序，也可以自己编写。":"只补实验手册中缺少的导线。你可以逐条选择，已接好的线会保留。"),lesson.issue?"route-warn":""));
    else top.append(tag("p","备用脚可留空。可输入「#1.D18 接 #2.SDA」指定接线，多条用逗号分隔。"));
    const tools=tag("div","","kit-line");
    const ai=tag("button","请小芯补全接线"),write=tag("button","按实接生成代码");
    ai.dataset.aiRoute="";write.dataset.routeCode="";
    if(lesson){
      write.textContent="预览本课参考程序";
      write.disabled=!!lesson.issue||!!r.rows.length;
      tools.append(write);
    }else tools.append(ai,write);
    top.append(tools);
    const response=tag("p",feedback,"route-result");top.append(response);
    const current=()=>session===id&&out.contains(top)&&box.open&&snapshot()===before;
    const stale="画布、主控或程序已变化，请重新按画布配线。";
    const empty=c.parts.filter(p=>!p.model.contacts.length);
    if(empty.length&&!lesson){
      const pinsCard=card("未设置引脚 · "+empty.length);
      for(const p of empty){
        pinsCard.append(tag("p",c.name(p)+" · "+noContacts(p)));
        if(p.model.kind!=="pending")continue;
        const form=tag("form","","kit-line"),input=tag("input",""),confirm=tag("button","确认端子");
        input.placeholder="按封装资料输入，用逗号分隔";input.maxLength=4224;
        input.setAttribute("aria-label",c.name(p)+" 的引脚名称");input.required=true;
        const draft=tag("button","小芯建议端子"),explain=tag("p","","route-result");
        draft.type="button";draft.dataset.suggestPins="";
        draft.onclick=async()=>{
          if(!current())return say(stale);
          if(!api.online())return say("在线服务不可用，请先按数据手册填入端子。");
          if(input.value.trim())return say("已保留手动输入，清空后可重新请求建议。");
          draft.disabled=true;explain.textContent="正在核对型号…";
          try{
            const result=await api.askTerminals(p);
            if(!current()||input.value.trim())return;
            const pins=(result.connections||[]).map(s=>String(s).trim());
            const ok=pins.length>0&&pins.length<=128&&new Set(pins).size===pins.length&&pins.every(s=>/^[\p{L}\p{N}_+./()#\- ]{1,32}$/u.test(s));
            if(ok)input.value=pins.join(", ");
            explain.textContent=result.text+(ok?" 草稿未经核实，请对照封装资料修正后再确认。":" 未取得可用端子表，请按手册填写。");
          }catch{explain.textContent="暂时无法获取引脚资料，请手动确认。"}
          finally{draft.disabled=false}
        };
        form.dataset.definePins="";form.append(input,draft,confirm);pinsCard.append(form,explain);
        form.onsubmit=e=>{
          e.preventDefault();
          if(!current())return say(stale);
          if(api.running()||api.active())return say("请先停止仿真并退出演示空间。");
          const names=input.value.split(/[，,、；;]/).map(s=>s.trim()).filter(Boolean);
          if(!api.definePins(p,names))return say("最多 128 个端子，名称应唯一且不超过 32 字，不可含冒号。");
          show(q("input").value.trim());say("已按你确认的引脚重新规划，请按手册核对。")
        }
      }
    }
    const panel=card("待接导线");
    const choices=tag("div","","kit-wiring");
    const all=tag("button","全选"),none=tag("button","全不选"),apply=tag("button","","go");
    const buildCode=tag("button","确认补接并生成代码");
    buildCode.dataset.routeBuildCode="";
    if(lesson)buildCode.textContent="确认补接并预览参考程序";
    const bar=tag("div","","kit-line route-controls");
    apply.dataset.build="";bar.append(all,none,apply);
    const hint=tag("p","","route-warn");
    panel.append(bar,buildCode,hint,choices);
    const lines=[];
    const fw=lesson?{lines:[],problems:[],inputIssues:[]}:bindFirmware(api,c);
    function update(){
      const checked=lines.filter(l=>l.cb.checked);
      const {added,blocked}=validate(api,c,checked,lesson);
      for(const l of lines)l.el.classList.remove("blocked");
      for(const l of blocked)l.el.classList.add("blocked");
      apply.textContent="确认补接 "+added.length+" 条";
      apply.disabled=!!blocked.length||!added.length||ai.disabled||fw.inputIssues.some(i=>i.kind==="voltage");
      buildCode.hidden=!api.assistantEditorContext()||!added.length;
      const waitForPin=r.rows.some(row=>row.confirm&&!checked.some(l=>l.pair.includes(row.pair.find(t=>t.part!==c.board.id))));
      buildCode.disabled=apply.disabled||waitForPin||!!fw.inputIssues.length||ui.q("[data-assistant-send]").disabled;
      if(!fw.inputIssues.length)buildCode.title=waitForPin?"请先选择兼容的模拟输入引脚":"";
      if(lesson){
        jumpToList.hidden=!lines.length;
        jumpToList.textContent="查看 "+lines.length+" 条待接导线";
        jumpToList.onclick=()=>panel.scrollIntoView({block:"start"});
        panel.hidden=!lines.length;
        const partial=checked.length!==lines.length;
        buildCode.disabled||=partial;
        hint.textContent=blocked[0]?.reason||(partial?"可以先补接已选导线，完成全部接线后再预览参考程序。":"确认后可撤销接线。参考程序仅用于课程 C 子集仿真。");
        return
      }
      jumpToList.textContent=lines.length?"查看 "+lines.length+" 条待接建议"+(blocked.length?" · 存在冲突":""):"没有更多待接建议，指定引脚";
      jumpToList.onclick=()=> (lines.length?panel:manual).scrollIntoView({block:"start"});
      panel.firstChild.textContent="待接导线 · "+lines.length+" 条建议";
      hint.textContent=fw.inputIssues.some(i=>i.kind==="voltage")?"请先断开存在过压风险的导线。":blocked.length?blocked[0].reason+"，请取消勾选冲突项。":!lines.length?"没有更多可靠的自动建议。可补充目标后请小芯分析，或在下方指定两端。":"按编号核对同型号器件。可取消勾选，在线和自选端点请复核后再选。"
    }
    function add(pair,why,checked=false){
      const [a,b]=pair;
      if(c.net(a)===c.net(b))return false;
      if(lines.some(l=>l.pair.includes(a)&&l.pair.includes(b)))return false;
      const el=tag("label","","route-line"),cb=tag("input","");
      cb.type="checkbox";cb.checked=checked;cb.onchange=update;
      const desc=tag("span",c.label(a)+" → "+c.label(b));desc.append(tag("small",why));
      el.append(cb,desc);choices.append(el);lines.push({el,pair,cb,why});return true
    }
    function displace(pair){
      // A specific request supersedes a default assignment for this module.
      for(const l of lines)if(pair.some(t=>!isBoard(api.parts.get(t.part))&&!ground(t.id)&&!supply(t.id)&&l.pair.includes(t)&&!l.pair.every(x=>pair.includes(x))))l.cb.checked=false
    }
    const useAI=tag("button","只选小芯方案");
    useAI.hidden=true;
    useAI.onclick=()=>{lines.forEach(l=>l.cb.checked=!!l.online&&!l.why.startsWith("软件总线候选"));update()};
    bar.insertBefore(useAI,apply);
    const parse=rows=>{
      let ignored=0,count=0;
      for(const line of rows){
        const pair=c.parse(String(line).replace(/^(?:待接|建议|缺线|已接)[\s：:]*/,""));
        if(!pair){ignored++;continue}
        if(add(pair,"小芯建议 · 请核对电压和用途")){displace(pair);count++}
        const item=lines.find(l=>l.pair.includes(pair[0])&&l.pair.includes(pair[1]));
        if(item){item.online=true;useAI.hidden=false;item.el.classList.add("online")}
      }
      update();return "新增 "+count+" 条候选。"+(ignored?"另有 "+ignored+" 条无法精确匹配，未加入。":"")
    };
    const {pairs,skipped}=c.commands(text);
    const explicit=pairs.length||skipped||/#\d+\./.test(text);
    if(lesson&&explicit){
      response.textContent="当前按实验手册核对。指定端子请在画布手动连接，或切换到自由创作项目。";
      pairs.length=0;
    }
    for(const pair of pairs)add(pair,"按你的指定接线",true);
    for(const row of r.rows){
      if(pairs.some(pair=>pair.some(t=>!isBoard(api.parts.get(t.part))&&!ground(t.id)&&!supply(t.id)&&row.pair.includes(t))))continue;
      add(row.pair,row.why,!explicit&&!row.review&&!row.confirm)
    }
    if(explicit&&!lesson)response.textContent="指定 "+pairs.length+" 条，已导通的线自动跳过。"+(skipped?"有 "+skipped+" 条无法唯一匹配，请核对器件编号和引脚名。":"");
    if(r.rows.some(row=>row.review)){
      const include=tag("button","选用软件总线");
      include.onclick=()=>{for(const line of lines)if(line.why.startsWith("软件总线候选"))line.cb.checked=true;update()};
      bar.insertBefore(include,apply)
    }
    if(remote.length&&!lesson)response.textContent=feedback+" "+parse(remote);
    all.onclick=()=>{lines.forEach(l=>l.cb.checked=true);update()};
    none.onclick=()=>{lines.forEach(l=>l.cb.checked=false);update()};
    update();
    const manual=lesson?null:manualControls();
    function manualControls(){
      const manual=card("指定任意两端");
      manual.append(tag("p","可选择画布上的器件、外接 PCB 和面包板。自选线会先进入清单。"));
      const ends=[0,1].map(i=>{
        const line=tag("div","","route-select"),part=tag("select",""),pin=tag("select","");
        part.setAttribute("aria-label",i?"终点器件":"起点器件");pin.setAttribute("aria-label",i?"终点引脚":"起点引脚");
        for(const p of c.parts)part.add(new Option(c.name(p),p.id));
        part.selectedIndex=Math.min(i,c.parts.length-1);
        part.onchange=()=>{
          pin.replaceChildren();
          const p=api.parts.get(part.value);
          if(p)for(const t of c.pins(p))pin.add(new Option(t.id+(c.actual.has(c.net(t))?" · 已接":""),t.key))
        };
        part.onchange();line.append(part,pin);manual.append(line);return pin
      });
      const append=tag("button","加入待接清单");manual.append(append);
      const jump=tag("button","指定引脚");tools.append(jump);
      jump.onclick=()=>manual.scrollIntoView({block:"nearest"});
      append.onclick=()=>{
        if(!current())return say(stale);
        const pair=ends.map(el=>api.pins.get(el.value));
        if(pair.some(t=>!t))return say("请选择两个可用引脚。");
        if(!add(pair,"自选端点",true))return say("端点相同、已经导通或已在清单中。");
        displace(pair);update();say("已加入清单，请在上方确认。");choices.lastChild.scrollIntoView({block:"nearest"})
      };
      const warnings=card("接线前复核");
      if(r.notes.length){
        const warn=tag("button",r.notes.length+" 项需复核");
        warn.onclick=()=>warnings.scrollIntoView({block:"start"});top.append(warn)
      }
      const covered=new Set(lines.flatMap(l=>l.pair.map(t=>t.part)));
      for(const s of r.notes)warnings.append(tag("p",s));
      for(const p of isolated)if(!covered.has(p.id))warnings.append(tag("p",c.name(p)+" · "+(p.model.contacts.length?unknown:noContacts(p))));
      warnings.append(tag("p","仅作仿真建议。实机请核对电平、供电、限流、驱动和总线地址。"));
      return manual
    }
    if(fw.lines.length){
      const nets=tag("details","");
      nets.append(tag("summary","实际信号映射 · "+(fw.lines.length-1)));
      for(const line of fw.lines.slice(1))nets.append(tag("p",line));
      top.insertBefore(nets,tools)
    }
    for(const problem of fw.problems)top.append(tag("p",problem,"route-warn"));
    if(fw.inputIssues.length){
      write.disabled=true;
      buildCode.title=write.title="请先处理现有输入接线错误";
      // Move a single controller-side endpoint only if this entire net has no
      // other load or driver. Shared strips, PCB copper and dividers need review.
      if(c.board?.model.key==="esp")for(const fault of fw.inputIssues){
        if(fault.kind!=="adc")continue;
        const source=c.get(api.parts.get(fault.sensor),fault.pad),old=c.get(c.board,fault.name);
        const net=c.desc.get(fault.net);
        if(!old||!source||!net||net.some(t=>t.pin!==old&&t.pin!==source&&!t.p.model.breadboard))continue;
        const links=api.wires.filter(w=>w.includes(old));
        if(links.length!==1)continue;
        const wire=links[0],i=wire.indexOf(old);
        const candidates=boards.esp[5].split(" ").map(s=>c.get(c.board,s)).filter(t=>t&&!c.actual.has(c.net(t)));
        if(!candidates.length)continue;
        const fix=tag("div","","kit-line");
        const select=tag("select","");
        select.setAttribute("aria-label",c.ref(source)+" 改接 ADC1");
        for(const t of candidates)select.add(new Option(c.ref(t),t.key));
        const accept=tag("button","确认改接");
        accept.dataset.repairAdc="";
        fix.append(tag("span",c.ref(source)+" · 将 "+c.ref(old)+" 改为"),select,accept);
        top.append(fix,tag("p","只改主控端的一条导线，保留原程序。改接后请重新生成代码或同步修改引脚。"));
        accept.onclick=()=>{
          if(!current()||!api.wires.includes(wire)||wire[i]!==old)return say(stale);
          if(api.running()||api.active())return say("请先停止仿真并关闭演示空间。");
          const next=candidates.find(t=>t.key===select.value);
          const live=read(api);
          if(!next||live.actual.has(live.net(next))||live.net(source)!==live.net(old))return say(stale);
          const index=api.wires.indexOf(wire);
          // Validate against the remaining circuit before making a single undoable edit.
          api.wires.splice(index,1);
          let result;
          try{
            const pair=[...wire];pair[i]=next;
            result=validate(api,read(api),[{pair}]);
          }finally{api.wires.splice(index,0,wire)}
          if(!result.added.length)return say(result.blocked[0]?.reason||stale);
          api.wires[index]=result.added[0].pair;
          api.refresh();
          show("",[],"已将 "+c.ref(old)+" 改接至 "+c.ref(next)+"。原程序未修改，可撤销。");
          log("模拟输入已改接至 "+c.ref(next)+"，请核对程序引脚。");
        }
      }
    }
    if(fw.live&&c.board?.model.key==="esp"&&!fw.problems.length){
      const inputs=fw.devices.filter(d=>d.role==="analog");
      const edit=inputs.length===1&&!fw.unavailable.length&&adcPinEdit(api.editor.value,inputs[0].pin);
      if(edit){
        const match=tag("button","预览修改原程序");
        match.dataset.adcEdit="";
        top.append(tag("p",inputs[0].ref+" 实接 GPIO "+edit.to+"，原程序用 GPIO "+edit.from+" 采样。可在本机预览引脚修改。","route-warn"),match);
        match.onclick=()=>{
          if(!current())return say(stale);
          if(ui.q("[data-assistant-send]").disabled)return say("请等待当前问答完成。");
          ui.close();api.toggleAssistant(true);
          api.askAssistant("按实际接线修改原程序的模拟输入引脚，先预览代码。",{
            text:"已将模拟输入 GPIO "+edit.from+" 改为 GPIO "+edit.to+"，请对照原程序后确认填入。",
            code:{label:"同步模拟输入引脚",content:edit.content}
          });
        }
      }
    }
    if(fw.live&&fw.devices.length&&!fw.problems.length){
      const quick=card("按实接生成采集程序");
      const jumpToCode=tag("button","采集与联动");
      jumpToCode.onclick=()=>quick.scrollIntoView({block:"start"});
      tools.append(jumpToCode);
      quick.append(tag("p","独立 Arduino 程序，只读取下列已接入的传感器。串口波特率 115200，原稿在确认填入前保留。"));
      for(const d of fw.devices)quick.append(tag("p",d.ref+" "+d.label+" · "+(d.pin!=null?"GPIO "+d.pin:"I²C 0x"+d.addr.toString(16).toUpperCase())));
      const preview=program=>{
        if(!current())return say(stale);
        if(!program)return say("暂时无法生成，请核对接线。");
        if(ui.q("[data-assistant-send]").disabled)return say("请等待当前问答完成。");
        ui.close();api.toggleAssistant(true);
        api.askAssistant("请预览"+program.code.label+"独立代码文件。",program)
      };
      const collect=tag("button","生成采集代码","go");
      collect.dataset.sampleCode="";collect.onclick=()=>preview(fw.sketch());
      quick.append(collect);
      if(fw.unavailable.length)quick.append(tag("p",fw.unavailable.join("、")+" 未确认供电或信号，不纳入本次采集。","route-warn"));
      if(fw.screen)quick.append(tag("p",fw.screen.ref+" OLED 同步显示前 8 项，其余通过串口查看。"));
      if(fw.outputs.length){
        const field=(title,el)=>{
          const label=tag("label",title);label.append(el);quick.append(label);
          el.setAttribute("aria-label",title);return el
        };
        const input=field("读取信号",tag("select",""));
        const relation=field("触发条件",tag("select",""));
        const limit=field("阈值",tag("input",""));
        const output=field("联动输出",tag("select",""));
        for(const d of fw.fields)input.add(new Option(d.ref+" "+d.unit+" · "+d.label));
        for(const d of fw.outputs)output.add(new Option(d.ref+" GPIO "+d.pin+" · "+d.label));
        const detail=tag("p","");quick.append(detail);
        output.onchange=()=>{detail.textContent=fw.outputs[output.selectedIndex].servo?"满足条件时转到 90°，否则回到 0°。":"满足条件时亮灯，否则熄灭。"};
        output.onchange();
        for(const name of ["高于","低于"])relation.add(new Option(name));
        limit.type="number";limit.step="any";limit.required=true;
        input.onchange=()=>{limit.value=fw.fields[input.selectedIndex].threshold};
        input.onchange();
        const run=tag("button","生成联动代码","go");
        run.dataset.linkCode="";
        run.onclick=()=>{
          const n=limit.valueAsNumber;
          if(!Number.isFinite(n)||Math.abs(n)>1e7)return say("请输入有效的数值阈值。");
          preview(fw.sketch(input.selectedIndex,n,relation.selectedIndex===1,output.selectedIndex))
        };
        quick.append(run)
      }
    }
    const local=tag("button","先用本地方案");
    local.hidden=true;tools.append(local);
    local.onclick=()=>show(q("input").value.trim(),[],"已切换到本地方案，稍后的在线回复不会改动此清单。");
    ai.onclick=async()=>{
      if(!current())return say(stale);
      if(!api.online())return say("在线服务当前不可用，仍可选择本地建议或指定两端。");
      const prompt=q("input").value.trim()||text;
      ai.disabled=true;local.hidden=false;update();response.textContent="小芯正在按需求核对全部器件，已有接线将保留…";
      try{
        const answer=await api.askRoutes(prompt);
        if(!current()){if(out.contains(top))response.textContent=stale;return}
        if((q("input").value.trim()||text)!==prompt){response.textContent="目标已调整，旧建议未加入，请重新规划。";return}
        response.textContent=answer.text+" "+parse(answer.connections||[]);
        if(requestPlan&&lines.some(l=>l.online)){
          useAI.click();response.textContent+=" 已按本次需求勾选小芯方案，确认前请核对端点。"
        }
      }catch{response.textContent="未完成在线分析，已有建议与接线不变。请检查联网状态或缩小范围重试。"}
      finally{ai.disabled=false;local.hidden=true;if(current())update()}
    };
    const generate=()=>{
      const issue=!lesson&&firmware().inputIssues[0];
      if(issue)return show("",[],issue.text);
      if(ui.q("[data-assistant-send]").disabled||ai.disabled)return say("请等当前分析结束后再生成代码。");
      if(!api.assistantEditorContext())return say("请先选择可编程主控与开发环境。");
      if(lesson){
        const check=api.lessonWiring();
        if(!check||check.id!==lesson.id||check.issue||check.pairs.length)return say(check?.issue||"请重新检查课程接线。");
        ui.close();api.toggleAssistant(true);
        return api.askAssistant("请预览本课参考程序。",check.reference())
      }
      ui.close();api.toggleAssistant(true);
      const goal=q("input").value.trim();
      if(!goal&&!api.online()){
        const actual=firmware();
        if(actual.devices.length>1&&actual.live&&!actual.problems.length)
          return api.askAssistant("请预览按实接生成的多路采集程序。",actual.sketch())
      }
      api.askAssistant(("请按当前画布实际接线、所选主控、语言和环境生成完整代码文件，先预览。说明器件清单、库和运行方法，指出尚未连接的必要引脚。"+goal).slice(0,1600))
    };
    write.onclick=()=>{if(current())generate();else say(stale)};
    const commit=withCode=>{
      if(!current())return say(stale);
      if(ai.disabled||withCode&&ui.q("[data-assistant-send]").disabled)return say("正在等待小芯回复，请稍后再试。");
      if(api.active()||api.running())return say("请先关闭演示空间并停止仿真，再调整接线。");
      const live=api.lessonWiring?.();
      const selected=lines.filter(l=>l.cb.checked);
      if(live?.id!==lesson?.id||live&&(live.issue||selected.some(l=>!live.pairs.some(p=>same(p,l.pair)))))return say(live?.issue||stale);
      const {added,blocked}=validate(api,read(api),selected,live);
      if(blocked.length)return say("未接线 · "+blocked[0].reason);
      if(!added.length||api.wires.length+added.length>3000)return say("没有新的可接导线或超过画布容量。");
      const n=api.wires.length;
      try{
        for(const row of added)api.wires.push(row.pair);
        const report=api.checkPresetWiring({devices:[],wires:[]});
        if(/^(检测到供电端|不同电压)/.test(report.text))throw Error(report.text);
        const hazard=api.espInputAudit?.(c.board,api.circuitGraph()).issues.find(i=>i.kind==="voltage");
        if(hazard)throw Error(hazard.text);
      }catch(e){api.wires.splice(n);say("接线已取消。"+e.message);return}
      api.refresh();log("画布补线 · "+added.length+" 条");
      if(withCode){generate();return}
      show(explicit?"":q("input").value.trim());say("已补接 "+added.length+" 条，原有导线保留。可用撤销恢复。")
    };
    apply.onclick=()=>commit(false);
    buildCode.onclick=()=>commit(true);
    if(!lesson&&requestPlan&&text&&!explicit&&api.online()&&!remote.length)ai.click()
  }
  function specified(text){
    if(!/#\d+\..*(?:接|→|->|连)|[a-z]\w*\s*(?:接到|接|连到|连接|→|->)\s*[a-z#]/i.test(text))return false;
    const {pairs,skipped}=read(api).commands(text);
    return !!(pairs.length||skipped)
  }
  return {show,info,snapshot,specified,firmware}
}
