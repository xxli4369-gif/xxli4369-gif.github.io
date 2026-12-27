// Local coordinates in metres, yaw in degrees. Only the circuit provides actuator values.
import {Vector3} from "./three.module.min.js";
import {orientation,rotationOf,capacity,normalizeAssembly,wheelLayout} from "./assembly.js";
import {clamp,round,createWorld,advance,settings} from "./stage-model.js";
import {normalizeMate,solveMates,releaseMates,MAX_MATES} from "./mates.js";
export const types={
 plate:["双轴载物台",1.9,.115,1.48,"#126cd4"],box:["长方体",1,.6,.7,"#7095bd"],cyl:["圆柱",.7,1,.7,"#6987ae"],ball:["球体",.6,.6,.6,"#ee9244"],
 wall:["隔墙",2,1.1,.16,"#a1b5cb"],line:["地面黑线",.16,.018,2,"#203041"],person:["移动目标",.45,1.28,.45,"#f79131"],
 lamp:["指示灯",.48,.65,.48,"#ff9231"],fan:["风扇",.95,1.2,.5,"#1071ee"],door:["旋转门",1.25,1.42,.14,"#1178dd"],
 lift:["升降台",1.15,.24,.84,"#1877e6"],belt:["输送带",2,.45,.8,"#2e536f"],tank:["蓄水箱",1.28,1.28,1,"#129ef0"],
 buzzer:["蜂鸣器",.55,.22,.55,"#173858"],screen:["显示屏",1.55,.94,.16,"#142f48"],
 rover:["双轮底盘",.95,.5,.72,"#0a73ec"],flight:["四旋翼",1.32,.4,1.32,"#086ade"],probe:["环境探头",.25,.32,.25,"#05a98a"]
};
export const actions={fixed:"固定",spin:"绕轴旋转",pivot:"水平转动",tilt:"俯仰转动",slide:"水平滑动",rise:"垂直升降",glow:"发光"};
export const colors=["#1476ee","#00aa91","#ffaf36","#f15354","#8e73de","#283951","#dbe6f2"];
const rot=["joint","step"], motor=["wheel","load"],light=["lamp","load"];
const drive={spin:motor,pivot:rot,tilt:rot,slide:[...motor,...rot],rise:[...motor,...rot],glow:light};
export const isShape=o=>["box","ball","cyl","wall"].includes(o.kind);
export function accepts(o){
  if(o.shaft)return ["wheel"];
  if(o.propulsion)return ["wheel","load","rotor"];
  const arr=({plate:["joint"],lamp:light,fan:motor,door:rot,lift:drive.rise,belt:motor,tank:["load"],buzzer:["audio"],screen:["display"],rover:["wheel"],flight:["rotor"]})[o.kind];
  return arr|| (isShape(o)?drive[o.motion]:null)||[];
}
export function slots(o){return o.kind==="plate"?["X 方向舵机","Z 方向舵机"]:o.kind==="rover"?wheelLayout.map(w=>w.label):o.kind==="flight"?["左前","右前","左后","右后"]:accepts(o).length?["驱动器件"]:[];}
// A four-pin PWM load can drive multiple motors per pin. Mounts use fractions
// of body width/depth so resizing scales the model and the force arms together.
export const rotorPins=["FL","FR","RL","RR"];
export function rotorPreset(count=4){
 if(!Number.isInteger(count)||count<3||count>8)count=4;
 // Preserve the original FL, FR, RL, RR order, moment arms and spin signs.
 if(count===4)return rotorPins.map((_,channel)=>{
   const x=channel<2?1:-1,z=channel%2?1:-1;
   return {x:x*.293,z:z*.293,y:.32,tilt:0,azimuth:0,spin:x*z,channel};
 });
 return Array.from({length:count},(_,i)=>{
   const angle=(i-.5)*2*Math.PI/count;
   const x=.36*Math.cos(angle),z=.36*Math.sin(angle);
   // Opposite side mounts on the Z axis use opposite diagonal channels.
   const rear=Math.abs(x)<1e-8?z<0:x<0;
   return {x:+x.toFixed(8)||0,z:+z.toFixed(8)||0,y:.32,tilt:0,azimuth:0,spin:i%2?1:-1,channel:(rear?2:0)+(z>1e-8?1:0)};
 });
}
function normalizeRotors(raw){
 if(!Array.isArray(raw)||raw.length<3||raw.length>8)return rotorPreset();
 return rotorPreset(raw.length).map((base,i)=>{
   const r=raw[i];
   return {x:num(r?.x,-.5,.5,base.x),z:num(r?.z,-.5,.5,base.z),
     y:num(r?.y,-.5,.5,base.y),tilt:num(r?.tilt,0,45,0),azimuth:num(r?.azimuth,-180,180,0),
     spin:[-1,1].includes(r?.spin)?r.spin:base.spin,
     channel:Number.isInteger(r?.channel)&&r.channel>=0&&r.channel<4?r.channel:base.channel};
 });
}
// Body coordinates: +X forward, +Y up, +Z right. Clockwise azimuth from +X.
export function rotorFrame(o,m){
 const tilt=m.tilt*deg,a=m.azimuth*deg;
 return {offset:new Vector3(m.x*o.w,m.y*o.h,m.z*o.d),
   axis:new Vector3(Math.sin(tilt)*Math.cos(a),Math.cos(tilt),Math.sin(tilt)*Math.sin(a))};
}
export function setRotorAxes(o,mode,angle){
 if(!["upright","radial","swirl","reverse"].includes(mode))return;
 for(const m of o.rotorLayout){
   const az=Math.atan2(m.z*o.d,m.x*o.w)/deg+(mode==="swirl"?-90:mode==="reverse"?90:0);
   m.tilt=mode==="upright"?0:num(angle,0,45,mode==="radial"?20:10);
   m.azimuth=mode==="upright"?0:+(((az+540)%360)-180).toFixed(6);
 }
}
// Brandt et al., UIUC Propeller Database Vol. 1, APC Sport 9x7 static sweep.
// Eight knots; check-flight-lab checks against unused RPMs. Nominal diameter.
export const propSource="https://m-selig.ae.illinois.edu/props/volume-1/data/apcsp_9x7_static_kt1009.txt";
const static97=[[2489,.0985,.0652],[3083,.1016,.0640],[3631,.1033,.0621],[4182,.1065,.0617],
 [5044,.1094,.0606],[5582,.1114,.0592],[6147,.1128,.0586],[6704,.1137,.0580]];
export const rotorDiameter=o=>o.propCurve==="apc97"?.2286:o.propD;
export function propellerPoint(o,rpm,density){
 const n=rpm/60,D=rotorDiameter(o);
 let {ct,cp}=o,outside=false;
 if(o.propCurve==="apc97"){
   const rows=static97,x=clamp(rpm,rows[0][0],rows.at(-1)[0]);
   outside=x!==rpm&&rpm>0;
   let i=1;
   while(rows[i][0]<x)i++;
   const a=rows[i-1],b=rows[i],k=(x-a[0])/(b[0]-a[0]);
   ct=a[1]+k*(b[1]-a[1]);cp=a[2]+k*(b[2]-a[2]);
 }
 return {ct,cp,outside,thrust:ct*density*n*n*D**4,watts:cp*density*n**3*D**5};
}
// Level, equal speed, free air. Vertical force balance alone does not imply hover.
export function flightBalance(o,doc){
 const frames=o.rotorLayout.map(m=>rotorFrame(o,m));
 const slope=(doc.slope||0)*deg,weight=o.mass*doc.gravity*Math.cos(slope);
 const projection=frames.reduce((s,r)=>s+r.axis.y,0);
 if(!doc.density&&weight)return null;
 const target=weight/projection;
 let lo=0,hi=weight?60*Math.sqrt(target/(doc.density*.01*rotorDiameter(o)**4)):0;
 for(let i=0;i<44;i++){
   const rpm=(lo+hi)/2;
   if(propellerPoint(o,rpm,doc.density).thrust<target)lo=rpm;else hi=rpm;
 }
 const point=propellerPoint(o,hi,doc.density),force=new Vector3(),moment=new Vector3();
 frames.forEach(({offset,axis},i)=>{
   const f=axis.clone().multiplyScalar(point.thrust);
   force.add(f);moment.add(offset.cross(f));
   if(hi>0)moment.addScaledVector(axis,-o.rotorLayout[i].spin*point.watts/(2*Math.PI*hi/60));
 });
 // Rapier's slope tilts gravity toward world −X. Compare in world coordinates.
 const horizontal=force.clone().applyAxisAngle(new Vector3(0,1,0),-o.yaw*deg);
 horizontal.x-=o.mass*doc.gravity*Math.sin(slope);
 return {rpm:hi,force,moment,residual:Math.hypot(horizontal.x,horizontal.z),outside:point.outside,power:point.watts*frames.length/o.efficiency};
}
export function senses(p){
 const k=p.model.key;
 if(["limit","doorsw","reedsw","weightlimit"].includes(k))return "接触开关";
 if(k==="float")return "液位开关";
 if(deviceSpec(p)?.thermal)return "模拟温度";
 if(["dht11","dht22","am2301","ds18b20","tmp102","bme280","bmp280","sht30","sht31","sht35","aht20"].includes(k))return "气温与湿度";
 return ({ldr:"光照",bh1750:"光照",pir:"移动感应","line-sensor":"地面反射",water:"液位",soil:"土壤湿度",mq2:"烟雾"})[k];
}
const deg=Math.PI/180;
export const deviceSpec=p=>globalThis.deviceSpecs?.[p?.model?.key];
const tuneDefaults={period:0,lag:0,noise:0,quantum:0,resistance:3.8,ke:.0045,gear:55,efficiency:.77,viscous:.00025,servoNm:.23};
function calibrated(o,spec){
 if(!spec)return o;
 const result={...o};
 for(const [k,v] of Object.entries(spec))if(!o.manual.includes(k))result[k]=v;
 return result;
}
// Back EMF from the no-load speed after copper losses. Fit the two steady-state
// end points independently; thermal mass and rotational inertia remain estimates.
export function motorFit(p){
 const a=deviceSpec(p)?.motor;
 if(!a)return;
 const resistance=a.volts/a.stall,w=a.rpm*2*Math.PI/60;
 const k=(a.volts-resistance*a.idle)/w;
 const efficiency=a.torque*.0980665/(a.stall*k);
 return {resistance,gear:a.gear,ke:k/a.gear,efficiency,viscous:Math.max(0,a.idle*k*efficiency/w-.0001)};
}
export function servoFit(p,v){
 const table=deviceSpec(p)?.servo;
 if(!table)return;
 const [a,b=a]=table;
 const u=b[0]===a[0]?0:clamp((v-a[0])/(b[0]-a[0]),0,1);
 const scale=clamp(v/a[0],0,1);
 return {servoNm:.0980665*(a[1]+u*(b[1]-a[1]))*scale,speed:60/(a[2]+u*(b[2]-a[2]))*scale};
}
export function automaticValues(state){
 if(!state)return {};
 const c=state.used.find(v=>v?.part);
 const s=deviceSpec(state.probe)?.sensing;
 return {...motorFit(c?.part),...s?.temp,...(s?.rh?.lag?{lag:s.rh.lag}:{}),...servoFit(c?.part,5)};
}
const num=(n,a,b,d)=>Number.isFinite(n)?clamp(n,a,b):d;
const str=(v,n=55)=>typeof v==="string"?v.slice(0,n):"";
export function object(kind,id,props={}){
 const [label,w,h,d,color]=types[kind];
 const o={kind,id,name:str(props.name,26)||label,color:/^#[a-f\d]{6}$/i.test(props.color)?props.color:color,
  parent:str(props.parent),target:str(props.target),dynamic:!!props.dynamic&&["box","cyl","ball"].includes(kind),inputs:Array.isArray(props.inputs)?props.inputs.slice(0,4).map(v=>str(v,110)):[],
  sensor:str(props.sensor),motion:Object.hasOwn(actions,props.motion)?props.motion:"fixed",
  reverse:props.reverse===true,solid:typeof props.solid==="boolean"?props.solid:["box","wall","cyl","ball","tank","lift","plate","belt","door"].includes(kind)};
  o.hardware=str(props.hardware);
  if(kind==="flight"){
    o.rotorLayout=normalizeRotors(props.rotorLayout);
    o.propCurve=props.propCurve==="apc97"?"apc97":"manual";
  }
  o.form=["part","battery","servo","motor","pump"].includes(props.form)?props.form:"";
  if(Array.isArray(props.mesh)&&props.mesh.length>=9&&props.mesh.length<=180000&&props.mesh.length%9===0&&props.mesh.every(n=>Number.isFinite(n)&&Math.abs(n)<=.501))o.mesh=props.mesh;
  o.material=Object.hasOwn({abs:1,pla:1,acrylic:1,carbon:1,wood:1,rubber:1,foam:1,glass:1,aluminum:1,steel:1},props.material)?props.material:"";
  o.fluidMode=kind==="tank"?(props.fluidMode==="legacy"?"legacy":"volume"):"";
  if(kind==="tank"){
    o.autoCapacity=props.autoCapacity===true;
    o.wallMM=num(props.wallMM,0,500,3);
    o.usePipe=props.usePipe===true;
    o.pipeMM=num(props.pipeMM,1,500,12);
    o.pipeLength=num(props.pipeLength,0,500,2);
    o.pipeK=num(props.pipeK,0,1000,2);
    o.roughMM=num(props.roughMM,0,1,.0015);
    o.deliveryRise=num(props.deliveryRise,0,100,0);
    o.customCurve=props.customCurve===true;
    o.halfFlow=num(props.halfFlow,0,100000,12);
  }
  if(kind==="probe")o.geometricProbe=props.geometricProbe===true;
  // Small, serialisable feature markers. Geometry remains ordinary mesh data,
  // so old viewers and the physics engine need no new file format.
  if(props.feature&&typeof props.feature.type==="string"){
    if(props.feature.type==="rounded"&&Number.isFinite(props.feature.radius))
      o.feature={type:"rounded",radius:clamp(props.feature.radius,0,20)};
    else if(["extrude","primitive","hex","derived"].includes(props.feature.type))o.feature={type:props.feature.type};
  }
  // `mates` is the ordered constraint list; `mate` mirrors its first entry for
  // compatibility with projects and readers that predate stacked mates.
  o.mates=[];
  for(const raw of (Array.isArray(props.mates)&&props.mates.length?props.mates:props.mate?[props.mate]:[])){
    const mate=normalizeMate(raw);
    if(mate&&o.mates.length<MAX_MATES)o.mates.push(mate);
  }
  o.mate=o.mates[0]||null;
  o.shaft=o.dynamic&&!!props.shaft;
 o.link=["hinge","slide","spring","rope","rod","gear"].includes(props.link)?props.link:"";
 o.anchor=str(props.anchor);o.axis=["x","y","z"].includes(props.axis)?props.axis:"y";
 o.locked=props.locked===true;
 o.sizeLocked=props.sizeLocked==null?!!o.hardware:!!props.sizeLocked;
 o.mounts=Array.isArray(props.mounts)?props.mounts.slice(0,32)
  .filter(a=>a&&typeof a.name==="string"&&[a.x,a.y,a.z].every(n=>Number.isFinite(n)&&Math.abs(n)<=30))
  .map(({name,x,y,z})=>({name:str(name,24),x,y,z})):[];
 for(const [k,a,b,v] of [
  ["bias",-200,200,0],["noise",0,100,0],["period",0,5000,0],["sensorDelay",0,3000,0],["lag",0,60000,0],["quantum",0,100,0],
  ["drag",0,4,kind==="flight"?1.05:0],["propD",.04,1,.23],["ct",.01,.4,.105],["cp",.005,.25,.047],["maxRpm",200,50000,8400],
  ["stiffness",.01,20000,40],["damper",0,500,2],["length",.01,50,1],["pivot",-10,10,0],["teeth",6,100,24],["range",0,179,0],
  ["resistance",.05,500,3.8],["ke",.0001,2,.0045],["gear",1,1000,55],["efficiency",.05,1,.77],["inertia",.00001,10,.00055],
  ["servoNm",.01,80,.23],["servoA",.05,50,.85],["thermalMass",.1,1000,4.8],["thermalR",.1,500,18],["tripTemp",30,245,100],["loadNm",0,100,0],["viscous",0,2,.00025],
  ["payload",0,500,0],["pulley",.001,2,.033],
  ["thrust",.001,1000,6],["elevation",-90,90,0],["mass",.001,500,kind==="ball"?.15:kind==="flight"?.82:1],["friction",0,2,.66],["bounce",0,1,kind==="ball"?.2:.05],
  ["damping",0,8,.22],["incline",-360,360,0],["bank",-360,360,0],["limit",1,45,22],["slew",1,240,48],
  ["x",-30,30,0],["y",props.parent?-30:0,20,0],["z",-30,30,0],["yaw",-360,360,0],["w",.001,20,w],["h",.001,20,h],["d",.001,20,d],
  ["rate",.01,1000,kind==="tank"?13:kind==="fan"?100:kind==="rover"?1.45:kind==="flight"?1:kind==="belt"?1:kind==="probe"?2:60],
  ["wheelMass",.005,5,.06],["suspensionK",10,5000,300],["suspensionC",0,200,10],["suspensionTravel",0,.3,.05],
  ["skidReach",.1,.65,.5],
  ["rollResist",0,.3,.02],["wheelTorque",.001,10,.35],
  ["response",.01,5,.14],["travel",.01,20,1.4],["loss",0,100,3],["level",0,100,35],["track",.08,5,.46],
  ["capacity",.01,100000,kind==="tank"?4:1],["flow",0,100000,kind==="tank"?24:0],["maxHead",.001,100,kind==="tank"?2.5:1],["leak",0,1000,kind==="tank"?.4:0]])o[k]=num(props[k],a,b,v);
 // Preserve old projects with previously edited values. Persist explicit zero overrides.
 o.manual=Object.keys(tuneDefaults).filter(k=>Array.isArray(props.manual)?props.manual.includes(k):o[k]!==tuneDefaults[k]);
 // The wheel/suspension vehicle is an explicit opt-in. Existing projects and
 // every new rover stay on the differential-kinematics model until switched.
  o.driveModel=kind==="rover"&&props.driveModel==="rapier"?"rapier":"kinematic";
  o.balance=kind==="rover"&&props.balance===true;
  o.supportSkids=kind==="rover"&&props.supportSkids===true;
  o.propulsion=o.dynamic&&!o.shaft&&props.propulsion===true;
  if(o.dynamic){o.parent="";releaseMates(o);o.motion="fixed";if(!o.propulsion&&!o.shaft)o.inputs=[];o.solid=true;}
 if(kind==="ball"&&o.dynamic)o.d=o.h=o.w;
 if(kind==="cyl"&&o.dynamic)o.d=o.w;
 return o;
}
export function worldData(raw={}){
 raw=raw||{};
 const doc={inventory:normalizeAssembly(raw.inventory),power:powerSettings(raw.power),seed:Math.floor(num(raw.seed,0,999999,42)),density:num(raw.density,0,4,1.225),gust:num(raw.gust,0,25,0),gravity:num(raw.gravity,0,30,9.81),slope:num(raw.slope,0,30,0),floor:num(raw.floor,0,2,.65),width:num(raw.width,5,48,12),depth:num(raw.depth,4,48,9),light:num(raw.light,0,100,32),temp:num(raw.temp,-20,60,24),
  rh:num(raw.rh,0,100,55),smoke:num(raw.smoke,0,100,0),wind:num(raw.wind,-30,30,0),snap:raw.snap!==false,items:[]};
 // Old projects keep their imposed ambient temperature. Runtime air state is never saved.
 const zone=raw.roomAir;
 if(zone)doc.roomAir=roomSettings(zone);
 const ids=new Set();
 if(Array.isArray(raw.items))for(const r of raw.items.slice(0,capacity)){
   if(!r||!Object.hasOwn(types,r.kind)||typeof r.id!=="string"||!/^w\d{1,8}$/.test(r.id)||ids.has(r.id))continue;
   ids.add(r.id);
   // Projects saved before the volumetric flow model keep their authored %/s rates.
   const legacyTank=r.kind==="tank"&&r.fluidMode==null?{...r,fluidMode:"legacy"}:r;
   doc.items.push(object(r.kind,r.id,legacyTank));
 }
  for(const o of doc.items)if(!ids.has(o.parent)||doc.items.some(p=>p.id===o.parent&&p.dynamic)||isBelow(doc,o.parent,o.id)||["rover","flight"].includes(o.kind)){o.parent="";releaseMates(o);}
 solveMates(doc.items);
 return doc;
}
export function roomSettings(raw={}){
 return {outdoor:num(raw.outdoor,-20,60,20),watts:num(raw.watts,0,5000,450),
   volume:num(raw.volume,5,500,54),ua:num(raw.ua,0,500,28),
   airflow:num(raw.airflow,0,5000,720),scale:[0,1,10,30,60].includes(raw.scale)?raw.scale:1};
}
// Well-mixed zone sensible heat balance. The example TT drives a scaled ventilation
// rig; airflow is specified at rated speed, not inferred from an unknown blade.
export function stepRoom(doc,temperature,speed,dt){
 const {scale,outdoor,volume,watts,ua,airflow}=doc.roomAir;
 const flow=airflow*clamp(Math.abs(speed),0,1);
 const capacity=doc.density*1005*volume;
 const conductance=ua+doc.density*1005*flow/3600;
 const net=watts+conductance*(outdoor-temperature);
 const seconds=dt*scale;
 const delta=capacity<=0?0:conductance>0?
   net*(-Math.expm1(-conductance*seconds/capacity))/conductance:net*seconds/capacity;
 return {temperature:scale?temperature+delta:doc.temp,flow,net,valid:capacity>0};
}
export function isBelow(doc,id,ancestor){
 for(let n=0;id&&n<=doc.items.length;n++){if(id===ancestor)return true;id=doc.items.find(o=>o.id===id)?.parent;}
 return false;
}
export function prepare(doc,A){
  const outs=new Map(A.outputs.map(o=>[o.id,o]));
  solveMates(doc.items);
 const scene={doc,A,states:new Map(),time:0};
 if(doc.roomAir)scene.air=stepRoom(doc,doc.temp,0,0);
 const sensors=new Set(),known=new Set();
 for(const o of doc.items){
   const used=slots(o).map((_,i)=>outs.get(o.inputs[i]));
   const probe=o.kind==="probe"?A.items.find(p=>p.id===o.sensor&&senses(p)):null;
   let error="";
   if(o.kind==="probe"){
     if(!probe)error="未绑定传感器";else if(sensors.has(probe.id))error="传感器已被占用";else sensors.add(probe.id);
   }else if(used.some(ch=>!ch||!accepts(o).includes(ch.type)))error="缺少匹配的输出";
   else if(new Set(used).size!==used.length)error="通道重复";
   else if(used.some(u=>known.has(u.id)))error="输出已被其他物体占用";
   if(!error)for(const u of used)known.add(u.id);
   const vehicle=["rover","flight"].includes(o.kind)?createWorld(o.kind):null;
   if(vehicle)Object.assign(vehicle,{x:o.x,z:o.z,h:0,yaw:o.yaw*deg});
    scene.states.set(o.id,{o,used,probe,error,vehicle,signal:"",v:0,phase:0,level:o.level,flow:null,leakFlow:null,head:0,display:"",pos:0,angleX:0,angleZ:0,contact:false,slip:0,
     cfg:vehicle?{...settings({speed:o.rate,track:o.track,response:o.response,load:o.rate,wind:doc.wind,blocks:[]}),grip:clamp((doc.floor+o.friction)/2,0,2),gravity:doc.gravity,arena:[doc.width,doc.depth]}:null});
 }
 for(const t of scene.states.values())if(t.o.kind==="tank"){
   t.cavity=tankCavity(t.o);
   t.capacity=t.cavity.capacity;
   t.overflow=0;t.spilled=0;t.pipeLoss=0;
   if(!t.cavity.valid)t.error="内腔为空，请减小壁厚或增大水箱";
   else if(t.o.fluidMode==="volume"&&t.o.customCurve&&t.o.halfFlow>t.o.flow)t.error="半扬程流量不能大于零扬程流量";
 }
 reposition(scene);return scene;
}
export function reposition(s){
 const done=new Set();
 function place(t){
   if(done.has(t))return;done.add(t);
   if(t.rigid)return;
   const {o,vehicle}=t,parent=s.states.get(o.parent);
   if(parent)place(parent);
   const rot=(parent?.yaw||0)+(parent?.o.motion==="spin"?parent.phase:0);
   const m=o.kind==="lift"?"rise":isShape(o)?o.motion:"";
   const r=o.yaw*deg,dist=m==="slide"?t.pos:0;
   const x=o.x+dist*Math.cos(r),z=o.z+dist*Math.sin(r);
   t.x=vehicle?.x??((parent?.x||0)+x*Math.cos(rot)-z*Math.sin(rot));
   t.z=vehicle?.z??((parent?.z||0)+x*Math.sin(rot)+z*Math.cos(rot));
   t.y=o.y+(parent?.y||0)+(vehicle?.h||0)+(m==="rise"?t.pos:0);
   t.yaw=vehicle?.yaw??(rot+r+(o.kind==="door"||m==="pivot"?t.phase:0));
   t.slope=o.incline*deg+(o.kind==="plate"?t.angleX:m==="tilt"?t.phase:0);
   t.bank=o.bank*deg+(o.kind==="plate"?t.angleZ:0);
   if(parent){
      const pq=rotationOf(parent),localYaw=t.yaw-rot;
      const v=new Vector3(x,o.y+(o.h-parent.o.h)/2+(m==="rise"?t.pos:0),z);
      if(o.kind==="door"){
        v.x+=(Math.cos(localYaw)-Math.cos(r))*o.w/2;
        v.z+=(Math.sin(localYaw)-Math.sin(r))*o.w/2;
      }
      v.applyQuaternion(pq);
      t.x=parent.x+v.x;t.z=parent.z+v.z;t.y=parent.y+v.y+(parent.o.h-o.h)/2;
      t.mountQ=pq.multiply(orientation(t.bank,localYaw,t.slope,m==="spin"?t.phase:0));
   }else if(o.kind==="door"){
     t.x+=(Math.cos(t.yaw)-Math.cos(rot+r))*o.w/2;
     t.z+=(Math.sin(t.yaw)-Math.sin(rot+r))*o.w/2;
   }
 }
 s.states.forEach(place);
}
function local(t,x,z){
 const c=Math.cos(t.yaw),a=Math.sin(t.yaw),dx=x-t.x,dz=z-t.z;
 return [dx*c+dz*a,-dx*a+dz*c];
}
function inside(t,x,z,margin=0){
 const [dx,dz]=local(t,x,z);
 return Math.abs(dx)<t.o.w/2+margin&&Math.abs(dz)<t.o.d/2+margin;
}
// Dimensions are in metres. A manually calibrated tank retains the original
// full-height column and independent capacity, including imported projects.
export function tankCavity(o){
 const auto=o.fluidMode==="volume"&&o.autoCapacity;
 const bottom=auto?o.wallMM/1000:0;
 const w=o.w-2*bottom,d=o.d-2*bottom,h=o.h-bottom;
 const valid=Math.min(w,d,h)>1e-9;
 return {w,d,h,bottom,valid,capacity:auto?(valid?w*d*h*1000:0):o.capacity};
}

// Darcy-Weisbach, water near 20 °C, one full circular pipe. Blend the
// laminar and Swamee-Jain turbulent friction factors through transition.
export function pipeHead(o,lpm){
 if(!o.usePipe||lpm<=0)return 0;
 const diameter=o.pipeMM/1000;
 const velocity=(lpm/60000)/(Math.PI*diameter**2/4);
 const re=velocity*diameter/1.004e-6;
 let friction=64/re;
 if(re>2300){
   const turbulent=.25/Math.log10(o.roughMM/o.pipeMM/3.7+5.74/re**.9)**2;
   friction+=(turbulent-friction)*clamp((re-2300)/1700,0,1);
 }
 return (friction*o.pipeLength/diameter+o.pipeK)*velocity**2/(2*9.80665);
}
export function pumpPoint(o,duty,column){
 const head=column+(o.usePipe?o.deliveryRise:0);
 const curve=h=>{
   const x=clamp(h/o.maxHead,0,1);
   const full=o.customCurve?(x<.5?o.flow+2*x*(o.halfFlow-o.flow):2*(1-x)*o.halfFlow):o.flow*(1-x);
   return clamp(duty,0,1)*full;
 };
 let lo=0,hi=curve(head);
 if(!o.usePipe||hi<=0||(!o.pipeLength&&!o.pipeK))return {flow:hi,loss:0};
 // Solve Q = pump(static head + pipe loss(Q)), including zero-flow shutoff.
 for(let i=0;i<32;i++){
   const q=(lo+hi)/2;
   if(q<curve(head+pipeHead(o,q)))lo=q;else hi=q;
 }
 const flow=(lo+hi)/2;
 return {flow,loss:pipeHead(o,flow)};
}
function actuate(t,dt,s){
 const {o,used}=t;
 if(t.error||!used.length)return;
 const raw=used.map(c=>c.read()),ch=used[0];
 t.missing=raw.some((v,i)=>used[i].type==="display"?typeof v!=="string":!Number.isFinite(v));
 const a=t.missing?raw.map(v=>(o.kind==="rover"||o.kind==="flight")&&Number.isFinite(v)?v:0):raw;
 const gain=1-Math.exp(-dt/o.response),sign=o.reverse?-1:1;
 if(t.rails?.some(v=>v<4.3||v>6.6))t.missing=true;
 const duty=clamp(a[0]/100,-1,1)*sign;
 if(o.kind==="screen"){t.display=t.missing?"":a[0];t.signal=t.missing?"未收到显示信号":t.display||"空屏";return;}
 t.signal=t.missing?"等待信号":a.map((v,i)=>round(v)+({step:"°",joint:"°",audio:" Hz"}[used[i].type]||"%")).join(" / ");
 if(t.motors)for(const m of t.motors)if(m){
   a[m.index]=(m.rated&&o.kind==="rover"?m.omega*o.pulley/t.cfg.speed:m.ratio)*100;
 }
 const direct=t.motors?.[0];
 if(direct?.rated&&(o.kind==="fan"||o.motion==="spin")){
   t.signal=(o.kind==="fan"?(t.missing?"无信号":Math.round(100*Math.abs(duty))+"%")+" · ":"")+Math.round(direct.rpm)+" rpm";
   t.phase+=direct.omega*sign*dt;t.v=direct.ratio*sign;return;
 }
 if(o.shaft){t.signal+=t.motors?.[0]?" · "+round(t.motors[0].torque)+" N·m":"";return;}
 if(o.kind==="flight"&&t.rigid){
   t.pwm=a.map(v=>clamp(v*sign/100,0,1));
   t.lostPins=raw.map(v=>!Number.isFinite(v));
   t.missing=o.rotorLayout.some(m=>t.lostPins[m.channel]);
   t.signal=raw.map((v,i)=>rotorPins[i]+" "+(Number.isFinite(v)?round(v)+"%":"无信号")).join(" / ");
   return;
 }
 const power=t.motors?.[0]?t.motors[0].ratio*sign:duty;
 if(o.propulsion){
   t.v+=(power-t.v)*gain;
   if(!t.missing)t.signal+=" · "+round(t.v*o.thrust)+" N";
 }else if(o.kind==="plate"){
   if(t.missing)return;
   const tilt=v=>clamp((v-90)/90,-1,1)*o.limit*deg*sign;
   const step=o.slew*deg*dt;
   const move=(error,i)=>{
     const factor=t.servoLoad?.[i]||0;
     const max=Math.min(step,(t.servoSpeed?.[i]??Infinity)*o.limit/90*deg*dt)*Math.max(0,1-factor);
     return clamp(error*gain,-max,max);
   };
   t.angleX+=move(tilt(a[0])-t.angleX,0);
   t.angleZ+=move(tilt(a[1])-t.angleZ,1);
 }else if(t.vehicle){
   const w=t.vehicle,px=w.x,pz=w.z,old=w.meters;
   if(o.driveModel==="rapier"){
     // Independent wheel/chassis dynamics run in world-physics.js. Keep the
     // signed duty for its motor model instead of advancing the 2-D vehicle.
     t.wheelInputs=a.map(n=>n*sign);
   }else{
     advance(w,t.cfg,a.map(n=>n*sign),dt);
     for(const b of s.states.values()){
       if(b.rigid||b.o.dynamic||!b.o.solid||isBelow(s.doc,b.o.id,o.id)||o.y+w.h>=b.y+b.o.h||o.y+w.h+o.h<=b.y)continue;
       if(inside(b,w.x,w.z,Math.min(o.w,o.d)*.44)){w.x=px;w.z=pz;w.speed=0;w.contact=true;w.meters=old;break;}
      }
   }
    t.contact=w.contact;
    t.slip=w.slip||0;
    if(t.slip>.08)t.signal+=" · 轮胎滑移 "+Math.round(t.slip*100)+"%";
  }else if(o.kind==="tank"){
    if(o.fluidMode==="legacy"){
      t.flow=null;t.leakFlow=null;t.head=o.h*clamp(t.level/100,0,1);
      t.level=clamp(t.level+(Math.max(0,duty)*o.rate-o.loss)*dt,0,100);
      t.signal+=" · "+t.level.toFixed(1)+"%";
    }else{
      const {capacity}=t,litres=capacity*t.level/100;
      t.head=t.cavity.h*clamp(t.level/100,0,1);
      const point=pumpPoint(o,t.missing?0:duty,t.head);
      t.flow=point.flow;t.pipeLoss=point.loss;
      t.leakFlow=Math.min(o.leak*clamp(t.level/100,0,1),t.flow+litres*60/dt);
      const next=litres+(t.flow-t.leakFlow)*dt/60;
      const excess=Math.max(0,next-capacity);
      t.overflow=excess*60/dt;t.spilled+=excess;
      t.level=clamp(next/capacity,0,1)*100;
      const digits=capacity<.1?4:2;
      t.signal+=" · "+t.level.toFixed(1)+"% · "+(t.level/100*capacity).toFixed(digits)+" L / "+capacity.toFixed(digits)+" L";
      if(o.usePipe)t.signal+=" · 进水 "+t.flow.toFixed(2)+" L/min · 管损 "+t.pipeLoss.toFixed(3)+" m";
      if(t.overflow>1e-7)t.signal+=" · 溢流 "+t.overflow.toFixed(2)+" L/min";
    }
  }else if(o.kind==="buzzer")t.v=a[0]>0?1:0;
 else if(o.kind==="lamp"||o.motion==="glow"){
   t.v=t.led?Math.min(1,Math.max(0,t.led.current/.008)):Math.abs(duty);
 }
 else if(rot.includes(ch.type)){
   if(t.missing)return;
   const angle=ch.type==="joint"?clamp(a[0],0,180):a[0];
   const rad=angle*deg*sign;
   const max=(t.servoSpeed?.[0]??Infinity)*deg*dt;
   t.phase+=clamp((rad-t.phase)*gain,-max,max);
   t.pos=ch.type==="joint"?o.travel*t.phase/Math.PI:o.travel*t.phase/(2*Math.PI);
 }else{
   t.v+=(power-t.v)*gain;
   if(o.kind==="lift"||["rise","slide"].includes(o.motion))t.pos=clamp(t.pos+t.v*o.rate*dt,0,o.travel);
   else t.phase+=t.v*o.rate*dt*(o.kind==="belt"?1:Math.PI/30);
 }
}
export function advanceScene(s,dt){
 if(dt>0){
   s.time+=dt;
   s.A.tick?.(s.time);
   s.energy?.step(dt);
   for(const t of s.states.values())actuate(t,dt,s);
   reposition(s);
   s.physics?.step(dt);
 }
 s.physics?.sense();
 const {doc,A}=s;
 if(s.air){
   // A single enclosure with one exhaust path. Multiple fans share its rated flow.
   let speed=0;
   for(const t of s.states.values())if(t.o.kind==="fan"&&!t.error)speed=Math.max(speed,Math.abs(t.motors?.[0]?.ratio??t.v));
   s.air=stepRoom(doc,s.air.temperature,speed,dt);
 }
 const ambient=s.air?.temperature??doc.temp;
 let refresh=false;
 for(const p of s.states.values()){
   if(!p.probe||p.error)continue;
   const {id,model:{key}}=p.probe;
   const check=s.energy?.checks?.find(c=>c.p===p.probe);
   if(check?.warn&&(check.spec.sensing||check.spec.thermal)){
     p.signal=check.warn+" · 无有效采样";
     A.climate.set(id,{temp:NaN,rh:NaN,lux:NaN});
     continue;
   }
   let light=doc.light,wet=null,dark=false,detected=false,touching=false;
   for(const t of s.states.values()){
     const d=Math.hypot(t.x-p.x,t.z-p.z,t.y+t.o.h/2-p.y-p.o.h/2);
     if(t.o.kind==="lamp"||t.o.motion==="glow")light+=100*t.v/(1+2*d*d);
     if(t.o.kind==="tank"&&inside(t,p.x,p.z)){
       if(!p.o.geometricProbe||!["float","water"].includes(key))wet=t.level;
       else if(t.cavity.valid&&inside(t,p.x,p.z,-t.cavity.bottom)&&
          (s.states.get(p.o.parent)?.o.kind!=="tank"||p.o.parent===t.o.id)){
         const base=t.y+t.cavity.bottom,top=base+t.cavity.h;
         const surface=base+t.level*t.cavity.h/100;
         if(key==="float"){
           const centre=p.y+p.o.h/2;
           if(centre>=base&&centre<=top)wet=+(t.level>0&&surface>=centre);
         }else if(p.y<top&&p.y+p.o.h>base){
           wet=100*clamp((surface-Math.max(p.y,base))/p.o.h,0,1);
         }
       }
     }
     if(t!==p&&!isBelow(doc,p.o.id,t.o.id)&&t.o.kind!=="probe"&&p.y<=t.y+t.o.h&&p.y+p.o.h>=t.y&&inside(t,p.x,p.z,.1))touching=true;
     if(t.o.kind==="line"&&inside(t,p.x,p.z))dark=true;
     if(d<p.o.rate&&(t.o.kind==="person"||t.vehicle)&&!isBelow(doc,p.o.id,t.o.id))detected=true;
   }
   light=clamp(light,0,100);
   if(p.o.geometricProbe)p.immersion=wet??0;
   let value;
   if(key==="line-sensor"){value=dark?0:1;p.signal=dark?"黑线":"浅色";}
   else if(key==="float"||senses(p.probe)==="接触开关"){
     value=+(key==="float"?wet!=null&&(p.o.geometricProbe?wet===1:wet>=p.o.level):touching);
     p.signal=key==="float"&&p.o.geometricProbe&&wet==null?"未放入水箱":value?"闭合":"断开";
   }
   else if(key==="pir"){value=+detected;p.signal=detected?"有目标":"无目标";}
   else if(key==="water"||key==="soil"){value=wet??0;p.signal=wet==null?"未放入水箱":value.toFixed(1)+"%";}
   else if(key==="mq2"){value=doc.smoke;p.signal=value+"%";}
   else if(key==="ldr"){value=light;p.signal=light.toFixed(1)+"%";}
   else {
     const env={temp:round(sample(s,p,"temp",ambient)),rh:round(clamp(sample(s,p,"rh",doc.rh),0,100)),lux:Math.round(Math.max(0,sample(s,p,"lux",light*10)))};
     A.climate.set(id,env);p.signal=check?.spec.thermal?env.temp+" °C":key==="bh1750"?env.lux+" lx":env.temp+" °C"+(["bmp280","ds18b20","tmp102"].includes(key)?"":" · "+env.rh+"%");
   }
   if(value!==undefined){
     const digital=["line-sensor","pir","float"].includes(key)||senses(p.probe)==="接触开关";
     const actual=value;value=round(clamp(sample(s,p,"value",value,1,digital),0,digital?1:100));
     if(actual!==value)p.signal+=" → "+value+(digital?"":"%");
     if((key==="line-sensor"||p.probe.model.io==="switch")&&A.levels.get(id)!==value)refresh=true;
     A.levels.set(id,value);
   }
 }
 // A high-impedance temperature output is read only by a directly connected ADC.
 for(const c of s.energy?.checks||[]){
   const spec=c.spec.thermal;
   if(!spec)continue;
   const sensor=s.states.size?[...s.states.values()].find(t=>t.probe===c.p&&!t.error):null;
   const temp=sensor?A.climate.get(c.p.id)?.temp:ambient;
   c.outV=!c.warn&&Number.isFinite(temp)&&temp>=spec.min&&temp<=spec.max?spec.zero+temp*spec.slope:null;
   A.climate.set(c.p.id,{temp,outV:c.outV});
   if(sensor&&c.outV!=null)sensor.signal+=" · "+(c.outV*1000).toFixed(1)+" mV";
 }
 if(refresh)A.refreshParts();
}


// Reproducible sample-and-hold with response time, fixed bias and RMS noise.
// Error is expressed in the probe's physical units, before the board ADC.
export function sample(scene,t,field,input,scale=1,binary=false){
 const config=deviceSpec(t.probe)?.sensing?.[field];
 const o=config?((t.measurements??={})[field]??=calibrated(t.o,config)):t.o;
 if(!(o.noise||o.bias||o.sensorDelay||o.period||o.lag||o.quantum))return input;
 const signals=t.samples??=new Map();
 if(!signals.has(field)){
   let seed=scene.doc.seed;
   for(const c of o.id+field)seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0;
   signals.set(field,{seed,last:scene.time,next:0,y:input,q:[],held:0});
 }
 const s=signals.get(field),now=scene.time;
 s.y=o.lag?s.y+(input-s.y)*(-Math.expm1(-(now-s.last)*1000/o.lag)):input;s.last=now;
 if(now+1e-9>=s.next){
   s.next=now+o.period/1000;
   const rand=()=>((s.seed=(Math.imul(1664525,s.seed)+1013904223)>>>0)+.5)/4294967296;
   let y=s.y;
   if(!binary){
     y+=(o.bias+o.noise*Math.sqrt(-2*Math.log(rand()))*Math.cos(2*Math.PI*rand()))*scale;
     if(o.quantum)y=Math.round(y/(o.quantum*scale))*o.quantum*scale;
   }
   s.q.push([now+o.sensorDelay/1000,binary?Number(y>=.5):y]);
 }
 while(s.q.length&&s.q[0][0]<=now+1e-9)s.held=s.q.shift()[1];
 return s.held;
}


// DC equivalent circuit in SI units. GPIO and bridges use a cycle-averaged PWM model.
const resKeys="resistor220 resistor10k resistor carbon r0603 r0805 r1206 cement".split(" ");
const capKeys="ceramic c0603 c0805 c1206 film cap solidcap supercap".split(" ");
const finite=(v,min,max,def)=>Number.isFinite(v)?clamp(v,min,max):def;
const rpm=60/(2*Math.PI);
const cells={
 aa1:[2000,.14],aa2:[2100,.08],aa2dry:[2000,.28],aa3:[2000,.42],aa4:[2000,.56],aa6:[2000,.84],aaa2:[950,.45],
 pack2s:[2600,.12],cell18650:[2600,.06],cell21700:[4200,.035],battery9v:[500,1.7],lipo1s:[900,.07],lipo3:[2200,.06],lipo4:[2200,.08],
 lifepo4:[2000,.055],lead12:[7000,.035],cr2032:[220,16]
};
export function powerSettings(input){
 return (Array.isArray(input)?input:[]).slice(0,100).filter(s=>s&&typeof s.id==="string").map(s=>({
   id:s.id.slice(0,140),soc:finite(s.soc,0,100,100),capacity:finite(s.capacity,1,500000,2000),
   internal:finite(s.internal,.001,100, .1),limit:finite(s.limit,.01,500,10)
 }));
}
export function supplies(A,doc){
 const devices=new Map(A.items.map(p=>[p.id,p]));
 return (A.sources?.()||[]).map(s=>{
   const part=devices.get(s.id),key=part?.model.key,profile=deviceSpec(part)?.cell,cell=profile?[profile.capacity,cells.cr2032[1]]:cells[key],li=["pack2s","cell18650","cell21700","lipo1s","lipo3","lipo4"].includes(key);
   const id=s.id+"."+s.positive;
   const defaults={id,internal:cell?.[1]??(key==="esp"?.22:.07),capacity:cell?.[0]||2000,soc:100,
     limit:cell?Math.min(150,Math.max(.1,s.volts/(cell[1]*2))):key==="esp"?.55:2};
   const cfg=doc.power.find(v=>v.id===id)||defaults;
   return {...s,cfg,profile,cell:!!cell,li,key,label:(part?.label||s.id)+(key==="esp"?" · "+s.positive:""),
     soc:cfg.soc,temperature:doc.temp,ah:0,wh:0,current:0,voltage:0,trip:"",over:0};
 });
}
function openVoltage(s){
 if(!s.cell)return s.volts;
 const f=s.soc/100;
 const profile=s.profile?[[0,s.profile.cutoff/s.profile.volts],[.1,.83],[.6,.95],[1,1]]:s.li?[[0,3],[.1,3.48],[.5,3.77],[.9,4.08],[1,4.2]]:
    s.key==="lifepo4"?[[0,2.6],[.1,3.1],[.9,3.35],[1,3.6]]:
    [[0,.68],[.15,.78],[.6,.91],[1,1]];
 for(let i=1;i<profile.length;i++){
   const [x,a]=profile[i-1],[y,b]=profile[i];
   if(f<=y)return (a+(b-a)*(f-x)/(y-x))*s.volts/(s.li?3.7:s.key==="lifepo4"?3.2:1);
 }
 return s.volts;
}
function spec(text){
 const m=String(text).match(/^([\d.]+)\s*([Mkmµμunp]?)/);
 return m?Number(m[1])*({M:1e6,k:1e3,m:1e-3,μ:1e-6,µ:1e-6,u:1e-6,n:1e-9,p:1e-12}[m[2]]||1):0;
}
export function branchParts(A){
 return A.items.filter(p=>resKeys.includes(p.model.key)||capKeys.includes(p.model.key)||["ntc","pot10k","pot","trimpot","slider","redled","white-led","ir-led"].includes(p.model.key)||p.model.io==="led"||deviceSpec(p)?.meter||deviceSpec(p)?.photodiode||deviceSpec(p)?.diode||deviceSpec(p)?.referenceVoltage||deviceSpec(p)?.electronic);
}
function makeBranches(s){
 const result=[];
 for(const p of branchParts(s.A)){
   const {key,contacts}=p.model;
   const [a,b]=contacts.map(c=>c[0]),value=spec(p.model.spec||p.model.defaultSpec||p.model.specs?.[0]);
   function branch(kind,x,y,r,props={}){
     result.push({kind,p,x,y,r,name:p.label,voltage:0,current:0,power:0,temperature:s.doc.temp,...props});
   }
   const meter=deviceSpec(p)?.meter;
   const device=deviceSpec(p)?.electronic;
   const {diode,referenceVoltage}=deviceSpec(p)||{};
   const photodiode=deviceSpec(p)?.photodiode;
   if(photodiode)branch("photodiode","K","A",Infinity,{photodiode});
   else if(referenceVoltage)branch("probe","REF","A",Infinity,{referenceVoltage});
   else if(diode?.tvs)branch("probe","K","A",Infinity,{diode});
   else if(diode)branch("diode","A","K",.03,{diode,vf:diode.vf-.03*diode.maxI,on:false});
   else if(device)branch("discrete","", "",0,{device,reg:null,conducting:false});
   else if(meter)for(const pins of meter.channels||[meter.pins]){
     branch("meter",pins+"+",pins+"-",meter.milliohm/1000,{meter,reading:null,name:p.label+(meter.channels?" · "+pins:"")});
   }
   else if(["pot10k","pot","trimpot","slider"].includes(key)){
     const [plus,tap,minus]=key==="pot10k"?["VCC","SIG","GND"]:["A","W","B"];
     const total=key==="pot10k"?1e4:value;
     branch("wiper",plus,tap,total/2,{total,first:true});
     branch("wiper",tap,minus,total/2,{total,first:false});
   }
   else if(key==="ntc"||resKeys.includes(key))branch("resistor",a,b,({resistor220:220,resistor10k:1e4,ntc:1e4})[key]??Math.max(.001,value),
     {rated:({cement:5,r0603:.1,r0805:.125,r1206:.25})[key]||.25});
   else if(capKeys.includes(key)&&value>0)branch("cap",a,b,0,{cap:value});
   else branch("led",a,b,8,{vf:key==="white-led"?2.9:key==="ir-led"?1.15:1.85,on:false});
 }
 return result;
}
// Each edge is a Norton branch: positive current is from a to b.
// Components use separate reference nodes, so floating rails don't share a hidden ground.
export function solve(edges){
 const parent=new Map(),root=x=>{while(x!==parent.get(x)){parent.set(x,parent.get(parent.get(x)));x=parent.get(x)}return x};
 for(const {a,b} of edges){
   if(!parent.has(a))parent.set(a,a);if(!parent.has(b))parent.set(b,b);
   const u=root(a),v=root(b);if(u!==v)parent.set(u,v);
 }
 const ids=new Map();for(const k of parent.keys())if(k!==root(k))ids.set(k,ids.size);
 const n=ids.size;
 if(n>300)throw Error("直流电路超过 300 个独立节点，请拆分电路。");
 const mat=Array.from({length:n},()=>new Float64Array(n+1));
 for(const {a,b,g,i} of edges){
   const u=ids.get(a),v=ids.get(b);if(u===v)continue;
   if(u!=null){mat[u][u]+=g;mat[u][n]-=i;if(v!=null)mat[u][v]-=g}
   if(v!=null){mat[v][v]+=g;mat[v][n]+=i;if(u!=null)mat[v][u]-=g}
 }
 for(let k=0;k<n;k++){
   const p=mat[k];if(Math.abs(p[k])<1e-14)continue;
   for(let r=k+1;r<n;r++){
     const row=mat[r];if(!row[k])continue;
     const f=row[k]/p[k];for(let j=k+1;j<=n;j++)row[j]-=p[j]*f;
   }
 }
 const x=new Float64Array(n);
 for(let k=n-1;k>=0;k--){
   const row=mat[k];let sum=row[n];for(let j=k+1;j<n;j++)sum-=row[j]*x[j];
   x[k]=Math.abs(row[k])<1e-14?0:sum/row[k];
 }
 return (a,b)=>parent.has(a)&&parent.has(b)&&root(a)===root(b)?(x[ids.get(a)]||0)-(x[ids.get(b)]||0):undefined;
}
function heat(temp,ambient,watts,capacity,thermal,dt){
 return clamp(temp+(ambient+thermal*watts-temp)*(-Math.expm1(-dt/(capacity*thermal))),-50,450);
}
function motorPins(c){
 const k=c.part?.model.key;
 if(k==="tt")return ["M1 红线","M2 黑线"];
 if(k==="car-chassis")return c.index?["R+","R−"]:["L+","L−"];
 if(["motor130","motor775","n20","pololu2381"].includes(k))return c.part.model.contacts.slice(0,2).map(row=>row[0]);
}
export function bridgeR(spec,v,amps){
 if(spec?.sat){
   const [[i1,d1],[i2,d2]]=spec.sat;
   const i=clamp(amps,i1,i2);
   return (d1+(i-i1)*(d2-d1)/(i2-i1))/i;
 }
 if(spec?.lowR)return spec.lowR+(spec.r-spec.lowR)*clamp((v-2.7)/2.3,0,1);
 return spec?.r??.28;
}
export function createEnergy(scene){
 const {doc,A,states}=scene;
 const sources=supplies(A,doc),branches=makeBranches(scene),motors=[],flights=[],servos=[];
 for(const t of states.values()){
   if(!t.error&&t.o.kind==="lamp")t.led=branches.find(b=>b.kind==="led"&&b.p===t.used[0]?.part);
 }
 const checks=A.items.filter(p=>deviceSpec(p)?.rails).map(p=>({p,spec:deviceSpec(p),volts:null}));
 for(const b of branches)if(b.meter)b.supply=checks.find(c=>c.p===b.p);
 const drivers=A.items.filter(p=>A.drivers?.[p.model.key]);
 let net,voltage=()=>undefined,updated=-1,signature="";
 const switches=A.items.filter(p=>p.model.io==="switch"||p.model.key==="button6");
 for(const t of states.values()){
   if(t.error)continue;
   const o=t.o;
   for(const [index,c] of t.used.entries()){
     const pins=motorPins(c);
     if(pins){
       const m={t,c,pins,index,rated:deviceSpec(c.part)?.motor,o:calibrated(o,motorFit(c.part)),omega:0,amps:0,rpm:0,torque:0,temperature:doc.temp,ratio:0,stall:0,over:0};
       motors.push(m);(t.motors??=[])[index]=m;
     }
     if(c.type==="joint"&&c.part){
       const p=c.part;
       servos.push({p,t,index,pins:p.model.key==="servo"?["VCC 红线","GND 棕线"]:["VCC","GND"],amps:.02,prev:90});
     }
   }
   if(o.kind==="flight"&&t.used[0]?.part)flights.push(t);
 }
 function refresh(){
   const key=switches.map(p=>Number(A.levels.get(p.id)??p.params?.closed??p.level)).join(",");
   if(net&&key===signature&&scene.time-updated<.1)return;
   signature=key;updated=scene.time;net=A.net();
   function pair(item,id,[a,b]){item.a=net(id,a);item.b=net(id,b)}
   for(const src of sources)pair(src,src.id,[src.positive,src.negative]);
   for(const check of checks){
     const [high,low]=check.spec.rails.map(pins=>pins.map(pin=>net(check.p.id,pin)).filter(k=>k!=null));
     check.high=high;check.low=low;
     check.a=high.find(n=>sources.some(src=>n===src.a||n===src.b))??high[0];
     check.b=low.find(n=>sources.some(src=>n===src.b||n===src.a))??low[0];
   }
   for(const b of branches)if(b.device)setupDiscrete(b,net);else pair(b,b.p.id,[b.x,b.y]);
   for(const servo of servos)pair(servo,servo.p.id,servo.pins);
   for(const t of flights)pair(t,t.used[0].part.id,["VBAT","GND"]);
   for(const m of motors){
     pair(m,m.c.part.id,m.pins);m.bridge=false;m.drop=0;m.driver=null;
     const {a,b}=m;
     for(const d of drivers){
       const dr=A.drivers[d.model.key];
       if(!dr.channels.some(row=>{
         const x=net(d.id,row[3]),y=net(d.id,row[4]);
         return x!==y&&((a===x&&b===y)||(a===y&&b===x));
       }))continue;
       pair(m,d.id,["VM",dr.ground]);m.bridge=true;m.driver=deviceSpec(d)?.bridge;m.driverName=d.model.key;
       m.minimum=dr.supply[0];m.maximum=dr.supply[1];break;
     }
   }
 }
 function step(dt){
   refresh();
   const ambient=scene.air?.temperature??doc.temp;
   const edges=[];
   function stamp(obj,g,i=0){if(obj.a!=null&&obj.b!=null&&g>0)edges.push({a:obj.a,b:obj.b,g,i});}
   for(const src of sources){
     src.voc=openVoltage(src);src.r=src.cfg.internal*(src.cell?1+Math.max(0,20-ambient)*.02:1);
     if(src.cell&&src.soc<=0)src.trip="电量耗尽";
     if(src.a===src.b)src.trip="短路保护";
     if(!src.trip)stamp(src,1/src.r,-src.voc/src.r);
   }
   for(const c of checks){
     const a=c.spec;
     // A single load per package. A heater is resistive. Model operating current
     // as a conductance around the last valid supply point, never across a missing pin.
     const idle=a.bridge?.idle&&!motors.some(m=>m.driver===a.bridge&&m.d);
     const amps=idle?a.bridge.idle:(a.microamps||0)*1e-6;
     c.g=a.heater?1/a.heater:a.atVolts?amps/a.atVolts:amps/Math.max(a.vmin,c.volts??(idle?5:3.3));
     if(c.g>0)stamp(c,c.g);
     if(a.logic&&c.bits)for(const [pin,value] of Object.entries(c.bits)){
       if(value==null)continue;
       const to=net(c.p.id,pin);
       if(to!=null)stamp({a:value?c.a:c.b,b:to},1/40);
     }
   }
   const gpio=A.gpio?.();
   for(const r of branches)r.pwm=1;
   if(gpio)for(const [pin,v] of Object.entries(gpio)){
     const a=net(A.board,pin),b=net(A.board,"GND-R");
     if(!a||!(edges.some(e=>e.a===a||e.b===a)||branches.some(r=>r.a===a||r.b===a||r.ctrl===a)))continue;
     let drive=clamp(v,0,1)*3.3;
     // Model a dedicated GPIO -> series R -> LED path by its on-state current and duty.
     if(v>0&&v<1){
       const rs=branches.filter(r=>r.a===a||r.b===a);
       if(rs.length===1&&rs[0].kind==="resistor"){
         const r=rs[0],tap=r.a===a?r.b:r.a;
         const led=branches.find(d=>d.kind==="led"&&d.a===tap&&d.b===b);
         if(led&&branches.filter(d=>d.a===tap||d.b===tap).length===2){
           led.pwm=r.pwm=v;drive=led.vf+v*(3.3-led.vf);
         }
       }
     }
     stamp({a,b},1/30,-drive/30);
   }
   for(const b of branches){
     if(b.device){driveDiscrete(b,stamp);continue;}
     if(b.meter?.hall&&b.reading)stamp({a:net(b.p.id,"OUT"),b:b.supply.b},.01,-b.reading.outV*.01);
     if(b.photodiode||b.kind==="led"||b.kind==="diode"||b.kind==="probe")continue;
     if(b.kind==="wiper"){
       const u=(A.levels.get(b.p.id)??b.p.level??50)/100;
       b.r=Math.max(.01,b.total*(b.first?1-u:u));
     }
     if(b.p.model.key==="ntc")b.r=1e4*Math.exp(3950*(1/(b.temperature+273.15)-1/298.15));
     if(b.cap)b.r=dt/b.cap;
     stamp(b,1/b.r,b.cap?-b.voltage/b.r:0);
   }
   for(const m of motors){
     const o=m.o;
     m.d=clamp((m.c.read()||0)/100,-1,1);
     if(!m.bridge)m.d=1;
     if(m.bridge&&m.bus!=null&&Math.sign(m.d)===Math.sign(m.omega)&&Math.abs(m.omega*o.ke*o.gear)>Math.abs(m.d*m.bus)+.02)m.d=0;
     if(m.trip||m.a===m.b)m.d=0;
     m.copper=o.resistance*(1+.00393*(m.temperature-25));
     m.drop=m.bridge?bridgeR(m.driver,m.bus??5,Math.abs(m.amps)):0;
     m.r=m.copper+m.drop;
     m.k=o.ke*o.gear;
     m.emf=m.k*m.omega;
     // Average bridge input current equals duty times winding current.
     if(!m.driver&&m.d!==0)stamp(m,m.d*m.d/m.r,-m.d*m.emf/m.r);
   }
   for(const s of servos){
     const target=s.t.used[s.index].read();
     const o=s.t.o;
     s.torque=Math.abs(s.t.moments?.[s.index]||0)*o.limit/(90*.78);
     const volts=s.t.rails?.[s.index]??5;
     const fit=servoFit(s.p,volts);
     s.capacity=fit&&!o.manual.includes("servoNm")?fit.servoNm:o.servoNm*volts/5;
     if(fit)(s.t.servoSpeed??=[])[s.index]=fit.speed;
     const ratio=s.torque/Math.max(.001,s.capacity);
     (s.t.servoLoad??=[])[s.index]=ratio;
     s.amps=Number.isFinite(target)?.018+o.servoA*clamp(ratio+Math.abs(target-s.prev)/50,0,1):0;
     if(Number.isFinite(target)){
       const slew=(fit?.speed??280)*dt;
       s.prev+=clamp(target-s.prev,-slew,slew);
     }
     stamp(s,s.amps/5);
   }
   for(const t of flights)stamp(t,(t.electricPower||0)/Math.max(16,(t.bus??11.1)**2));
   const fixed=edges.length;
   for(let i=0;i<6;i++){
     edges.length=fixed;
     for(const m of motors)if(m.driver&&m.d!==0)stamp(m,m.d*m.d/m.r,-m.d*m.emf/m.r);
     for(const b of branches)if(b.kind==="led"||b.kind==="diode")stamp(b,b.on?1/b.r:1e-9,b.on?-b.vf/b.r:0);
     const receivers=branches.filter(b=>b.photodiode);
     if(receivers.length){
       // Measure the open-circuit bias, then the resistance seen at the two terminals.
       const baseline=solve(edges);
       for(const b of receivers){
         b.bias=baseline(b.a,b.b);b.current=0;
         if(!(b.bias>0))continue;
         const test=solve([...edges,{a:b.a,b:b.b,g:0,i:1e-4}]);
         const r=Math.max(0,(b.bias-test(b.a,b.b))/1e-4);
         const target=b.photodiode.light*clamp(doc.light,0,100)/100;
         const leak=b.photodiode.dark/10;
         b.current=Math.min(target,b.bias/Math.max(.001,r));
         stamp(b,leak,b.current);
       }
     }
     voltage=solve(edges);let changed=false;
     for(const m of motors)if(m.driver&&m.d!==0&&i<5){
       const bus=voltage(m.a,m.b)??0;
       const drop=bridgeR(m.driver,bus,Math.abs((m.d*bus-m.emf)/m.r));
       if(Math.abs(m.drop-drop)>.00001){changed=true;m.drop=drop;m.r=m.copper+drop;}
     }
     for(const b of branches)if(b.kind==="led"||b.kind==="diode"){
       const on=voltage(b.a,b.b)>b.vf;if(on!==b.on){b.on=on;changed=true}
     }
     if(!changed)break;
   }
   const read=b=>voltage(b.a,b.b)??0;
   for(const c of checks){
     const {spec:a,high,low}=c;
     const values=[];
     let missing=0;
     const groups=[...new Set(low)];
     const used=new Set();
     for(const node of high){
       let found=false;
       for(const gnd of groups){
         const v=node===gnd?0:voltage(node,gnd);
         if(v==null)continue;
         found=true;used.add(gnd);values.push(v);
       }
       if(!found)missing++;
     }
     missing+=low.filter(k=>!used.has(k)).length;
     const driven=high.some(n=>sources.some(src=>!src.trip&&voltage(n,src.b)!=null));
     c.volts=values.length&&driven?values.find(v=>v<a.vmin-1e-6||v>a.vmax+1e-6)??values[0]:null;
     c.current=c.g*read(c);
     c.warn=c.volts==null?"未检测到供电回路":c.volts<-.001?"电源反接":c.volts<a.vmin-1e-6?"低于工作电压":c.volts>a.vmax+1e-6?"超过工作电压":missing?"部分电源脚悬空":"";
     c.extraV=null;
     if(!c.warn&&a.bands&&!a.bands.some(([lo,hi])=>c.volts>=lo-1e-6&&c.volts<=hi+1e-6))c.warn="不在推荐供电区间";
     if(a.secondary){
       const [positive,negative,min,max,rule]=a.secondary;
       const pos=net(c.p.id,positive),neg=net(c.p.id,negative);
       c.extraV=sources.some(src=>!src.trip&&voltage(pos,src.b)!=null)?voltage(pos,neg):null;
       c.warn||=c.extraV==null?positive+" 未供电":c.extraV<min-1e-6||c.extraV>max+1e-6?positive+" 超出 "+min+"–"+max+" V":rule==="track"&&c.extraV<c.volts-1e-6?positive+" 不得低于主供电":"";
     }
     if(!c.warn&&a.thermal&&(ambient<a.thermal.min||ambient>a.thermal.max))c.warn="超出温度模型范围";
     if(a.logic)sampleLogic(c,voltage,net);
     if(!c.warn&&a.range){
       const [t0,t1,h0,h1]=a.range;
       if(ambient<t0||ambient>t1||doc.rh<h0||doc.rh>h1)c.warn="超出传感器量程";
     }
   }
   for(const src of sources){
     src.voltage=read(src);src.current=src.trip?0:(src.voc-src.voltage)/src.r;
     const discharge=Math.max(0,src.current);src.ah+=discharge*dt/3600;
     src.wh+=discharge*Math.max(0,src.voltage)*dt/3600;
     if(src.cell)src.soc=Math.max(0,src.cfg.soc-src.ah*1e5/src.cfg.capacity);
     src.temperature=heat(src.temperature,ambient,src.current**2*src.r,45,14,dt);
     src.over=Math.max(0,src.over+(Math.abs(src.current)>src.cfg.limit?1:-1)*dt);
     if(src.over>.15)src.trip="过流保护";
     if(src.temperature>70)src.trip="过热保护";
     if(src.profile&&src.voltage<src.profile.cutoff&&discharge>1e-7)src.trip="到达电池终止电压";
     if(src.li&&src.voltage<src.volts*.78&&discharge>.001)src.trip="欠压保护";
   }
   for(const b of branches){
     if(b.photodiode){
       b.voltage=voltage(b.a,b.b);
       b.warn=b.bias==null?"检测端悬空":b.bias<=0?"需要反向偏置":b.voltage<.01?"偏置不足，光电流受限":b.voltage>10?"超过参考模型范围":"";
       if(b.bias>0)b.current+=b.voltage*b.photodiode.dark/10;
       b.power=b.voltage*b.current;
       continue;
     }
     if(b.kind==="probe"){
       b.voltage=voltage(b.a,b.b);
       b.warn=b.voltage==null?"检测端悬空":b.diode?(b.voltage<0?"正向连接，超出检查范围":b.voltage>=b.diode.knee?"达到反向击穿范围":b.voltage>b.diode.standby?"超过反向工作电压":""):"";
       continue;
     }
     if(b.device){readDiscrete(b,voltage);continue;}
     const v=read(b);
     b.current=b.kind==="led"||b.kind==="diode"?Math.max(0,(v-b.vf)/b.r):(v-(b.cap?b.voltage:0))/b.r;
     b.voltage=v;b.power=v*b.current;
     if(b.pwm<1)b.power=b.kind==="led"?b.current*(b.vf+b.current*b.r/b.pwm):b.power/b.pwm;
     if(b.meter){
       const g=b.supply?.b,vin=voltage(b.a,g),bus=voltage(b.b,g);
       const hasLead=node=>edges.filter(e=>e.a===node||e.b===node).length>1;
       const commonMin=b.meter.maxBus===85?-.3:0;
       b.warn=b.supply?.warn||(!b.supply?"检查 VCC 与 GND":
         b.a===b.b?"测量端被短接":
         !hasLead(b.a)||!hasLead(b.b)?"测量端未串入负载回路":
         b.meter.hall?(Math.abs(b.current)>b.meter.span?"超出量程":""):
         bus==null||vin==null?"检查测量回路与模块共地":
         Math.max(vin,bus)>b.meter.maxBus||Math.min(vin,bus)<commonMin-.000001?"超出共模范围":
         Math.abs(v)>b.meter.maxDrop?"超出测量范围":"");
       b.reading=b.warn?null:{bus,current:b.current,power:bus==null?null:bus*b.current};
       if(b.reading&&b.meter.hall)b.reading.outV=b.supply.volts*(.5+b.current*b.meter.hall/5);
       continue;
     }
     b.temperature=heat(b.temperature,ambient,b.cap?0:Math.max(0,b.power),b.rated===5?6:.34,b.rated===5?15:135,dt);
     b.warn=b.p.model.key==="supercap"&&v>2.7?"超过图示 2.7 V 额定电压":b.diode?(v< -b.diode.maxV?"超过反向峰值电压":b.current>b.diode.maxI?"超过平均正向电流":""):b.kind==="led"&&b.current>.022?"LED 过流":b.rated&&b.power>b.rated?"超过额定功率":b.temperature>90?"高温":b.x==="+"&&v<-.2?"反接":"";
   }
   for(const s of servos){(s.t.rails??=[])[s.index]=read(s);s.current=s.amps*read(s)/5;}
   for(const t of flights)t.bus=Math.max(0,read(t));
   for(const m of motors)motorStep(m,read(m),dt,doc,ambient);
 }
 A.adc?.((id,pin)=>{
   if(!net)return;
   const n=net(id,pin);if(!branches.some(b=>b.a===n||b.b===n))return;
   const v=voltage(n,net(id,"GND-R"));if(v!=null)return Math.round(clamp(v/3.3,0,1)*4095);
 });
 return {step,sources,branches,motors,flights,servos,checks};
}

function motorStep(m,bus,dt,doc,ambient){
 const {t}=m,o=m.o,shaft=o.shaft;
 m.bus=bus;
 const blocked=m.locked||o.locked||t.contact&&Math.sign(m.omega)===Math.sign(m.d);
 const enabled=!m.trip&&m.d!==0&&(!m.bridge||(bus>=m.minimum&&bus<=m.maximum));
 const v=enabled?m.d*bus:0;
 const loss=1e-4+o.viscous;
 // External load acts against motion. Reflect gravity and supported masses to the shaft.
 const lifting=o.kind==="lift"||o.motion==="rise";
 const weight=lifting?(o.payload+(t.carried||0))*doc.gravity*o.pulley:0;
 const load=(m.brake??o.loadNm)+(o.kind==="rover"?o.payload*doc.gravity*.018*o.pulley/2:0);
 const drive=enabled?v*m.k*o.efficiency/m.r:0;
 const drag=loss+(enabled?m.k*m.k*o.efficiency/m.r:0);
 const applied=drive-weight;
 if(shaft)m.omega=t.axialSpeed||0;
 else{
   const inertia=o.inertia+(o.payload+(t.carried||0))*o.pulley**2/(o.kind==="rover"?2:1);
   const sign=Math.sign(m.omega)||Math.sign(applied);
   const target=(applied-sign*load)/drag;
   const next=m.omega+(target-m.omega)*(-Math.expm1(-dt*drag/inertia));
   m.omega=(next*sign<=0&&Math.abs(applied)<=load)?0:next;
 }
 if(blocked)m.omega=0;
 m.amps=enabled?(v-m.k*m.omega)/m.r:0;
 m.torque=m.amps*m.k*o.efficiency;
 m.shaftTorque=m.torque-loss*m.omega-clamp(m.omega*5+Math.sign(m.torque)*1e-6,-1,1)*load;
 if(shaft){
   const staticLoad=Math.abs(m.omega)<.001;
   if(staticLoad)m.shaftTorque=Math.sign(m.torque)*Math.max(0,Math.abs(m.torque)-load);
   const inertia=t.axialInertia||o.inertia;
   m.shaftTorque*=(-Math.expm1(-drag*dt/inertia))*inertia/(drag*dt);
 }
 m.rpm=m.omega*rpm;
 m.ratio=clamp(m.rated?m.rpm/m.rated.rpm:m.omega/(6/.2475),-2,2);
 m.stall=enabled&&Math.abs(m.omega)<.5&&Math.abs(v)>.35?m.stall+dt:0;
 m.temperature=heat(m.temperature,ambient,m.amps*m.amps*(m.r-m.drop),o.thermalMass,o.thermalR,dt);
 if(m.temperature>=o.tripTemp)m.trip="绕组过热停机";
 m.lossV=m.drop*Math.abs(m.amps);
 const rating=m.driver?.threshold&&bus<m.driver.threshold?m.driver.low:m.driver?.over;
 m.warn=m.bridge&&bus>m.maximum?"驱动过压":rating&&Math.abs(m.amps)>rating?"超过驱动电流参考值":"";
 m.status=m.trip||(m.stall>.22?"堵转":m.bridge&&m.d&&!enabled?(m.warn||"驱动欠压"):Math.abs(m.amps)<.001?"空闲":"运行");
}


// Powered outputs are resistive drivers on the next solver tick. Resolve inputs against the local ground.
// Unconnected inputs remain unknown and do not turn an output into a fabricated 0 V source.
function sampleLogic(c,voltage,net){
 const {mode,thresholds}=c.spec.logic;
 const v=c.volts;
 const ports=pin=>net(c.p.id,pin);
 if(c.warn||!Number.isFinite(v)){c.bits={};c.memory={};c.digital="供电异常，输出高阻";return}
 const mem=c.memory??={};
 const [a,b]=v>thresholds[1][0]?thresholds.slice(1):thresholds;
 const weight=clamp((v-a[0])/(b[0]-a[0]),0,1);
 const [low,high]=[1,2].map(i=>a[i]+weight*(b[i]-a[i]));
 const inputs=[],out={};
 const bit=pin=>{
   const node=ports(pin);
   const u=node==null?undefined:voltage(node,c.b);
   let value;
   if(Number.isFinite(u)&&u>=-.001&&u<=v+.001){
     if(u<=low+1e-6)value=0;
     else if(u>=high-1e-6)value=1;
     else if(mode==="SCHMITT")value=mem[pin];
   }
   if(mode==="SCHMITT")mem[pin]=value;
   inputs.push([pin,value]);return value;
 };
 const inv=x=>x==null?undefined:1-x;
 if(mode==="DFF"){
   for(const i of [1,2]){
     const set=bit(i+"PRE"),clr=bit(i+"CLR"),d=bit(i+"D"),clk=bit(i+"CLK");
     let q=mem[i+"Q"];
     if(set==null||clr==null||(!set&&!clr))q=undefined;
     else if(!set)q=1;
     else if(!clr)q=0;
     else if(mem[i+"CLK"]===0&&clk===1)q=d;
     else if(clk==null)q=undefined;
     mem[i+"CLK"]=clk;mem[i+"Q"]=q;
     out[i+"Q"]=q;out["/"+i+"Q"]=inv(q);
   }
 }else if(mode==="PISO"){
   const load=bit("LOAD"),clk=bit("CLK"),inh=bit("INH");
   const cy=clk===1||inh===1?1:clk===0&&inh===0?0:undefined;
   const d=[..."ABCDEFGH"].map(bit),ser=bit("SER");
   if(load===0)mem.reg=d;
   else if(load==null||cy==null)mem.reg=[];
   else if(mem.clock===0&&cy===1)mem.reg=[ser,...(mem.reg||[])].slice(0,8);
   mem.clock=cy;out.QH=mem.reg?.[7];out["/QH"]=inv(out.QH);
 }else{
   const single=mode==="NOT"||mode==="SCHMITT";
   for(let i=1;i<=(single?6:4);i++){
     const x=bit(i+"A"),y=single?null:bit(i+"B");
     const both=x!=null&&y!=null;
     const and=x===0||y===0?0:both?1:undefined;
     const or=x===1||y===1?1:both?0:undefined;
     out[i+"Y"]=single?inv(x):mode==="NAND"?inv(and):mode==="NOR"?inv(or):mode==="AND"?and:mode==="OR"?or:both?x^y:undefined;
   }
 }
 c.bits=out;
 const unknown=inputs.filter(([,v])=>v==null).map(([p])=>p);
 c.digital=Object.entries(out).map(([p,y])=>p+"="+(y??"?")).join("  ");
 if(unknown.length)c.digital+="\n检查悬空或电平不确定的输入 "+unknown.join("、");
}


// DC switch approximation. Bipolar base currents are solved in the same network as the load.
// Published VCEO/VDS/IC limits are warnings, never operating set points.
function setupDiscrete(b,net){
 const t=b.device;
 const port=name=>net(b.p.id,name);
 const [input,common,output]=t.type==="bjt"?["C","E","B"]:t.type==="mos"?["D","S","G"]:["OUT","GND","IN"];
 b.a=port(input);b.b=port(common);b.ctrl=port(output);
}
function driveDiscrete(b,stamp){
 const s=b.device,sign=s.sign;
 if(s.type==="linear"){
   if(b.reg!=null){
     stamp(b,50,-b.reg*50);
     stamp({a:b.ctrl,b:b.b},0.00000000001,sign*Math.max(0,-sign*(b.current||0)));
   }
   return;
 }
 if(s.type==="bjt"&&b.baseOn)stamp({a:b.ctrl,b:b.b},.5,-sign*s.drop*.5);
 if(b.conducting)stamp(b,1/b.r);
}
function readDiscrete(b,voltage){
 const s=b.device,sign=s.sign;
 const ctrl=voltage(b.ctrl,b.b),out=voltage(b.a,b.b);
 b.drive=ctrl;b.voltage=out??0;b.warn="";
 if(s.type==="linear"){
   b.current=b.reg==null?0:(b.voltage-b.reg)*50;
   const input=sign*ctrl;
   b.reg=ctrl==null||input<=0?null:sign*Math.min(s.vout,Math.max(0,input-s.dropout));
   b.power=ctrl==null?0:Math.max(0,(b.voltage-ctrl)*b.current);
   b.warn=ctrl==null?"检查输入及地线":input<s.minimum?"低于稳压测试条件":input>s.maximum?"超过稳压测试条件":Math.abs(b.current)>s.amps?"输出电流超过测试范围":"";
   return;
 }
 b.current=b.conducting?b.voltage/b.r:0;
 b.power=b.voltage*b.current;
 if(s.type==="mos"){
   const point=s.points.filter(([v])=>ctrl!=null&&sign*ctrl>=v-.005).at(-1);
   b.conducting=!!point;b.r=point?.[1]??Infinity;
   if(!point&&sign*ctrl>.05)b.warn="栅极驱动低于手册导通电阻测试点";
 }else{
   const ib=b.baseOn?Math.max(0,(sign*ctrl-s.drop)*.5):0;
   b.ib=ib;
   b.baseOn=ctrl!=null&&sign*ctrl>s.drop;
   b.conducting=ib>1e-9&&sign*b.voltage>=-1e-6;
   b.r=s.satR;
   if(b.conducting&&Math.abs(b.current)>ib*s.force*1.01)b.warn="基极驱动不足，饱和估计不可靠";
   if(Math.abs(b.current)>s.maxI)b.warn="超过 IC 极限";
 }
 if(ctrl==null)b.warn=s.type==="mos"?"栅极或源极悬空":"基极或发射极悬空";
 if(out!=null&&sign*out<-.1)b.warn="反向接入，超出模型范围";
 if(Math.abs(b.voltage)>s.maxV)b.warn=s.type==="mos"?"超过 VDS 极限":"超过 VCEO 极限";
}
