(() => {
  const root = document.getElementById("studio-workbench");
  const find = (selector) => root.querySelector(selector);
  const scene = find(".scene");
  const world = find(".scene-world");
  const zoomOut = find("[data-zoom-out]");
  const zoomIn = find("[data-zoom-in]");
  const editor = find("[data-sketch]");
  const ide = find("[data-ide]");
  const target = find("[data-target]");
  const runButton = find("[data-run]");
  const canvasPadding = 20;
  const captionSpace = 54;
  const maxZoom = 3.5;
  const camera = {x:0,y:0,zoom:1,minZoom:.125};
  let autoFit = true;
  let viewport = null;
  const parts = new Map();
  const pins = new Map();
  const wires = [];
  const firmware = new Map();
  const counts = new Map();
  const models = new Map();
  let firstPin = null;
  let pinPlacement = null;
  let nextId = 1;
  let familyFilter="";
  let libraryPage=0;
  const controllerModels=__CONTROLLER_FACTORY__;
  const frontModels = __FRONT_MODELS__;
  const environments = __ENVIRONMENTS__;
  const supportedEnvironments = __BOARD_ENVS__;
  const drafts = new Map();
  const selectedEnvironment = new Map();
  let monitorOutput = [];
  let instrumentsRunning = false;
  let activeDraft = null;

  __SKETCH__
  const weatherSketch = __WEATHER_SKETCH__;
  const carSketch = __CAR_SKETCH__;
  let projectType = root.dataset.defaultProject;
  const hosted = root.hasAttribute("data-live-web");
  __CREATION_ENGINE__
  __WEATHER_RUNTIME__
  __INTERACTIVE_PARTS__
  __RESULTS_VIEW__
  const presets = projectPresets();
  __WORKBENCH_ASSISTANT__
  __CREATION_STUDIO__
  for (const part of frontModels) {
    const src = part.card?null:part.photoSet==="fronts"?"/parts/"+part.key+".webp":find('template[data-photo="' + part.key + '"]').content.querySelector("img").getAttribute("src");
    models.set(part.key,{...part,height:part.width/part.ratio,src});
  }

  if(hosted&&window.chipControllers){
    for(const part of controllerModels(window.chipControllers,supportedEnvironments))models.set(part.key,part);
  }else if(!hosted){
    for(const [name,category] of __PART_INDEX__){
      if(![...models.values()].some(m=>m.name===name)){
        const key="plan-"+models.size;
        models.set(key,{...terminalModel(key,name,[],""),category,kind:"pending",extended:true});
      }
    }
  }
  function node(tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
  }

  function button(label, action, title = label) {
    const control = node("button", label);
    control.type = "button";
    control.title = title;
    control.addEventListener("click", action);
    return control;
  }

  function note(message) { find("[data-wire-note]").textContent = message; }
  function log(message) { find("[data-log]").textContent = message; }
  function pinName(pin) {
    const model=pin.model||parts.get(pin.part)?.model;
    return pin.id.startsWith("GND-") && !model?.buses && !model?.card && model?.photoSet!=="fronts" ? "GND" : pin.id;
  }
  function pinLabel(pin) { return (pin.number ? pin.number + " · " : "") + pinName(pin); }
  function compactLabel(pin) { return parts.get(pin.part).label + " · " + pinName(pin); }
  function portKey(part, pin) { return part + ":" + pin; }
  function canProgram(part) { return Boolean(part && supportedEnvironments[part.model.key]); }
  function usesOledDemo() { return (parts.get(target.value)?.model.key === "esp" || !!parts.get(target.value)?.model.electrical?.cpu) && ["arduino","platformio"].includes(ide.value); }

  function placePin(pin) {
    pin.control.hidden = pin.x === null || pin.y === null;
    if (pin.control.hidden) return;
    pin.control.style.left = pin.x + "%";
    pin.control.style.top = pin.y + "%";
    pin.control.dataset.edge = pin.side || (pin.x < 50 ? "left" : "right");
    if(pin.model?.collection==="peripheral482"&&["top","bottom"].includes(pin.side)){
      const row=pin.model.contacts.filter(c=>c[4]===pin.side).sort((a,b)=>a[1]-b[1]);
      if(row.length===3&&pin.number){
        const span=pin.control.querySelector(".pin-label");
        if(span)span.style.transform="translateX("+[-85,-50,-15][row.findIndex(c=>c[0]===pin.id)]+"%)";
      }
      if(row.length<=3||row.some((c,i)=>i&&(c[1]-row[i-1][1])*pin.model.width<100*(10+6.3*(Math.max(c[0].length,row[i-1][0].length)+(pin.number?4:0)))))
        pin.control.style.setProperty("--label-gap",row.findIndex(c=>c[0]===pin.id)%2?"20px":"0px");
    }else pin.control.style.setProperty("--label-gap", pin.number!=null && pin.number % 2 === 0 ? "13px" : "0px");
  }

  function addPart(model, location) {
    const id = "part-" + nextId++;
    const ordinal = (counts.get(model.key) || 0) + 1;
    counts.set(model.key, ordinal);
    const label = model.name + (ordinal === 1 ? "" : " " + ordinal);
    const figure = node("figure", "", "device " + model.key);
    figure.dataset.part = id;
    if(model.collection==="peripheral482")figure.dataset.front="482";
    figure.dataset.layout = model.layout || "";
    if(model.kind)figure.dataset.package=model.kind;
    if(model.io)figure.dataset.ioKind=model.io;
    if (model.breadboard) figure.dataset.breadboard = "";
    const photo = node("div", "", "photo");
    if(model.card){
      photo.classList.add("terminal-face");
      photo.title=model.note || "逻辑接线示意，端子顺序以实物资料为准";
      if(model.breadboard){
        for(const [i,n] of [..."ABCDEFGHIJ"].entries()){
          const letter=node("span",n);letter.style.top=(22+5*i+(i>=5?11:0))+"%";photo.append(letter);
        }
        for(let i=1;i<=63;i++)if(i===1||i%5===0||i===63){
          const t=node("small",String(i));t.style.left=(3+(i-1)*94/62)+"%";photo.append(t);
        }
        for(const [i,n] of ["+","−","+","−"].entries()){
          const sign=node("span",n);sign.style.top=[4,10,90,96][i]+"%";sign.style.color=i%2?"#155fc8":"#c32a38";photo.append(sign);
        }
      }else{
        photo.append(node("strong",model.name));
        if(!model.contacts.length)photo.append(node("small","结构件 · 仅摆放"));
      }
    }else{
      const img = node("img");
      img.src = model.src;
      img.alt=label+(model.diagram?"示意图":model.generated?"生成图":"实拍");
      img.draggable = false;
      photo.append(img);addHeaderLayer(photo,model);
    }
    figure.append(photo);
    const part = { model, id, label, figure, ...location };
    addInteractivePart(part);
    if(model.electrical)mountCircuit(part);
    if(model.layout==="mapped"){
      if(model.contacts.some(c=>c[4]==="bottom"))figure.dataset.bottomRow="";
      if(model.face&&part.face){
        const [left,top,width,height]=model.face;
        Object.assign(part.face.style,{left:left+"%",top:top+"%",width:width+"%",height:height+"%",transform:"translate(-50%,-50%)"});
      }
      const center=model.pivot||model.light;
      if(model.pivot)figure.dataset.pivot="";
      if(center&&part.indicator)Object.assign(part.indicator.style,{left:center[0]+"%",top:center[1]+"%"});
    }
    if (model.key === "oled") {
      part.screen = node("div", "", "pixels");
      part.screen.setAttribute("role", "img");
      part.screen.setAttribute("aria-label", "OLED 熄灭");
      figure.append(part.screen);
    }
    for (const [name,x,y,number,side] of model.contacts) {
      const key = portKey(id, name);
      const pin = { key, id: name, model, part: id, x, y, number, side };
      const caption = label + " " + pinLabel(pin);
      const control = button("", () => selectPin(pin), caption);
      control.setAttribute("aria-label", caption);
      control.className = "pin";
      control.dataset.pin = key;
      const labelText = node("span", pinLabel(pin), "pin-label");
      labelText.setAttribute("aria-hidden", "true");
      control.append(node("b"), labelText);
      pin.control = control;
      placePin(pin);
      pins.set(key, pin);
      figure.append(control);
    }
    const caption = node("figcaption", "", "device-caption");
    const name = node("span",label);
    name.title = label;
    caption.append(name);
    if (canProgram(part)) {
      part.select = button("选中", () => {
        target.value = id;
        changeTarget();
      }, "将 " + label + " 设为烧录目标");
      caption.append(part.select);
    }
    if (model.contacts.length) caption.append(button("引脚", () => {
      find(".pin-inspector").open = true;
      find("[data-pin-part]").value = id;
      renderPinInspector();
    }, "查看 " + label + " 的引脚"));
    if(model.kind==="pending")caption.append(button("设置引脚",()=>{
      const answer=prompt("请按该型号资料输入引脚名称，以逗号分隔。最多 128 个，每个名称应唯一。","");if(!answer)return;
      const labels=answer.split(/[，,、\n]/).map(s=>s.trim()).filter(Boolean);
      if(!validTerminals(labels)){note("引脚名需唯一，每个最多 32 字，不可包含冒号。");return;}
      fitTerminals(part,labels);refresh();fitView();markChange();
    },"按该型号资料补充可接线端子"));
    if(model.pcb)caption.append(button("编辑 PCB",()=>openPCB(part),"编辑工作台中的这块电路板"));
    if (model.custom) {
      caption.append(button("定位", () => {
        pinPlacement = pinPlacement?.part === id ? null : { part: id, index: 0 };
        note(pinPlacement ? "在照片上点击 " + model.contacts[0][0] + " 的位置。" : "已结束引脚定位。");
      }));
    }
    const remove = button("移除", () => removePart(id), "移除 " + label);
    remove.dataset.remove = id;
    caption.append(remove);
    figure.append(caption);
    photo.addEventListener("pointerdown", (event) => startDrag(event, part, photo));
    photo.addEventListener("click", (event) => adjustCustomPin(event, part, photo));
    parts.set(id, part);
    positionPart(part);
    find("[data-devices]").append(figure);
    return part;
  }

  function adjustCustomPin(event, part, photo) {
    if (pinPlacement?.part !== part.id) return;
    const index = pinPlacement.index;
    const [name] = part.model.contacts[index];
    const bounds = photo.getBoundingClientRect();
    const pin = pins.get(portKey(part.id, name));
    pin.x = Math.max(1, Math.min(99, (event.clientX - bounds.left) / bounds.width * 100));
    pin.y = Math.max(1, Math.min(99, (event.clientY - bounds.top) / bounds.height * 100));
    placePin(pin);
    const next = part.model.contacts[index + 1];
    if (next) {
      pinPlacement.index++;
      note("继续点击 " + next[0] + " 在照片上的位置。");
    } else {
      pinPlacement = null;
      note("已完成引脚定位，可以开始接线。");
    }
    renderPins();
    renderPinInspector();
    drawWires();
  }

  function startDrag(event, part, photo) {
    if (!event.isPrimary || event.button !== 0 || pinPlacement?.part === part.id) return;
    const start = worldPoint(scenePoint(event));
    const offsetX = start.x - part.x;
    const offsetY = start.y - part.y;
    trackPointer(photo, event, (move) => {
      const point = worldPoint(scenePoint(move));
      part.x = point.x - offsetX;
      part.y = point.y - offsetY;
      positionPart(part);
      drawWires();
    },() => markChange());
  }

  function removePart(id) {
    const part = parts.get(id);
    part.figure.remove();
    parts.delete(id);
    stopFirmware(firmware.get(id));
    firmware.delete(id);
    if (firstPin?.part === id) firstPin = null;
    if (pinPlacement?.part === id) pinPlacement = null;
    [...pins.values()].filter((pin) => pin.part === id).forEach((pin) => pins.delete(pin.key));
    for (let index = wires.length - 1; index >= 0; index--) if (wires[index].some((pin) => pin.part === id)) wires.splice(index, 1);
    refresh();
    note("已移除 " + part.label + " 及其导线。");
    find("[data-library] > summary").focus({preventScroll:true});
  }

  function findSpace(model) {
    const start = worldPoint({x:canvasPadding,y:canvasPadding});
    const end = worldPoint({x:scene.clientWidth-canvasPadding,y:scene.clientHeight-canvasPadding});
    const occupied = [...parts.values()].sort((a,b) => a.x-b.x);
    const rows = [start.y, ...occupied.map((part) => part.y + part.model.height + captionSpace)]
      .filter((y) => y >= start.y && y + model.height + captionSpace <= end.y)
      .sort((a,b) => a-b);
    function freeX(y) {
      let x = start.x;
      for (const part of occupied) {
        if (y >= part.y + part.model.height + captionSpace || y + model.height + captionSpace <= part.y) continue;
        const right = part.x + part.model.width + 22;
        if (right <= x) continue;
        if (x + model.width + 22 <= part.x) break;
        x = right;
      }
      return x;
    }
    for (const y of rows) {
      const x = freeX(y);
      if (x + model.width <= end.x) return {x,y};
    }
    return {x:freeX(start.y),y:start.y};
  }

  function mountCircuit(part){
    const {model,figure}=part;
    const ec=model.electrical;
    if(ec.cpu)supportedEnvironments[model.key]=["arduino","platformio"];
    part.pressedKeys=new Set();part.lamps=new Map();
    for(const c of ec.parts){
      const kind=c.f.kind;
      if(!["led","key"].includes(kind))continue;
      const control=node(kind==="key"?"button":"span","",kind==="key"?"pcb-switch":"pcb-lamp");
      Object.assign(control.style,{left:100*c.x/model.pcb.w+"%",top:100*c.y/model.pcb.h+"%"});
      control.title=c.ref+(kind==="key"?" · 点击切换按下或松开":" · LED");
      if(kind==="key"){
        control.type="button";control.setAttribute("aria-label",control.title);control.setAttribute("aria-pressed","false");
        control.onclick=()=>{
          const keys=part.pressedKeys;
          if(keys.has(c.ref))keys.delete(c.ref);else keys.add(c.ref);
          control.setAttribute("aria-pressed",String(keys.has(c.ref)));updateDisplays();
        };
      }else part.lamps.set(c.ref,control);
      figure.append(control)
    }
    part.pcbReading=node("output","","device-output");part.pcbReading.hidden=true;figure.append(part.pcbReading)
  }
  function solveBoard(part,config,link,readOnly=false){
    const ec=part.model.electrical;
    const groups=new Map(),fixed=[],supply=powerSources();
    const drive=new Map();
    for(const s of supply){
      drive.set(link.net(s.id,s.negative),0);drive.set(link.net(s.id,s.positive),s.volts)
    }
    for(const [id,c] of firmware)if(id!==part.id&&c.running&&c.levels){
      for(const [p,v] of Object.entries(c.levels))drive.set(link.net(id,p),3.3*v)
    }
    for(const [pin,k] of ec.external){
      const group=link.net(part.id,pin);
      if(group==null)continue;
      groups.set(k,group);if(drive.has(group))fixed.push([k,drive.get(group)])
    }
    const now=performance.now(),dt=Math.max(.00001,(now-(part.pcbTime??now-10))/1000);
    const state=part.pcbState||{};
    const result=ec.solve(config?.running||config?.trial?config.levels:null,part.pressedKeys,readOnly?{...state}:state,dt,fixed,k=>groups.get(k)??k,config?.running||config?.trial?config.pullups:[]);
    if(!readOnly){part.pcbTime=now;part.pcbState=state}
    return result;
  }
  let pcbTick;
  function renderCircuits(link){
    clearTimeout(pcbTick);
    let tick=false;
    for(const p of parts.values()){
      const ec=p.model.electrical;
      if(!ec?.dynamic)continue;
      const config=firmware.get(p.id);
      let result;
      try{result=solveBoard(p,config,link)}
      catch(e){result={faults:[e.message],currents:{},readings:[]}}
      for(const [ref,el] of p.lamps){
        const ma=result.currents[ref]||0;
        el.dataset.on=String(ma>.1);
        el.style.opacity=ma>.1?String(Math.min(1,.45+ma/10)):"0";
        el.title=ref+" · "+ma.toFixed(2)+" mA"
      }
      const messages=result.readings.map(([ref,v])=>ref+" "+v);
      const status=result.faults.join(" · ")||messages.find(s=>/^D/.test(s))||messages[0];
      p.pcbReading.textContent=status||"";p.pcbReading.hidden=!status;
      p.pcbReading.dataset.live=String(!result.faults.length);p.pcbReading.title=messages.join("\n");
      if(config?.running&&result.faults.length){stopFirmware(config);renderFirmware();log("已停止 · "+status)}
      if(p.id===target.value||!target.value)monitorOutput.unshift(...result.readings.slice(0,8));
      if(ec.capacitive&&config?.running)tick=true;
    }
    if(tick)pcbTick=setTimeout(updateDisplays,50)
  }
  function openPCB(existing){
    if(!window.openBoardEditor)return note("PCB 编辑器加载失败，请刷新后重试。");
    find("[data-library]").open=false;
    window.openBoardEditor({initial:existing?.model.pcb,example:!existing&&query.get("pcb")==="demo",schematic:!existing&&query.get("pcb")==="schematic",owner,insert:(board,update)=>{
      if((!update&&parts.size>=250)||pins.size+board.pads.filter(p=>p.port).length-(update?existing.model.contacts.length:0)>=20000)throw Error("已达工作台容量，请先精简器件。");
      let number=Date.now();while(models.has("custom-"+number))number++;
      const m=window.XCBoard.model(board,"custom-"+number);
      if(update){
        const doc=serialize(),row=doc.parts.find(p=>p.id===existing.id);
        if(!row||row.key!==existing.model.key)throw Error("工作台已经变动，请重新打开电路板。");
        const available=new Set(m.contacts.map(([name])=>portKey(row.id,name)));
        const lost=doc.wires.filter(w=>w.some(p=>p.startsWith(row.id+":")&&!available.has(p)));
        if(lost.length)throw Error("有 "+lost.length+" 条导线仍连接已删除或更名的引脚。请恢复原名、先移除导线或添加为新板。");
        if([...firmware.values()].some(f=>f.running)&&!confirm("更新电路板会停止仿真，保留接线和程序。继续吗？"))throw Error("已取消更新。");
        row.key=m.key;
        doc.custom=doc.custom.filter(c=>doc.parts.some(p=>p.key===c.key));
        doc.custom.push({key:m.key,name:m.name,ratio:m.ratio,pcb:m.pcb});
        restore(doc);markChange();note("PCB 已更新，外部接线已保留。");return;
      }
      models.set(m.key,m);setCategories();renderLibrary();addModel(m);
      if(m.electrical?.cpu){target.value=[...parts.values()].find(p=>p.model===m).id;changeTarget()}
      note("已添加 "+m.name+"，共 "+m.contacts.length+" 个引脚。可按板内铜线连接其他模块。");
    }});
  }
  function addModel(model) {
    const part = addPart(model, findSpace(model));
    find("[data-library]").open = false;
    refresh();
    revealPart(part);
    const use = model.kind==="pending"?"点击「设置引脚」按资料补充端子。":!model.contacts.length ? "可拖动摆放。" : model.card ? "点击端子接线。引脚卡按逻辑功能排列，实物位置请查对应型号资料。" :
      model.contacts.some(([,x]) => x === null) ? "点击照片下方「定位」标出引脚位置。" : "可移动照片并选择引脚接线。";
    note("已添加 " + part.label + "。" + use);
    find("[data-library] > summary").focus({preventScroll:true});
  }

  const normalize = (value) => value.normalize("NFKC").toLowerCase().replace(/[µμ]/g,"u").replace(/欧姆?|ohms?/g,"ω").replace(/[^\p{L}\p{N}+.]/gu,"");
  function withSpec(model,spec){
    if(!model.specs)return model;
    const value=spec||model.defaultSpec||model.specs[0];
    return {...model,spec:value,name:model.name+" · "+value};
  }
  function searchedSpec(model){
    if(!model.specs)return;
    const value=normalize(find("[data-part-search]").value).match(/\d+(?:\.\d+)?(?:[mk]?ω|[pnmu]?f|[unm]?h|[km]?hz|k(?![a-z]))/);
    if(value)return model.specs.find(s=>normalize(s)===value[0].replace(/k$/,"kω"));
  }
  const typeOf = (model) => model.category.split(" · ")[0];
  const meterModel=m=>globalThis.deviceSpecs?.[m.key]?.meter;
  const circuitGrade=({key})=>{
    const s=globalThis.deviceSpecs?.[key];
    return s?.logic?"数字逻辑仿真":s?.electronic?"直流开关与稳压":s?.diode||s?.photodiode||s?.referenceVoltage?s.label:"";
  };
  const grades = (model) => circuitGrade(model)?circuitGrade(model):meterModel(model)?"自由场景测流":globalThis.deviceSpecs?.[model.key]?.thermal?"模拟测温":model.behavior ? (model.card?"自定义信号 · 可接线":"自定义信号 · 定位后接线") : model.interactive ? "支持交互仿真" :
    model.contacts.length ? model.custom ? "定位后接线" : "可接线" : "可摆放";

  function setCategories(){
    const values=[...models.values()].map(typeOf);
    const category = find("[data-part-category]");
    const current = category.value;
    const categories = [...new Set(values)].sort((a,b) => a.localeCompare(b,"zh-CN"));
    category.replaceChildren(new Option("全部分类",""), ...categories.map((value) => new Option(value,value)));
    if (categories.includes(current)) category.value = current;
  }

  function addHeaderLayer(parent,model){
    parent.querySelector(".pin-overlay")?.remove();
    if(!model.extended||!model.generated)return;
    const layer=node("img","","pin-overlay");
    layer.src="/overlays/"+model.key+".svg";layer.alt="";layer.draggable=false;
    parent.append(layer);
  }
  function inspectFront(model,add){
    const dialog=find(".photo-inspect"),image=find(".front-stage img"),point=find("[data-front-marker]");
    const keyList=find("[data-front-keys]"),caption=find("[data-front-label]");
    find("#front-title").textContent=model.name;
    find("[data-front-info]").textContent=model.category+" · "+(model.extended?model.note:"正面生成图")+" · "+grades(model);
    image.src=model.src;image.alt=model.name+" 正面";
    const ratio=model.ratio;
    const stage=find(".front-stage");
    addHeaderLayer(stage,model);
    stage.style.aspectRatio=String(ratio);
    stage.style.width="min(100%, "+(ratio*(matchMedia("(max-width:650px)").matches?32:48))+"dvh)";
    find("[data-front-count]").textContent=model.contacts.length?"逻辑引脚 · "+model.contacts.length:"结构件";
    find(".front-contacts p").hidden=!model.contacts.length;
    point.hidden=true;caption.textContent="";
    keyList.replaceChildren();
    let active;
    for(const [name,x,y,number] of model.contacts.toSorted((a,b)=>(a[3]||0)-(b[3]||0))){
      if(x===null||y===null)continue;
      const select=()=>{
        active?.setAttribute("aria-pressed","false");active=key;
        key.setAttribute("aria-pressed","true");point.hidden=false;
        point.style.left=x+"%";point.style.top=y+"%";caption.textContent="当前引脚  "+(number?number+" · ":"")+name;
      };
      const key=button((number?number+" · ":"")+name,select);
      key.setAttribute("aria-pressed","false");key.onfocus=select;
      keyList.append(key);
    }
    find("[data-front-close]").onclick=()=>dialog.close();
    find("[data-front-add]").onclick=()=>{dialog.close();add.click();};
    dialog.showModal();
    keyList.scrollTop=0;
    keyList.firstElementChild?.click();
  }
  function renderModelRow(model) {
    const row = node("li");
    let select,variant;
    const add = button("", () => addModel(models.get(variant?.value)||withSpec(model,select?.value)), "添加 " + model.name);
    add.className = "catalog-item";
    add.dataset.model = model.key;
    const thumbnail = model.card ? node("span",model.contacts.length?model.contacts.length+"P":"结构","terminal-badge") : node("img");
    if(!model.card){thumbnail.src = model.src;thumbnail.alt = "";}
    const body = node("span");
    body.append(node("strong", model.name), node("small", model.category + " · " + grades(model) + (model.generated ? " · 生成图" : "")));
    if(model.card)body.lastChild.append(model.contacts.length?" · 引脚卡":" · 待配图");
    if (model.note) {add.title+=" · "+model.note; if(!model.card)body.append(node("small",model.note));}
    add.append(thumbnail,body,node("span","添加","add-text"));
    row.append(add);
    if((model.generated||model.diagram&&model.contacts.length)&&model.src){
      const inspect=button(model.contacts.length?"看大图与引脚":"看大图",()=>inspectFront(model,add));
      inspect.className="front-inspect-button";
      row.append(inspect);
    }
    if(hosted && Object.hasOwn(demoLinks,model.key)){
      const [label,url]=demoLinks[model.key];
      const demo=node("a","试运行"+label+" ↗","source-link");
      demo.href="/create?"+url;
      demo.target="_blank";demo.rel="noopener";row.append(demo);
    }
    if(model.variants?.length){
      const choices=model.variants.map(k=>models.get(k)).filter(Boolean);
      if(choices.length){
        variant=node("select");variant.setAttribute("aria-label",model.name+" 具体型号");
        variant.add(new Option("选择具体型号（"+choices.length+" 种）",""));
        variant.onfocus=variant.onpointerdown=()=>{
          if(variant.length>1)return;
          for(const m of choices)variant.add(new Option(m.name+" · "+m.contacts.length+" 脚",m.key));
        };
        variant.onchange=()=>{const chosen=models.get(variant.value);if(chosen)inspectFront(chosen,add)};
        const label=node("label","封装","part-spec");label.append(variant);row.append(label);
        body.lastChild.textContent="选择具体封装可直接接线，也可以添加系列卡片";
      }
    }
    if(model.specs){
      select=node("select");select.setAttribute("aria-label",model.name+"规格");
      for(const spec of model.specs)select.add(new Option(spec,spec));
      select.value=searchedSpec(model)||model.defaultSpec||model.specs[0];
      const specLabel=node("label","规格","part-spec");specLabel.append(select);row.append(specLabel);
    }
    globalThis.showSpecs?.(row,model);
    if (model.source) {
      const link = node("a", model.source[1], "source-link");
      link.href = model.source[0];
      link.target = "_blank";
      link.rel = "noreferrer";
      row.append(link);
    }
    return row;
  }

  function openCustom(name) {
    find(".custom-form").open=true;
    find("[data-custom-name]").value=name.slice(0,42);
    find("[data-custom-photo]").value="";
    find("[data-custom-behavior]").value="";
    find("[data-custom-pins]").value="";
    find("[data-custom-note]").textContent="";
    find("[data-custom-behavior]").dispatchEvent(new Event("change"));
    find("[data-custom-pins]").focus();
  }
  function renderLibrary() {
    const list = find("[data-catalog]");
    const term = find("[data-part-search]").value.trim();
    const words = term.split(/\s+/).map(normalize).filter(Boolean);
    const key = normalize(term);
    const category = find("[data-part-category]").value;

    const capability=find("[data-capability]");
    const appearance=find("[data-appearance]");
    const entries=[...models.values()].filter(m=>{
      if((m.key.startsWith("edu-")||m.key.startsWith("course-"))&&!chipLab)return false;
      const board=!!(m.controller||supportedEnvironments[m.key]);
      if(familyFilter==="主控"&&!board)return false;
      const label=m.category+" "+m.name;
      if(familyFilter==="树莓派"?!/Raspberry Pi|树莓派|Compute Module/i.test(label):
         familyFilter==="Espressif"?!/Espressif|ESP(32|82)/i.test(label):
         familyFilter&&familyFilter!=="主控"&&!label.includes(familyFilter))return false;
      if(category&&typeOf(m)!==category)return false;
      const cap=capability.value;
      const live=circuitGrade(m)||m.interactive||meterModel(m)||globalThis.deviceSpecs?.[m.key]?.thermal;
      if(cap&&(cap==="demo"?!Object.hasOwn(demoLinks,m.key):cap==="live"?!live:!!live))return false;
      const photo=appearance.value;
      if(photo&&!({peripheral482:m.collection==="peripheral482",specFront:m.collection==="specFront",fronts:m.photoSet==="fronts",new:m.expansion||m.extended,recent:m.photoSet==="peripherals",card:!!m.card,photo:!m.card&&!m.diagram&&!!m.src,diagram:!!m.diagram}[photo]))return false;
      if(!words.length)return true;
      if(!m.searchCache)m.searchCache=normalize([m.name,m.indexName,m.category,m.key,...(m.tags||[]),...(m.specs||[]),m.card?"待配图 引脚卡":m.diagram?"封装图":"生成图",board?"主控 开发板":"",m.name.includes("Raspberry Pi")?m.name.replace("Raspberry Pi","树莓派"):""].join(" "));
      return words.every(word=>m.searchCache.includes(word));
    });
    const title=entry=>entry.name;
    if (key||familyFilter) {
      const priority = (entry) => {
        const name = normalize(title(entry));
        if(key&&(name===key||normalize(entry.key)===key))return 0;
        return (entry.contacts.length?0:4)+(name.startsWith(key)?1:2)+(entry.generated?0:.5);
      };
      entries.sort((a,b) => priority(a) - priority(b));
    }
    const perPage = 20;
    const pages = Math.max(1, Math.ceil(entries.length / perPage));
    libraryPage = Math.min(libraryPage, pages - 1);
    list.replaceChildren(...entries.slice(libraryPage*perPage,(libraryPage+1)*perPage).map(renderModelRow));
    list.scrollTop=0;
    if (!entries.length) {
      const row = node("li", "未找到匹配器件。", "note");
      if(familyFilter||category||appearance.value||capability.value){
        row.append(button("清除筛选",()=>{
          find("[data-part-category]").value=capability.value=appearance.value="";
          familyFilter="";libraryPage=0;renderLibrary();
        }));
      }
      if(term)row.append(button("自定义器件",()=>openCustom(term)));
      list.append(row);
    }
    find("[data-catalog-count]").textContent=entries.length+" 件可添加的器件";
    find("[data-catalog-page]").textContent = (libraryPage + 1) + " / " + pages;
    find("[data-prev]").disabled = libraryPage === 0;
    find("[data-next]").disabled = libraryPage >= pages - 1;
    root.querySelectorAll("[data-family]").forEach(control=>control.setAttribute("aria-pressed",String(control.dataset.family===familyFilter)));
  }

  function validTerminals(labels){
    return Array.isArray(labels)&&labels.length>0&&labels.length<=128&&new Set(labels).size===labels.length&&labels.every(n=>typeof n==="string"&&n.trim()&&n.length<=32&&!n.includes(":"));
  }
  function specified(model,labels){
    if(!labels)return model;
    const card=terminalModel(model.key,model.name,labels,"");
    return {...model,...card,src:null,diagram:false,generated:false,category:model.category,kind:"specified",terminalNames:labels,note:"用户定义的逻辑引脚"};
  }
  function fitTerminals(part,labels){
    const keep=nextId,key=part.model.key,place={x:part.x,y:part.y};
    nextId=Number(part.id.slice(5));
    part.figure.remove();parts.delete(part.id);counts.set(key,Math.max(0,(counts.get(key)||1)-1));
    addPart(specified(part.model,labels),place);nextId=keep;
  }
  function terminalModel(key,name,labels,behavior){
    const rows=Math.ceil(labels.length/2),width=238,height=Math.max(84,55+rows*23);
    return {key,name,category:"自定义",behavior,interactive:!!behavior,width,height,ratio:width/height,card:true,layout:"terminal",
      contacts:labels.map((n,i)=>[n,i<rows?2:98,(56+23*(i%rows))/height*100,null,i<rows?"left":"right"])};
  }
  async function importPart() {
    const message = find("[data-custom-note]");
    const photo = find("[data-custom-photo]").files[0];
    const name = find("[data-custom-name]").value.trim();
    const behavior=find("[data-custom-behavior]").value;
    const contacts = [...new Set(find("[data-custom-pins]").value.split(/[,，;；\s]+/u).filter(Boolean))];
    if(behavior&&contacts.length<3) {message.textContent="请按顺序填写电源、地和信号引脚。";return;}
    if (!name || contacts.length>24 || contacts.some(n=>n.length>24||n.includes(":"))) {
      message.textContent="请填写名称。最多 24 个引脚，每个引脚不超过 24 字且不含半角冒号。";return;
    }
    if(!photo){
      const model=terminalModel("custom-"+Date.now(),name,contacts,behavior);
      models.set(model.key,model);setCategories();renderLibrary();addModel(model);
      message.textContent="";return;
    }
    if (!["image/jpeg","image/png","image/webp"].includes(photo.type) || photo.size > 8 * 1024 * 1024 || contacts.length > 24) {
      message.textContent = "请选择 8 MB 以内的 JPG、PNG 或 WebP，最多填写 24 个引脚。";
      return;
    }
    try {
      const src = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(photo);
      });
      const decoded = new Image();
      decoded.src = src;
      await decoded.decode();
      const key = "custom-" + Date.now();
      const ratio = decoded.naturalWidth / decoded.naturalHeight;
      const width = Math.min(210, 180 * ratio);
      const model = { key, name, category: "自定义", src, width, ratio, height: width / ratio, custom: contacts.length > 0,behavior,interactive:!!behavior,
        contacts: contacts.map((pin) => [pin, null, null]) };
      models.set(key, model);
      setCategories();
      renderLibrary();
      addModel(model);
      message.textContent = "";
    } catch {
      message.textContent = "这张照片无法读取，请选择另一张。";
    }
  }

  function positionPart(part) {
    part.figure.style.left = part.x + "px";
    part.figure.style.top = part.y + "px";
    part.figure.style.width = part.model.width + "px";
    part.figure.style.height = part.model.height + "px";
  }

  function trackPointer(surface,event,move,finish) {
    const pointer = event.pointerId;
    const controller = new AbortController();
    const options = {signal:controller.signal};
    surface.setPointerCapture(pointer);
    surface.addEventListener("pointermove",(next) => {
      if (next.pointerId === pointer) move(next);
    },options);
    const stop = (next) => {
      if (next.pointerId !== pointer) return;
      controller.abort();
      finish?.();
    };
    for (const type of ["pointerup","pointercancel","lostpointercapture"]) surface.addEventListener(type,stop,options);
  }

  function scenePoint(event) {
    const bounds = scene.getBoundingClientRect();
    return {x:(event.clientX-bounds.left)*scene.clientWidth/bounds.width,
      y:(event.clientY-bounds.top)*scene.clientHeight/bounds.height};
  }

  function worldPoint({x,y}) {
    return {x:(x-camera.x)/camera.zoom,y:(y-camera.y)/camera.zoom};
  }

  function renderCamera() {
    const {x,y,zoom} = camera;
    world.style.transform = "translate(" + x + "px," + y + "px) scale(" + zoom + ")";
    const spacing = Math.max(12,18*zoom);
    scene.style.backgroundSize = spacing + "px " + spacing + "px";
    scene.style.backgroundPosition = x%spacing + "px " + y%spacing + "px";
    find("[data-zoom-level]").textContent = zoom < .01 ? "<1%" : Math.round(zoom*100) + "%";
    zoomOut.disabled = zoom <= camera.minZoom;
    zoomIn.disabled = zoom >= maxZoom;
  }

  function zoomBy(factor, point = {x:scene.clientWidth/2,y:scene.clientHeight/2}) {
    const zoom = Math.max(camera.minZoom,Math.min(maxZoom,camera.zoom*factor));
    if (zoom === camera.zoom) return;
    const anchor = worldPoint(point);
    camera.x = point.x - anchor.x*zoom;
    camera.y = point.y - anchor.y*zoom;
    camera.zoom = zoom;
    autoFit = false;
    renderCamera();
  }

  function fitView() {
    const width = scene.clientWidth, height = scene.clientHeight;
    if (!width || !height) return;
    const devices = [...parts.values()];
    const left = devices.length ? Math.min(...devices.map((part) => part.x)) : 0;
    const top = devices.length ? Math.min(...devices.map((part) => part.y)) : 0;
    const right = devices.length ? Math.max(...devices.map((part) => part.x + part.model.width)) : 720;
    const bottom = devices.length ? Math.max(...devices.map((part) => part.y + part.model.height + (part.model.key==="esp"&&devices.some(p=>p.x<part.x)?58:captionSpace))) : 495;
    const zoom = Math.min(1,(width-2*canvasPadding)/(right-left),(height-2*canvasPadding)/(bottom-top));
    camera.minZoom = Math.min(.125,zoom);
    camera.zoom = zoom;
    camera.x = (width-(right-left)*zoom)/2 - left*zoom;
    camera.y = (height-(bottom-top)*zoom)/2 - top*zoom;
    autoFit = true;
    renderCamera();
  }

  function resizeCanvas() {
    const width = scene.clientWidth, height = scene.clientHeight;
    if (!width || !height || (width === viewport?.width && height === viewport?.height)) return;
    const previous = viewport;
    viewport = {width,height};
    if (!previous || autoFit) { fitView(); return; }
    camera.x += (width-previous.width)/2;
    camera.y += (height-previous.height)/2;
    renderCamera();
  }

  function revealPart(part) {
    const width = scene.clientWidth, height = scene.clientHeight;
    if (!width || !height) return;
    const {model} = part;
    const zoom = Math.min(camera.zoom,(width-2*canvasPadding)/model.width,
      (height-2*canvasPadding)/(model.height+captionSpace));
    zoomBy(zoom/camera.zoom);
    revealArea(camera.x + part.x*camera.zoom,camera.y + part.y*camera.zoom,
      model.width*camera.zoom,(model.height+captionSpace)*camera.zoom,canvasPadding);
  }

  function revealArea(left,top,width,height,margin) {
    const offset = (start,size,limit) => Math.max(margin,Math.min(limit-margin-size,start)) - start;
    const dx = offset(left,width,scene.clientWidth);
    const dy = offset(top,height,scene.clientHeight);
    if (Math.abs(dx) < .01 && Math.abs(dy) < .01) return;
    camera.x += dx;
    camera.y += dy;
    autoFit = false;
    renderCamera();
  }

  function startPan(event) {
    if (!event.isPrimary || (event.button !== 1 && (event.button !== 0 || event.target !== scene))) return;
    event.preventDefault();
    const start = scenePoint(event);
    const {x,y} = camera;
    scene.classList.add("is-panning");
    trackPointer(scene,event,(move) => {
      const point = scenePoint(move);
      camera.x = x + point.x-start.x;
      camera.y = y + point.y-start.y;
      autoFit = false;
      renderCamera();
    },() => scene.classList.remove("is-panning"));
  }

  function wireColor(pair) {
    const palette = { VCC: "#eb465b", "VCC 红线":"#eb465b","3V3":"#eb465b","5V":"#eb465b",VS:"#eb465b", VDD:"#eb465b", VM:"#eb465b", "+ 正极":"#eb465b", GND: "#536277", "GND 棕线":"#536277", "− 负极":"#536277", SCL: "#2073cf", SDA: "#8256ba", TRIG: "#087d78", ECHO: "#946616", "信号": "#8256ba", SIG:"#0d9c84","PWM 橙线":"#f49327",AIN1:"#0d9c84",AIN2:"#8256ba",BIN2:"#0d9c84",PWMA:"#f49327",PWMB:"#f49327",DO:"#8256ba" };
    Object.assign(palette,{CANH:"#00856d",CANL:"#8642ca",TXD:"#05866a",RXD:"#844bc3",TX:"#05866a",RX:"#844bc3",
      "SDA-L":palette.SDA,"SCL-L":palette.SCL,"VCC-L":palette.VCC,"V+-P":palette.VCC,SCK:"#ab6900",MOSI:"#8257ba",MISO:"#138e88",CS:"#3267ce"});
    const color=pin=>palette[pinName(pin)] || (pin.id.startsWith("GND-")||pin.id==="-"?palette.GND:pin.id==="+"?palette.VCC:null);
    if(pair.every(pin=>pin.model?.io==="rs485"))return pair[0].id==="A"?"#00856d":"#8642ca";
    return color(pair[1]) || color(pair[0]) || "#397bd0";
  }

  function drawWires() {
    const svg = find(".wires");
    const path = ([from,to], index) => {
      const a = parts.get(from.part), b = parts.get(to.part);
      const x1 = a.x + a.model.width * from.x / 100, y1 = a.y + a.model.height * from.y / 100;
      const x2 = b.x + b.model.width * to.x / 100, y2 = b.y + b.model.height * to.y / 100;
      const element = document.createElementNS("http://www.w3.org/2000/svg","path");
      const rank = { GND: 0, VCC: 1, SCL: 3, SDA: 2 }[to.id];
      const lane = rank ?? (index % 5);
      const elbow = x1 + (x2 - x1) * (.44 + lane * .055);
      let line = "M " + x1 + " " + y1 + " H " + elbow + " V " + y2 + " H " + x2;
      // Keep a return wire off a horizontal component, including intervening measurement boards.
      if(from.side==="right"&&to.side==="right"&&x1>x2&&a.model.key==="resistor220"&&b.model.key==="usb5v"){
        const bottom=Math.max(...[...parts.values()].filter(p=>p.x<=x1&&p.x+p.model.width>=x2&&p.y<Math.max(y1,y2)+36).map(p=>p.y+p.model.height),y1,y2)+84;
        line="M "+x1+" "+y1+" H "+(x1+23)+" V "+bottom+" H "+(x2+28)+" V "+y2+" H "+x2;
      } else if(meterModel(b.model)&&["top","bottom"].includes(to.side)){
        const y=to.side==="top"?b.y-15-lane*6:b.y+b.model.height+10+lane*7;
        line="M "+x1+" "+y1+" H "+elbow+" V "+y+" H "+x2+" V "+y2;
      } else if(meterModel(a.model)&&["top","bottom"].includes(from.side)){
        const y=from.side==="top"?a.y-15:a.y+a.model.height+12;
        line="M "+x1+" "+y1+" V "+y+" H "+elbow+" V "+y2+" H "+x2;
      } else if (a.model.layout==="terminal"&&b.model.layout==="terminal"&&from.side===to.side&&Math.abs(x1-x2)<60){
        const right=to.side==="right";
        const edge=right?Math.max(x1,x2)+43+lane*8:Math.min(x1,x2)-43-lane*8;
        line="M "+x1+" "+y1+" H "+edge+" V "+y2+" H "+x2;
      } else if(a.model.io==="pca"&&b.model.key==="servo"&&y2>y1){
        const offset=from.id.startsWith("PWM")?0:from.id.startsWith("V+")?1:2;
        const shoulder=a.y+a.model.height-35+offset*9;
        const outside=b.x+b.model.width+8+offset*8;
        line="M "+x1+" "+y1+" H "+(x1+7-offset*7)+" V "+shoulder+" H "+outside+" V "+(y2+12+offset*7)+" H "+x2+" V "+y2;
      } else if (b.model.layout==="terminal" && ((to.side==="right"&&x1<b.x)||(to.side==="left"&&x1>b.x+b.model.width))){
        const offset=10+lane*4,side=to.side==="right"?1:-1;
        const edge=x2+side*(offset+6);
        const channel=side===1?b.x-offset:b.x+b.model.width+offset;
        const outside=y1<b.y+b.model.height/2?b.y-25-offset:b.y+b.model.height+28+offset;
        line="M "+x1+" "+y1+" H "+channel+" V "+outside+" H "+edge+" V "+y2+" H "+x2;
      } else if (b.model.key === "oled" && Math.abs(x2 - x1) > 70) {
        const shoulder = b.y - 11 - lane * 8;
        line = "M " + x1 + " " + y1 + " H " + elbow + " V " + shoulder + " H " + x2 + " V " + y2;
      } else if (a.model.key==="esp" && x2<a.x && from.x>50) {
        const edge=a.x+a.model.width-16;
        const bottom=a.y+a.model.height+34+lane*5;
        const port=to.side==="bottom"?y2+6+lane*3:y2;
        line="M "+x1+" "+y1+" H "+edge+" V "+bottom+" H "+(a.x-15-lane*6)+" V "+port+" H "+x2+" V "+y2;
      } else if (to.side==="bottom"&&b.model.key!=="breadboard170"&&!b.model.breadboard&&Math.abs(y2-y1)>10) {
        const shoulder=y2+(b.model.key==="nema17"?46:9)+lane*4;
        const bend=x1+(x2-x1)*(.23+lane*.08);
        line="M "+x1+" "+y1+" H "+bend+" V "+shoulder+" H "+x2+" V "+y2;
      }
      element.setAttribute("d", line);
      element.setAttribute("stroke", wireColor([from,to]));
      element.dataset.pathIndex = index;
      element.hitLine=new Path2D(line);
      return element;
    };
    svg.replaceChildren(...wires.map(path));
  }

  function joinPins(first, second) {
    if (!first || !second || first === second ||
      (first.part === second.part && !parts.get(first.part).model.breadboard)) {
      note("请选择不同的接线端点。"); return;
    }
    if ([first,second].some((pin)=>pin.id === "NC")) { note("NC 为空脚。"); return; }
    if (wires.some((pair) => pair.includes(first) && pair.includes(second))) { note("这两个引脚已连接。"); return; }
    if (parts.get(second.part).model.key === "esp" && parts.get(first.part).model.key !== "esp") [first, second] = [second, first];
    wires.push([first,second]);
    note("已连接 " + compactLabel(first) + " → " + compactLabel(second) + "。");
    refresh();
  }

  function selectPin(pin) {
    if (/^(?:NC|Reserved)(?:-?\d+)?$/i.test(pin.id)) { note(pinLabel(pin) + " 是空脚。"); return; }
    if (!firstPin) {
      firstPin = pin;
      note("已选中 " + compactLabel(pin) + "，请选择另一端。");
      renderPins();
      return;
    }
    const previous = firstPin;
    firstPin = null;
    if (previous === pin) note("已取消选中。");
    else joinPins(previous, pin);
    renderPins();
  }

  function renderPins() {
    const connected = new Set(wires.flat());
    for (const pin of pins.values()) {
      pin.control.setAttribute("aria-pressed", String(pin === firstPin));
      pin.control.dataset.connected = String(connected.has(pin));
    }
    const controls = [find("[data-from]"), find("[data-to]")];
    controls.forEach((control, index) => {
      const value = control.value;
      control.replaceChildren(new Option(index === 0 ? "选择起点" : "选择终点", ""),
        ...[...pins.values()].filter((pin) => !pin.control.hidden).map((pin) => new Option(compactLabel(pin),pin.key)));
      if (pins.has(value)) control.value = value;
    });
  }

  const wirePicker=find("#wire-picker");
  let cutFilter=null;
  function traceWire(index){
    const active=find(".wires .traced");
    if(active?.dataset.pathIndex===index)return;
    active?.classList.remove("traced");
    if(index!=null)find(".wires").children[index]?.classList.add("traced");
  }
  function hideWirePicker(){
    wirePicker.hidden=true;
    cutFilter=null;
    traceWire(null);
    for(const b of root.querySelectorAll("[data-delete-wire],[data-wire-total]"))b.setAttribute("aria-expanded","false");
  }
  function setupWirePicker(){
    const list=find("[data-wire-list]"),search=find("[data-wire-search]");
    const ctx=document.createElement("canvas").getContext("2d");
    ctx.lineJoin=ctx.lineCap="round";
    function hits(e){
      if(!wires.length||e.target!==scene||firstPin)return [];
      const svg=find(".wires"),matrix=svg.getScreenCTM();
      if(!matrix)return [];
      const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
      const scale=Math.hypot(matrix.a,matrix.b);
      const result=[];
      for(const path of svg.children){
        ctx.lineWidth=(e.pointerType==="touch"?22:12)/scale;
        if(!ctx.isPointInStroke(path.hitLine,p.x,p.y))continue;
        ctx.lineWidth=5/scale;
        const index=path.dataset.pathIndex;
        if(ctx.isPointInStroke(path.hitLine,p.x,p.y))result.unshift(index);else result.push(index);
      }
      return result;
    }
    function filter(){
      const terms=search.value.toLowerCase().trim().split(/\s+/);
      let count=0,first=null;
      for(const row of list.children){
        const text=row.children[1].textContent.toLowerCase();
        row.hidden=cutFilter?!cutFilter.includes(row.dataset.row):!terms.every(t=>text.includes(t));
        if(!row.hidden){first??=row.dataset.row;count++;}
      }
      list.scrollTop=0;
      find("[data-cut-count]").textContent=cutFilter&&count>1?"此处有 "+count+" 根，请核对两端":count+" 根";
      find("[data-no-wire]").hidden=!!count;
      find("[data-cut-all]").hidden=!cutFilter;
      search.hidden=!!cutFilter;
      traceWire(cutFilter?.[0]??(count===1?first:null));
    }
    function show(indices){
      if(!wires.length){note("当前没有导线。");return;}
      cutFilter=indices;
      firstPin=null;renderPins();
      find(".pin-inspector").open=false;
      wirePicker.hidden=false;
      for(const b of root.querySelectorAll("[data-delete-wire],[data-wire-total]"))b.setAttribute("aria-expanded","true");
      search.value="";filter();
      if(!indices&&matchMedia("(pointer:fine)").matches)search.focus({preventScroll:true});
    }
    for(const b of root.querySelectorAll("[data-delete-wire],[data-wire-total]")){
      b.onclick=()=>wirePicker.hidden||cutFilter?show(null):hideWirePicker();
    }
    search.oninput=filter;
    find("[data-cut-all]").onclick=()=>show(null);
    find("[data-close-wire]").onclick=hideWirePicker;
    for(const name of ["pointerover","focusin"])list.addEventListener(name,e=>{
      const row=e.target.closest(".wire-row");if(row)traceWire(row.dataset.row);
    });
    list.onpointerleave=()=>traceWire(cutFilter?.[0]??null);
    document.addEventListener("pointerdown",e=>{
      if(!wirePicker.hidden&&!e.target.closest("#wire-picker,[data-delete-wire],[data-wire-total]"))hideWirePicker();
    },true);
    document.addEventListener("keydown",e=>{
      if(!wirePicker.hidden&&e.key==="Escape"){hideWirePicker();find("[data-delete-wire]").focus({preventScroll:true});}
    });
    let down=null;
    scene.addEventListener("pointerdown",e=>{
      down=e.isPrimary&&e.button===0&&e.target===scene?e:null;
    });
    scene.addEventListener("pointermove",e=>{
      if(down&&Math.hypot(down.clientX-e.clientX,down.clientY-e.clientY)>5)down=null;
      if(e.buttons||!wirePicker.hidden||e.pointerType==="touch")return;
      const found=hits(e);
      scene.classList.toggle("over-wire",!!found.length);
      traceWire(found[0]??null);
    });
    scene.addEventListener("pointerleave",()=>{
      scene.classList.remove("over-wire");if(wirePicker.hidden)traceWire(null);
    });
    scene.addEventListener("click",e=>{
      if(!down)return;
      const found=hits(down);down=null;
      if(found.length)show(found);
    });
  }

  function renderWireList() {
    hideWirePicker();
    const end=p=>parts.get(p.part).label+" · "+p.id;
    const rows=wires.map((wire,index)=>{
      const [a,b]=wire, label=end(a)+" → "+end(b);
      const row=node("div","","wire-row");
      row.dataset.row=index;
      const dot=node("b");dot.style.background=wireColor(wire);
      const remove=button("删除",()=>{
        const i=wires.indexOf(wire);
        if(i<0)return;
        firstPin=null;
        wires.splice(i,1);
        refresh();
        note("已删除 "+label+"。");
        find(wires.length?"[data-delete-wire]":"[data-wire-total]").focus({preventScroll:true});
      },"删除 "+label);
      remove.dataset.wireIndex=index;remove.setAttribute("aria-label",remove.title);
      row.append(dot,node("span",label),remove);
      return row;
    });
    find("[data-wire-list]").replaceChildren(...rows);
    find("[data-delete-wire]").disabled=!wires.length;
    find("[data-wire-total]").textContent = "导线 "+wires.length;
    find("[data-device-total]").textContent = parts.size+" 个器件";
    find("[data-clear]").disabled = !wires.length;
  }

  function renderPinInspector() {
    const select = find("[data-pin-part]");
    const active = select.value;
    const choices = [...parts.values()].filter((part)=>part.model.contacts.length);
    select.replaceChildren(...choices.map((part)=>new Option(part.label,part.id)));
    if (choices.some((part)=>part.id === active)) select.value = active;
    if (!choices.length) select.append(new Option("请添加带引脚的器件",""));
    const selected = parts.get(select.value);
    const annotated = find(".pin-inspector").open && find("[data-pin-labels]").checked;
    for (const part of parts.values()) part.figure.classList.toggle("show-labels", annotated && part === selected);
    const all = [...pins.values()].filter((pin)=>pin.part === selected?.id);
    if (all.every((pin)=>pin.number)) all.sort((a,b)=>a.number-b.number);
    const placed = all.filter((pin)=>!pin.control.hidden).length;
    find("[data-pin-status]").textContent = selected ? placed + " / " + all.length + " 个已定位" +
      (selected.model.note ? " · " + selected.model.note : "") : "请选择器件查看引脚。";
    find("[data-pin-map]").replaceChildren(...all.map((pin)=>{
      const activate = button(pinLabel(pin),()=>selectPin(pin),pinLabel(pin));
      activate.dataset.peekPin = pin.key;
      activate.disabled = pin.control.hidden || pin.id === "NC";
      return activate;
    }));
  }

  function loadDraft() {
    const id = target.value && ide.value ? target.value + ":" + ide.value : null;
    if (id === activeDraft) return;
    activeDraft = id;
    const ec=parts.get(target.value)?.model.electrical;
    const sample = ec?.cpu?(ide.value==="platformio"?"#include <Arduino.h>\n":"")+ec.sketch:chipLab?.active() ? chipLab.starter : usesOledDemo() ?
      ((target.value === "part-1" && presets[projectType]?.source) || (projectType==="create" ? environments[ide.value].source : sketch)) : environments[ide.value]?.source;
    editor.value = id ? (drafts.get(id) ?? sample) : "";
  }

  function syncEnvironments() {
    const part = parts.get(target.value);
    const compatible = part ? supportedEnvironments[part.model.key] || [] : [];
    const group = (label, keys, disabled) => {
      const output = node("optgroup");
      output.label = label;
      output.disabled = disabled;
      output.append(...keys.map((key)=>new Option(environments[key].name,key)));
      return output;
    };
    ide.replaceChildren(group("当前主控可选",compatible,false),
      group("其他主控的开发环境",Object.keys(environments).filter((key)=>!compatible.includes(key)),true));
    const preference = selectedEnvironment.get(target.value);
    if (compatible.includes(preference)) ide.value = preference;
    if (!compatible.length) {
      ide.prepend(new Option("请选择目标主控",""));
      ide.value = "";
    }
    ide.disabled = editor.disabled = !compatible.length;
    syncLanguage(compatible);
    loadDraft();
  }

  function renderTargets() {
    const preferred = target.value;
    const boards = [...parts.values()].filter(canProgram);
    target.replaceChildren(...boards.map((part) => new Option(part.label, part.id)));
    if (boards.some((part) => part.id === preferred)) target.value = preferred;
    if (!boards.length) target.append(new Option("请添加主控", ""));
    syncEnvironments();
  }

  function renderFirmware() {
    const config = firmware.get(target.value);
    const environment = environments[ide.value];
    const standAlone = projectType === "signals" && !target.value;
    find("[data-programming]").hidden = standAlone;
    find("[data-program-title]").textContent = standAlone ? "信号与声音" : "程序和烧录";
    find("[data-editor-label]").textContent = environment?.file || "工程程序";
    const demo = usesOledDemo()||chipLab?.active();
    const build=find("[data-build-tool]");
    build.hidden=!environment;
    build.textContent=usesOledDemo()?"网页仿真 · ESP32 Arduino 语法子集":chipLab?.active()?
      "网页仿真 · 本课 C 子集，实机需另建工程":environment?"源码模板 · 实机需配置 "+environment.build:"";
    find("[data-weather-settings]").hidden = !demo || !([...parts.values()].some(p=>p.model.key==="dht11") || config?.kind === "weather" || matchesWeather(editor.value));
    find("[data-weather-address]").parentElement.hidden=!(config?.kind === "weather" || matchesWeather(editor.value));
    find("[data-flash]").disabled = !demo;
    runButton.disabled = !config || (!config.running && (!demo || config.ide!==ide.value));
    runButton.textContent = config?.running ? "停止" : "运行";
    find("[data-start]").disabled = !demo && !config?.running;
    find("[data-start]").textContent = config?.running ? "停止运行" : (config && config.source===editor.value && config.ide===ide.value)?"运行":"烧录并运行";
    root.dataset.running=String(Boolean(config?.running));
    for (const part of parts.values()) if (part.select) part.select.setAttribute("aria-pressed", String(part.id === target.value));
    find("[data-flash-state]").textContent = !demo ? (environment ? "实机源码 · 请下载后在所选环境验证" : "请选择主控") :
      config ? (config.source === editor.value && config.ide === ide.value ?
        "程序已烧录" : "程序有改动 · 重新烧录后生效") : "虚拟 Flash 未加载";
    syncAssistantEditor();
    drawCode();
  }

  function changeTarget() {
    syncEnvironments();
    renderFirmware();
    const name = environments[ide.value]?.name;
    if (name) log("已打开 " + parts.get(target.value).label + " 的 " + name + " 工程。");
    updateDisplays();
  }

  function getGpio(value) {
    const aliases = { 1:"TX0", 3:"RX0", 16:"RX2", 17:"TX2" };
    const pin = aliases[value] || "D" + value;
    return Number(value) < 34 && models.get("esp").contacts.some(([name]) => name === pin) ? pin : null;
  }

  function parseExample(source) {
    if (matchesWeather(source)) return { source, ide: ide.value, kind: "weather", running: false };
    const car = readCarSketch(source);
    if (car) return configureCar(source,car);
    return readSketch(source);
  }

  function updateDisplays() {
    const active = [...firmware].filter(([,config]) => config.running);
    const graph=circuitGraph();
    const instruments = updateInteractiveParts(active,graph);
    instrumentsRunning = instruments.length > 0;
    const delivered = [];
    for (const part of parts.values()) {
      if (!part.screen) continue;
      const configMatch = active.find(([id, config]) => connectsOled(id, part.id, config) &&
        (config.kind !== "weather" || config.frame?.address === weatherAddress()));
      const config = configMatch?.[1];
      const frame = config?.kind === "weather" ? config.frame.commands : config?.graphics;
      const value = frame ? weatherFrameText(frame) : config?.value || "";
      part.stageText=configMatch?value:undefined;
      part.screen.classList.toggle("weather-frame", Boolean(frame));
      if (frame) part.screen.replaceChildren(drawWeatherFrame(frame));
      else part.screen.textContent = value;
      part.screen.setAttribute("aria-label", value ? "OLED 显示 " + value : frame?.length?"OLED 图形":"OLED 熄灭");
      if (configMatch?.[0] === target.value) delivered.push([part.label,value]);
    }
    const config = firmware.get(target.value);
    if (config?.running && config.readings) delivered.push(...config.readings);
    monitorOutput = delivered.concat(instruments).slice(0,12);
    renderCircuits(graph);
    chipLab?.update();
    if (config?.running) {
      const status = delivered.length ? "运行中 · OLED 已收到 I²C 显示数据。" :
        "运行中 · 请检查 OLED 的供电、SDA 和 SCL。";
      log(config.serial || config.carState || status);
    }
    renderMonitor();
    if (root.hasAttribute("data-live-web")) publishMonitorSnapshot();
  }

  function monitorSnapshot() {
    const project = parts.get(target.value);
    const config = firmware.get(target.value);
    const wireless = ["esp","huzzah32","huzzah32-breakout"].includes(project?.model.key);
    return {
      board: project?.label || (projectType === "signals" ? "信号实验" : "请选择目标主控"),
      status: !(config?.running || instrumentsRunning) ? "待运行" : monitorOutput.length ? "运行中" : "等待输出",
      fields: monitorOutput.length ? monitorOutput : [[wireless ? "OLED 输出" : "项目输出","—"]],
      history: config?.history || [],
      stage:activeStage?.snapshot(),
      controls:simulationInputs().map(a=>a.control),
    };
  }

  function publishMonitorSnapshot() {
    root.dispatchEvent(new CustomEvent("project-results", { detail:monitorSnapshot() }));
  }

  function renderMonitor() {
    const project = parts.get(target.value);
    const wireless = ["esp","huzzah32","huzzah32-breakout"].includes(project?.model.key);
    const route = find("[data-monitor-route]").value;
    find("[data-monitor-preview]").dataset.format = find("[data-monitor-format]").value;
    paintInputs();
    renderProjectResults(find("[data-monitor-preview]"),monitorSnapshot());
    find("[data-monitor-capability]").textContent = project ? (
      wireless ? "ESP32 主控支持 Wi‑Fi 与 BLE。" :
        "实物连接取决于板卡和已接入的无线模块。"
    ) : "请选择主控查看其连接方式。";
    const hosted = root.hasAttribute("data-live-web");
    find("[data-monitor-route-note]").textContent = route === "wifi" ?
      (fileMode ? "公开预览可查看本机数据。生成共享链接和远程控制需要运行完整服务。" : hosted ? "手机与电脑连接同一可信局域网。先生成只读链接，运行后可单独授权遥控仿真。" : "网站版提供二维码和只读链接，手机和电脑可查看同一份实时数据。") :
      "在实物附近通过 BLE GATT 读取数据。iPhone 和 iPad 可使用 Wi‑Fi 查看页。";
    find("[data-monitor-transport=wifi]").hidden = !hosted || fileMode || route !== "wifi";
    find("[data-monitor-transport=ble]").hidden = !hosted || route !== "ble";
  }

  function toggleMonitor(open) {
    const monitor = find("#studio-monitor");
    monitor.hidden = !open;
    find("[data-monitor-toggle]").setAttribute("aria-expanded",String(open));
    if (open) {
      renderMonitor();
      if (!hosted) monitor.scrollIntoView({block:"nearest"});
    } else {
      find("[data-monitor-toggle]").focus();
    }
  }

  function refresh() {
    renderTargets();
    renderPins();
    renderWireList();
    renderPinInspector();
    renderFirmware();
    renderInstruments();
    updateDisplays();
    drawWires();
    markChange();
  }

  scene.addEventListener("wheel",(event) => {
    event.preventDefault();
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 :
      event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? scene.clientHeight : 1;
    const movement = Math.max(-160,Math.min(160,event.deltaY*unit));
    zoomBy(Math.exp(-movement*.0018),scenePoint(event));
  },{passive:false});
  scene.addEventListener("pointerdown",startPan);
  scene.addEventListener("focusin",(event) => {
    if (!event.target.matches(":focus-visible")) return;
    const bounds = event.target.getBoundingClientRect();
    const start = scenePoint({clientX:bounds.left,clientY:bounds.top});
    const end = scenePoint({clientX:bounds.right,clientY:bounds.bottom});
    revealArea(start.x,start.y,end.x-start.x,end.y-start.y,4);
  });
  zoomOut.addEventListener("click",() => zoomBy(1/1.2));
  zoomIn.addEventListener("click",() => zoomBy(1.2));
  find("[data-fit-view]").addEventListener("click",fitView);

  find("[data-library]").addEventListener("toggle", (event) => {
    if (event.target.open) find("[data-part-search]").focus({preventScroll:true});
  });
  const resetPage = () => { libraryPage = 0; renderLibrary(); };
  find("[data-part-search]").addEventListener("input", resetPage);
  find("[data-part-category]").addEventListener("change", resetPage);
  find("[data-capability]").addEventListener("change",resetPage);
  find("[data-appearance]").addEventListener("change",resetPage);
  find("[data-custom-behavior]").addEventListener("change",e=>{
    const behavior=e.target.value,field=find("[data-custom-pins]");
    if (!field.value||/^VCC, GND, (IN|OUT)$/.test(field.value)) field.value=behavior?"VCC, GND, "+(behavior==="pwm"?"IN":"OUT"):"";
    find("[data-custom-help]").textContent=behavior?"依次填写电源、地、信号，额外引脚仅接线。接 ESP32 的 3V3 和 GND。此模式模拟信号，不模拟器件内部协议。":"没有照片时自动生成引脚卡。上传正面图后可逐个定位。";
  });
  root.querySelectorAll("[data-family]").forEach(control=>control.addEventListener("click",()=>{
    familyFilter=control.dataset.family;
    find("[data-part-category]").value=find("[data-appearance]").value=find("[data-capability]").value="";
    find("[data-part-search]").value="";
    resetPage();
  }));
  find("[data-prev]").addEventListener("click", () => { libraryPage--; renderLibrary(); });
  find("[data-next]").addEventListener("click", () => { libraryPage++; renderLibrary(); });
  find("[data-custom-add]").addEventListener("click", importPart);
  find("[data-clear]").addEventListener("click", () => {
    wires.length = 0;
    firstPin = null;
    refresh();
    note("已清空导线，可以重新接线。");
  });
  find("[data-join]").addEventListener("click", () => {
    firstPin = null;
    joinPins(pins.get(find("[data-from]").value), pins.get(find("[data-to]").value));
    renderPins();
  });
  find("[data-monitor-toggle]").addEventListener("click", () => toggleMonitor(find("#studio-monitor").hidden));
  find("[data-monitor-close]").addEventListener("click", () => toggleMonitor(false));
  find("[data-monitor-format]").addEventListener("change", renderMonitor);
  find("[data-monitor-route]").addEventListener("change", renderMonitor);
  if (root.hasAttribute("data-live-web")) root.addEventListener("project-results-request",publishMonitorSnapshot);
  find("[data-weather-address]").addEventListener("change", updateDisplays);
  setUpInstruments();
  find(".pin-inspector").addEventListener("toggle", renderPinInspector);
  find("[data-pin-part]").addEventListener("change", renderPinInspector);
  find("[data-pin-labels]").addEventListener("change", renderPinInspector);
  target.addEventListener("change", changeTarget);
  editor.addEventListener("input", () => { if (activeDraft) drafts.set(activeDraft,editor.value); renderFirmware(); });
  ide.addEventListener("change", () => {
    const compatible = supportedEnvironments[parts.get(target.value)?.model.key] || [];
    if (!compatible.includes(ide.value)) { syncEnvironments(); renderFirmware(); return; }
    syncLanguage(compatible);
    const previous=firmware.get(target.value);
    if(previous?.running&&previous.ide!==ide.value)stopFirmware(previous);
    selectedEnvironment.set(target.value,ide.value);
    loadDraft();
    renderFirmware();
    log("已切换至 " + environments[ide.value].name + "。");
    updateDisplays();
  });
  function flash() {
    if(chipLab?.active())return chipLab.flash();
    if (!usesOledDemo()) return;
    let config;
    try { config = parseExample(editor.value); }
    catch(error){
      const reason=error instanceof SyntaxError?"请检查显示文字的引号。":error.message;
      log("网页仿真未加载。"+reason+" 实机用库见「实机准备」。");
      find("[data-log]").append(adaptationButton(reason));
      return;
    }
    stopFirmware(firmware.get(target.value));
    firmware.set(target.value, config);
    renderFirmware();
    updateDisplays();
    const project = {weather:"天气站",car:"智能小车",sketch:"自定义程序"};
    log(project[config.kind] ? project[config.kind] + "已载入虚拟 Flash，点击「运行」。" : "示例已写入虚拟 Flash。");
    return true;
  }
  find("[data-flash]").addEventListener("click",flash);
  find("[data-start]").addEventListener("click",()=>{
    const old=firmware.get(target.value);
    if (!old?.running && (!old || old.source!==editor.value || old.ide!==ide.value) && !flash()) return;
    runButton.click();
  });
  runButton.addEventListener("click", () => {
    const config = firmware.get(target.value);
    if (!config) return;
    if(!config.running&&(config.source!==editor.value||config.ide!==ide.value)){
      if(flash())runButton.click();
      return;
    }
    if (config.running) stopFirmware(config);
    else {
      config.running = true;
      if (config.kind==="sketch") {startSketch(target.value,config); if (!config.running) return;}
      if (config.kind === "weather") startWeather(target.value, config);
      if (config.kind === "car") { config.direction = [0,0]; config.lastCommand = lastIR; }
    }
    renderFirmware();
    updateDisplays();
    if (!config.running) log("运行已停止。");
  });
  __CHIP_PRACTICE__
  if(hosted&&window.Academy?.tracks){
    installCourseModels();
    if([...query.keys()].every(k=>["exercise","value","independent","trial","mode"].includes(k)))selectCourse(query.get("exercise"),query.get("value"),query.get("trial"),query.get("mode")==="calc");
  }
  setupStudio();
  initializeProject();
  if(!pendingFile)chipLab?.initializeInputs();
  setupHardwareGuide();
  setupWorkbenchAssistant();
  setCategories();
  renderLibrary();
  refresh();
  resizeCanvas();
  new ResizeObserver(resizeCanvas).observe(scene);
  finishStudio();
  if(chipLab)fitView();
  restoreProgram();
  setupStage();
  if(hosted){
    find("[data-pcb]").onclick=()=>openPCB();
    if(["1","demo","schematic"].includes(query.get("pcb")))openPCB();
  }
  if(hosted)import("/studio-kit.js").then(({mount})=>mount({
    root,query,editor,models,parts,wires,pins,serialize,checked,restore,refresh,fitView,monitorSnapshot,
    getBook:()=>experiment,saveExperiment,newBookId:projectKey,
    course:()=>chipLab?.u||window.Academy?.lookup(labId),
    trial:()=>chipLab?.trial?{id:chipLab.trial,goal:chipLab.goal,value:chipLab.v}:null,
    spiceSettings:()=>spiceSettings,markChange,
    spiceBoard:id=>chipLab?.spiceBoard(id),
    spicePins:(id,replay=false)=>{
      const fw=firmware.get(id),out={};
      if(!fw?.running||id===target.value&&fw.source!==editor.value)return out;
      if(fw.kind==="lesson")return chipLab?.spicePins()||{};
      for(const [pin,n] of Object.entries(fw.levels||{}))if(Number.isFinite(n))out[pin]={level:Math.max(0,Math.min(1,n))};
      if(replay)for(const [pin,edges] of Object.entries(fw.spiceEdges||{})){
        if(edges.length&&out[pin])out[pin]={level:edges[0][1],trace:edges,epoch:fw.spiceEpoch};
      }
      for(const [pin,hz] of Object.entries(fw.tones||{}))if(hz>0)out[pin]={hz,level:.5};
      for(const [pin,deg] of Object.entries(fw.angles||{}))if(Number.isFinite(deg))out[pin]={hz:50,level:(500+deg*2000/180)/20000};
      return out;
    },
    spiceOverrides:()=>chipLab?.spiceOverrides()||{},
    registerTutor:service=>{labTutor=service},
    circuitActive:()=>instrumentsRunning,
    validate:code=>validateCandidate(code,null),
    async tutorReply(question,history){
      if(!assistantProvider)throw Error("在线助教暂不可用。");
      const context=assistantProviderContext(assistantEditorContext());
      const payload={question,context,history};
      const body=JSON.stringify(payload);
      if(privateSource(question)||privateSource(body)||new TextEncoder().encode(body).length>384*1024)
        throw Error("内容可能含敏感信息或过长，已保留在本机。");
      return (await assistantProvider(payload)).text;
    },
    camera,world,scene,addModel,addPart,findSpace,withSpec,portKey,joinPins,circuitGraph,
    planFromQuestion,planFromCanvas,planOnCanvas,planWiring,planDevices,followCanvasPins,
    target:()=>target.value,wireSignature:hwSignature,powerSources,dividerNode,espInputAudit,analogPad,classicAdc,classicGpio,oledSetting,askAssistant,askRoutes,askTerminals,
    definePins(part,labels){
      if(parts.get(part.id)!==part||part.model.kind!=="pending"||part.model.contacts.length||!validTerminals(labels))return false;
      const order=[...parts.keys()];
      fitTerminals(part,labels);
      for(const id of order){const p=parts.get(id);parts.delete(id);parts.set(id,p)}
      refresh();fitView();return true
    },
    lessonWiring:()=>chipLab?.active()?chipLab.wiringPlan():null,
    registerRouting:service=>{wireCoach=service},
    running:()=>[...firmware.values()].some(c=>c.running),
    driverPlans:()=>{
      const keys=new Set([...parts.values()].map(p=>p.model.key));
      const plans=[];
      if(keys.has("a4988"))plans.push(stepperCircuit());
      if(keys.has("pca9685"))plans.push(peripheralExamples.pca9685());
      if(keys.has("drv8833"))plans.push(createCircuit("clock","tt"));
      if(keys.has("tb6612"))plans.push(presets.car);
      if(keys.has("relay1"))plans.push(peripheralExamples.relay());
      if(keys.has("max3485"))plans.push(peripheralExamples.rs485());
      if(keys.has("mcp2515"))plans.push(peripheralExamples.mcp2515());
      return plans
    },
    assistantEditorContext,localPlanReply,appendAssistantMessage,toggleAssistant,openProgram,
    readHardwareCode,hwChecks,checkPresetWiring,renderRemoteControls,inspectFront,
    assistant:()=>assistantPlan,savePlan:p=>{assistantPlan=p},owner:()=>owner,
    current:()=>{const c=firmware.get(target.value);return c?.running&&c.source===editor.value&&c.ide===ide.value},
    preset:()=>presets[projectType],online:()=>!!assistantProvider,
    active:()=>!!activeStage,strokes:()=>ink,readInk,
    draw:lines=>{ink=readInk(lines);root.dispatchEvent(new Event("studio-ink"));markChange()},
    report:()=>checkPresetWiring(presets[projectType])
  })).catch(e=>{console.error("工作台扩展未加载",e);note("多端与识别工具未加载，请刷新页面。")});
  if(hosted)window.attachBenchGuide?.({
    root,query,serialize,owner:()=>owner,monitorSnapshot,toggleAssistant,
    fresh:!pendingFile,preset:presets[projectType],
    check:()=>checkPresetWiring(presets[projectType]),
    current:()=>{const c=firmware.get(target.value);return c?.running&&c.source===editor.value&&c.ide===ide.value},
    isolate:i=>{wires.splice(i,1);refresh();},
    setReview:notes=>{teamNotes=notes;markChange()}
  });
})();
