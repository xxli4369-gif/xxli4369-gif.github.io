import {geometry} from "./mesh-tools.js";
import {rotationOf,wheelLayout} from "./assembly.js";
import * as T from "./three.module.min.js";
import {clamp} from "./stage-model.js";
import {rotorFrame,rotorDiameter} from "./world-model.js";
export function sceneView(canvas){
 const G=new T.WebGLRenderer({canvas,antialias:true,alpha:false});G.setPixelRatio(Math.min(devicePixelRatio,1.65));
 G.setClearColor(0xeff4fa);
 const scene=new T.Scene(),cam=new T.OrthographicCamera(-6,6,5,-5,.02,280);
 let alpha=.42,beta=.77,zoom=1,focus=false,model,handles=[],target=new T.Vector3(),root,outline;
 const pan=new T.Vector3(),section=new T.Plane(new T.Vector3(-1,0,0),0),spread=new Map();
 let inspection="";
 function separate(t){
    if(!inspection||inspection!=="explode")return 0;
    if(spread.has(t))return spread.get(t);
    const p=model.states.get(t.o.parent);
    const height=p?separate(p)+Math.max(.12,p.o.h*.48,t.o.h*.45):0;
    spread.set(t,height);
    return height;
 }
 const blue=0x0a73ed,ink=0x1c3756,steel=0x6a849d,white=0xf8fdff,base=0xdde9f6,orange=0xff912c;
 const geo={box:new T.BoxGeometry(),cyl:new T.CylinderGeometry(.5,.5,1,32),ball:new T.SphereGeometry(.5,20,14),ring:new T.TorusGeometry(.47,.026,8,44)};
 geo.cone=new T.ConeGeometry(.5,1,16);
 const edge=new T.EdgesGeometry(geo.box);
 const sun=new T.DirectionalLight(0xfffaff,2.15);sun.position.set(-3,9,5);scene.add(sun,new T.HemisphereLight(0xffffff,0xa7bfd6,1.94));
 const mats=new Map();
 const group=(p,x=0,y=0,z=0)=>{const obj=new T.Group();p.add(obj);obj.position.set(x,y,z);return obj;};
 function shape(k,p,c,x,y,z,w,h,d,opacity=1){
   const key=c+"-"+opacity;
   if(!mats.has(key))mats.set(key,new T.MeshStandardMaterial({color:c,roughness:.54,metalness:.07,opacity,transparent:opacity!==1,depthWrite:opacity===1}));
   const n=new T.Mesh(geo[k],mats.get(key));p.add(n);n.position.set(x,y,z);n.scale.set(w,h,d);return n;
 }
 const box=(...a)=>shape("box",...a),cyl=(...a)=>shape("cyl",...a),ball=(...a)=>shape("ball",...a);
 function gear(parent,o){
   const b=group(parent,0,.5,0);
   const n=Math.round(o.teeth),tooth=Math.PI*2/n;
   const contour=new T.Shape();
   for(let i=0;i<n;i++)for(const [a,r] of [[-.5,.484],[-.31,.484],[-.2,.54],[.2,.54],[.31,.484]]){
     const theta=(i+a+(o.anchor ? .5 : 0))*tooth;
     contour[i===0&&a===-.5?"moveTo":"lineTo"](r*Math.cos(theta),r*Math.sin(theta));
   }
   contour.closePath();
   for(let i=0;i<6;i++){
     const hole=new T.Path(),a=i*Math.PI/3;
     hole.absarc(.306*Math.cos(a),.306*Math.sin(a),.098,0,Math.PI*2,true);contour.holes.push(hole);
   }
   const geometry=new T.ExtrudeGeometry(contour,{depth:.93,steps:1,bevelEnabled:true,bevelThickness:.035,bevelSize:.008,bevelSegments:2,curveSegments:10});
   geometry.translate(0,0,-.465);geometry.rotateX(-Math.PI*.5);
   const gear=new T.Mesh(geometry,new T.MeshStandardMaterial({color:o.color,roughness:.36,metalness:.24}));
   gear.userData.dispose=true;b.add(gear);
   cyl(b,ink,0,.56,0,.311,.14,.311);cyl(b,0xadc5db,0,.68,0,.222,.15,.222);
   cyl(b,ink,0,.78,0,.106,.136,.106);box(b,white,0,.856,0,.072,.016,.016);
   box(b,white,.30,.515,.171,.33,.034,.018).rotation.y=-Math.PI/6;
   if(o.axis==="x")b.rotation.z=Math.PI/2;
   if(o.axis==="z")b.rotation.x=Math.PI/2;
 }
 function connector(t){
   const a=model.states.get(t.o.anchor),o=t.o;
   if(!o.dynamic||!a||!["spring","rope","rod"].includes(o.link))return;
   const g=group(root);
   if(o.link==="spring"){
     const pts=Array.from({length:161},(_,i)=>new T.Vector3(Math.sin(i*Math.PI/8)*.078,i/160,Math.cos(i*Math.PI/8)*.078));
     const tube=new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts),180,.013,6,false),new T.MeshStandardMaterial({color:0x2866a6}));
     tube.userData.dispose=true;g.add(tube);
   }else cyl(g,o.link==="rod"?steel:ink,0,.5,0,o.link==="rod"?.055:.018,1,o.link==="rod"?.055:.018);
   return ()=>{
     const v=new T.Vector3(t.x-a.x,t.y+t.o.h/2-a.y-a.o.h/2,t.z-a.z);
     g.position.set(a.x,a.y+a.o.h/2+.018,a.z);g.scale.y=v.length();
     g.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());
   };
 }
 function item(t){
   const o=t.o,c=o.color,g=group(root),b=group(g),k=o.kind;
   g.userData.pick=o.id;b.scale.set(o.w,o.h,o.d);
   let change=()=>{};
   if(o.mesh){
     const mesh=new T.Mesh(geometry(o),new T.MeshStandardMaterial({color:c,side:T.DoubleSide,roughness:.6}));
     mesh.userData.dispose=true;b.add(mesh);mesh.position.y=.5;
   }else if(o.form==="motor"||o.form==="pump"){
     box(b,c,-.17,.5,0,.59,.9,.89);
     cyl(b,steel,.19,.5,0,.81,.37,.81).rotation.z=Math.PI/2;
     cyl(b,ink,.44,.5,0,.21,.24,.21).rotation.z=Math.PI/2;
     if(o.form==="pump")cyl(b,steel,-.24,1,0,.24,.49,.24);
   }else if(o.form==="servo"){
     box(b,c,0,.4,0,.83,.8,1);box(b,c,0,.6,0,1,.08,.94);
     cyl(b,white,.18,.87,0,.32,.24,.43);box(b,white,0,.99,0,.79,.06,.22);
   }else if(o.form==="battery"){
     box(b,ink,0,.15,0,1,.3,1);
     for(let i=0;i<4;i++){cyl(b,i%2?steel:blue,0,.6,-.36+i*.24,.23,.92,.8).rotation.z=Math.PI/2;}
   }else if(o.form==="part"){
     box(b,c,0,.47,0,1,.94,1);
     const p=model.A.items.find(p=>p.id===o.hardware),url=p?.model.src;
     if(url&&/^(?:data:image\/(?:png|jpeg|webp);base64,|\/parts\/|\/controllers\/|parts\/)/.test(url)){
       const map=new T.TextureLoader().load(url);map.colorSpace=T.SRGBColorSpace;
       const face=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial({map,transparent:true,alphaTest:.1}));
       face.rotation.x=-Math.PI/2;face.position.y=1;face.userData.dispose=true;b.add(face);
     }else{
       box(b,ink,0,1.3,0,.52,1,.49);
       for(const x of [-.39,.39])for(let i=0;i<6;i++)box(b,0xe4be63,x,1.08,i*.136-.34,.08,.33,.06);
     }
   }else if(o.dynamic&&o.link==="gear")gear(b,o);
   else if(k==="plate"){
     box(b,ink,0,.34,0,1,.68,1);
     box(b,c,0,.78,0,1,.40,1);
     box(b,0x163d67,0,.98,0,.963,.04,.952);
     const mark=0x4e82ab;
     for(let i=-4;i<=4;i++){
       box(b,mark,i*.1,1.004,0,.002,.008,.94);
       if(Math.abs(i)<4)box(b,mark,0,1.004,i*.125,.95,.008,.002);
     }
     const stripe=0x74fff1;
     for(const x of [-1,1])for(const z of [-1,1]){
       box(b,stripe,.409*x,1.01,.45*z,.11,.014,.016);
       box(b,stripe,.458*x,1.01,.39*z,.012,.014,.125);
     }
     for(const r of [.135,.32])shape("ring",b,stripe,0,1.025,0,r*o.d/o.w,r,.38).rotation.x=Math.PI/2;
     const shade=cyl(b,0x06132c,0,1.033,0,.18,.01,.23,.43);
     change=()=>{
       shade.visible=!!t.inside;
       if(shade.visible){
         const load=model.states.get(o.target).o;
         shade.scale.set(load.w/o.w,.012,load.d/o.d);shade.position.set(t.localX/o.w,1.033,t.localZ/o.d);
       }
     };
   }else if(k==="ball"){
     ball(b,c,0,.5,0,1,1,1);
     shape("ring",b,white,0,.5,0,1.02,1.02,1.03).rotation.x=.65;
     for(const s of [-1,1])ball(b,ink,0,.5+s*.28,-s*.405,.145,.145,.145);
   }else if(k==="lamp"){
     cyl(b,ink,0,.09,0,.96,.18,.96);cyl(b,steel,0,.25,0,.64,.17,.64);
     ball(b,c,0,.62,0,.91,.76,.91,.45);
     const bulb=ball(b,c,0,.62,0,.87,.72,.87);
     bulb.material=bulb.material.clone();bulb.userData.dispose=true;
     const glow=ball(b,c,0,.62,0,1.6,1.26,1.6,.21);
     change=()=>{glow.visible=!!t.v;bulb.material.emissive.set(c);bulb.material.emissiveIntensity=t.v*1.5;bulb.material.color.set(t.v?c:steel);};
   }else if(k==="fan"){
     cyl(b,ink,0,.045,0,.7,.09,.76);box(b,steel,0,.33,-.12,.1,.6,.17);
     shape("ring",b,ink,0,.59,0,1,.8,1);
     const rotor=group(b,0,.59);rotor.scale.y=.8;
     for(let i=0;i<5;i++){const r=group(rotor);r.rotation.z=i*2*Math.PI/5;ball(r,c,0,.25,0,.23,.37,.16).rotation.y=.5;}
     ball(b,white,0,.59,.1,.22,.18,.2);change=()=>rotor.rotation.z=-t.phase;
   }else if(k==="tank"){
     const measured=o.autoCapacity&&o.fluidMode==="volume";
     const bottom=Math.min(1,t.cavity.bottom/o.h);
     const span=1-bottom;
     box(b,ink,0,bottom/2,0,1,Math.max(.001,bottom),1);
     box(b,0x8fb8df,0,(1+bottom)/2,0,.99,1-bottom,.99,.18);
     for(const sign of [-1,1]){
       box(b,steel,0,.975,sign*.48,1,.05,.04);
       for(const x of [-.48,.48])box(b,white,x,.52,sign*.48,.035,.94,.035);
     }
     for(let j=1;j<10;j++)box(b,ink,-.33,bottom+span*j/10,.51,j===5?.19:.11,.012,.02);
     const liquid=box(b,c,0,.12,0,measured?Math.max(0,t.cavity.w/o.w):.93,.1,measured?Math.max(0,t.cavity.d/o.d):.93,.85);
     change=()=>{
       liquid.visible=t.level>0&&t.cavity.valid;
       liquid.scale.y=span*t.level/100;
       liquid.position.y=bottom+liquid.scale.y/2;
     };
    }else if(k==="rover"){
      box(b,ink,0,.41,0,.94,.35,.79);box(b,c,0,.69,0,.96,.23,.78);
      const wheels=[];
     for(const {side:s,x,channel} of wheelLayout){

       {
         const r=group(b,x,.29,s*.415);wheels[channel]=r;r.name="wheel-"+channel;r.scale.set(.34,.58,.17);
         cyl(r,ink,0,0,0,1,1,1).rotation.x=Math.PI/2;cyl(r,base,0,0,s*.54,.64,.13,.64).rotation.x=Math.PI/2;
          box(r,blue,.11,0,s*.64,.3,.11,.06);
        }
      }
      if(o.supportSkids){
        const nr=Math.max(.012,.05*o.h)/o.h;
        const sag=(o.mass+.04)*9.81/(2*o.suspensionK);
        const tailY=nr+sag/o.h;
        for(const s of [-1,1]){
          box(b,steel,s*o.skidReach,(.235+tailY)/2,0,.04,.235-tailY,.075);
          ball(b,orange,s*o.skidReach,tailY,0,2*nr*o.h/o.w,2*nr,2*nr*o.h/o.d);
        }
      }
      change=()=>wheels.forEach((r,i)=>r.rotation.z=-t.vehicle.a[i]);
   }else if(k==="flight"){
     box(b,c,0,.41,0,.33,.51,.3);box(b,white,0,.73,0,.24,.16,.23);
     box(b,orange,.1,.82,0,.042,.025,.12);
     for(const side of [-1,1]){
       box(b,ink,0,.035,.128*side,.33,.07,.024);
       for(const x of [-.105,.105])box(b,steel,x,.125,.128*side,.023,.16,.023);
       box(b,ink,0,.68,.143*side,.22,.035,.025);
     }
     for(let i=0;i<4;i++)box(b,steel,-.083+i*.032,.814,0,.014,.012,.126);
     cyl(b,ink,.17,.42,0,.076,.06,.076).rotation.z=Math.PI/2;
     // Draw in metres, outside the stretched body group, for circular rotors.
     const rot=[],D=rotorDiameter(o);
     for(const mount of o.rotorLayout){
       const {offset,axis}=rotorFrame(o,mount);
       const hub=group(g);hub.position.copy(offset);
       hub.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis);
       const root=new T.Vector3(0,-.1*o.h,0);
       const arm=offset.clone().addScaledVector(axis,-.42*o.h).sub(root);
       const beam=box(g,ink,0,0,0,arm.length(),.16*o.h,.22*D);
       beam.position.copy(root).addScaledVector(arm,.5);
       if(arm.lengthSq())beam.quaternion.setFromUnitVectors(new T.Vector3(1,0,0),arm.normalize());
       const accent=mount.spin>0?blue:orange;
       cyl(hub,ink,0,-.255*o.h,0,.26*D,.39*o.h,.26*D);
       cyl(hub,accent,0,-.12*o.h,0,.37*D,.118*o.h,.37*D);
       cyl(hub,steel,0,-.03*o.h,0,.14*D,.09*o.h,.14*D);
       const ring=shape("ring",hub,steel,0,0,0,D*1.1,D*1.1,D);
       ring.rotation.x=Math.PI/2;
       const blade=group(hub);
       for(const s of [-1,1]){
         ball(blade,ink,.245*s*D,0,0,.51*D,.05*D,.145*D).rotation.x=mount.spin*s*.32;
         box(blade,accent,.425*s*D,0,0,.05*D,.042*D,.1*D);
       }
       cyl(hub,white,0,.028*D,0,.125*D,.046*D,.125*D);
       const fault=shape("ring",hub,0xee362d,0,.01,0,D*1.12,D*1.12,D*1.2);
       fault.rotation.x=Math.PI/2;
       const arrow=group(hub,0,.07*D,0);
       cyl(arrow,0x008974,0,.42,0,.043*D,.84,.043*D);
       shape("cone",arrow,0x008974,0,.9,0,.16*D,.2,.16*D);
       rot.push({blade,ring,fault,arrow});
     }
     change=()=>rot.forEach(({blade,ring,fault,arrow},i)=>{
       blade.rotation.y=t.phases?.[i]||0;
       const fraction=t.rigid?(t.rotorLift?.[i]||0)*rot.length/Math.max(.01,o.mass*model.doc.gravity):1;
       arrow.visible=fraction>.02;
       arrow.scale.y=clamp(fraction,.15,2)*D*1.25;
       fault.visible=!!t.cutRotors?.has(i)||!!t.lostPins?.[o.rotorLayout[i].channel];ring.visible=!fault.visible;
     });
   }else if(k==="belt"){
     box(b,steel,0,.49,0,1,.67,1);box(b,ink,0,.86,0,.98,.23,.96);
     const bars=Array.from({length:12},()=>box(b,c,0,.98,0,.035,.035,.87));
     for(const x of [-.41,.41])for(const z of [-.44,.44])box(b,ink,x,.15,z,.09,.3,.1);
     change=()=>bars.forEach((r,i)=>r.position.x=(((t.phase/o.w+i/12)%1+1)%1-.5)*.94);
   }else if(k==="door"){
     box(b,c,0,.5,0,1,1,.7);box(b,0xd5f0ff,0,.71,.39,.84,.39,.12);
     box(b,ink,.37,.4,.49,.1,.04,.22);
   }else if(k==="probe"&&o.geometricProbe&&t.probe?.model.key==="water"){
     box(b,ink,0,.5,0,.62,1,.17);
     for(const x of [-.22,-.11,0,.11,.22])box(b,0xeab258,x,.5,.095,.045,.96,.03);
     const wet=box(b,0x00c5d4,0,.5,.12,.62,1,.055,.85);
     change=()=>{
       wet.visible=t.immersion>0;
       wet.scale.y=(t.immersion||0)/100;
       wet.position.y=wet.scale.y/2;
     };
   }else if(k==="probe"&&o.geometricProbe&&t.probe?.model.key==="float"){
     cyl(b,steel,0,.5,0,.24,1,.24);
     const open=cyl(b,orange,0,.5,0,.95,.27,.95);
     const closed=cyl(b,0x16ab78,0,.5,0,.95,.27,.95);
     change=()=>{closed.visible=!!t.immersion;open.visible=!closed.visible;};
   }else if(k==="probe"){
     cyl(b,ink,0,.13,0,.92,.26,.92);cyl(b,c,0,.43,0,.42,.52,.42);
     ball(b,white,0,.75,0,.91,.55,.91);cyl(b,c,0,.93,0,.48,.15,.48);
   }else if(k==="lift"){
     box(b,ink,0,.31,0,1,.57,1);box(b,c,0,.77,0,1,.37,1);
     for(const s of [-1,1])for(let j=0;j<5;j++)box(b,orange,j*.19-.38,.62,s*.51,.095,.27,.04);
   }else if(k==="person"){
     cyl(b,c,0,.42,0,.68,.59,.67);ball(b,ink,0,.863,0,.73,.26,.73);
     for(const s of [-.2,.2])cyl(b,ink,s,.15,0,.28,.3,.28);
   }else if(k==="buzzer"){
     cyl(b,c,0,.49,0,1,.98,1);cyl(b,0x081723,0,.99,0,.28,.04,.28);
     const rings=[1,1.4,1.8].map(scale=>shape("ring",b,orange,0,1.3+scale*.4,0,scale,scale,.4));
     for(const r of rings)r.rotation.x=Math.PI/2;
     change=()=>rings.forEach((r,i)=>r.visible=!!t.v&&((model.time*4)%3>=i));
   }else if(k==="screen"){
     box(b,c,0,.5,0,1,1,.95);
     const canvas=document.createElement("canvas");canvas.width=512;canvas.height=256;
     const ctx=canvas.getContext("2d"),map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
     const plane=new T.Mesh(new T.PlaneGeometry(.92,.87),new T.MeshBasicMaterial({map}));plane.userData.dispose=true;plane.position.set(0,.5,.51);b.add(plane);
     let last=null;change=()=>{
       if(last===t.display)return;last=t.display;ctx.fillStyle="#091526";ctx.fillRect(0,0,512,256);ctx.fillStyle="#75ffe6";ctx.font="bold 34px monospace";
       const rows=last.split("\n");
       if(rows.length===8&&rows.every(line=>/^[●·]{8}$/.test(line))){
         rows.forEach((line,y)=>[...line].forEach((ch,x)=>{ctx.fillStyle=ch==="●"?"#fe6053":"#303c48";ctx.beginPath();ctx.arc(151+30*x,22+30*y,11,0,Math.PI*2);ctx.fill();}));
       }else if(rows.length<=2&&rows.every(l=>l.length<=12)){
         ctx.font="bold 51px monospace";ctx.fillText(rows[0],30,85,452);
         if(rows[1]){ctx.font="bold 94px monospace";ctx.fillText(rows[1],30,203,452);}
       }else rows.slice(0,6).forEach((line,i)=>ctx.fillText(line,14,44+40*i,480));map.needsUpdate=true;
     };
   }else{
     const part=shape(geo[k]?k:"box",b,c,0,.5,0,1,1,1);
     if(o.motion==="glow"){part.material=part.material.clone();part.userData.dispose=true;part.material.emissive.set(c);}
     change=()=>{if(o.motion==="glow")part.material.emissiveIntensity=t.v;};
   }
   const shade=cyl(root,ink,0,.013,0,o.w*1.21,.005,o.d*1.21,.08);
   shade.visible=!(o.kind==="wall"||o.h<.1||o.y>0&&o.kind!=="flight");
   b.position.y=-o.h/2;
   return ()=>{
     b.scale.set(o.w,o.h,o.d);b.position.y=-o.h/2;g.position.set(t.x,t.y+o.h/2+.018+separate(t),t.z);pose(g,t);
     if(o.dynamic)shade.visible=t.y<.065;
     shade.position.set(t.x,.012,t.z);shade.rotation.y=-t.yaw;change();
   };
 }
 function pose(g,t){
   g.quaternion.copy(rotationOf(t));
 }
 function clear(){
   root?.traverse(n=>{if(n.userData.dispose){n.material.map?.dispose();n.material.dispose();if(!Object.values(geo).includes(n.geometry))n.geometry.dispose();}});
   if(root)scene.remove(root);handles=[];
 }
 function rebuild(s){
   clear();spread.clear();root=group(scene);model=s;
   const {width:w,depth:d}=s.doc;
   box(root,0xb0c7dd,0,-.16,0,w+.12,.23,d+.12);box(root,0xe6eff9,0,-.04,0,w,.08,d);
   const points=[],spacing=Math.max(w,d)>20?1:.5;
   for(let x=0;x<=w/2;x+=spacing)for(const a of [x,-x])points.push(a,.005,-d/2,a,.005,d/2);
   for(let z=0;z<=d/2;z+=spacing)for(const a of [z,-z])points.push(-w/2,.005,a,w/2,.005,a);
   const grid=new T.BufferGeometry();grid.setAttribute("position",new T.Float32BufferAttribute(points,3));
   const lines=new T.LineSegments(grid,new T.LineBasicMaterial({color:0xc6d7e9}));lines.userData.dispose=true;root.add(lines);
   for(const x of [-1,1])for(const z of [-1,1]){
     box(root,blue,x*(w/2-.12),.016,z*d/2,.26,.018,.043);box(root,blue,x*w/2,.016,z*(d/2-.12),.043,.018,.26);
   }
   handles=[...s.states.values()].map(item).concat([...s.states.values()].map(connector).filter(Boolean));
 }
 outline=new T.LineSegments(edge,new T.LineBasicMaterial({color:0x0074ff,depthTest:false,transparent:true,opacity:.88}));outline.renderOrder=10;scene.add(outline);
 function render(s,selected){
   if(s!==model)rebuild(s);
   const chosen=s.states.get(selected),w=canvas.clientWidth,h=canvas.clientHeight;
   if(!w||!h)return;
   if(canvas.width!==Math.floor(w*G.getPixelRatio())||canvas.height!==Math.floor(h*G.getPixelRatio()))G.setSize(w,h,false);
   if(inspection==="clip")section.constant=chosen?.x||0;
   for(const update of handles)update();
   outline.visible=!!chosen;
   if(chosen){const {o,x,y,z,yaw}=chosen;outline.position.set(x,y+o.h/2+.018+separate(chosen),z);outline.scale.set(o.w+.08,o.h+.08,o.d+.08);pose(outline,chosen);}
   const {width,depth}=s.doc,ratio=w/h,a=Math.abs(Math.cos(alpha)),b=Math.abs(Math.sin(alpha));
   const scale=focus&&chosen?Math.max(chosen.o.w,chosen.o.h,chosen.o.d)*1.22/zoom:Math.max((width*a+depth*b)/ratio,(width*b+depth*a)*Math.sin(beta)+1.8*Math.cos(beta))*.555/zoom;
   cam.left=-scale*ratio;cam.right=-cam.left;cam.top=scale;cam.bottom=-scale;
   if(focus&&chosen)target.set(chosen.x,chosen.y+chosen.o.h*.5,chosen.z);
   else{
     const airborne=[...s.states.values()].find(t=>t.o.kind==="flight"&&t.rigid);
     if(airborne&&beta<1.53)target.set(airborne.x*.84,Math.max(0,airborne.y-1.35),airborne.z*.84);
     else target.set(0,0,0);
   }
   target.add(pan);
   cam.position.set(Math.sin(alpha)*Math.cos(beta),Math.sin(beta),Math.cos(alpha)*Math.cos(beta)).multiplyScalar(110).add(target);
   cam.lookAt(target);cam.updateProjectionMatrix();cam.updateMatrixWorld();G.render(scene,cam);
 }
 function ray(e){
   const r=new T.Raycaster(),b=canvas.getBoundingClientRect();
   r.setFromCamera(new T.Vector2((e.clientX-b.left)/b.width*2-1,1-(e.clientY-b.top)/b.height*2),cam);return r;
 }
 return {render,get inspecting(){return inspection},
 inspect(mode){
    spread.clear();inspection=mode;G.clippingPlanes=mode==="clip"?[section]:[];
 },
 pan(dx,dy){
    const pixel=2*cam.top/canvas.clientHeight;
    pan.addScaledVector(new T.Vector3().setFromMatrixColumn(cam.matrixWorld,0),-dx*pixel);
    pan.addScaledVector(new T.Vector3().setFromMatrixColumn(cam.matrixWorld,1),dy*pixel);
 },screen(x,y,z){
    const v=new T.Vector3(x,y,z).project(cam);return [(1+v.x)*canvas.clientWidth/2,(1-v.y)*canvas.clientHeight/2]
 },units:()=>2*cam.top/canvas.clientHeight,point(e,y=0){
   const v=ray(e).ray.intersectPlane(new T.Plane(new T.Vector3(0,1,0),-y),new T.Vector3());return v?[v.x,v.z]:[0,0];
 },pick(e){
   for(const hit of ray(e).intersectObject(root,true))if(inspection!=="clip"||section.distanceToPoint(hit.point)>=0)for(let obj=hit.object;obj;obj=obj.parent)if(obj.userData.pick)return obj.userData.pick;
 },orient(dx,dy){alpha-=dx*.008;beta=clamp(beta+dy*.008,.17,1.569);},
 zoom(k){zoom=clamp(zoom*k,.25,36);},view(k){pan.set(0,0,0);focus=k==="focus";target.set(0,0,0);zoom=1;alpha=k==="side"?Math.PI/2:k==="front"||k==="top"?0:.42;beta=k==="top"?1.569:k==="front"||k==="side"?.001:.77;},
 dispose(){clear();for(const g of Object.values(geo))g.dispose();edge.dispose();outline.material.dispose();mats.forEach(m=>m.dispose());G.dispose();G.forceContextLoss();}};
}
