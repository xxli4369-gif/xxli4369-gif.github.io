// The only source of node identities is circuitGraph(). Labels are never SPICE syntax.
// A 0 V series sensor exposes branch current without changing the operating point.
const has=(keys,k)=>keys.split(" ").includes(k);
const regulators={ams33:3.3,ams50:5,lm7805:5,lm7809:9,lm7812:12,ld1117:3.3,ht7333:3.3};
const fixed={resistor220:220,resistor10k:10000,speaker8:8,dupont:.02};
import {modelCard,official} from "./studio-spice-models.js";
const diodes="1n4148 1n4001 1n4007 fr107 1n5819 ss14 ss34 1n4733 smbj bpw34 1n4001rl 1n4005 1n4148wt 1n914 1n5817 1n5818 ss16 ss32 ss36";
const transistors="2n3904 2n2222 s8050 bc547 c1815 2n3906 s8550 bc557 bc547b mmbt3904 mmbt3906 tip122 tip127";
const mosfets="2n7000 2n7002 bss138 ao3400 irfz44 irlz44 irf520 irf540 ao3401 irf9540 si2301";
const ledVF={redled:2,greenled:2.2,blueled:3.1,yellowled:2,"white-led":3.15,orangeled:2.05,uvled:3.4,amberled:2.05,pinkled:3,iceled:3,"ir-led":1.35};
export const types={R:"电阻 Ω",C:"电容 μF",L:"电感 mH",V:"直流电源 V",I:"电子负载 mA",wave:"信号源 V",D:"硅二极管",ports:"多引脚独立等效"};
export const roles={input:"高阻输入 · 10 MΩ",R:"对参考端电阻 Ω",C:"对参考端电容 pF",V:"直流输出 V",I:"消耗电流 mA"};
export function si(spec){
  const match=String(spec||"").match(/^([0-9.]+)\s*([pnuµμmkMG]?)/);
  return match?+match[1]*({p:1e-12,n:1e-9,u:1e-6,"µ":1e-6,"μ":1e-6,m:.001,k:1000,M:1e6,G:1e9}[match[2]]||1):undefined;
}
const input=(name,label,value,min=0,max=1e9)=>({name,label,value,min,max});
function identify(p){
  const k=p.model.key,s=si(p.model.spec||p.model.defaultSpec||p.model.specs?.[0]);
  if(p.model.breadboard||p.model.io==="switch"||k==="button6")return ["link","导通关系"];
  if(k==="esp")return ["board","开发板电源和输出"];
  if(k==="course-probe"||k==="course-rx")return ["probe","高阻监测端"];
  if(k==="course-load"||k==="course-bias")return ["controlled","受控恒流支路",k==="course-load"?100:1];
  if(k==="course-sense")return ["sense","电压变送器 · 10:1"];
  if(k==="course-dc")return ["V",types.V,5];
  if(/^header\d+$/.test(k))return ["link","无源排针"];
  if(k==="network")return ["network","共端排阻",s??1000];
  if(k==="bridge")return ["bridge","全波整流桥"];
  if(k==="ntc")return ["ntc","NTC · B 参数模型",10000];
  if(p.model.volts||k==="usb5v")return ["V",types.V,p.model.volts||5];
  if(k==="generator")return ["wave",types.wave,1.65];
  if(k==="spice-load")return ["I",types.I,100];
  if(k==="spice-supply")return ["V",types.V,5];
  if(has("dmm scope analyzer",k))return [k,({scope:"双通道示波器",analyzer:"逻辑分析仪",dmm:"数字万用表"})[k]];
  if(fixed[k]||has("resistor carbon r0603 r0805 r1206 cement ldr ldr5528 ntc ptc",k))return ["R",types.R,fixed[k]??s??10000];
  if(has("ceramic c0603 c0805 c1206 film cap solidcap tantalum supercap",k))return ["C",types.C,+(1e6*(s||1e-7)).toPrecision(10)];
  if(has("inductor smdcoil",k))return ["L",types.L,+(1e3*(s||1e-5)).toPrecision(10)];
  if(has("pot10k pot slider trimpot",k))return ["pot","电位器",s??10000];
  if(ledVF[k])return ["led","LED",ledVF[k]];
  if(has(diodes,k))return ["D",types.D];
  if(has(transistors,k))return ["Q","双极晶体管"];
  if(has(mosfets,k))return ["M","MOSFET"];
  if(k==="lm358")return ["amp","双运放 · 限幅近似"];
  if(regulators[k])return ["reg","稳压器 · 压差近似",regulators[k]];
  return ["unknown","暂无模型"];
}
const eqDefault={R:1000,C:.1,L:1,V:5,I:20,wave:1,D:0};
export function capture(api,settings={}){
  const overrides=api.spiceOverrides?.()||{};
  const graph=api.circuitGraph(),connected=new Set(api.wires.flat().map(t=>graph.net(t.part,t.id)));
  return [...api.parts.values()].map((part,i)=>{
    const {model,id}=part,key=model.key,options=settings[id]?.key===key?settings[id]:{};
    const pins=model.contacts.map(([p])=>[p,graph.net(id,p)]).filter(([,n])=>n!=null);
    const wired=pins.filter(([,n])=>connected.has(n));
    const board=api.spiceBoard?.(id);
    const [original,title,value]=board?["board","教学板电源和输出"]:identify(part);
    const custom=Object.hasOwn(types,options.eq)&&pins.length>=2;
    const type=custom?options.eq:original,initial=custom?eqDefault[type]:value;
    const fields=[],terminals=[];
    const common=options.common||pins.find(([s])=>/^(GND|VSS|COM|GND-R)$/.test(s))?.[0]||pins[0]?.[0];
    if(type==="ports")for(const [pin] of wired){
      if(pin===common)continue;
      const ix=pins.findIndex(([name])=>pin===name);
      const select="role"+ix;
      const role=Object.hasOwn(roles,options[select])?options[select]:"input";
      const field=role+ix;
      terminals.push({pin,role,select,field});
      if(role==="input")continue;
      const [initial,min,max]=({V:[3.3,-100,100],I:[10,0,1e4],C:[10,.01,1e9],R:[1e4,.001,1e10]})[role];
      fields.push(input(field,pin+" · "+roles[role],initial,min,max));
      if(role==="V")fields.push(input("z"+ix,pin+" · 内阻 Ω",25,.001,1e6));
    }
    if(["R","C","L","I","V","pot","wave","led","reg"].includes(type)){
      const label=({pot:"总阻值 Ω",led:"10 mA 时 Vf / V",reg:"输出 V",wave:"峰值 V"})[type]||types[type];
      fields.push(input("value",label,initial,type==="C"||type==="L"?1e-6:type==="led" ? .5 :0,
        ({R:1e10,C:1e8,L:1e6,V:100,I:10000,pot:1e8,wave:100,led:4,reg:30})[type]));
    }
    if(type==="ntc")fields.push(input("value","25 °C 阻值 Ω",initial,.01),input("beta","B 值 K",3950,1,10000));
    if(type==="network")fields.push(input("value","单路电阻 Ω",initial,.01));
    if(type==="controlled")fields.push(input("value","导通电流 mA",initial,0,10000));
    if(type==="R")fields.push(input("thermal","热阻估计 °C/W",0,0,1e5));
    if(type==="R")fields.push(input("rating","额定 W",key==="cement"?5:({r0603:.1,r0805:.125,r1206:.25})[key]||.25,.001,1e5));
    if(type==="led")fields.push(input("limit","告警 mA",20,.01,1000));
    if(type==="C"||type==="L")fields.push(input("esr","串联 Ω",type==="L" ? .1 :.01,0,10000));
    if(type==="V")fields.push(input("esr","内阻 Ω",key==="cr2032"?15:model.volts&&!key.startsWith("dc") ? .15 :.05,0,100),
      input("maxAmps","电流告警 A",key==="cr2032"?.02:2,.00001,1000));
    if(type==="wave"){
      fields.push(input("hz","频率 Hz",part.generator?.frequency||1000,.01,1e7),input("offset","偏置 V",0,-100,100),input("duty","占空比 %",50,.1,99.9));
    }
    if(type==="pot")fields.push(input("tap","滑动端 %",part.level??50,0,100));
    if(type==="D"){
      const schottky=!custom&&has("1n5819 ss14 ss34",key);
      const bv=custom?75:({"1n4001":50,"1n4007":1000,"1n4733":5.1,fr107:1000,smbj:6.4,bpw34:60})[key]??(schottky?40:75);
      fields.push(input("isat","饱和电流 A",schottky?1e-6:3e-9,1e-30,.1),input("ideality","理想因子 N",schottky?1.15:1.8,.1,10),
        input("series","串联电阻 Ω",.25,0,1e4),input("breakdown","反向击穿模型 BV / V",bv,.1,5000),
        input("cap","零偏结电容 pF",5,0,1e5),input("tt","渡越时间 ns",5,0,1e7));
    }
    if(type==="Q")fields.push(input("beta","β",150,1,1000));
    if(type==="M"){
      fields.push(input("vto","阈值绝对值 V",key.startsWith("irf")?3:1.5,.1,10));
      fields.push(input("kp","跨导参数 A/V²",key.startsWith("ao")?32:key.startsWith("irf")?8:.08,.00001,1e4));
      fields.push(input("series","源漏串联电阻 Ω",key.startsWith("ao")?.01:.06,0,1e3));
    }
    const values={};
    for(const f of fields){
      const v=options[f.name]??overrides[id]?.[f.name];
      values[f.name]=Number.isFinite(v)&&v>=f.min&&v<=f.max?v:f.value;
    }
    const shape=options.shape||part.generator?.shape||"sine";
    const actual=values.value!==undefined&&values.value!==initial?"（仿真 "+values.value+" "+fields[0].label.split(" ").at(-1)+"）":"";
    return {id,key,board,terminals,common,label:"#"+(i+1)+" "+part.label+actual,pins,wired,type,original,custom,fields,values,
      title:custom?"自定 · "+types[type]:title,shape,mode:options.mode||"volts",
      first:options.first||pins[0]?.[0],last:options.last||pins[1]?.[0],outputs:type==="board"?api.spicePins(id,settings.panel?.replay&&settings.panel?.mode==="tran"):{}};
  });
}
export function stamp(parts){
  return JSON.stringify(parts.map(p=>[p.id,p.key,p.wired,p.type,p.values,p.mode,p.shape,p.first,p.last,Object.entries(p.outputs).map(([pad,s])=>[pad,s.epoch??s])]));
}
function timedWave(live,ms,hz,low,high,shape,duty){
  const start=live.timeUs/1e6,end=ms/1000,phase=start*hz%1;
  if(shape==="sine")return "SIN("+[(low+high)/2,(high-low)/2,hz,0,0,phase*360].join(" ")+")";
  if(hz*end>100)throw Error("联仿时段包含过多波形，请缩短程序延时或降低信号频率。");
  const rise=Math.min(1e-8*hz,.0001);
  const points=shape==="triangle"?[[0,low],[.5,high],[1,low]]:
    shape==="sawtooth"?[[0,low],[1-rise,high],[1,low]]:
    [[0,high],[duty-rise,high],[duty,low],[1-rise,low],[1,high]];
  function value(f){
    const x=f%1,i=points.findIndex(([p])=>p>x);
    if(i<1)return points[0][1];
    const [a,y]=points[i-1],[b,z]=points[i];return y+(z-y)*(x-a)/(b-a);
  }
  const pairs=[0,value(phase)];
  for(let n=0;n<=Math.ceil(end*hz);n++)for(const [pos,v] of points.slice(1)){
    const t=(n+pos-phase)/hz;
    if(t>1e-15&&t<end-1e-15)pairs.push(t,v);
  }
  pairs.push(end,value(phase+end*hz));return "PWL("+pairs.join(" ")+")";
}
export function makeCircuit(parts,opts={}){
  const mode=opts.mode||"op",ms=Number(opts.ms??10),temp=Number(opts.temp??27),low=Number(opts.low??10),high=Number(opts.high??1e6);
  if(!(temp>=-55&&temp<=150)||mode==="tran"&&!(ms>=.001&&ms<=10000)||mode==="ac"&&!(low>=.01&&low<high&&high<=1e9))throw Error("检查时长、温度或频率上下限。");
  const active=parts.filter(p=>p.wired.length&&p.type!=="link"),warnings=[],blocking=[];
  if(!active.length)throw Error("请先在画布连接电源与负载，或从示例开始。");
  if(active.length>120)throw Error("单次分析支持至多 120 个已连接器件，请拆分电路。");
  const names=new Map(),ports=new Map(),edges=[],channels=[],sources=[],meters=[],body=[],models=new Map();
  const ground=p=>p.custom?p.pins.find(([pin])=>pin===p.last)?.[1]:p.pins.find(([pin])=>[p.board?.gnd,"GND-R","GND","− 负极","COM"].includes(pin))?.[1]||p.pins.find(([pin])=>pin===p.last)?.[1];
  const isSource=p=>["board","V","wave"].includes(p.type)||p.type==="ports"&&p.terminals.some(t=>t.role==="V");
  const pos=active.find(p=>p.id===opts.excite&&isSource(p))||active.find(p=>p.type==="wave")||active.find(p=>p.type==="V")||active.find(isSource);
  const ref=pos?.type==="ports"?pos.pins.find(([s])=>s===pos.common)?.[1]:pos?ground(pos):active.find(p=>p.type==="dmm")?.pins.find(([pin])=>pin==="COM")?.[1];
  if(!ref)throw Error("未找到参考地。接入直流电源、信号发生器，或在断电电路接上万用表测电阻。");
  const map=new Map([[ref,"0"]]),vendor=new Map(),provenance=[],storage=[];
  const live=opts.live;
  // Independent capacitor voltages and inductor currents survive MCU time slices.
  function reactive(type,a,b,value,id,current){
    let ic="";
    if(live){
      storage.push({id,type,a,b,current});
      ic=" IC="+spiceValue(live.memory.get(id)??0);
    }
    line(type,a,b,value+ic);
  }
  let seq=0;
  const tag=()=>++seq;
  const internal=()=>"s"+tag();
  function island(a,b){if(a!==b)edges.push([a,b])}
  function put(a,b,label,owner,kind,attrs={}){
    const k=tag(),tap=internal();
    body.push("V"+k+" "+a+" "+tap+" 0");
    channels.push({label,a,b,current:"i(v"+k+")",kind,owner:owner.id,...attrs});
    island(a,b);return tap;
  }
  const line=(t,a,b,v)=>body.push(t+tag()+" "+a+" "+b+" "+v);
  const resistor=(a,b,R)=>line("R",a,b,Math.max(1e-6,R));
  const spiceValue=x=>{if(!Number.isFinite(x))throw Error("参数必须是有限数值。");return Number(x.toPrecision(10)).toString()};
  for(const p of active){
    const {key,id,type,label,values:v}=p;
    const net=pin=>{
      const n=p.pins.find(([s])=>s===pin)?.[1];
      if(!n)throw Error(label+" 缺少端子 "+pin);
      if(!map.has(n))map.set(n,"n"+map.size);
      const token=map.get(n);
      const title=label+" · "+pin;
      if(!names.has(token))names.set(token,title);
      ports.set(title,token);
      return token;
    };
    const used=pin=>p.wired.some(([s])=>s===pin);
    const requirePins=(...pins)=>{
      const absent=pins.filter(pin=>!used(pin));
      if(absent.length)blocking.push(label+" 缺少连接 "+absent.join("、"));
    };
    const source=(a,b,dc,res,wave,desc,ac=false,kind="source",pad)=>{
      if(a===b){blocking.push(desc+" 正负端短接，断电后请先分开节点。");return}
      const tap=put(a,b,desc,p,kind,{rating:kind==="gpio" ? .02 :v.maxAmps||2,pad});
      const output=res?internal():tap;
      if(res)resistor(tap,output,res);
      const transient=wave||(opts.step&&mode==="tran"?"PULSE(0 "+dc+" 0 1n 1n "+(ms/500)+" "+(ms/250)+")":"");
      line("V",output,b,"DC "+spiceValue(dc)+" AC "+(ac?1:0)+(transient?" "+transient:""));
      sources.push({a,b,dc,desc,ac,res});
    };
    if(type==="unknown"){
      blocking.push(label+" 暂无可用电气模型。请断开它，或在模型与参数中选择两端或多引脚等效。");continue;
    }
    if(type==="ports"){
      requirePins(p.common);
      const g=net(p.common);
      if(p.terminals.length>32||!p.terminals.length)throw Error(label+" 请选择已接线的参考端，并连接 1 至 32 个其他引脚。");
      let ac=p===pos;
      for(const {pin,role,field} of p.terminals){
        const a=net(pin),desc=label+" · "+pin;
        if(role==="V"){
          source(a,g,v[field],v["z"+field.slice(1)],"",desc,ac);ac=false;
        }else if(role==="input"){
          meters.push({owner:id,a,b:g,label:desc});island(a,g);resistor(a,g,1e7);
        }else if(a===g)warnings.push(desc+" 与参考端同节点，已旁路。");
        else{
          const t=put(a,g,desc,p,role);
          if(role==="R")resistor(t,g,v[field]);
          if(role==="C"){reactive("C",t,g,spiceValue(v[field]*1e-12),id+":"+field);resistor(t,g,1e12)}
          if(role==="I"){
            const V=n=>n==="0"?"0":"v("+n+")";
            line("B",t,g,"i="+spiceValue(v[field]/1000)+"*max(0,min(1,("+V(t)+"-"+V(g)+")/0.5))");
          }
        }
      }
      warnings.push(label+" 使用自定独立端口，仅模拟相对于 "+p.common+" 的负载或激励，未模拟内部逻辑、供电联动或协议。");continue;
    }
    if(type==="board"){
      const cfg=p.board||{gnd:"GND-R",supply:"3V3",volts:3.3},g=net(cfg.gnd),rail=cfg.volts;
      if(!cfg.training&&!used("GND-R")&&!used("GND-L"))blocking.push(label+" 需要连接 GND 作为回流路径。");
      let ac=p===pos;
      const supplies=cfg.training?[[cfg.supply,rail]]:[["3V3",3.3],["VIN",5]];
      for(const [pin,voltage] of supplies)if(used(pin)){
        source(net(pin),g,voltage,.08,"",label+" · "+pin,ac);ac=false;
      }
      for(const [pin] of p.wired){
        if([cfg.supply,cfg.gnd,"VIN","GND-L","GND-R"].includes(pin))continue;
        const out=p.outputs[pin],a=net(pin);
        if(!out){
          resistor(a,g,1e8);island(a,g);
          if(live?.pullups.has(pin)){
            if(pin==="VP"||pin==="VN"||/^D3[45]$/.test(pin))throw Error(pin+" 没有内置上拉，请接入外部上拉电阻。");
            const up=internal();line("V",up,g,"3.3");resistor(up,a,45000);
          }else if(!live)warnings.push(label+" · "+pin+" 无运行中的输出，按高阻输入处理。");
          meters.push({owner:id,pad:pin,label:label+" · "+pin,a,b:g,gpio:true,rail});continue;
        }
        const duty=out.level,T=1/(out.hz||1000);
        if(!(duty>=0&&duty<=1&&T>0&&Number.isFinite(T)))throw Error(label+" · "+pin+" 输出超出有效范围。");
        const rise=Math.min(1e-8,T*Math.min(duty,1-duty)*.1);
        let wave=duty>0&&duty<1?"PULSE(0 "+rail+" 0 "+spiceValue(rise)+" "+spiceValue(rise)+" "+spiceValue(T*duty-rise)+" "+spiceValue(T)+")":"";
        if(out.trace?.length&&mode==="tran"){
          const trace=out.trace.filter(([t])=>Number.isFinite(t)&&t>=0&&t<=ms*1000);
          const pairs=[[0,trace[0]?.[0]===0?trace[0][1]*3.3:0]];
          for(const [us,bit] of trace){
            if(!us)continue;
            const time=us*1e-6;
            pairs.push([time-1e-8,pairs.at(-1)[1]],[time,bit*3.3]);
          }
          wave="PWL("+pairs.flat().map(spiceValue).join(" ")+")";
          warnings.push("GPIO 回放使用本次运行从启动起已采集的 digitalWrite 边沿（全板最多 512 条）。同一仿真时刻合并，最后一个边沿后保持电平。");
        }else if(wave){
          if(mode==="tran"&&ms/1000/T>100)blocking.push(label+" · "+pin+" 超过 100 周期，请缩短观察时长。");
          warnings.push(mode==="tran"?(out.hz?"按输出频率回放 PWM。":"未指定 PWM 频率，按 1 kHz 估算。"):"PWM 按平均电压分析，非线性负载请使用瞬态分析。");
        }
        if(live&&wave)wave=timedWave(live,ms,1/T,0,rail,"square",duty);
        source(a,g,rail*duty,25,wave,label+" · "+pin,ac,"gpio",pin);ac=false;
      }
      if(!live)warnings.push(label+" 使用 "+rail+" V 供电及运行输出快照，GPIO 输出阻抗按 25 Ω 估算。未模拟处理器内部、端口弱上拉或总线协议。");continue;
    }
    if(type==="probe"){
      const pad=key==="course-rx"?"RX":"IN";requirePins(pad,"GND");
      const a=net(pad),b=net("GND");resistor(a,b,1e7);island(a,b);
      meters.push({a,b,owner:id,label:label+" · "+pad});continue;
    }
    if(type==="network"){
      requirePins("COM");const b=net("COM");
      for(const [s] of p.wired)if(s!=="COM"){
        const a=net(s);if(a!==b)resistor(put(a,b,label+" · "+s,p,"R"),b,v.value);
      }
      continue;
    }
    if(type==="bridge"){
      requirePins("AC1","AC2","+","-");
      const plus=net("+"),minus=net("-");
      models.set("rect","D(Is=3e-9 N=1.8 Rs=.25 Cjo=5p Tt=2u Bv=600)");
      for(const s of ["AC1","AC2"]){
        const a=net(s);
        for(const [f,t,d] of [[a,plus,s+" → +"],[minus,a,"− → "+s]]){
          if(f!==t)line("D",put(f,t,label+" · "+d,p,"D"),t,"rect");
        }
      }
      warnings.push("整流桥采用四只通用硅二极管，未模拟封装热耦合。");continue;
    }
    if(type==="controlled"||type==="sense"){
      const V=n=>n==="0"?"0":"v("+n+")",difference=(a,b)=>"("+V(a)+"-"+V(b)+")";
      const g=net("GND");requirePins("GND");
      if(type==="sense"){
        requirePins("IN+","IN-","OUT");
        const a=net("IN+"),b=net("IN-"),t=put(net("OUT"),g,label+" · OUT",p,type);
        resistor(a,b,1e7);island(a,b);line("B",t,g,"v=0.1*"+difference(a,b));continue;
      }
      const bias=key==="course-bias",plus=bias?"VCC":"IN+",minus=bias?"OUT":"IN-";
      requirePins(plus,minus,"EN");
      const a=net(plus),b=net(minus),enable=net("EN"),t=put(a,b,label,p,type);
      resistor(enable,g,1e6);island(enable,g);
      line("B",t,b,"i="+spiceValue(v.value/1000)+"*max(0,min(1,"+difference(t,b)+"/0.5))*("+difference(enable,g)+">1.65)");
      resistor(t,b,1e9);
      warnings.push(label+" 在 EN 高于 1.65 V 时导通，端压低于 0.5 V 时按比例降流。");continue;
    }
    if(["scope","analyzer","dmm"].includes(type)){
      const probe=(positive,negative,name,logical=false)=>{
        if(!used(positive)&&!used(negative))return;
        requirePins(positive,negative);
        const a=net(positive),b=net(negative);
        meters.push({owner:id,a,b,label:label+" · "+name,logical});
        resistor(a,b,type==="scope"?1e6:1e7);island(a,b);
        if(type==="scope")reactive("C",a,b,"15p",id+":"+positive);
      };
      if(type==="scope"){
        probe("CH1","GND1","CH1");probe("CH2","GND2","CH2");
        if(used("EXT"))warnings.push("未模拟示波器外部触发。");
      }else if(type==="analyzer"){
        for(let j=0;j<8;j++)if(used("D"+j))probe("D"+j,"GND","D"+j,true);
      }else{
        const ammeter=used("mA")||used("10A");
        if([used("mA"),used("10A"),used("VΩ")].filter(Boolean).length!==1)blocking.push(label+" 请使用 COM 和一个量程端子。");
        if(ammeter){
          const pin=used("mA")?"mA":"10A";
          requirePins(pin,"COM");const a=net(pin),b=net("COM");
          const t=put(a,b,label+" · "+pin,p,"ammeter",{rating:pin==="mA" ? .2 :10});resistor(t,b,pin==="mA"?1:.01);
        }else if(p.mode==="ohms"){
          if(pos||mode!=="op")blocking.push("电阻档仅可在断电时使用直流分析。请断开所有电源。");
          requirePins("VΩ","COM");const a=net("VΩ"),b=net("COM");
          line("I",b,a,.0001);meters.push({owner:id,label:label+" · 电阻档",a,b,ohms:true});island(a,b);
        }else probe("VΩ","COM","电压档");
      }
      continue;
    }
    const spec=!p.custom&&official(key);
    if(spec&&opts.library?.loaded.has(key)){
      const card=modelCard(key,temp);
      vendor.set(key,card.definition);
      const pads=type==="D"?["A","K"]:type==="Q"?["C","B","E"]:["D","G","S"];
      requirePins(...pads);
      const nodes=pads.map(net),end=nodes.at(-1);
      if(nodes.length===3)island(nodes[1],end);
      nodes[0]=put(nodes[0],end,label,p,type);
      body.push(card.element+tag()+" "+nodes.join(" ")+" "+card.name);
      provenance.push(label+" · onsemi "+spec.name+" · "+spec.card+" · "+spec.hash.slice(0,10));
      continue;
    }
    if(spec){
      const detail=opts.library?.errors.get(key);
      if(key==="tip122"||key==="tip127")throw Error(label+" 需要达林顿原厂子电路。"+(detail||"请启用原厂模型。"));
      warnings.push(label+" 使用通用模型。"+(detail||""));
    }
    if(type==="Q"||type==="M"){
      const isQ=type==="Q",pnp=has("2n3906 mmbt3906 s8550 bc557 ao3401 irf9540 si2301",key);
      const pins=isQ?["C","B","E"]:["D","G","S"];requirePins(...pins);
      const [a,b,c]=pins.map(net);
      const t=put(a,c,label,p,type);island(b,c);
      const name="mod"+tag();
      if(isQ){
        models.set(name,(pnp?"pnp":"npn")+"(Is=1e-14 Bf="+v.beta+" Vaf=80 Cje=15p Cjc=5p Tf=500p)");
        body.push("Q"+tag()+" "+[t,b,c,name].join(" "));
      }else{
        models.set(name,(pnp?"pmos":"nmos")+"(level=1 vto="+(pnp?-v.vto:v.vto)+" kp="+v.kp+" lambda=.02 rd="+v.series/2+" rs="+v.series/2+")");
        body.push("M"+tag()+" "+[t,b,c,c,name].join(" ")+" W=1u L=1u");
      }
      warnings.push("三极管和 MOSFET 使用极性对应的通用模型，请核对实物增益、导通电阻和额定值。");
      continue;
    }
    if(type==="amp"||type==="reg"){
      const amp=type==="amp",plus=amp?"V+":"IN",minus=amp?"V-":"GND";
      requirePins(plus,minus);
      const vp=net(plus),g=net(minus);
      const V=n=>n==="0"?"0":"v("+n+")";
      island(vp,g);resistor(vp,g,1e6);
      for(const n of amp?[1,2]:[0]){
        const pin=amp?"OUT"+n:"OUT";
        if(amp&&!used(pin)&&!used("IN"+n+"+")&&!used("IN"+n+"-"))continue;
        requirePins(pin);
        const out=net(pin),t=put(out,g,label+" · "+pin,p,type),driver=internal();
        let expr=String(v.value),margin=key.startsWith("lm78")?2:1.2;
        if(amp){
          const a="IN"+n+"+",b="IN"+n+"-";requirePins(a,b);
          const i=net(a),j=net(b);island(i,g);island(j,g);
          resistor(i,g,1e8);resistor(j,g,1e8);expr="100000*("+V(i)+"-"+V(j)+")";margin=1.5;
        }
        line("B",driver,g,"v=max(0,min("+expr+","+V(vp)+"-"+V(g)+"-"+margin+"))");
        resistor(t,driver,amp?10:.1);
        // Mirror the delivered load current into the positive supply. The sensor
        // at the output is oriented into the device, so reverse its sign.
        const sensor=channels.at(-1).current.slice(2,-1);
        line("F",vp,g,sensor+" -1");
      }
      warnings.push("稳压器和运放采用限幅及负载电流回馈模型，适合向负载供电。未模拟静态功耗、吸收电流时的供电分配、频宽和保护。");continue;
    }
    if(type==="pot"){
      const pins=key==="pot10k"?["GND","SIG","VCC"]:["A","W","B"];
      const [a,t,b]=pins.map(net);
      island(a,t);island(t,b);
      resistor(a,t,Math.max(.001,v.value*v.tap/100));
      resistor(t,b,Math.max(.001,v.value*(1-v.tap/100)));continue;
    }
    // Catalog layouts may list cathode first. Use terminal identity for polarity.
    const pad=pattern=>p.pins.find(([s])=>pattern.test(s))?.[0];
    const diode=type==="led"||type==="D";
    const first=p.custom?p.first:key==="usb5v"?"5V":type==="wave"?"OUT":type==="V"?"+ 正极":
      (diode?pad(/^A$|阳极/):pad(/^\+$|^IN\+$/))||p.first;
    const last=p.custom?p.last:key==="usb5v"||type==="wave"?"GND":type==="V"?"− 负极":
      (diode?pad(/^K$|阴极/):pad(/^-$|^IN-$/))||p.last;
    if(p.custom){
      if(first===last||p.wired.some(([s])=>s!==first&&s!==last))blocking.push(label+" 两端等效只能保留所选的两个端子。");
      warnings.push(label+" 使用用户指定的两端等效。");
    }
    requirePins(first,last);
    const a=net(first),b=net(last);
    if(type==="V"||type==="wave"){
      let wave="",dc=v.value;
      if(type==="wave"){
        dc=v.offset;
        const T=1/v.hz,L=dc-v.value,H=dc+v.value;
        if(p.shape==="sine")wave="SIN("+dc+" "+v.value+" "+v.hz+")";
        else{
          const rise=p.shape==="triangle" ? .499 :p.shape==="sawtooth" ? .998 :.0001;
          const fall=p.shape==="triangle" ? .499 :.0001,width=p.shape==="square"?v.duty/100:.0001;
          wave="PULSE("+[L,H,0,T*rise,T*fall,T*width,T].map(spiceValue).join(" ")+")";
        }
        if(mode==="tran"&&v.hz*ms/1000>100)blocking.push(label+" 超过 100 周期，请缩短观察时长。");
        else if(live)wave=timedWave(live,ms,v.hz,L,H,p.shape,v.duty/100);
      }
      source(a,b,dc,type==="wave"?50:v.esr,wave,label,p===pos);
      continue;
    }
    if(a===b){warnings.push(label+" 两端在同一节点，已被导线旁路。");continue}
    const t=put(a,b,label,p,type,{rating:v.rating,thermal:v.thermal,limit:v.limit,vf:type==="led"?v.value:null,polar:has("cap solidcap tantalum supercap",key)});
    if(has("ldr ldr5528 ptc speaker8",key)&&!p.custom)warnings.push(label+" 仅按设定电阻计算，未模拟光、热或机械反馈。");
    if(type==="ntc")resistor(t,b,v.value*Math.exp(v.beta*(1/(273.15+temp)-1/298.15)));
    else if(type==="R")resistor(t,b,v.value);
    else if(type==="C"||type==="L"){
      const m=v.esr?internal():t;
      if(v.esr)resistor(t,m,v.esr);
      reactive(type,m,b,spiceValue(v.value*(type==="C"?1e-6:.001)),id,channels.at(-1).current);
    }else if(type==="I"){
      const voltage=n=>n==="0"?"0":"v("+n+")";
      line("B",t,b,"i="+spiceValue(v.value/1000)+"*max(0,min(1,("+voltage(t)+"-"+voltage(b)+")/0.5))");
    }else if(type==="led"||type==="D"){
      const name="diode"+tag();
      const sat=type==="led"?.01/Math.expm1((v.value-.05)/(.025865*2)):0;
      models.set(name,type==="led"?"D(Is="+spiceValue(sat)+" N=2 Rs=5 Cjo=20p Bv=6 Ibv=1m)":
        "D(Is="+spiceValue(v.isat)+" N="+v.ideality+" Rs="+v.series+" Cjo="+spiceValue(v.cap*1e-12)+" Tt="+spiceValue(v.tt*1e-9)+" Bv="+v.breakdown+")");
      line("D",t,b,name);warnings.push("二极管、LED 使用近似模型。LED 正向压降以 10 mA 为参考。");
    }
  }
  if(blocking.length)throw Error([...new Set(blocking)].join("\n"));
  if(channels.length+meters.length>300||names.size>360)throw Error("测量节点过多，请分段分析。");
  if(!live&&!sources.length&&!meters.some(m=>m.ohms))throw Error("缺少有效电源，请将电源正负极接到电路。");
  if(!channels.length&&!meters.length)throw Error("未发现可以测量的支路。");
  for(const c of channels.filter(c=>c.kind==="ammeter")){
    if(sources.some(s=>s.a===c.a&&s.b===c.b||s.a===c.b&&s.b===c.a))throw Error(c.label+" 电流档跨接电源，请断电后把表串入负载支路。");
  }
  if(meters.filter(m=>m.ohms).length>1)throw Error("多个电阻档的测试电流会互相影响。请只保留一只表测电阻。");
  if(meters.some(m=>m.ohms))warnings.push("电阻档采用 100 μA 直流测试电流。读数包含并联路径，非线性器件仅反映该工作点。");
  for(let i=0;i<sources.length;i++)for(const peer of sources.slice(i+1)){
    const s=sources[i];
    if((s.a===peer.a&&s.b===peer.b)||(s.a===peer.b&&s.b===peer.a)){
      if(!s.res&&!peer.res)throw Error("两个理想电压源并联，请设置实际内阻或移除重复电源。");
      warnings.push(s.desc+" 和 "+peer.desc+" 输出端直接相连，请核对反灌电流和输出冲突。");
    }
  }
  const joined=new Set(["0"]);
  for(let j=0;j<edges.length;j++){
    const size=joined.size;
    for(const [a,b] of edges){if(joined.has(a))joined.add(b);if(joined.has(b))joined.add(a)}
    if(joined.size===size)break;
  }
  const missing=[...names].filter(([n])=>!joined.has(n));
  if(missing.length)throw Error("存在与参考地隔离的电路，请检查回路。"+missing[0][1]);
  if(mode==="ac"&&!sources.some(s=>s.ac))throw Error("请选择交流激励源。");
  const stride=ms/(live?32000:1000000);
  const analysis=mode==="op"?".op":mode==="ac"?".ac dec 36 "+low+" "+high:".tran "+stride+" "+ms/1000+" 0 "+stride+(live?" uic":"");
  const deck=["* XC circuit",...body,...vendor.values(),...[...models].map(([name,m])=>".model "+name+" "+m),".temp "+temp,".options reltol=0.0001",analysis,".end",""].join("\n");
  return {mode,temp,deck,channels,meters,ports:[...ports],names:[...names],warnings:[...new Set(warnings)],sources,provenance,storage};
}
