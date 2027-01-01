// The time mesh is adaptive. Weight power and RMS by elapsed time, not by samples.
export const pretty=(x,unit="")=>{
  if(!Number.isFinite(x))return "—";
  const a=Math.abs(x);
  const [k,s]=a>=1e6?[1e6,"M"]:a>=1000?[1000,"k"]:a<1e-11?[1,""]:a<1e-6?[1e-9,"n"]:a<.001?[1e-6,"μ"]:a<1?[.001,"m"]:[1,""];
  return String(a<1e-11?0:+(x/k).toPrecision(5))+" "+s+unit;
};
export function stats(values,x){
  let min=Infinity,max=-Infinity,mean=0,square=0;
  for(let i=0;i<values.length;i++){
    const v=values[i];min=Math.min(min,v);max=Math.max(max,v);
    if(i){const dt=x[i]-x[i-1],u=values[i-1];mean+=(u+v)*dt/2;square+=(u*u+u*v+v*v)*dt/3}
  }
  const span=x.at(-1)-x[0];
  return {min,max,mean:span?mean/span:values[0],rms:span?Math.sqrt(square/span):Math.abs(values[0]),peak:Math.max(Math.abs(min),Math.abs(max))};
}
// Linear interpolation avoids counting irregular samples as equal time bins.
export function crossings(signal,x,rising=true){
  const level=(signal.max+signal.min)/2,edges=[],y=signal.y;
  if(signal.max-signal.min<1e-8)return edges;
  for(let i=1;i<x.length;i++){
    if(!(rising?y[i-1]<level&&y[i]>=level:y[i-1]>level&&y[i]<=level))continue;
    const time=x[i-1]+(x[i]-x[i-1])*(level-y[i-1])/(y[i]-y[i-1]);
    edges.push({time,i});
  }
  return edges;
}
export function period(signal,x){
  const edges=crossings(signal,x);
  return edges.length>1?(edges.at(-1).time-edges[0].time)/(edges.length-1):null;
}
export function nextState(plan,raw){
  const index=new Map(raw.names.map((n,i)=>[n,i]));
  const end=key=>key==="v(0)"?0:raw.data[index.get(key)]?.at(-1);
  const memory=new Map();
  for(const {type,id,a,b,current} of plan.storage){
    const state=type==="C"?end("v("+a+")")-end("v("+b+")"):end(current);
    if(!Number.isFinite(state))throw Error("无法延续 "+id+" 的储能状态。");
    memory.set(id,state);
  }
  return memory;
}
export function interpret(plan,raw,threshold=1.65){
  const {names,data,imag,count}=raw,ac=plan.mode==="ac",x=plan.mode==="op"?[0]:data[0];
  if(!count||plan.mode==="tran"&&x.at(-1)<Number(plan.deck.match(/^\.tran \S+ (\S+)/m)?.[1])*.999)throw Error("仿真提前中止，请检查电路稳定性。");
  if(ac&&count<2)throw Error("扫频区间太窄，请增大终止频率。");
  const zero=new Float64Array(count),index=new Map(names.map((name,i)=>[name,i]));
  const vector=(key,complex=false)=>{
    if(key==="v(0)")return zero;
    if(!index.has(key))throw Error("缺少测量通道 "+key+"，请检查电路。");
    return (complex?imag:data)[index.get(key)];
  };
  const diff=(a,b,complex)=>{const va=vector("v("+a+")",complex),vb=vector("v("+b+")",complex);return va.map((v,i)=>v-vb[i])};
  const signals=[],alerts=[],rows=[],logic=[];
  const add=(label,unit,re,im)=>{
    const y=ac?re.map((v,i)=>Math.hypot(v,im[i])):re;
    const z={label,unit,y,phase:ac?re.map((v,i)=>Math.atan2(im[i],v)*180/Math.PI):null,...stats(y,x)};
    signals.push(z);return z;
  };
  const voltage=(a,b,label)=>add(label,"V",diff(a,b),ac&&diff(a,b,true));
  for(const m of plan.meters){
    const s=m.ohms?add(m.label,"Ω",diff(m.a,m.b).map(y=>y*10000)):voltage(m.a,m.b,m.label);
    if(m.logical&&!ac)logic.push({...s,bits:s.y.map(y=>+(y>=threshold))});
    if(m.gpio&&!ac&&(s.max>m.rail+.001||s.min<-.001))alerts.push(m.label+" 超出 0–"+m.rail+" V 教学范围，请核对分压和电平转换。");
    rows.push({...m,voltage:s,kind:"probe"});
  }
  for(const c of plan.channels){
    const v=voltage(c.a,c.b,c.label+" · 压差"),i=add(c.label+" · 电流","A",vector(c.current),ac&&vector(c.current,true));
    const power=ac?null:add(c.label+" · 支路功率","W",v.y.map((y,n)=>y*i.y[n]));
    rows.push({...c,voltage:v,amps:i,power});
    if(ac)continue;
    if(c.thermal>0){
      const estimated=plan.temp+c.thermal*power.mean;
      alerts.push(c.label+" 按设定热阻估算稳态温度 "+estimated.toFixed(1)+" °C，未模拟瞬时温升和热反馈。");
    }
    if(c.kind==="R"&&power.mean>c.rating)alerts.push(c.label+" 平均功率 "+pretty(power.mean,"W")+" 超过设定的 "+pretty(c.rating,"W")+"，请提高额定功率或降低电流。");
    if(c.limit&&i.max>c.limit/1000)alerts.push(c.label+" 峰值 "+pretty(i.max,"A")+" 超过 "+c.limit+" mA 告警值，请增加串联限流电阻。");
    if(c.kind==="led"&&v.min<-.5||c.polar&&v.min<-.1)alerts.push(c.label+" 出现反向电压 "+pretty(v.min,"V")+"，请核查极性。");
    if(["gpio","ammeter"].includes(c.kind)&&i.peak>c.rating)alerts.push(c.label+" 峰值电流 "+pretty(i.peak,"A")+" 超过 "+pretty(c.rating,"A")+"，请检查限流和接线。");
    if(c.kind==="source"&&i.peak>c.rating*1.00001)alerts.push(c.label+" 峰值电流 "+pretty(i.peak,"A")+" 超过告警值 "+pretty(c.rating,"A")+"，请核对内阻与电源限流能力。");
  }
  for(const [net,name] of plan.names)if(net!=="0")voltage(net,"0",name+" · 对地");
  if(raw.warnings.length)alerts.push("求解器报告收敛警告，读数需复核。");
  return {x,rows,signals,alerts,logic,ac,threshold,probe:(a,b)=>voltage(a,b,"表笔差分")};
}
// Use the actual sample times. ngspice takes smaller steps near fast transitions.
export function decode({logic,x},mode,baud){
  const groups=new Map(),uart=mode==="uart",i2c=mode==="i2c";
  for(const {label,bits} of logic){
    const match=label.match(/^(.+) · D([0-7])$/);
    if(!match)continue;
    if(!groups.has(match[1]))groups.set(match[1],[]);
    groups.get(match[1])[+match[2]]=bits;
  }
  if(uart&&!(baud>=1&&baud<=1e7))return "请设置有效的 UART 波特率。";
  const hex=n=>"0x"+n.toString(16).padStart(2,"0").toUpperCase();
  return [...groups].map(([label,[clock,data]])=>{
    const frames=[],prefix=label+"　";
    if(!clock||!uart&&!data)return prefix+"请接入 "+(uart?"D0":"D0 和 D1")+" 与 GND。";
    let value=0,count=0,active=!i2c,warning="";
    for(let i=1;i<x.length&&frames.length<32;i++){
      if(uart){
        if(!clock[i-1]||clock[i])continue;
        const start=x[i],bit=1/baud;
        if(start+9.5*bit>x.at(-1)){warning="末帧不完整";break}
        let j=i;value=0;
        for(let k=0;k<10;k++){
          const target=start+(k+.5)*bit;
          while(j+1<x.length&&x[j+1]<=target)j++;
          if(target-x[j]>bit*.5||x[j]-x[j-1]>bit*.5)return prefix+"采样不足，请缩短观察时长或核对波特率。";
          if(k===0&&clock[j]||k===9&&!clock[j]){warning="起始位或停止位异常";break}
          if(k>0&&k<9)value|=clock[j]<<(k-1);
          if(k===9)frames.push(hex(value));
        }
        i=j;continue;
      }
      if(i2c&&clock[i]&&clock[i-1]&&data[i]!==data[i-1]){
        active=!data[i];count=value=0;continue;
      }
      if(!active||clock[i-1]||!clock[i])continue;
      if(data[i]!==data[i-1])return prefix+"时钟和数据同时跳变，无法可靠解码。";
      if(count<8){value=(value<<1)|data[i];count++;if(count<8||i2c)continue}
      frames.push(hex(value)+(i2c?(data[i]?" NACK":" ACK"):""));
      count=value=0;
    }
    return prefix+[frames.join(" ")||"未检测到完整帧",warning,frames.length===32?"仅显示前 32 字节":""].filter(Boolean).join(" · ");
  }).join("\n");
}
export function answer(plan,r,question="",cursor=0){
  const led=/LED|灯/i.test(question),tips=[],op=plan.mode==="op";
  let picked=r.rows;
  if(led)picked=r.rows.filter(row=>row.kind==="led");
  else if(/电阻|限流/.test(question))picked=r.rows.filter(row=>row.kind==="R");
  const at=cursor>=0&&cursor<r.x.length?cursor:0;
  if(!r.ac)for(const row of r.rows.filter(s=>s.kind==="led")){
    if(row.voltage.max<=0&&row.voltage.min<-.5)tips.push(row.label+" 阴极电位更高，先检查 A/K 方向。");
    else if(row.amps.max<1e-5)tips.push(row.label+" 正向电流不足 10 μA。检查两端是否等电位、供电、GPIO 输出及回流路径。");
    else if(led)tips.push(row.label+" 有正向电流，峰值 "+pretty(row.amps.max,"A")+"。若画布仍不亮，请核实工作台程序已运行，SPICE 为独立分析。");
  }
  if(op&&/限流|电阻|过流|发热|灯|LED/i.test(question)&&plan.channels.length===3&&plan.sources.length===1){
    const supply=plan.sources[0],lamp=r.rows.find(c=>c.kind==="led"),resistor=r.rows.find(c=>c.kind==="R");
    if(lamp&&resistor&&lamp.amps.mean>0&&lamp.limit>=10&&lamp.b===supply.b&&[resistor.a,resistor.b].sort().join()===[supply.a,lamp.a].sort().join()){
      const ohms=Math.ceil((supply.dc-lamp.vf)/.01);
      if(ohms>0)tips.push("按 10 mA 和设定正向压降 "+lamp.vf+" V 粗估，串联电阻约 "+ohms+" Ω（忽略源内阻）。按器件手册确认允许电流，先选较大的标准阻值再复测。");
    }
  }
  if(plan.mode==="tran"&&/波形|频率|周期|游标|诊断/.test(question)){
    const signal=r.rows.find(row=>row.kind==="probe")?.voltage||r.rows[0]?.voltage;
    if(signal){
      const T=period(signal,r.x);
      tips.push(signal.label+" 峰峰值 "+pretty(signal.max-signal.min,"V")+
        (T?"，按中点上升沿估算频率 "+pretty(1/T,"Hz"):"，不足两个有效上升沿，无法判断频率。"));
    }
  }
  if(r.ac){
    const probe=r.rows.find(c=>c.label.endsWith(" · CH2"))||r.rows.find(c=>c.kind==="probe")||r.rows.find(c=>c.kind==="C");
    if(probe){
      const s=probe.voltage,index=s.y.findIndex(n=>n<=s.max/Math.SQRT2);
      const crossing=index>0&&s.y[0]>.99*s.max&&s.max>1e-9;
      tips.push(probe.label+" 在 "+pretty(r.x[at],"Hz")+" 为 "+pretty(s.y[at],"V")+"，相位 "+s.phase[at].toFixed(1)+"°。"+
        (crossing?"相对峰值首次下降 3 dB 的频率在 "+pretty(r.x[index-1],"Hz")+" 至 "+pretty(r.x[index],"Hz")+" 之间。":"当前扫频没有明确的低通半功率点。"));
    }
  }
  if(/如果|假如|改成|换成|设为|假设/.test(question))tips.unshift("以下读数来自上次求解。请在模型与参数中修改条件并重新分析，才能验证假设。");
  const id=question.match(/#(\d+)/)?.[1];
  const details=(id?picked.filter(c=>c.label.startsWith("#"+id+" ")):picked).slice(0,12).map(row=>{
    const reading=s=>pretty(plan.mode==="tran"?s.rms:s.y[0],s.unit);
    return row.label+"　"+[reading(row.voltage),row.amps&&reading(row.amps),row.power&&pretty(row.power.mean,"W")].filter(Boolean).join(" · ");
  });
  return ["ngspice 46 · "+(r.ac?"交流小信号，首点 "+pretty(r.x[0],"Hz")+"，1 V 激励":plan.mode==="tran"?"瞬态，电压和电流为有效值，功率为时段平均值":"直流工作点"),
    ...r.alerts,...tips,...details,!details.length?"没有匹配的已测支路。":"",!r.ac?"负功率表示该端口向外供能。":"",...plan.provenance.map(name=>"原厂模型 · "+name),...plan.warnings.slice(0,4),
    "仅适用于本次接线、设定参数和等效模型。"].filter(Boolean).join("\n");
}
