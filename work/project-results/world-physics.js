// Rapier 3D 0.21.0 (Apache-2.0). SI units. World Y is vertical.
// Motors move kinematic surfaces. Nothing pins a payload to a platform.
import R from "./rapier.mjs";
import {Quaternion,Euler,Vector3,SphereGeometry,CylinderGeometry} from "./three.module.min.js";
import {clamp} from "./stage-model.js";
import {Vector3 as V} from "./three.module.min.js";
import {sample} from "./world-model.js";
await R.init();
const center=t=>({x:t.x,y:t.y+t.o.h/2,z:t.z});
import {rotationOf as rotation} from "./assembly.js";
function shape(o){
 if(o.mesh){
   const xyz=Float32Array.from(o.mesh,(v,i)=>v*[o.w,o.h,o.d][i%3]);
   if(!o.dynamic)return R.ColliderDesc.trimesh(xyz,Uint32Array.from({length:xyz.length/3},(_,i)=>i));
   const hull=R.ColliderDesc.convexHull(xyz);if(hull)return hull;
   throw Error(o.name+" 无法生成刚体凸包，请检查模型是否有厚度。");
 }
 if(o.kind==="ball"&&o.w===o.d&&o.w===o.h)return R.ColliderDesc.ball(o.w/2);
 if(o.kind==="cyl"&&o.w===o.d)return R.ColliderDesc.cylinder(o.h/2,o.w/2);
 if(o.kind==="ball"||o.kind==="cyl"){
   // The editor also supports stretched fixed shapes. Match their rendered mesh.
   const geom=o.kind==="ball"?new SphereGeometry(.5,20,14):new CylinderGeometry(.5,.5,1,32);
   geom.scale(o.w,o.h,o.d);
   const hull=R.ColliderDesc.convexHull(geom.attributes.position.array);
   geom.dispose();if(hull)return hull;
 }
 return R.ColliderDesc.cuboid(o.w/2,o.h/2,o.d/2);
}
export function createPhysics(scene){
 const {doc,states,A}=scene;
 const world=new R.World({x:0,y:-doc.gravity,z:0});
 world.numSolverIterations=8;world.maxCcdSubsteps=4;
 const floor=world.createCollider(R.ColliderDesc.cuboid(120,.15,120).setTranslation(0,-.15,0).setFriction(doc.floor).setRestitution(0));
 const payloads=[],surfaces=[],names=new Map([[floor.handle,"地面"]]),plates=[],bound=new Set();
 const all=[...states.values()],bodies=new Map(),owners=new Map();
 for(const t of all){
   const o=t.o;
   if(o.kind==="plate"){
     plates.push(t);
     t.readout=!!o.sensor&&!bound.has(o.sensor)&&A.items.some(p=>p.id===o.sensor&&p.model.key==="plate-xy");
     if(t.readout)bound.add(o.sensor);
   }
   const dynamic=o.dynamic||o.kind==="flight";
   if(!dynamic&&!o.solid&&!t.vehicle)continue;
   const p=center(t),q=rotation(t);
   const desc=dynamic?R.RigidBodyDesc.dynamic().setCcdEnabled(true).setAngularDamping(o.damping).setLinearDamping(.015):
     R.RigidBodyDesc.kinematicPositionBased();
   const body=world.createRigidBody(desc.setTranslation(p.x,p.y,p.z).setRotation(q));
   const material=shape(o).setFriction(o.friction).setRestitution(o.bounce)
      .setRestitutionCombineRule(R.CoefficientCombineRule.Max);
   if(dynamic)material.setMass(o.mass);
   const collider=world.createCollider(material,body);
   names.set(collider.handle,o.name);
   bodies.set(o.id,body);owners.set(collider.handle,t);
   if(dynamic){
     t.rigid=true;t.quat=q;t.speed=0;t.hit="";t.onFloor=false;
     const a=o.elevation*Math.PI/180;
     const axis=o.propulsion?new Vector3(Math.cos(a),Math.sin(a),0):null;
     payloads.push({t,body,collider,axis});
   }else surfaces.push({t,body,collider});
 }
 const constraints=connect(world,bodies,all);
 function step(dt){
   world.timestep=dt;
   for(const {t,body} of surfaces){
     const p=center(t),q=rotation(t);
     if(t.o.kind==="belt"){
       // Recycle the moving belt surface. Contact friction supplies the tangential impulse.
       const v=new Vector3(t.v*t.o.rate*dt,0,0).applyQuaternion(q);
       const last=body.translation(),prev=t.beltShift||{x:0,y:0,z:0};
       body.setTranslation({x:last.x-prev.x,y:last.y-prev.y,z:last.z-prev.z},true);
       t.beltShift=v;p.x+=v.x;p.y+=v.y;p.z+=v.z;
     }
     body.setNextKinematicTranslation(p);body.setNextKinematicRotation(q);
   }
   for(const {t,body,axis} of payloads)applyForces(scene,t,body,axis,dt);
   world.step();constraints();
   for(const {t} of surfaces){t.carried=0;if(t.o.kind==="plate")t.moments=[0,0];}
   for(const {t,body,collider} of payloads){
     const p=body.translation(),v=body.linvel(),q=body.rotation();
     t.x=p.x;t.y=p.y-t.o.h/2;t.z=p.z;t.quat.set(q.x,q.y,q.z,q.w);
     t.speed=Math.hypot(v.x,v.y,v.z);t.verticalSpeed=v.y;
     t.yaw=-new Euler().setFromQuaternion(t.quat,"YZX").y;
     t.hit="";t.onFloor=false;
     const contacts=[];
     world.contactPairsWith(collider,c=>contacts.push(c));
     for(const other of contacts){
       world.contactPair(collider,other,m=>{
         if(m.numSolverContacts()>0){
           t.hit=names.get(other.handle)||"物体";
           const support=owners.get(other.handle);
           if(support&&!support.rigid&&support.y<t.y){
             support.carried+=t.o.mass;
             if(support.moments){
               const dx=t.x-support.x,dz=t.z-support.z,c=Math.cos(support.yaw),s=Math.sin(support.yaw);
               support.moments[0]+=(dx*c+dz*s)*doc.gravity*t.o.mass;
               support.moments[1]+=(dz*c-dx*s)*doc.gravity*t.o.mass;
             }
           }
           if(other.handle===floor.handle)t.onFloor=true;
         }
       });
     }
     if(t.onFloor)t.hit="地面";
   }
 }
 function sense(){
   for(const t of plates){
     const cargo=states.get(t.o.target),o=t.o;
     const v=new Vector3();
     let inside=false;
     if(cargo?.rigid){
       const p=center(cargo),b=center(t);
       v.set(p.x-b.x,p.y-b.y,p.z-b.z).applyQuaternion(rotation(t).invert());
       // Project the load onto the surface normal, including a tumbling box or cylinder.
       const load=cargo.o;
       let reach=load.w/2;
       if(load.kind!=="ball"){
         const n=new Vector3(0,1,0).applyQuaternion(rotation(t)).applyQuaternion(cargo.quat.clone().invert());
         reach=(load.h*Math.abs(n.y)+(load.kind==="cyl"?load.w*Math.hypot(n.x,n.z):
           load.w*Math.abs(n.x)+load.d*Math.abs(n.z)))/2;
       }
       const clearance=v.y-o.h/2-reach;
       inside=Math.abs(v.x)<=o.w/2&&Math.abs(v.z)<=o.d/2&&Math.abs(clearance)<.048&&!cargo.onFloor;
       t.localX=v.x;t.localZ=v.z;t.offset=Math.hypot(v.x,v.z);
       t.peak=Math.max(t.peak||0,t.offset);
       if(!inside&&scene.time>.1&&(cargo.onFloor||v.y<0))t.dropped=true;
     }
     t.hasCargo=!!cargo?.rigid;
     t.inside=inside;
     if(t.readout)A.levels.set(o.sensor,{
       X:clamp(sample(scene,t,"x",inside?.5+v.x/o.w:.5,.001/o.w),0,1),
       Z:clamp(sample(scene,t,"z",inside?.5+v.z/o.d:.5,.001/o.d),0,1),
       HIT:sample(scene,t,"hit",Number(inside),1,true)
     });
   }
 }
 return {step,sense,dispose(){world.free();},
   push(id,x,z){
     const load=payloads.find(p=>p.t.o.id===id);
     if(load)load.body.applyImpulse({x,y:0,z},true);
   }};
}


const zero=new V(),axis=k=>{const v=new V();v[k]=1;return v};
const point=b=>new V().copy(b.translation());
const local=(b,p)=>p.clone().sub(point(b)).applyQuaternion(new Quaternion().copy(b.rotation()).invert());
export function connect(world,bodies,all){
 const fixed=world.createRigidBody(R.RigidBodyDesc.fixed());
 const gears=[],held=new Set();
 const join=(desc,a,b)=>{
   const joint=world.createImpulseJoint(desc,a,b,true);
   joint.setContactsEnabled(false);return joint;
 };
 for(const t of all){
   const {o}=t,body=bodies.get(o.id);
   if(!o.dynamic||!o.link||!body)continue;
   t.axialInertia=Math.max(1e-8,body.principalInertia()[o.axis]);
   const other=bodies.get(o.anchor);
   const a=other||fixed,dir=axis(o.axis);
   if(["hinge","slide","gear"].includes(o.link)){
     const gear=o.link==="gear";
     const pin=gear?zero:axis(o.axis==="x"?"y":"x").multiplyScalar(o.pivot);
     const p=pin.clone().applyQuaternion(t.quat).add(point(body)),support=gear?fixed:a;
     if(support===body){t.jointError="不能连接自身";continue;}
     if(!gear&&o.anchor&&!other){t.jointError="缺少支座";continue;}
     const rail=o.link==="slide";
     const joint=join((rail?R.JointData.prismatic:R.JointData.revolute)(local(support,p),pin,dir),support,body);
     if(rail)joint.setLimits(-o.length,o.length);
     else if(o.range&&!gear)joint.setLimits(-o.range*Math.PI/180,o.range*Math.PI/180);
     if(gear&&o.anchor){
       const mate=all.find(x=>x.o.id===o.anchor);
       if(!other||other===body||mate?.o.link!=="gear"||mate.o.axis!==o.axis){t.jointError="请选择轴向一致的另一齿轮";continue;}
       if(!gears.some(g=>g.b===other&&g.a===body))gears.push({a:other,b:body,ratio:mate.o.teeth/o.teeth,dir,axis:o.axis});
     }
     continue;
   }
   if(!other||other===body){t.jointError="缺少连接物体";continue;}
   if(o.link==="spring")join(R.JointData.spring(o.length,o.stiffness,o.damper,zero,zero),a,body);
   if(o.link==="rope")join(R.JointData.rope(o.length,zero,zero),a,body);
   if(o.link==="rod"){
     const pa=point(a),pb=point(body),diff=pb.clone().sub(pa),len=diff.length();
     if(len<.001){t.jointError="连杆两端不能重合";continue;}
     const mid=pa.clone().lerp(pb,.5);
     const rod=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(mid.x,mid.y,mid.z));
     world.createCollider(R.ColliderDesc.cuboid(.01,.01,len/2).setCollisionGroups(0).setMass(.02*len),rod);
     rod.setRotation(new Quaternion().setFromUnitVectors(axis("z"),diff.normalize()),true);
     join(R.JointData.spherical(zero,new V(0,0,-len/2)),a,rod);
     join(R.JointData.spherical(new V(0,0,len/2),zero),rod,body);
   }
 }
 // Ideal external gear constraint. Remove relative pitch velocity by equal work impulses.
 return ()=>{
   held.clear();
   for(const t of all)if(t.o.locked||t.motors?.[0]?.locked)held.add(bodies.get(t.o.id));
   for(let i=0;i<4;i++)for(const g of gears){
     if(held.has(g.a)||held.has(g.b)){held.add(g.a);held.add(g.b);continue;}
     const {a,b,ratio:r,dir,axis:k}=g;
     const ia=Math.max(.0000001,a.principalInertia()[k]),ib=Math.max(.0000001,b.principalInertia()[k]);
     const lambda=-(r*a.angvel()[k]+b.angvel()[k])/(r*r/ia+1/ib);
     if(Math.abs(lambda)>1e-10){
       a.applyTorqueImpulse(dir.clone().multiplyScalar(lambda*r),true);
       b.applyTorqueImpulse(dir.clone().multiplyScalar(lambda),true);
     }
   }
   for(const t of all){
     const {o}=t;
     if(!o.dynamic)continue;
     const body=bodies.get(o.id);
     if(held.has(body))body.setAngvel(zero,true);
     t.axialSpeed=body.angvel()[o.axis];
     const other=bodies.get(o.anchor);
     if(other)t.span=point(body).distanceTo(point(other));
   }
 };
}
export function applyForces(scene,t,body,dir,dt){
 const {doc}=scene,{o}=t;
 body.resetForces(false);body.resetTorques(false);
 if(o.shaft){
   const m=t.motors?.[0];
   if(m&&!m.locked&&!o.locked&&Math.abs(m.shaftTorque)>1e-8)
     body.addTorque(axis(o.axis).multiplyScalar(m.shaftTorque),true);
 }else if(dir&&Math.abs(t.v)>1e-5)body.addForce(dir.clone().applyQuaternion(t.quat).multiplyScalar(t.v*o.thrust),true);
 const air=doc.wind+doc.gust*(.65*Math.sin(scene.time*2.4)+.35*Math.sin(scene.time*5.83));
 const v=new V().copy(body.linvel());v.z-=air;
 const speed=v.length();
 const area=o.kind==="ball"?Math.PI*o.w*o.w/4:o.kind==="flight"?.112:o.d*o.h;
 const drag=Math.min(.5*doc.density*o.drag*area*speed,body.mass()*.85/dt);
 t.airForce=speed*drag;
 if(t.airForce>1e-5)body.addForce(v.multiplyScalar(-drag),true);
 if(o.kind!=="flight")return;
 const up=axis("y").applyQuaternion(t.quat);
 const voltage=t.bus??0,enabled=voltage>=8.8&&voltage<=13.1;
 t.lift=0;t.electricPower=0;t.yawTorque=0;
 const mounts=o.rotorLayout;
 const rotor=t.rotors??=Array(mounts.length).fill(0),angles=t.phases??=Array(mounts.length).fill(0);
 const thrust=t.rotorLift??=Array(mounts.length).fill(0);
 for(let i=0;i<mounts.length;i++){
   const {x,z,spin,channel}=mounts[i];
   const powered=enabled&&!t.cutRotors?.has(i);
   const target=powered?(t.pwm?.[channel]||0)*o.maxRpm*voltage/11.1:0;
   rotor[i]+=(target-rotor[i])*(-Math.expm1(-dt/o.response));
   const n=rotor[i]/60,D=o.propD;
   const lift=o.ct*doc.density*n*n*D**4;
   const watts=o.cp*doc.density*n**3*D**5;
   const offset=new V(x*o.w,.32*o.h,z*o.d).applyQuaternion(t.quat);
   const pos=offset.add(point(body));
   const ground=1+.09*Math.exp(-Math.max(0,pos.y)/D);
   thrust[i]=lift*ground;t.lift+=thrust[i];
   if(powered&&target>0)t.electricPower+=watts/o.efficiency;
   angles[i]=(angles[i]+spin*n*Math.PI*2*dt)%(2*Math.PI);
   if(n>1e-4){
     body.addForceAtPoint(up.clone().multiplyScalar(thrust[i]),pos,true);
     const torque=-spin*watts/(2*Math.PI*n);
     t.yawTorque+=torque;
     body.addTorque(up.clone().multiplyScalar(torque),true);
   }
 }
 t.vertical=t.lift*up.y;
}

