import assert from "node:assert/strict";
import {worldData,rotorPreset,setRotorAxes,rotorFrame,flightBalance,propellerPoint,rotorDiameter,prepare,advanceScene} from "../project-results/world-model.js";
import {createPhysics} from "../project-results/world-physics.js";

const near=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<=tol,a+" vs "+b);
const inputs=["fl","fr","rl","rr"];
const make=(extra={})=>worldData({items:[{kind:"flight",id:"w1",inputs,y:8,rotorLayout:rotorPreset(6),propCurve:"apc97",...extra}]});
const doc=make(),o=doc.items[0];
near(rotorDiameter(o),.2286);
// The other 8 rows in the same UIUC static sweep (see propSource). Values
// calculated from Ct and Cp at rho=1.225, not independent aircraft tests.
const heldOut=[[2797,.7240737,4.9504163],[3359,1.0820272,8.5339598],[3921,1.5029617,13.2326152],
 [4495,2.022151,19.7755091],[4745,2.2617084,23.0350633],[5299,2.8885105,31.6079607],
 [5903,3.6266202,42.6755801],[6442,4.3692797,55.1815867]];
let maxT=0,maxP=0;
for(const [rpm,T,P] of heldOut){
  const {thrust,watts,outside}=propellerPoint(o,rpm,doc.density);
  assert.equal(outside,false);
  maxT=Math.max(maxT,Math.abs(thrust/T-1));maxP=Math.max(maxP,Math.abs(watts/P-1));
}
console.log("8 held-out points, max relative errors (%)",(maxT*100).toFixed(3),(maxP*100).toFixed(3));
assert.ok(maxT<.012&&maxP<.015);
for(const [rpm,ct,cp,out] of [[0,.0985,.0652,false],[1400,.0985,.0652,true],[2489,.0985,.0652,false],
 [5044,.1094,.0606,false],[6704,.1137,.058,false],[9100,.1137,.058,true]]){
  const point=propellerPoint(o,rpm,1.225);
  near(point.ct,ct);near(point.cp,cp);assert.equal(point.outside,out);
  if(!rpm){near(point.thrust,0);near(point.watts,0)}
}
assert.equal(flightBalance(o,{...doc,density:0}),null);
near(flightBalance(o,{...doc,gravity:0}).rpm,0);
const incline=flightBalance(o,{...doc,slope:30});
near(incline.force.y,o.mass*doc.gravity*Math.cos(Math.PI/6));near(incline.residual,o.mass*doc.gravity/2);
const old=make({propCurve:"?",rotorLayout:[{x:.25,z:0,spin:1,channel:0},{},{tilt:99,azimuth:-220,y:2}]}).items[0];
assert.equal(old.propCurve,"manual");near(rotorDiameter(old),.23);
near(old.rotorLayout[0].y,.32);near(old.rotorLayout[0].tilt,0);
near(old.rotorLayout[2].tilt,45);near(old.rotorLayout[2].azimuth,-180);near(old.rotorLayout[2].y,.5);

function fly(doc,test){
  const craft=doc.items[0],balance=flightBalance(craft,doc);
  const outputs=inputs.map(id=>({id,type:"rotor",read:()=>100*balance.rpm/craft.maxRpm}));
  const scene=prepare(doc,{outputs,items:[],levels:new Map()});
  const engine=scene.physics=createPhysics(scene),state=scene.states.get("w1");
  state.bus=11.1;state.rotors=craft.rotorLayout.map(()=>balance.rpm);
  const steps=count=>{for(let i=0;i<count;i++)advanceScene(scene,1/120)};
  try{test(state,steps,balance)}finally{engine.dispose()}
}
for(const [mode,sign] of [["upright",0],["radial",0],["swirl",1],["reverse",-1]]){
  setRotorAxes(o,mode);
  const weight=o.mass*doc.gravity,expected=sign*weight*.4752*Math.tan(Math.PI/18);
  fly(doc,(s,steps,b)=>{
    near(b.force.y,weight);near(b.moment.y,expected);near(b.moment.x,0);near(b.moment.z,0);
    steps(90);near(s.vertical,weight,.0001);near(s.y,8,.001);near(s.horizontal,0,.0001);
    near(s.rotorMoment.y,expected,.0001);near(s.yawTorque,0);near(s.electricPower,b.power,.001);
    if(sign)assert.ok(sign*s.yawRate>40);else near(s.yawRate,0,.001);
    console.log(mode,b.rpm.toFixed(1),"rpm",s.rotorMoment.y.toFixed(4),"Nm",s.yawRate.toFixed(2),"deg/s");
  });
}
// Move the thrust line through the COM, then raise it: the same horizontal
// component now induces a pitching moment. Keep the same mass and inertia.
for(const r of o.rotorLayout)Object.assign(r,{y:0,tilt:15,azimuth:0});
const forward=flightBalance(o,doc);
near(forward.moment.length(),0);near(forward.force.x,o.mass*doc.gravity*Math.tan(Math.PI/12));
for(const r of o.rotorLayout)r.y=.25;
near(flightBalance(o,doc).moment.z,-.25*o.h*forward.force.x);
o.rotorLayout[0].y=.4;
const copy=worldData(JSON.parse(JSON.stringify(doc)));
assert.deepEqual(copy.items[0].rotorLayout,o.rotorLayout);assert.equal(copy.items[0].propCurve,"apc97");
near(rotorFrame(o,o.rotorLayout[0]).offset.y,.16);
fly(copy,(s,steps,b)=>{
  steps(1);near(s.rotorMoment.z,b.moment.z);near(s.horizontal,b.force.x);
  steps(10);assert.ok(s.x>0&&s.quat.z<0);
});
fly(make({bank:30}),(s,steps,b)=>{
  steps(1);near(s.vertical,b.force.y*Math.cos(Math.PI/6),.0001);
  near(s.horizontal,b.force.y/2,.0001);
});
console.log("OK: curve limits, balanced flight, yaw reversal, offset arms and world projection");
