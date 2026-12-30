(()=>{
"use strict";
const {esc,mm,validate,inspect}=XCBoard;
const {lib,bodies,nets,layout,route,drc}=XCDesign;
function modal(root,cls,title,html){
  const box=document.createElement("dialog");
  box.className=cls;box.setAttribute("aria-label",title);
  box.innerHTML=html;root.append(box);
  box.onkeydown=e=>e.stopPropagation();
  box.oncancel=e=>e.stopPropagation();box.onclose=()=>box.remove();box.showModal();
  return {box,q:s=>box.querySelector(s),all:s=>box.querySelectorAll(s)}
}
const {definition,libraryPart,spec}=XCDesign;
const behaviors={passive:"仅设计与布线",header:"外接端子",r:"电阻",c:"电容",l:"电感",key:"常开按键",diode:"二极管",led:"LED",esp:"可编程 ESP32"};
const behavior=f=>["passive","header"].includes(f.kind)?behaviors[f.kind]:"可仿真";
const catalogKey="xc.pcb.templates.v1";
const groups=[
  ["主控与开发板",/^(MCU|CPU|Module|GPU|DSP|CPLD|FPGA)/,"单片机 处理器 微控制器"],
  ["电阻与电位器",/^(Resistor|Potentiometer|Varistor)/,"电阻器"],
  ["电容",/^Capacitor/,"电容器"],
  ["电感与滤波",/^(Inductor|Filter|Ferrite|Transformer)/,"磁性元件"],
  ["二极管与整流",/^(Diode|Triac)/,"整流桥 可控硅"],
  ["三极管与场效应管",/^Transistor/,"晶体管"],
  ["保护与隔离",/^(Fuse|Power_Protection|Isolator|Opto)/,"保护器件"],
  ["电源与充电",/^(Battery|Power_|Converter|Regulator|Reference)/,"电源管理"],
  ["按键与开关",/^(Switch|Button|Jumper)/,"开关"],
  ["连接器与端子",/^(Connector|TerminalBlock|Socket)/,"接口 插座"],
  ["声音与视频",/^(Audio|Amplifier_Audio|Buzzer|Video|Sensor_Audio)/,"音频"],
  ["传感器",/^Sensor/,"传感"],
  ["显示与照明",/^(Display|Driver_Display|Driver_LED|LED)/,"显示屏 发光二极管 灯"],
  ["驱动与继电器",/^(Driver|Relay)/,"驱动器"],
  ["模拟与转换",/^(Amplifier|Comparator|Analog|Buffer)/,"模拟芯片"],
  ["数字逻辑",/^(4xxx|74|Logic)/,"逻辑芯片"],
  ["存储器",/^Memory/,"存储芯片"],
  ["时钟与定时",/^(Timer|Crystal|Oscillator)/,"晶振 振荡器 定时器"],
  ["通信与总线",/^(Interface|Fiber)/,"通讯 接口"],
  ["无线与射频",/^RF/,"天线 无线模块"],
  ["测试与机械",/^(MountingHole|TestPoint|Heatsink|Panelization|NetTie)/,"测试点 安装孔 散热器"],
  ["其他",/.*/,"元件"]
];
const aliases={
  Sensor_Temperature:"温度 温度计",Sensor_Humidity:"温湿度 湿度",Sensor_Gas:"烟雾 气体",
  Sensor_Motion:"加速度 运动 陀螺仪 姿态",Sensor_Pressure:"压力 气压",Sensor_Distance:"距离 测距 超声波",
  Sensor_Touch:"触摸",Sensor_Magnetic:"霍尔 磁力",Sensor_Optical:"光敏 光照 红外",Sensor_Current:"电流",
  Sensor_Voltage:"电压",Sensor_Proximity:"接近",Battery:"电池盒 电池座 纽扣电池",Battery_Management:"电池 充电",
  MCU_RaspberryPi:"树莓派",MCU_STC:"51单片机",MCU_Microchip_8051:"51单片机",MCU_Espressif:"乐鑫",
  Interface_LineDriver:"RS485 RS232",Interface_UART:"串口",Interface_CAN_LIN:"CAN总线",
  RF_GPS:"定位 卫星",RF_NFC:"近场",RF_RFID:"读卡器",RF_Bluetooth:"蓝牙",Timer_RTC:"实时时钟",
  Connector_BarrelJack:"DC电源座",Connector_Audio:"耳机 插座",Buzzer_Beeper:"蜂鸣器",Sensor_Audio:"麦克风",
  LED_SMD:"贴片LED",LED_THT:"直插LED",Transistor_FET:"MOSFET MOS管",Transistor_BJT:"双极型",
  Regulator_Linear:"LDO 线性稳压",Regulator_Switching:"开关稳压 降压 升压",Driver_Motor:"电机 马达",
  Amplifier_Operational:"运放 运算放大器",Comparator:"比较器",Analog_ADC:"模数",Analog_DAC:"数模",
  Display_7Segment:"数码管",Isolator:"光耦",Fuse:"保险丝 熔断器",Varistor:"压敏电阻",Amplifier_Audio:"功放",
  Memory_Flash:"闪存",Jumper:"跳线",Transformer_SMD:"变压器",Transformer_THT:"变压器",Ferrite_THT:"磁珠"
};
const normalize=v=>v.normalize("NFKC").toLowerCase().replace(/[\s_./:()-]/g,"");
function valueMatches(text){
  // Convert typed values to the desktop solver's Ω, nF and µH units.
  const m=text.trim().match(/^(\d+(?:\.\d+)?)\s*([kKMmnpµμu]?)(Ω|ω|[RrFfHh]|ohm)?$/);
  if(!m)return [];
  const [,v,mult,unit]=m;
  const k=/[Ff]/.test(unit||"")?"c":/[Hh]/.test(unit||"")?"l":"r";
  if(!unit&&!["k","K","M"].includes(mult))return [];
  const scale={"":1,k:1e3,K:1e3,M:1e6,m:1e-3,n:1e-9,p:1e-12,µ:1e-6,μ:1e-6,u:1e-6};
  const value=Number((+v*scale[mult]*({r:1,c:1e9,l:1e6}[k])).toPrecision(10));
  if(!(value>=.001&&value<=1e8))return [];
  return Object.values(lib).filter(f=>f.kind===k).map(f=>builtin({...f,value,title:f.title+" · "+value+" "+f.unit}))
}
function builtin(f){
  const cat=f.socket?9:({r:1,c:2,l:3,key:8,led:12,header:9,diode:4,esp:0}[f.kind]??(f.id.includes("DIP")?21:0));
  return {f,id:f.id,title:f.title,cat,kind:f.kind,pkg:f.socket?"2.54 mm 接口":"",query:normalize([f.id,f.title,groups[cat][0],f.socket?f.pins.map(p=>p.name).join(" "):""].join(" "))}
}
let catalogPromise;
function loadCatalog(){
  return catalogPromise??=fetch("/pcb-library.json").then(r=>{
    if(!r.ok)throw Error("HTTP "+r.status);
    return r.json()
  }).then(db=>{
    const rows=[];
    const record=(symbol,options,i)=>{
      const [pkg,pads]=db.footprints[options[0]],group=symbol?.[1]||pkg.split(":")[0],cat=groups.findIndex(([,re])=>re.test(group));
      const title=symbol?.[0]||pkg.split(":")[1];
      const extra=group.includes("PinHeader")?"排针":group.includes("PinSocket")?"排母":group.includes("TerminalBlock")?"接线端子":"";
      const solder=group.includes("_THT")?"直插":group.includes("_SMD")?"贴片":"";
      const kind=XCDesign.libraryKind(db,options[0],symbol).kind;
      const search=[title,group,symbol?pkg:"",...groups[cat].filter(x=>typeof x==="string"),aliases[group]||extra,solder,symbol?.[5]];
      if(/74\w*595/.test(title))search.push("移位寄存器");
      if(/^CP_/.test(title))search.push("电解电容");
      if(/STM32.+x$/i.test(title))search.push(title.slice(0,-1)+"6",title.slice(0,-1)+"7");
      if(symbol&&options.length>1)search.push(...options.slice(1).map(i=>db.footprints[i][0]));
      rows.push({id:(symbol?"S":"F")+i,db,symbol,options,title,cat,kind,pkg,query:normalize(search.join(" ")),n:pads.length})
    };
    db.symbols.forEach((s,i)=>record(s,Array.isArray(s[3])?s[3]:[s[3]],i));
    db.footprints.forEach((f,i)=>record(null,[i],i));
    return rows
  }).catch(err=>{catalogPromise=null;throw err})
}
function savedParts(){
  try{return JSON.parse(localStorage.getItem(catalogKey)||"[]").slice(0,100).map(spec)}catch{return []}
}
function editTemplate(root,item,place,refresh){
  const custom=!item||item.user||item.fromBoard;
  const {box,q}=modal(root,"part-picker","器件与封装",`
    <header><b>${custom?"自定义器件":"核对器件"}</b><button id="part-close" aria-label="关闭器件预览">×</button></header>
    <div class="pick-scroll">
      ${!item?'<button id="import-footprint">导入 KiCad 封装 · .kicad_mod</button><input id="footprint-file" hidden type="file" accept=".kicad_mod">':""}
      <div class="pick-line"><label>型号或名称<input id="part-title" maxlength="100" placeholder="例如 水位控制器"></label>
      <label>位号前缀<input id="part-ref" maxlength="5"></label></div>
      ${custom?'<label>封装名称<input id="part-pkg" maxlength="200"></label>':'<label>封装<select id="part-pkg"></select></label>'}
      <div class="pick-line"><label>工作台模型<select id="part-kind"></select></label><label id="part-anode">正极焊盘<select id="anode"></select></label></div>
      <div id="part-view"></div><div id="part-summary"></div>
      <p id="part-notice"></p>
      <details id="part-pins"><summary>引脚表 · 可编辑名称与坐标</summary>
      <p>每行一个焊盘，依次填写编号、名称、X、Y、宽、高、孔径、外形。用空格分隔，单位 mm，向右和向下为正。空名称用 ~，贴片孔径填 0。外形可用 rect、circle、oval。</p>
      <textarea id="part-rows" spellcheck="false" aria-label="焊盘参数"></textarea>
      <button id="part-preview">刷新预览</button></details>
      <p>仅展示铜焊盘与孔位，圆角矩形按矩形处理。制板前请核对手册中的封装尺寸、方向、机械孔与禁布区。</p>
    </div>
    <footer><div role="status"></div><div class="pick-actions">${item?.user?'<button id="part-forget">删除模板</button>':""}<button id="part-save">保存为本机模板</button><button id="part-place" class="primary">放入原理图</button></div></footer>`);
  const msg=(text,bad=false)=>{const el=q("[role=status]");el.classList.toggle("error",bad);el.textContent=text};
  const select=q("#part-pkg"),name=q("#part-title"),prefix=q("#part-ref"),kind=q("#part-kind"),rows=q("#part-rows");
  if(!custom)for(const i of item.options)select.add(new Option(item.db.footprints[i][0],String(i)));
  for(const [k,t] of Object.entries(behaviors))if(k!=="esp")kind.add(new Option(t,k));
  let current;
  const mustChoose=!!item?.symbol&&Array.isArray(item.symbol[3]);
  function set(f){
    current=f;
    name.value=f.title;prefix.value=f.prefix;kind.value=f.kind;
    if(custom)select.value=f.footprint;
    q("#anode").replaceChildren();
    rows.value=f.pins.map(p=>[p.name,p.label?p.label.replaceAll("%","%25").replaceAll(" ","%20"):"~",p.x,p.y,p.w,p.h,p.d,p.shape].join("  ")).join("\n");
    refreshPreview()
  }
  function read(){
    prefix.value=prefix.value.trim().toUpperCase();
    if(rows.value.length>64000)throw Error("引脚表过长。");
    const pins=rows.value.trim().split(/\r?\n/).map((line,i)=>{
      const a=line.trim().split(/\s+/);
      if(a.length!==8)throw Error("第 "+(i+1)+" 行应有 8 列。");
      const [name,label,x,y,w,h,d,shape]=a;
      return {name,label:label==="~"?"":label.replace(/%20/g," ").replace(/%25/g,"%"),x:+x,y:+y,w:+w,h:+h,d:+d,shape}
    });
    const left=Math.min(...pins.map(p=>p.x-p.w/2)),right=Math.max(...pins.map(p=>p.x+p.w/2));
    const top=Math.min(...pins.map(p=>p.y-p.h/2)),bottom=Math.max(...pins.map(p=>p.y+p.h/2));
    for(const p of pins){p.x-=(right+left)/2;p.y-=(bottom+top)/2}
    if(["led","diode"].includes(kind.value)&&q("#anode").value===pins[1]?.name)pins.reverse();
    const f=spec({title:name.value,prefix:prefix.value,kind:kind.value,footprint:custom?select.value:current.footprint,pins});
    const board=layout({parts:[{ref:f.prefix+"1",type:"EXT",spec:f,x:0,y:0,value:f.value}],wires:[]},"预览");
    if(new Set(inspect(board).ids).size!==pins.length)throw Error("焊盘相交，请修改尺寸或位置后重试。");
    return f
  }
  function refreshPreview(){
    try{
      const f=read(),pins=f.pins;
      const w=2*Math.max(...pins.map(p=>p.x+p.w/2)),h=2*Math.max(...pins.map(p=>p.y+p.h/2));
      const pad=mm(Math.max(w,h)*.08);
      const dia=["led","diode"].includes(f.kind);
      q("#part-anode").hidden=!dia;
      const a=q("#anode");a.replaceChildren();
      if(dia)for(const p of pins)a.add(new Option(p.name,p.name));
      q("#part-view").innerHTML=`<svg viewBox="${-w/2-pad} ${-h/2-pad} ${w+2*pad} ${h+2*pad}" aria-label="焊盘俯视图">${pins.map((p,i)=>`<g><title>${esc(p.name+" "+p.label)}</title>
        <rect x="${p.x-p.w/2}" y="${p.y-p.h/2}" width="${p.w}" height="${p.h}" rx="${p.shape==="rect"?0:Math.min(p.w,p.h)/2}" fill="${i?"#ffd081":"#76d9ff"}"/>
        ${p.d?'<circle cx="'+p.x+'" cy="'+p.y+'" r="'+p.d/2+'" fill="#0b2228"/>':""}
        <text x="${p.x}" y="${p.y}" text-anchor="middle" dominant-baseline="central" font-size="${Math.min(p.w*.95/p.name.length,p.h*.7,p.d||10)}" font-weight="600" fill="${p.d?"white":"#192943"}">${p.name}</text></g>`).join("")}</svg>`;
      q("#part-summary").textContent=pins.length+" 脚 · 焊盘范围 "+mm(w)+" × "+mm(h)+" mm · 蓝色为 "+pins[0].name+" 脚";
      q("#part-notice").textContent=(mustChoose?"备选封装按 KiCad 筛选规则匹配，需确认订货后缀。":"")+
        (pins.some(p=>/^TAB\d+$/.test(p.name))?"TAB 为散热片，会与对应编号的引脚连线。":"")+
        (f.kind==="passive"?"可接线和导出，工作台不模拟该芯片内部功能。":f.kind==="header"?"所有焊盘会作为外接引脚加入工作台。":"使用基础教学模型，可在原理图中设置参数。");
      msg("");return f
    }catch(err){q("#part-view").replaceChildren();q("#part-summary").textContent="";msg(err.message,true)}
  }
  const load=()=>set(libraryPart(item.db,+select.value,item.symbol));
  if(!custom){
    load();
    if(mustChoose){
      const option=new Option("请选择实际封装（当前预览第一项）","");
      option.disabled=true;select.prepend(option);select.value="";
      q("#part-place").disabled=q("#part-save").disabled=true;
    }
    select.onchange=()=>{load();q("#part-place").disabled=q("#part-save").disabled=false}
  }
  else{
    set(item?.f||{prefix:"J",title:"我的模块",kind:"header",footprint:"自定义排针 2.54 mm",pins:["VCC","GND","SIG"].map((label,i)=>({name:String(i+1),label,x:2.54*(i-1),y:0,w:1.8,h:1.8,d:1,shape:i?"circle":"rect"}))});
    q("#part-pins").open=true
  }
  q("#part-close").onclick=()=>box.close();
  if(!item){
    const file=q("#footprint-file");
    q("#import-footprint").onclick=()=>file.click();
    file.onchange=async()=>{
      const selected=file.files[0];file.value="";if(!selected)return;
      try{
        if(selected.size>2000000)throw Error("单个封装文件限 2 MB。");
        const f=XCBoard.readFootprint(await selected.text());
        set(f);
        q("#part-pins").open=true
      }catch(err){msg(err.message,true)}
    }
  }
  kind.onchange=q("#part-preview").onclick=q("#anode").onchange=refreshPreview;
  q("#part-place").onclick=()=>{const f=refreshPreview();if(f&&place(f))box.close()};
  function store(list){
    if(list.length>100)throw Error("本机模板已满，请先删除不用的模板。");
    localStorage.setItem(catalogKey,JSON.stringify(list));refresh()
  }
  q("#part-save").onclick=()=>{
    const f=refreshPreview();if(!f)return;
    try{
      const list=savedParts(),index=list.findIndex(t=>t.title===f.title&&t.footprint===f.footprint);
      if(index>=0){if(!confirm("同名同封装模板已存在，是否替换？"))return;list.splice(index,1)}
      store([f,...list]);msg("已保存，可在「我的模板」中调用。")
    }catch(err){msg("未能保存到本机。"+err.message,true)}
  };
  if(item?.user)q("#part-forget").onclick=()=>{
    if(!confirm("删除本机模板？已放置的器件会保留。"))return;
    try{store(savedParts().filter(t=>t.title!==item.title||t.footprint!==item.pkg));box.close()}catch{msg("未能删除模板。",true)}
  }
}
function schematic(root,b,commit,preset){
  const {box,q,all}=modal(root,"schematic","原理图",`
    <header><b>原理图</b><input id="sch-name" maxlength="42" value="${esc(preset?"ESP32 指示灯板":b.name)}">
      <button id="sch-smaller">−</button><button id="sch-fit">适应</button><button id="sch-larger">＋</button><button id="sch-reset">清空</button><button id="sch-sample">ESP32 示例</button>
      <button id="sch-undo">撤销</button><select id="sch-layers">${[2,4,6].map(n=>`<option value="${n}" ${b.layers===n?"selected":""}>${n} 层</option>`).join("")}</select>
      <button id="generate" class="primary">生成 PCB →</button><button id="sch-close">返回</button></header>
    <div class="sch-main"><aside class="parts-library">
      <div class="library-head"><strong>器件与封装</strong><button id="new-part">＋ 自定义</button></div>
      <input type="search" id="filter" aria-label="搜索器件与封装" placeholder="搜索型号、类别或封装">
      <div class="library-filters"><select id="family" aria-label="器件类别"><option value="">全部类别</option>${groups.map(([title],i)=>'<option value="'+i+'">'+title+'</option>').join("")}</select>
      <select id="scope" aria-label="器件类型"><option value="all">全部</option><option value="model">器件型号</option><option value="foot">通用封装</option><option value="sim">可仿真</option><option value="ports">外接端子</option><option value="saved">我的模板</option></select></div>
      <small id="matches" aria-live="polite"></small>
      <div id="shelf"></div>
      <small id="db-info">正在加载 KiCad 库…</small></aside>
    <div class="sheet"><svg id="diagram" xmlns="http://www.w3.org/2000/svg"></svg></div>
    <aside id="sch-info"></aside></div><footer></footer>`);
  let s=preset?XCDesign.demo():structuredClone(b.sch||{parts:[],wires:[]}),active="",wire=-1,start="",drag,history=[];
  const msg=(v,bad=false)=>{q("footer").textContent=v;q("footer").classList.toggle("error",bad)};
  const svg=q("#diagram");
  if(preset){
    const params=new URLSearchParams(location.search);
    if(params.get("boardLesson")==="blank"){
      s={parts:[],wires:[]};q("#sch-name").value="我的练习板"
    }else{
      const series=Number(params.get("pcbR")),pull=Number(params.get("pcbPull"));
      if(Number.isInteger(series)&&series>=100&&series<=2000)s.parts.find(p=>p.ref==="R1").value=series;
      if(Number.isInteger(pull)&&pull>=1&&pull<=47)s.parts.find(p=>p.ref==="R2").value=pull*1000
    }
  }
  let scale=1;
  const zoom=n=>{scale=Math.min(2,Math.max(.3,n));svg.style.zoom=String(scale)};
  const fit=()=>{zoom(Math.min(1,q(".sheet").clientWidth/+svg.getAttribute("width"),q(".sheet").clientHeight/+svg.getAttribute("height")));q(".sheet").scrollTo(0,0)};
  q("#sch-fit").onclick=fit;
  q("#sch-smaller").onclick=()=>zoom(scale/1.2);
  q("#sch-larger").onclick=()=>zoom(scale*1.2);
  const say=()=>msg("点两个引脚建立网络 · 拖动符号调整位置 · 选中导线或器件后可删除");
  const builtins=Object.values(lib).map(builtin);
  let expanded=[],loading=true,found=[],limit=48;
  function place(f){
    const type=f.id;
    if(type==="ESP30"&&s.parts.some(p=>p.type===type))return msg("暂支持一个 ESP32 主控。",true);
    if(s.parts.length>=60)return msg("本版每板最多 60 个器件。",true);
    let i=1;while(s.parts.some(p=>p.ref===f.prefix+i))i++;
    const part={ref:f.prefix+i,type,x:50,y:45,value:f.value,...(type==="EXT"?{spec:f}:{})};
    const rects=s.parts.map(p=>({...p,...size(p)})),{w,h}=size(part);
    let foundSpace=false;
    for(let x=type==="ESP30"?50:400;x<=5900;x+=380){
      let y=45;
      for(const r of rects.filter(r=>r.x+r.w+45>x&&x+w+45>r.x).sort((a,b)=>a.y-b.y)){
        if(y+h+50<=r.y)break;
        y=Math.max(y,r.y+r.h+70)
      }
      if(y<=5500){Object.assign(part,{x,y});foundSpace=true;break}
    }
    if(!foundSpace)return msg("画布空间不足，请拆分设计。",true);
    const tabs=f.pins.filter(p=>/^TAB\d+$/.test(p.name)&&f.pins.some(t=>t.name===p.name.slice(3)));
    if(s.wires.length+tabs.length>180)return msg("散热片连线超出原理图上限。",true);
    remember();s.parts.push(part);
    for(const p of tabs)s.wires.push([part.ref+"."+p.name,part.ref+"."+p.name.slice(3)]);
    active=part.ref;wire=-1;start="";draw();
    q(".sheet").scrollTo({left:part.x*scale-80,top:part.y*scale-70});say();return true
  }
  function renderShelf(){
    const list=q("#shelf");
    list.innerHTML=found.slice(0,limit).map(row=>{
      const info=[row.n||row.f.pins.length,"脚 · ",behavior(row)].join("");
      const pkg=row.options?.length>1?row.options.length+" 种备选封装":row.symbol?row.pkg.split(":")[1]:row.user?row.pkg:row.f?row.pkg:"通用封装";
      return `<button data-type="${row.id}"><strong>${esc(row.title)}</strong>${pkg?"<span>"+esc(pkg)+"</span>":""}<small>${info}</small></button>`
    }).join("")+(limit<found.length?'<button id="part-more">显示更多 ↓</button>':"");
    if(!found.length)list.innerHTML=loading?"<p>正在加载更多型号…</p>":'<p>没有匹配的器件。可以换用封装名搜索，或自定义焊盘。</p><button id="clear-filters">清除筛选</button>';
    q("#matches").textContent=found.length+" 条结果"+(loading?" · 加载中":"")
  }
  function shelf(){
    const input=q("#filter").value.trim(),values=valueMatches(input);
    const keys=input.split(/\s+/).map(normalize).filter(Boolean);
    const cat=q("#family").value,scope=q("#scope").value;
    const mine=savedParts().map((f,i)=>({...builtin(f),id:"T"+i,user:true,pkg:f.footprint,query:normalize(f.title+" "+f.footprint)}));
    found=(values.length?values:[...mine,...builtins,...expanded]).filter(r=>{
      if(cat!==""&&+cat!==r.cat||!values.length&&!keys.every(k=>r.query.includes(k)))return false;
      if(scope==="model")return !!r.symbol||!!r.f&&!r.id.startsWith("DIP");
      if(scope==="foot")return !r.symbol&&!r.f||r.id.startsWith("DIP");
      if(scope==="saved")return r.user;
      if(scope==="sim")return behavior(r)==="可仿真";
      if(scope==="ports")return r.kind==="header";
      return true
    });
    if(keys.length){
      const score=r=>{
        const title=normalize(r.title);
        return title===keys[0]?0:title.startsWith(keys[0])?1:title.includes(keys[0])?2:3
      };
      found.sort((a,b)=>score(a)-score(b));
    }
    limit=48;renderShelf();q("#shelf").scrollTo(0,0)
  }
  q("#family").onchange=q("#scope").onchange=shelf;
  q("#new-part").onclick=()=>editTemplate(root,null,place,shelf);
  q("#shelf").onclick=e=>{
    const el=e.target.closest("button");if(!el)return;
    if(el.id==="part-more"){limit+=48;renderShelf();return}
    if(el.id==="clear-filters"){q("#family").value=q("#filter").value="";q("#scope").value="all";shelf();return}
    const row=found.find(r=>r.id===el.dataset.type);
    if(row.f&&!row.user)place(row.f);else editTemplate(root,row,place,shelf)
  };
  async function populate(){
    const info=q("#db-info");loading=true;info.textContent="正在加载 KiCad 库…";
    try{
      expanded=await loadCatalog();
      info.innerHTML='<a href="/KICAD-LICENSE.txt" target="_blank" rel="noopener">KiCad 9.0.6 · CC BY-SA 4.0</a>'
    }catch{
      info.innerHTML='扩展库未加载 <button>重试</button>';info.querySelector("button").onclick=populate
    }
    loading=false;if(box.isConnected)shelf()
  }
  function size(p){
    const f=definition(p),n=f.pins.length,w=p.spec||f.pins.some(t=>t.label)?306:n>2?218:172,h=n>2?Math.ceil(n/2)*31+52:84;
    return {w,h,points:f.pins.map((t,i)=>({id:p.ref+"."+t.name,name:t.name+(t.label?" · "+t.label:""),x:p.x+(i>=n/2?w:0),y:p.y+(n>2?50+31*(i%Math.ceil(n/2)):51),right:i>=n/2}))}
  }
  function remember(){history.push(structuredClone(s));if(history.length>60)history.shift()}
  function reset(){active=start="";wire=-1;draw();say()}
  const short=(v,n)=>esc(v.length>n?v.slice(0,n-1)+"…":v);
  const glyph={l:"M-52 0H-32c0 -19 16 -19 16 0c0 -19 16 -19 16 0c0 -19 16 -19 16 0c0 -19 16 -19 16 0H52",r:"M-52 0H-30l5 -10 10 20 10 -20 10 20 10 -20 10 20 5 -10H52",c:"M-52 0H-5M-5 -15V15M5 -15V15M5 0H52",key:"M-52 0H-20L18 -13M20 0H52",led:"M-52 0H-12V-13L12 0 -12 13V0M12 -13V13M12 0H52M-4 -14l8 -8m0 6v-6h-6M8 -12l8 -8m0 6v-6h-6",diode:"M-52 0H-12V-13L12 0 -12 13V0M12 -13V13M12 0H52"};
  function draw(refresh=true){
    const points=new Map(),bounds=[];let W=1050,H=740;
    const blocks=s.parts.map(p=>{
      const f=definition(p),{w,h,points:pins}=size(p);
      bounds.push({x:p.x,y:p.y,w,h});
      W=Math.max(W,p.x+w+65);H=Math.max(H,p.y+h+60);
      for(const t of pins)points.set(t.id,t);
      return `<g data-part-ref="${p.ref}" class="${active===p.ref?"chosen":""}">
        <rect x="${p.x+18}" y="${p.y}" width="${w-36}" height="${h}" rx="9" fill="white" stroke="${p.ref===active?"#0868e8":"#95aac1"}" stroke-width="1.5"/>
        <text x="${p.x+w/2}" y="${p.y+21}" font-weight="bold" text-anchor="middle">${p.ref} · ${f.unit?p.value+" "+f.unit:p.spec?short(f.title,24):f.id}</text>
        ${glyph[f.kind]?`<path d="${glyph[f.kind]}" transform="translate(${p.x+w/2} ${p.y+51})" fill="none" stroke="#274671" stroke-width="1.7"/>`:""}
        ${pins.map(t=>`<g data-node="${t.id}"><title>${esc(t.name)}</title><path d="M${t.x} ${t.y}h${t.right?-20:20}" stroke="#284d75"/><text x="${t.x+(t.right?-25:25)}" y="${t.y+(pins.length===2?21:4)}" text-anchor="${t.right?"end":"start"}">${short(t.name,15)}</text><circle cx="${t.x}" cy="${t.y}" r="6" fill="${start===t.id?"#ff9a22":"#fff"}" stroke="#0868e8" stroke-width="2"/></g>`).join("")}</g>`
    }).join("");
    const colors=new Map(),palette=["#0868df","#00806f","#684aba","#008ba3","#926006"];
    for(const [i,g] of nets(s).entries()){
      const color=g.some(n=>/\.GND-/.test(n))?"#47576d":g.some(n=>/\.(3V3|VIN)$/.test(n))?"#d94954":palette[i%palette.length];
      for(const k of g)colors.set(k,color)
    }
    const paths=s.wires.map(([u,v],i)=>{
      const a=points.get(u),z=points.get(v);
      const mid=a.right===z.right?(a.right?Math.max(a.x,z.x)+24+i%5*5:Math.min(a.x,z.x)-24-i%5*5):(a.x+z.x)/2+((i%5)-2)*8;
      const direction=t=>t.right?1:-1;
      const x=a.x+direction(a)*(24+i%4*9),X=z.x+direction(z)*(24+i%4*9);
      const y=Math.max(a.y,z.y)+58+i%4*8;
      const between=(v,a,b)=>Math.min(a,b)<v&&v<Math.max(a,b);
      const around=(mid-a.x)*direction(a)<12||(mid-z.x)*direction(z)<12||
        bounds.some(p=>{
          return between(mid,p.x+10,p.x+p.w-10)&&Math.min(a.y,z.y)<p.y+p.h&&Math.max(a.y,z.y)>p.y
        });
      const d=around?`M${a.x} ${a.y}H${x}V${y}H${X}V${z.y}H${z.x}`:`M${a.x} ${a.y}H${mid}V${z.y}H${z.x}`;
      if(around)H=Math.max(H,y+20);
      return `<path d="${d}" fill="none" stroke="#fbfcfe" stroke-width="6" pointer-events="none"/><path data-wire-index="${i}" d="${d}" fill="none" stroke="${wire===i?"#ea7505":colors.get(u)}" stroke-width="${wire===i?4:2.2}"><title>${u} ↔ ${v}</title></path>`
    }).join("");
    svg.setAttribute("width",W);svg.setAttribute("height",H);
    svg.innerHTML=paths+blocks+(blocks?"":'<text x="55" y="80" font-size="19">从封装库放置器件，或打开 ESP32 示例</text>');
    if(!refresh)return;
    const part=s.parts.find(p=>p.ref===active),f=part&&definition(part);
    q("#sch-info").innerHTML=`<h3>电路信息</h3><p>${s.parts.length} 个器件 · ${nets(s).length} 个网络</p>
    ${part?`<b>${active} · ${esc(f.title)}</b>${f.footprint?"<p>"+esc(f.footprint)+"</p>":""}<p>${behavior(f)} · ${f.pins.length} 脚</p>${f.socket?"<p>仅为 2.54 mm 接口排针，接线前请核对模块引脚顺序。</p>":""}${part.spec?'<button id="reuse-part">作为模板使用</button>':""}${f.unit?`<label>数值（${f.unit}）<input id="value" type="number" min=".001" max="100000000" step="any" value="${part.value}"></label>`:""}<button id="delete-symbol">移除器件</button>`:""}
    <h3>连接 · ${s.wires.length}</h3>${s.wires.map(([a,z],i)=>`<button class="net ${wire===i?"active":""}" style="border-left:3px solid ${colors.get(a)}" data-wire="${i}">${a} ↔ ${z}</button>${wire===i?'<button id="delete-wire">删除这条连线</button>':""}`).join("")}
    <p>生成后请检查网络。仅设计与布线的器件不参与内部功能仿真。</p>`;
    if(q("#reuse-part"))q("#reuse-part").onclick=()=>editTemplate(root,{f,fromBoard:true},place,shelf);
    if(q("#value"))q("#value").onchange=e=>{
      const v=+e.target.value;if(!(v>=.001&&v<=1e8)){e.target.value=part.value;return msg("数值范围 0.001 到 100000000",true)}
      remember();part.value=v;draw()
    };
    if(part)q("#delete-symbol").onclick=()=>{
      remember();s.parts.splice(s.parts.indexOf(part),1);s.wires=s.wires.filter(g=>!g.some(t=>t.startsWith(active+".")));reset()
    };
    for(const el of all("[data-wire]"))el.onclick=()=>{active=start="";wire=+el.dataset.wire;draw()};
    if(q("#delete-wire"))q("#delete-wire").onclick=()=>{remember();s.wires.splice(wire,1);reset()};
    q("#sch-undo").disabled=!history.length
  }
  svg.onpointerdown=e=>{
    const pin=e.target.closest("[data-node]")?.dataset.node;
    if(pin){
      if(!start){start=pin;msg("已选 "+pin+"，请点另一个引脚。")}
      else{
        if(s.wires.length>=180){start="";draw();return msg("每张原理图最多连接 180 条导线。",true)}
        if(start!==pin&&!s.wires.some(g=>g.includes(start)&&g.includes(pin))){remember();s.wires.push([start,pin])}
        start="";say()
      }
      draw();return
    }
    active=e.target.closest("[data-part-ref]")?.dataset.partRef||"";
    wire=Number(e.target.dataset.wireIndex??-1);start="";
    if(active){const part=s.parts.find(p=>p.ref===active);drag={part,x:part.x-e.clientX/scale,y:part.y-e.clientY/scale};svg.setPointerCapture(e.pointerId)}
    draw();say()
  };
  svg.onpointermove=e=>{
    if(!drag)return;
    if(!drag.changed){remember();drag.changed=true}
    drag.part.x=Math.max(32,Math.min(5000,Math.round((e.clientX/scale+drag.x)/8)*8));drag.part.y=Math.max(24,Math.min(5500,Math.round((e.clientY/scale+drag.y)/8)*8));draw(false)
  };
  svg.onpointerup=svg.onpointercancel=()=>{drag=null;q("#sch-undo").disabled=!history.length};
  q("#sch-undo").onclick=()=>{if(history.length){s=history.pop();reset()}};
  q("#sch-sample").onclick=()=>{remember();s=XCDesign.demo();q("#sch-name").value="ESP32 指示灯板";reset();fit()};
  q("#sch-reset").onclick=()=>{remember();s={parts:[],wires:[]};reset()};
  q("#filter").oninput=shelf;
  const discard=()=>!history.length||confirm("放弃尚未生成到 PCB 的原理图修改？");
  q("#sch-close").onclick=()=>{if(discard())box.close()};
  box.oncancel=e=>{e.stopPropagation();if(!discard())e.preventDefault()};
  q("#generate").onclick=()=>{
    try{
      const board=layout(s,q("#sch-name").value.trim()||"新电路板",+q("#sch-layers").value);
      const failed=!s.wires.length?[]:board.w*board.h>25000||board.pads.length>=700?s.wires.map(([a,b])=>a+" ↔ "+b):route(board);
      if((b.pads.length||b.traces.length)&&!confirm("将根据原理图重新布局和布线，当前板可通过撤销恢复。继续吗？"))return;
      commit(board,failed);box.close()
    }catch(e){msg(e.message,true)}
  };
  shelf();populate();draw();say();requestAnimationFrame(fit)
}

// Orthographic 3D view with depth-sorted faces, independent of GPU availability.
function preview(root,b){
  const {box,q}=modal(root,"three","PCB 三维预览",`<header><b>三维预览</b> ${esc(b.name)} <button id="top">俯视</button><button id="iso">轴测</button><button id="back3">返回</button></header><canvas></canvas><footer>拖动旋转 · 滚轮缩放　　${b.w} × ${b.h} mm · 板厚 1.6 mm · ${b.layers} 层　　封装外形为近似模型</footer>`);
  const canvas=q("canvas"),ctx=canvas.getContext("2d"),parts=bodies(b);
  let yaw=-.48,tilt=.87,zoom=1,drag;
  function draw(){
    const W=canvas.clientWidth,H=canvas.clientHeight,scale=.8*Math.min(W,H)/Math.max(b.w,b.h)*zoom;
    if(!W||!H)return;
    canvas.width=W*2;canvas.height=H*2;ctx.scale(2,2);
    const co=Math.cos(yaw),si=Math.sin(yaw),C=Math.cos(tilt),S=Math.sin(tilt);
    function xyz(x,y,z){
      x-=b.w/2;y-=b.h/2;
      const u=x*co-y*si,v=x*si+y*co;
      return [W/2+u*scale,H/2+(v*C-z*S)*scale,(v*S+z*C)]
    }
    const faces=[];
    function cube(x,y,z,w,h,d,colors){
      const points=[];
      for(const Z of [z,z+d])for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]])points.push(xyz(x+i*w/2,y+j*h/2,Z));
      for(const [i,indices] of [[0,[0,1,5,4]],[1,[1,2,6,5]],[2,[2,3,7,6]],[3,[3,0,4,7]],[4,[4,5,6,7]]]){
        const pts=indices.map(k=>points[k]);
        faces.push({pts,z:pts.reduce((s,p)=>s+p[2],0)/4,color:colors[i===4?0:1+i%2]})
      }
    }
    function flush(){
      for(const f of faces.sort((a,b)=>a.z-b.z)){
        ctx.beginPath();for(const p of f.pts)ctx.lineTo(p[0],p[1]);ctx.closePath();ctx.fillStyle=f.color;ctx.fill()
      }
      faces.length=0
    }
    cube(b.w/2,b.h/2,-1.6,b.w,b.h,1.6,["#126854","#B8914C","#867147"]);flush();
    ctx.save();const p=xyz(0,0,0);ctx.transform(co*scale,si*C*scale,-si*scale,co*C*scale,p[0],p[1]);
    ctx.fillStyle="#126854";ctx.fillRect(0,0,b.w,b.h);
    for(const l of b.traces)if(l.side===1){ctx.strokeStyle="#42a180";ctx.lineWidth=l.width;ctx.beginPath();ctx.moveTo(l.x,l.y);ctx.lineTo(l.X,l.Y);ctx.stroke()}
    for(const p of b.pads)if(p.side!==2){
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-p.angle*Math.PI/180);ctx.fillStyle="#f5c264";
      ctx.beginPath();ctx.roundRect(-p.w/2,-p.h/2,p.w,p.h,p.shape==="rect"?0:Math.min(p.w,p.h)/2);ctx.fill();
      if(p.drill){ctx.fillStyle="#0d2933";ctx.beginPath();ctx.arc(0,0,p.drill/2,0,2*Math.PI);ctx.fill()}ctx.restore()
    }
    ctx.restore();
    const black=["#344156","#142132","#233043"],metal=["#e1e5ed","#8692a2","#adb6c7"];
    for(const {x,y,w,h,f,pins} of parts){
      if(f.kind==="esp"){
        for(const dx of [-12.7,12.7])cube(x+dx,y,0,2.4,38,3,black);
        flush();cube(x,y,3,w,h,1.5,black);flush();
        for(const t of pins)cube(t.x,t.y,4.5,.95,.95,.35,metal);
        cube(x,y-9,4.5,17,17,2.2,metal);cube(x,y+22,4.5,9,7,3,metal);
        for(const dx of [-8,8])cube(x+dx,y+16,4.5,3.2,3.2,1.5,metal);
        for(const dy of [3,6,9])cube(x,y+dy,4.5,6,1.5,.75,["#101b22","#111","#223"]);
        flush()
      }else if(f.kind==="header"){
        cube(x,y,0,w,2.4,2,black);flush();for(const p of pins)cube(p.x,p.y,2,.65,.65,5,["#ffda82","#e4a845","#ae7b31"])
      }else cube(x,y,0,f.kind==="passive"?w*.85:Math.max(2,w*.67),f.kind==="passive"?h:Math.min(4,h/2),f.height,
        f.kind==="led"?["#ff5753","#ae292c","#d43735"]:f.kind==="c"?["#e3ab65","#956538","#b87743"]:black)
    }
    flush()
  }
  const observer=new ResizeObserver(draw);observer.observe(canvas);box.addEventListener("close",()=>observer.disconnect());
  q("#back3").onclick=()=>box.close();q("#top").onclick=()=>{tilt=yaw=0;draw()};q("#iso").onclick=()=>{yaw=-.48;tilt=.87;zoom=1;draw()};
  canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,yaw,tilt];canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{if(drag){yaw=drag[2]+(e.clientX-drag[0])*.008;tilt=Math.min(1.48,Math.max(0,drag[3]+(e.clientY-drag[1])*.008));draw()}};
  canvas.onpointercancel=canvas.onpointerup=()=>drag=null;
  canvas.onwheel=e=>{e.preventDefault();zoom=Math.min(5,Math.max(.25,zoom*(e.deltaY>0?.9:1.1)));draw()};draw()
}
function tools({b,info,guard,layer,width,apply}){
  const opts=b.pads.map((p,i)=>`<option value="${i}">${esc(p.id)}</option>`).join("");
  info.innerHTML=`<h3>铜层与布线</h3><label>板层数<select id="layers">${[2,4,6].map(n=>`<option ${n===b.layers?"selected":""}>${n}</option>`).join("")}</select></label>
  <button id="auto">按原理图重新布线</button><p>替换当前走线，保留焊盘位置。自动寻路仅通过已有通孔换层。</p>
  <h3>规则检查 · mm</h3><div class="pair"><label>最小间距<input id="gap" type="number" value=".18" step=".01"></label><label>最小线宽<input id="min" type="number" value=".15" step=".01"></label><label>距板边<input id="edge" type="number" value=".25" step=".01"></label></div>
  <button id="run-drc">执行 DRC</button><div id="checks"></div>
  <h3>当前层铺铜</h3><label>目标网络焊盘<select id="pourpad">${opts}</select></label><button id="pour">铺铜并去除孤岛</button>
  <p>生成相互重叠的铜带。改动其他图形后需重新布线、铺铜和检查。</p>
  <h3>差分对 · 直线等长</h3><div class="pair">${["正端起点","正端终点","负端起点","负端终点"].map((n,i)=>`<label>${n}<select id="pair${i}">${opts}</select></label>`).join("")}</div><label>线间净距 mm<input id="pairgap" type="number" value=".25" step=".01"></label><button id="match">生成等长差分对</button><p>使用当前层与工具栏线宽，适用于平行焊盘对。阻抗需按实际板材与叠层复核。</p>`;
  const q=id=>info.querySelector("#"+id);
  const value=id=>{const n=Number(q(id).value);if(!(n>=.05&&n<=8))throw Error("尺寸范围 0.05 到 8 mm");return n};
  const run=guard(()=>{
    const r=drc(b,value("gap"),value("min"),value("edge"));
    q("checks").innerHTML=`<strong>${r.errors.length} 项错误 · ${r.warnings.length} 项提醒</strong>`+[...r.errors,...r.warnings].slice(0,20).map(m=>"<p class='warn'>"+esc(m)+"</p>").join("")
  });
  q("run-drc").onclick=run;run();
  q("layers").onchange=guard(e=>{
    const n=Number(e.target.value);if(b.traces.some(t=>t.side>n)){e.target.value=b.layers;throw Error("被移除的内层上仍有走线。")}
    apply({...b,layers:n},"已切换为 "+n+" 层")
  });
  q("auto").onclick=guard(()=>{
    if(b.traces.length&&!confirm("根据当前焊盘位置重新布线？原走线及铺铜会被替换。"))return;
    const next={...b,traces:[]},miss=route(next);
    apply(next,miss.length?"待手动连接 "+miss.join("、"):"已重新布线，请核对 DRC。")
  });
  q("pour").onclick=guard(()=>{
    const next=structuredClone(b),n=XCFab.pour(next,Number(q("pourpad").value),layer(),value("gap"));
    apply(next,"已生成 "+n+" 段铺铜")
  });
  q("match").onclick=guard(()=>{
    const next=structuredClone(b),group=[0,1,2,3].map(i=>next.pads[+q("pair"+i).value]);
    if(!(width()>=.1&&width()<=8))throw Error("请设置工具栏线宽。");
    const n=XCFab.pair(next,group,layer(),width(),value("pairgap"));
    apply(next,"两条线各长 "+n+" mm")
  })
}
window.XCWorkspace={schematic,preview,tools};
})();
