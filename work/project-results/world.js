import {modeling} from "./modeling.js";
import {reparent,capacity,present,diffInventory,reconcile} from "./assembly.js";
import {types,actions,slots,colors,isShape,accepts,senses,worldData,object,isBelow,prepare,advanceScene,reposition,createEnergy,supplies,branchParts,deviceSpec,automaticValues,tankCavity,pumpPoint,rotorPins,rotorPreset} from "./world-model.js";
import {clamp,round,modes,compareRun} from "./stage-model.js";
import {drawMap} from "./stage-map.js";
import {MATERIALS,materialSpec,materialPatch,estimatedMass,volumeOf} from "./cad-review.js";
import {releaseMates} from "./mates.js";
import {roomSettings,setRotorAxes,rotorDiameter,propSource,flightBalance} from "./world-model.js";
function el(tag,cls,text){
 const node=document.createElement(tag);if(cls)node.className=cls;if(text!=null)node.textContent=text;return node;
}
function btn(text,fn,cls){const b=el("button",cls,text);b.type="button";b.onclick=fn;return b;}
function select(title,pairs,current,fn){
 const sel=el("select");sel.setAttribute("aria-label",title);for(const [id,text] of pairs)sel.add(new Option(text,id));
 sel.value=current||"";sel.onchange=()=>fn(sel.value);return sel;
}
function field(label,input){const f=el("label","we-field");f.append(el("span",null,label),input);return f;}
const note=text=>el("p","we-note",text),title=text=>el("h3",null,text);
const join=(...items)=>{const row=el("div","we-row");row.append(...items);return row;};
const moving=o=>["rover","flight"].includes(o.kind);
// The workbench owns routing. Reuse its pin positions and paths in a read-only view.
function circuitView(A,card){
 const ns="http://www.w3.org/2000/svg";
 function make(parent,name,attrs,text){
   const item=document.createElementNS(ns,name);
   for(const [key,val] of Object.entries(attrs))item.setAttribute(key,val);
   if(text!=null)item.textContent=text;
   parent.append(item);return item;
 }
 const svg=make(card,"svg",{class:"we-wiring",role:"img","aria-label":"当前项目的器件和接线"});
 const g=make(svg,"g",{});
 const textStyle={fill:"#182e49","font-weight":"600","font-size":18,"text-anchor":"middle"};
 for(const p of A.items){
   const {x,y,model:{width,height,src}}=p;
   if(src)make(g,"image",{href:src,x,y,width,height});
   else make(g,"rect",{x,y,width,height,rx:10,fill:"#e8f2ff",stroke:"#99bbec"});
   const label=make(g,"text",{...textStyle,x:x+width/2,y:src?y+height+45:y+height/2},p.label);
   if(label.getComputedTextLength()>width+42){label.setAttribute("textLength",width+42);label.setAttribute("lengthAdjust","spacingAndGlyphs");}
 }
 for(const path of A.root.querySelectorAll(".scene-world .wires path")){
   const color=path.getAttribute("stroke");
   const line=make(g,"path",{d:path.getAttribute("d"),stroke:color,"stroke-width":3,"stroke-linejoin":"round",fill:"none"});
   for(const n of [0,line.getTotalLength()]){
     const {x,y}=line.getPointAtLength(n);
     make(g,"circle",{cx:x,cy:y,r:6,fill:"#fff",stroke:color,"stroke-width":2});
   }
 }
 const box=g.getBBox(),w=box.width+54,h=box.height+54;
 const cx=box.x+box.width/2,cy=box.y+box.height/2;
 let zoom=1,x=cx,y=cy,drag;
 function render(){
   x=Math.min(cx+w/2,Math.max(cx-w/2,x));y=Math.min(cy+h/2,Math.max(cy-h/2,y));
   svg.setAttribute("viewBox",[x-w/(2*zoom),y-h/(2*zoom),w/zoom,h/zoom].join(" "));
 }
 function scale(f,anchor={x,y}){
   const prev=zoom;zoom=Math.max(1,Math.min(12,zoom*f));
   x=zoom===1?cx:anchor.x+(x-anchor.x)*prev/zoom;
   y=zoom===1?cy:anchor.y+(y-anchor.y)*prev/zoom;
   render();
 }
 svg.addEventListener("wheel",e=>{
   e.preventDefault();
   const at=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
   scale(Math.exp(-e.deltaY*(e.deltaMode ? .05 : .002)),at);
 },{passive:false});
 svg.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return;
   svg.setPointerCapture(e.pointerId);
   drag={id:e.pointerId,x,y,px:e.clientX,py:e.clientY,s:svg.getScreenCTM().a};
 };
 svg.onpointermove=e=>{
   if(drag?.id!==e.pointerId)return;
   x=drag.x-(e.clientX-drag.px)/drag.s;y=drag.y-(e.clientY-drag.py)/drag.s;render();
 };
 svg.onlostpointercapture=()=>{drag=null};
 render();
 return {zoom:scale,view:()=>scale(0)};
}

export function mountStage(A){
 let wiring,circuitMode=false;
 const legacy=A.settings?.world&&!A.settings.world.inventory?structuredClone(A.settings.world):null;
 let doc=worldData(A.settings?.world),model,selected="",active=false,closed=false,view,frame,canvas,drag,serial=0;
 let loading=false,passive=false,paused=false;
 let accum=0,last=performance.now(),paintAt=0,drawAt=0,toastTimer;
 const lifecycle=new AbortController(),history=[],future=[];
 const opened=new Set();
 const out=A.outputs,sensors=A.items.filter(senses),plates=A.items.filter(p=>p.model.key==="plate-xy");
 const temperatureDemo=["lm35","tmp36","mcp9700"].includes(A.example)&&sensors.some(p=>p.model.key===A.example);
 const stage=el("section","sim-stage we");
 stage.setAttribute("aria-label","自由场景编辑器");
  stage.innerHTML=`<header><button data-back>‹ 返回工作台</button><div class="stage-title"><strong></strong><span>CAD 装配与物理</span></div><div data-modes></div><button data-share>连接与遥控</button><button class="primary" data-play>▶ 运行项目</button></header>
 <div class="we-layout">
  <aside class="we-list"><div class="we-section"><button data-add class="primary">＋ 添加物体</button><button data-import>工作台器件</button><button data-mesh>CAD 建模与导入</button><button data-review>设计检查 · 质量/干涉</button></div>
   <div class="we-tree-head"><b>场景物体</b><span></span></div><input type="search" data-filter aria-label="搜索场景物体" placeholder="搜索零件、型号或编号"><div class="we-tree"></div>
   <button data-env>场地与环境</button>
  </aside>
  <section class="we-viewport"><div class="we-canvas"></div>
   <div class="we-tools"><div><button data-undo title="撤销" aria-label="撤销">↶</button><button data-redo title="重做" aria-label="重做">↷</button></div>
    <div><button data-camera="normal">视角复位</button><button data-camera="top">俯视</button><button data-camera="focus">聚焦</button></div></div>
   <div class="we-empty"><strong>搭建自己的仿真场景</strong><p>添加基础形状、绘制截面或导入模型。</p><button data-begin class="primary">＋ 添加第一个物体</button></div>
   <div class="we-foot"><span data-message role="status"></span><div class="we-dock"><button data-list>物体</button><button data-plus>＋</button><span data-state></span><button data-minus>−</button><button data-props>属性</button></div></div>
  </section>
  <aside class="we-side"></aside>
  <div class="we-picker" hidden><div><b>添加物体</b><button aria-label="关闭物体库" data-hide>×</button></div><input data-query placeholder="搜索物体" aria-label="搜索物体"><section></section></div>
 </div>`;
 const q=s=>stage.querySelector(s),all=s=>[...stage.querySelectorAll(s)];
 const side=q(".we-side"),tree=q(".we-tree"),palette=q(".we-picker"),area=q(".we-canvas");
 const excluded=[...A.root.children].filter(n=>n.id!=="studio-monitor"&&!n.inert);
 excluded.forEach(n=>{n.inert=true;n.dataset.stageInert="";});A.root.append(stage);A.root.dataset.stage="open";
 const current=()=>doc.items.find(o=>o.id===selected);
 const lookup=id=>doc.items.find(o=>o.id===id);
 const persist=()=>A.save(structuredClone(doc));
 function message(text){
   clearTimeout(toastTimer);q("[data-message]").textContent=text;
   if(text)toastTimer=setTimeout(()=>message(""),5200);
 }
 function checkpoint(){
   history.push(structuredClone(doc));if(history.length>50)history.shift();if(doc.items.some(o=>o.mesh)&&history.length>8)history.splice(0,history.length-8);future.length=0;
 }
 function change(fn){if(active||closed||loading)return;checkpoint();fn();commit();}
 function commit(){
   model=prepare(doc,A);persist();sync();display();
 }
 function travel(from,to){
   if(active||!from.length)return;
   to.push(doc);doc=from.pop();if(!current())selected="";commit();
 }
 function place(kind,props={}){
   if(doc.items.length>=capacity)return;
   while(lookup("w"+(++serial))){}
   let x=0,z=0;
   for(let i=0;i<180;i++){
     const step=i===0?0:1.5*Math.ceil(Math.sqrt(i)/2);
     x=round(step*Math.cos(i*2.4));z=round(step*Math.sin(i*2.4));
     if(Math.abs(x)<doc.width/2-.5&&Math.abs(z)<doc.depth/2-.5&&!doc.items.some(o=>Math.hypot(o.x-x,o.z-z)<1.38))break;
   }
   const o=object(kind,"w"+serial,{x:clamp(x,-doc.width/2+.3,doc.width/2-.3),z:clamp(z,-doc.depth/2+.3,doc.depth/2-.3),...props});
   if(!props.name){let n=1;while(doc.items.some(a=>a.name===o.name))o.name=types[kind][0]+" "+(++n);}
   doc.items.push(o);selected=o.id;return o;
 }
 function available(o){return out.filter(x=>accepts(o).includes(x.type)&&!doc.items.some(a=>a!==o&&a.inputs.includes(x.id)));}
 function autoBind(o){
   if(o.kind==="probe")o.sensor=sensors.find(p=>!doc.items.some(a=>a.sensor===p.id))?.id||"";
   else o.inputs=available(o).slice(0,slots(o).length).map(c=>c.id);
 }
 // This layout contains only editable objects. The sketch and electrical nets drive every output.
 function room(){
   Object.assign(doc,{width:8,depth:6,temp:29});
   const scale=new URLSearchParams(location.search).get("thermal");
   doc.roomAir=roomSettings({scale:scale===null?1:Number(scale)});
   const motor=out.find(c=>c.key==="tt"&&c.type==="wheel");
   if(motor)place("fan",{inputs:[motor.id]});
   function position(kind,props){
     const o=doc.items.find(n=>n.kind===kind);
     if(o)Object.assign(o,props);
   }
   position("lamp",{name:"入室照明",x:1.55,y:1.5,z:.97,w:.52,h:.55,d:.52,color:"#ffac27"});
   position("door",{name:"舵机门",reverse:true,x:.65,z:1.04,w:1.33,h:1.84,d:.12,color:"#0778cb"});
   position("screen",{name:"室温屏",x:-1.42,y:.9,z:-1.39,w:1.53,h:.87,d:.16});
   position("fan",{name:"通风扇",x:1.87,z:-1.47,w:1.25,h:1.67,d:.7});
   for(const o of doc.items.filter(o=>o.kind==="probe")){
     const key=sensors.find(p=>p.id===o.sensor)?.model.key;
     if(key==="dht11")Object.assign(o,{name:"气温与湿度 · DHT11",quantum:1,period:1000});
     Object.assign(o,key==="pir"?{x:-.2,z:1.12,y:1.42,rate:2.15}:{x:-2.6,z:-1.25,y:.88});
   }
   function part(kind,name,x,y,z,w,h,d,color){
     place(kind,{name,x,y,z,w,h,d,color,solid:false});
   }
   const white="#f2f7fc",stone="#adc5dc",navy="#2b4562",wood="#c88c54";
   part("box","室内地板",0,0,-.65,6.86,.048,3.52,"#c6d9eb");
   part("wall","背景墙",0,0,-2.44,7,2.21,.13,white);
   part("wall","侧墙",-3.44,0,-.67,.14,2.21,3.68,stone);
   for(const x of [-1.63,1.63]){
     part("box","窗框",x,1.02,-2.33,2.45,1,.08,navy);
     for(const sign of [-1,1])part("box","窗玻璃",x+sign*.59,1.09,-2.27,1.11,.86,.08,"#87cbf5");
   }
   part("box","工作台",-1.6,.73,-1.42,2.94,.16,1.14,wood);
   for(const x of [-2.77,-.44])part("box","桌腿",x,0,-1.42,.19,.76,.93,navy);
   part("cyl","座椅",-.98,.5,-.25,.71,.15,.71,"#0077df");part("cyl","椅脚",-.98,0,-.25,.23,.5,.23,navy);
   part("box","探头支架",-.19,0,1.06,.32,1.42,.27,navy);
   part("box","灯柱",1.55,0,.97,.18,1.5,.18,navy);
   for(const [x,w] of [[-1.9,2.98],[2.6,1.58]])part("wall","前隔断",x,0,1.07,w,.56,.17,stone);
   part("box","门垫",.68,0,1.77,1.55,.034,.84,"#42b3a3");
   part("person","拖动我进出房间",1.04,0,1.96,.53,1.33,.53,"#ff7434");
 }
 function dyno(){
   Object.assign(doc,{width:5,depth:4});
   const gear={dynamic:true,link:"gear",axis:"y",h:.18,y:.56,damping:.1};
   const drive=place("cyl",{...gear,x:-.9,z:0,w:1.06,mass:.085,teeth:18,name:"主动齿轮",color:"#1164c9",shaft:true,inputs:[out.find(c=>c.type==="wheel")?.id||""]});
   place("cyl",{...gear,x:.77,z:0,w:2.12,mass:.115,teeth:36,name:"从动齿轮",color:"#0a938b",anchor:drive.id});
   for(const x of [-.9,.77])place("cyl",{name:"轴承座",x,z:0,y:.12,w:.34,d:.34,h:.42,color:"#314960"});
   place("box",{name:"试验台底座",x:.18,y:0,z:0,w:3.95,h:.12,d:2.58,color:"#8ea7c3"});
   selected="";
 }
 function balance(){
   Object.assign(doc,{width:7,depth:4.4});
   const motor=out.find(c=>c.type==="wheel"),axes=out.filter(c=>c.type==="joint");
   const position=A.items.find(p=>p.model.key==="plate-xy");
   const base=place("box",{name:"运输滑台",x:-1.36,z:0,y:.12,w:1.22,h:.23,d:.96,color:"#1267c7",
    motion:"slide",inputs:[motor?.id||""],rate:1.05,response:.38,travel:3.3});
   const plate=place("plate",{x:0,z:0,y:.69,parent:base.id,response:.08,inputs:axes.slice(0,2).map(c=>c.id),sensor:position?.id});
   const ball=place("ball",{x:-1.22,z:-.09,y:.927,w:.30,dynamic:true,name:"自由小球",color:"#ff8521",mass:.16,bounce:.12});
   plate.target=ball.id;
   place("cyl",{name:"俯仰支座",x:0,y:.23,z:0,parent:base.id,w:.41,d:.41,h:.43,color:"#274060"});
   place("cyl",{name:"万向节",x:0,y:.59,z:0,parent:base.id,w:.58,d:.58,h:.10,color:"#00ac99"});
   for(const side of [-1,1]){
     place("box",{name:"导轨",x:0,y:.012,z:.36*side,w:5.9,h:.085,d:.10,color:"#6b87a6"});
     place("box",{name:"滑块",x:0,y:-0,z:.36*side,w:1.1,h:.28,d:.12,color:"#20426a",parent:base.id});
     place("box",{name:"行程端点",x:side*2.9,y:0,z:0,w:.16,h:.22,d:1.18,color:"#243e58"});
   }
   selected="";
 }
 function cargo(o){
   const p=model.states.get(o.id);
   if(doc.items.length>=capacity)return message("场景已满。");
   change(()=>{
     const n=place("ball",{x:p.x,z:p.z,y:p.y+o.h+.01,w:Math.min(.32,o.w*.35,o.d*.35),dynamic:true});
     if(o.kind==="plate")o.target=n.id;
   });
 }
 function add(kind){
   if(active)return;
   if(doc.items.length>=capacity){message("当前场景最多放置 350 个物体。");return;}
   change(()=>{
     const o=place(kind,kind==="ball"?{dynamic:true,y:1.3}:{});
     if(!["rover","flight","tank","belt","door","plate","lift","fan"].includes(kind))autoBind(o);
   });
   palette.hidden=true;stage.dataset.drawer="";message("拖动物体调整位置，属性面板可指定信号来源。");
 }
 function bring(only=null){
   const before=doc.items.length;
   const missing=A.items.filter(p=>(!only||only.has(p.id))&&!doc.items.some(o=>o.hardware===p.id));
   // Place declared assemblies first. A pair of unconnected motors remains a pair of motors.
   const rank=p=>["car-chassis","quad-demo"].includes(p.model.key)?0:senses(p)?2:1;
   for(const p of missing.sort((a,b)=>rank(a)-rank(b))){
     if(doc.items.length>=capacity)break;
     const [kind,props]=present(p,A,doc,senses);
     place(kind,props);
   }
   return doc.items.length-before;
 }
 // The original gallery car is an authored assembly, never inferred from motor count.
 function galleryCar(){
   const keys=["esp","tb6612","ir-remote","ir-receiver","line-sensor","car-chassis","aa4","breadboard170"];
   if(A.items.length!==keys.length||!keys.every((k,i)=>A.items.some(p=>p.id==="part-"+(i+1)&&p.model.key===k)))return;
   const at=n=>doc.items.find(o=>o.hardware==="part-"+n);
   const car=at(6);if(!car)return;
   const mount=(n,x,y,z,w,h,d)=>Object.assign(at(n),{parent:car.id,x,y,z,w,h,d});
   mount(7,-.246,.403,0,.362,.16,.493);
   mount(2,.31,.403,.135,.19,.05,.18);
   mount(1,.068,.403,.115,.195,.055,.301);
   mount(8,.185,.403,-.157,.435,.04,.173);
   mount(4,.35,.443,-.13,.078,.075,.091);
   mount(5,.48,.09,0,.108,.09,.119);
   Object.assign(at(3),{x:-1.16,z:.12,w:.37,h:.055,d:.85});
 }
 function startAssembly(){
   const previous=A.settings?.world,baseline=doc.inventory;
   const known=new Set((baseline?.hardware||[]).map(a=>a[0]));
   const delta=diffInventory(doc,A);
   const changes=reconcile(doc,A);
   const added=new Set(A.items.filter(p=>!known.has(p.id)||delta.lost.has(p.id)).map(p=>p.id));
   const example=A.example;
   if(!previous){
     if(example==="balance")balance();
     if(example==="dyno")dyno();
     if(example==="relay"||example==="room"){
       // Only these authored projects include an external reservoir or a door.
       const layout=example==="relay"?["load","tank",["pump","dosing","peristaltic","diaphragm","valve"]]:["joint","door",["servo"]];
       const ch=out.find(c=>c.type===layout[0]&&layout[2].includes(c.key));
        if(ch)place(layout[1],example==="relay"
          ?{inputs:[ch.id],fluidMode:"volume",capacity:1.5,flow:24,maxHead:2,leak:.3}
          :{inputs:[ch.id]});
     }
   }
   if(!previous||baseline)bring(added);
   if(!previous)galleryCar();
   if(!previous&&example==="relay"){
     const tank=doc.items.find(o=>o.kind==="tank");
     if(tank)for(const o of doc.items.filter(o=>o.kind==="probe"))Object.assign(o,{parent:tank.id,x:0,z:0,y:tank.h});
   }
   if(!previous&&example==="room")room();
   if(!previous&&example==="quad")Object.assign(doc,{width:6,depth:5});
   if(!previous&&temperatureDemo)doc.temp=25;
   selected="";
   if(!previous&&example==="quad"){
     const params=new URLSearchParams(location.search),count=params.get("rotors");
     const craft=doc.items.find(o=>o.kind==="flight"&&o.hardware);
     if(craft&&/^[3-8]$/.test(count)){
       craft.rotorLayout=rotorPreset(+count);selected=craft.id;
       const mode=params.get("axis"),angle=params.get("tilt");
       const tilt=/^-?\d{1,2}$/.test(angle)&&Math.abs(+angle)<=45?Math.abs(+angle):undefined;
       setRotorAxes(craft,mode==="swirl"&&+angle<0&&tilt!=null?"reverse":mode,tilt);
       if(params.get("prop")==="apc97")craft.propCurve="apc97";
     }
   }
   if(previous&&!baseline){
     changes.unshift("旧版场景 · 原有结构已保留，请核对各轴。未放置的器件可从清单添加。");
   }
   if(!previous||changes.length)persist();
   return previous?changes:[];
 }
 function copy(){tools.copy()}
 function drop(){
   if(!current()||active)return;tools.remove();
 }
 function attach(o,id){
   reparent(o,model.states.get(o.id),model.states.get(id));
 }
 function selectObject(id){
   selected=id||"";tools.single();stage.dataset.drawer="";sync();
 }
 function library(){
   if(active)return;
   palette.hidden=!palette.hidden;stage.dataset.drawer="";
   if(!palette.hidden){q("[data-query]").value="";listKinds();q("[data-query]").focus();}
 }
 function listKinds(){
   const box=q(".we-picker section");box.replaceChildren();
   for(const [name,keys] of [["驱动与显示","plate lamp fan door lift belt tank buzzer screen"],["运动与感知","rover flight probe person line"],["基础形状","box cyl ball wall"]]){
     const list=keys.split(" ").filter(k=>(types[k][0]+k).toLowerCase().includes(q("[data-query]").value.trim().toLowerCase()));
     if(!list.length)continue;
     const row=el("div","we-types");
     for(const k of list){const b=btn(types[k][0],()=>add(k));b.dataset.kind=k;const preview=el("i");preview.style.setProperty("--item",types[k][4]);b.prepend(preview);row.append(b);}
     box.append(title(name),row);
   }
   if(!box.children.length)box.append(note("未找到匹配物体。可用基础形状组合新装置。"));
 }
 function number(obj,k,label,min,max,step=.01){
   const automatic=obj.manual&&!obj.manual.includes(k)?automaticValues(model.states.get(obj.id))[k]:undefined;
   const initial=automatic==null?obj[k]:+automatic.toFixed(6);
   const n=el("input");n.type="number";n.min=min;n.max=max;n.step=automatic==null?step:"any";n.value=initial;n.dataset.key=k;
   if(automatic!=null)n.title="来自型号资料。手动输入将覆盖该参数。";
   n.onchange=()=>{
     if(!Number.isFinite(n.valueAsNumber)){n.value=initial;return;}
     const v=+clamp(n.valueAsNumber,min,max).toFixed(6);
     if(active){
       obj[k]=v;
       if(obj===doc&&k==="temp"&&model.air)model.air.temperature=v;
       persist();for(const s of model.states.values())if(s.cfg)s.cfg.wind=doc.wind;
     }
      else if(v!==initial)change(()=>{
        if(obj.manual&&!obj.manual.includes(k)&&["servoNm","lag","noise","quantum","period","resistance","ke","viscous","gear","efficiency"].includes(k))obj.manual.push(k);
        obj[k]=v;
        if((obj.mate||obj.mates?.length)&&["x","y","z","yaw","bank","incline"].includes(k))releaseMates(obj);
        if(k==="w"&&obj.dynamic){
         if(obj.kind==="ball")obj.h=v;
         if(["cyl","ball"].includes(obj.kind))obj.d=v;
       }
     });
     n.value=v;
   };
   return field(label,n);
 }
 function check(o,k,label){
   const n=el("input");n.type="checkbox";n.dataset.key=k;n.checked=!!o[k];n.onchange=()=>change(()=>o[k]=n.checked);
   const row=el("label","we-check");row.append(n,document.createTextNode(label));return row;
 }
 function climate(){
   if(doc.roomAir&&!active)roomControls();
   side.append(title("环境条件"),join(number(doc,"light","环境光 %",0,100,1),number(doc,"temp",doc.roomAir?(active?"重设室温 °C":"初始气温 °C"):"气温 °C",-20,60,.5)),
     join(number(doc,"rh","湿度 %",0,100,1),number(doc,"smoke","烟雾 %",0,100,1)),number(doc,"wind","横风 m/s",-30,30,.05),join(number(doc,"density","空气密度 kg/m³",0,4,.005),number(doc,"gust","阵风 m/s",0,25,.1)));
 }
 function roomControls(){
   const z=doc.roomAir;
   const mode=select("室温时间倍率",[[0,"固定室温"],[1,"实时 ×1"],[10,"加速 ×10"],[30,"加速 ×30"],[60,"加速 ×60"]],String(z.scale),v=>{
     if(active){z.scale=+v;persist();display()}else change(()=>{z.scale=+v});
   });
   const box=el("section","we-air");
   const readout=el("div","we-air-data");
   const more=el("details","we-info");
   more.append(el("summary",null,"热负荷与通风参数"),
     join(number(z,"volume","空间 m³",5,500,1),number(z,"ua","围护传热 W/K",0,500,1)),
     number(z,"airflow","额定换气量 m³/h",0,5000,10),
     note("单区空气混合模型。换气量按电机转速比例估算，取最快风机。只加速空气热平衡，控制程序和传感器保持原速。未计算墙体蓄热、湿度变化和风道阻力。"));
   box.append(title("室温与通风"),readout,field("室温时间倍率",mode),
     join(number(z,"outdoor","室外温度 °C",-20,60,.5),number(z,"watts","室内热源 W",0,5000,50)),more);
   if(!active)readout.textContent="初始 "+doc.temp+" °C · 达到 27 °C 时示例程序启动风扇";
   side.append(box);
 }
 function section(label,key,expanded=false){
   const d=el("details","we-settings"),id=selected+"."+key;
   d.open=expanded?!opened.has(id):opened.has(id);
   d.append(el("summary",null,label));
   d.ontoggle=()=>{if(d.open!==expanded)opened.add(id);else opened.delete(id)};
   side.append(d);return d;
 }
 let rotorIndex=0;
 const axisModes=[["upright","竖直"],["radial","外倾 20°"],["swirl","切向 +10°"],["reverse","切向 −10°"]];
 function flightHud(o){
   q(".we-flight-hud")?.remove();
   if(o?.kind!=="flight"||circuitMode)return;
   const hud=el("section","we-flight-hud");
   hud.setAttribute("aria-label","旋翼受力对照");
   const metrics=el("div","we-flight-metrics");
   const metric=(label,unit)=>{
     const cell=el("div"),value=el("strong",null,"—");
     cell.append(el("span",null,label),value,el("small",null,unit));metrics.append(cell);
     return value;
   };
   if(active){
     const up=metric("竖直推力","N"),yaw=metric("偏航力矩","N·m"),rate=metric("偏航角速度","°/s");
     hud.refresh=()=>{
       const t=model.states.get(o.id);
       up.textContent=f(t.vertical);yaw.textContent=f(t.rotorMoment?.y,3);rate.textContent=f(t.yawRate,1);
     };
   }else{
     const presets=el("div","we-axis-presets");
     for(const [mode,label] of axisModes){
       const test={...o,rotorLayout:structuredClone(o.rotorLayout)};
       setRotorAxes(test,mode);
       const same=test.rotorLayout.every(({tilt,azimuth},i)=>tilt===o.rotorLayout[i].tilt&&(!tilt||azimuth===o.rotorLayout[i].azimuth));
       const button=btn(label,()=>{
         if(!same)change(()=>setRotorAxes(o,mode));
         q('[data-axis-mode="'+mode+'"]')?.focus({preventScroll:true});
       });
       button.dataset.axisMode=mode;
       button.setAttribute("aria-pressed",String(same));presets.append(button);
     }
     const balance=flightBalance(o,doc);
     metric("竖直平衡","rpm").textContent=f(balance?.rpm,0);
     metric("偏航力矩","N·m").textContent=f(balance?.moment.y,3);
     metric("估算电功率","W").textContent=f(balance?.power,1);
     hud.append(presets);
   }
   hud.append(metrics);
   q(".we-foot").prepend(hud);
 }
 function flightOptions(o){
   const mounts=o.rotorLayout,n=mounts.length;
   const panel=section("多旋翼实验 · "+n+" 桨","rotors",true);
   const reset=count=>change(()=>{o.rotorLayout=rotorPreset(count);rotorIndex=0;});
   const choices=[3,4,5,6,7,8].map(k=>[String(k),k+" 桨"]);
   const resetButton=btn("重置布局",()=>reset(n));
   resetButton.setAttribute("aria-label","重置布局");
   panel.append(join(field("旋翼数量",select("旋翼数量",choices,String(n),v=>reset(+v))),
     field("位置与旋向",resetButton)));
   rotorIndex=Math.min(rotorIndex,n-1);
   const r=mounts[rotorIndex];
   const measured=o.propCurve==="apc97";
   panel.append(field("螺旋桨模型",select("螺旋桨模型",[["manual","自定义 · 固定系数"],["apc97","APC Sport 9×7 · 静态实测"]],o.propCurve,v=>change(()=>o.propCurve=v))));
   if(measured){
     const link=el("a",null,"UIUC 原始数据 ↗");link.href=propSource;link.target="_blank";link.rel="noopener noreferrer";
     const source=note("标称直径 228.6 mm，取 8 点线性插值。超出 2489–6704 rpm 后沿用端点系数。");
     source.append(" ",link);panel.append(source);
   }
   const balance=flightBalance(o,doc);
   if(balance){
     const {residual,moment,rpm}=balance;
     const sameTilt=mounts.every(m=>m.tilt===r.tilt);
     panel.append(note((sameTilt?"全桨倾角 "+r.tilt+"°。":"各桨倾角不同。")+"水平等速、忽略地效时，每桨约 "+f(rpm,0)+" rpm 可平衡重力的竖直分量。绿色箭头表示推力方向。"));
     if(balance.outside)panel.append(el("p","we-warn","平衡转速超出实测范围，采用端点系数。"));
     if(rpm>o.maxRpm)panel.append(el("p","we-warn","在 11.1 V 额定转速下，竖直推力不足。"));
     const unbalanced=[];
     if(residual>.005)unbalanced.push("水平合力 "+f(residual)+" N");
     if(moment.length()>.0005)unbalanced.push("合力矩 "+f(moment.length(),3)+" N·m");
     if(unbalanced.length)panel.append(el("p","we-warn","仍有"+unbalanced.join("、")+"，不能静止悬停。"));
   }else panel.append(note("空气密度为零，不能平衡重力。"));
   const map=el("div","we-rotor-map");
   map.setAttribute("role","group");map.setAttribute("aria-label","机身俯视图，点击桨号编辑");
   const span=Math.max(o.w,o.d),mapScale=78;
   const xy=mounts.map(a=>[a.z*o.d/span,a.x*o.w/span]);
   const arms=document.createElementNS("http://www.w3.org/2000/svg","svg");
   arms.setAttribute("viewBox","-50 -50 100 100");arms.setAttribute("aria-hidden","true");
   map.append(arms);
   xy.forEach(([x,y],i)=>{
     const line=document.createElementNS(arms.namespaceURI,"line");
     line.setAttribute("x2",x*mapScale);line.setAttribute("y2",-y*mapScale);arms.append(line);
     const pick=btn(String(i+1),()=>{
       rotorIndex=i;sync();q('[data-rotor-index="'+i+'"]').focus({preventScroll:true});
     });
     pick.dataset.rotorIndex=i;
     pick.setAttribute("aria-label","编辑桨 "+(i+1)+" · "+rotorPins[mounts[i].channel]);
     pick.setAttribute("aria-pressed",String(i===rotorIndex));
     pick.style.left=50+x*mapScale+"%";pick.style.top=50-y*mapScale+"%";
     map.append(pick);
   });
   map.append(el("span",null,"▲"));
   const edit=select("编辑旋翼",mounts.map((m,i)=>[String(i),"桨 "+(i+1)+" · "+rotorPins[m.channel]]),String(rotorIndex),v=>{rotorIndex=+v;sync();});
   panel.append(map,join(field("编辑旋翼",edit),field("俯视旋向",select("俯视旋向",[["-1","顺时针"],["1","逆时针"]],String(r.spin),v=>change(()=>r.spin=+v)))));
   const pos=(k,label,size)=>{
     const f=number({[k]:+(r[k]*size).toFixed(6)},k,label,-size/2,size/2,.001);
     const input=f.querySelector("input");input.dataset.key="rotor-"+k;
     input.onchange=()=>{
       if(!Number.isFinite(input.valueAsNumber)){input.value=+(r[k]*size).toFixed(6);return}
       change(()=>r[k]=clamp(input.valueAsNumber/size,-.5,.5));
     };
     return f;
   };
   panel.append(join(pos("x","前后 X · m",o.w),pos("z","左右 Z · m",o.d)),
     join(pos("y","相对质心 Y · m",o.h),field("PWM 信号",select("PWM 信号",rotorPins.map((pin,i)=>[String(i),pin+" · "+slots(o)[i]]),String(r.channel),v=>change(()=>r.channel=+v)))),
     join(number(r,"tilt","离竖直倾角 °",0,45,1),number(r,"azimuth","俯视方位角 °",-180,180,1)),
     note("机头朝上，前为 +X，右为 +Z。方位角从前向右为正。画布预设会更改全部桨轴，改桨数会重排。四路 PWM 可分组共用。"));
   const lesson=el("a","we-info","学习中心 · 为什么会偏航？ ↗");
   lesson.href="/learn?lesson=rotor-moment";lesson.target="_blank";lesson.rel="noopener";panel.append(lesson);
   if(Math.abs(mounts.reduce((sum,m)=>sum+m.spin*Math.cos(m.tilt*Math.PI/180),0))>1e-6)
     panel.append(el("p","we-warn","桨轴反扭矩未抵消，等转速下仍有偏航反扭矩。"));
   if(mounts.some((a,i)=>mounts.slice(0,i).some(b=>Math.hypot((a.x-b.x)*o.w,(a.z-b.z)*o.d,(a.y-b.y)*o.h)<rotorDiameter(o))))
     panel.append(el("p","we-warn","桨心间距小于桨径，可能发生干涉。模型未计算桨叶互碰。"));
 }
 function tankOptions(o){
   const cavity=tankCavity(o);
   side.append(number(o,"level","初始液位 %",0,100),
     check(o,"autoCapacity","按水箱内尺寸计算容量"));
   if(o.autoCapacity){
     side.append(number(o,"wallMM","侧壁和底板厚度 mm",0,500,.1));
     if(cavity.valid)side.append(note("内腔宽 × 高 × 深 "+[cavity.w,cavity.h,cavity.d].map(v=>+(v*1000).toFixed(2)).join(" × ")+" mm。按直立、敞口矩形水箱计算。"));
   }else side.append(number(o,"capacity","容量 L",.01,100000,.01));
   side.append(join(number(o,"flow","满占空比流量 L/min",0,100000,.1),number(o,"maxHead","最大扬程 m",.001,100,.01)),
     number(o,"leak","满液位泄漏 L/min",0,1000,.01));
   const valid=cavity.valid&&(!o.customCurve||o.halfFlow<=o.flow);
   if(valid){
     const point=pumpPoint(o,1,cavity.h*o.level/100);
     const panel=el("div","we-tank-preview");
     const litres=v=>v<.1?+(v*1000).toPrecision(4)+" mL":+v.toFixed(3)+" L";
     for(const [label,value] of [["容量",litres(cavity.capacity)],["初始水量",litres(cavity.capacity*o.level/100)],
       ["全速进水",+point.flow.toFixed(3)+" L/min"],["管路损失",+point.loss.toFixed(3)+" m"]]){
       const cell=el("div");cell.append(el("span",null,label),el("strong",null,value));panel.append(cell);
     }
     side.append(panel);
     if(!point.flow&&o.flow)side.append(el("p","we-warn","当前扬程不足，满功率也无法进水。请检查提升高度和泵曲线。"));
   }
   const d=section("泵曲线与进水管路","pipe",true);
   d.append(check(o,"customCurve","使用实测半扬程流量"));
   if(o.customCurve)d.append(number(o,"halfFlow","扬程 "+ +(o.maxHead/2).toFixed(4)+" m 时的流量 L/min",0,100000,.1));
   d.append(note(o.customCurve?"按零扬程、半扬程和最大扬程三点分段线性插值。请按同一供电条件填写。":"默认按零扬程满流量、最大扬程零流量线性估算。占空比缩放流量。"),
     check(o,"usePipe","计算管路阻力与提升高度"));
   if(o.usePipe)d.append(
     join(number(o,"pipeMM","管内径 mm",1,500,.1),number(o,"pipeLength","管长 m",0,500,.1)),
     join(number(o,"roughMM","粗糙度 mm",0,1,.0001),number(o,"pipeK","局部损失 ΣK",0,1000,.1)),
     number(o,"deliveryRise","水源至内底高差 m",0,100,.01),
     note("按约 20 °C 清水、单根满流圆管和标准重力估算。静扬程为高差与液柱高度之和，弯头和阀门计入 ΣK。"));
 }
 function motorOptions(o){
   const d=section("直流电机与负载","motor",o.shaft);
   d.append(note("有型号数据时按各轴分别计算。通用电机参数为估算值。"),
     join(number(o,"resistance","绕组电阻 Ω",.05,500,.05),number(o,"ke","反电动势 V·s/rad",.0001,2,.0001)),
     join(number(o,"gear","减速比",1,1000,1),number(o,"efficiency","传动效率",.05,1)),
     join(number(o,"loadNm","负载 N·m",0,100,.005),number(o,"viscous","黏性阻尼",0,2,.00005)),
     join(number(o,"thermalMass","热容 J/K",.1,1000,.1),number(o,"thermalR","热阻 K/W",.1,500,.5)),
     number(o,"tripTemp","绕组保护温度 °C",30,245,1));
   if(!o.shaft)d.append(number(o,"inertia","输出轴惯量 kg·m²",.00001,10,.00001),join(number(o,"payload","附加载荷 kg",0,500),number(o,"pulley","轮半径 m",.001,2,.001)));
 }
 function sensorOptions(o){
   const d=section("采样与传感器误差","noise");
   d.append(note(o.kind==="plate"?"位置误差以毫米计，HIT 只计时序误差。":"噪声和分辨率按温度通道显示，响应时间按湿度通道显示。手动修改后两个通道共用该项。开关量只计时序误差。"),
     join(number(o,"period","采样周期 ms",0,5000,1),number(o,"sensorDelay","延迟 ms",0,3000,1)),
     join(number(o,"bias","固定偏差",-200,200,.1),number(o,"noise","噪声标准差",0,100,.1)),
     join(number(o,"lag","响应时间 ms",0,60000,1),number(o,"quantum","分辨率",0,100,.01)));
 }
 function powerOptions(){
   side.append(number(doc,"seed","噪声随机种子",0,999999,1));
   for(const s of supplies(A,doc).sort((a,b)=>+b.cell-+a.cell)){
     const d=section(s.label+" · 供电",s.cfg.id,s.cell);
     const cfg=s.cfg;
     const control=(...args)=>{
       const f=number(cfg,...args),n=f.querySelector("input");
       n.onchange=()=>{if(!Number.isFinite(n.valueAsNumber)){n.value=cfg[args[0]];return}
         const v=clamp(n.valueAsNumber,args[2],args[3]);change(()=>{
           if(!doc.power.includes(cfg))doc.power.push(cfg);cfg[args[0]]=v;
         });
       };
       return f;
     };
     if(s.cell)d.append(join(control("soc","初始电量 %",0,100,.1),control("capacity","容量 mAh",1,500000,1)));
     d.append(join(control("internal","内阻 Ω",.001,100,.001),control("limit","保护电流 A",.01,500,.1)));
   }
 }
 function mechanics(o){
   side.append(number(o,"drag","空气阻力系数 Cd",0,4,.05));
   const d=section("机械连接","joints",!!o.link);
   const choices=[["","无约束"],["hinge","转动关节"],["slide","滑动关节"],["gear","定轴齿轮"],["spring","弹簧阻尼器"],["rod","刚性连杆"],["rope","绳索"]];
   d.append(field("连接类型",select("连接类型",choices,o.link,v=>change(()=>{o.link=v;o.anchor=""}))));
   if(!o.link)return;
   const gear=o.link==="gear",rail=o.link==="slide",hinge=o.link==="hinge";
   const targets=doc.items.filter(a=>a!==o&&(gear?a.link==="gear"&&a.dynamic:a.solid||moving(a)));
   const none=gear?"独立主动轮":hinge||rail?"场地固定点":"选择连接对象";
   d.append(field(gear?"啮合齿轮":"连接对象",select("连接对象",[["",none],...targets.map(a=>[a.id,a.name+" · "+a.id])],o.anchor,v=>change(()=>o.anchor=v))));
   if(gear||rail||hinge)d.append(field("轴向",select("轴向",["x","y","z"].map(a=>[a,a.toUpperCase()]),o.axis,v=>change(()=>o.axis=v))));
   if(gear)d.append(number(o,"teeth","齿数",6,100,1),note("两轮选相同轴向，在从动轮选择主动轮。理想啮合按齿数比传递转速和负载。"));
   if(hinge)d.append(number(o,"pivot","轴心偏移 m",-10,10),number(o,"range","单侧限角 ° · 0 为无限位",0,179,1));
   if(rail||o.link==="spring"||o.link==="rope")d.append(number(o,"length",rail?"单侧行程 m":o.link==="rope"?"绳长 m":"自由长度 m",.01,50));
   if(o.link==="spring")d.append(join(number(o,"stiffness","刚度 N/m",.01,20000),number(o,"damper","阻尼 N·s/m",0,500)));
   if(o.link==="rod")d.append(note("以两物体初始中心距为杆长，两端采用球铰。"));
 }
 function datasheets(items,open=false,o=null){
   if(!items.length||!globalThis.showSpecs)return;
   const available=items.filter(p=>deviceSpec(p)).length;
   const panel=section("型号参数 · "+available+" / "+items.length,"data",open);
   panel.dataset.specs="";
   panel.append(note("按接线与绑定自动应用。资料参考项不参与计算，未匹配的参数沿用平台估算。"));
   for(const p of items){
     const block=el("div","we-part-spec");
     block.append(el("strong",null,p.label||p.model.name));
     globalThis.showSpecs(block,p.model);panel.append(block);
   }
   if(o&&available){
     const fields=Object.keys(automaticValues(model.states.get(o.id)));
     const edits=o.manual.filter(k=>fields.includes(k)||k==="lag"&&deviceSpec(items[0])?.sensing);
     if(edits.length)panel.append(note("手动覆盖 "+edits.length+" 项"),btn("恢复型号参数",()=>change(()=>{o.manual=o.manual.filter(k=>!edits.includes(k));}),"we-load"));
     if(items.length>1&&fields.length)panel.append(note("面板显示第一轴的默认值。修改后各轴共用该项。"));
   }
 }
 function properties(o){
   const name=el("input");name.value=o.name;name.maxLength=26;name.setAttribute("aria-label","物体名称");
   name.onchange=()=>change(()=>o.name=name.value.trim()||types[o.kind][0]);
   side.append(title(o.mesh?"网格实体":o.hardware?"工作台器件":types[o.kind][0]),name);
   if(o.kind==="flight")flightOptions(o);
   tools.properties(o);
   if(["ball","box","cyl"].includes(o.kind)&&!o.hardware){
     const mode=select("物理类型",[["base","固定 / 执行器驱动"],["free","自由刚体"],["motor","自由刚体 · 电机推力"],["shaft","自由刚体 · 电机轴"]],o.shaft?"shaft":o.propulsion?"motor":o.dynamic?"free":"base",v=>change(()=>{
        if(v!=="base")for(const child of doc.items.filter(t=>t.parent===o.id))attach(child,"");
        Object.assign(o,object(o.kind,o.id,{...o,dynamic:v!=="base",propulsion:v==="motor",shaft:v==="shaft",link:v==="shaft"?(o.link||"hinge"):o.link,inputs:[]}));
        if(v!=="base"&&materialSpec(o.material))Object.assign(o,materialPatch(o,o.material));
        autoBind(o);
      }));
     side.append(field("物理类型",mode));
   }
   if(o.dynamic){
     side.append(note(o.propulsion?"推力作用于质心，沿物体自身 X 轴。仰角 90° 时沿自身 Y 轴。请按实测推力设置满量程。":o.shaft?"电机对物体施加轴扭矩，可设置关节和传动参数。":"受重力和碰撞影响。运行时可施加冲量，无需绑定执行器。"),number(o,"mass","质量 kg",.001,500,.01),number(o,"damping","角阻尼",0,8,.05));
   }
   const state=model.states.get(o.id);
   const linked=[...new Set([state.probe,...state.used.map(c=>c?.part)].filter(Boolean))];
   if(linked.length)datasheets(linked,linked.some(p=>deviceSpec(p))&&!!o.manual.length,o);
   if(o.dynamic)mechanics(o);
   if(o.kind==="plate"||o.kind==="probe")sensorOptions(o);
   if(o.kind==="plate"){
     side.append(field("位置反馈板",select("位置反馈板",[["","无反馈"],...plates.filter(p=>!doc.items.some(t=>t!==o&&t.sensor===p.id)).map(p=>[p.id,p.label])],o.sensor,v=>change(()=>o.sensor=v))),
       field("追踪物体",select("追踪物体",[["","选择自由刚体"],...doc.items.filter(p=>p.dynamic).map(p=>[p.id,p.name+" · "+p.id])],o.target,v=>change(()=>o.target=v))),
       join(number(o,"servoNm","5 V 堵转扭矩 N·m",.01,80),number(o,"servoA","堵转电流 A",.05,50)),number(o,"limit","最大偏转 °",1,45,1),number(o,"slew","最大角速度 °/s",1,240,1),note("90° 为中位。X、Z 引脚输出对应坐标，HIT 表示物体在台面附近。位置板为理想化虚拟传感器。"));
   }
   if(!o.dynamic&&["box","lift","plate","belt"].includes(o.kind))side.append(btn("＋ 在上方放置小球",()=>cargo(o),"we-load"));
   if(isShape(o)&&!o.dynamic&&!o.hardware)side.append(field("运动方式",select("运动方式",Object.entries(actions),o.motion,v=>change(()=>{o.motion=v;autoBind(o); }))));
   const channels=slots(o);
   if(channels.length){
     const options=[["","未绑定"],...out.filter(x=>accepts(o).includes(x.type)).map(x=>[x.id,x.label+" · "+x.id])];
     channels.forEach((label,i)=>{
       const sel=select(label,options,o.inputs[i],id=>change(()=>o.inputs[i]=id));sel.disabled=!!o.hardware;sel.dataset.channel=i;side.append(field(label,sel));
     });
     if(options.length<2)side.append(note("接线图中没有匹配的执行器。返回工作台添加并接线后再选择。"));
     const error=model.states.get(o.id).error;if(error)side.append(el("p","we-warn",error+"，该物体不会运行。"));
   }
   if(o.kind==="probe"){
     if(!o.hardware)side.append(field("反馈至器件",select("反馈至器件",[["","未绑定"],...sensors.map(p=>[p.id,p.label+" · "+p.id])],o.sensor,id=>change(()=>o.sensor=id))));
     const s=model.states.get(o.id),key=s.probe?.model.key;
     if(s.error)side.append(el("p","we-warn",s.error));
     if(key==="pir")side.append(number(o,"rate","感应半径 m",.05,20));
     if(key==="water"||key==="float"){
       side.append(check(o,"geometricProbe","按探头安装高度感应"));
       if(o.geometricProbe){
         side.append(note(key==="float"?"水面到达浮球中心时闭合。高度 Y 为探头底部位置。":"按水面淹没探头的比例采样。高度 Y 为探头下端，高 Y 为有效长度。"));
         const tanks=doc.items.filter(t=>t.kind==="tank"&&tankCavity(t).valid&&!isBelow(doc,t.id,o.id));
         for(const t of tanks)side.append(btn("安装到"+t.name+(tanks.length>1?" · "+t.id:"")+"中部",()=>change(()=>{
           const cavity=tankCavity(t);
           o.parent=t.id;releaseMates(o);o.x=0;o.z=0;
           o.y=cavity.bottom+(cavity.h-o.h)/2;
         }),"we-load"));
       }else if(key==="float")side.append(number(o,"level","闭合液位 %",0,100,1));
     }
     side.append(note((["soil","water"].includes(key)?"将探头放在水箱范围内。":key==="line-sensor"?"安装到底盘上，探头经过黑线时输出低电平。":key==="pir"?"运行时拖动「移动目标」进出探头范围。":"探头按位置与环境条件取样。")+"只有正确供电、接线并读取的程序才会收到数据。"));
   }
   side.append(title("位置 · 米"),join(number(o,"x","X",-30,30),number(o,"y","高度 Y",o.parent?-30:0,20),number(o,"z","Z",-30,30)),number(o,"yaw","朝向 °",-360,360,5));
   if(!moving(o)&&!o.dynamic){
     const options=doc.items.filter(p=>!p.dynamic&&!isBelow(doc,p.id,o.id)).map(p=>[p.id,p.name+" · "+p.id]);
      side.append(field("安装到",select("安装到",[["","场地"],...options],o.parent,id=>change(()=>{
        if(o.parent!==id)releaseMates(o);
        attach(o,id);
      }))));
     if(o.parent)side.append(note("当前位置相对于所选物体，跟随它的位移和三轴旋转。"));
   }
   const roundBody=o.dynamic&&o.kind!=="box";
   const dims=[number(o,"w",roundBody?"直径":"宽 X",.001,20,.001)];
   if(!o.dynamic||o.kind!=="ball")dims.push(number(o,"h","高 Y",.001,20,.001));
   if(!roundBody)dims.push(number(o,"d","深 Z",.001,20,.001));
   const dimensions=join(...dims);
   side.append(title("尺寸 · 米"));
    if(o.hardware){
      for(const input of dimensions.querySelectorAll("input"))input.disabled=o.sizeLocked;
      side.append(btn(o.sizeLocked?"尺寸已锁定 · 点击校准":"锁定尺寸",()=>change(()=>o.sizeLocked=!o.sizeLocked),"we-load"))
    }
    side.append(dimensions);
    if(!o.hardware){
      const material=select("材料预设",[["","未指定 · 自建件按 ABS 估算"],...Object.entries(MATERIALS).map(([key,spec])=>[key,spec.label+" · "+spec.density+" kg/m³"])],o.material,v=>{
        const patch=materialPatch(o,v);
        change(()=>Object.assign(o,patch));
      });
      side.append(field("材料",material));
      const estimate=estimatedMass(o);
      if(estimate){
        const volume=volumeOf(o);
        const volText=volume>=.001?(volume*1e6).toFixed(1)+" cm³":(volume*1e9).toFixed(0)+" mm³";
        const massText=estimate.kg>=.01?estimate.kg.toFixed(3)+" kg":(estimate.kg*1000).toFixed(1)+" g";
        side.append(note("体积 "+volText+" · 估算质量 "+massText+"（"+estimate.source+"）"));
      }
    }
   const swatches=el("div","we-swatches");
   for(const c of colors){const b=btn("",()=>change(()=>o.color=c));b.setAttribute("aria-label","颜色 "+c);b.style.background=c;b.setAttribute("aria-pressed",String(c===o.color));swatches.append(b);}
   const picker=el("input");picker.type="color";picker.value=o.color;picker.setAttribute("aria-label","自选颜色");picker.onchange=()=>change(()=>o.color=picker.value);
   swatches.append(picker);side.append(swatches);
   if(channels.length&&!["screen","lamp","buzzer"].includes(o.kind)&&o.motion!=="glow"){
     side.append(title("物理参数"));
      if(o.kind==="tank"){
        if(o.fluidMode==="legacy"){
          side.append(
            number(o,"level","初始液位 %",0,100),
            number(o,"rate","注入 %/s",.01,100),
            number(o,"loss","流失 %/s",0,100),
            note("旧版百分比模型：流量不随液位高度或泵扬程变化。新项目默认使用体积流量模型。"),
            btn("启用体积流量模型",()=>change(()=>{
              Object.assign(o,{fluidMode:"volume",capacity:4,flow:24,maxHead:2.5,leak:.4});
            }),"we-load"),
          );
        }else{
          tankOptions(o);
        }
      }
     else if(o.kind==="flight"){
       side.append(number(o,"mass","总质量 kg",.001,500,.01));
       if(o.propCurve!=="apc97")side.append(number(o,"propD","桨直径 m",.04,1),join(number(o,"ct","推力系数 Ct",.01,.4,.005),number(o,"cp","功率系数 Cp",.005,.25,.001)));
       side.append(join(number(o,"maxRpm","11.1 V 转速 rpm",200,50000,100),number(o,"response","响应时间 s",.01,5)),join(number(o,"drag","阻力系数",0,4),number(o,"efficiency","电机效率",.05,1)),note("VBAT、GND 需接 3S 电池。单刚体、静推近似，不含自动调平、桨间干扰与前飞入流。"));
     }
     else{
       if(o.propulsion)side.append(number(o,"thrust","满输出推力 N",.001,1000,.01),number(o,"elevation","推力仰角 °",-90,90,1));
       else if(o.kind==="rover")side.append(number(o,"rate","满速 m/s",.15,4),number(o,"track","轮距 m",.12,1));
       else if(o.kind==="fan"||o.motion==="spin")side.append(deviceSpec(state.used[0]?.part)?.motor?note("转速由电机端电压、传动与负载共同决定。"):number(o,"rate","满速 rpm",.01,1000));
       else if(o.kind==="lift"||["slide","rise"].includes(o.motion)){
         side.append(number(o,"travel","满行程或每转距离 m",.01,20));
         if(!["step","joint"].includes(model.states.get(o.id).used[0]?.type))side.append(number(o,"rate","满速 m/s",.01,20));
        }else if(o.kind==="belt")side.append(number(o,"rate","带速 m/s",.01,10));
        side.append(number(o,"response","响应时间 s",.01,5),check(o,"reverse","反向安装"));
        if(o.kind==="rover"){
          const drive=select("驱动模型",[["kinematic","差速运动学（默认）"],["rapier","Rapier 车轮/悬挂（试验）"]],o.driveModel==="rapier"?"rapier":"kinematic",v=>{
            change(()=>{o.driveModel=v==="rapier"?"rapier":"kinematic";});
          });
          drive.dataset.driveModel="";
          side.append(field("驱动模型",drive));
          if(o.driveModel==="rapier"){
            side.append(
              join(number(o,"mass","底盘质量 kg",.05,50,.05),number(o,"wheelMass","单轮质量 kg",.005,2,.005)),
              join(number(o,"suspensionK","悬挂刚度 N/m",10,5000,10),number(o,"suspensionC","悬挂阻尼 N·s/m",0,200,.5)),
              join(number(o,"suspensionTravel","悬挂行程 m",0,.3,.005),number(o,"incline","初始俯仰角 °",-30,30,.5)),
               join(number(o,"wheelTorque","轮端扭矩上限 N·m",.001,10,.01),number(o,"rollResist","滚动阻力系数",0,.3,.005)),
               check(o,"balance","自平衡辅助（PD 俯仰 + 阻尼）"),
               check(o,"supportSkids","加装防倾滑撬（前后各一 · 刚性低摩擦支撑）"),
               ...(o.supportSkids?[number(o,"skidReach","滑撬前后外伸（×车长）",.1,.47,.01)]:[]),
               note("Rapier 多刚体：底盘是自由刚体，两只轮胎各自独立转动，并用竖向悬挂（棱柱导轨 + 轮轴铰链）连接底盘；驱动力来自轮胎与地面的接触摩擦，因此会真实地点头、侧倾和打滑。两轮同轴，不开自平衡会前后倾倒；打开后会主动回正（直线时附带偏航阻尼，差速指令会减弱阻尼）。每次运行从摆放姿态重新开始。"
                 +(o.supportSkids?"防倾滑撬是前后各一的刚性小球支撑（不是驱动轮）：它们与左右主轮组成四接触点，使底盘不开自平衡也能站立、直行和差速转向。滑撬外伸越大，静止时的仰角越小；只限制前后倾覆，不防止侧翻。":"")),
            );
          }else{
            side.append(note("轮胎附着上限：有效摩擦 μ 取地面与轮胎摩擦系数的均值，最大纵向加速度 μg、转向角速度上限 μg/|v|。超过上限的驱动会显示为轮胎滑移；仍为带附着约束的差速运动学，不是独立多刚体轮胎。"));
          }
        }
      }
   }
   if(channels.length&&model.states.get(o.id).used.some(c=>c?.type==="wheel"))motorOptions(o);
   if(!moving(o)&&!o.dynamic)side.append(check(o,"solid","参与碰撞与承载"));
   if(o.solid||o.dynamic||moving(o)){
     side.append(title("接触属性"),join(number(o,"friction","摩擦系数",0,2,.05),number(o,"bounce","恢复系数",0,1,.05)));
   }
   if(!moving(o))side.append(join(number(o,"incline","绕 Z °",-360,360,1),number(o,"bank","绕 X °",-360,360,1)));
   const remove=btn(o.hardware?"收回到清单":"删除",drop,"we-danger");remove.dataset.delete="";
   side.append(join(btn("复制",copy),remove));
 }

 function renderTree(){
   tree.replaceChildren();
   const query=q("[data-filter]").value.trim().toLowerCase();
   function visit(parent,depth){
     for(const item of doc.items.filter(o=>o.parent===parent)){
       const part=A.items.find(p=>p.id===item.hardware);
       if([item.name,item.hardware,item.id,item.kind,part?.model.key,part?.label,...item.inputs].join(" ").toLowerCase().includes(query)){
         const b=btn("",event=>tools.pick(item.id,event.shiftKey));b.dataset.obj=item.id;b.setAttribute("aria-pressed",String(tools.marked(item.id)));
         b.title=item.name+" · "+item.id+(parent?" · 安装到 "+lookup(parent).name:"");
         b.style.paddingLeft=(8+Math.min(depth,5)*10)+"px";
         const dot=el("i");dot.style.background=item.color;
         b.append(dot,el("span",null,(parent?"↳ ":"")+item.name),el("small",null,item.hardware?.replace("part-","#")||item.id));tree.append(b);
       }
       visit(item.id,depth+1);
     }
   }
   visit("",0);
   if(!tree.children.length)tree.append(note(query?"没有匹配的零件":"暂无物体"));
 }
 function sync(){
   const o=current();
   flightHud(o);
   if(A.example==="quad"){
     const n=doc.items.find(item=>item.kind==="flight"&&item.hardware)?.rotorLayout.length;
     q(".stage-title strong").textContent=n&&n!==4?n+" 桨多旋翼 · 虚拟试飞":A.title||"未命名项目";
   }
   stage.classList.toggle("we-running",active);q("[data-play]").textContent=active?"■ 停止演示":"▶ 运行项目";
   q("[data-undo]").disabled=active||!history.length;q("[data-redo]").disabled=active||!future.length;
   q("[data-camera=focus]").disabled=!o;
   const showCircuit=circuitMode&&A.items.length>0;
   q(".we-empty").hidden=!!doc.items.length||active||showCircuit;
   q("[data-camera=focus]").hidden=q("[data-camera=top]").hidden=showCircuit;
   q(".we-circuit")?.remove();wiring=null;
   if(showCircuit){
     const card=el("section","we-circuit");
     const head=el("section","we-circuit-head");
     head.append(el("strong",null,"直流电路"),el("small",null,A.items.length+" 个器件 · 滚轮缩放，拖动查看"));
     card.append(head);area.after(card);
     wiring=circuitView(A,card);
     card.append(active?el("div"):note(temperatureDemo?"点击「运行项目」对照 OUT 电压和串口读数。可在「场地与环境」中改变气温。":"点击「运行项目」查看电流、电压和功率。需要修改接线时，请返回工作台。"));
   }
   q(".we-tree-head span").textContent=doc.items.length+" / "+capacity;
   renderTree();
   const scroll=side.dataset.target===selected+active?side.scrollTop:0;
   side.dataset.target=selected+active;side.replaceChildren();
   if(active){
     side.append(title(passive?"物理与电路":"项目联动"),note(passive?"独立仿真 · 未启动主控程序":A.controller+" · 程序运行中"));
     const pause=btn(paused?"继续":"暂停",()=>{paused=!paused;last=performance.now();pause.textContent=paused?"继续":"暂停";display();});
     pause.dataset.physicsPause="";
     if(model.physics){
       const loads=doc.items.filter(o=>o.dynamic||o.kind==="flight"||o.driveModel==="rapier");
       const tools=el("section","we-physics");

       const target=select("受力物体",loads.map(o=>[o.id,o.name]),loads.find(o=>o.id===selected)?.id||loads[0].id,()=>{});
       const push=(x,z)=>{if(!paused)model.physics.push(target.value,x,z);else message("请先继续仿真。");};
       const force=el("input");force.type="number";force.value=".06";force.min=.001;force.max=5;force.step=.001;
       const strength=()=>clamp(force.valueAsNumber||.06,.001,5);
       const info=el("div","we-physics-info");
       tools.append(join(el("b",null,"Rapier 3D"),pause),info,field("受力物体",target),field("施加冲量 N·s",force),
         join(btn("−X",()=>push(-strength(),0)),btn("+X",()=>push(strength(),0)),btn("−Z",()=>push(0,-strength())),btn("+Z",()=>push(0,strength()))));
       if(loads.every(o=>o.link==="gear"||o.kind==="flight")){
         tools.replaceChildren(join(el("b",null,"Rapier 3D"),pause),info);
       }
       side.append(tools);
       for(const t of model.energy.flights){
         const faults=el("div","we-rotor-faults");
         faults.dataset.craft=t.o.id;
         t.cutRotors??=new Set();
         for(const [i,m] of t.o.rotorLayout.entries()){
           const toggle=btn("",()=>{
             if(t.cutRotors.has(i))t.cutRotors.delete(i);else t.cutRotors.add(i);
             update();display();
           });
           function update(){
             const cut=t.cutRotors.has(i);
             toggle.setAttribute("aria-pressed",String(cut));
             toggle.replaceChildren((cut?"恢复":"断开")+" "+(i+1)+" · "+rotorPins[m.channel],el("small",null,"— rpm"));
           }
           toggle.dataset.cutRotor=i;update();faults.append(toggle);
         }
         tools.append(el("b",null,(model.energy.flights.length>1?t.o.name+" · ":"")+"单桨断电实验"),faults,note("只切断所选电机，停止演示后复位。"));
       }
     }else side.append(pause);
     if(doc.roomAir)roomControls();
     const inputs=el("section","remote-pad we-remote");inputs.dataset.localRemote="";
     side.append(inputs);
     model.meters?.mount(side,A.example==="dyno"||!!model.energy.flights.length||passive||model.energy.checks.some(c=>c.spec.thermal));
     side.append(title("物体状态"),el("div","we-feedback"),title("串口与输出"),el("pre","we-serial"));climate();
    }else if(o)properties(o);
    else{
      const grips=[["concrete","干燥混凝土",.8],["wood","木地板",.55],["rubber","橡胶防滑垫",1],["wet","湿瓷砖",.28],["ice","结冰路面",.04],["sand","压实砂土",.7]];
      const gripMatch=grips.find(g=>Math.abs(g[2]-doc.floor)<.0005);
      const grip=select("地面材质预设",[["","自定义 / 保持当前数值"],...grips.map(([k,label,v])=>[k,label+" · μ "+v])],gripMatch?.[0]||"",v=>{
        const picked=grips.find(g=>g[0]===v);
        if(picked)change(()=>{doc.floor=picked[2];});
      });
      grip.dataset.floorPreset="";
      side.append(title("场地设置"),join(number(doc,"width","宽度 m",5,48,.5),number(doc,"depth","深度 m",4,48,.5)),check(doc,"snap","移动时吸附 0.1 m 网格"));
      side.append(title("刚体物理"),field("地面材质",grip),join(number(doc,"gravity","重力 m/s²",0,30,.1),number(doc,"floor","地面摩擦 μ",0,2,.05),number(doc,"slope","等效坡度 °",0,30,.5)),
        note("地面材质只改变动摩擦/附着系数：它限制自由刚体的接触摩擦，也限制两轮车的加速、制动和转向；不模拟湿滑水膜或轮胎磨损。等效坡度把 Rapier 世界的重力向 −X 倾斜（+X 为上坡），对自由刚体和「Rapier 车轮/悬挂」生效，差速运动学不读坡度。球体、长方体和圆柱可设为自由刚体，也能绑定电机施加推力。"));
     datasheets(A.items);powerOptions();climate();
     side.append(title("项目器件"),note(A.controller+" · "+out.length+" 个输出 · "+(sensors.length+plates.length)+" 个探头"));
     const info=el("details","we-info");info.append(el("summary",null,"查看器件与联动能力"));
     for(const p of A.items){
       const count=out.filter(o=>o.id.startsWith(p.id+"-")).length;
       info.append(note(p.label+"　"+(count?count+" 路输出":plates.includes(p)?"双轴位置反馈":senses(p)||"无独立场景模型")));
     }
     side.append(info,note("场景只能读取工作台支持的器件输出。电源、驱动器等通过电路间接参与。未支持的器件不会产生模拟动作。"));
     if(doc.items.length)side.append(btn("清空场地",()=>{change(()=>doc.items=[]);message("场地已清空，可撤销。");},"we-danger"));
   }
   if(active)datasheets(A.items);
   side.scrollTop=scroll;tools.sync();
 }
 function display(){
   if(!model)return;
   q("[data-state]").textContent=(active?(paused?"已暂停":wiring?"直流电路":passive?"刚体物理":"项目联动")+" · "+model.time.toFixed(1)+" s":doc.width+" × "+doc.depth+" m · "+doc.items.length+" 个物体")+(view?.flat?" · 平面":"");
   if(!active)return;
   q(".we-flight-hud")?.refresh?.();
   model.meters?.draw();
   if(model.air){
     const {temperature,flow,net,valid}=model.air;
     q(".we-air-data").textContent="室温 "+f(temperature)+" °C · 换气 "+f(flow,0)+" m³/h\n"+
       (!doc.roomAir.scale?"固定室温":!valid?"空气密度为零，暂停换热":"净热流 "+(net>0?"+":"")+f(net,0)+" W · "+(net>0?"升温":net<0?"降温":"热平衡"));
   }
   for(const group of all("[data-craft]")){
     const t=model.states.get(group.dataset.craft);
     [...group.children].forEach((button,i)=>{
       const lost=t.lostPins?.[t.o.rotorLayout[i].channel];
       button.lastChild.textContent=lost?"PWM 无信号":f(t.rotors?.[i],0)+" rpm";
     });
   }
   const panel=q(".we-circuit div");
   if(panel){panel.replaceChildren();
     if(!passive&&A.serial()){
       const port=el("div","we-reading");port.dataset.reading="serial";port.append(el("b",null,A.controller),el("span",null,A.serial()));panel.append(port);
     }
     for(const row of side.querySelectorAll("[data-reading=source],[data-reading=branch],[data-reading=meter],[data-reading=supply-check]"))panel.append(row.cloneNode(true));
   }
   const list=q(".we-feedback");list.replaceChildren();
   const info=q(".we-physics-info");
   if(info){
     info.replaceChildren();
     for(const t of model.states.values()){
       if(t.o.kind!=="plate")continue;
       const row=el("div",t.dropped?"we-warn":"");
       row.dataset.onPlate=String(!!t.inside);
       row.textContent=t.o.name+" · "+(!t.hasCargo?"未选择载荷":t.dropped?"发生掉落":t.inside?"在台面上":"离开台面");
       info.append(row);
       if(t.hasCargo)info.append(el("div",null,"距中心 "+(100*t.offset).toFixed(1)+" cm · 峰值 "+(100*t.peak).toFixed(1)+" cm"));
       info.append(el("div",null,"X "+(t.slope*180/Math.PI).toFixed(1)+"°　Z "+(t.bank*180/Math.PI).toFixed(1)+"°"));
     }
     for(const t of model.states.values())if(t.rigid){
       const o=t.o;
       const text=o.link==="gear"?o.name+" · "+o.teeth+" 齿　"+((t.axialSpeed||0)*30/Math.PI).toFixed(1)+" rpm":
         o.kind==="flight"?"高度 "+Math.max(0,t.y).toFixed(2)+" m · 竖直推力 "+f(t.vertical)+" N · 垂速 "+f(t.verticalSpeed)+" m/s":
         o.name+" · "+(t.hit||"空中")+"\n高度 "+Math.max(0,t.y+o.h/2).toFixed(2)+" m · "+t.speed.toFixed(2)+" m/s";
       const value=el("div",null,text);
       value.dataset.payload=t.o.id;info.append(value);
       if(o.kind==="flight"){
         info.append(el("div",null,"水平推力 "+f(t.horizontal)+" N · 偏航力矩 "+f(t.rotorMoment?.y,3)+" N·m"));
         if(t.propOutside)info.append(el("div","we-warn","有桨超出实测转速范围，沿用端点系数。"));
       }
     }
   }
   for(const s of model.states.values()){
     if(!s.used.length&&!s.error&&!s.probe)continue;
     const line=el("div");line.append(el("b",null,s.o.name),el("span",s.error||s.missing?"we-warn":null,s.error||(s.probe?"环境输入 · "+s.signal:s.contact?"发生碰撞":s.signal||"等待输出")));
     list.append(line);
   }
   const remote=q(".we-remote");
   const knobs=A.example==="quad"?A.items.filter(p=>p.model.key==="pot10k"):[];
   A.renderRemoteControls(remote,A.controls().map(c=>{
     const i=knobs.findIndex(p=>c.id===p.id+"-level");
     return i>=0?{...c,name:["升力 (%)","前后 · 50 回中","左右 · 50 回中"][i]||c.name}:c;
   }),A.applyInput);
   q(".we-serial").textContent=(A.serial()||A.monitor().map(r=>r.join(" ")).join("\n")||"暂无输出").slice(-380);
   A.refresh();
 }
 function clearSignals(){
   A.levels.clear();A.climate.clear();A.surface(null);A.refreshParts();
 }
 function stop(){
   active=false;paused=false;model.physics?.dispose();A.stop();clearSignals();model=prepare(doc,A);sync();display();message("");
 }
 async function run(){
   if(loading)return;
   if(active){stop();return;}
   const circuit=branchParts(A).length||A.items.some(p=>p.model.volts||p.model.key==="usb5v"||deviceSpec(p)?.rails);
   if(!doc.items.length&&!circuit){message("先从接线图添加器件或放置场景物体。");return;}
   view?.inspect?.("");palette.hidden=true;model=prepare(doc,A);
   passive=![...model.states.values()].some(s=>(!s.error&&(s.used.length||s.probe))||(s.o.kind==="plate"&&plates.some(p=>p.id===s.o.sensor)));
   if(A.controller==="无主控"&&circuit&&[...model.states.values()].every(t=>t.used.every(c=>!c||c.type==="wheel")))passive=true;
   if(temperatureDemo&&A.controller!=="无主控")passive=false;
   if(passive&&!circuit&&!doc.items.some(o=>o.dynamic||o.kind==="flight"||o.driveModel==="rapier")){
      message("没有已绑定的器件。请添加执行器、探头或自由刚体。");return;
   }
   loading=true;
   q("[data-play]").disabled=true;
   const layout=q(".we-layout");layout.inert=true;
   const needsPhysics=doc.items.some(o=>o.dynamic||o.kind==="flight"||o.driveModel==="rapier");
   message(needsPhysics?"正在载入刚体物理引擎…":"正在启动项目…");
   try{
     if(needsPhysics){
       const {createPhysics}=await import("./world-physics.js");
       if(closed)return;
       model.physics=createPhysics(model);
     }
     model.energy=createEnergy(model);model.meters=instruments(model);
     advanceScene(model,0);
     if(!passive&&!A.start(true)){const why=A.status();stop();message(why||"请先在工作台烧录可运行的程序。");return;}
     if(doc.items.some(o=>o.kind==="rover"))view?.view?.("reset");
     active=true;accum=0;last=performance.now();persist();
     stage.dataset.drawer="";sync();display();
   }catch(e){
     const engineFailed=needsPhysics&&!model.physics;
     console.error(e);stop();message(engineFailed?"物理引擎启动失败，请检查浏览器是否支持 WebAssembly。":"项目启动失败，请检查接线和程序。");return;
   }finally{loading=false;layout.inert=false;q("[data-play]").disabled=false;}
   message(wiring&&passive?"根据工作台接线计算电路，未启动主控程序。":passive?"正在计算电路与物理运动，未启动主控程序。":A.example==="balance"?"观察小球与台面中心的距离。可向球施加冲量，测试程序能否纠偏。":A.example==="quad"?"调整升力，观察竖直推力与偏航。摇杆回中只取消差动指令。":A.example==="room"?"拖动橙色人物进出感应区，或将气温调到 27 °C 以下。程序约每 2 秒更新。":"由接线图和当前程序驱动，未绑定的物体保持不动。");
 }
 function snapshot(){
   if(!model)return;
   return {mode:"world",live:active,width:doc.width,depth:doc.depth,shapes:[...model.states.values()].sort((a,b)=>(a.y+a.o.h)-(b.y+b.o.h)).map(s=>
     [round(s.x),round(s.z),s.o.w,s.o.d,round(s.yaw),s.v||s.level>0&&s.o.kind==="tank"||s.signal&&s.signal!=="0%"?1:0,+(selected===s.o.id),s.o.color,s.o.name.slice(0,26),s.o.kind])};
 }
 function flatView(){
   if(closed)return;
   canvas=el("canvas");area.replaceChildren(canvas);canvas.setAttribute("aria-label","自由场景平面图");
   const pt=e=>{
     const b=canvas.getBoundingClientRect(),unit=Math.min(b.width/(doc.width+.8),b.height/(doc.depth+.8));
     return [(e.clientX-b.left-b.width/2)/unit,(e.clientY-b.top-b.height/2)/unit];
   };
   view={flat:true,render:()=>drawMap(canvas,snapshot()),point:pt,pick:e=>{
     const [x,z]=pt(e);
     return [...model.states.values()].reverse().sort((a,b)=>b.y+b.o.h-a.y-a.o.h).find(s=>{
       const c=Math.cos(s.yaw),d=Math.sin(s.yaw),dx=x-s.x,dz=z-s.z;
       return Math.abs(dx*c+dz*d)<s.o.w/2+.05&&Math.abs(dz*c-dx*d)<s.o.d/2+.05;
     })?.o.id;
   }};
   message("当前浏览器使用平面视图，可拖动物体、设置参数。");
 }
 function animate(now){
   if(closed)return;
   const dt=clamp((now-last)/1000,0,.16);last=now;
   if(active&&!passive&&!A.running()){const why=A.status();stop();message(why);}
   if(active&&!paused&&!document.hidden){
     accum+=dt;
     while(accum>=1/120){
       try{advanceScene(model,1/120);model.meters.sample();}
       catch(e){console.error(e);stop();message("仿真已停止。"+e.message);break;}
       accum-=1/120;
       if(!passive&&!A.running())break;
     }
   }
   if(now>paintAt){display();paintAt=now+175;}
   if(view&&now>drawAt){view.render(model,selected);tools.project();drawAt=now+1000/(active||drag?45:24);}
   frame=requestAnimationFrame(animate);
 }
 function bindCanvas(){
   area.onpointerdown=e=>{
     if(!view||drag||!area.firstChild)return;
     if(view.pan&&(e.button===1||e.button===0&&(e.ctrlKey||e.metaKey))){
       e.preventDefault();area.setPointerCapture(e.pointerId);
       drag={pan:true,pointer:e.pointerId,x:e.clientX,y:e.clientY};return;
     }
     if(e.button!==0)return;
     palette.hidden=true;stage.dataset.drawer="";area.setPointerCapture(e.pointerId);
     const id=view.pick(e),s=model.states.get(id);
     if(view.inspecting){
       drag={id,move:false,x:e.clientX,y:e.clientY,pointer:e.pointerId,dirty:false};return;
     }
     if(!active&&tools.begin(id,e))return;
     const move=s&&(!active||s.o.kind==="person");
     drag={id,move,x:e.clientX,y:e.clientY,pointer:e.pointerId,dirty:false};
     if(move){
       const [x,z]=view.point(e,s.y);drag.dy=s.y;drag.dx=s.x-x;drag.dz=s.z-z;
       selected=id;tools.single();
     }
   };
   area.onpointermove=e=>{
     if(tools.move(e))return;
     if(!drag||drag.pointer!==e.pointerId)return;
     const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
     if(!drag.dirty&&Math.hypot(dx,dy)<3)return;
     if(!drag.dirty&&drag.move&&!active)checkpoint();
     drag.x=e.clientX;drag.y=e.clientY;drag.dirty=true;
     if(drag.pan){view.pan(dx,dy);return;}
     if(!drag.move){view.orient?.(dx,dy);return;}
     const s=model.states.get(drag.id);if(!s)return;
     const [x,z]=view.point(e,drag.dy),parent=model.states.get(s.o.parent),yaw=parent?.yaw||0;
     const px=clamp(x+drag.dx,-doc.width/2,doc.width/2)-(parent?.x||0);
     const pz=clamp(z+drag.dz,-doc.depth/2,doc.depth/2)-(parent?.z||0);
     const snap=v=>doc.snap?Math.round(v*10)/10:round(v);
      s.o.x=snap(px*Math.cos(yaw)+pz*Math.sin(yaw));s.o.z=snap(pz*Math.cos(yaw)-px*Math.sin(yaw));
      if(!active&&(s.o.mate||s.o.mates?.length))releaseMates(s.o);
      if(s.vehicle){s.vehicle.x=s.o.x;s.vehicle.z=s.o.z;}
     reposition(model);
   };
   area.onpointerup=area.onpointercancel=e=>{
     if(tools.end(e))return;
     if(!drag||drag.pointer!==e.pointerId)return;
     const d=drag;drag=null;if(d.pan)return;
     if(d.move&&d.dirty){if(!active)commit();else sync();}
     else if(!d.dirty)selectObject(d.id);
   };
   area.onwheel=e=>{e.preventDefault();view?.zoom?.(Math.exp(-e.deltaY*.001));};
 }
 async function load(){
   canvas=el("canvas");canvas.setAttribute("aria-label","三维场景画布");area.append(canvas);
   try{
     const {sceneView}=await import("./world-view.js");if(closed)return;
     view=sceneView(canvas);
     if(A.example==="quad"&&current()?.kind==="flight"){
       view.view("focus");view.zoom(canvas.clientWidth<500 ? .66 : 1.1);
     }
     if(doc.items.length===8&&doc.items.some(o=>o.kind==="rover"&&o.hardware&&doc.items.filter(c=>c.parent===o.id).length===6)&&doc.items.every(o=>o.parent||Math.hypot(o.x,o.z)<1.6))view.zoom(4.25);
     view.render(model,selected);
     canvas.addEventListener("webglcontextlost",flatView,{once:true});
   }catch{flatView();}
 }
 const tools=modeling({
   stage,A,legacy,q,el,btn,note,join,field,select,title,message,number,side,place,attach,change,selectObject,bring,exit,
   current,lookup,get selected(){return selected},get view(){return view},get doc(){return doc},
   get model(){return model},get active(){return active||loading},lifecycle,
   choose:id=>{selected=id},reset:()=>{drag=null;sync()},commit,checkpoint,refresh:()=>{
     for(const {vehicle,o} of model.states.values())if(vehicle)Object.assign(vehicle,{x:o.x,z:o.z,yaw:o.yaw*Math.PI/180});
     reposition(model);
   },
   toggleCircuit:()=>{circuitMode=!circuitMode;sync()},get circuit(){return circuitMode}
 });
 function init(){
   q(".stage-title strong").textContent=A.title||"未命名项目";
   q("[data-back]").onclick=exit;
   q("[data-modes]").append(select("场景模式",[["world","自由装配"],...Object.entries(modes).map(([k,v])=>[k,"预设 · "+v])],"world",A.transition));
   q("[data-play]").onclick=run;q("[data-share]").onclick=()=>A.share(true);
    q("[data-add]").onclick=q("[data-begin]").onclick=q("[data-hide]").onclick=library;
    q("[data-import]").onclick=()=>tools.inventory();
    q("[data-review]").onclick=()=>tools.designReview();
   q("[data-undo]").onclick=()=>travel(history,future);q("[data-redo]").onclick=()=>travel(future,history);
   q("[data-env]").onclick=()=>{selectObject("");stage.dataset.drawer="side";};
   for(const b of all("[data-camera]"))b.onclick=()=>{
     if(b.dataset.camera==="normal"){view?.inspect?.("");tools.sync();}
     (wiring||view)?.view?.(b.dataset.camera);
   };
   q("[data-plus]").onclick=()=>(wiring||view)?.zoom?.(1.25);q("[data-minus]").onclick=()=>(wiring||view)?.zoom?.(.8);
   q("[data-list]").onclick=()=>{palette.hidden=true;stage.dataset.drawer=stage.dataset.drawer==="list"?"":"list";};
   q("[data-props]").onclick=()=>{palette.hidden=true;stage.dataset.drawer=stage.dataset.drawer==="side"?"":"side";};
   q("[data-filter]").oninput=renderTree;q("[data-query]").oninput=listKinds;
   window.addEventListener("keydown",e=>{
     if(A.sharing()||e.target.matches("input,textarea,select"))return;
     if(loading||tools.key(e))return;
     if(e.key==="Escape"){palette.hidden=true;stage.dataset.drawer="";return;}
     if(active)return;
     if((e.ctrlKey||e.metaKey)&&e.code==="KeyZ"){e.preventDefault();e.stopImmediatePropagation();e.shiftKey?travel(future,history):travel(history,future);}
     if(e.key==="Delete"){e.preventDefault();e.stopImmediatePropagation();drop();}
   },{capture:true,signal:lifecycle.signal});
   document.addEventListener("visibilitychange",()=>{if(document.hidden&&active){stop();message("页面进入后台，演示已停止。");}},{signal:lifecycle.signal});
   const delta=startAssembly();tools.review(delta);
    model=prepare(doc,A);sync();display();bindCanvas();load();frame=requestAnimationFrame(animate);q("[data-back]").focus();if(delta.length===1&&delta[0].startsWith("接线更新"))message(delta[0]);else if(delta.length)tools.inventory();
  }
 function exit(){
   if(closed)return;closed=true;cancelAnimationFrame(frame);lifecycle.abort();clearTimeout(toastTimer);
   tools.dispose();if(active)stop();view?.dispose?.();A.share(false);stage.remove();A.root.removeAttribute("data-stage");
   for(const n of excluded){n.inert=false;delete n.dataset.stageInert;}
   A.close();
 }
 return {init,exit,snapshot,idle:()=>!active||passive||paused,sensing:id=>active&&A.levels.has(id),onInput:()=>active&&!paused&&!passive,revoke:()=>{if(A.hasDrive())A.drive("stop");}};
}


// All measurements come from the current fixed-step simulation, never the render clock.

const f=(x,p=2)=>Number.isFinite(x)?x.toFixed(p).replace(/^-0(\.0+)?$/,"0$1"):"—";
export function instruments(scene){
 const {A,energy:e}=scene;
 const records=[],series=[];
 const add=(name,unit,read)=>series.push({name,unit,read});
 if(scene.air){
   add("室内气温","°C",()=>scene.air.temperature);
   add("室外气温","°C",()=>scene.doc.roomAir.outdoor);
   add("换气量","m³/h",()=>scene.air.flow);
   add("净热流","W",()=>scene.air.net);
   add("室温时间倍率","×",()=>scene.doc.roomAir.scale);
 }
 const sources=e.sources.slice().sort((a,b)=>Number(b.cell)-Number(a.cell));
 for(const m of e.motors){
   const label=m.c.label;
   add(label+" 转速","rpm",()=>m.rpm);add(label+" 电流","A",()=>m.amps);
   if(A.items.some(p=>deviceSpec(p)?.bridge))add(label+" 桥路压降","V",()=>m.lossV);
   add(label+" 扭矩","N·m",()=>m.torque);add(label+" 绕组","°C",()=>m.temperature);
 }
 for(const c of e.checks){
   add(c.p.label+" 电源","V",()=>c.volts??NaN);
   if(c.spec.thermal)add(c.p.label+" OUT","mV",()=>c.outV==null?NaN:1000*c.outV);
 }
 for(const t of e.flights){
   add("总升力","N",()=>t.lift);add("飞行高度","m",()=>t.y);add("垂直速度","m/s",()=>t.verticalSpeed);
   add("机身偏航反扭矩","N·m",()=>t.yawTorque);
   add("竖直推力","N",()=>t.vertical);add("水平推力","N",()=>t.horizontal);
   add("机身偏航力矩","N·m",()=>t.rotorMoment?.y);add("偏航角速度","°/s",()=>t.yawRate);
   add("机身滚转力矩","N·m",()=>t.rotorMoment?.x);add("机身俯仰力矩","N·m",()=>t.rotorMoment?.z);
   add("旋翼电功率","W",()=>t.electricPower);
   if(t.o.propCurve==="apc97")add("超出静推数据范围","0/1",()=>Number(t.propOutside));
   for(let i=0;i<t.o.rotorLayout.length;i++){
     add("桨 "+(i+1),"rpm",()=>t.rotors?.[i]);
     add("桨 "+(i+1)+" 升力","N",()=>t.rotorLift?.[i]);
   }
 }
 for(const s of sources){
   add(s.label+" 端电压","V",()=>s.voltage);add(s.label+" 放电电流","A",()=>s.current);
   if(s.cell)add(s.label+" 电量","%",()=>s.soc);
 }
 for(const b of e.branches){
   if(b.meter){
     add(b.name+" 测量电流","mA",()=>b.reading?b.reading.current*1000:NaN);
     if(b.meter.hall){add(b.name+" OUT","V",()=>b.reading?.outV);continue;}
     add(b.name+" 负载电压","V",()=>b.reading?.bus);
     add(b.name+" 负载功率","W",()=>b.reading?.power);
     continue;
   }
   add(b.name+" 电压","V",()=>b.voltage);add(b.name+" 电流","mA",()=>b.current*1000);
   add(b.name+" 功率","W",()=>b.power);
 }
 for(const t of scene.states.values()){
   if(t.o.dynamic){
     add(t.o.name+" 高度","m",()=>t.y+t.o.h/2);add(t.o.name+" 速度","m/s",()=>t.speed);
     if(t.o.link)add(t.o.name+" 角速度","rad/s",()=>t.axialSpeed);
    }
    if(t.o.kind==="plate")add(t.o.name+" 偏移","cm",()=>100*t.offset);
    if(t.o.kind==="tank"&&t.o.fluidMode==="volume"&&!t.error){
      add(t.o.name+" 体积","L",()=>t.level/100*(t.capacity??t.o.capacity));
      add(t.o.name+" 净流量","L/min",()=>t.flow==null?NaN:t.flow-t.leakFlow-t.overflow);
      add(t.o.name+" 液位高度","m",()=>t.level*t.cavity.h/100);
      add(t.o.name+" 进水","L/min",()=>t.flow);
      add(t.o.name+" 泄漏","L/min",()=>t.leakFlow);
      if(t.o.usePipe)add(t.o.name+" 管路损失","m",()=>t.pipeLoss);
      add(t.o.name+" 溢流","L/min",()=>t.overflow);
      add(t.o.name+" 累计溢出","L",()=>t.spilled);
    }
    if(t.vehicle){
      add(t.o.name+" 车速","m/s",()=>t.vehicle.speed);
      if(t.o.kind==="rover")add(t.o.name+" 轮胎滑移","%",()=>100*(t.vehicle.slip||0));
      if(t.o.kind==="rover"&&t.o.driveModel==="rapier"){
        add(t.o.name+" 俯仰角","°",()=>t.vehicle.pitch*180/Math.PI);
        add(t.o.name+" 左轮转速","rpm",()=>t.vehicle.wheelOmega[0]*60/(2*Math.PI));
        add(t.o.name+" 右轮转速","rpm",()=>t.vehicle.wheelOmega[1]*60/(2*Math.PI));
        add(t.o.name+" 左轮滑移率","%",()=>100*t.vehicle.wheelSlip[0]);
        add(t.o.name+" 右轮滑移率","%",()=>100*t.vehicle.wheelSlip[1]);
        add(t.o.name+" 左悬架压缩","mm",()=>1000*t.vehicle.compression[0]);
        add(t.o.name+" 右悬架压缩","mm",()=>1000*t.vehicle.compression[1]);
        add(t.o.name+" 平衡力矩","N·m",()=>t.vehicle.controlTorque);
        if(t.o.supportSkids){
          add(t.o.name+" 后滑撬支反力","N",()=>t.vehicle.skidLoad[0]);
          add(t.o.name+" 前滑撬支反力","N",()=>t.vehicle.skidLoad[1]);
        }
      }
    }
    if(t.probe&&deviceSpec(t.probe)?.sensing?.rh)add(t.o.name+" 湿度","%RH",()=>A.climate.get(t.probe.id)?.rh);
   if(t.probe)add(t.o.name+" 采样","",()=>A.levels.get(t.probe.id)??(t.probe.model.key==="bh1750"?A.climate.get(t.probe.id)?.lux:A.climate.get(t.probe.id)?.temp));
 }
 let next=.1,idx=0,chart,plot,list,alert,points=[];
 if(!scene.doc.items.length&&e.branches.some(b=>b.meter))idx=Math.max(0,series.findIndex(s=>s.name.endsWith(" 测量电流")));
 else if(e.flights.length)idx=series.findIndex(s=>s.name===(e.flights[0].o.rotorLayout.some(m=>m.tilt)?"机身偏航力矩":"竖直推力"));
 else if(e.checks.some(c=>c.spec.thermal))idx=Math.max(0,series.findIndex(s=>s.name.endsWith(" OUT")));
 function sample(){
   if(scene.time+1e-8<next)return;
   next+=.1;
   records.push([+scene.time.toFixed(3),...series.map(s=>{const v=s.read();return Number.isFinite(v)?+v.toFixed(6):null})]);
   if(records.length>3600)records.shift();
 }
 function exportData(){
   const esc=text=>'"'+String(text).replace(/^[=+@\-\s]/,"'$&").replaceAll('"','""')+'"';
   const header=["time_s",...series.map(s=>esc(s.name+" "+s.unit))].join(",");
   A.download("\uFEFF"+[header,...records.map(row=>row.join(","))].join("\r\n"),"physics.csv","text/csv");
 }
 function mount(side,expanded){
   const d=el("details","we-meter");d.open=expanded;
   d.append(el("summary",null,"电路与物理读数"));
   alert=el("div","we-warn");side.append(alert,d);
   if(!series.length){d.append(el("p","we-note","没有可测量的支路或刚体。"));return}
   const select=el("select");select.setAttribute("aria-label","监测量");
   series.forEach((s,i)=>select.add(new Option(s.name+" · "+s.unit,i)));
   const compare=el("details","we-compare"),input=el("textarea"),result=el("p","we-note"),load=el("input"),calc=el("button",null,"计算偏差"),detail=el("button",null,"导出误差明细");
   input.setAttribute("aria-label","实测时间与读数");input.placeholder="0.1,12.5\n0.2,20.3";input.maxLength=160000;
   load.type="file";load.accept=".csv,.txt";load.setAttribute("aria-label","选择实测文件");
   const clear=()=>{result.textContent="";points=[];detail.hidden=true;draw()};
   detail.hidden=true;input.oninput=clear;
   load.onchange=async()=>{const f=load.files[0];if(!f)return;clear();
     if(f.size>160000){result.textContent="文件不能超过 160 KB";return}
     input.value=await f.text();
   };
   calc.onclick=()=>{
     try{
       const trace=records.filter(r=>r[idx+1]!=null).map(r=>[r[0],r[idx+1]]);
       const data=compareRun(trace,input.value,1);
       points=data.points;detail.hidden=false;
       result.textContent="对齐 "+points.length+" 点 · 忽略 "+data.ignored+" 点。平均绝对误差 "+f(data.mean,4)+"，最大绝对误差 "+f(data.peak,4)+" "+series[idx].unit+"。橙点为实测值。";draw();
     }catch(error){clear();result.textContent=error.message;}
   };
   detail.onclick=()=>A.download("time_s,measured,simulated,error\r\n"+points.map(r=>r.join(",")).join("\r\n"),"physics-error.csv","text/csv");
   compare.append(el("summary",null,"与实测数据对比"),el("p","we-note","选择上方监测量，再导入或粘贴两列数据，每行填写秒数和实测值，用逗号分隔。请使用相同单位和计时起点。"),load,input,calc,result,detail);
   select.value=idx;select.onchange=()=>{idx=+select.value;clear()};
   chart=el("strong","we-value");plot=el("canvas");plot.width=452;plot.height=112;
   const exportBtn=el("button",null,"导出运行数据 CSV");exportBtn.onclick=exportData;
   const sub=el("section","we-chart");sub.append(select,chart,plot,el("small",null,"近 12 秒 · 每秒记录 10 次"));
   list=el("div","we-results");d.append(sub);
   for(const m of e.motors){
     const controls=el("section","we-brake"),slider=el("input"),label=el("label"),toggle=el("button");
     slider.type="range";slider.min=0;slider.max=Math.max(.6,m.t.o.loadNm);slider.step=.005;
     slider.value=m.brake??m.t.o.loadNm;slider.setAttribute("aria-label","负载扭矩");
     const render=()=>{
       label.textContent=m.c.label+" · 负载 "+f(+slider.value,3)+" N·m";
       toggle.textContent=m.locked?"解除堵转":"模拟堵转";toggle.setAttribute("aria-pressed",String(!!m.locked));
     };
     slider.oninput=()=>{m.brake=+slider.value;render()};
     toggle.onclick=()=>{m.locked=!m.locked;render()};toggle.dataset.lockMotor="";
     render();controls.append(label,slider,toggle);d.append(controls);
   }
   d.append(list,exportBtn,compare,el("p","we-note","按支持的支路估算。导线视作理想连接，未建模器件的耗电未计入。记录保留最近 6 分钟。"));
   d.ontoggle=draw;draw();
 }
 function draw(){
   if(!chart||!plot.isConnected)return;
   const warnings=[];
   list.replaceChildren();
   function row(name,txt,warn,kind){
     const line=el("div","we-reading");line.dataset.reading=kind;
     line.append(el("b",null,name),el("span",null,txt));list.append(line);
     if(warn){warnings.push(name.endsWith(warn)?name:name+" · "+warn);line.append(el("span","we-warn",warn))}
   }
   for(const m of e.motors)row(m.c.label+" · "+m.status,f(m.rpm,0)+" rpm · "+f(m.amps,3)+" A\n"+f(m.torque,3)+" N·m · "+f(m.temperature,1)+" °C",
     m.trip||m.warn||(m.stall>.22?"堵转":""),"motor");
   for(const m of e.motors)if(m.driver)row(m.driverName.toUpperCase()+" · 桥路",f(m.lossV,3)+" V 压降 · "+f(m.lossV*Math.abs(m.amps),3)+" W",null,"bridge");
   for(const t of e.flights)row(t.o.name,"各桨升力 "+f(t.lift)+" N（轴向之和）\n竖直推力 "+f(t.vertical)+" N · 重力 Y 分量大小 "+f(t.o.mass*scene.doc.gravity*Math.cos(scene.doc.slope*Math.PI/180))+" N\n功率 "+f(t.electricPower,1)+" W · 垂速 "+f(t.verticalSpeed)+" m/s\n偏航反扭矩 "+f(t.yawTorque,3)+" N·m\n"+t.o.rotorLayout.length+" 桨 "+(t.rotors||[]).map(v=>f(v,0)).join(" / ")+" rpm",
     !(t.bus>=8.8&&t.bus<=13.1)?"请检查 VBAT 与 GND 间的 3S 供电":"","flight");
   for(const s of sources)row(s.label,f(s.voltage,3)+" V · "+f(s.current,4)+" A"+(s.cell?"\n剩余 "+f(s.soc,3)+"% · "+f(s.temperature,1)+" °C\n已用 "+f(s.ah*1000,3)+" mAh · "+f(s.wh,4)+" Wh":""),s.trip||((s.current<-.01)?"反向灌电":""),"source");
   for(const m of e.servos)row(m.p.label,f(m.current,3)+" A · 估计静载 "+f(m.torque,3)+" N·m\n可用堵转扭矩 "+f(m.capacity,3)+" N·m",m.t.servoLoad?.[m.index]>=1?"超过舵机力矩":m.t.rails?.[m.index]<4.3?"舵机欠压":"","servo");
   for(const c of e.checks)row(c.p.label+" · 供电",(c.volts==null?"—":f(c.volts,3)+" V")+" / "+c.spec.vmin+"–"+c.spec.vmax+" V"+(c.spec.secondary?"\n"+c.spec.secondary[0]+" "+f(c.extraV,3)+" V":"")+(c.digital?"\n"+c.digital:"")+(c.spec.thermal?"\nOUT "+(c.outV==null?"无有效读数":f(c.outV*1000,1)+" mV"):"")+(c.g?"\n估算负载 "+f(c.current*1000,4)+" mA":""),c.warn,"supply-check");
   for(const b of e.branches)if(b.meter){
     const r=b.reading;
     row(b.name+" · 串联测量",r?.outV!=null?f(r.current*1000,3)+" mA · OUT "+f(r.outV,5)+" V\n一次侧压降 "+f(b.voltage*1e6,2)+" µV":r?f(r.current*1000,3)+" mA · "+f(r.bus,3)+" V\n负载 "+f(r.power,4)+" W · 分流压降 "+f(b.voltage*1000,3)+" mV":"无有效读数",b.warn,"meter");
   }else if(b.photodiode){
     row(b.name+" · 反向光电流",b.voltage==null?"—":f(b.current*1e6,3)+" µA · "+f(b.voltage,3)+" V",b.warn,"branch");
   }else if(b.kind==="probe"){
     row(b.name,b.voltage==null?"—":b.referenceVoltage?"REF − A "+f(b.voltage,3)+" V · 与参考值之差 "+f(b.voltage-b.referenceVoltage,3)+" V":"反向电压 "+f(b.voltage,3)+" V",b.warn,"branch");
   }else if(b.device){
     const label={mos:"VGS",bjt:"VBE",linear:"VIN"}[b.device.type];
     const note=b.device.type==="linear"?"输出":b.conducting?"导通估计":"关断估计";
     row(b.name+" · "+note,label+" "+f(b.drive,3)+" V · "+f(b.voltage,3)+" V\n"+f((b.device.type==="linear"?-b.current:b.current)*1000,2)+" mA · 损耗 "+f(b.power,4)+" W",b.warn,"branch");
   }else row(b.name+(b.kind==="wiper"?" · "+b.x:""),f(b.voltage,3)+" V · "+f(b.current*1000,2)+" mA\n"+f(b.power,4)+" W · "+f(b.temperature,1)+" °C",b.warn,"branch");
   for(const t of scene.states.values()){
     if(t.jointError)warnings.push(t.o.name+" · "+t.jointError);
     if(t.o.link&&t.o.dynamic)row(t.o.name,f(t.axialSpeed*30/Math.PI,1)+" rpm"+(t.span?" · 间距 "+f(t.span,3)+" m":""),"","joint");
   }
   alert.hidden=!warnings.length;alert.textContent=warnings.join("　");
   const s=series[idx];chart.textContent=f(s.read(),3)+" "+s.unit;
   const values=records.slice(-120).map(row=>row[idx+1]);
   const t0=records.at(-values.length)?.[0]||0;
   const visible=points.filter(p=>p[0]>=t0);
   const bound=visible.map(p=>p[1]);
   const samples=values.filter(Number.isFinite);
   const top=Math.max(.0001,...samples,...bound),low=Math.min(0,...samples,...bound);
   const ctx=plot.getContext("2d");ctx.clearRect(0,0,452,112);
   for(let y=6;y<=106;y+=25){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(452,y);ctx.lineWidth=1;ctx.strokeStyle="#c8dfef";ctx.stroke()}
   ctx.beginPath();ctx.lineJoin="round";ctx.strokeStyle="#0873df";ctx.lineWidth=3;
   let gap=true;
   values.forEach((v,i)=>{
     if(!Number.isFinite(v)){gap=true;return}
     const x=i*451/119,y=106-(v-low)*100/(top-low);
     if(gap)ctx.moveTo(x,y);else ctx.lineTo(x,y);gap=false;
   });ctx.stroke();
   ctx.fillStyle="#ea7217";for(const [t,v] of visible){ctx.beginPath();ctx.arc((t-t0)*451/11.9,106-(v-low)*100/(top-low),4,0,Math.PI*2);ctx.fill()}
 }
 return {mount,draw,sample};
}
