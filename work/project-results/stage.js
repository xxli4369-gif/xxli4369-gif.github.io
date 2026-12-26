import {logColumns,compareRun,fitRun,modes,settings,ranges,createWorld,pilot,advance,snapshot,route,posts,round} from "./stage-model.js";
import {prepare,worldData,createEnergy} from "./world-model.js";
import {drawMap,mapPoint} from "./stage-map.js";

const slots={rover:["左轮","右轮"],flight:["左前","右前","左后","右后"],arm:["肩关节","肘关节","底座"],tank:["泵流量"],bench:["转轮","升降台","指针","指示灯"]};
const params={rover:["speed","track","response","trim"],flight:["load","wind"],arm:["lag"],tank:["fill","drain"],bench:[]};
const titles={speed:"实测满速 (m/s)",track:"轮距 (m)",response:"响应时间 (s)",trim:"左右轮偏差 (%)",load:"相对载荷",fill:"注入速率 (%/s)",drain:"流失速率 (%/s)",lag:"关节响应 (s)",wind:"横风 (m/s)"};
const tips={
  rover:"差速模型。请按实测调整速度和响应，碰撞按圆形边界估算，未计打滑。",
  flight:"按电池端电压和桨速平方估算升力，预设采用简化自稳。可切换到自由搭建试验独立桨力。高度上限 3.2 m，仅作虚拟演示，无法验证实机飞控。",
  arm:"按角度驱动双连杆。关节有延迟，未计算负载、力矩和机械限位。",
  tank:"反馈开启时，液位送回第一个水位或土壤探头。注入、流失速率为常数。",
  bench:"选择转速、升降比例、指针角度与灯光亮度的来源。屏幕同步实际输出。"
};
function tag(name,cls,text){
  const el=document.createElement(name);if(cls)el.className=cls;if(text!=null)el.textContent=text;return el;
}
function button(text,fn,cls){const b=tag("button",cls,text);b.type="button";b.onclick=fn;return b;}
function select(title,options,value,change){
  const s=tag("select");s.setAttribute("aria-label",title);
  for(const [k,t] of options)s.add(new Option(t,k));s.value=value;s.onchange=()=>change(s.value);return s;
}
function field(label,el){const row=tag("label","stage-field");row.append(tag("span",null,label),el);return row;}
export function mountStage(A){
  const C=settings(A.settings);
  const has=t=>A.outputs.some(o=>o.type===t);
  const sensor=A.items.find(p=>["water","soil"].includes(p.model.key));
  const autoMode=has("rotor")?"flight":A.items.some(p=>p.model.key==="car-chassis")?"rover":
    has("joint")?"arm":has("load")&&sensor?"tank":"bench";
  const stale=C.mode==="rover"&&!A.items.some(p=>p.model.key==="car-chassis")||C.mode==="flight"&&!has("rotor");
  let mode=Object.hasOwn(modes,A.requested)?A.requested:stale?autoMode:C.mode||autoMode;
  let power,world,paused=false,cruise=false,closed=false,direction="stop",notice="",frame,view,loading=0,edit="",trace=[],tick=0,manualTimer;
  let stalled=0,calibratable=true;
  const measurements=new Map();
  let channels=[],current=[],nextDraw=0,nextPaint=0,previous=performance.now(),accum=0;
  const lifecycle=new AbortController(),listen=(t,event,fn)=>t.addEventListener(event,fn,{signal:lifecycle.signal});
  const stage=tag("section","sim-stage");stage.setAttribute("aria-label","演示空间");
  stage.innerHTML='<header><button data-stage-exit>‹　返回工作台</button><div class="stage-title"><strong></strong><span>演示空间</span></div><button data-stage-share>连接与遥控</button></header>'+
    '<div class="stage-layout"><section class="stage-world"><div class="stage-canvas"></div><div class="stage-float"><span data-stage-state></span><div class="stage-cameras"></div></div>'+
    '<div class="stage-guide"></div><div class="stage-stats"></div></section>'+
    '<aside><div data-stage-type></div><div class="stage-tabs"></div><div class="stage-scroll"><div data-stage-control></div><div data-stage-config hidden></div></div>'+
    '<div class="stage-status" role="status"></div><footer><button data-stage-reset>重置</button><button data-stage-pause class="primary">暂停演示</button></footer></aside></div>';
  const q=selector=>stage.querySelector(selector);
  const controls=q("[data-stage-control]"),preferences=q("[data-stage-config]"),canvasArea=q(".stage-canvas");
  q(".stage-title strong").textContent=A.title||"未命名项目";
  q(".stage-title span").textContent="预设试验台 · "+A.items.length+" 个项目器件";
  q("[data-stage-share]").before(button("装配编辑",()=>A.transition("world")));
  const inert=[...A.root.children].filter(n=>n.id!=="studio-monitor"&&!n.inert);
  inert.forEach(n=>{n.inert=true;n.dataset.stageInert="";});A.root.append(stage);A.root.dataset.stage="open";
  const save=()=>{C.mode=mode;A.save(structuredClone(C));};
  const vehicle=()=>mode==="rover"||mode==="flight";
  const usingFirmware=()=>A.running();
  const canDrive=()=>mode==="rover"&&(A.hasDrive());
  const flightPots=A.items.filter(p=>p.model.key==="pot10k");
  const quad=()=>mode==="flight"&&A.example==="quad"&&flightPots.length===3;
  const hasPad=()=>canDrive()||mode==="flight"&&(quad());

  function compatible(i){
    const types=mode==="bench"?[["wheel","step"],["load"],["joint"],["lamp"]][i]:
      {rover:["wheel"],flight:["rotor"],arm:["joint"],tank:["load"]}[mode];
    return A.outputs.filter(o=>types.includes(o.type));
  }
  function bindings(){
    const claimed=new Set();
    channels=slots[mode].map((_,i)=>{
      const found=compatible(i).find(o=>!claimed.has(o.id)&&(!C.bindings[mode]||C.bindings[mode][i]===o.id));
      if(found)claimed.add(found.id);
      return found;
    });
    power=null;
    if(["rover","flight"].includes(mode)&&channels.every(Boolean)){
      const doc=worldData({power:A.settings?.world?.power,items:[{kind:mode,id:"w1",inputs:channels.map(c=>c.id)}]});
      power=prepare(doc,A);power.energy=createEnergy(power);
    }
  }
  function command(d){
    if(d===direction)return;
    direction=d;
    if(mode==="rover"&&A.hasDrive())A.drive(d);
    if(quad()){
      for(const [i,positive,negative] of [[1,"forward","reverse"],[2,"right","left"]]){
        if(d==="stop")A.levels.delete(flightPots[i].id);
        else A.levels.set(flightPots[i].id,d===positive?82:d===negative?18:50);
      }
    }
  }
  function stop(force=false){
    clearTimeout(manualTimer);cruise=false;command("stop");
    if(force&&A.hasDrive())A.drive("stop");
  }
  function move(d,seconds=1.5){
    if(paused||!hasPad())return;
    cruise=false;notice="";clearTimeout(manualTimer);
    if(d==="stop"){stop(true);return;}
    direction="";command(d);
    if(seconds)manualTimer=setTimeout(()=>command("stop"),seconds*1000);
  }
  function reset(){
    stop(true);A.levels.clear();A.surface(null);accum=0;trace=[];tick=0;calibratable=true;stalled=0;
    world=createWorld(mode,sensor?.level??35);notice="";
    current=[0,0,0,0];edit="";bindings();activeStats();
    trace.push([0,world.x,world.z,world.h,world.yaw,0,world.level,...current,0,...world.a].map(round));
    tick=.1;
  }
  function sample(){
    return Array.from({length:4},(_,i)=>{
      const ch=channels[i],n=ch?.read();
      if(!Number.isFinite(n))return mode==="arm"?(world.a[i]??90):0;
      return n;
    });
  }
  function frameStep(dt){
    if(cruise){
      const d=pilot(world,C);
      if(d==="stop"||d==="done"){stop(true);notice=d==="done"?"已到达最后一个航点":"巡航已中止，请检查路线。";}
      else command(d);
    }
    current=sample();
    stalled=cruise&&current[0]===0&&current[1]===0?stalled+dt:0;
    if(stalled>1.5){stop(true);notice="轮子没有响应，请检查红外接收、电机驱动和供电。";}
    const applied=current.slice();
    if(power){
      power.time+=dt;power.energy.step(dt);
      const t=power.states.get("w1");
      for(const m of power.energy.motors)applied[m.index]=100*m.ratio;
      if(mode==="flight"){
        const scale=t.bus>=8.8&&t.bus<=13.1?t.bus/11.1:0;
        for(let i=0;i<4;i++)applied[i]*=scale;
        t.electricPower=scale?world.a.reduce((sum,d)=>sum+1.225*.047*.23**5*(d*140)**3/.77,0):0;
      }
    }
    advance(world,C,applied,dt);
    if(world.contact||cruise||mode==="rover"&&Math.abs(current[0]-current[1])>.01||
      mode==="tank"&&(world.level<=0||world.level>=100))calibratable=false;
    // 步进电机给出的是累计角度，停在相同步数时轮子也应保持原位。
    if(mode==="bench"&&channels[0]?.type==="step")world.turn=current[0]*Math.PI/180;
    if(mode==="rover"&&C.line){
      A.surface(world.dark);
      if(!A.lineConnected()&&A.hasDrive())world.dark=false;
    }
    if(mode==="tank"&&sensor&&C.feedback)A.levels.set(sensor.id,world.level);
    if((world.contact||world.dark)&&cruise){stop(true);notice=world.contact?"碰到障碍或边界，巡航已中止。":"前探头到达黑线，巡航已中止。";}
    if(world.time+1e-8>=tick){
      tick+=.1;
      trace.push([world.time,world.x,world.z,world.h,world.yaw,world.speed,world.level,...current,world.meters,...world.a].map(round));
      if(trace.length>6000)trace.shift();
    }
  }
  const stats=q(".stage-stats"),state=q("[data-stage-state]"),status=q(".stage-status"),guide=q(".stage-guide");
  function metrics(){
    const w=world;
    if(mode==="rover")return [["速度",w.speed.toFixed(2)+" m/s"],["里程",w.meters.toFixed(2)+" m"],["航向",Math.round((w.yaw*180/Math.PI+360)%360)%360+"°"],["航点",Math.min(C.route.length,w.goal)+"/"+C.route.length]];
    if(mode==="flight")return [["高度",w.h.toFixed(2)+" m"],["水平速度",w.speed.toFixed(2)+" m/s"],["俯仰",Math.round(w.pitch*57.296)+"°"],["横滚",Math.round(w.roll*57.296)+"°"]];
    if(mode==="arm")return [["肩关节",Math.round(w.a[0])+"°"],["肘关节",Math.round(w.a[1])+"°"],["底座",Math.round(w.a[2])+"°"],["末端高度",w.h.toFixed(2)+" m"]];
    if(mode==="tank")return [[sensor?.model.key==="soil"?"相对湿度":"液位",w.level.toFixed(1)+"%"],["泵输入",Math.round(100*w.a[0])+"%"],["净变化",(C.fill*w.a[0]-C.drain).toFixed(1)+" %/s"]];
    return slots.bench.map((label,i)=>[label,Math.round(current[i])+(i===2||(channels[i]?.type==="step")?"°":"%")]);
  }
  function activeStats(){
    stats.replaceChildren(...metrics().map(([title,value])=>{const el=tag("div");el.append(tag("small",null,title),tag("strong",null,value));return el;}));
  }
  function screenText(){
    return A.monitor().map(row=>row[1]).join("\n").trim()||A.serial()||"等待项目输出";
  }
  function paint(){
    const live=usingFirmware(),powered=live,required=mode==="arm"?1:slots[mode].length;
    const unavailable=mode!=="bench"&&Array.from({length:required},(_,i)=>channels[i]).some(o=>!Number.isFinite(o?.read()));
    const valid=powered&&!unavailable;
    state.dataset.live=String(live&&valid);
    state.textContent=(live?"项目联动":"项目未运行")+" · "+(paused?"已暂停":unavailable?"等待信号":cruise?"航点巡航":world.time.toFixed(1)+" s");
    guide.textContent=edit?"点击地面"+(edit==="route"?"添加航点":"放置障碍")+"，完成后退出编辑":world.contact?mode==="flight"&&world.h===.71?"已降落在障碍物上":"已触碰边界或障碍物":world.dark?"前探头检测到黑线":view?.flat?"平面视图 · 当前设备未启用 WebGL":"拖动旋转视角 · 滚轮缩放";
    metrics().forEach(([,value],i)=>stats.children[i].lastChild.textContent=value);
    const run=q("[data-stage-pause]");run.textContent=paused?"继续演示":"暂停演示";run.disabled=!powered;
    const nav=q("[data-cruise]");
    if(nav){nav.textContent=cruise?"结束巡航":"开始巡航";nav.disabled=paused||!C.route.length||!canDrive()||!valid||!!edit;}
    const readout=q(".stage-readout");
    if(readout){
      const pack=power?.energy.sources.find(s=>s.cell);
      const text=pack?"\n"+pack.label+"  "+pack.voltage.toFixed(2)+" V · "+pack.current.toFixed(3)+" A · "+pack.soc.toFixed(2)+"% "+pack.trip:"";
      readout.textContent=live?screenText()+text:A.status();
    }
    const pad=q(".stage-pad");if(pad)for(const b of pad.children)b.disabled=!valid||paused||!!edit;
    const remote=q(".stage-inputs");
    if(remote){
      const inputs=A.controls().filter(x=>x.kind!=="drive").map(x=>{
        if(quad()){
          const i=flightPots.findIndex(p=>x.id===p.id+"-level");
          if(i>=0)return {...x,name:["升力 (%)","前后 · 50 回中","左右 · 50 回中"][i]};
        }
        if(mode==="tank"&&sensor&&C.feedback&&x.id===sensor.id+"-level")return {...x,value:Math.round(world.level)};
        return x;
      });
      A.renderRemoteControls(remote,inputs,A.applyInput);
    }
    status.textContent=notice||(!powered?"当前源码未运行。请返回工作台检查烧录环境和程序。":
      unavailable?"未收到完整输出。请检查接线、供电和信号绑定。":
      mode==="rover"&&!canDrive()?"左右轮跟随程序，未检测到可用的项目遥控器。":
      mode==="rover"?"航点由场景发送红外指令，不会修改固件。":mode==="flight"?"升力调至 55% 试飞，50% 附近悬停。仅作虚拟演示。":
      mode==="tank"&&C.feedback&&sensor?"反馈已开启，传感器跟随液位。退出后恢复原输入。":"项目输出实时驱动场景。");
    A.refresh();
  }
  function animate(now){
    if(closed)return;
    const dt=Math.min(.2,Math.max(0,(now-previous)/1000));previous=now;
    if(!paused&&(A.running())&&!document.hidden&&(!["flight","arm","tank"].includes(mode)||channels[0]?.read()!=null)){
      accum+=dt;
      while(accum>=1/90){frameStep(1/90);accum-=1/90;}
    }
    if(now>=nextPaint){paint();nextPaint=now+150;}
    if(view&&nextDraw<=now){nextDraw=now+1000/45;view.render(world,screenText());}
    frame=requestAnimationFrame(animate);
  }
  function setView(key){
    view?.view(key);
    for(const b of q(".stage-cameras").children)b.setAttribute("aria-pressed",String(b.dataset.view===key));
  }
  async function setupRenderer(){
    const token=++loading;
    view?.dispose();view=null;
    let canvas=tag("canvas");canvas.setAttribute("aria-label","仿真场地");canvasArea.replaceChildren(canvas);
    const fallback=()=>{
      if(closed||token!==loading)return;
      canvas=tag("canvas");canvas.setAttribute("aria-label","平面仿真场地");canvasArea.replaceChildren(canvas);
      view={flat:true,render:w=>drawMap(canvas,snapshot(w,C,usingFirmware(),paused)),point:e=>mapPoint(canvas,e),orient(){},zoom(){},view(){},dispose(){}};
      q(".stage-cameras").hidden=true;
    };
    try{
      const lib=await import("./stage-view.js");if(closed||token!==loading)return;
      view=lib.makeView(canvas,mode,C);
      canvas.addEventListener("webglcontextlost",fallback);
      q(".stage-cameras").hidden=false;
    }catch{fallback();}
    const cameras=q(".stage-cameras");
    cameras.replaceChildren(...[["normal","自由"],["top","俯视"],...(vehicle()?[["follow","跟随"]]:[])].map(([key,label])=>{
      const b=button(label,()=>setView(key));b.dataset.view=key;return b;
    }));
    setView("normal");
  }
  function comparisonPanel(){
    const panel=tag("details","stage-compare");
    const fields={
      rover:[[11,"里程 (m)"],[5,"速度 (m/s)"],[1,"位置 X (m)"],[2,"位置 Z (m)"]],
      flight:[[3,"高度 (m)"],[5,"水平速度 (m/s)"]],
      arm:[[12,"肩关节 (°)"],[13,"肘关节 (°)"],[3,"末端高度 (m)"]],
      tank:[[6,"液位 / 湿度 (%)"]],
      bench:slots.bench.map((label,i)=>[7+i,label+"输入"])
    }[mode];
    const output=tag("div","compare-result");
    const clear=()=>output.replaceChildren();
    const draft=measurements.get(mode)||{field:fields[0][0],raw:""};
    measurements.set(mode,draft);
    const source=select("对比指标",fields,draft.field,v=>{draft.field=v;clear();});
    const data=tag("textarea");data.placeholder="0, 0\n1, 0.88\n2, 1.80";data.rows=4;data.maxLength=500000;
    data.value=draft.raw;
    data.setAttribute("aria-label","实测时间和读数");data.oninput=()=>{draft.raw=data.value;clear();};
    const file=tag("input");file.type="file";file.accept=".csv,.txt";file.hidden=true;
    file.onchange=async()=>{
      const raw=file.files[0];if(!raw)return;file.value="";
      if(raw.size>500000){output.textContent="请选用小于 500 KB 的文件。";return;}
      try{data.value=draft.raw=await raw.text();clear();}catch{output.textContent="无法读取此文件。";}
    };
    const run=()=>{
      clear();
      try{
        const {points,mean,peak,ignored}=compareRun(trace,data.value,Number(source.value));
        const exact=v=>Number(v.toFixed(4));
        const canvas=tag("canvas");canvas.width=580;canvas.height=220;
        const pen=canvas.getContext("2d"),all=points.flatMap(p=>p.slice(1,3));
        const min=Math.min(...all),max=Math.max(...all),start=points[0][0],duration=points.at(-1)[0]-start;
        for(const i of [2,1]){
          pen.lineWidth=4;pen.strokeStyle=i===1?"#df7827":"#006bff";pen.beginPath();
          for(const p of points)pen.lineTo(12+556*(p[0]-start)/duration,200-180*(p[i]-min)/(max-min||1));
          pen.stroke();
        }
        canvas.setAttribute("aria-label","蓝线为仿真，橙线为实测");
        output.append(tag("strong",null,"平均绝对误差 "+exact(mean)+" · 最大 "+exact(peak)),canvas,
          tag("p","stage-note","蓝线为仿真，橙线为实测。已对齐 "+points.length+" 个时间点，忽略 "+ignored+" 个范围外的点。误差单位同所选指标。"),
          button("下载误差明细",()=>A.download("time_s,measured,simulated,measured_minus_simulated\r\n"+points.map(row=>row.map(exact).join(",")).join("\r\n"),"comparison-"+mode+".csv","text/csv")));
        if(!["rover","tank"].includes(mode)||mode==="rover"&&![5,11].includes(Number(source.value)))return;
        const guide=mode==="rover"?"重置后手动直行，避免转弯、巡航和碰撞。":"重置后保持泵输出不变，避免液位达到上下限。";
        const fit=calibratable?fitRun(mode,Number(source.value),points,trace,C):null;
        if(!fit){
          output.append(tag("p","stage-note","暂未得到可靠的新参数。"+guide+"请提供跨度至少 1 秒的 6 条读数。"));
          return;
        }
        const {name,value,before,after,basis}=fit;
        const initial=C[name],input=q("[data-stage-param="+name+"]");
        const note=tag("p","stage-note",basis+"前 2/3 数据用于估算，后 1/3 的平均绝对误差预计从 "+exact(before)+" 降至 "+exact(after)+"。请用另一组数据复测。");
        let applied=false;
        const apply=button("应用建议值",()=>{
          if(C[name]!== (applied?value:initial)){clear();return;}
          applied=!applied;
          C[name]=applied?value:initial;input.value=C[name];calibratable=false;save();
          apply.textContent=applied?"撤销参数修改":"应用建议值";
          note.textContent=(applied?"已应用建议值。":"已恢复原参数。")+"图表保留本次对比。请重置后复测，实测数据将保留在此页。";
        });
        output.append(tag("strong","stage-fit",titles[name]+"　"+initial+" → "+value),note,apply);
      }catch(error){output.textContent=error.message;}
    };
    panel.append(tag("summary",null,"对比实测数据"),tag("p","stage-note","请用相同输入和起点。每行填写从演示起算的秒数、实测值，用逗号分隔。仿真按时间线性插值。数据只在本页处理。"),source,data,file,button("导入 CSV",()=>file.click()),button("计算偏差",run),output);
    return panel;
  }
  function exportTrace(){
    A.download(logColumns.join(",")+"\r\n"+trace.map(row=>row.join(",")).join("\r\n"),"scene-"+mode+".csv","text/csv");
  }
  function editScene(kind){
    stop(true);edit=edit===kind?"":kind;
    if(edit)setView("top");
    for(const btn of stage.querySelectorAll("[data-edit]"))btn.setAttribute("aria-pressed",String(btn.dataset.edit===edit));
    paint();
  }
  function checkbox(title,k){
    const input=tag("input");input.type="checkbox";input.checked=C[k];input.onchange=()=>{
      C[k]=input.checked;
      if(k==="line"&&!C[k])A.surface(null);
      if(k==="feedback"&&!C[k])A.levels.clear();
      save();
    };
    const row=tag("label","stage-check");row.append(input,tag("span",null,title));return row;
  }
  function buildControls(){
    controls.replaceChildren();preferences.replaceChildren();
    controls.append(tag("p","stage-note",A.controller+" · "+(A.running()?"读取当前项目输出":"未运行")));
    if(hasPad()){
      controls.append(tag("h3",null,"方向控制"));
      const pad=tag("div","stage-pad");
      for(const [d,n] of [["forward","前进"],["left","左转"],["stop","停止"],["right","右转"],["reverse","后退"]]){
        const label=mode==="flight"?({left:"向左",right:"向右",stop:"回中"})[d]||n:n;
        const b=button(label,()=>move(d));b.dataset.direction=d;pad.append(b);
      }
      controls.append(pad,tag("p","stage-note","单击行进 1.5 秒，也可按住方向键或 WASD。"));
    }
    if(mode==="rover"){
      const btn=button("开始巡航",()=>{
        if(cruise){stop(true);notice="巡航已停止。";}
        else{stop(true);world.goal=0;world.contact=false;cruise=true;notice="";}
        paint();
      },"stage-cruise");btn.dataset.cruise="";
      controls.append(btn);
    }
    if(vehicle()){
      const tags=tag("div","stage-commands");
      for(const k of (mode==="rover"?["route","blocks"]:["blocks"])){
        const b=button(k==="route"?"点选航点":"放置障碍",()=>editScene(k));b.dataset.edit=k;
        tags.append(b,button(k==="route"?"清空航点":"清空障碍",()=>{stop(true);C[k]=[];world.goal=0;notice="";save();paint();}));
      }
      controls.append(tags);
      if(mode==="rover")controls.append(checkbox("循环巡航","loop"),checkbox("放置黑色停车线","line"));
      controls.append(button("恢复默认场地",()=>{C.blocks=posts.map(a=>a.slice());C.route=route.map(a=>a.slice());C.line=false;reset();save();buildControls();paint();},"stage-quiet"));
    }
    if(mode==="tank"&&sensor)controls.append(checkbox("向 "+sensor.label+" 反馈液位","feedback"));
    const remote=tag("section","stage-inputs remote-pad");controls.append(remote);
    controls.append(tag("h3",null,"实时输出"),tag("pre","stage-readout"));
    {
      preferences.append(tag("h3",null,"绑定项目输出"));
      slots[mode].forEach((label,i)=>{
        const choices=[["","未绑定"],...compatible(i).map(o=>[o.id,o.label+" · "+o.id])];
        const source=select(label,choices,channels[i]?.id||"",id=>{
          stop(true);const values=channels.map(o=>o?.id||"");if(id&&values.some((v,j)=>v===id&&i!==j)){source.value=values[i];notice="每个执行器只能绑定一个通道。";paint();return;}values[i]=id;C.bindings[mode]=values;
          calibratable=false;bindings();save();paint();
        });source.dataset.stageChannel=i;preferences.append(field(label,source));
      });
      preferences.append(button("自动匹配",()=>{delete C.bindings[mode];stop(true);calibratable=false;bindings();save();buildControls();paint();},"stage-quiet"),
        tag("p","stage-note","请绑定电路中的实际执行器。缺少对应输出时，请返回工作台添加并接线。"));
    }
    if(params[mode].length)preferences.append(tag("h3",null,"模型参数"));
    for(const key of params[mode]){
      const input=tag("input");input.type="number";[input.min,input.max,input.step]=ranges[key];input.value=C[key];
      input.dataset.stageParam=key;input.onchange=()=>{
        if(input.validity.valid&&Number.isFinite(input.valueAsNumber)&&C[key]!==input.valueAsNumber){
          if(trace.length>1)calibratable=false;
          q(".compare-result")?.replaceChildren();
          C[key]=input.valueAsNumber;save();
        }
        input.value=C[key];
      };
      preferences.append(field(titles[key],input));
    }
    preferences.append(tag("p","stage-note",tips[mode]),comparisonPanel(),button("导出运行记录 CSV",exportTrace,"stage-export"),
      tag("p","stage-note","每 0.1 秒记录位置和输入，最多保留最近 10 分钟。重置场景时会清空。"));
  }
  function close(){
    if(closed)return;
    closed=true;stop(true);cancelAnimationFrame(frame);lifecycle.abort();view?.dispose();A.share(false);
    A.root.removeAttribute("data-stage");stage.remove();inert.forEach(n=>{n.inert=false;delete n.dataset.stageInert;});A.close();
  }
  function change(kind){
    stop(true);mode=kind;reset();save();buildControls();setupRenderer();paint();
  }
  function init(){
    A.start();
    reset();
    const type=select("演示场景",[["world","自由搭建场景"],...Object.entries(modes)],mode,v=>v==="world"?A.transition(v):change(v));
    type.dataset.stageMode="";q("[data-stage-type]").append(type);
    const tabs=q(".stage-tabs");
    const tab=(pref)=>{
      controls.hidden=pref;preferences.hidden=!pref;
      Array.from(tabs.children).forEach((b,i)=>b.setAttribute("aria-pressed",String(!!i===pref)));
      q(".stage-scroll").scrollTop=0;
    };
    tabs.append(button("演示控制",()=>tab(false)),button("绑定与参数",()=>tab(true)));tab(false);
    const custom=button("自由搭建",()=>A.transition("world"));custom.dataset.worldOpen="";
    q("[data-stage-share]").before(custom);
    q("[data-stage-exit]").onclick=close;
    q("[data-stage-share]").onclick=()=>A.share(true);
    q("[data-stage-reset]").onclick=()=>{reset();buildControls();paint();};
    q("[data-stage-pause]").onclick=()=>{stop(true);paused=!paused;notice=paused?"空间运动已暂停，工作台程序继续运行。":"";paint();};
    let gesture;
    canvasArea.onpointerdown=e=>{
      canvasArea.setPointerCapture(e.pointerId);
      gesture={x:e.clientX,y:e.clientY,id:e.pointerId,moved:0};
    };
    canvasArea.onpointermove=e=>{
      if(!gesture||gesture.id!==e.pointerId)return;
      const dx=e.clientX-gesture.x,dy=e.clientY-gesture.y;
      gesture.x=e.clientX;gesture.y=e.clientY;gesture.moved+=Math.hypot(dx,dy);if(!edit)view?.orient(dx,dy);
    };
    canvasArea.onpointercancel=()=>gesture=null;
    canvasArea.onpointerup=e=>{
      const add=gesture&&gesture.id===e.pointerId&&gesture.moved<8;gesture=null;
      if(!edit||!view||!add)return;
      const hit=view.point(e);if(!hit)return;
      const point=hit.map(round),list=C[edit];
      if(Math.abs(point[0])>4||Math.abs(point[1])>2.6){notice="请在白色边线内放置。";return;}
      const i=list.findIndex(([x,z])=>Math.hypot(x-point[0],z-point[1])<.3);
      if(i>=0)list.splice(i,1);
      else if(list.length>=(edit==="route"?16:12)){notice="数量已达上限，可点击已有标记移除。";return;}
      else if(edit==="blocks"&&Math.hypot(world.x-point[0],world.z-point[1])<.7){notice="请避开当前模型位置。";return;}
      else list.push(point);
      world.goal=0;save();notice="已设置 "+list.length+" 个"+(edit==="route"?"航点":"障碍物")+"，再点同一位置可移除。";paint();
    };
    canvasArea.onwheel=e=>{e.preventDefault();view?.zoom(Math.exp(-e.deltaY*.001));};
    const keys={KeyW:"forward",ArrowUp:"forward",KeyS:"reverse",ArrowDown:"reverse",KeyA:"left",ArrowLeft:"left",KeyD:"right",ArrowRight:"right"};
    listen(window,"keydown",e=>{
      if(A.sharing()||e.target.matches("input,select,textarea"))return;
      if(e.key==="Escape"){if(edit)editScene(edit);else close();return;}
      if(!hasPad()||edit||e.ctrlKey||e.metaKey||e.altKey)return;
      if(keys[e.code]){e.preventDefault();if(!e.repeat)move(keys[e.code],0);}
    });
    listen(window,"keyup",e=>{if(keys[e.code]===direction&&!cruise)move("stop");});
    listen(window,"blur",()=>{if(!cruise&&direction!=="stop")stop(true);});
    listen(document,"visibilitychange",()=>{if(document.hidden){stop(true);paused=true;notice="页面转到后台，演示已暂停。";paint();}});
    buildControls();setupRenderer();paint();q("[data-stage-exit]").focus();frame=requestAnimationFrame(animate);
  }
  return {init,exit:close,
    onInput(id,value){if(paused)return false;
      if(mode==="tank"&&sensor&&id===sensor.id+"-level"){calibratable=false;world.level=value;}if(id.endsWith("-drive")){cruise=false;direction="stop";notice="";}return true;},
    revoke:()=>stop(true),snapshot:()=>world?snapshot(world,C,usingFirmware(),paused):undefined};
}
