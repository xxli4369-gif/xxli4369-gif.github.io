// Rapier 3D 0.21.0 (Apache-2.0). SI units. World Y is vertical.
// Motors move kinematic surfaces. Nothing pins a payload to a platform.
import R from "./rapier.mjs";
import {Quaternion,Euler,Vector3,SphereGeometry,CylinderGeometry} from "./three.module.min.js";
import {clamp} from "./stage-model.js";
import {Vector3 as V} from "./three.module.min.js";
import {sample,rotorFrame,rotorDiameter,propellerPoint} from "./world-model.js";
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
 // `slope` (deg, uphill toward +X) rotates gravity for the Rapier world. It is
 // an equivalent body-force test, not a geometric ramp.
 const slope=(doc.slope||0)*Math.PI/180;
 const world=new R.World({x:-doc.gravity*Math.sin(slope),y:-doc.gravity*Math.cos(slope),z:0});
 world.numSolverIterations=8;world.maxCcdSubsteps=4;
 const floor=world.createCollider(R.ColliderDesc.cuboid(120,.15,120).setTranslation(0,-.15,0).setFriction(doc.floor).setRestitution(0));
 const payloads=[],surfaces=[],names=new Map([[floor.handle,"地面"]]),plates=[],bound=new Set(),rigs=[];
 const all=[...states.values()],bodies=new Map(),owners=new Map();
 for(const t of all){
   const o=t.o;
   if(o.kind==="plate"){
     plates.push(t);
     t.readout=!!o.sensor&&!bound.has(o.sensor)&&A.items.some(p=>p.id===o.sensor&&p.model.key==="plate-xy");
     if(t.readout)bound.add(o.sensor);
   }
   // Opt-in independent wheel vehicle: a dynamic chassis, a prismatic hub per
   // wheel and a revolute wheel body. The old kinematic rover stays untouched.
   if(t.vehicle&&o.kind==="rover"&&o.driveModel==="rapier"){
      rigs.push(createRoverRig(world,t,doc.gravity,doc.slope||0));
     continue;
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
   for(const r of rigs)driveRoverRig(r,dt,world);
   world.step();constraints();
   for(const {t} of surfaces){t.carried=0;if(t.o.kind==="plate")t.moments=[0,0];}
   for(const {t,body,collider} of payloads){
     const p=body.translation(),v=body.linvel(),q=body.rotation();
     t.x=p.x;t.y=p.y-t.o.h/2;t.z=p.z;t.quat.set(q.x,q.y,q.z,q.w);
     t.speed=Math.hypot(v.x,v.y,v.z);t.verticalSpeed=v.y;
     if(t.o.kind==="flight")t.yawRate=axis("y").applyQuaternion(t.quat).dot(body.angvel())*180/Math.PI;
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
    for(const r of rigs)syncRoverRig(r,dt,world);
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
     const rig=rigs.find(r=>r.t.o.id===id);
     if(rig)rig.chassis.applyImpulse({x,y:0,z},true);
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
 const voltage=t.bus??0,enabled=voltage>=8.8&&voltage<=13.1;
 t.lift=0;t.electricPower=0;t.yawTorque=0;t.propOutside=false;
 const mounts=o.rotorLayout,D=rotorDiameter(o);
 const frames=t.rotorFrames??=mounts.map(m=>rotorFrame(o,m));
 const moment=t.rotorMoment??=new V(),force=t.rotorForce??=new V();
 moment.set(0,0,0);force.set(0,0,0);
 const rotor=t.rotors??=Array(mounts.length).fill(0),angles=t.phases??=Array(mounts.length).fill(0);
 const thrust=t.rotorLift??=Array(mounts.length).fill(0);
 for(let i=0;i<mounts.length;i++){
   const {spin,channel}=mounts[i],{offset,axis:shaft}=frames[i];
   const powered=enabled&&!t.cutRotors?.has(i);
   const target=powered?(t.pwm?.[channel]||0)*o.maxRpm*voltage/11.1:0;
   rotor[i]+=(target-rotor[i])*(-Math.expm1(-dt/o.response));
   const n=rotor[i]/60,{thrust:lift,watts,outside}=propellerPoint(o,rotor[i],doc.density);
   t.propOutside||=outside;
   const pos=offset.clone().applyQuaternion(t.quat).add(point(body));
   const ground=1+.09*Math.exp(-Math.max(0,pos.y)/D);
   thrust[i]=lift*ground;t.lift+=thrust[i];
   if(powered&&target>0)t.electricPower+=watts/o.efficiency;
   angles[i]=(angles[i]+spin*n*Math.PI*2*dt)%(2*Math.PI);
   if(n>1e-4){
     const local=shaft.clone().multiplyScalar(thrust[i]);
     moment.add(offset.clone().cross(local));
     const worldForce=local.applyQuaternion(t.quat);
     body.addForceAtPoint(worldForce,pos,true);force.add(worldForce);
     const torque=-spin*watts/(2*Math.PI*n);
     t.yawTorque+=torque*shaft.y;
     moment.addScaledVector(shaft,torque);
     body.addTorque(shaft.clone().applyQuaternion(t.quat).multiplyScalar(torque),true);
   }
 }
 t.vertical=force.y;t.horizontal=Math.hypot(force.x,force.z);
}

// ---- Optional Rapier rover: independent chassis, suspension hubs, wheels ----
// Only created when a rover has driveModel === "rapier". The default rover is
// still the 2-D differential-kinematics model in stage-model.js.
const ROVER_CHASSIS_GROUP=0x0001fffd,ROVER_WHEEL_GROUP=0x0002fffe;
const roverGeometry=o=>({R:.29*o.h,halfW:.085*o.d,axle:.415*o.d,hubY:-.21*o.h,chassisY:-.09*o.h});
// Geometry of the optional anti-tip skids: two rigid, low-friction ball feet
// fore and aft on the centreline, fixed under the chassis at the height the
// suspended chassis settles to under its own weight. They are deliberately
// NOT powered wheels. Without the active stabilizer the two-wheel chassis is
// unstable in pitch; with the skids it becomes a free-standing multi-contact
// vehicle (left wheel + right wheel + front foot + rear foot).
const ROVER_HUB_MASS=.02,ROVER_SKID_MU=.02;
function roverSkidGeometry(o,g,gravity,slope=0){
  const r=Math.max(.012,.05*o.h);
  const sag=(o.mass+2*ROVER_HUB_MASS)*gravity*Math.cos(slope*Math.PI/180)/(2*o.suspensionK);
  const y=r-(g.R-g.hubY-sag),x=o.w*o.skidReach;
  return [{x:-x,y,r},{x,y,r}];
}
function rotZ(q){return {x:2*(q.x*q.z+q.w*q.y),y:2*(q.y*q.z-q.w*q.x),z:1-2*(q.x*q.x+q.y*q.y)}}
function rotX(q){return {x:1-2*(q.y*q.y+q.z*q.z),y:2*(q.x*q.y+q.w*q.z),z:2*(q.x*q.z-q.w*q.y)}}
function rotY(q){return {x:2*(q.x*q.y-q.w*q.z),y:1-2*(q.x*q.x+q.z*q.z),z:2*(q.y*q.z+q.w*q.x)}}
function touches(world,collider){
 let hit=false;
 world.contactPairsWith(collider,other=>{world.contactPair(collider,other,m=>{if(m.numSolverContacts()>0)hit=true;});});
 return hit;
}
function createRoverRig(world,t,gravity,slope=0){
 const o=t.o,g=roverGeometry(o),c=center(t),q=rotation(t);
 t.quat=new Quaternion(q.x,q.y,q.z,q.w);
 const chassis=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(c.x,c.y,c.z).setRotation(q).setCcdEnabled(true).setLinearDamping(.015));
 const cc=world.createCollider(R.ColliderDesc.cuboid(o.w*.94/2,o.h*.35/2,o.d*.79/2).setTranslation(0,g.chassisY,0)
   .setMass(o.mass).setFriction(o.friction).setCollisionGroups(ROVER_CHASSIS_GROUP),chassis);
 const wheelQ={x:Math.SQRT1_2,y:0,z:0,w:Math.SQRT1_2},wheels=[];
  for(const side of [-1,1]){
   const ly=g.hubY,lz=side*g.axle,off=new Vector3(0,ly,lz).applyQuaternion(q);
   const x=c.x+off.x,y=c.y+off.y,z=c.z+off.z;
   // Hub: a massless-looking carriage that may only slide along chassis-local Y.
   const hub=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x,y,z).setRotation(q));
   world.createCollider(R.ColliderDesc.cuboid(.005,.005,.005).setCollisionGroups(0).setMass(.02),hub);
   const body=world.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x,y,z).setRotation(q).setCcdEnabled(true).setAngularDamping(.02));
   const collider=world.createCollider(R.ColliderDesc.cylinder(g.halfW,g.R).setRotation(wheelQ)
     .setMass(o.wheelMass).setFriction(o.friction).setCollisionGroups(ROVER_WHEEL_GROUP),body);
   const spring=world.createImpulseJoint(R.JointData.prismatic({x:0,y:ly,z:lz},{x:0,y:0,z:0},{x:0,y:1,z:0}),chassis,hub,true);
   spring.setLimits(-o.suspensionTravel,o.suspensionTravel);
   spring.configureMotorModel(R.MotorModel.ForceBased);
   spring.configureMotorPosition(0,o.suspensionK,o.suspensionC);
   spring.setContactsEnabled(false);
   const axle=world.createImpulseJoint(R.JointData.revolute({x:0,y:0,z:0},{x:0,y:0,z:0},{x:0,y:0,z:1}),hub,body,true);
   axle.setContactsEnabled(false);
   wheels.push({body,hub,collider});
  }
  let skids=null;
  if(o.supportSkids){
    skids=roverSkidGeometry(o,g,gravity,slope).map(sg=>({...sg,collider:world.createCollider(R.ColliderDesc.ball(sg.r)
      .setTranslation(sg.x,sg.y,0).setFriction(ROVER_SKID_MU)
      .setFrictionCombineRule(R.CoefficientCombineRule.Min).setRestitution(0).setDensity(0)
      .setCollisionGroups(ROVER_CHASSIS_GROUP),chassis)}));
  }
  const w=t.vehicle;
  Object.assign(w,{wheelOmega:[0,0],wheelSlip:[0,0],compression:[0,0],pitch:0,pitchRate:0,controlTorque:0,skidContact:[false,false],skidLoad:[0,0],lastX:c.x,lastZ:c.z});
  return {t,chassis,chassisCollider:cc,wheels,g,gravity,skids};
}
function driveRoverRig(r,dt,world){
 const {t,chassis,wheels,g,gravity}=r,o=t.o,q=chassis.rotation(),az=rotZ(q),input=t.wheelInputs||[0,0];
 for(let i=0;i<wheels.length;i++){
   const body=wheels[i].body,av=body.angvel(),omega=av.x*az.x+av.y*az.y+av.z*az.z;
   const duty=clamp((input[i]||0)/100,-1,1);
   // PWM 0 leaves the motor open so the wheel coasts; rolling resistance then
   // slows it. Non-zero PWM is a torque-limited speed loop (not a locked axle).
   if(Math.abs(duty)>1e-4){
     const target=-duty*(o.rate/g.R);
     const torque=clamp((target-omega)*.17*o.wheelTorque,-o.wheelTorque,o.wheelTorque);
     body.applyTorqueImpulse({x:az.x*torque*dt,y:az.y*torque*dt,z:az.z*torque*dt},true);
   }
   if(Math.abs(omega)>.02&&touches(world,wheels[i].collider)){
     // Rolling resistance: F = Crr * N, applied as a torque opposing the spin.
     const cap=o.rollResist*(o.mass+2*o.wheelMass)*gravity*.5*g.R;
     const inertia=Math.max(1e-8,.5*o.wheelMass*g.R*g.R);
     const impulse=Math.min(cap*dt,inertia*Math.abs(omega)),s=Math.sign(omega);
     body.applyTorqueImpulse({x:-az.x*s*impulse,y:-az.y*s*impulse,z:-az.z*s*impulse},true);
   }
 }
 if(o.balance){
   // Explicit active stabilizer: PD pitch torque about the chassis lateral
   // axis plus light roll/yaw damping. Without it a two-wheel chassis falls,
   // exactly like a real balancing robot. It is an assist, not an autopilot.
   const e=new Euler().setFromQuaternion(t.quat,"YZX");
   const av=chassis.angvel(),axs=rotX(q),ay=rotY(q);
   const wx=av.x*axs.x+av.y*axs.y+av.z*axs.z,wz=av.x*az.x+av.y*az.y+av.z*az.z;
   const wy=av.x*ay.x+av.y*ay.y+av.z*ay.z,lim=3*o.mass;
   const torque=clamp(-12*o.mass*e.z-2.4*o.mass*wz,-lim,lim);
   const roll=clamp(-15*o.mass*e.x-1.5*o.mass*wx,-lim,lim);
   // Damp residual yaw only while driving straight; a differential command
   // (|L-R|) fades it out so deliberate skid-steer turns are not braked.
   const steer=clamp(Math.abs((input[0]||0)-(input[1]||0))/20,0,1);
   const yaw=clamp(-3*o.mass*(1-steer)*wy,-lim,lim);
   chassis.applyTorqueImpulse({x:az.x*torque*dt+axs.x*roll*dt+ay.x*yaw*dt,
     y:az.y*torque*dt+axs.y*roll*dt+ay.y*yaw*dt,z:az.z*torque*dt+axs.z*roll*dt+ay.z*yaw*dt},true);
   t.vehicle.controlTorque=torque;
 }else t.vehicle.controlTorque=0;
}
function syncRoverRig(r,dt,world){
 const {t,chassis,wheels,g}=r,o=t.o,w=t.vehicle;
 const p=chassis.translation(),q=chassis.rotation(),v=chassis.linvel(),av=chassis.angvel();
 t.quat.set(q.x,q.y,q.z,q.w);
 const e=new Euler().setFromQuaternion(t.quat,"YZX");
 t.x=p.x;t.z=p.z;t.y=p.y-o.h/2;t.yaw=-e.y;
 w.x=t.x;w.z=t.z;w.h=t.y-o.y;w.yaw=t.yaw;
 w.speed=Math.hypot(v.x,v.z);
 w.meters=(w.meters||0)+Math.hypot(p.x-w.lastX,p.z-w.lastZ);w.lastX=p.x;w.lastZ=p.z;
 const az=rotZ(q),ax=rotX(q),vf=v.x*ax.x+v.y*ax.y+v.z*ax.z;
 w.pitch=e.z;w.pitchRate=av.x*az.x+av.y*az.y+av.z*az.z;
 const inv=new Quaternion(q.x,q.y,q.z,q.w).invert();
 let slip=0;
 for(let i=0;i<2;i++){
   const bodyW=wheels[i].body,avw=bodyW.angvel(),omega=avw.x*az.x+avw.y*az.y+avw.z*az.z;
   w.wheelOmega[i]=omega;w.a[i]-=omega*dt;
   const surface=-omega*g.R;
   w.wheelSlip[i]=clamp(Math.abs(surface-vf)/Math.max(Math.abs(surface),Math.abs(vf),.25),0,1);
   slip=Math.max(slip,w.wheelSlip[i]);
   const h=wheels[i].hub.translation();
   const d=new Vector3(h.x-p.x,h.y-p.y,h.z-p.z).applyQuaternion(inv);
   w.compression[i]=d.y-g.hubY;
  }
  w.slip=slip;
  // Skid telemetry: only solver contacts with the feet count. Rapier reports
  // a per-point impulse; its normal component divided by the step is the
  // mean normal force over this step. Index 0 = rear, 1 = front.
  w.skidContact=[false,false];w.skidLoad=[0,0];
  if(r.skids)for(let si=0;si<r.skids.length;si++){
    world.contactPairsWith(r.skids[si].collider,other=>{
      world.contactPair(r.skids[si].collider,other,(m,flipped)=>{
        if(m.numSolverContacts()<=0)return;
        w.skidContact[si]=true;
        for(let i=0;i<m.numContacts();i++){
          w.skidLoad[si]+=Math.abs(m.contactImpulse(i))/Math.max(dt,1e-6);
        }
      });
    });
  }
}
