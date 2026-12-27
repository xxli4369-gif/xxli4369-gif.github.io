import assert from "node:assert/strict";
import {advanceScene,prepare,worldData} from "../project-results/world-model.js";
import {createPhysics} from "../project-results/world-physics.js";

// "Rapier 车轮/悬挂" is an explicit opt-in on a rover. These tests drive the
// real Rapier world through the same advanceScene() the browser uses.
function scene(props={},docProps={},extra=[]){
  const doc=worldData({...docProps,items:[{kind:"rover",id:"w1",driveModel:"rapier",balance:true,inputs:["L","R"],...props},...extra]});
  const duty={L:0,R:0};
  const outputs=[{id:"L",type:"wheel",read:()=>duty.L},{id:"R",type:"wheel",read:()=>duty.R}];
  const model=prepare(doc,{outputs,items:[],levels:new Map()});
  const engine=model.physics=createPhysics(model),t=model.states.get("w1");
  return {doc,model,engine,t,duty,step(n){for(let i=0;i<n;i++)advanceScene(model,1/120)}};
}
const near=(a,b,tol,msg)=>assert.ok(Math.abs(a-b)<=tol,(msg||"")+" got "+a+", expected "+b);
const deg=180/Math.PI;

// --- opt-in defaults, serialization and old-project compatibility ---
const plain=worldData({items:[{kind:"rover",id:"w1"}]}).items[0];
assert.equal(plain.driveModel,"kinematic","old/new default rover stays kinematic");
assert.equal(plain.balance,false);
near(plain.wheelMass,.06,1e-9);near(plain.suspensionK,300,1e-9);near(plain.wheelTorque,.35,1e-9);near(plain.rollResist,.02,1e-9);
const opted=worldData({slope:12,items:[{kind:"rover",id:"w1",driveModel:"rapier",balance:true,wheelMass:.12,suspensionK:480,suspensionC:18,suspensionTravel:.08,wheelTorque:.6,rollResist:.05,mass:2,incline:3}]});
assert.equal(opted.slope,12);assert.equal(opted.items[0].driveModel,"rapier");assert.equal(opted.items[0].balance,true);
near(opted.items[0].suspensionK,480,1e-9);near(opted.items[0].wheelTorque,.6,1e-9);near(opted.items[0].mass,2,1e-9);
const again=worldData(JSON.parse(JSON.stringify(opted)));
assert.equal(again.items[0].driveModel,"rapier");assert.equal(again.items[0].balance,true);near(again.items[0].wheelMass,.12,1e-9);
assert.equal(worldData({items:[{kind:"rover",id:"w1",driveModel:"bogus"}]}).items[0].driveModel,"kinematic");

// --- gravity settling: the suspension compresses, the chassis is a free body ---
const a=scene();
assert.equal(a.t.error,"");assert.equal(a.t.o.driveModel,"rapier");
a.step(240);
assert.ok(a.t.y<0&&a.t.y>-.05,"suspension sags a few mm: "+a.t.y);
assert.ok(a.t.vehicle.compression.every(v=>v>.005),"both springs carry the chassis");
near(a.t.vehicle.pitch,0,.01);
const sag1=a.t.vehicle.compression[0];
const heavier=scene({mass:2});heavier.step(240);
assert.ok(heavier.t.vehicle.compression[0]>sag1*1.5,"a heavier chassis compresses the springs more");

// --- without the explicit stabilizer the same chassis tips over; with it, it recovers ---
const falls=scene({balance:false,incline:2});falls.step(240);
assert.ok(falls.t.vehicle.pitch*deg>8,"unstable two-wheel chassis falls: "+(falls.t.vehicle.pitch*deg)+" deg");
const recovers=scene({balance:true,incline:2});recovers.step(240);
assert.ok(Math.abs(recovers.t.vehicle.pitch*deg)<2,"enabled stabilizer brings it back upright");

// --- driving: wheel torque -> tyre friction -> body acceleration; it stays upright ---
a.duty.L=100;a.duty.R=100;a.step(360);
assert.ok(a.t.x>3,"drives forward on real tyre contact: "+a.t.x);
assert.ok(a.t.vehicle.speed>1.2,"reaches the rated speed: "+a.t.vehicle.speed);
assert.ok(Math.abs(a.t.vehicle.pitch)<.02,"stabilizer keeps pitch near zero");
assert.ok(Math.abs(a.t.vehicle.yaw)<.05,"drives nearly straight: "+a.t.vehicle.yaw);
assert.ok(Math.abs(a.t.vehicle.wheelOmega[0]+a.t.o.rate/(.29*a.t.o.h))<2,"wheel follows the speed command");
assert.ok(a.t.vehicle.wheelSlip[0]<.08&&a.t.vehicle.wheelSlip[1]<.08,"full grip has little slip");
assert.ok(Math.abs(a.t.z)<.15);
// a long straight run stays upright instead of gently curling away.
a.step(600);
assert.ok(Math.abs(a.t.vehicle.pitch)<.02);
assert.ok(Math.abs(a.t.vehicle.yaw)<.06,"no yaw runaway after 8 s: "+a.t.vehicle.yaw);

// --- mass/inertia: same torque, heavier chassis accelerates slower ---
const light=scene({mass:1}),heavy=scene({mass:3});
for(const s of [light,heavy]){s.step(120);s.duty.L=100;s.duty.R=100;s.step(120);}
assert.ok(light.t.x>heavy.t.x*1.4,"1 kg chassis out-accelerates a 3 kg one: "+light.t.x+" vs "+heavy.t.x);
assert.ok(light.t.vehicle.speed>heavy.t.vehicle.speed+.15);
const fatWheel=scene({wheelMass:.3});fatWheel.step(120);fatWheel.duty.L=100;fatWheel.duty.R=100;fatWheel.step(120);
assert.ok(fatWheel.t.x<light.t.x,"wheel rotational inertia also resists acceleration");

// --- rolling resistance: coasting (PWM 0) downhill-free rolling slows more with a higher coefficient ---
function coast(rr){
  const s=scene({rollResist:rr});s.step(120);s.duty.L=100;s.duty.R=100;s.step(180);
  const before=s.t.vehicle.speed;s.duty.L=0;s.duty.R=0;s.step(120);return {before,after:s.t.vehicle.speed};
}
const rolling=coast(.1),slick=coast(.002);
assert.ok(slick.after>slick.before*.9,"near-zero resistance almost keeps rolling: "+slick.before+" -> "+slick.after);
assert.ok(rolling.after<rolling.before*.55,"rolling resistance slows the coasting wheel: "+rolling.before+" -> "+rolling.after);
assert.ok(rolling.before<slick.before,"a draggier tyre also reaches a lower speed under the same drive");

// --- slope: gravity is tilted for the Rapier world; climbable grade is limited ---
function climb(slope,duty=100){
  const s=scene({}, {slope});s.duty.L=duty;s.duty.R=duty;s.step(360);return s;
}
const flat=climb(0),hill=climb(10),steep=climb(25);
assert.ok(flat.t.x>hill.t.x&&hill.t.x>1.5,"10 deg can be climbed: "+hill.t.x);
assert.ok(steep.t.x<1&&steep.t.vehicle.speed<.4,"25 deg exceeds available torque: "+steep.t.x+" speed "+steep.t.vehicle.speed);
assert.ok(hill.t.vehicle.speed<flat.t.vehicle.speed,"uphill is slower than flat");

// --- low-friction surface: wheels spin faster than the chassis, per-wheel slip is reported ---
const low=scene({friction:.05},{floor:.01});low.step(120);low.duty.L=100;low.duty.R=100;low.step(240);
assert.ok(low.t.vehicle.wheelSlip[0]>.3&&low.t.vehicle.wheelSlip[1]>.3,"low mu -> visible slip");
assert.ok(low.t.vehicle.speed<.8,"it moves much less than on dry ground: "+low.t.vehicle.speed);
assert.ok(low.t.x<a.t.x,"low-grip launch covers less distance");
assert.ok(Math.abs(low.t.vehicle.wheelOmega[0])>5,"wheels still spin up on low grip");

// --- differential drive: independent left/right motors steer the multi-body chassis ---
const turn=scene();turn.step(120);turn.duty.L=100;turn.duty.R=0;turn.step(240);
assert.ok(Math.abs(turn.t.vehicle.yaw*deg)>45,"single-wheel drive yaws the chassis: "+(turn.t.vehicle.yaw*deg));
assert.ok(turn.t.vehicle.wheelOmega[0]<turn.t.vehicle.wheelOmega[1],"left wheel faster than the free right wheel");
const spin=scene();spin.step(120);spin.duty.L=100;spin.duty.R=-100;spin.step(120);
assert.ok(Math.abs(spin.t.vehicle.yaw*deg)>30&&Math.abs(spin.t.x)<.6,"opposite duty spins in place: yaw "+(spin.t.vehicle.yaw*deg));

// --- multi-body contact: the chassis (not a scripted box) runs into a solid wall and stops ---
const wall=scene({}, {}, [{kind:"box",id:"w2",x:1.5,z:0,w:.3,h:.8,d:2}]);
wall.duty.L=100;wall.duty.R=100;wall.step(480);
assert.ok(wall.t.x<1.2,"chassis collides with the wall instead of passing through: "+wall.t.x);
assert.ok(wall.t.vehicle.speed<.25,"collision stops it: "+wall.t.vehicle.speed);
assert.ok(Math.abs(wall.t.vehicle.pitch)<.05);

// --- an impulse API still works on the rapier chassis (the UI force buttons) ---
const pushed=scene();pushed.step(60);pushed.engine.push("w1",.4,0);pushed.step(30);
assert.ok(pushed.t.vehicle.speed>.1,"engine.push accelerates the dynamic chassis");

for(const s of [a,heavier,falls,recovers,light,heavy,fatWheel,low,turn,spin,wall,pushed])s.engine.dispose();
console.log("OK: opt-in Rapier rover with independent wheels, suspension sag, mass/inertia, rolling resistance, slope, per-wheel slip, differential steering and wall contact");
