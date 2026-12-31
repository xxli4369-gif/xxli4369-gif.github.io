// Read-only circuit checks. No external inference or simulated writes while editing.
const topics=[
  ["电源安全",/短接|电源正极|极性|共地|供电|输入电平|不同电压|超压/,"沿供电正端、负端和公共参考地逐段检查。","直接相连的节点等电位。信号线要有参考地，供电极性与逻辑电平都要符合手册。"],
  ["器件参数",/电阻|电容|功耗|限流/,"检查阻值、极性和器件两端电位差。","电阻耗散功率为 U²/R。极性电容应同时满足极性、容量和耐压要求。"],
  ["驱动与负载",/电机|堵转|驱动器/,"追踪电机两端到驱动芯片输出端的路径。","启动瞬间反电动势接近零。核对堵转电流、驱动限流和电源能力，GPIO 只输出控制信号。"],
  ["总线通信",/I²C|SCL|SDA|地址|串口|SPI|UART|协议/,"对照总线两端信号、地址跳线和初始化参数。","I²C 数据与时钟分别同名相连，同一总线的从机地址需区分。UART 通常发送接接收。"],
  ["信号与引脚",/GPIO|程序指定|实接|实际接到|意外连通|仅能输入/,"检查主控引脚与程序中的引脚定义。","程序访问逻辑端口号，插接位置和 GPIO 编号不一定相同。同一网络上的推挽输出可能争用。"],
  ["程序与环境",/烧录|代码|程序|主控|编译|配置|环境|第\s*\d+\s*行/,"从第一条编译反馈开始，核对目标板、语言和入口。","网页只运行已支持的语法和模型。编辑后的草稿要重新烧录，才能改变当前输出。"],
  ["目标验证",/目标|验证时/,"对照目标条件与本次输入、输出和单位。","一次读数只反映一个工作点。固定其他变量，在临界点两侧各测一次。"],
  ["线路连通",/.*/,"沿信号流向找出首个没有接通的节点。","面包板同组孔和板载铜线可以导通。器件两端通常不属于同一个网络。"]
];
export function diagnose(api,coach,q){
  const {parts,pins,wires,editor,course}=api,all=[...parts.values()],board=parts.get(api.target());
  const rows=[],manual=[],seen=new Set(),link=api.circuitGraph(),nets=new Map(),rails=api.powerSources();
  const pin=(p,n)=>pins.get(api.portKey(p.id,n));
  function add(message,refs=[],priority=3){
    if(!message||seen.has(message))return;
    seen.add(message);
    const [topic,,place,why]=/^(请连接|参考线路未接通|以下器件尚未连接)/.test(message)?topics.at(-1):topics.find(([,re])=>re.test(message));
    const matches=refs.filter(Boolean);
    if(!matches.length){
      const names=new Set(message.replace(/GPIO\s+(?=\d)/g,"GPIO").match(/GPIO\d+|D\d+|PA\d+|P\d\.\d|SDA|SCL|3V3|VCC|VDD|DATA|GND|MISO|MOSI|SCK/g)||[]);
      for(const p of all){
        const named=message.includes(p.label)||message.includes(p.model.name);
        if(p!==board&&!named)continue;
        for(const [n] of p.model.contacts){
          if(names.has(n)||names.has(n.replace(/^D/,"GPIO"))||named&&(message.includes("· "+n)||n.startsWith("GND-")&&message.includes(n)))matches.push(pin(p,n));
        }
      }
    }
    rows.push({message:message.slice(0,650),priority,topic,place,why,pins:matches.filter(Boolean).slice(0,18)});
  }
  for(const pair of wires)for(const p of pair){
    const key=link.net(p.part,p.id);
    if(!nets.has(key))nets.set(key,new Set());
    nets.get(key).add(p);
  }
  const generic=api.checkPresetWiring({devices:[],wires:[]});
  if(generic.inputFault||/^(检测到供电端|不同电压)/.test(generic.text))add([generic.text,...generic.items].join(" "),[],0);
  const code=api.readHardwareCode(),hw=code?api.hwChecks(code):null;
  const lesson=api.lessonWiring(),strip=q(".course-strip");
  let linked=false,verified=false;
  if(strip){
    linked=strip.dataset.connected==="true";
    verified=api.current()&&strip.dataset.done==="true";
    const msg=strip.querySelector("output").textContent;
    if(!linked)add(lesson?.issue||msg,lesson?.issue?[]:lesson?.pairs[0],/短接/.test(msg)?0:2);
    else if(!verified&&!/配置检查通过|虚拟烧录完成/.test(msg))add(msg,[],3);
  }else{
    if(hw){
      for(const text of hw.issues)add(text,[],/短接|接反|直连.*电源|电源直连/.test(text)?0:2);
      manual.push(...hw.manual);
    }else if(!generic.inputFault&&generic.items.length)add(generic.text+generic.items.join("、"));
    if(code?.model==="esp"&&["arduino","platformio"].includes(code.environment)){
      const fw=coach.canvas.firmware();
      add(fw.verify(editor.value),[],1);
      for(const text of fw.problems)add(text);
    }
    const preset=api.preset();
    if(preset.devices.length){
      const check=api.report();
      linked=!!check.matched;
      if(check.connections?.length){
        const text="参考线路未接通 "+check.connections[0];
        if(course())add(text,[],4);else manual.push(text+"。自由改线请以实际程序为准。");
      }
    }
  }
  // The physical net, including breadboards and PCB bridges, is the unit of evidence.
  for(const group of nets.values()){
    const ends=[...group],gpio=ends.filter(p=>p.part===board?.id&&/^D\d+$/.test(p.id));
    if(gpio.length>1)add("同一节点连接多个 GPIO "+gpio.map(p=>p.id).join("、")+"。请确认不会同时输出相反电平。",gpio,1);
    const outputs=ends.filter(p=>/^(TXD?|TX0|TX1|TX2|TXD0)$/.test(p.id));
    if(outputs.length>1)add("串口发送端 TX 相连，请核对协议及 TX 与 RX 的方向。",outputs,1);
    if(ends.some(p=>p.id==="SDA")&&ends.some(p=>p.id==="SCL"))add("SDA 与 SCL 位于同一网络，请检查总线。",ends,1);
    if(gpio.length&&ends.some(p=>/^(tt|nema17|pololu2381)$/.test(p.model.key)))add("电机绕组接到 GPIO，请断开并加合适的驱动器。",ends,0);
  }
  function voltage(p,a,b){
    for(const s of rails){
      if(link(p.id,a,s.id,s.positive)&&link(p.id,b,s.id,s.negative))return s.volts;
      if(link(p.id,b,s.id,s.positive)&&link(p.id,a,s.id,s.negative))return -s.volts;
    }
  }
  for(const p of all){
    const {key,spec}=p.model;
    if(["cap","solidcap","tantalum"].includes(key)){
      if(voltage(p,"+","-")<0)add(p.label+" 电容极性接反，断电后核对正负极。",[pin(p,"+"),pin(p,"-")],0);
      manual.push(p.label+" · 按负载脉冲核算 C ≥ IΔt/ΔU，额定耐压需另查手册。");
    }
    if(spec&&/Ω$/.test(spec)&&p.model.contacts.length===2){
      const [a,b]=p.model.contacts.map(([n])=>n),v=voltage(p,a,b);
      if(v){
        const r=parseFloat(spec)*(/kΩ/.test(spec)?1000:/MΩ/.test(spec)?1e6:1);
        const watts=v*v/r,ref=[pin(p,a),pin(p,b)];
        if(r===0)add(p.label+" 0 Ω 电阻跨接电源，存在短接风险。",ref,0);
        else if(key==="resistor"&&watts>.25)add(p.label+" 估算功耗 "+watts.toFixed(3)+" W，超过当前 1/4 W 规格。",ref,0);
        else manual.push(p.label+" · 按理想电源估算 "+watts.toPrecision(3)+" W，请核对额定功率。");
      }
    }
    const info=window.deviceSpecs?.[key];
    if(info?.rails)for(const a of info.rails[0])for(const b of info.rails[1]){
      const v=voltage(p,a,b);
      if(v!=null&&(v<info.vmin||v>info.vmax))add(p.label+" 供电 "+v+" V，参考范围 "+info.vmin+"–"+info.vmax+" V。",[pin(p,a),pin(p,b)],0);
    }
    if(["tt","nema17","pololu2381"].includes(key)){
      const driver=all.find(d=>["tb6612","drv8833","a4988","l298n"].includes(d.model.key)&&
        p.model.contacts.every(([a])=>d.model.contacts.some(([b])=>/^(?:A[O0]?[12]|B[O0]?[12]|OUT[1-4]|[12][AB])/.test(b)&&link(p.id,a,d.id,b))));
      const bridge=window.deviceSpecs?.[driver?.model.key]?.bridge;
      if(!driver)manual.push(p.label+" · 未确认桥路，请核对相线、负载和驱动型号。");
      else{
        const vm=voltage(driver,"VM",driver.model.key==="tb6612"?"GND-A":"GND");
        const limit=vm!=null&&bridge?.threshold&&vm<bridge.threshold?bridge.low:bridge?.over;
        if(limit&&info?.motor&&vm>0){
          const current=info.motor.stall*vm/info.motor.volts;
          const evidence=p.label+" 堵转电流粗估 "+current.toFixed(2)+" A，"+driver.label+" 参考限值 "+limit+" A。";
          if(current>limit)add(evidence+"请核对驱动限流。",[],1);else manual.push(evidence);
        }else manual.push(driver.label+" · 缺少当前工况的驱动限流或堵转电流，请核对电源余量与散热。");
      }
    }
  }
  if(api.running()&&!api.current())add("运行的程序与编辑区版本不一致，请停止后重新烧录。");
  rows.sort((a,b)=>a.priority-b.priority);
  const active=!!(api.current()||api.circuitActive());
  return {rows,manual:[...new Set(manual)],linked,verified,active,board,
    ready:active&&!rows.length,code,lesson};
}

// Only offer a source edit when exactly one numeric argument or declaration matches.
export function pinEdit(api,d){
  const message=d.rows[0]?.message||"",m=message.match(/程序使用 GPIO ([\d/]+)，实接 GPIO ([\d/]+)，/);
  if(!m||!d.code||d.code.model!=="esp")return;
  const before=m[1].split("/"),after=m[2].split("/");
  if(before.length!==after.length)return;
  const syntax=/^DHT/.test(message)?/\bDHT\s+\w+\s*\(\s*(\w+)/g:
    /^I²C/.test(message)?/\bWire\.begin\(\s*(\w+)\s*,\s*(\w+)/g:
    /^舵机/.test(message)?/\b\w+\.attach\(\s*(\w+)/g:
    /^模拟/.test(message)?/\banalogRead\(\s*(\w+)/g:null;
  if(!syntax)return;
  const source=api.editor.value,matches=[...source.matchAll(new RegExp(syntax.source,"gd"))];
  if(matches.length!==1)return;
  const i=before.findIndex((v,j)=>v!==after[j]);
  if(i<0||before.filter((v,j)=>v!==after[j]).length!==1)return;
  const call=matches[0],arg=call[i+1];
  let pos=call.indices[i+1][0];
  if(arg!==before[i]){
    if(!/^[a-zA-Z_]\w*$/.test(arg))return;
    const defs=[...source.matchAll(new RegExp("(?:#\\s*define\\s+|\\b(?:int|uint8_t|byte|auto)\\s+)"+arg+"(?:\\s*=\\s*|\\s+)"+before[i]+"\\b","g"))];
    if(defs.length!==1)return;
    pos=defs[0].index+defs[0][0].length-before[i].length;
  }
  const content=source.slice(0,pos)+after[i]+source.slice(pos+before[i].length);
  if(api.validate({...d.code,content}))return;
  return {content,line:source.slice(0,pos).split("\n").length,from:before[i],to:after[i]};
}
