// SI units. +x is forward at zero heading, positive yaw turns toward +z.
export const wheelLayout=Object.freeze([
 {side:-1,x:0,channel:0,label:"左轮",port:"L"},
 {side:1,x:0,channel:1,label:"右轮",port:"R"}
]);
export const capacity=350;
export const modes={rover:"地面小车",flight:"四旋翼",arm:"机械臂",tank:"水位与灌溉",bench:"通用装置"};
export const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
export const defaults={speed:1.45,track:0.46,response:0.09,trim:0,load:1,fill:13,drain:3,lag:0.18,wind:0};
export const ranges={speed:[0.15,4,.05],track:[.12,1,.01],response:[.02,1,.01],trim:[-30,30,1],load:[.65,1.5,.05],fill:[1,40,1],drain:[0,20,1],lag:[.04,2,.02],wind:[-1,1,.05]};
export const route=[[2.65,1.56],[2.65,-1.56],[-2.65,-1.56],[-2.65,1.56]];
export const posts=[[-1.05,.05],[1.1,-.15]];
export const angle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export const round=n=>Math.round(n*1000)/1000;
export function settings(raw={}){
  const valid=(a,count,initial)=>Array.isArray(a)&&a.length<=count&&a.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite))?
    a.map(([x,z])=>[clamp(x,-4,4),clamp(z,-2.6,2.6)]):initial.map(p=>[...p]);
  const cfg={route:valid(raw.route,16,route),blocks:valid(raw.blocks,12,posts),loop:raw.loop===true,line:raw.line===true,feedback:raw.feedback!==false,
    mode:Object.hasOwn(modes,raw.mode)?raw.mode:null,bindings:{}};
  for(const [k,[lo,hi]] of Object.entries(ranges))cfg[k]=Number.isFinite(raw[k])?clamp(raw[k],lo,hi):defaults[k];
  for(const key of Object.keys(modes))if(Array.isArray(raw.bindings?.[key]))cfg.bindings[key]=raw.bindings[key].slice(0,4).map(s=>typeof s==="string"?s.slice(0,50):"");
  return cfg;
}
export function createWorld(mode,level=35){
  return {mode,x:mode==="rover"?-2.65:0,z:mode==="rover"?1.56:0,h:0,yaw:0,pitch:0,roll:0,
    vx:0,vz:0,vy:0,l:0,r:0,speed:0,meters:0,time:0,contact:false,dark:false,level,
    a:mode==="arm"?[90,90,90,90]:[0,0,0,0],turn:0,goal:0,trail:[],slip:0,slipLong:0,slipTurn:0};
}
export function pilot(w,c){
  if(w.contact||w.dark||!c.route.length)return "stop";
  const distance=()=>Math.hypot(c.route[w.goal][0]-w.x,c.route[w.goal][1]-w.z);
  if(w.goal>=c.route.length)return "done";
  if(distance()<.24){
    w.goal++;
    if(w.goal===c.route.length){
      if(!c.loop)return "done";
      w.goal=0;
    }
  }
  const [x,z]=c.route[w.goal];
  const error=angle(Math.atan2(z-w.z,x-w.x)-w.yaw-(w.l-w.r)/c.track*c.response);
  return Math.abs(error)<.16?"forward":error>0?"right":"left";
}
export function advance(w,c,input,dt){
  w.time+=dt;
  const relax=(old,target,t)=>old+(target-old)*(1-Math.exp(-dt/t));
  const u=input.map(n=>clamp(Number.isFinite(n)?n:0,-100,100)/100);
  const moving=w.mode==="rover"||w.mode==="flight";
  const before=[w.x,w.z];
  if(w.mode==="rover"){
    w.l=relax(w.l,u[0]*c.speed*(1+c.trim/100),c.response);
    w.r=relax(w.r,u[1]*c.speed*(1-c.trim/100),c.response);
    const want=(w.l+w.r)/2;
    const grip=Number.isFinite(c.grip)?Math.max(0,c.grip):.65;
    const gravity=Number.isFinite(c.gravity)?Math.max(0,c.gravity):9.81;
    const maxAccel=grip*gravity;
    const maxDv=maxAccel*dt;
    const demand=want-w.speed;
    w.speed+=clamp(demand,-maxDv,maxDv);
    w.slipLong=Math.abs(demand)>maxDv+1e-9&&Math.abs(demand)>.001?clamp((Math.abs(demand)-maxDv)/Math.abs(demand),0,1):0;
    // A skid-steer turn also needs lateral grip. At low speed the yaw limit is
    // large; at speed it falls as mu*g / |v|. Excess steering becomes side slip.
    const requestedTurn=(w.l-w.r)/c.track;
    const maxTurn=Math.abs(w.speed)>.04&&maxAccel>0?maxAccel/Math.abs(w.speed):maxAccel>0?Infinity:0;
    const yawRate=clamp(requestedTurn,-maxTurn,maxTurn);
    w.slipTurn=Math.abs(requestedTurn)>maxTurn+1e-9?clamp((Math.abs(requestedTurn)-maxTurn)/Math.max(Math.abs(requestedTurn),.001),0,1):0;
    w.slip=Math.max(w.slipLong,w.slipTurn);
    const turn=yawRate*dt;
    w.x+=Math.cos(w.yaw+turn/2)*w.speed*dt;
    w.z+=Math.sin(w.yaw+turn/2)*w.speed*dt;
    w.yaw=angle(w.yaw+turn);
    w.a[0]+=w.l*dt/.14;w.a[1]+=w.r*dt/.14;
    w.dark=!!(c.line&&Math.abs(w.x+.33*Math.cos(w.yaw)-.1)<.075&&w.z+.33*Math.sin(w.yaw)>.66);
  }else if(w.mode==="flight"){
    // Reduced order, self-leveling virtual mixer. No aircraft autopilot or real motor model.
    w.a=w.a.map((n,i)=>relax(n,Math.max(0,u[i]),.12));
    const [fl,fr,rl,rr]=w.a;
    w.roll=relax(w.roll,clamp((fl+rl-fr-rr)*.68,-.46,.46),.26);
    w.pitch=relax(w.pitch,clamp((rl+rr-fl-fr)*.68,-.46,.46),.26);
    const lift=1.225*.105*.23**4*140**2*(fl*fl+fr*fr+rl*rl+rr*rr)/(.82*c.load);
    w.vy+=(lift*Math.cos(w.pitch)*Math.cos(w.roll)-9.81-2.6*w.vy)*dt;
    w.h=clamp(w.h+w.vy*dt,0,3.2);
    if(w.h===0||w.h===3.2)w.vy=0;
    w.vx=relax(w.vx,w.h?Math.sin(w.pitch)*lift*.5+c.wind:0,.32);
    w.vz=relax(w.vz,w.h?Math.sin(w.roll)*lift*.5:0,.32);
    if(w.h){w.x+=w.vx*dt;w.z+=w.vz*dt;}
    w.turn+=(fl+fr+rl+rr)*21*dt;
  }else if(w.mode==="arm"){
    w.a=w.a.map((n,i)=>relax(n,clamp(input[i]??90,0,180),c.lag));
    const shoulder=(25+w.a[0]*.69)*Math.PI/180,elbow=shoulder-(165-w.a[1]*.8)*Math.PI/180;
    const radius=1.34*Math.cos(shoulder)+1.14*Math.cos(elbow);
    w.h=.62+1.34*Math.sin(shoulder)+1.14*Math.sin(elbow);
    w.yaw=(w.a[2]-90)*Math.PI/180;w.x=radius*Math.cos(w.yaw);w.z=radius*Math.sin(w.yaw);
    w.pitch=shoulder;w.roll=elbow;w.contact=w.h<.18;
  }else if(w.mode==="tank"){
    w.a[0]=Math.max(0,u[0]);w.level=clamp(w.level+(c.fill*w.a[0]-c.drain)*dt,0,100);
    w.turn+=w.a[0]*dt*8;
  }else{
    w.a=input.map(n=>n??0);w.turn+=u[0]*dt*8;w.level=clamp(Math.abs(u[1])*100,0,100);
  }
  if(moving){
    const xmax=c.arena?c.arena[0]/2-.45:4.08,zmax=c.arena?c.arena[1]/2-.35:2.68;
    const x=clamp(w.x,-xmax,xmax),z=clamp(w.z,-zmax,zmax);
    w.contact=x!==w.x||z!==w.z;w.x=x;w.z=z;
    for(const [bx,bz] of c.blocks){
      const dx=w.x-bx,dz=w.z-bz,d=Math.hypot(dx,dz);
      if(d>=.64)continue;
      if(w.mode==="flight"&&w.h>=.71)continue;
      if(w.mode==="flight"&&Math.hypot(before[0]-bx,before[1]-bz)<.64&&w.vy<=0&&w.h>.58){
        w.h=.71;w.vy=0;w.contact=true;continue;
      }
      w.contact=true;w.x=clamp(bx+(d?dx/d:1)*.64,-4.08,4.08);w.z=clamp(bz+(d?dz/d:0)*.64,-2.68,2.68);
    }
    const distance=Math.hypot(w.x-before[0],w.z-before[1]);
    w.meters+=distance;
    if(w.mode==="flight"||w.contact)w.speed=distance/dt;
  }
  if(moving||w.mode==="arm"){
    const last=w.trail.at(-1);
    if(!last||Math.hypot(w.x-last[0],w.z-last[1],w.h-last[2])>.045){
      w.trail.push([w.x,w.z,w.h]);if(w.trail.length>600)w.trail.shift();
    }
  }
}
export function snapshot(w,c,live,paused){
  return {mode:w.mode,live,paused,x:round(w.x),z:round(w.z),h:round(w.h),yaw:round(w.yaw),speed:round(w.speed),
    level:round(w.level),a:w.a.map(round),line:c.line,contact:w.contact,goal:w.goal,
    route:w.mode==="rover"?c.route:[],blocks:["rover","flight"].includes(w.mode)?c.blocks:[]};
}
export function validSnapshot(o){
  const numbers=(arr,n)=>Array.isArray(arr)&&arr.length===n&&arr.every(v=>Number.isFinite(v)&&Math.abs(v)<1e8);
  const points=(list,n)=>Array.isArray(list)&&list.length<=n&&list.every(p=>numbers(p,2)&&Math.abs(p[0])<=4&&Math.abs(p[1])<=2.6);
  return o&&typeof o.mode==="string"&&Object.hasOwn(modes,o.mode)&&numbers([o.x,o.z,o.h,o.yaw,o.speed,o.level,o.goal],7)
    &&["live","paused","line","contact"].every(k=>typeof o[k]==="boolean")&&numbers(o.a,4)&&points(o.route,16)&&points(o.blocks,12);
}

export const logColumns=["time_s","x_m","z_m","height_m","heading_rad","speed_mps","level_percent","input1","input2","input3","input4","distance_m","state1","state2","state3","state4"];
// Match a measured curve to the host simulation clock, without extrapolating.
export function compareRun(trace,source,column){
  if(trace.length<2)throw Error("请先运行演示，至少保留两个采样点。");
  const measured=[];
  const number=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
  const lines=source.trim().split(/\r?\n/);
  if(lines.length>6001)throw Error("最多支持 6000 条实测记录。");
  let index=1;
  for(const [i,line] of lines.entries()){
    if(!line.trim())continue;
    const cells=line.trim().split(/[\s,，]+/);
    if(i===0&&/^(时间|秒|time|time_s|t)$/i.test(cells[0])){
      if(cells.length>2){index=cells.indexOf(logColumns[column]);if(index<1)throw Error("CSV 缺少列 "+logColumns[column]);}
      continue;
    }
    if(!number.test(cells[0])||!number.test(cells[index])||!Number.isFinite(+cells[0])||Math.abs(+cells[index])>1e8||+cells[0]<0)
      throw Error("第 "+(i+1)+" 行有误，请按「秒,实测值」填写。");
    const t=Number(cells[0]);
    if(measured.length&&t<=measured.at(-1)[0])throw Error("请按时间递增排列，移除重复时间。");
    measured.push([t,+cells[index]]);
  }
  const points=[];let j=1;
  for(const [t,v] of measured){
    if(t<trace[0][0]||t>trace.at(-1)[0])continue;
    while(trace[j][0]<t)j++;
    const a=trace[j-1],b=trace[j];
    const estimated=a[column]+(b[column]-a[column])*(t-a[0])/(b[0]-a[0]);
    points.push([t,v,estimated,v-estimated]);
  }
  if(points.length<2)throw Error("有效记录至少需要两条。当前仿真覆盖 "+trace[0][0]+" 至 "+trace.at(-1)[0]+" 秒。");
  const errors=points.map(p=>Math.abs(p[3]));
  return {points,ignored:measured.length-points.length,mean:errors.reduce((a,b)=>a+b,0)/points.length,peak:Math.max(...errors)};
}


// Fixed-input, single-parameter calibration. Keep the last third out of the fit.
export function fitRun(mode,column,points,trace,cfg) {
  if(points.length<6 || points.at(-1)[0]-points[0][0]<1 || trace[0][0]!==0)return null;
  const samples=trace.slice(1,trace.findIndex(row=>row[0]>=points.at(-1)[0])+1);
  if(!samples.length)return null;
  let name,weight,basis;
  if(mode==="rover"&&(column===11||column===5)){
    if(samples.some(row=>Math.abs(row[7]-row[8])>.01)||samples.at(-1)[11]<.2)return null;
    if(column===11 && points.some((p,i)=>p[1]<0 || i>0 && p[1]<points[i-1][1]))return null;
    name="speed";weight=p=>p[2]/cfg.speed;
    basis="按当前直行输入等比例估算，轮距、响应和偏差保持不变。";
  }else if(mode==="tank"&&column===6){
    const duty=samples[0][7]/100;
    if(duty<0||duty>1||samples.some(row=>Math.abs(row[7]/100-duty)>.001||row[6]<=0||row[6]>=100))return null;
    if(points.some(p=>p[1]<=0||p[1]>=100)||Math.abs(points.at(-1)[1]-points[0][1])<1)return null;
    if(duty===0){
      name="drain";weight=p=>-p[0];basis="按停泵期间的自然流失估算。";
    }else{
      name="fill";weight=p=>p[0]*duty;basis="按恒定泵输出估算，假定当前流失速率已校准。";
    }
  }else return null;
  const split=Math.floor(points.length*2/3);
  let xy=0,xx=0;
  for(const p of points.slice(0,split)){const x=weight(p);xy+=x*p[3];xx+=x*x;}
  if(xx<1e-6)return null;
  const [lo,hi,step]=ranges[name],value=round(Math.round((cfg[name]+xy/xx)/step)*step);
  if(!Number.isFinite(value)||value<lo||value>hi||value===cfg[name])return null;
  const holdout=points.slice(split);
  const error=v=>holdout.reduce((sum,p)=>sum+Math.abs(p[3]-(v-cfg[name])*weight(p)),0)/holdout.length;
  const before=error(cfg[name]),after=error(value);
  if(before<.001||after>=before*.9)return null;
  return {name,value,before,after,basis};
}
