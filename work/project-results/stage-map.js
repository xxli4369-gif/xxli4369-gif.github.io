// Compact, read-only mobile projection. The host alone advances the scene.
import {wheelLayout} from "./stage-model.js";
export function drawMap(el,s){
  const b=el.getBoundingClientRect(),dpr=Math.min(2,devicePixelRatio||1);
  const W=Math.round(b.width*dpr),H=Math.round(b.height*dpr);
  if(!W||!H)return;
  if(el.width!==W||el.height!==H){el.width=W;el.height=H;}
  if(s.mode==="world"){
    const ctx=el.getContext("2d"),unit=Math.min(W/(s.width+.8),H/(s.depth+.8));
    ctx.setTransform(unit,0,0,unit,W/2,H/2);
    ctx.fillStyle="#eff5fb";ctx.fillRect(-W/unit,-H/unit,2*W/unit,2*H/unit);
    ctx.strokeStyle="#c7d8ea";ctx.lineWidth=1/unit;
    for(let i=-s.width/2;i<=s.width/2;i++){ctx.beginPath();ctx.moveTo(i,-s.depth/2);ctx.lineTo(i,s.depth/2);ctx.stroke();}
    for(let i=-s.depth/2;i<=s.depth/2;i++){ctx.beginPath();ctx.moveTo(-s.width/2,i);ctx.lineTo(s.width/2,i);ctx.stroke();}
    for(const [x,z,w,d,yaw,signal,select,color,name,kind] of s.shapes){
      ctx.save();ctx.translate(x,z);ctx.rotate(yaw);ctx.fillStyle=color;ctx.globalAlpha=signal===0?.67:1;
      ctx.strokeStyle=select?"#066aff":"#264564";ctx.lineWidth=(select?3:1)/unit;
      ctx.beginPath();
      if(kind==="ball"||kind==="cyl"){
        ctx.ellipse(0,0,Math.abs(w/2),Math.abs(d/2),0,0,Math.PI*2);ctx.globalAlpha=1;
      }else ctx.rect(-w/2,-d/2,w,d);
      ctx.fill();ctx.stroke();
      if(kind==="rover"){ctx.fillStyle="#1e3047";for(const wheel of wheelLayout)ctx.fillRect(-w*.16,d*wheel.side*.5-.07,w*.32,.14)}
      ctx.fillStyle="#fff";
      if(kind==="plate"){
        ctx.strokeStyle="#8afff6";ctx.lineWidth=2/unit;
        ctx.beginPath();ctx.arc(0,0,Math.abs(d)*.16,0,Math.PI*2);ctx.stroke();
      }else if(kind==="ball")ctx.fillRect(-w*.45,-d*.06,w*.9,d*.12);
      else ctx.fillRect(w*.15,-d*.1,w*.3,d*.2);
      ctx.restore();
      if(!select&&s.shapes.length>7&&!["ball","plate","rover","flight"].includes(kind))continue;
      ctx.fillStyle="#193458";ctx.textAlign="center";ctx.font=(11*dpr/unit)+"px sans-serif";ctx.fillText(name,x,z+d/2+13*dpr/unit);
    }
    return;
  }
  const ctx=el.getContext("2d"),scale=Math.min(W/9.35,H/6.4);
  ctx.setTransform(scale,0,0,scale,W/2,H/2);
  ctx.fillStyle="#edf4fc";ctx.fillRect(-W/scale,-H/scale,2*W/scale,2*H/scale);
  function path(points,color,width=.03){
    ctx.strokeStyle=color;ctx.lineCap=ctx.lineJoin="round";ctx.lineWidth=width;
    ctx.beginPath();for(const [x,y] of points)ctx.lineTo(x,y);ctx.stroke();
  }
  function dot(x,y,r,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fill();}
  for(let i=-8;i<=8;i++)path([[i/2,-3],[i/2,3]],"#d6e3f1",.014);
  for(let i=-6;i<=6;i++)path([[-4.4,i/2],[4.4,i/2]],"#d6e3f1",.014);
  const ink="#243c57",blue="#1470ee",lime="#0ba792";
  if(s.mode==="rover"||s.mode==="flight"){
    path([[-4.4,-3],[4.4,-3],[4.4,3],[-4.4,3],[-4.4,-3]],"#adc7e3");
    if(s.line&&s.mode==="rover")path([[.1,.66],[.1,3]],ink,.14);
    if(s.route.length){path(s.route,"#90bafb");s.route.forEach(([x,z],i)=>dot(x,z,.11,i===s.goal?lime:blue));}
    for(const [x,z] of s.blocks)dot(x,z,.32,"#ffac5b");
    dot(s.x+.05,s.z+.08,.37,"#1a39552e");ctx.save();ctx.translate(s.x,s.z);ctx.rotate(s.yaw);
    if(s.mode==="flight"){
      for(const dx of [-.34,.34])for(const dz of [-.34,.34]){path([[0,0],[dx,dz]],ink,.09);dot(dx,dz,.2,ink);dot(dx,dz,.14,"#dce8f3");}
    }else{
      ctx.fillStyle=ink;ctx.fillRect(-.34,-.29,.68,.58);for(const wheel of wheelLayout)ctx.fillRect(-.135,.29*wheel.side-.055,.27,.11);
    }
    dot(0,0,.25,s.contact?"#ea6c26":blue);path([[-.04,-.11],[.11,0],[-.04,.11]],"white",.065);ctx.restore();
  }else if(s.mode==="arm"){
    const a=(25+s.a[0]*.69)*Math.PI/180;
    const p=[1.34*Math.cos(a),1.65-1.34*Math.sin(a)];
    const end=[s.x/Math.max(.01,Math.cos(s.yaw)),2.27-s.h];
    path([[0,1.65],p,end],blue,.3);for(const xy of [[0,1.65],p,end])dot(...xy,.23,ink);
  }else if(s.mode==="tank"){
    ctx.fillStyle="#cedded";ctx.fillRect(-1.9,-2,3.8,4);ctx.fillStyle=blue;ctx.fillRect(-1.9,2-.04*s.level,3.8,.04*s.level);
    dot(-2.7,1.7,.4,s.a[0]?lime:ink);
  }else{
    s.a.forEach((v,i)=>{const x=-2.55+1.7*i;ctx.fillStyle=blue;ctx.fillRect(x-.48,1.8-Math.min(4,Math.abs(v)*.035),.96,Math.min(4,Math.abs(v)*.035));dot(x,1.8,.1,ink);});
  }
}
export function mapPoint(el,e){
  const b=el.getBoundingClientRect(),scale=Math.min(b.width/9.35,b.height/6.4);
  return [(e.clientX-b.left-b.width/2)/scale,(e.clientY-b.top-b.height/2)/scale];
}
