(() => {
"use strict";
const {fresh,pad,line,mm,inspect,primitive,touches,esc}=XCBoard;
const lib=Object.create(null);
function add(id,prefix,title,kind,pins,value=0,unit="",height=2){
  lib[id]={id,prefix,title,kind,pins,value,unit,height}
}
const gpio="EN VP VN D34 D35 D32 D33 D25 D26 D27 D14 D12 D13 GND-L VIN D23 D22 TX0 RX0 D21 D19 D18 D5 TX2 RX2 D4 D2 D15 GND-R 3V3".split(" ");
const pin=(name,x,y,w=1.7,h=w,d=.9)=>({name:String(name),x,y,w,h,d});
add("ESP30","U","ESP32 DevKit · 30 针 / 排距 25.4","esp",gpio.map((n,i)=>pin(n,i<15?-12.7:12.7,2.54*(i%15-7))),0,"",10);
for(const [size,dx,w,h] of [["0603",.8,.85,.95],["0805",1,1,1.4],["1206",1.55,1.2,1.8]]){
  for(const [kind,prefix,title,value,unit] of [["r","R","电阻",330,"Ω"],["c","C","电容",100,"nF"],["led","D","LED",2,"V"]])
    add(prefix+size,prefix,title+" · "+size,kind,[pin(kind==="led"?"A":"1",-dx,0,w,h,0),pin(kind==="led"?"K":"2",dx,0,w,h,0)],value,unit,1)
}
add("AXIAL","R","轴向电阻 · 7.62 mm","r",[pin(1,-3.81,0),pin(2,3.81,0)],330,"Ω");
add("RADIAL","C","无极性电容 · 5.08 mm","c",[pin(1,-2.54,0),pin(2,2.54,0)],100,"nF",5);
add("LED5","D","直插 LED · 5 mm","led",[pin("A",-1.27,0),pin("K",1.27,0)],2,"V",6);
add("KEY","SW","常开按键 · 两脚 6.5 mm","key",[pin(1,-3.25,0),pin(2,3.25,0)],0,"",4);
add("DIODE","D","硅二极管 · 10.16 mm","diode",[pin("A",-5.08,0),pin("K",5.08,0)],.7,"V");
for(let n=1;n<=20;n++)add("HDR"+n,"J","排针 1×"+n+" · 2.54 mm","header",Array.from({length:n},(_,i)=>pin(i+1,(i-(n-1)/2)*2.54,0,1.8,1.8,1)),0,"",6);
for(const n of [8,14,16,18,20,24,28,40])add("DIP"+n,"U","DIP-"+n+" · 2.54 mm","passive",Array.from({length:n},(_,i)=>pin(i+1,(i<n/2?-1:1)*(n>=24?7.62:3.81),((i<n/2?i:n-1-i)-(n/2-1)/2)*2.54)),0,"",4);
// Common module headers. These specify the mating pins only, not a module outline.
for(const [id,name,pins] of [
  ["OLED4","SSD1306 OLED 显示屏","GND VCC SCL SDA"],
  ["BMP4","BME280 / BMP280 温湿度气压","VIN GND SCL SDA"],
  ["GY521","MPU6050 GY-521 陀螺仪","VCC GND SCL SDA XDA XCL AD0 INT"],
  ["SR04","HC-SR04 超声波测距","VCC TRIG ECHO GND"],
  ["TOF6","VL53L0X 激光测距","VIN GND SCL SDA XSHUT INT"],
  ["LCD4","LCD1602 I²C 液晶","GND VCC SDA SCL"],
  ["UART4","GPS / 蓝牙串口","VCC GND TX RX"],
  ["RC522","MFRC522 RFID 读卡器","SDA SCK MOSI MISO IRQ GND RST 3V3"],
  ["STEPPER4","两相步进电机","A+ A- B+ B-"],
  ["SERVO3","舵机 PWM","GND VCC SIG"],
  ["MOTOR2","直流电机","M+ M-"],
  ["L298N6","L298N 驱动控制","ENA IN1 IN2 IN3 IN4 ENB"],
  ["TYPEC6","USB Type-C 转接板","VBUS GND D+ D- CC1 CC2"],
  ["BAT2","电池供电","BAT+ BAT-"],
  ["TP4056IO","TP4056 充电板输出","OUT+ OUT-"],
  ["LM2596IO","LM2596 降压模块输出","OUT+ OUT-"],
  ["RGB3","WS2812B 灯带","5V DIN GND"],
  ["RS485","RS485 总线","A B GND"],
  ["CANBUS","CAN 总线","CANH CANL GND"],
  ["SWD","STM32 SWD 调试","3V3 SWDIO SWCLK GND"],
  ["I2C4","I2C 扩展","GND VCC SDA SCL"],
  ["SPI6","SPI 扩展","VCC GND SCK MISO MOSI CS"]
]){
  const names=pins.split(" ");
  add(id,"J",name+" · 接口排针","header",names.map((n,i)=>pin(n,(i-(names.length-1)/2)*2.54,0,1.8,1.8,1)),0,"",6);
  lib[id].socket=true;
}
for(const [id,name] of [["AT89C51","AT89C51"],["STC89C52","STC89C52RC"],["AT89S52","AT89S52"]]){
  const labels="P1.0 P1.1 P1.2 P1.3 P1.4 P1.5 P1.6 P1.7 RST RXD/P3.0 TXD/P3.1 INT0/P3.2 INT1/P3.3 T0/P3.4 T1/P3.5 WR/P3.6 RD/P3.7 XTAL2 XTAL1 GND P2.0 P2.1 P2.2 P2.3 P2.4 P2.5 P2.6 P2.7 PSEN ALE EA P0.7 P0.6 P0.5 P0.4 P0.3 P0.2 P0.1 P0.0 VCC".split(" ");
  add(id,"U",name+" · 51 单片机 DIP-40","passive",lib.DIP40.pins.map((p,i)=>({...p,label:labels[i]})),0,"",4)
}
add("LAXIAL","L","轴向电感 · 10.16 mm","l",[pin(1,-5.08,0),pin(2,5.08,0)],100,"µH");
function assert(ok,msg="原理图数据无效。"){if(!ok)throw Error(msg)}
// Board files store just the selected package and pin map. Reopening an old
// board must never depend on a network request or a later library revision.
const models={passive:[0,""],header:[0,""],r:[330,"Ω"],c:[100,"nF"],l:[100,"µH"],led:[2,"V"],diode:[.7,"V"],key:[0,""]};
function spec(raw){
  const text=(v,max)=>{assert(typeof v==="string"&&v.length<=max&&!/[\x00-\x1F\x7F]/.test(v),"器件名称或引脚文字无效。");return v.trim()};
  const prefix=text(raw.prefix,5),title=text(raw.title,100),footprint=text(raw.footprint,200);
  const kind=raw.kind;
  assert(/^[A-Z]{1,5}$/.test(prefix)&&title&&footprint&&typeof kind==="string"&&Object.hasOwn(models,kind),"请核对型号、封装和位号前缀。");
  assert(Array.isArray(raw.pins)&&raw.pins.length>0&&raw.pins.length<=256,"每个封装支持 1 至 256 个焊盘。");
  if(!["passive","header"].includes(kind))assert(raw.pins.length===2,"基础电气模型需要两个焊盘。");
  const seen=new Set();
  const pins=raw.pins.map(({name,label="",x,y,w,h,d,shape})=>{
    assert(typeof name==="string"&&/^[\w+-]{1,12}$/.test(name)&&!seen.has(name),"焊盘编号应唯一，仅可用字母、数字、加减号和下划线。");
    seen.add(name);
    assert([x,y,w,h,d].every(Number.isFinite)&&Math.max(Math.abs(x),Math.abs(y))<=300&&Math.min(w,h)>=.1&&Math.max(w,h)<=150&&d>=0&&d<Math.min(w,h)&&["circle","rect","oval"].includes(shape)&&!(shape==="circle"&&w!==h),"请检查焊盘坐标、外形和孔径。");
    return {name,label:text(label,100),x:mm(x),y:mm(y),w:mm(w),h:mm(h),d:mm(d),shape}
  });
  const [value,unit]=models[kind];
  return {id:"EXT",prefix,title,footprint,kind,pins,value,unit,height:pins.some(p=>p.d)?5:1.6}
}
const definition=p=>p.type==="EXT"?p.spec:lib[p.type];
function libraryKind(db,index,symbol){
  const [footprint,rows]=db.footprints[index],labels=symbol?db.labels[symbol[4]]:[];
  const family=footprint.split(":")[0];
  let kind="passive",prefix=symbol?.[2]||"U";
  if(/^(Connector|TestPoint|TerminalBlock)/.test(family)){kind="header";if(!symbol)prefix="J"}
  if(!symbol&&rows.length===2){
    for(const [group,k,p] of [["Resistor_","r","R"],["Capacitor_","c","C"],["Inductor_","l","L"]]){
      if(family.startsWith(group)){kind=k;prefix=p}
    }
  }
  if(rows.length===2&&["K","A"].includes(labels[0])&&labels.includes("A")&&labels.includes("K")){
    if(symbol[1]==="LED")kind="led";
    else if(/^1N(4148|400[1-7])/.test(symbol[0]))kind="diode";
  }
  return {kind,prefix}
}
function libraryPart(db,index,symbol){
  const {kind,prefix}=libraryKind(db,index,symbol);
  const [footprint,rows]=db.footprints[index],labels=symbol?db.labels[symbol[4]]:[];
  const pins=rows.map(([name,x,y,w,h,d,shape],i)=>({name,x,y,w,h,d,shape,label:labels[i]||""}));
  if(["led","diode"].includes(kind)&&pins[0].label==="K")pins.reverse();
  return spec({title:symbol?.[0]||footprint.split(":")[1].slice(0,100),footprint,prefix,kind,pins})
}
const padId=(p,n)=>p.ref+"."+n;
function validate(raw){
  assert(Array.isArray(raw.parts)&&raw.parts.length<=60&&Array.isArray(raw.wires)&&raw.wires.length<=180);
  const refs=new Set(),pins=new Set(),parts=raw.parts.map(({ref,type,x,y,value,spec:source})=>{
    const f=type==="EXT"?spec(source):lib[type];
    assert(typeof type==="string"&&f&&typeof ref==="string"&&new RegExp("^"+f.prefix+"[1-9][0-9]{0,3}$").test(ref)&&!refs.has(ref));
    assert([x,y,value].every(Number.isFinite)&&x>=0&&x<=6000&&y>=0&&y<=6000&&value<=1e8&&(f.unit?value>0:value===0));
    refs.add(ref);f.pins.forEach(t=>pins.add(ref+"."+t.name));
    return {ref,type,x,y,value,...(type==="EXT"?{spec:f}:{})}
  });
  assert(parts.filter(p=>p.type==="ESP30").length<=1,"每块板暂支持一个可编程 ESP32。");
  return {parts,wires:raw.wires.map(([a,b])=>{assert(pins.has(a)&&pins.has(b)&&a!==b);return [a,b]})}
}
function demo(){
  return {parts:[["U1","ESP30",46,40],["R1","AXIAL",439,80],["D1","LED5",755,80],["J1","HDR3",475,320],["SW1","KEY",770,211],["R2","R0805",444,582]].map(([ref,type,x,y])=>({ref,type,x,y,value:ref==="R2"?10000:lib[type].value})),
    wires:[["U1.D18","R1.1"],["R1.2","D1.A"],["D1.K","U1.GND-R"],["U1.3V3","J1.1"],["U1.D18","J1.2"],["U1.GND-R","J1.3"],["U1.D4","SW1.1"],["SW1.2","U1.GND-R"],["U1.3V3","R2.1"],["R2.2","U1.D4"]]}
}
function nets(s){
  const sets=new Map();
  for(const [a,b] of s.wires){
    const g=new Set([...(sets.get(a)||[a]),...(sets.get(b)||[b])]);
    for(const id of g)sets.set(id,g)
  }
  return [...new Set(sets.values())].map(g=>[...g])
}
function dimensions(f){
  const w=Math.max(...f.pins.map(p=>Math.abs(p.x)+p.w/2))*2;
  const h=Math.max(...f.pins.map(p=>Math.abs(p.y)+p.h/2))*2;
  return f.kind==="esp"?[28,51]:[Math.max(w,6),Math.max(h,6)]
}
function layout(raw,name,layers=2){
  const s=validate(raw);assert(s.parts.length,"请先在原理图放置器件。");
  const b=fresh(name);b.layers=layers;b.sch=s;
  const net=new Map();
  nets(s).forEach((g,i)=>g.forEach(id=>net.set(id,"N"+(i+1))));
  const chip=s.parts.find(p=>p.type==="ESP30");
  let x=chip?38:5,y=5,col=0,right=0,bottom=0;
  for(const p of s.parts){
    const f=definition(p),[w,h]=dimensions(f);
    if(p!==chip&&y+h>60&&y>5){x+=col+5;y=5;col=0}
    const cx=p===chip?17:x+w/2,cy=p===chip?29:y+h/2;
    for(const t of f.pins){
      const id=padId(p,t.name);
      b.pads.push(pad(id,cx+t.x,cy+t.y,t.w,t.h,t.d,t.d?0:1,t.shape||(t.d&&t!==f.pins[0]?"circle":"rect"),0,net.get(id),["esp","header"].includes(f.kind)))
    }
    right=Math.max(right,cx+w/2);bottom=Math.max(bottom,cy+h/2);
    if(p!==chip){col=Math.max(col,w);y+=h+5}
  }
  b.w=Math.ceil(right+5);b.h=Math.ceil(bottom+5);
  assert(b.pads.length<=8000&&b.w<=1500&&b.h<=1500,"超出单板尺寸或焊盘上限，请拆分设计。");
  return b
}
// Grid search with per-layer obstacle masks. A trace may change layers only at a plated endpoint.
function route(b){
  assert(b.sch&&b.sch.wires.length,"请先连接原理图引脚。");
  assert(b.w*b.h<=25000&&b.pads.length<700,"自动布线适用于小板，当前尺寸或焊盘数过大。");
  const pitch=.25,W=Math.ceil(b.w/pitch)+1,H=Math.ceil(b.h/pitch)+1,N=W*H;
  const pads=new Map(b.pads.map(p=>[p.id,p]));
  const links=nets(b.sch).flatMap((ids,i)=>{
    const left=ids.map(id=>pads.get(id));assert(left.every(Boolean),"封装焊盘缺失，请重新生成 PCB。");
    const used=[left.shift()],pairs=[];
    while(left.length){
      let best=Infinity,a,index;
      for(const p of used)left.forEach((q,j)=>{const d=Math.hypot(p.x-q.x,p.y-q.y);if(d<best){a=p;index=j;best=d}});
      const z=left.splice(index,1)[0];used.push(z);pairs.push({a,z,d:best,net:"N"+(i+1)})
    }
    return pairs
  }).sort((a,b)=>a.d-b.d);
  let work=18000000;
  function path({a,z,net},side){
    const occupied=new Uint8Array(N),prev=new Int32Array(N);
    for(const p of b.pads.concat(b.traces)){
      if(p.net===net||p.side&&p.side!==side)continue;
      const g=primitive(p),l=Math.max(0,Math.floor((g.l-.36)/pitch)),r=Math.min(W-1,Math.ceil((g.w+.36)/pitch));
      for(let y=Math.max(0,Math.floor((g.t-.36)/pitch));y<=Math.min(H-1,Math.ceil((g.h+.36)/pitch));y++)occupied.fill(1,y*W+l,y*W+r+1)
    }
    const index=p=>Math.round(p.y/pitch)*W+Math.round(p.x/pitch);
    const first=index(a),last=index(z),queue=new Int32Array(N);
    if(occupied[first]||occupied[last])return;
    let head=0,tail=0;queue[tail++]=first;prev[first]=-1;
    while(head<tail&&work-->0){
      const k=queue[head++];
      if(k===last){
        const result=[z];let curr=k,step=0;
        while(curr!==first){
          const d=curr-prev[curr];
          if(step&&d!==step)result.push({x:(curr%W)*pitch,y:Math.floor(curr/W)*pitch});
          step=d;curr=prev[curr];
        }
        result.push(a);return result.reverse()
      }
      const straight=k-prev[k];
      for(const d of [straight,1,-1,W,-W]){
        if(d===0||Math.abs(d)!==1&&Math.abs(d)!==W)continue;
        const j=k+d;
        if(j%W<3||j%W>=W-3||j<3*W||j>=(H-3)*W||occupied[j]||prev[j])continue;
        prev[j]=k;queue[tail++]=j
      }
    }
  }
  const failed=[];
  for(const pair of links){
    const {a,z,net}=pair;
    let best;
    if(work>0)for(const side of [1,2,...Array.from({length:b.layers-2},(_,i)=>3+i)]){
      if((a.side&&a.side!==side)||(z.side&&z.side!==side))continue;
      const pts=path(pair,side);
      if(!pts)continue;
      const lines=pts.slice(1).map((p,i)=>line(pts[i].x,pts[i].y,p.x,p.y,.25,side,net));
      const length=lines.reduce((sum,l)=>sum+Math.hypot(l.X-l.x,l.Y-l.y)+.5,0);
      if(!best||best.length>length)best={length,lines};
      if(length<=pair.d+1)break;
    }
    if(best)b.traces.push(...best.lines);else failed.push(a.id+" ↔ "+z.id)
  }
  return failed
}
function bodies(b){
  const pads=new Map(b.pads.map(p=>[p.id,p]));
  return (b.sch?.parts||[]).map(p=>{
    const f=definition(p),pins=f.pins.map(t=>pads.get(p.ref+"."+t.name));
    if(!pins.every(Boolean))return;
    const [w,h]=dimensions(f);
    return {...p,f,pins,x:mm(pins[0].x-f.pins[0].x),y:mm(pins[0].y-f.pins[0].y),w,h}
  }).filter(Boolean)
}
function drc(b,space=.18,minWidth=.15,edge=.25){
  const r=inspect(b),errors=new Set(r.issues),warn=new Set(r.warnings);
  const ids=new Map(b.pads.map((p,i)=>[p.id,r.ids[i]]));
  if(b.sch){
    const groups=nets(b.sch),seen=new Map();
    for(const g of groups){
      const a=ids.get(g[0]);
      if(a==null||g.some(k=>ids.get(k)!==a))errors.add("原理图未接通 "+g.join(" ↔ "));
      if(seen.has(a))errors.add("不同原理图网络相连 "+g[0]+" / "+seen.get(a));
      seen.set(a,g[0])
    }
    // Also check unassigned pins and every fragment of an open net.
    const intended=new Map(),islands=new Map();
    for(const g of groups)for(const k of g)intended.set(k,g[0]);
    const models=bodies(b);
    for(const c of models)for(const p of c.pins){
      const island=ids.get(p.id),net=intended.get(p.id)||p.id;
      if(islands.has(island)&&islands.get(island)!==net)errors.add("铜线连接了原理图中独立的引脚 "+p.id+" / "+islands.get(island));
      islands.set(island,net)
    }
    if(models.length!==b.sch.parts.length)errors.add("封装不完整，请从原理图重新生成。");
    for(const c of models){
      if(c.pins.some((p,i)=>Math.hypot(p.x-c.x-c.f.pins[i].x,p.y-c.y-c.f.pins[i].y)>.001))errors.add(c.ref+" 焊盘间距与封装不符");
      if(c.f.kind==="passive")warn.add(c.ref+" 仅封装，无芯片运行模型");
      for(const t of c.f.pins){
        const mate=t.name.match(/^TAB(\d+)$/)?.[1];
        if(mate&&ids.has(c.ref+"."+mate)&&ids.get(c.ref+"."+t.name)!==ids.get(c.ref+"."+mate))errors.add(c.ref+" 的散热片 "+t.name+" 需与 "+mate+" 脚同网");
      }
      if(c.f.kind==="esp"){
        const g=ids.get(c.ref+".GND-R"),l=ids.get(c.ref+".GND-L"),v=ids.get(c.ref+".3V3"),w=ids.get(c.ref+".VIN");
        if([g,l].includes(v)||[g,l].includes(w)||v===w)errors.add("ESP32 电源轨短接")
      }
    }
  }
  const list=b.pads.concat(b.traces).map((p,i)=>({...primitive(p),i})).sort((a,b)=>a.l-b.l);
  let budget=1000000;
  for(let i=0;i<list.length;i++){
    const a=list[i];
    if(a.p.width<minWidth)errors.add("线宽小于 "+minWidth+" mm");
    if(Math.min(a.l,a.t,b.w-a.w,b.h-a.h)<edge-.00001)errors.add("铜到矩形板边小于 "+edge+" mm");
    if(a.p.drill&&Math.min(a.p.w,a.p.h)-a.p.drill<.29999)errors.add("孔环小于 0.15 mm · "+a.p.id);
    for(let j=i+1;j<list.length&&list[j].l<a.w+space;j++){
      if(--budget<0)throw Error("图形密度过高，请分区复核");
      const z=list[j];if(r.ids[a.i]===r.ids[z.i]||z.h<a.t-space||z.t>a.h+space)continue;
      if(touches({...a,r:a.r+space-.00001},z))errors.add("异网间距不足 · "+(a.p.id||a.p.net||"铜线")+" / "+(z.p.id||z.p.net||"铜线"))
    }
  }
  return {errors:[...errors],warnings:[...warn]}
}

// DC operating point with piecewise-linear diodes, Thevenin GPIO and
// backward-Euler capacitors. Nets use actual copper islands, never net labels.
function circuit(b,r){
  const parts=bodies(b),cpu=parts.find(p=>p.f.kind==="esp");
  const idx=new Map(b.pads.map((p,i)=>[p.id,r.ids[i]]));
  const node=(p,i)=>idx.get(p.pins[i].id);
  const names=new Map(cpu?.pins.map((t,i)=>[gpio[i],idx.get(t.id)]));
  const external=new Map(r.ports.map(p=>[p.id,idx.get(p.id)]));
  const edges=parts.filter(p=>["r","c","l","led","diode","key"].includes(p.f.kind));
  const byPin=(name)=>cpu?.ref+"."+name;
  const gpioNum=n=>({TX0:1,RX0:3,TX2:17,RX2:16,VP:36,VN:39}[n]??Number(n.slice(1)));
  const pinsFor=n=>[...names].find(([k,v])=>v===n&&/^(D\d+|TX[02]|RX[02])$/.test(k)&&gpioNum(k)<34)?.[0];
  const outputs=edges.filter(p=>p.f.kind==="led").map(led=>{
    const a=node(led,0),res=edges.find(p=>p.f.kind==="r"&&[node(p,0),node(p,1)].includes(a));
    return pinsFor(res?node(res,Number(node(res,0)===a)):a)
  }).filter(Boolean);
  const blink=outputs.length?gpioNum(outputs[0]):18;
  const sketch=`// ESP32 · 核对 GPIO 与实际走线
void setup() {
  pinMode(${blink}, OUTPUT);
}

void loop() {
  digitalWrite(${blink}, HIGH);
  delay(600);
  digitalWrite(${blink}, LOW);
  delay(600);
}
`;
  const aliases=cpu?gpio.map(n=>[n,byPin(n)]):[];
  function solve(levels,pressed=new Set(),state={},seconds=.02,inputs=[],equiv=k=>k,pullups=[]){
    const fixed=new Map(),faults=new Set(),nodes=new Map();
    const id=k=>equiv(k);
    function supply(k,v){
      const i=id(k);
      if(fixed.has(i)&&Math.abs(fixed.get(i)-v)>.02)faults.add("电源冲突或短接");
      fixed.set(i,v)
    }
    if(cpu){supply(names.get("3V3"),3.3);supply(names.get("GND-R"),0);supply(names.get("GND-L"),0);supply(names.get("VIN"),5)}
    inputs.forEach(([k,v])=>supply(k,v));
    const branches=edges.map(p=>({p,a:id(node(p,0)),z:id(node(p,1)),kind:p.f.kind,ref:p.ref,value:p.value}));
    if(cpu)for(const [pin,v] of Object.entries(levels||{}))if(names.has(pin)&&Number.isFinite(v))
      branches.push({kind:"driver",ref:pin,a:id(names.get(pin)),z:id(names.get("GND-R")),value:v*3.3});
    if(cpu)for(const pin of pullups)if(names.has(pin)&&gpioNum(pin)<34)
      branches.push({kind:"r",ref:pin+" 上拉",a:id(names.get("3V3")),z:id(names.get(pin)),value:45000});
    for(const l of branches)for(const k of [l.a,l.z])if(!fixed.has(k)&&!nodes.has(k))nodes.set(k,nodes.size);
    const n=nodes.size;
    if(n>96)throw Error("板上模拟节点超过 96 个，请拆分测试。");
    let volt=k=>fixed.get(k)??0;
    const readings=[],currents={};
    const dt=Math.max(.00001,Math.min(.5,seconds));
    let stable=false;
    for(let iter=0;iter<12;iter++){
      const M=Array.from({length:n},(_,i)=>{const row=new Float64Array(n+1);row[i]=1e-10;return row});
      for(const l of branches){
        const {a,z,kind,value,ref}=l;
        let g=0,e=0;
        if(kind==="driver"){g=1/25;e=value}
        if(kind==="r")g=1/Math.max(.001,value);
        if(kind==="key")g=pressed.has(ref)?10:1e-10;
        if(kind==="c"){g=value*1e-9/dt;e=state[ref]??0}
        if(kind==="l"){g=dt/(value*1e-6);e=-(state[ref]??0)/g}
        if(kind==="led"||kind==="diode"){
          l.active=volt(a)-volt(z)>value;g=l.active?1/(kind==="led"?10:2):1e-10;e=l.active?value:0
        }
        l.g=g;l.e=e;
        function stamp(a,z,v){
          if(!nodes.has(a))return;
          const i=nodes.get(a);M[i][i]+=g;M[i][n]+=g*v;
          if(nodes.has(z))M[i][nodes.get(z)]-=g;else M[i][n]+=g*fixed.get(z)
        }
        stamp(a,z,e);stamp(z,a,-e)
      }
      for(let i=0;i<n;i++){
        const pivot=M[i][i];
        if(!(pivot>1e-15))throw Error("模拟网络不可解，请检查悬空节点。");
        for(let j=i;j<=n;j++)M[i][j]/=pivot;
        for(let k=0;k<n;k++)if(k!==i&&M[k][i]){
          const f=M[k][i];for(let j=i;j<=n;j++)M[k][j]-=f*M[i][j]
        }
      }
      volt=k=>fixed.get(k)??M[nodes.get(k)]?.[n]??0;
      if(branches.every(l=>l.active===undefined||l.active===(volt(l.a)-volt(l.z)>l.value))){stable=true;break}
    }
    if(!stable)faults.add("二极管迭代未收敛");
    for(const l of branches){
      const v=volt(l.a)-volt(l.z),ma=(v-l.e)*l.g*1000;
      currents[l.ref]=ma;
      if(l.kind==="c")state[l.ref]=v;
      if(l.kind==="l")state[l.ref]=ma/1000;
      if(l.kind==="led"&&ma>20)faults.add(l.ref+" 超过 20 mA 教学警戒值");
      if(l.kind==="driver"&&Math.abs(ma)>30)faults.add(l.ref+" 输出电流过大");
      if(l.kind!=="driver")readings.push([l.ref,v.toFixed(2)+" V · "+ma.toFixed(2)+" mA"])
    }
    return {currents,readings,faults:[...faults],voltage:pin=>volt(id(names.get(pin)))}
  }
  return {cpu,parts,aliases,names,external,solve,sketch,capacitive:edges.some(e=>e.f.kind==="c"||e.f.kind==="l"),dynamic:edges.length>0}
}
function silk(b){
  return bodies(b).map(c=>{
    const {x,y,ref,w,h,f}=c;
    const rect=(a,z,W,H,fill)=>`<rect x="${a}" y="${z}" width="${W}" height="${H}" rx=".45" fill="${fill}"/>`;
    let body="";
    if(f.kind==="esp")body=rect(x-11.5,y-23,23,46,"#182433")+rect(x-8,y-18,16,16,"#aebbc3")+rect(x-4,y+18,8,6,"#cad6dd")+`<text x="${x}" y="${y-9}" fill="#243242" font-size="3">ESP32</text>`;
    else if(f.kind==="led"||f.kind==="key")body=`<circle cx="${x}" cy="${y}" r="${f.kind==="key"?2.6:1.65}" fill="${f.kind==="key"?"#323c51":"#701919"}" stroke="white" stroke-width=".1"/>`;
    else if(f.kind==="passive")body=rect(x-w*.32,y-h*.33,w*.64,h*.66,"#223145aa");
    else if(f.kind!=="header")body=rect(x-w*.32,y-1,w*.64,2,f.kind==="c"?"#d4a066":"#273144");
    return `<g text-anchor="middle" font-family="sans-serif" pointer-events="none">${body}<text x="${x}" y="${y+(f.kind==="esp"?6:3.4)}" fill="#eefded" font-size="${f.kind==="esp"?2.1:1.3}">${ref}</text></g>`
  }).join("")
}
window.XCDesign={lib,spec,definition,libraryPart,libraryKind,validate,demo,nets,bodies,layout,route,drc,circuit,silk};
})();
