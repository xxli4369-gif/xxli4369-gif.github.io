// One bounded register program per lesson. No evaluation of student JavaScript.
function runLessonC(source,registers,input,constants={}) {
  if(source.length>8000)throw Error("课程程序限 8000 字符。");
  const s=source.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g,m=>m.replace(/[^\n]/g," "));
  const real=input!==undefined;
  const functions={floor:Math.floor,ceil:Math.ceil,fabs:Math.abs,sqrt:Math.sqrt,exp:Math.exp,exp2:x=>2**x,
    log:Math.log,tan:Math.tan,cos:Math.cos,round:x=>Math.sign(x)*Math.round(Math.abs(x))};
  const tokens=[...s.matchAll(/0[xX][\da-fA-F]+[uU]?|0[bB][01]+[uU]?|\d*\.\d+|\d+[uU]?|[a-zA-Z_]\w*(?:->\w+)?|<<|>>|[|&^+\-]=|\S/g)];
  let pos=0;
  const peek=()=>tokens[pos]?.[0], take=()=>tokens[pos++]?.[0];
  const fail=msg=>{throw Error("第 "+s.slice(0,tokens[pos]?.index??s.length).split("\n").length+" 行，"+msg)};
  const expect=x=>{if(peek()!==x)fail("这里需要 "+x+"，请检查前一条语句。");take()};
  const ops={"|":1,"^":2,"&":3,"<<":4,">>":4,"+":5,"-":5,"*":6,"/":6,"%":6};
  const vars=new Map(Object.entries(registers)),written=new Set(),integers=new Set();
  for(const [key,value] of Object.entries(constants))vars.set(key,value);
  if(real){vars.set("LAB_IN",input);vars.set("LAB_PI",Math.PI)}
  function calc(op,a,b){
    if((op==="/"||op==="%")&&!b)fail("除数不能为 0。");
    if((op==="<<"||op===">>")&&(b<0||b>31))fail("移位数需在 0 到 31 之间。");
    switch(op){
      case "|":return a|b; case "&":return a&b;case "^":return a^b;
      case "<<":return a<<b;case ">>":return a>>>b;
      case "+":return a+b;case "-":return a-b;case "*":return a*b;
      case "/":return real?a/b:Math.trunc(a/b);case "%":return a%b;
    }
  }
  function expression(min=1,depth=0){
    if(depth>32)fail("表达式嵌套过深。");
    const word=peek();let n;
    if(word==="("){take();n=expression(1,depth+1);expect(")")}
    else if(word==="~"||word==="-"||word==="+"){take();n=expression(7,depth+1);if(word==="~")n=~n;if(word==="-")n=-n}
    else if(real&&Object.hasOwn(functions,word)){take();expect("(");n=functions[word](expression(1,depth+1));expect(")")}
    else if(/^[\d.]/.test(word)&&word!=="."){take();n=Number(word.replace(/[uU]$/,""))}
    else if(vars.has(word)){take();n=vars.get(word)}
    else fail("无法读取 "+(word||"空表达式")+"，请使用本课寄存器或已定义的整数。");
    while(Object.hasOwn(ops,peek())&&ops[peek()]>=min){
      const op=take();n=calc(op,n,expression(ops[op]+1,depth+1));
    }
    if(real?!Number.isFinite(n):!Number.isSafeInteger(n))fail(real?"计算结果无效，请检查输入范围。":"整数超出范围。");
    return n;
  }
  expect("int");expect("main");expect("(");if(peek()==="void")take();expect(")");expect("{");
  while(peek()!=="}"&&peek()!=="return"){
    const type=peek();
    const declaration=real?["double","int"].includes(type):["unsigned","int","uint8_t","uint16_t","uint32_t"].includes(peek());
    if(declaration&&take()==="unsigned"&&peek()==="int")take();
    const name=peek();
    if(real&&(["LAB_IN","LAB_PI"].includes(name)||Object.hasOwn(constants,name)))fail(name+" 只读，请给本课输出变量赋值。");
    if(!name|| (declaration?(!/^[a-zA-Z_]\w*$/.test(name)||vars.has(name)):!vars.has(name)))
      fail("请核对 "+(name||"程序结尾")+(real?"。请声明 double 变量或写入本课指定的输出。":"。本课仅支持整数声明和指定寄存器赋值。"));
    take();const op=peek();
    if(op!=="="&&(declaration||!["|=","&=","^=","+=","-="].includes(op)))fail("这里应写赋值符号 = 。");
    take();const val=expression();expect(";");
    const result=op==="="?val:calc(op[0],vars.get(name),val);
    if(type==="int")integers.add(name);
    vars.set(name,real&&integers.has(name)?Math.trunc(result):result);written.add(name);
  }
  if(peek()==="return"){take();expect("0");expect(";")}
  expect("}");if(peek())fail("main 之后还有未处理的代码。");
  for(const name of Object.keys(registers))if(!written.has(name))throw Error("还没有给 "+name+" 赋值。在 main 中写入配置，末尾加分号。");
  return Object.fromEntries(vars);
}

function lessonPlan(u,t,v){
  const stm=t.id==="stm32",mcs=t.id==="8051",kind=u.id.split("-").pop();
  const board=stm?"stm32f103c8t6":mcs?"at89s52":"edu-"+t.id;
  const plus=stm?"VDD":"VCC",ground=stm?"VSS":"GND";
  const devices=[[board,90,90]],edges=[];
  const add=(key,x,y,spec)=>devices.push([key,x,y,key,spec]);
  const wire=(a,b,c,d)=>edges.push([a,b,c,d]);
  const from=(p,key,id)=>wire(board,p,key,id);
  const adc=kind==="adc",key=kind==="key",pulse=["irq","alarm"].includes(kind);
  const led=["gpio","alarm","pwm","avr"].includes(kind);
  const signal=u.trainer.signal.split(" · ")[0];
  if(led){
    const y=kind==="alarm"?338:153;
    add("resistor",470,y,mcs?"2.2 kΩ":"1 kΩ");add("redled",732,y-36);
    from(mcs?plus:t.pin,"resistor","1");wire("resistor","2","redled","A 阳极");
    from(mcs?t.pin:ground,"redled","K 阴极");
  }
  if(key||pulse){
    const k=key?"button6":"course-pulse";add(k,520,89);
    from(t.input,k,key?"A1":"OUT");from(ground,k,key?"B1":"GND");
    if(key){
      add("resistor",491,320,"10 kΩ");
      from(plus,"resistor","1");from(t.input,"resistor","2");
    }
  }else if(adc||kind==="dma"){
    add("pot10k",510,120);
    from(plus,"pot10k","VCC");from(ground,"pot10k","GND");from(stm?"PA0-WKUP":signal,"pot10k","SIG");
  }else if(kind==="uart"){
    add("course-rx",506,116);from(signal,"course-rx","RX");from(ground,"course-rx","GND");
  }else if(u.id==="chip-stm32"){
    add("servo",530,80);add("dc5",544,356);
    from("PA0-WKUP","servo","PWM 橙线");from(ground,"servo","GND 棕线");
    wire("dc5","+ 正极","servo","VCC 红线");wire("dc5","− 负极","servo","GND 棕线");
  }else if(kind==="mask"){
    add("course-bank",500,129);
    from(plus,"course-bank","VCC");for(let i=0;i<4;i++)from("P1."+i,"course-bank","D"+i);
  }else if(!led){
    // The monitor firmware mirrors internal events onto a pin, not a real timer output mapping.
    add("course-probe",520,150);
    from(t.pin,"course-probe","IN");from(ground,"course-probe","GND");
  }
  const reg=({gpio:stm?"GPIOA->BSRR":mcs?"P1":"LAB_OUT",mask:"P1",key:"LAB_SAMPLES",irq:"LAB_PULSES_PER_REV",
    alarm:"LAB_LIMIT_RPM",adc:"LAB_ADC_ENABLE",timer:"TIM2->ARR",clock:"LAB_PLL_MUL",dma:"DMA1_Channel1->CNDTR",
    pwm:"LAB_DUTY",uart:stm?"USART1->DR":mcs?"SBUF":"LAB_TX",budget:"LAB_RATE_HZ",project:"LAB_SETTING",
    stm32:"TIM2->CCR1",reload:"TH0",avr:"LAB_PWM",rp2040:"LAB_ADC_U16"})[kind]||"LAB_VALUE";
  const registers={[reg]:0};
  let line=reg+" = "+v+";",meaning=u.dial[0]+"取 "+u.dial[1]+" 至 "+u.dial[2]+" "+u.dial[5]+"。";
  let read=r=>r[reg];
  function requireValue(condition,message){if(!condition)throw Error(message)}
  if(stm&&kind==="gpio"){
    line=reg+" = 1u << "+(v?5:21)+";";meaning="BSRR 的第 5 位使 PA5 置高，第 21 位使它置低。";
    read=r=>{requireValue([32,1<<21].includes(r[reg]),"请只写 PA5 的置位或复位掩码。"+meaning);return +(r[reg]===32)};
  }else if(mcs&&["gpio","mask"].includes(kind)){
    line="P1 = "+(kind==="mask"?"0xFF ^ (1 << "+v+")":v?"0xFF":"0xFE")+";";
    meaning=kind==="mask"?"P1 低四位仅一位为 0，保留高四位为 1。":"P1.0 输出 0 时灌电流点亮，其他位保持 1。";
    read=r=>{const i=[254,253,251,247].indexOf(r.P1);requireValue(kind==="mask"?i>=0:[254,255].includes(r.P1),meaning);return kind==="mask"?i:r.P1&1};
  }else if(adc){
    line=reg+" = 1;";meaning="写 1 启动 ADC，再用画布上的电位器改变输入电压。";
    read=(r,knob)=>{requireValue(r[reg]===1,meaning);return knob};
  }else if(u.id==="chip-8051"){
    delete registers[reg];Object.assign(registers,{TH0:0,TL0:0,TR0:0});
    line="unsigned int start = 65536 - "+v+" * 1000;\n    TH0 = start >> 8;\n    TL0 = start & 255;\n    TR0 = 1;";
    meaning="T0 模式 1，每毫秒 1000 次计数。将初值拆到 TH0、TL0，置 TR0 为 1。";
    read=r=>{requireValue(r.TH0>=0&&r.TH0<256&&r.TL0>=0&&r.TL0<256&&r.TR0===1,meaning);return (65536-r.TH0*256-r.TL0)/1000};
  }else if(kind==="timer"||u.id==="chip-stm32"){
    registers["TIM2->PSC"]=0;line="TIM2->PSC = 71;\n    "+line;
    if(kind!=="timer"){registers["TIM2->ARR"]=0;line="TIM2->ARR = 19999;\n    "+line}
    meaning="定时器 72 MHz，PSC 写 71。"+(kind==="timer"?"更新中断翻转 PA5。":"ARR 写 19999。")+meaning;
    read=r=>{requireValue(r["TIM2->PSC"]===71&&(kind==="timer"||r["TIM2->ARR"]===19999),meaning);return r[reg]};
  }
  const code=body=>"int main(void) {\n    "+body+"\n    return 0;\n}";
  const starter=code("// "+meaning+"\n    // "+Object.keys(registers).join("、")+" 在这里赋值\n    ");
  function compile(source,knob=50){
    const r=runLessonC(source,registers),n=read(r,knob);
    requireValue(Number.isInteger(n)&&n>=u.dial[1]&&n<=u.dial[2],u.dial[0]+" 得到 "+n+"，请使用 "+u.dial[1]+" 到 "+u.dial[2]+" 的整数。");
    return n;
  }
  return {board,devices,edges,compile,starter,reference:code(line),meaning,led,kind,key,adc,pulse};
}

let chipLab;
function installCourseModels(){
  function card(key,name,names,controller=false){
    const width=262,height=70+Math.ceil(names.length/2)*36;
    const contacts=names.map((n,i)=>[n,i%2?96:4,(63+Math.floor(i/2)*36)/height*100,null,i%2?"right":"left"]);
    models.set(key,{name,key,width,height,ratio:width/height,category:"课程实验",tags:["教学","课程"],controller,
      interactive:true,card:true,contacts,layout:"terminal",note:"课程逻辑端子 · 非芯片封装图"});
  }
  card("spice-supply","可调直流电源 · SPICE",["+ 正极","− 负极"]);
  card("spice-load","可调电子负载 · SPICE",["IN+","IN-"]);
  for(const k of ["spice-supply","spice-load"])models.get(k).category="虚拟仪器";
  card("course-pulse","脉冲源 · 1 秒",["OUT","GND"]);
  card("course-probe","课程监测端",["IN","GND"]);
  card("course-bank","低有效灯组 · 内置限流",["VCC","D0","D1","D2","D3"]);
  card("course-rx","串口接收 · 电平适配",["RX","GND"]);
  card("course-load","电子负载 · 教学",["EN","GND","IN+","IN-"]);
  card("course-bias","基极恒流驱动 · 教学",["EN","GND","VCC","OUT"]);
  card("course-dc","可调直流源 · 教学",["+ 正极","− 负极"]);
  card("course-sense","10:1 隔离变送器",["IN+","IN-","OUT","GND"]);
  card("course-meter","隔离测量 · 教学",["SDA","SCL","VCC","GND","IN+","IN-"]);
  card("course-terminators","CAN 终端组 · 可调",["CANH","CANL"]);
  card("course-trace","铜走线 · 50 mm",["A","B"]);
  card("course-buck","同步降压级 · 教学",["IN","GND","SW","EN"]);
  card("course-reg","3.3 V 稳压 · η 85%",["IN","GND","OUT"]);
  card("course-buffer","双输出冲突 · 隔离模型",["VCC","GND","H","L","EN"]);
  card("course-series","串联电阻组 · 1 kΩ / 只",["A","B"]);
  Academy.installMeters?.(card);
  for(const t of Academy.tracks.slice(3)){
    const extra=t.lessons.filter(u=>/-(adc|uart)$/.test(u.id)).map(u=>u.trainer.signal.split(" · ")[0]);
    card("edu-"+t.id,t.model+" · 教学板",[...new Set(["VCC","GND",t.pin,t.input,...extra])],true);
  }
}
function selectCourse(id,value,trial="",calc=false){
  trial=typeof trial==="string"&&/^[a-z0-9-]{8,64}$/.test(trial)?trial:"";
  const unit=window.Academy?.lookup(id);
  const parameter=window.Academy?.exerciseValue(unit,value);
  const physical=!!unit?.bench?.rig&&!calc,mode=physical?"circuit":unit?.bench?"calc":"register";
  if(chipLab&&chipLab.mode===mode&&chipLab.u.id===id&&chipLab.trial===trial&&projectType==="create"&&chipLab.v===parameter)return;
  if(chipLab){chipLab.dispose();chipLab=null;presets.create=projectPresets().create}
  if(!hosted||!Academy.hasExercise(unit)||projectType!=="create")return;
  const v=parameter,t=physical?{id:"circuit",model:"ESP32 · 接线实验",input:"D27"}:unit.bench?{id:"meter",model:"ESP32 · 工程计算"}:Academy.trackFor(unit);
  const plan=physical?courseHardware(unit,v):unit.bench?Academy.meterPlan(unit,v,(code,x)=>runLessonC(code,{LAB_OUT:0},x).LAB_OUT):lessonPlan(unit,t,v);
  const u=unit.bench?{...unit,mode,trainer:plan.trainer}:unit;
  const {board,edges,devices,compile,starter,reference,meaning}=plan;
  const {stimulus,run}=u.trainer;
  const goal=trial?run(v).reading:u.trainer.goal;
  const native=supportedEnvironments[board]||[];
  environments.lesson={name:"课程实验 · C 子集",language:"C",file:"lesson.c",build:"课程 C 子集 · 外设行为仿真",source:starter};
  supportedEnvironments[board]=["lesson",...native];
  presets.create={name:t.model+" · "+u.lab,brand:"自主实验",note:"按引脚接线，完成 main 中的配置后烧录运行。",devices,wires:[],source:starter};
  const strip=node("section","","course-strip"),guide=node("dialog","","course-guide");
  const el=s=>strip.querySelector(s),esc=Academy.esc;
  const condition=stimulus?stimulus[0]+" "+stimulus[4]+" "+stimulus[5]:"";
  const goalText=(trial&&!u.bench?u.dial[0]+" "+v+" "+u.dial[5]+" · ":"")+(condition?condition+" 时，":"")+"目标 "+goal;
  strip.innerHTML=`<div><a href="${Academy.course(u)}${trial?"#trial":""}">‹ 返回本课</a><b>${esc(u.lab)}</b><span>${esc(goalText)}</span></div>
    <div><strong data-step></strong><output aria-live="polite"></output></div>
    <aside>${stimulus?`<label>${esc(stimulus[0])} <input type="range" min="${stimulus[1]}" max="${stimulus[2]}" step="${stimulus[3]}" value="${stimulus[4]}"><b></b></label>`:""}
    <button data-manual>实验手册</button><button data-inspect>小芯检查</button></aside>`;
  const input=el("input");
  let number;
  if(input&&u.bench){
    number=document.createElement("input");
    number.type="number";number.min=input.min;number.max=input.max;number.step=input.step;number.value=input.value;
    number.setAttribute("aria-label","精确输入"+stimulus[0]+" "+stimulus[5]);
    number.required=true;
    number.onchange=()=>{
      if(!number.reportValidity())return;
      input.value=number.value;input.oninput();
    };
    number.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();number.onchange()}};
    number.onblur=()=>{if(!number.validity.valid)number.value=input.value};
    const holder=el("label"),row=node("div","","meter-settings");
    input.setAttribute("aria-label",stimulus[0]);
    row.append(node("span",stimulus[0],"quantity-title"),input,number,el("label b"));
    holder.replaceWith(row);
  }
  const part=k=>[...parts.values()].find(p=>p.model.key===k);
  const endpoint=(k,p)=>models.get(k).name+" · "+p;
  const line=e=>endpoint(...e)+" → "+endpoint(e[2],e[3]);
  const active=()=>part(board)?.id===target.value&&ide.value==="lesson";
  const monitor=devices.some(d=>d[0]==="course-probe");
  const instructions=plan.instructions||"最小系统已供电，时钟、复位及外设初始化由教学模型提供。"+(monitor?"课程监测端经 "+t.pin+" 观察内部事件，属于教学映射。":"")+
    "课程 C 支持整数变量、算术、位运算和下列赋值。LAB_ 开头的是教学参数。实机需补齐初始化、中断和控制逻辑。";
  guide.innerHTML=`<form method="dialog"><button>关闭</button></form><small>${esc(t.model)} · 自主实验</small><h2>${esc(u.lab)}</h2>
    <p>${esc(u.task)}</p><b>${esc(goalText)}</b><h3>1　按顺序连接端子</h3><ol>${edges.map(e=>"<li>"+esc(line(e))+"</li>").join("")}</ol>
    <h3>2　编写并烧录</h3><p>${esc(instructions)}</p><p>${esc(meaning)}</p>
    <details><summary>查看参考写法 · 课堂参数 ${v}${esc(u.dial[5])}</summary><pre>${esc(reference)}</pre><button type="button" data-copy>填入参考程序</button></details>
    <h3>3　观察并调整</h3><p>${esc(u.formula)}。改变输入或修改程序，再次烧录，观察读数能否达到目标。</p><output></output>`;
  function wiring(preview=null){
    for(const [k,,,,spec] of devices){
      const p=part(k);
      if(!p)return "请补回 "+models.get(k).name+"。";
      if(spec&&p.model.spec!==spec)return "本课电阻需要 "+spec+"，请更换后再试。";
    }
    const link=circuitGraph(physical),pin=(k,p)=>pins.get(portKey(part(k).id,p));
    const connected=(a,b,c,d)=>link(part(a).id,b,part(c).id,d);
    const g=u.bench?"GND-R":t.id==="stm32"?"VSS":"GND",s=u.bench?"3V3":t.id==="stm32"?"VDD":"VCC";
    // Allow either orientation of a resistor or momentary switch.
    const flip=part("resistor")&&edges.some(([a,b,c,d])=>
      c==="resistor"&&connected(a,b,c,String(3-Number(d)))||
      a==="resistor"&&connected(a,String(3-Number(b)),c,d));
    const reverse=(plan.key||physical&&edges.some(e=>e.includes("button6")))&&(connected(board,t.input,"button6","B1")||connected(board,g,"button6","A1"));
    const nets=edges.map(e=>e.map((p,i)=>i%2&&flip&&e[i-1]==="resistor"?String(3-Number(p)):
      i%2&&reverse&&e[i-1]==="button6"?(p==="A1"?"B1":"A1"):p));
    if(connected(board,g,board,s))return "电源与地短接，请断开 "+s+" 和 "+g+" 之间的导线。";
    const held=plan.key&&part("button6").level;
    const terminals=[[board,g],[board,s]];
    // The A4988 carrier ties logic and motor ground internally. The motor
    // return still goes to GND-M so its current does not traverse logic wiring.
    if(physical&&u.id==="step")terminals.push(["a4988","GND","a4988","GND-M"]);
    for(const [a,b,c,d] of nets){
      const joined=[a,b,c,d];
      for(let i=terminals.length-1;i>=0;i--){
        if(terminals[i].some((k,j,r)=>!(j%2)&&((k===a&&r[j+1]===b)||(k===c&&r[j+1]===d)))){
          joined.push(...terminals.splice(i,1)[0]);
        }
      }
      terminals.push(joined);
    }
    for(let i=0;i<terminals.length;i++)for(const right of terminals.slice(i+1)){
      const [a,b]=terminals[i],[c,d]=right;
      if(connected(a,b,c,d)&&!(held&&[b,d].includes(g)&&[b,d].includes(t.input)))
        return b+" 与 "+d+" 意外连通，请断开错误连线。";
    }
    if(physical){
      const allowedSources=new Set(devices.map(([k])=>part(k).id));
      const netsInUse=new Set(terminals.flatMap(group=>group.flatMap((k,i)=>i%2?[]:[link.net(part(k).id,group[i+1])])));
      for(const src of powerSources()){
        const plus=link.net(src.id,src.positive),minus=link.net(src.id,src.negative);
        if(plus&&plus===minus)return "电源正负端短接，请断电检查 "+src.positive+" 和 "+src.negative+"。";
        if(!allowedSources.has(src.id)&&netsInUse.has(plus))return "检测到课外电源接入实验节点，请先断开额外供电。";
      }
    }
    if(preview){
      if(held)return "请先松开按键，再检查按键两侧的接线。";
      // A partial net is safe to extend only if every attached terminal belongs
      // to the same lesson node. Breadboard holes may bridge endpoints.
      const expected=new Map(),actual=new Map();
      for(const group of terminals)for(let i=0;i<group.length;i+=2){
        const p=pin(group[i],group[i+1]);
        if(!p)return "课程端子缺失，请核对器件型号。";
        expected.set(p,group);
        if(group[i]==="button6")expected.set(pin("button6",p.id[0]+"2"),group);
        const net=link.net(p.part,p.id);
        if(actual.has(net)&&actual.get(net)!==group)return "不同节点意外连通，请先检查 "+p.id+" 附近的导线。";
        actual.set(net,group);
      }
      for(const pair of wires)for(const p of pair){
        const group=actual.get(link.net(p.part,p.id));
        if(group&&expected.get(p)!==group&&!parts.get(p.part)?.model.breadboard)
          return "实际接到 "+parts.get(p.part).label+" · "+p.id+"，与本课要求不符。请先删除错误导线。";
      }
      for(const [a,b,c,d] of nets)if(!connected(a,b,c,d))preview.pairs.push([pin(a,b),pin(c,d)]);
      preview.lines=nets.map(line);
      return "";
    }
    for(const e of nets)if(!connected(...e)){
      const [a,b,c,d]=e,first=pin(a,b),second=pin(c,d);
      for(const end of [first,second])end?.control.classList.add("lab-tip");
      const wrong=wires.find(w=>w.includes(second))?.find(x=>x!==second);
      return (wrong&&wrong.part===first?.part?"实际接到 "+wrong.id+"。":"")+"请连接 "+line(e);
    }
    const expected=new Set(nets.filter(([k])=>k===board).map(e=>e[1]));
    for(const pair of wires)for(const p of pair)if(p.part===part(board).id&&!expected.has(p.id)){
      for(const id of expected)if(connected(board,id,board,p.id))
        return "请断开多余导线，"+p.id+" 与 "+id+" 不应连在同一节点。";
    }
    return "";
  }
  let state="",lastSaved="",observation;
  const scope=physical?courseScope(root,u.lab):null;
  if(scope){
    const out=el("output");
    out.tabIndex=0;out.setAttribute("role","button");out.title="展开完整读数和波形";
    out.onclick=()=>scope.open(state,observation);
    out.onkeydown=e=>{if(["Enter"," "].includes(e.key)){e.preventDefault();out.click()}};
  }
  function update(){
    root.querySelectorAll(".lab-tip").forEach(p=>p.classList.remove("lab-tip"));
    const source=editor.value,controller=part(board),fw=firmware.get(controller?.id),knob=part("pot10k")?.level??50;
    if(input&&plan.sync)input.value=plan.sync(Number(input.value));
    const x=input?Number(input.value):undefined;
    if(input){
      if(number&&document.activeElement!==number)number.value=input.value;
      el("aside b").textContent=number?stimulus[5]:x+" "+stimulus[5];
    }
    const problem=wiring();
    strip.dataset.connected=String(!problem);
    let message=problem,stage="1 / 3　接线",result,n,done=false;
    if(!problem){
      stage="2 / 3　编程";
      if(!active())message="请选择 "+t.model+" 和「课程实验 · C 子集」。";
      else try{
        n=compile(source,knob);
        if(fw?.source!==source||fw?.ide!=="lesson")message="配置检查通过，请点击「烧录并运行」。";
        else if(!fw.running)message="虚拟烧录完成，请点击「运行」。";
        else{
          stage="3 / 3　验证";
          const pressed=plan.key&&part("button6").level;
          if(plan.measure)n=x;
          result=plan.measure?plan.measure(source,x):run(n,pressed?Math.max(x,stimulus[2]):x);
          const same=!pressed&&(!input||x===stimulus[4]);
          done=same&&result.ok!==false&&result.reading===goal&&(!trial||n===v);
          message=result.reading+" · "+result.detail+(plan.kind==="dma"?" · 输入 "+knob+"%":"");
          if(done){
            stage="实验达标";
            if(lastSaved!==message){
              if(Academy.write(owner,u,{setting:n,passed:true,goalMet:true,handsOn:true,sample:message,sampledAt:Date.now()}))lastSaved=message;
              else message+=" · 本机未能保存进度";
            }
          }else if(same&&physical)message+="。"+(result.hint||"输入条件正确，请检查程序输出、支路负载和接线。")+"目标 "+goal;
          else if(!same||!plan.measure)message+=same?"。请调整"+u.dial[0]+(trial?"至 "+v+" "+u.dial[5]:"")+"，目标 "+goal:"。验证时请设为 "+condition;
        }
      }catch(e){message=e.message}
    }
    if(physical&&fw?.kind==="lesson"&&fw.running&&!result)fw.serial=message;
    if((problem||!active()||fw?.source!==source||physical&&fw?.running&&!result)&&fw?.kind==="lesson"&&fw.running){
      stopFirmware(fw);renderFirmware();
    }
    observation=result;
    if(scope)el("output").dataset.trace=String(!!result?.trace);
    state=stage+" · "+message;
    strip.dataset.done=String(done);el("[data-step]").textContent=stage;el("output").textContent=message;
    guide.querySelector("output").textContent=state;
    const led=part("redled");
    if(plan.led&&led){
      const light=result?(result.light??result.duty):0;
      if(led.indicator)led.indicator.dataset.on=String(!!light);
      led.figure.style.setProperty("--light",light);led.stageOutputs=[light*100];
      showPart(led,result?(light?"亮 "+Math.round(light*100)+"%":"灭"):"",!!light);
    }
    if(u.id==="chip-stm32"&&part("servo")?.arm){
      const p=part("servo"),angle=Math.round((n-500)*.09);
      p.arm.hidden=!result;p.stageOutputs=result?[angle]:[];
      if(result)p.arm.style.transform="rotate("+(-angle)+"deg)";
      showPart(p,result?angle+"°":"",!!result);
    }
    for(const [k] of devices)if(k.startsWith("course-")&&part(k)){
      const label=k===plan.input?x+" "+stimulus[5]:k==="course-pulse"?x+" 脉冲/s":k==="course-bank"?result?.detail:result?.reading;
      showPart(part(k),label||"",!!result);
    }
    if(active())plan.render?.(result);
    if(result){fw.serial=message;monitorOutput.unshift([u.trainer.signal,result.reading])}
    if(active())log(state);
    return state;
  }
  function flash(){
    update();
    if(strip.dataset.connected!=="true")return false;
    try{compile(editor.value)}catch{return false}
    stopFirmware(firmware.get(target.value));
    firmware.set(target.value,{kind:"lesson",source:editor.value,ide:"lesson",running:false});
    renderFirmware();updateDisplays();return true;
  }
  function reply(question){
    const sample=/参考程序|参考代码|生成代码|写代码/.test(question);
    const diagnostic=update();
    const feedback=strip.dataset.done==="true"?"已在规定条件下达标，可以回到课程继续学习。":strip.dataset.connected==="false"?"先完成高亮引脚之间的接线。":meaning;
    return {text:diagnostic+"\n"+feedback+" "+u.formula+"。"+(sample?physical?"参考程序使用本次条件，使用后会记录为已求助。":u.bench?"程序将用多组输入校验。使用参考程序会记录为已求助。":trial?"参考程序使用本次预测参数，使用后会记录为已求助。":"参考程序使用课堂参数，达标请自己计算。":""),
      items:wiringPlan().lines,matched:strip.dataset.connected==="true",code:sample&&active()?{label:u.lab,content:reference}:null};
  }
  const edit=()=>{if(active())updateDisplays()};
  function wiringPlan(){
    const preview={id:u.id,title:u.lab,meaning,pairs:[],lines:edges.map(line),reference:()=>reply("参考程序")};
    preview.issue=wiring(preview);
    return preview;
  }
  const blinkTimer=plan.blink?setInterval(()=>{if(active()&&firmware.get(target.value)?.running)updateDisplays()},100):null;
  chipLab={u,v,mode,goal,trial,starter,active,compile,flash,update,reply,wiringPlan,
    initializeInputs(){
      plan.touch?.(v,true);
      const knob=part("pot10k");
      if(trial&&plan.adc&&knob)knob.level=v;
    },
    spiceBoard(id){
      if(u.bench||part(board)?.id!==id)return;
      return {gnd:t.id==="stm32"?"VSS":"GND",supply:t.id==="stm32"?"VDD":"VCC",volts:t.volts,training:true};
    },
    spicePins(){
      if(!active())return {};
      if(!physical){
        if(!observation||u.bench||plan.adc||plan.key||plan.pulse&&plan.kind!=="alarm"||!Number.isFinite(observation.duty))return {};
        return {[t.pin]:{level:observation.duty,hz:observation.period?1000/observation.period:0}};
      }
      const r=plan.compile(editor.value,Number(input.value)),out={};
      if(Number.isFinite(r.GPIO18))out.D18={level:r.GPIO18};
      if(Number.isFinite(r.GPIO19))out.D19={level:r.GPIO19};
      if(Number.isFinite(r.PWM18))out.D18={level:r.PWM18/(u.bench.rig==="motion"?100:255)};
      if(Number.isFinite(r.PWM19))out.D19={level:r.PWM19/100};
      if(plan.blink)out.D18={level:.5,hz:r.HALF_MS?500/r.HALF_MS:500000/(r.ARR+1)};
      if(Number.isFinite(r.ANGLE18))out.D18={hz:50,level:(500+2000*r.ANGLE18/180)/20000};
      return out;
    },
    spiceOverrides(){
      if(!physical)return {};
      const x=Number(input.value),rig=u.bench.rig,settings={};
      const configure=(key,value)=>{const p=part(key);if(p)settings[p.id]={value}};
      if(rig==="light"&&["led","pcb-led","pcb-connector"].includes(u.id))configure("resistor",x);
      if(rig==="power"){
        configure("course-dc",u.id==="ohm-power"?10*x:x);
        configure("cement",10);
        configure("course-load",["pcb-ldo","bjt-switch"].includes(u.id)?x:u.id==="buck-duty"?100:x*1000);
        configure("course-bias",x/20);
        const cell=part("lipo1s");if(cell)settings[cell.id]={value:3.7,esr:.2};
      }
      if(rig==="switch")configure("resistor",u.id==="pcb-switch"?x*1000:10000);
      if(rig==="storage"){
        const [r,c]=({"pcb-rc":[10000,x/1000],"pcb-minimum":[x*1000,1],"pcb-assembly":[1e5,x],
          "pcb-i2c":[x,.0001],"rc-time-constant":[x,.1]})[u.id];
        configure("resistor",r);configure("ceramic",c);
      }
      if(rig==="divider"){
        configure("resistor",u.id==="mcu-power"?x*1000:10000);
        configure("resistor10k",u.id==="series-parallel"?x*1000:10000);
        configure("ldr",x*1000);configure("carbon",x*1000);
      }
      if(rig==="amplifier"){configure("resistor",x*1000);configure("r0805",1000)}
      return settings;
    },
    restoreInputs(){if(physical&&u.id==="button")plan.touch(Number(input.value))},
    getStimulus:()=>input?Number(input.value):undefined,
    setStimulus:x=>{if(input)input.value=Number.isFinite(x)?x:stimulus[4]},
    dispose(){
    if(blinkTimer)clearInterval(blinkTimer);
    scope?.dispose();
    strip.remove();guide.remove();editor.removeEventListener("input",edit);
    if(native.length)supportedEnvironments[board]=native;else delete supportedEnvironments[board];
    delete environments.lesson;
  }};
  find(".studio-header").after(strip);root.append(guide);
  if(input)input.oninput=()=>{plan.touch?.(Number(input.value));updateDisplays();markChange()};
  el("[data-manual]").onclick=()=>guide.showModal();
  el("[data-inspect]").onclick=()=>{toggleAssistant(true);askAssistant("请检查我的课程实验，下一步怎么做？")};
  guide.querySelector("[data-copy]").onclick=()=>{
    if(!active()){guide.querySelector("output").textContent="请先切回课程实验环境。";return}
    if(editor.value!==starter&&editor.value!==reference&&!confirm("用课堂参考程序替换本课的编辑内容？"))return;
    editor.value=reference;editor.dispatchEvent(new Event("input",{bubbles:true}));guide.close();
  };
  editor.addEventListener("input",edit);
}
