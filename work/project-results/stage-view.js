import * as T from "./three.module.min.js";
import {clamp} from "./stage-model.js";

export function makeView(canvas,mode,cfg){
  const G=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:"low-power"});
  G.setPixelRatio(Math.min(1.65,devicePixelRatio||1));
  G.setClearColor(0xeaf1fa);
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-5,5,4,-4,.05,100);
  const side=mode==="rover"||mode==="flight";
  const colors={navy:0x19344f,ink:0x203951,blue:0x0875ed,steel:0x66819f,white:0xf9fcff,black:0x172333,orange:0xff8a32,mint:0x04c7ad};
  const {navy,ink,blue,steel,white,black,orange,mint}=colors;
  let azimuth=side?.41:.64,elevation=side?.8:.42,zoom=1,follow=false;
  const room=new T.Group(),body=new T.Group(),course=new T.Group();
  scene.add(room,body,course);
  scene.add(new T.HemisphereLight(0xffffff,0xb2c9e8,1.92));
  const sun=new T.DirectionalLight(0xfff8ee,2.05);sun.position.set(-3,8,5);scene.add(sun);
  const geo=new Map(),mat=new Map();
  function mesh(parent,type,color,x,y,z,sx,sy,sz,opacity=1){
    if(!geo.has(type))geo.set(type,type==="box"?new T.BoxGeometry():type==="ring"?new T.TorusGeometry(1,.047,7,42):
      type==="sphere"?new T.SphereGeometry(.5,18,12):new T.CylinderGeometry(type==="cone"?.09:.5,.5,1,26));
    const key=color+"-"+opacity;
    if(!mat.has(key))mat.set(key,new T.MeshStandardMaterial({color,roughness:.61,metalness:.06,transparent:opacity<1,opacity,depthWrite:opacity>=1}));
    const obj=new T.Mesh(geo.get(type),mat.get(key));
    obj.position.set(x,y,z);obj.scale.set(sx,sy,sz);parent.add(obj);return obj;
  }
  const box=(...a)=>mesh(a[0],"box",...a.slice(1)),cyl=(...a)=>mesh(a[0],"cyl",...a.slice(1));
  const ring=(p,col,x,y,z,r)=>{const o=mesh(p,"ring",col,x,y,z,r,r,r);o.rotation.x=Math.PI/2;return o;};
  const group=(p,x=0,y=0,z=0)=>{const b=new T.Group();b.position.set(x,y,z);p.add(b);return b;};
  const line=(p,pts,color,width=1)=>{
    const g=new T.BufferGeometry().setFromPoints(pts.map(v=>new T.Vector3(...v)));
    const o=new T.Line(g,new T.LineBasicMaterial({color,linewidth:width}));p.add(o);return o;
  };
  const tx=document.createElement("canvas");tx.width=tx.height=128;
  const pen=tx.getContext("2d"),grad=pen.createRadialGradient(64,64,0,64,64,64);
  grad.addColorStop(0,"#12274ac2");grad.addColorStop(.55,"#213e6550");grad.addColorStop(1,"#23406000");
  pen.fillStyle=grad;pen.fillRect(0,0,128,128);
  const shadowMap=new T.CanvasTexture(tx),plane=new T.PlaneGeometry();
  function shadow(p,x,z,w,d){
    const s=new T.Mesh(plane,new T.MeshBasicMaterial({map:shadowMap,transparent:true,depthWrite:false}));
    s.rotation.x=-Math.PI/2;s.scale.set(w,d,1);s.position.set(x,.012,z);p.add(s);return s;
  }
  box(room,0xb1c5d9,0,-.235,0,9.18,.24,6.36);
  box(room,0xe1eaf5,0,-.076,0,9.22,.15,6.4);
  const lines=[];
  for(let i=-4;i<=4;i+=.5)lines.push(i,.002,-3,i,.002,3);
  for(let k=-3;k<=3;k+=.5)lines.push(-4.4,.002,k,4.4,.002,k);
  const grid=new T.BufferGeometry();grid.setAttribute("position",new T.Float32BufferAttribute(lines,3));
  room.add(new T.LineSegments(grid,new T.LineBasicMaterial({color:0xc0d3e7})));
  for(const sign of [-1,1]){
    box(room,white,0,.01,sign*3.06,8.93,.022,.1);box(room,white,sign*4.46,.01,0,.1,.022,6.22);
    for(const x of [-4.38,4.38]){box(room,blue,x,.032,sign*3,.36,.024,.09);box(room,blue,x,.032,sign*3,.09,.024,.36);}
  }
  if(!side){cyl(room,0xd3e0f2,0,.006,0,5.56,.01,5.56);ring(room,white,0,.022,0,2.62);}
  const shade=shadow(room,0,0,1.4,1);
  const parts=[],rotors=[];
  const disc=(p,x,y,z,r,col)=>{const d=cyl(p,col,x,y,z,r,.07,r);d.rotation.x=Math.PI/2;return d;};
  if(mode==="rover"){
    body.scale.setScalar(1.08);
    box(body,navy,0,.19,0,.86,.15,.53);box(body,white,.015,.302,0,.78,.115,.52);
    box(body,blue,.018,.38,0,.73,.08,.49);
    box(body,ink,-.08,.441,0,.37,.06,.34);
    box(body,0x627c96,-.12,.49,.03,.21,.042,.2);
    for(let i=0;i<6;i++)box(body,0xffbf49,-.23+i*.055,.48,-.136,.027,.025,.027);
    box(body,white,.28,.49,0,.1,.156,.42);
    for(const s of [-1,1]){
      const eye=cyl(body,steel,.341,.506,s*.108,.15,.078,.15);eye.rotation.z=Math.PI/2;
      cyl(body,black,.384,.506,s*.108,.104,.008,.104).rotation.z=Math.PI/2;
      box(body,mint,.435,.213,s*.164,.02,.054,.104);
      box(body,orange,-.44,.214,s*.164,.022,.05,.103);
      for(const x of [-.26,.26]){
        const axle=group(body,x,.173,s*.315);parts.push(axle);
        const wheel=cyl(axle,black,0,0,0,.346,.123,.346);wheel.rotation.x=Math.PI/2;
        disc(axle,0,0,s*.064,.224,steel);disc(axle,0,0,s*.081,.152,white);
        disc(axle,.045,0,s*.094,.056,blue);
        for(let n=0;n<12;n++){
          const t=n*Math.PI/6;
          box(axle,ink,.168*Math.cos(t),.168*Math.sin(t),0,.022,.043,.139).rotation.z=t;
        }
      }
    }
    for(const x of [-2.65,2.65])ring(room,0x72baf9,x,.021,1.56,.53);
  }else if(mode==="flight"){
    ring(room,white,0,.03,0,.98);ring(room,blue,0,.034,0,.88);
    for(const x of [-.22,.22])box(room,blue,x,.021,0,.12,.01,.65);
    box(room,blue,0,.021,0,.44,.011,.12);
    cyl(body,ink,0,.22,0,.6,.2,.48);box(body,blue,0,.33,0,.49,.125,.38);
    box(body,white,0,.418,0,.35,.05,.28);box(body,navy,.29,.19,0,.2,.15,.23);
    cyl(body,black,.39,.19,0,.14,.06,.14).rotation.z=Math.PI/2;
    for(const x of [.48,-.48])for(const z of [-.48,.48]){
      const a=box(body,navy,x/2,.24,z/2,.63,.089,.12);a.rotation.y=-Math.atan2(z,x);
      cyl(body,ink,x,.24,z,.19,.24,.19);cyl(body,x>0?mint:orange,x,.27,z,.2,.06,.2);
      ring(body,steel,x,.35,z,.35);
      const rotor=group(body,x,.4,z);rotors.push(rotor);
      box(rotor,black,0,0,0,.64,.022,.079);cyl(rotor,white,0,.02,0,.1,.065,.1);
      cyl(body,ink,x*.77,.105,z*.77,.06,.2,.06);
    }
  }else if(mode==="arm"){
    shade.scale.set(2.6,2,1);
    cyl(body,navy,0,.12,0,1.14,.24,1.14);cyl(body,blue,0,.3,0,.9,.16,.9);
    cyl(body,white,0,.46,0,.66,.2,.66);
    const upper=group(body,0,.62,0),lower=group(upper,1.34,0,0),claw=group(lower,1.14,0,0);
    parts.push(upper,lower,claw);
    for(const [pivot,length] of [[upper,1.34],[lower,1.14]]){
      box(pivot,white,length/2,0,0,length,.29,.37);box(pivot,0x4275bd,length/2,0,.19,length*.6,.104,.028);
      const axis=cyl(pivot,blue,0,0,0,.51,.51,.51);axis.rotation.x=Math.PI/2;
      for(const z of [-.255,.255]){disc(pivot,0,0,z,.37,ink);disc(pivot,0,0,z*1.13,.17,steel);}
    }
    disc(claw,0,0,0,.32,navy);box(claw,steel,0,-.08,0,.4,.16,.21);
    for(const d of [-1,1])box(claw,ink,d*.145,-.24,0,.069,.29,.2);
    box(room,orange,1.65,.155,1,.31,.31,.31);shadow(room,1.65,1,.73,.65);
  }else if(mode==="tank"){
    shade.scale.set(4.8,3.8,1);cyl(body,navy,.34,.13,0,2.38,.25,2.38);
    cyl(body,0xbfe8ff,.34,1.35,0,2.24,2.22,2.24,.26);ring(body,steel,.34,2.48,0,1.12);
    parts.push(cyl(body,0x169cff,.34,.26,0,2.17,1,2.17,.79));
    for(let i=0;i<=10;i++)box(body,white,.34,.26+i*.21,1.123,i%5?.15:.36,.027,.025);
    box(body,blue,-1.55,.4,0,.73,.74,.9);
    disc(body,-1.55,.42,.49,.54,white);
    const gear=group(body,-1.55,.42,.54);parts.push(gear);
    for(const r of [0,Math.PI/2])box(gear,blue,0,0,0,.41,.087,.045).rotation.z=r;
    cyl(body,steel,-1.55,1.9,0,.145,2.38,.145);
    box(body,steel,-.82,3.01,0,1.62,.15,.15);
    parts.push(cyl(body,0x39cfff,-.08,2.02,0,.1,1.9,.1,.83));
  }else{
    shade.scale.set(6.3,3.75,1);
    box(body,navy,0,.22,0,4.04,.44,2.32);box(body,white,0,.47,0,4.13,.12,2.4);
    const wheel=group(body,-1.15,.94,.15);parts.push(wheel);
    for(const r of [0,Math.PI/3,2*Math.PI/3])box(wheel,blue,0,0,0,1.22,.16,.12).rotation.z=r;
    disc(wheel,0,0,.08,.26,ink);
    parts.push(box(body,0x45c4a5,.04,.56,.21,.54,1,.54));
    const dial=group(body,1.11,1.1,.25);parts.push(dial);
    disc(dial,0,0,0,.89,ink);box(dial,white,.15,0,.07,.41,.047,.05);
    const lamp=mesh(body,"sphere",orange,1.15,.68,.84,.31,.31,.31);parts.push(lamp);
    box(body,navy,0,1.59,-.82,3.45,2.11,.14);
    const label=document.createElement("canvas");label.width=768;label.height=416;
    const map=new T.CanvasTexture(label);map.colorSpace=T.SRGBColorSpace;
    const screen=new T.Mesh(new T.PlaneGeometry(3.23,1.91),new T.MeshBasicMaterial({map}));
    screen.position.set(0,1.59,-.74);body.add(screen);parts.push({map,label});
    azimuth=.22;elevation=.3;
  }
  const track=new T.Line(new T.BufferGeometry(),new T.LineBasicMaterial({color:0x0076ff}));
  scene.add(track);
  const dispose=o=>o.traverse(x=>{x.geometry?.dispose();x.material?.map?.dispose();x.material?.dispose();});
  let pathKey="",lastTrail="",oldW,oldH;
  function courseUpdate(w){
    const key=JSON.stringify([cfg.blocks,cfg.route,cfg.line,w.goal]);
    if(key===pathKey||!side)return;
    pathKey=key;
    for(const obj of [...course.children]){
      if(obj.isLine){obj.geometry.dispose();obj.material.dispose();}
      if(obj.material?.map)obj.material.dispose();
      course.remove(obj);
    }
    for(const [x,z] of cfg.blocks){
      shadow(course,x,z,.99,.92);cyl(course,navy,x,.045,z,.61,.09,.61);
      cyl(course,orange,x,.376,z,.54,.57,.54);cyl(course,white,x,.45,z,.544,.135,.544);
      cyl(course,orange,x,.68,z,.485,.057,.485);
    }
    if(mode!=="rover")return;
    if(cfg.line)box(course,black,.1,.02,1.83,.15,.02,2.34);
    if(cfg.route.length)line(course,cfg.route.map(([x,z])=>[x,.025,z]),0x749cdf);
    cfg.route.forEach(([x,z],i)=>{
      const color=i===w.goal?mint:0x6395d7;
      ring(course,color,x,.033,z,.23);cyl(course,color,x,.09,z,.147,.18,.147);
      if(i===w.goal){cyl(course,navy,x,.37,z,.036,.58,.036);box(course,mint,x+.154,.61,z,.31,.18,.038);}
    });
  }
  let focus=new T.Vector3();
  function render(w,text){
    const width=canvas.clientWidth,height=canvas.clientHeight;
    if(!width||!height)return;
    if(oldW!==width||oldH!==height){G.setSize(width,height,false);oldW=width;oldH=height;}
    courseUpdate(w);
    const aspect=width/height,top=elevation>1.5;
    const span=side?(follow?5.1:Math.max(top?7.6:9.25,(top?10.25:11.85)/aspect)):Math.max(5.05,6.65/aspect);
    const v=span/(2*zoom);
    camera.top=v;camera.bottom=-v;camera.left=-v*aspect;camera.right=v*aspect;
    camera.updateProjectionMatrix();
    focus.set(follow&&side?w.x:0,follow&&side?w.h+.3:mode==="flight"&&!top?.58:side?-.22:1.15,follow&&side?w.z:0);
    const rad=Math.cos(elevation)*14;
    camera.position.set(rad*Math.sin(azimuth),Math.sin(elevation)*14,rad*Math.cos(azimuth)).add(focus);
    camera.lookAt(focus);
    if(side){
      body.position.set(w.x,w.h,w.z);body.rotation.set(w.roll,-w.yaw,-w.pitch,"YXZ");
      shade.position.set(w.x,.012,w.z);shade.material.opacity=1-w.h*.16;
      parts.forEach((wheel,i)=>wheel.rotation.z=-w.a[i>>1]);
      rotors.forEach((r,i)=>r.rotation.y=w.turn*([1,2].includes(i)?1:-1));
    }else if(mode==="arm"){
      body.rotation.y=-w.yaw;parts[0].rotation.z=w.pitch;parts[1].rotation.z=w.roll-w.pitch;parts[2].rotation.z=-w.roll;
    }else if(mode==="tank"){
      const y=Math.max(.002,w.level*.021);
      parts[0].scale.y=y;parts[0].position.y=.26+y/2;parts[1].rotation.z=w.turn;
      parts[2].visible=w.a[0]>0;parts[2].scale.y=2.65-y;parts[2].position.y=2.91-(2.65-y)/2;
    }else{
      parts[0].rotation.z=-w.turn;parts[1].scale.y=.025+w.level*.011;parts[1].position.y=.55+parts[1].scale.y/2;
      parts[2].rotation.z=w.a[2]*Math.PI/180;parts[3].visible=w.a[3]>0;
      const {map,label}=parts[4];
      if(label.last!==text){
        label.last=text;const ctx=label.getContext("2d");ctx.fillStyle="#092038";ctx.fillRect(0,0,768,416);
        ctx.fillStyle="#8cf4e2";ctx.font="bold 42px monospace";
        text.split("\n").slice(0,6).forEach((s,i)=>ctx.fillText(s.slice(0,38),38,66+i*61,700));map.needsUpdate=true;
      }
    }
    const trailKey=String(w.trail.at(-1));
    if(trailKey!==lastTrail){track.geometry.dispose();track.geometry=new T.BufferGeometry().setFromPoints(w.trail.map(([x,z,y])=>new T.Vector3(x,Math.max(.04,y),z)));lastTrail=trailKey;}
    G.render(scene,camera);
  }
  return {render,dispose:()=>{dispose(scene);G.dispose();G.forceContextLoss();},
    orient:(dx,dy)=>{azimuth-=dx*.009;elevation=clamp(elevation+dy*.009,.14,1.56);},
    zoom:k=>zoom=clamp(zoom*k,.57,3.7),
    view:value=>{follow=value==="follow";zoom=1;azimuth=value==="top"?0:mode==="bench"?.22:.41;elevation=value==="top"?1.569:side?.8:.42;},
    point:e=>{
      const b=canvas.getBoundingClientRect(),ray=new T.Raycaster(),p=new T.Vector3();
      ray.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),camera);
      if(ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),0),p))return [p.x,p.z];
    }};
}
