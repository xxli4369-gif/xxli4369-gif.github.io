// The workbench bundle injects this file in the same closure as chip-practice.js.
// Small DC nodal solver. Nodes are identities from the user's wire graph. Fixed
// sources are boundary conditions. Red LEDs and silicon diodes are piecewise linear.
function courseDC(){
  const fixed=new Map(),branches=[];
  function drive(net,v){
    if(net==null||!Number.isFinite(v))throw Error("电源端子或电压无效。");
    if(fixed.has(net)&&Math.abs(fixed.get(net)-v)>1e-7)throw Error("不同电位的输出短接，请停止供电并检查导线。");
    fixed.set(net,v);
  }
  function branch(a,b,r,drop=0){
    if(!a||!b||!(r>0)||!Number.isFinite(r))throw Error("支路阻值或节点无效。");
    const row={a,b,r,drop,on:!drop};branches.push(row);
    return voltage=>row.on?(voltage(a)-voltage(b)-drop)/r:0;
  }
  function solve(){
    const nodes=[...new Set(branches.flatMap(e=>[e.a,e.b]))].filter(n=>!fixed.has(n));
    const count=nodes.length,index=new Map(nodes.map((n,i)=>[n,i]));
    if(count>48)throw Error("本课直流网络最多支持 48 个待求节点。");
    for(let pass=0;pass<12;pass++){
      const m=nodes.map(()=>new Float64Array(count+1));
      function stamp(a,b,g,offset){
        if(fixed.has(a))return;
        const row=m[index.get(a)];row[index.get(a)]+=g;
        if(fixed.has(b))row[count]+=g*fixed.get(b);
        else row[index.get(b)]-=g;
        row[count]+=g*offset;
      }
      for(const {a,b,r,drop,on} of branches){
        // Reverse leakage avoids a singular row during the first diode iteration.
        const g=on?1/r:1e-13;
        stamp(a,b,g,on?drop:0);stamp(b,a,g,on?-drop:0);
      }
      for(let i=0;i<count;i++){
        let p=i;
        for(let j=i+1;j<count;j++)if(Math.abs(m[j][i])>Math.abs(m[p][i]))p=j;
        [m[i],m[p]]=[m[p],m[i]];
        const pivot=m[i][i];
        if(Math.abs(pivot)<1e-15)throw Error("支路悬空，请检查电源和返回地线。");
        for(let j=i;j<=count;j++)m[i][j]/=pivot;
        for(let k=0;k<count;k++)if(k!==i){
          const f=m[k][i];for(let j=i;j<=count;j++)m[k][j]-=m[i][j]*f;
        }
      }
      const voltage=n=>fixed.has(n)?fixed.get(n):m[index.get(n)]?.[count];
      let changed=false;
      for(const e of branches)if(e.drop){
        const on=voltage(e.a)-voltage(e.b)>e.drop;
        if(e.on!==on){changed=true;e.on=on}
      }
      if(!changed)return voltage;
    }
    throw Error("二极管工作点未收敛，请核对极性与限流阻值。");
  }
  return {drive,branch,solve};
}

// Time traces use the same component values and firmware as the working circuit.
// Cursor sampling is independent of screen refresh and never modifies the project.
function courseScope(root,title){
  const modal=node("dialog","","course-guide course-scope");
  modal.setAttribute("aria-label","实验观测");
  modal.innerHTML='<form method="dialog"><button>关闭</button></form><small>工作台 · 虚拟仪表</small><h2></h2><output></output>'+
    '<section hidden><h3></h3><svg viewBox="0 0 440 170" aria-hidden="true"><path stroke="currentColor" opacity=".18" d="M20 16H420M20 48H420M20 80H420M20 112H420M20 144H420M20 16V144M120 16V144M220 16V144M320 16V144M420 16V144"/>'+
    '<polyline fill="none" stroke="#2089ed" stroke-width="2.6"/><line y1="12" y2="148" stroke="currentColor" stroke-dasharray="4 3"/><circle r="4.5" fill="#089a76"/></svg>'+
    '<label>时间游标<input type="range" min="0" max="1000" value="200"></label><b></b><p>曲线来自当前参数和程序的等效模型。移动游标读取瞬时值。</p></section><p data-model></p>';
  const el=s=>modal.querySelector(s);
  el("h2").textContent=title;
  root.append(modal);
  let trace;
  function cursor(){
    const f=Number(el("input").value)/1000,x=20+400*f,y=trace.value(f);
    el("line").setAttribute("x1",x);el("line").setAttribute("x2",x);
    el("circle").setAttribute("cx",x);el("circle").setAttribute("cy",144-128*y/trace.max);
    el("b").textContent=+(trace.ms*f).toPrecision(5)+" ms　·　"+y.toFixed(3)+" "+trace.unit;
  }
  function draw(message,result){
    el("output").textContent=message;
    el("[data-model]").textContent=result?"画布上的课程器件按实验手册运行。电源、传播延迟和温升仅在课程明确给出时建模。":"接线并运行当前程序后再查看观测结果。";
    trace=result?.trace;
    el("section").hidden=!trace;
    if(!trace)return;
    el("h3").textContent=trace.name+"　0 – "+(+trace.ms.toPrecision(5))+" ms";
    const pts=Array.from({length:801},(_,i)=>[20+i/2,144-128*trace.value(i/800)/trace.max].join(","));
    el("polyline").setAttribute("points",pts.join(" "));cursor();
  }
  el("input").oninput=cursor;
  return {open(message,result){draw(message,result);modal.showModal()},dispose(){modal.remove()}};
}
function courseHardware(u,v){
  const {rig,combined}=u.bench,id=u.id,board="esp",g="GND-R",a="A 阳极",k="K 阴极";
  const [label,lo,hi,step,,unit,predict]=u.dial;
  const devices=[[board,55,62]],edges=[];
  const part=key=>[...parts.values()].find(p=>p.model.key===key);
  const add=(key,spec)=>{
    if(!models.has(key))throw Error("课程器件未载入 "+key);
    const i=devices.length-1;
    devices.push([key,470+Math.floor(i/2)*345,50+(i%2)*310,key,spec]);
  };
  const wire=(key,p,target,t)=>edges.push([key,p,target,t]);
  const from=(pin,key,p)=>wire(board,pin,key,p);
  const supply=(key,pos="VCC",neg="GND")=>{from("3V3",key,pos);from(g,key,neg)};
  const lamp=(pin="D18")=>{
    add("resistor220");add("redled");
    from(pin,"resistor220","端子 1");wire("resistor220","端子 2","redled",a);from(g,"redled",k);
  };
  const pot=()=>{add("pot10k");supply("pot10k");from("D34","pot10k","SIG")};
  const btn=()=>{add("button6");from("D27","button6","A1");from(g,"button6","B1")};
  const display=()=>{add("oled");supply("oled");from("D21","oled","SDA");from("D22","oled","SCL")};
  const load=()=>{add("course-load");from("D18","course-load","EN");from(g,"course-load","GND")};
  const terms=(name,positive,negative)=>{from(positive,name,"1");from(negative,name,"2")};
  const pinMode={};
  let program="",task="",simulate,control,blink=false;
  const set=(name,expression,description)=>{
    pinMode[name]=0;program+=name+" = "+expression+";\n    ";
    task+=name+" "+description+"。";
  };
  const check=(ok,msg)=>{if(!ok)throw Error(msg)};
  const stable=n=>+n.toPrecision(12);
  const mA=amps=>stable(amps*1000).toFixed(2)+" mA";
  const volts=n=>n.toFixed(3)+" V";
  const heat=(r,i)=>(1000*r*i*i).toFixed(2)+" mW";
  const code=body=>"int main(void) {\n    "+body.trim()+"\n    return 0;\n}";
  function circuit(){
    const graph=circuitGraph(),dc=courseDC();
    const net=(key,p)=>graph.net(part(key).id,p);
    const pin=p=>net(board,p),ground=pin(g);
    dc.drive(ground,0);dc.drive(pin("3V3"),3.3);dc.drive(pin("VIN"),5);
    dc.extra=0;
    // Include shunt resistors connected by the learner. Isolated parts are inert.
    for(const p of parts.values()){
      if(devices.some(d=>part(d[0])===p)||!["resistor","carbon","r0603","r0805","r1206","cement","resistor220","resistor10k"].includes(p.model.key))continue;
      const [n1,n2]=p.model.contacts.map(([n])=>graph.net(p.id,n));
      if(![n1,n2].every(n=>wires.some(pair=>pair.some(t=>t.part===p.id&&graph.net(t.part,t.id)===n))))continue;
      const spec=p.model.spec||"",r=p.model.key==="resistor220"?220:p.model.key==="resistor10k"?10000:parseFloat(spec)*(/kΩ/.test(spec)?1000:/MΩ/.test(spec)?1e6:1);
      check(r>0,"请勿接入零欧旁路。");dc.branch(n1,n2,r);dc.extra++;
    }
    return {...dc,net,pin,ground};
  }
  function ledState(enabled,r,loss=0){
    const dc=circuit(),out=dc.pin("D18"),anode=dc.net("redled",a);
    dc.drive(out,enabled?3.3:0);
    const i=dc.branch(out,anode,r+loss);
    // Use the exact fixed-drop limit in the isolated series circuit. If the
    // learner adds a shunt the diode can turn off, so solve its operating point.
    const ideal=!loss&&dc.extra===0;
    if(ideal)dc.drive(anode,enabled?2:0);
    const d=ideal?i:dc.branch(anode,dc.net("redled",k),loss?10:.001,2);
    const voltage=dc.solve(),amps=d(voltage),total=i(voltage);
    check(total<.041&&amps<.021,"估算输出电流过大，请断电检查限流与并联支路。");
    return {amps,light:Math.min(1,amps/.006),detail:"LED "+volts(voltage(anode))+" · 支路 "+mA(amps)+" · 电阻 "+heat(r,total)};
  }
  function readPot(){
    const dc=circuit(),tap=dc.pin("D34"),f=Math.max(0,Math.min(1,part("pot10k").level/100));
    if(f===0||f===1)dc.drive(tap,3.3*f);
    else{
      dc.branch(dc.net("pot10k","VCC"),tap,10000*(1-f));
      dc.branch(tap,dc.net("pot10k","GND"),10000*f);
    }
    const value=dc.solve()(tap);
    return {value,adc:Math.round(value/3.3*4095+1e-9)};
  }
  if(rig==="light"){
    const current=["led","pcb-led","pcb-connector"].includes(id);
    if(current){
      add("resistor");add("redled");from("D18","resistor","1");wire("resistor","2","redled",a);from(g,"redled",k);
      set("GPIO18","HIGH","写 HIGH 导通、LOW 熄灭，串联电阻按滑块设置");
    }else{
      lamp();
      if(["pwm","wifi"].includes(id))set("PWM18",id==="wifi"?"SETPOINT":"round(SETPOINT * 255 / 100)","写入 0 至 255 的占空比命令");
      else{
        blink=true;
        set(id==="timer-interrupt"?"ARR":"HALF_MS","SETPOINT",id==="timer-interrupt"?"设置自动重装值，计数频率 1 MHz":"设置亮灭各自持续的毫秒数");
      }
    }
    simulate=(r,x,time)=>{
      const duty=current?+!!r.GPIO18:blink ? .5 : r.PWM18/255;
      const half=id==="timer-interrupt"?(r.ARR+1)/1000:r.HALF_MS;
      check(duty>=0&&duty<=1&&(!blink||half>0),"请检查占空比或定时周期。");
      const on=ledState(duty>0,current?x:220,id==="pcb-led"?25:0);
      const light=blink&&half>=60?+(time%(2*half)<half):duty;
      const reading=current?mA(on.amps):id==="pwm"?r.PWM18+" / 255":id==="wifi"?(100*duty).toFixed(1)+"%":
        id==="mcu-millis"?2*half+" ms":id==="timer-interrupt"?(1000/half).toFixed(1)+" Hz @ 80 MHz，PSC=79":(500/half).toFixed(2)+" Hz";
      const ms=blink?half*2:1;
      const trace=current?null:{name:blink?"D18 定时输出":"D18 PWM · 教学载波 1 kHz",unit:"V",ms:3*ms,max:3.3,value:f=>3*f%1<duty?3.3:0};
      return {reading,trace,detail:on.detail+(current?"":" · 平均 "+mA(on.amps*duty)),light:on.light*light,
        hint:current&&!r.GPIO18?"GPIO18 当前为 LOW，支路没有正向电压。检查输出电平。":undefined,
        labels:current?{resistor:x+" Ω"}:{resistor220:"平均 "+mA(on.amps*duty)}};
    };
  }else if(rig==="switch"){
    btn();add("resistor");from("3V3","resistor","1");from("D27","resistor","2");lamp();
    if(id==="button"||id==="pcb-switch")control="button6";
    set("GPIO18","1 - KEY27","按键按下时 KEY27 为低，反相后点亮 LED");
    if(!control)set("PERIOD","SETPOINT","设置本课采样频率或稳定窗口，单位见题设");
    simulate=(r,x)=>{
      const down=!!part("button6").level,ohms=id==="pcb-switch"?x*1000:10000;
      const current=down?3.3/ohms:0,light=ledState(!!r.GPIO18,220),p=r.PERIOD;
      const reading=id==="button"?(down?"按下 · 0":"松开 · 1")+" → "+(r.GPIO18?"亮":"灭"):
        id==="pcb-switch"?stable(1000*current).toFixed(3)+" mA":id==="mcu-first"?(1000/p).toFixed(1)+" ms":
        id==="mcu-irq"?(p*8/10000).toFixed(1)+" %":p*(id==="pcb-project"?3:2)+" ms";
      return {reading,ok:r.GPIO18===+down&&(id!=="pcb-switch"||down),light:light.light,
        detail:"D27 "+(down?"0 V":"3.3 V")+" · 上拉 "+mA(current)+(id==="pcb-switch"&&!down?" · 请按下按键":""),
        labels:{resistor:ohms+" Ω"}};
    };
  }else if(rig==="divider"){
    const top=id==="divider"?"ldr":"resistor",bottom="resistor10k";
    add(top);add(bottom);
    from(id==="mcu-power"?"VIN":"3V3",top,top==="ldr"?"端子 1":"1");
    from("D34",top,top==="ldr"?"端子 2":"2");from("D34",bottom,"端子 1");from(g,bottom,"端子 2");
    if(id==="pcb-divider"){add("carbon");terms("carbon","D34",g)}
    set("ADC_PIN","34","选择分压中点 D34，虚拟高阻电压表读取量化前电压");
    simulate=(r,x)=>{
      check(r.ADC_PIN===34,"程序选择的 ADC 通道没有接到分压中点 D34。");
      const dc=circuit(),out=dc.pin("D34"),upper=["mcu-power","divider"].includes(id)?x*1000:10000;
      const lower=id==="series-parallel"?x*1000:10000;
      const i=dc.branch(dc.pin(id==="mcu-power"?"VIN":"3V3"),out,upper);
      dc.branch(out,dc.ground,lower);
      if(id==="pcb-divider")dc.branch(out,dc.ground,x*1000);
      const voltage=dc.solve(),y=voltage(out);
      check(y<=3.30001,"分压输出 "+volts(y)+" 超出 3.3 V，本课停止采样。请增大上臂电阻再试。");
      return {reading:stable(y).toFixed(id==="pcb-divider"?3:2)+" V",detail:"D34 · "+Math.round(y/3.3*4095)+" 码 · "+mA(i(voltage)),
        labels:{[top]:upper+" Ω",[bottom]:lower+" Ω",carbon:x+" kΩ"}};
    };
  }else if(rig==="channel"){
    pot();control="pot10k";
    set("ADC_PIN","34","选择电位器滑动端对应的输入引脚");
    if(id==="mcu-if"){lamp();set("THRESHOLD","SETPOINT","写入 12 位亮灯阈值，达到时点灯")}
    if(id==="mcu-port")set("BITS","SETPOINT","设置接口返回位数，不改变实际 ADC 精度");
    simulate=r=>{
      check(r.ADC_PIN===34,"请将 ADC 采样通道设为接到 SIG 的 D34。");
      const {value,adc}=readPot(),enabled=adc>=r.THRESHOLD;
      const reading=id==="sensor-calibration"?(100*(adc-400)/3200).toFixed(1)+" %（400↔0%，3600↔100%）":
        id==="mcu-if"?(100*r.THRESHOLD/4095).toFixed(1)+" %":id==="mcu-port"?Math.round(value/3.3*(2**r.BITS-1))+" 码":
        adc+(id==="pcb-adc"?" 码":" / 4095");
      return {reading,detail:"D34 "+volts(value)+" · 原始码 "+adc+(id==="sensor-calibration"&&(adc<400||adc>3600)?" · 超出标定范围":""),
        light:id==="mcu-if"?ledState(enabled,220).light:0,labels:{pot10k:volts(value)}};
    };
  }
  if(rig==="passive"){
    const loop=id==="pcb-loop",diode=id==="diode-basics"||id==="pcb-protection";
    const resistor=loop?"resistor":"cement";
    add(resistor);
    if(loop){
      terms(resistor,"D18",g);
      set("GPIO18","HIGH","向纯电阻输出 HIGH 或 LOW");
    }else{
      add("usb5v");add("ina219");supply("ina219");from("D21","ina219","SDA");from("D22","ina219","SCL");
      wire("usb5v","5V","ina219","VIN+");from(g,"usb5v","GND");
      if(diode){
        add("1n4148");wire("ina219","VIN-","1n4148","A");wire("1n4148","K",resistor,"1");
      }else wire("ina219","VIN-",resistor,"1");
      from(g,resistor,"2");
      set("MONITOR","1","写 1 开启高侧测量，忽略表内阻，保护课用滑块指定等效正向压降");
    }
    simulate=(r,x)=>{
      const dc=circuit(),out=loop?dc.pin("D18"):dc.net("ina219","VIN-");
      if(!loop)check(r.MONITOR===1,"请先使能电流表。");
      dc.drive(out,loop?3.3*+!!r.GPIO18:5);
      const pos=diode?dc.net("1n4148","K"):out,R=id==="pcb-protection"?1000:x;
      if(diode){
        const vf=id==="pcb-protection"?x/1000:.7;
        if(dc.extra)dc.branch(out,pos,.00001,vf);else dc.drive(pos,5-vf);
      }
      const i=dc.branch(pos,dc.ground,R),voltage=dc.solve(),amps=i(voltage),y=voltage(pos);
      const reading=loop?mA(amps):id==="pcb-power"?(amps*y).toFixed(3)+" W":id==="pcb-protection"?y.toFixed(2)+" V":mA(amps)+" @ 5 V，V_F=0.7 V";
      return {reading,detail:"负载 "+volts(y)+" · "+mA(amps)+" · "+heat(R,amps),labels:{[resistor]:R+" Ω",ina219:mA(amps)}};
    };
  }else if(rig==="storage"){
    add("resistor");add("ceramic");from("D18","resistor","1");from("D34","resistor","2");terms("ceramic","D34",g);
    set("GPIO18","HIGH","从 0 V 向 RC 支路施加阶跃 HIGH，D34 观察电压");
    set("SAMPLE_US","1000","设置采样时刻（μs），尝试改变时间观察指数充电");
    simulate=(r,x)=>{
      const [R,C]=({"pcb-rc":[10000,x*1e-9],"pcb-minimum":[x*1000,1e-6],"pcb-assembly":[100000,x*1e-6],
        "pcb-i2c":[x,100e-12],"rc-time-constant":[x,1e-7]})[id];
      check(r.GPIO18===1&&r.SAMPLE_US>=0,"需要上升沿和非负采样时间，检查 GPIO18 与 SAMPLE_US。");
      const dc=circuit(),node=dc.pin("D34"),pin=dc.pin("D18");
      dc.drive(pin,3.3);dc.branch(pin,node,R);
      const peak=dc.solve()(node);
      // Thévenin resistance seen by C, including passive shunts.
      const test=circuit();test.drive(test.pin("D18"),3.3);test.branch(test.pin("D18"),node,R);
      test.branch(node,test.ground,R);
      const loaded=test.solve()(node),tau=R*(peak/loaded-1)*C;
      const y=peak*(1-Math.exp(-r.SAMPLE_US/1e6/tau));
      const reading=id==="pcb-i2c"?stable(tau*1e9*.8473).toFixed(1)+" ns":id==="pcb-assembly"?(5*tau).toFixed(1)+" s":
        id==="pcb-minimum"?(-Math.log(.3)*tau*1000).toFixed(2)+" ms":id==="pcb-rc"?(tau*1000).toFixed(2)+" ms":(tau*1000).toFixed(3)+" ms @ C=100 nF";
      const trace={name:"D34 电容充电 · 5τ",unit:"V",max:3.3,ms:5000*tau,value:f=>peak*(1-Math.exp(-5*f))};
      return {reading,trace,detail:r.SAMPLE_US+" μs 时 D34 "+volts(y)+" · 终值 "+volts(peak)+" · "+mA((3.3-y)/R),
        labels:{resistor:R+" Ω",ceramic:+(C*1e9).toPrecision(6)+" nF · "+volts(y)}};
    };
  }else if(rig==="amplifier"){
    add("lm358");add("dc5");add("resistor");add("r0805");pot();
    wire("dc5","+ 正极","lm358","V+");from(g,"dc5","− 负极");from(g,"lm358","V-");
    from("D34","lm358","IN1+");from("D35","lm358","OUT1");
    wire("lm358","OUT1","resistor","1");wire("lm358","IN1-","resistor","2");
    wire("lm358","IN1-","r0805","1");from(g,"r0805","2");
    set("ADC_PIN","35","读取 D35，反馈下臂 1 kΩ，初始同相输入 "+(id==="pcb-opamp"?"200":"10")+" mV，转动电位器可观察饱和");
    simulate=(r,x)=>{
      check(r.ADC_PIN===35,"请采样运放输出 D35。");
      const {value}=readPot(),y=Math.min(3.5,value*(1+x));
      check(y<=3.3,"输出 "+volts(y)+" 超出 ADC 量程，请减小输入。");
      const reading=id==="pcb-opamp"?y.toFixed(2)+" V":(1+x).toFixed(2)+" 倍 @ R₁=1 kΩ（同相）";
      return {reading,ok:value>0,detail:"输入 "+volts(value)+" · OUT1 "+volts(y)+" · 反馈电流 "+mA(y/(1000*(x+1))),
        labels:{resistor:x+" kΩ",r0805:"1 kΩ",lm358:volts(y)}};
    };
  }
  if(rig==="power"){
    const fet=["mosfet-thermal","pcb-driver"].includes(id),bjt=id==="bjt-switch";
    const reg=({"ldo-thermal":"lm7805","pcb-ldo":"ams33","buck-duty":"lm2596"})[id];
    const source=id==="battery-internal-resistance"?"lipo1s":id==="ohm-power"||id==="buck-duty"?"course-dc":id==="ldo-thermal"?"dc12":"dc5";
    add(source);from(g,source,"− 负极");
    const pos=(comp,p)=>wire(source,"+ 正极",comp,p);
    if(id==="ohm-power"){
      add("cement");add("course-sense");pos("cement","1");from(g,"cement","2");pos("course-sense","IN+");
      from(g,"course-sense","IN-");from("D34","course-sense","OUT");from(g,"course-sense","GND");
      set("ADC_PIN","34","采样 D34，隔离变送器将 0 至 30 V 映射到 0 至 3 V。负载为 10 Ω 功率电阻");
    }else{
      load();set("GPIO18","HIGH","使能电子负载，滑块设置工况。电源与开关为稳态等效模型");
      if(fet||bjt){
        const key=fet?"ao3400":"2n2222";add(key);
        pos("course-load","IN+");wire("course-load","IN-",key,fet?"D":"C");from(g,key,fet?"S":"E");
        if(fet)from("D19",key,"G");
        else{
          add("course-bias");from("D19","course-bias","EN");from(g,"course-bias","GND");
          pos("course-bias","VCC");wire("course-bias","OUT",key,"B");
        }
        set("GPIO19","HIGH","使能"+(fet?"栅极":"基极恒流驱动")+"，不据此推断实物安全电流");
      }else if(reg){
        const buck=reg==="lm2596";add(reg);
        pos(reg,buck?"IN+":"IN");from(g,reg,buck?"IN-":"GND");
        wire(reg,buck?"OUT+":"OUT","course-load","IN+");
        if(buck)from(g,reg,"OUT-");
        from(g,"course-load","IN-");
      }else{pos("course-load","IN+");from(g,"course-load","IN-")}
    }
    simulate=(r,x)=>{
      if(id==="ohm-power"){
        check(r.ADC_PIN===34,"测量输出接至 D34。");
        const dc=circuit(),n=dc.net(source,"+ 正极");
        dc.drive(n,10*x);const current=dc.branch(n,dc.ground,10)(dc.solve());
        return {reading:(current*current*10).toFixed(2)+" W",detail:"变送器 "+volts(x)+" · "+mA(current),labels:{[source]:volts(10*x),cement:"10 Ω · "+heat(10,current)}};
      }
      check(r.GPIO18===1&&(!(fet||bjt)||r.GPIO19===1),"回路未导通，请核对负载 EN 与驱动电平。");
      const i=id==="pcb-ldo"||bjt?x/1000:id==="buck-duty" ? .1 : x;
      const resistance=id==="pcb-driver" ? .05 : .02;
      const drop=fet?i*resistance:bjt ? .2 : id==="battery-internal-resistance"?i*.2:0;
      const y=reg==="ams33"?3.3:reg?5:(source==="lipo1s"?3.7:5)-drop;
      const reading=fet?(i*i*resistance).toFixed(id==="pcb-driver"?2:3)+(id==="pcb-driver"?" W":" W @ 20 mΩ"):
        bjt?(x/20).toFixed(2)+" mA（按 β_forced=20）":reg==="lm7805"?(i*(12-y)).toFixed(2)+" W（12→5 V）":
        reg==="ams33"?(i*(5-y)).toFixed(3)+" W":reg==="lm2596"?(100*y/x).toFixed(1)+"% @ V_OUT=5 V":drop.toFixed(2)+" V 压降";
      return {reading,detail:"负载 "+volts(y)+" · "+mA(i)+" · "+(i*y).toFixed(2)+" W"+(i>1?" · 大电流仅作估算，请核对额定值与散热":""),
        labels:{"course-load":mA(i),[source]:volts(reg==="lm2596"?x:reg==="lm7805"?12:source==="lipo1s"?3.7:5)}};
    };
  }else if(rig==="motion"){
    if(id==="servo"){
      pot();control="pot10k";add("servo");add("dc5");from("D18","servo","PWM 橙线");from(g,"servo","GND 棕线");
      wire("dc5","+ 正极","servo","VCC 红线");wire("dc5","− 负极","servo","GND 棕线");
      set("ANGLE18","floor(ADC34 * 180 / 4095)","将 ADC34 映射到 0 至 180 度，D18 发出 50 Hz 脉冲");
      simulate=r=>{
        const angle=r.ANGLE18;
        check(Number.isInteger(angle)&&angle>=0&&angle<=180,"舵机角度应为 0 至 180 的整数。");
        const trace={name:"D18 舵机控制脉冲",unit:"V",max:3.3,ms:40,value:f=>2*f%1<(500+angle*2000/180)/20000?3.3:0};
        return {angle,trace,reading:angle+"°",detail:"D34 "+r.ADC34+" 码 · D18 高电平 "+Math.round(500+angle*2000/180)+" μs",labels:{servo:angle+"°"}};
      };
    }else if(id==="step"){
      add("a4988");add("nema17");add("dc12");supply("a4988","VDD");
      for(const p of ["RST","SLP"])from("3V3","a4988",p);
      from(g,"a4988","EN");from("D18","a4988","STEP");from("D19","a4988","DIR");
      wire("dc12","+ 正极","a4988","VMOT");wire("dc12","− 负极","a4988","GND-M");
      ["A+","A-","B+","B-"].forEach((p,i)=>wire("a4988",["1A","1B","2A","2B"][i],"nema17",p));
      set("DIR19","HIGH","写 HIGH 正向、LOW 反向");
      set("STEPS18","SETPOINT","输出整步脉冲，假设电流已调好、不失步，实机另需去耦和限流");
      simulate=r=>{
        check(Number.isInteger(r.STEPS18)&&r.STEPS18>=0,"脉冲数应为非负整数。");
        const angle=(r.DIR19?1:-1)*r.STEPS18*1.8;
        return {angle,reading:angle.toFixed(1)+"°",detail:"A4988 · 整步 "+r.STEPS18+" 脉冲",labels:{nema17:angle.toFixed(1)+"°",a4988:r.STEPS18+" 步"}};
      };
    }else{
      const pump=id==="pump",rover=id==="rover",motor=pump?"pump":"tt";
      add("drv8833");add("dc5");add(motor);
      wire("dc5","+ 正极","drv8833","VM");from(g,"drv8833","GND");from(g,"dc5","− 负极");
      const bridge=(k,b,p,n)=>{
        from(p,"drv8833",b+"IN1");from(g,"drv8833",b+"IN2");
        wire("drv8833",b+"OUT1",k,n?"M+":"M1 红线");wire("drv8833",b+"OUT2",k,n?"M-":"M2 黑线");
      };
      bridge(motor,"A","D18",pump);
      if(rover){
        add("n20");bridge("n20","B","D19",true);
        set("PWM18","50 - SETPOINT * 125","左轮占空比（%），假定标定满速 0.4 m/s");
        set("PWM19","50 + SETPOINT * 125","右轮占空比（%），两轮按同一满速标定");
      }else if(pump){
        add("soil");supply("soil");from("D34","soil","AOUT");
        set("STOP","SETPOINT","设定停泵湿度，模型从 30% 启泵，每次运行模拟上升至停止");
      }else{
        set("PWM18",id==="motor"?"SETPOINT":"50","设置 D18 占空比（%），忽略桥压降和反电势");
        if(id==="gear-ratio")set("TEETH","SETPOINT","设置从动轮齿数，输入轴按满速 120 rpm 估算");
      }
      simulate=r=>{
        const d=pump?100:r.PWM18,b=r.PWM19||0;
        check(d>=0&&d<=100&&b>=0&&b<=100,"驱动占空比应在 0% 至 100% 之间。");
        const reading=pump?(r.STOP-30)+" 个百分点":rover?((b-d)*.004/.16).toFixed(2)+" rad/s":
          id==="gear-ratio"?(r.TEETH/18).toFixed(2)+" : 1":(d*.05).toFixed(2)+" V";
        return {reading,ok:id!=="gear-ratio"||d>0,detail:pump?"D34 · 30% 启动，"+r.STOP+"% 停止":"平均端电压 "+volts(.05*d)+(rover?" / "+volts(.05*b):
          id==="gear-ratio"?" · 输出 "+(1.2*d*18/r.TEETH).toFixed(1)+" rpm":""),
          labels:{[motor]:pump?"5 V → 0 V":volts(.05*d),n20:volts(.05*b),soil:r.STOP+"%"}};
      };
    }
  }
  if(rig==="bus"){
    const spi=id.includes("spi"),weather=id==="weather",i2c=id==="i2c",ble=id==="ble",serial=id==="mcu-serial";
    const key=i2c?"oled":weather?"dht11":spi?"w25q32":ble?"hm10":"course-rx";
    if(i2c)display();
    else{
      add(key);
      if(weather){
        supply(key,"VDD");from("D4",key,"DATA");add("resistor10k");from("3V3","resistor10k","端子 1");from("D4","resistor10k","端子 2");
      }else if(spi){
        supply(key);
        ["SCK","MISO","MOSI","CS","WP","HOLD"].forEach((p,i)=>from(["D18","D19","D23","D5","3V3","3V3"][i],key,p));
      }else{
        if(ble){supply(key);from("RX2",key,"TX")}else from(g,key,"GND");
        from("TX2",key,"RX");
      }
    }
    const reg=i2c?"SCL_KHZ":spi?"SCK_MHZ":weather?"INTERVAL_S":serial?"LOG_MS":"BAUD";
    set(reg,"SETPOINT","设置"+label+"（"+unit+"），按"+(spi?"SPI 数据段，不含指令地址":i2c?"每字节含 ACK 共 9 个时钟":weather?"DHT11 单总线采样周期":"串口 8N1 帧")+"计算，忽略重传和软件开销");
    simulate=r=>{
      const f=r[reg];
      check(f>0&&(!weather||f>=2),"请核对时钟或采样周期，DHT11 本课间隔至少 2 s。");
      const reading=i2c?(9000/f).toFixed(1)+" μs":spi?id==="spi-bus"?(f/8).toFixed(1)+" MB/s":(8.192/f).toFixed(3)+" ms":
        weather?(60/f).toFixed(1)+" 次/分":serial?(1000/f).toFixed(1)+" 行/秒":id==="uart-frame"?(f/1e4).toFixed(2)+" kB/s":(f/10)+(ble?" 字节/秒":" B/s");
      return {reading,labels:{[key]:reading},detail:reg+" "+f+" "+unit+" · "+(i2c?"D22 时钟 · D21 数据":spi?"D18 时钟 · D5 片选":weather?"D4 数据 · 10 kΩ 上拉":"TX2 → RX")+(ble?"，仅串口段":"")};
    };
  }
  // Dedicated instruments have isolated terminals. No above-rail voltage is
  // connected to an MCU input. The ESP32 reads the measurements over I²C.
  if(rig==="test"){
    const meter="course-meter";
    add(meter);supply(meter);from("D21",meter,"SDA");from("D22",meter,"SCL");
    const probe=(key,positive,negative)=>{
      wire(meter,"IN+",key,positive);wire(meter,"IN-",key,negative);
    };
    if(id==="pcb-can"){
      add("course-terminators");probe("course-terminators","CANH","CANL");
      set("TEST_MA","1","设置短路电流 1 mA，表内阻 1 kΩ，测断电总线，滑块切换并联终端数量");
      simulate=(r,x)=>{
        check(r.TEST_MA>0&&r.TEST_MA<=2,"测试源仅支持 0 至 2 mA，不能为零。");
        const dc=circuit(),p=dc.net(meter,"IN+"),n=dc.net(meter,"IN-");
        dc.drive(n,0);
        // Thevenin equivalent with 1 kΩ internal resistance, de-embed source conductance.
        dc.drive("test",r.TEST_MA);dc.branch("test",p,1000);
        for(let i=0;i<x;i++)dc.branch(p,n,120);
        const drop=dc.solve()(p),i=(r.TEST_MA-drop)/1000,R=drop/i;
        return {reading:R.toFixed(1)+" Ω",detail:"断电等效电阻 · 测试压降 "+volts(drop)+" · "+mA(i)+(x===2?" · 双端匹配":" · 请核对干线两端"),
          labels:{"course-terminators":x+" × 120 Ω",[meter]:R.toFixed(1)+" Ω"}};
      };
    }else if(["pcb-ratings","pcb-startup"].includes(id)){
      add("course-dc");probe("course-dc","+ 正极","− 负极");
      set("REF_MV",id==="pcb-ratings"?"2300":"3300","设置比较基准（mV），用隔离电压表采样，禁止把待测电源直连 IO");
      simulate=(r,x)=>{
        check(r.REF_MV>0,"比较基准必须为正。");
        const dc=circuit(),p=dc.net(meter,"IN+"),n=dc.net(meter,"IN-");
        dc.drive(p,x/1000);dc.drive(n,0);dc.branch(p,n,1e7);
        const V=dc.solve(),measured=Math.round(1000*(V(p)-V(n))),delta=measured-r.REF_MV;
        return {reading:id==="pcb-ratings"?delta+" mV":(100*delta/r.REF_MV).toFixed(2)+"%",
          detail:"隔离采样 "+measured+" mV · 基准 "+r.REF_MV+" mV"+(id==="pcb-ratings"&&delta<0?" · 高电平裕量不足":""),
          labels:{"course-dc":measured+" mV",[meter]:delta+" mV"}};
      };
    }else if(id==="pcb-erc"){
      add("course-buffer");supply("course-buffer");from("D18","course-buffer","EN");
      add("resistor");add("carbon");
      wire("course-buffer","H","resistor","1");wire("resistor","2","carbon","1");wire("carbon","2","course-buffer","L");
      probe("resistor","1","2");
      set("GPIO18","HIGH","仅开启隔离故障模型，两个理想输出分别串联等效电阻。严禁实机对接推挽输出");
      simulate=(r,x)=>{
        const dc=circuit(),p=dc.net(meter,"IN+"),tap=dc.net(meter,"IN-"),n=dc.net("course-buffer","L");
        dc.drive(p,r.GPIO18?3.3:0);dc.drive(n,0);dc.branch(p,tap,x);dc.branch(tap,n,x);
        const y=dc.solve()(tap),amps=y/x;
        return {reading:stable(1000*amps).toFixed(1)+" mA",detail:"故障模型 · 争用节点 "+volts(y)+" · 每端 "+heat(x,amps)+" · 实物存在损坏风险",
          labels:{resistor:x+" Ω",carbon:x+" Ω",[meter]:volts(y)}};
      };
    }else if(id==="pcb-trace"){
      add("dc5");add("course-trace");load();probe("course-trace","A","B");
      wire("dc5","+ 正极","course-trace","A");wire("course-trace","B","course-load","IN+");
      from(g,"dc5","− 负极");from(g,"course-load","IN-");
      set("CURRENT_MA","1000","设定负载 1000 mA。铜厚 35 μm，滑块改变线宽，忽略接触电阻和温升");
      simulate=(r,x)=>{
        check(r.CURRENT_MA>=0&&r.CURRENT_MA<=1200,"负载范围为 0 到 1200 mA。");
        const R=1.72e-8*.05/(35e-6*x*1e-6),i=r.CURRENT_MA/1000,drop=i*R;
        return {reading:(1000*drop).toFixed(1)+" mV",detail:"负载 "+volts(5-drop)+" · 铜损 "+heat(R,i),labels:{"course-load":mA(i),"course-trace":x+" μm",[meter]:volts(drop)}};
      };
    }else if(id==="pcb-decouple"){
      add("ceramic");load();probe("ceramic","1","2");wire("course-load","IN+","ceramic","1");from(g,"course-load","IN-");from(g,"ceramic","2");
      set("CAP_NF","1000000 / SETPOINT","指定电容（nF）。初始充至 3.3 V，D18 接通 100 mA 脉冲 10 μs，要求末端压降等于设定值");
      simulate=(r,x)=>{
        check(r.CAP_NF>0,"电容必须大于零。");
        const dv=.1*10e-6/(r.CAP_NF*1e-9);
        const trace={name:"脉冲负载端",unit:"V",max:3.3,ms:.01,value:f=>Math.max(0,3.3-dv*f)};
        return {trace,reading:(r.CAP_NF/1000).toFixed(2)+" µF",ok:Math.abs(dv*1000-x)<.05,
          detail:"10 μs 后 "+volts(Math.max(0,3.3-dv))+" · 压降 "+volts(Math.min(3.3,dv))+" · 忽略 ESR",
          labels:{ceramic:(r.CAP_NF/1000).toFixed(2)+" μF",[meter]:volts(Math.max(0,3.3-dv))}};
      };
    }else if(id==="pcb-inductor"){
      add("course-buck");add("usb5v");add("inductor");add("ceramic");load();
      wire("usb5v","5V","course-buck","IN");from(g,"usb5v","GND");from(g,"course-buck","GND");from("D19","course-buck","EN");
      wire("course-buck","SW","inductor","1");wire("inductor","2","ceramic","1");from(g,"ceramic","2");
      wire("ceramic","1","course-load","IN+");from(g,"course-load","IN-");probe("inductor","1","2");
      set("F_KHZ","500","设定同步降压开关频率，5 V 输入、66% 占空比，平均负载 1 A。观察连续导通模式的峰谷电流");
      simulate=(r,x)=>{
        check(r.F_KHZ>0,"开关频率必须为正。");
        const delta=1.7*.66/(r.F_KHZ*1000*x*1e-6);
        check(delta<2,"电流谷值不再为正，请提高频率，连续导通假设已失效。");
        const trace={name:"连续导通 · 电感电流",unit:"A",max:2,ms:3/r.F_KHZ,value:f=>{const phase=3*f%1;return 1-delta/2+delta*(phase<.66?phase/.66:(1-phase)/.34)}};
        return {trace,reading:stable(delta*1000).toFixed(1)+" mA",detail:"峰值 "+mA(1+delta/2)+" · 谷值 "+mA(1-delta/2),
          labels:{inductor:x+" μH",[meter]:"导通段 1.70 V"}};
      };
    }else if(id==="pcb-budget"){
      add("lipo1s");add("course-reg");load();
      wire("lipo1s","+ 正极","course-reg","IN");from(g,"lipo1s","− 负极");from(g,"course-reg","GND");
      wire("course-reg","OUT","course-load","IN+");from(g,"course-load","IN-");probe("course-load","IN+","IN-");
      set("LOAD_MA","SETPOINT","设定 3.3 V 端电子负载，电池按 3.7 V、2000 mAh 等效，忽略温度和截止曲线");
      simulate=r=>{
        check(r.LOAD_MA>0,"电流需大于 0。");
        const watts=3.3*r.LOAD_MA/1000,amps=watts/.85/3.7;
        return {reading:(2/amps).toFixed(1)+" h",detail:"输入 "+mA(amps)+" · 负载 "+watts.toFixed(3)+" W",labels:{lipo1s:mA(amps),[meter]:"3.3 V","course-load":r.LOAD_MA+" mA"}};
      };
    }else if(id==="pcb-schematic"){
      add("course-series");probe("course-series","A","B");from("D18","course-series","A");from(g,"course-series","B");
      set("GPIO18","HIGH","向串联网络施加 HIGH，滑块改变组内串联节数，每节 1 kΩ");
      simulate=(r,x)=>{
        const dc=circuit(),p=dc.pin("D18"),nodes=[p,...Array.from({length:x-1},(_,i)=>"mid-"+i),dc.ground];
        dc.drive(p,r.GPIO18?3.3:0);for(let i=1;i<nodes.length;i++)dc.branch(nodes[i-1],nodes[i],1000);
        const V=dc.solve(),i=(V(p)-V(nodes[1]))/1000;
        return {ok:i>0,reading:new Set(nodes).size+" 个网络",detail:mA(i)+" · 首节压降 "+volts(V(p)-V(nodes[1])),
          labels:{"course-series":x+" × 1 kΩ",[meter]:volts(V(p))}};
      };
    }
  }
  if(combined){
    if(rig==="control"){
      pot();lamp();
      set("PWM18","round(ADC34 * 255 / 4095)","将 D34 采样值转换为 8 位 PWM，转动旋钮检查 LED");
      simulate=r=>{
        const duty=r.PWM18/255;
        check(duty>=0&&duty<=1,"PWM18 需要 0 至 255。");
        const on=ledState(duty>0,220);
        return {ok:r.PWM18===Math.round(r.ADC34*255/4095),light:duty*on.light,detail:"D34 "+r.ADC34+" 码 · PWM "+r.PWM18+" · LED 平均 "+mA(on.amps*duty)};
      };
    }else if(rig==="rotation"){
      add("esc30");add("lipo3");add("bldc");
      wire("lipo3","+ 正极","esc30","BAT+");wire("lipo3","− 负极","esc30","BAT-");from(g,"esc30","GND");from("D18","esc30","PWM");
      for(const p of ["U","V","W"])wire("esc30",p,"bldc",p);
      set("ESC_US","1250","写 1250，向已解锁的教学电调发送 25% 油门。气动量单独计算，不由油门推断转速");
      simulate=r=>{
        const t=(r.ESC_US-1000)/10;
        check(t>=0&&t<=100,"电调脉宽需在 1000 至 2000 μs 内。");
        return {ok:t===25,detail:"电调 "+r.ESC_US+" μs · 油门 "+t+"%",labels:{esc30:t+"%",bldc:t?"收到驱动命令":"停止"}};
      };
    }else if(rig==="digital"){
      btn();lamp();
      set("GPIO18","1 - KEY27","D27 使用内部上拉，按下时点亮 D18 指示灯");
      simulate=r=>{
        const on=ledState(r.GPIO18,220);
        return {ok:r.GPIO18===1-r.KEY27,light:on.light,detail:"D27 "+r.KEY27+" · "+on.detail};
      };
    }else if(rig==="crystal"){
      add("course-meter");add("crystal");add("c0603");add("c0805");
      supply("course-meter");from("D21","course-meter","SDA");from("D22","course-meter","SCL");
      wire("course-meter","IN+","crystal","X1");wire("course-meter","IN-","crystal","X2");
      wire("crystal","X1","c0603","1");wire("crystal","X2","c0805","1");
      from(g,"c0603","2");from(g,"c0805","2");
      set("CAP_PF","2 * (SETPOINT - 3)","配置两个相等的负载电容（pF），隔离仪表按串联等效加 3 pF 杂散验算，不模拟起振");
      simulate=r=>{
        check(r.CAP_PF>0,"电容值必须为正。");
        const c=r.CAP_PF+" pF",equivalent=3+1/(2/r.CAP_PF);
        return {ok:Math.abs(equivalent-r.SETPOINT)<.001,detail:"等效负载 "+equivalent.toFixed(2)+" pF",
          labels:{c0603:c,c0805:c,"course-meter":equivalent.toFixed(2)+" pF"}};
      };
    }else{
      add("header2");add("resistor220");add("resistor10k");
      from("D18","header2","1");wire("header2","1","resistor220","端子 1");
      wire("resistor220","端子 2","header2","2");from("D34","header2","2");from("D34","resistor10k","端子 1");from(g,"resistor10k","端子 2");
      set("GPIO18","HIGH","通过排针与 220 Ω 串联电阻向 D34 送高电平，以 10 kΩ 下拉检查接口回读");
      simulate=r=>{
        const dc=circuit(),tap=dc.pin("D34"),pin=dc.pin("D18");
        dc.drive(pin,r.GPIO18?3.3:0);const i=dc.branch(pin,tap,220);dc.branch(tap,dc.ground,10000);
        const voltage=dc.solve(),y=voltage(tap);
        return {ok:y>=2.475&&y<=3.3,detail:"接口回读 D34 "+volts(y)+" · "+mA(i(voltage)),labels:{header2:volts(y)}};
      };
    }
    set("LAB_OUT",u.bench.formula.replace(/\bx\b/g,"SETPOINT"),"按本课公式计算设计值，使用 SETPOINT，程序需通过多组输入");
  }
  const scale=({"adc":3.3,"pcb-adc":3300,"sensor-calibration":4095,"servo":4095})[id];
  function touch(x,init=false){
    if(init&&rig==="amplifier")part("pot10k").level=(id==="pcb-opamp" ? .2 : .01)*100/3.3;
    if(init&&id==="pcb-switch")part("button6").level=1;
    if(scale&&part("pot10k"))part("pot10k").level=100*x/scale;
    if(id==="button"&&part("button6"))part("button6").level=x;
  }
  function sync(x){
    if(id==="button"&&part("button6"))return +!!part("button6").level;
    if(scale&&part("pot10k")){
      const n=part("pot10k").level*scale/100;
      if(Math.abs(n-x)>1e-7){
        const snapped=Math.max(lo,Math.min(hi,lo+step*Math.round((n-lo)/step)));
        touch(snapped);return snapped;
      }
    }
    return x;
  }
  const execute=(source,x,adc)=>runLessonC(source,pinMode,x,{HIGH:1,LOW:0,SETPOINT:x,
    ...(devices.some(([k])=>k==="button6")?{KEY27:part("button6")?.level?0:1}:{}),
    ...(devices.some(([k])=>k==="pot10k")?{ADC34:adc??Math.round((part("pot10k")?.level??50)*40.95)}:{})});
  const calc=combined&&Academy.meterPlan(u,v,(source,n)=>execute(source,n).LAB_OUT);
  function measure(source,x){
    const r=execute(source,x,devices.some(([k])=>k==="pot10k")?readPot().adc:undefined);
    for(const name of ["GPIO18","GPIO19","DIR19"])if(name in pinMode)check([0,1].includes(r[name]),name+" 只能写 HIGH 或 LOW。");
    const output=simulate(r,x,Date.now());
    // A hard-coded result may coincide with one reading. Check program response
    // at a second input, without moving the actual control or rewriting the editor.
    if(id==="button"||rig==="digital"||rig==="switch"){
      const other=runLessonC(source,pinMode,x,{HIGH:1,LOW:0,SETPOINT:x,KEY27:1-r.KEY27});
      if(other.GPIO18!==r.KEY27){output.ok=false;output.hint="切换按键后程序没有跟随，请核对 KEY27 的低有效逻辑。"}
    }
    if(id==="servo"||rig==="control"){
      const adc=r.ADC34<2048?4095:0,other=execute(source,x,adc);
      if(id==="servo"?other.ANGLE18!==(adc?180:0):other.PWM18!==(adc?255:0)){
        output.ok=false;output.hint="旋钮改变后输出没有跟随，请使用 ADC34 的采样值。";
      }
    }
    if(!combined)return output;
    const numeric=calc.measure(source,x);
    return {...output,ok:output.ok&&numeric.ok,reading:numeric.reading,detail:output.detail+" · 设计计算 "+numeric.detail+
      (output.ok?"":" · 电路未通过，请核对 "+Object.keys(pinMode)[0])};
  }
  function render(result){
    for(const [key] of devices){
      const p=part(key);
      if(!p||key===board||key==="redled")continue;
      const text=result?.labels?.[key]||"";
      if(text&&!p.feedback){p.feedback=node("output","","device-output");p.figure.append(p.feedback)}
      showPart(p,text,!!text);
      if(key==="servo"&&p.arm){
        p.arm.hidden=!result;
        if(result){p.arm.style.transform="rotate("+(-result.angle)+"deg)";p.stageOutputs=[result.angle]}
      }
      if(key==="nema17"){p.figure.style.setProperty("--shaft",(result?.angle||0)+"deg");p.stageOutputs=result?[result.angle]:[]}
      if(key==="oled"&&p.screen){p.screen.textContent=text;p.screen.setAttribute("aria-label",text?"OLED "+text:"OLED 熄灭")}
    }
  }
  const signal=combined?"设计计算":"电路读数";
  const trainer={signal,goal:String(predict(v)),stimulus:[label,lo,hi,step,v,unit],run:n=>({reading:String(predict(n))})};
  const instructions="ESP32 已供电。使用课程 C 子集，SETPOINT 为滑块给定值，HIGH 为 1，LOW 为 0。引脚初始化由工作台完成。按本课标注的参数覆盖器件默认值。"+
    (combined?"先完成通电检查，再独立验证设计公式。计算值不代表实物测量或制板结果。":"采用教学等效电路或外设行为模型，实物需另核对额定值、时序和保护电路。");
  return {board,devices,edges,trainer,meaning:task,instructions,compile:(source,setting=v)=>execute(source,setting),measure,render,touch,sync,blink,
    led:devices.some(([k])=>k==="redled"),starter:code("// "+task+"\n    // "+Object.keys(pinMode).join("、")+" 在这里赋值"),reference:code(program)};
}
