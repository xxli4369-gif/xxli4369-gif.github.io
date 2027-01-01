  const $=key=>find("[data-"+key+"]");
  const query=hosted?new URLSearchParams(location.search):new URLSearchParams();
  const vault=hosted?window.studioVault:null;
  let owner=vault?.init.user||null,authPending=false;
  let serverRevision=vault?.init.revision||0,saving=null,changeNo=0;
  const fileMode=hosted&&window.Academy?.pages;
  let teamNotes=[],ink=[];
  // This notebook travels with the project. Never include assistant transcripts or source here.
  let experiment,labId=query.get("practice")||query.get("lab")||undefined;
  function readExperiment(value){
    if(value==null)return;
    const str=(s,n)=>typeof s==="string"&&s.length<=n;
    const level=n=>Number.isInteger(n)&&n>=0&&n<=5;
    const round=n=>Number.isSafeInteger(n)&&n>=1&&n<=1000000;
    if(value.version!==1||!str(value.id,80)||!/^[a-z0-9-]{5,80}$/i.test(value.id)||
      !["guide","solo","create","qa","diagnose"].includes(value.mode)||!round(value.round)||!level(value.level)||
      !str(value.prediction,500)||!str(value.reflection,1000)||!str(value.topic,300)||
      !Array.isArray(value.events)||value.events.length>60||
      !value.events.every(e=>round(e?.round)&&e.round<=value.round&&Number.isSafeInteger(e.at)&&e.at>=0&&e.at<8640000000000000&&
        str(e.kind,24)&&str(e.text,720)&&level(e.level)))throw Error("实验记录格式无效，请核对项目文件。");
    const {version,id,mode,round:n,level:l,prediction,reflection,topic,events}=value;
    const test=value.test;
    if(test!=null&&(!str(test.field,200)||!["=","<","≤",">","≥","包含"].includes(test.op)||!str(test.value,80)))
      throw Error("实验目标格式无效。");
    return {version,id,mode,round:n,level:l,prediction,reflection,topic,
      test:test?{field:test.field,op:test.op,value:test.value}:undefined,
      assisted:value.assisted===true,
      events:events.map(({round,at,kind,text,level})=>({round,at,kind,text,level}))};
  }
  function saveExperiment(value){
    experiment=readExperiment(value);
    // Notebook entries do not consume the circuit's undo stack.
    if(!editing)return;
    changes[revision]=JSON.stringify(serialize());
    scheduleSave();
  }
  // Pen strokes use circuit coordinates, so zoom, pan, save and undo all agree.
  function readInk(data){
    if(!Array.isArray(data))return [];
    let left=15000;
    return data.slice(0,160).filter(s=>Array.isArray(s?.points)&&s.points.length>0&&s.points.length<=500&&
      (left-=s.points.length)>=0&&s.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&Math.abs(v)<1e6)))
      .map(s=>({color:["blue","red","green"].includes(s.color)?s.color:"blue",points:s.points}));
  }
  const box=find(".files-panel:not(.composer,.inspector-report)");
  const projectKey=vault?.key||(()=>Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,10));
  let currentKey=projectKey(),pendingFile=null,editing=false,saveTimer,dirty=false,revision=-1,changes=[];
  const icons={
    arrow:"M4 12h16m-6-6 6 6-6 6",plus:"M5 12h14M12 5v14",left:"m14 6-6 6 6 6",right:"m10 6 6 6-6 6",
    folder:"M3 7h18v12H3zM3 7V4h7l3 3",close:"m6 6 12 12M18 6 6 18",upload:"M5 15v5h14v-5M12 15V3m-5 5 5-5 5 5",
    share:"M9 5H4v14h15v-5M11 13 21 3m-8 0h8v8",copy:"M8 8h12v13H8zM4 15V3h11",
    undo:"M3 10h12a6 6 0 0 1 0 12h-4M9 4l-6 6 6 6",redo:"M21 10H9a6 6 0 0 0 0 12h4m2-18 6 6-6 6",
    cut:"M8.4 8.4 20 20M8.4 15.6 20 4M9 6a3 3 0 1 1-6 0 3 3 0 0 1 6 0M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
    fit:"M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5",trash:"M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7"
  };
  function addIcon(el,name) {
    const ns="http://www.w3.org/2000/svg",icon=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");
    icon.setAttribute("viewBox","0 0 24 24");icon.setAttribute("aria-hidden","true");icon.setAttribute("class","symbol");
    path.setAttribute("d",icons[name]);icon.append(path);el.prepend(icon);
  }
  function setupComposer() {
    const dialog=find(".composer"),list=$("rules");
    const readRules=()=>[...list.children].map(row=>{
      const [input,condition,output]=[...row.querySelectorAll("select")].map(t=>t.value);
      return {input,output,condition,threshold:row.querySelector("input").valueAsNumber};
    });
    const update=()=>{
      $("more-rule").disabled=list.children.length>=4;
      for(const [i,row] of [...list.children].entries()) {
        row.querySelector("strong").textContent="联动 "+(i+1);
        row.querySelector("button").disabled=list.children.length===1;
      }
      try {validateRules(readRules());$("rule-note").textContent="相同输入共享接线，可自动生成最多 4 路。";$("apply-rules").disabled=false;}
      catch(e){$("rule-note").textContent=e.message;$("apply-rules").disabled=true;}
    };
    function addRule({input,output,condition="follow",threshold}){
      const row=node("section"),header=node("header");
      const remove=button("移除",()=>{row.remove();update();});
      header.append(node("strong"),remove);row.append(header);
      function addSelect(title,source,value) {
        const label=node("label",title),sel=node("select");
        for(const [key,[text]] of Object.entries(source))sel.add(new Option(text,key));
        sel.value=value;label.append(sel);row.append(label);return sel;
      }
      const from=addSelect("输入",inputs,input);
      const mode=addSelect("条件",{follow:["跟随输入"],above:["达到阈值"],below:["低于阈值"]},condition);
      addSelect("输出",outputs,output);
      const hint=node("label"),field=node("input");
      field.type="number";field.min=0;field.step=1;
      const range=()=>{
        const max=inputs[from.value][3];field.max=max;
        field.value=Math.ceil(max/2);
        hint.textContent="阈值 0–"+max+" · 满足条件时输出最大值，否则输出零";
        hint.append(field);
      };
      range();if(threshold!==undefined)field.value=threshold;
      hint.hidden=mode.value==="follow";
      from.onchange=range;mode.onchange=()=>{hint.hidden=mode.value==="follow";if(hint.hidden)range();};
      row.append(hint);list.append(row);row.oninput=row.onchange=update;update();
    }
    const open=()=>{
      if (box.open)box.close();
      list.replaceChildren();
      const preset=presets[projectType];
      const first={input:$("in")?.value||preset.input||"pot10k",output:$("out")?.value||preset.output||"servo"};
      for (const rule of preset.rules||[first,{input:"pir",output:"white-led"}])addRule(rule);
      dialog.showModal();
    };
    $("recompose").onclick=open;
    $("cancel-rules").onclick=()=>dialog.close();
    $("more-rule").onclick=()=>{addRule({input:"dht11",output:"ps1240",condition:"above",threshold:30});$("apply-rules").scrollIntoView({block:"nearest"});};
    $("apply-rules").onclick=()=>{
      const rules=readRules();validateRules(rules);
      location.href="/create?rules="+encodeURIComponent(JSON.stringify(rules));
    };
  }

  function syncCodeScroll(){
    $("lines").scrollTop=editor.scrollTop;
    $("highlight").scrollTop=editor.scrollTop;
    $("highlight").scrollLeft=editor.scrollLeft;
  }
  let highlighted=null,highlightLanguage=null;
  function drawCode(){
    const code=editor.value;
    if(code!==highlighted||highlightLanguage!==ide.value){
      highlightLanguage=ide.value;
      highlighted=code;
      $("lines").textContent=Array.from({length:code.split("\n").length},(_,i)=>i+1).join("\n");
      const paint=$("highlight");
      paint.hidden=code.length>40000||!["arduino","platformio"].includes(ide.value);
      const tokens=/\/\/[^\n]*|\/\*[\s\S]*?\*\/|#(?:define|include)\b|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\b(?:if|else|return|for|while|int|const|float|long|uint\d+_t|bool|void|Servo|DHT|unsigned)\b|\b(?:0x[\dA-Fa-f]+|\d+(?:\.\d+)?|HIGH|LOW|true|false|INPUT|INPUT_PULLUP|OUTPUT)\b|\b[a-zA-Z_]\w*(?=\s*\()/g;
      let start=0;const spans=document.createDocumentFragment();
      if(!paint.hidden)for(const match of code.matchAll(tokens)){
        const token=match[0];
        const kind=token.startsWith("/")?"comment":/^["']/.test(token)?"string":/^(?:\d|HIGH|LOW|true|false|INPUT|OUTPUT)/.test(token)?"number":/^\s*\(/.test(code.slice(match.index+token.length,match.index+token.length+8))?"function":"keyword";
        spans.append(code.slice(start,match.index),node("span",token,"token-"+kind));start=match.index+token.length;
      }
      spans.append(code.slice(start)+"\n");paint.replaceChildren(spans);syncCodeScroll();
    }
    const blank=!target.value;
    find(".no-board").hidden=!blank || projectType==="signals";
    if (hosted) {
      $("programming").hidden=blank;
      $("start").hidden=blank;
      if(blank&&projectType!=="signals") $("program-title").textContent="程序和烧录";
    }
  }
  let spiceSettings={};
  function serialize(){
    if(activeDraft) drafts.set(activeDraft,editor.value);
    const list=[...parts.values()].map(p=>({
      id:p.id,key:p.model.key,terminals:p.model.terminalNames,spec:p.model.spec,x:Math.round(p.x),y:Math.round(p.y),level:p.model.key==="button6"?0:p.level,
      hardwareNote:p.hardwareNote||undefined,calibration:p.calibration,measuredAddress:p.measuredAddress,params:p.params,pressed:p.model.encoder?!!p.pressed:undefined,
      generator:p.generator?{shape:p.generator.shape,frequency:p.generator.frequency}:undefined,
      points:p.model.custom?p.model.contacts.map(([n])=>{const pin=pins.get(portKey(p.id,n));return [pin.x,pin.y];}):undefined
    }));
    const spice=Object.fromEntries(Object.entries(spiceSettings).filter(([k])=>parts.has(k)||k==="panel"));
    return {version:1,nextId,spice:Object.keys(spice).length?spice:undefined,exercise:chipLab?.u.id,courseValue:chipLab?.v,ink:ink.length?ink:undefined,review:teamNotes.length?teamNotes:undefined,name:$("title").value.trim()||"未命名项目",type:projectType,example:presets[projectType].example,input:presets[projectType].input,output:presets[projectType].output,rules:presets[projectType].rules,
      stage:stageSettings,experiment,labId,stimulus:chipLab?.getStimulus(),trial:chipLab?.trial||undefined,courseMode:chipLab?.mode,
      parts:list,wires:wires.map(pair=>pair.map(p=>p.key)),
      assistantFile:lastAssistantCode?.project===currentKey?lastAssistantCode:undefined,
      custom:[...new Set(list.map(p=>p.key))].filter(k=>k.startsWith("custom-")).map(k=>{
        const m=models.get(k);
        return m.pcb?{key:m.key,name:m.name,ratio:m.ratio,pcb:m.pcb}:m;
      }),
      target:target.value,ide:ide.value,drafts:[...drafts].filter(([key])=>parts.has(key.split(":")[0])),
      preferences:[...selectedEnvironment].filter(([key])=>parts.has(key)),
      values:Object.fromEntries(["weather-temperature","weather-humidity","weather-address","mic-level","car-surface"].map(k=>[k,$(k).value]))};
  }
  function checked(data){
    const check=condition=>{if(!condition)throw new Error("项目格式或器件数据不正确");};
    const str=(v,max=120)=>typeof v==="string" && v.length<=max;
    check(data?.version===1&&Object.hasOwn(presets,data.type)&&str(data.type,20)&&str(data.name,50));
    check(Array.isArray(data.parts)&&data.parts.length<=250&&Array.isArray(data.wires)&&data.wires.length<=3000);
    check(Array.isArray(data.custom)&&data.custom.length<=250);
    readExperiment(data.experiment);
    check(data.labId==null||str(data.labId,100));
    check(data.stimulus==null||Number.isFinite(data.stimulus));
    const extras=new Map();
    for(const m of data.custom){
      check(str(m.key)&&/^custom-\d+$/.test(m.key)&&str(m.name,60)&&Number.isFinite(m.ratio)&&m.ratio>0&&m.ratio<10000);
      if(m.pcb){extras.set(m.key,window.XCBoard.model(m.pcb,m.key));continue;}
      if(m.card!==true)check(str(m.src,12000000)&&/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z\d+/]+=*$/.test(m.src));
      check(Array.isArray(m.contacts)&&m.contacts.length<=24);
      const contacts=m.contacts.map(row=>{check(Array.isArray(row)&&str(row[0])&&row[0]);return [row[0],null,null];});
      check(new Set(contacts.map(row=>row[0])).size===contacts.length);
      const behavior=m.behavior||"";
      check(["","digital","analog","pwm"].includes(behavior)&&(!behavior||contacts.length>=3));
      if(m.card===true){
        const labels=contacts.map(([n])=>n);
        check(labels.every(n=>n.length<=24&&!n.includes(":")));
        extras.set(m.key,terminalModel(m.key,m.name,labels,behavior));continue;
      }
      const width=Math.min(210,180*m.ratio);
      extras.set(m.key,{key:m.key,name:m.name,src:m.src,category:"自定义",custom:!!contacts.length,contacts,width,ratio:m.ratio,height:width/m.ratio,behavior,interactive:!!behavior});
    }
    const ids=new Set(),ports=new Set();
    let pinCount=0;
    for (const item of data.parts){
      let m=extras.get(item.key)||(!String(item.key).startsWith("custom-")&&models.get(item.key));
      check(m&&str(item.id)&&/^part-[1-9]\d{0,8}$/.test(item.id)&&!ids.has(item.id));
      if(item.terminals!==undefined){check(m.extended&&validTerminals(item.terminals));m=specified(m,item.terminals);}
      ids.add(item.id);
      if(item.spec!==undefined)check(m.specs?.includes(item.spec));
      if(item.params!==undefined)check(checkParameters(m,item.params));
      if(item.calibration!==undefined)check(adcEligible(m)&&validCalibration(item.calibration));
      if(item.measuredAddress!==undefined)check(i2cPins({model:m})&&Number.isInteger(item.measuredAddress)&&item.measuredAddress>=8&&item.measuredAddress<=119);
      check([item.x,item.y].every(x=>Number.isFinite(x)&&Math.abs(x)<1e6));
      if (item.level!==undefined) check(Number.isFinite(item.level)&&item.level>=0&&item.level<=100);
      if (item.generator) check(Object.hasOwn(waveNames,item.generator.shape)&&Number.isFinite(item.generator.frequency)&&item.generator.frequency>=20&&item.generator.frequency<=40000);
      if (m.custom) check(Array.isArray(item.points)&&item.points.length===m.contacts.length);
      pinCount+=m.contacts.length;check(pinCount<20000);
      m.contacts.forEach(([name],i)=>{
        const pt=m.custom?item.points[i]:null;
        if (m.custom) check(Array.isArray(pt)&&pt.length===2&&(pt.every(n=>n===null)||pt.every(n=>Number.isFinite(n)&&n>=0&&n<=100)));
        if ((!pt||pt[0]!==null)&&name!=="NC") ports.add(portKey(item.id,name));
      });
    }
    for (const pair of data.wires) check(Array.isArray(pair)&&pair.length===2&&pair.every(k=>ports.has(k))&&pair[0]!==pair[1]);
    for(const list of [data.drafts,data.preferences]) check(Array.isArray(list)&&list.length<=4000&&list.every(p=>Array.isArray(p)&&str(p[0])&&str(p[1],300000)));
    check(str(data.target)&&str(data.ide)&&typeof data.values==="object"&&data.values);
    if (data.input||data.output) check(str(data.input)&&str(data.output)&&Object.hasOwn(inputs,data.input)&&Object.hasOwn(outputs,data.output));
    if (data.rules) validateRules(data.rules);
    return extras;
  }
  function restore(data){
    const extras=checked(data);
    experiment=readExperiment(data.experiment);
    labId=data.labId||undefined;
    teamNotes=window.Academy?.review(data.review)||[];
    ink=readInk(data.ink);root.dispatchEvent(new Event("studio-ink"));
    stageSettings=data.stage&&typeof data.stage==="object"?data.stage:undefined;
    editing=false;
    for(const config of firmware.values()) stopFirmware(config);
    firmware.clear();clearTimeout(irTimer);lastIR=null;playSounds(new Map());
    parts.clear();pins.clear();counts.clear();wires.length=0;$("devices").replaceChildren();
    firstPin=pinPlacement=activeDraft=null;nextId=1;
    for (const [key,m] of extras) models.set(key,m);
    projectType=data.type;
    if(projectType==="create"&&!data.exercise&&!chipLab)presets.create=projectPresets().create;
    selectCourse(data.exercise,data.courseValue,data.trial,data.courseMode!=="circuit");
    chipLab?.setStimulus(data.stimulus);
    if(projectType==="create"&&Object.hasOwn(peripheralExamples,data.example))presets.create=peripheralExamples[data.example]();
    if (projectType==="create"&&data.input) presets.create=createCircuit(data.input,data.output);
    if (projectType==="create"&&data.rules) presets.create=combineCircuits(data.rules);
    drafts.clear();selectedEnvironment.clear();
    for(const [id,code] of data.drafts) drafts.set(id,code);
    for(const [id,env] of data.preferences) selectedEnvironment.set(id,env);
    let high=0;
    for(const item of data.parts){
      nextId=Number(item.id.slice(5)); high=Math.max(high,nextId);
      const p=addPart(specified(withSpec(models.get(item.key),item.spec),item.terminals),{x:item.x,y:item.y});
      if(item.params)for(const key of Object.keys(p.params))p.params[key]=item.params[key];
      if(p.model.encoder)p.pressed=item.pressed===true;
      if(item.calibration)p.calibration=[...item.calibration];
      if(item.measuredAddress!=null)p.measuredAddress=item.measuredAddress;
      if(typeof item.hardwareNote==="string")p.hardwareNote=item.hardwareNote.slice(0,110);
      if(p.level!==undefined&&item.level!==undefined&&item.key!=="button6")p.level=item.level;
      if(p.generator && item.generator) {p.generator.shape=item.generator.shape;p.generator.frequency=item.generator.frequency;}
      if (p.model.custom) p.model.contacts.forEach(([name],i)=>{
        const pin=pins.get(portKey(p.id,name));[pin.x,pin.y]=item.points[i];placePin(pin);
      });
    }
    nextId=Math.max(high+1,Number.isSafeInteger(data.nextId)&&data.nextId<=99999999?data.nextId:1);
    const preset=presets[projectType];
    preset.slots=new Map(preset.devices.map(([k,x,y,slot],i)=>[slot||k,parts.get("part-"+(i+1))]));
    for(const pair of data.wires)wires.push(pair.map(key=>pins.get(key)));
    spiceSettings={};
    for(const [key,row] of Object.entries(data.spice||{})){
      if((parts.has(key)||key==="panel")&&row&&typeof row==="object"){
        spiceSettings[key]=Object.fromEntries(Object.entries(row).filter(([k,v])=>/^[a-zA-Z][a-zA-Z0-9]{0,17}$/.test(k)&&
          (typeof v==="boolean"||Number.isFinite(v)||typeof v==="string"&&v.length<150)).slice(0,104));
      }
    }
    chipLab?.restoreInputs();
    for(const key of ["weather-temperature","weather-humidity","weather-address","mic-level","car-surface"]) {
      if (typeof data.values[key]==="string") $(key).value=data.values[key];
    }
    $("title").value=data.name;
    selectedEnvironment.set(data.target,data.ide);
    target.replaceChildren(new Option("",data.target));
    editor.value="";
    assistantBackups.clear();lastAssistantCode=validatedProgram(data.assistantFile);
    setCategories();renderLibrary();refresh();fitView();
    editing=true;updateCanvas();log("已恢复接线和程序，运行前请重新烧录。");
  }
  function updateCanvas(){
    find(".empty-canvas").hidden=parts.size!==0;
    $("undo").disabled=revision<1;$("redo").disabled=revision>=changes.length-1;
    $("project-name").textContent=$("title").value.trim()||"未命名项目";
    if (hosted) document.title=$("project-name").textContent+" · 芯创工坊";
  }
  function markChange(){
    if(!editing)return;
    const doc=JSON.stringify(serialize());
    if(changes[revision]!==doc) {
      root.dispatchEvent(new Event("spice-change"));
      changes.splice(revision+1);changes.push(doc);
      while (changes.length>35 || (changes.length>2&&changes.reduce((s,v)=>s+v.length,0)>14000000))changes.shift();
      revision=changes.length-1;
      scheduleSave();
    }
    updateCanvas();
  }
  function travel(delta){
    if (!changes[revision+delta]) return;
    const prior=JSON.parse(changes[revision+=delta]);
    if(prior.experiment?.id===experiment?.id||!prior.experiment)prior.experiment=experiment;
    restore(prior);
    changes[revision]=JSON.stringify(serialize());
    scheduleSave();
  }
  // Pages has no account storage. Keep project data in the tab, never in the URL
  // or history state. Separate visits to the same blank canvas start independently.
  let tabDraft=null;
  function setupTabDraft(){
    if(!fileMode||owner||["trainer","cloud"].some(k=>query.has(k)))return;
    const prefix="xc.bench.tab.v1.";
    const status=$("file-status"),indicator=$("save-status"),control=$("tab-draft");
    const setStatus=(short,message)=>{indicator.textContent=short;status.textContent=message};
    const prior=history.state?.xcTab;
    const id=typeof prior==="string"&&/^[a-z0-9-]{8,80}$/i.test(prior)?prior:projectKey();
    const key=prefix+id,route=location.pathname+location.search;
    let timer,scheduled=false,enabled=!history.state?.xcTabDisabled;
    const off="本页暂存已关闭，离开前请导出项目。";
    const regular="仅在此标签页保留最近 3 个编辑页的草稿。关闭前请导出 JSON 文件。";
    function failed(){
      setStatus("草稿未保存","临时存储不可用或空间不足。请立即导出项目，刷新可能丢失更改。");
      note("草稿未暂存，请通过「项目」导出备份。");
    }
    function flush(){
      clearTimeout(timer);
      if(!scheduled||!enabled||!editing)return;
      scheduled=false;
      try{
        const doc=changes[revision];
        if(!doc)throw Error();
        // Drop only the oldest workbench entries. Do not touch course records.
        const others=Object.keys(sessionStorage).filter(k=>k.startsWith(prefix)&&k!==key)
          .map(k=>[k,Number(sessionStorage.getItem(k).split("\n",1)[0])||0]).sort((a,b)=>b[1]-a[1]);
        for(const [k] of others.slice(2))sessionStorage.removeItem(k);
        sessionStorage.setItem(key,Date.now()+"\n"+route+"\n"+doc);
        setStatus("本页暂存",regular);
      }catch{
        // An older snapshot must not silently replace a newer, oversized edit.
        try{sessionStorage.removeItem(key)}catch{}
        failed();
      }
    }
    function schedule(){
      if(!enabled)return;
      scheduled=true;clearTimeout(timer);timer=setTimeout(flush,240);
    }
    try{
      history.replaceState({...history.state,xcTab:id},"");
      const raw=enabled&&sessionStorage.getItem(key);
      if(raw&&!pendingFile){
        const [,url,snapshot]=raw.split("\n");
        if(url===route){
          const data=JSON.parse(snapshot);
          checked(data);pendingFile=data;
        }
      }
    }catch{
      try{sessionStorage.removeItem(key)}catch{}
      failed();return;
    }
    control.hidden=false;
    const toggle=control.querySelector("input");
    toggle.checked=enabled;
    toggle.onchange=()=>{
      enabled=toggle.checked;
      try{history.replaceState({...history.state,xcTabDisabled:!enabled},"")}catch{failed()}
      if(enabled){schedule();flush();return}
      scheduled=false;clearTimeout(timer);
      try{sessionStorage.removeItem(key);setStatus("暂存已关闭",off)}
      catch{failed()}
    };
    addEventListener("pagehide",flush);
    document.addEventListener("visibilitychange",()=>{if(document.hidden)flush()});
    const recovered=!!pendingFile&&!query.has("handoff");
    if(enabled)status.textContent=regular;
    else setStatus("暂存已关闭",off);
    tabDraft={schedule,flush,recovered,get enabled(){return enabled}};
  }
  function scheduleSave(){
    if (!hosted) return;
    changeNo++;dirty=true;root.dispatchEvent(new Event("studio-edit"));
    if(!owner){
      $("save-status").textContent=fileMode?(tabDraft?.enabled!==false?"未导出":"暂存已关闭"):"未登录 · 未保存";
      tabDraft?.schedule();return;
    }
    $("save-status").textContent="保存中";
    clearTimeout(saveTimer);saveTimer=setTimeout(saveProject,400);
  }
  function saved(message){
    dirty=false;
    $("save-status").textContent="已同步";
    $("file-status").textContent=message;
    history.replaceState(null,"","/create?cloud="+encodeURIComponent(currentKey)+(window.Academy?.lookup(query.get("lab"))?"&lab="+query.get("lab"):""));
    if(box.open)showRecent();
    return true;
  }
  function saveFailed(message){
    dirty=true;
    $("save-status").textContent="保存失败";
    $("file-status").textContent=message;
    note(message);
    return false;
  }
  function saveProject(){
    clearTimeout(saveTimer);
    if(!editing||!hosted)return false;
    if(fileMode){$("export").click();return true}
    if(!owner){loginToSave();return false}
    if(saving)return saving;
    if(owner){
      dirty=true;
      $("save-status").textContent="同步中";
      saving=Promise.resolve().then(async()=>{
        // One write at a time. An edit made during a write is included in the next revision.
        do{
          const serial=changeNo,doc=serialize();
          checked(doc);
          const result=await vault.write(owner.id,currentKey,serverRevision,doc);
          serverRevision=result.revision;
          if(serial===changeNo)return saved("已保存至账号 "+(owner.name||owner.contact||"账号")+"。");
          clearTimeout(saveTimer);
        }while(dirty);
      }).catch(e=>saveFailed(e.name==="Error"?e.message:"同步失败，请检查网络或导出项目备份。"))
        .finally(()=>saving=null);
      return saving;
    }
  }
  function accountUI(){
    if(fileMode){
      $("save").hidden=true;$("storage-label").textContent="本机项目文件";
      $("file-status").textContent="按 Ctrl / ⌘ + S 导出 JSON 文件，稍后可导入继续。";
      $("manage-space").href="/projects";$("manage-space").textContent="我的项目";
      $("save-status").textContent="文件模式";return;
    }
    $("save").textContent=owner?"保存到账号":"登录并保存";
    $("storage-label").textContent=owner?"账号项目 · "+(owner.name||owner.contact||"账号"):"登录后查看历史项目";
    $("file-status").textContent=owner?"自动保存至 "+(owner.name||owner.contact||"账号"):"访客项目未保存，关闭前请登录保存或导出文件。";
    $("manage-space").textContent=owner?"查看我的项目":"登录 / 注册";
    $("manage-space").href="/projects";
  }
  function loginToSave(){
    const popup=find(".save-login");
    if(popup.open)return;
    authPending=true;
    popup.querySelector("iframe").src="/login";
    popup.showModal();
  }
  async function showRecent(){
    if(fileMode)return;
    const area=$("recents");area.replaceChildren();
    if(!owner)return;
    try{
      const files=await vault.list(owner.id);
      area.replaceChildren();
      for(const file of files){
        const row=node("div"),link=node("a",file.name);
        link.href="/create?cloud="+encodeURIComponent(file.id);
        link.append(node("small",file.parts+" 个器件 · "+file.wires+" 条导线 · "+new Date(file.updated).toLocaleString("zh-CN")));
        const del=button("删除",async()=>{
          if(!confirm("删除"+(owner?"账号":"本机")+"项目「"+file.name+"」？"))return;
          try{
            if(owner){
              if(saving||dirty){$("file-status").textContent="请等待当前项目同步完成。";return}
              await vault.remove(owner.id,file.id,file.revision);
            }
            if(file.id===currentKey){currentKey=projectKey();serverRevision=0;dirty=false;clearTimeout(saveTimer);$("save-status").textContent="未保存";history.replaceState(null,"","/create");}
            showRecent();
          }catch(e){$("file-status").textContent=e.message;}
        });
        row.append(link,del);area.append(row);
      }
      if(!files.length)area.append(node("p","还没有项目。编辑接线或程序后，工作台会自动保存。"));
    }catch(e){area.append(node("p","无法读取项目。"+e.message));}
  }
  function download(text,file,type="text/plain"){
    const link=node("a");link.href=URL.createObjectURL(new Blob([text],{type}));link.download=file;link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),2000);
  }
  function manage(){
    if(dirty&&owner)saveProject();
    $("code-download").disabled=!target.value;
    showRecent();box.showModal();
  }
  function setupStudio(){
    for (const el of root.querySelectorAll("[data-icon]")) addIcon(el,el.dataset.icon);
    if (hosted) {
      setupComposer();
      const example=query.get("example");
      if(projectType==="create"&&Object.hasOwn(peripheralExamples,example))presets.create=peripheralExamples[example]();
      if (projectType==="create" && query.has("rules")) {
        try {presets.create=combineCircuits(JSON.parse(query.get("rules")));}
        catch { note("联动参数无效，请重新选择。"); }
      }
      if (projectType==="create" && Object.hasOwn(inputs,query.get("in")) && Object.hasOwn(outputs,query.get("out"))) {
        presets.create=createCircuit(query.get("in"),query.get("out"));
      }
      if(query.has("handoff")&&!query.has("cloud")){
        try{const data=Academy.receive();checked(data);pendingFile=data}
        catch{alert("未能打开项目，请在「项目」菜单重新导入有效的 JSON 文件。")}
        history.replaceState(null,"","/create");
      }
      if(query.has("project")){location.replace("/projects");return;}
      if(query.has("cloud")){
        if(!owner||!vault.init.doc){location.replace("/projects?missing=1");return;}
        try{checked(vault.init.doc);currentKey=query.get("cloud");pendingFile=vault.init.doc}
        catch{location.replace("/projects?missing=1");return}
      }
      $("files").onclick=manage;
      accountUI();
      setupTabDraft();
      const loginDialog=find(".save-login");
      $("dismiss-login").onclick=()=>loginDialog.close();
      loginDialog.onclose=()=>{authPending=false;loginDialog.querySelector("iframe").removeAttribute("src")};
      $("manage-space").onclick=e=>{if(!owner&&!fileMode){e.preventDefault();loginToSave()}};
      addEventListener("message",async event=>{
        if(!authPending||event.origin!==location.origin||event.source!==loginDialog.querySelector("iframe").contentWindow)return;
        if(event.data?.type==="studio-cancel"){loginDialog.close();return}
        if(event.data?.type!=="studio-auth")return;
        const result=await vault.request("/api/account");
        if(!result.user)return;
        owner=result.user;loginDialog.close();accountUI();await saveProject();
      });
      vault?.watch(()=>owner?.id,()=>{
        if(authPending)return;
        if(!owner){vault.request("/api/account").then(r=>{owner=r.user;accountUI();if(box.open)showRecent()});return}
        editing=false;dirty=false;clearTimeout(saveTimer);root.hidden=true;location.replace("/projects");
      });
      $("dismiss").onclick=()=>box.close();
      box.onclick=e=>{if(e.target===box && (e.clientX<box.getBoundingClientRect().left||e.clientX>box.getBoundingClientRect().right||e.clientY<box.getBoundingClientRect().top||e.clientY>box.getBoundingClientRect().bottom))box.close();};
      $("save").onclick=saveProject;
      $("import").onclick=()=>$("load").click();
      $("load").onchange=async()=>{
        const file=$("load").files[0];$("load").value="";if(!file)return;
        try {
          if (file.size>32*1024*1024) throw new Error("过大");
          const data=JSON.parse(await file.text());checked(data);
          const key=projectKey();
          if(!owner){currentKey=key;restore(data);changes=[JSON.stringify(data)];revision=0;scheduleSave();box.close();return;}
          await vault.write(owner.id,key,0,data);
          location.href="/create?cloud="+key;
        } catch {alert("导入失败，请检查项目 JSON、文件大小和浏览器存储空间。");}
        $("load").value="";
      };
      $("export").onclick=()=>{
        const data=serialize();download(JSON.stringify(data,null,2),data.name+".json","application/json");
        if(fileMode){tabDraft?.flush();dirty=false;$("save-status").textContent="已导出"}
      };
      $("code-download").onclick=()=>download(editor.value,environments[ide.value].file.split("/").at(-1));
      $("bom").onclick=()=>{
        const counts=new Map();
        for (const p of parts.values())counts.set(p.model.name,(counts.get(p.model.name)||0)+1);
        const csv=s=>'"'+s.replace(/^([=+@\-\t\r])/,"'$1").replaceAll('"','""')+'"';
        download("\ufeff器件,数量\r\n"+[...counts].map(([name,n])=>csv(name)+","+n).join("\r\n")+"\r\n导线,"+wires.length,serialize().name+"-清单.csv","text/csv");
      };
      addEventListener("pagehide",()=>{if(dirty&&owner&&!saving)saveProject()});
      addEventListener("beforeunload",e=>{
        if(!dirty)return;
        if(owner){if(!saving)saveProject();}
        else return;
        e.preventDefault();e.returnValue=true;
      });
      addEventListener("pageshow",e=>{if(e.persisted&&owner)location.reload()});
      root.addEventListener("click",async e=>{
        const link=e.target.closest("a[href]");
        if(!link||!owner||!dirty||link.target||link.download||link.origin!==location.origin||e.ctrlKey||e.metaKey||e.shiftKey)return;
        e.preventDefault();
        if(await saveProject())location.assign(link.href);
      });
      $("project-name").onclick=manage;
    }
    $("title").value=presets[projectType].name;
    $("undo").onclick=()=>travel(-1);$("redo").onclick=()=>travel(1);
    $("check").onclick=()=>{
      const report=checkPresetWiring(presets[projectType]);
      $("check-message").textContent=report.text;
      $("check-list").replaceChildren(...[...(report.items||[]),...(report.connections||[])].map(entry=>node("li",entry)));
      find(".inspector-report").showModal();
    };
    $("close-check").onclick=()=>find(".inspector-report").close();
    $("copy-code").onclick=async()=>{
      try{await navigator.clipboard.writeText(editor.value);log("已复制程序。");}
      catch {editor.select();log(document.execCommand("copy")?"已复制程序。":"已选中代码，可手动复制。");}
    };
    setupWirePicker();
    $("show-scene").onclick=()=>root.removeAttribute("data-code-view");
    $("show-code").onclick=()=>root.setAttribute("data-code-view","");
    $("add-board").onclick=()=>{addModel(models.get("esp"));$("show-scene").click();fitView();};
    $("all-parts").onclick=()=>{$("library").open=true;};
    editor.onscroll=syncCodeScroll;
    new ResizeObserver(syncCodeScroll).observe(editor);
    root.addEventListener("input",e=>{if(e.target===editor||e.target===$("title")||e.target.matches("[data-level],.weather-settings input"))markChange();});
    root.addEventListener("change",e=>{if(e.target.matches(".program select,.program input"))markChange();});
    root.addEventListener("click",e=>{
      if(!e.target.closest(".part-library,[data-all-parts],.photo-inspect"))$("library").open=false;
      if(e.target.closest(".device .photo"))markChange();
    });
    root.addEventListener("keydown",e=>{
      if(activeStage&&find("#studio-monitor").hidden)return;
      if(e.key==="Escape"&&!box.open&&!find(".photo-inspect").open){
        $("library").open=false;firstPin=null;renderPins();
        if(!find("#studio-monitor").hidden)toggleMonitor(false);
      }
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="s"&&hosted){e.preventDefault();saveProject();}
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="z"&&!e.target.matches("input,textarea")){e.preventDefault();travel(e.shiftKey?1:-1);}
    });
  }
  function finishStudio(){
    if(pendingFile){restore(pendingFile);$("save-status").textContent=query.has("cloud")?"已同步":"已导入";}
    changes=[JSON.stringify(serialize())];revision=0;editing=true;updateCanvas();
    if(tabDraft?.recovered){
      $("save-status").textContent="已恢复草稿";
      note("已恢复本页接线和程序，运行前请重新烧录。");
    }else if(pendingFile)tabDraft?.schedule();
    if(!pendingFile&&projectType==="create"&&models.has(query.get("part"))){
      addModel(withSpec(models.get(query.get("part"))));fitView();markChange();
    }
    if(query.has("library")){
      const mode=query.get("library");
      if(mode==="leads")$("part-search").value="候选型号";
      else if(mode==="peripheral482"||mode==="specFront"||mode==="fronts"||mode==="recent"||mode==="new")$("appearance").value=mode;
      else if(mode==="demos")$("capability").value="demo";
      else if(mode==="interactive")$("capability").value="live";
      else if(mode==="cards"||mode==="photos")$("appearance").value=mode.slice(0,-1);
      else if(mode!=="all")$("part-search").value=mode.slice(0,80);
      $("library").open=true;renderLibrary();
    }
  }
