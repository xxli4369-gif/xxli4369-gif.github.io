import assert from "node:assert/strict";
import {advanceScene,prepare,rotorPreset,worldData} from "../project-results/world-model.js";
import {createPhysics} from "../project-results/world-physics.js";

const near=(a,b,tol=1e-4)=>assert.ok(Math.abs(a-b)<tol,a+" vs "+b);
const inputs=["fl","fr","rl","rr"];
function sceneData(rotorLayout){
  return worldData({items:[{kind:"flight",id:"w1",inputs,y:5,rotorLayout}]});
}
const legacy=sceneData().items[0];
assert.deepEqual(legacy.rotorLayout.map(r=>[r.x,r.z,r.spin,r.channel]),[
  [.293,-.293,-1,0],[.293,.293,1,1],[-.293,-.293,1,2],[-.293,.293,-1,3]
]);
assert.deepEqual(sceneData(Array(9)).items[0].rotorLayout,legacy.rotorLayout);
assert.deepEqual(sceneData([null,{}, {x:8,z:-9,spin:0,channel:96}]).items[0].rotorLayout[2],
  {...rotorPreset(3)[2],x:.5,z:-.5});
const custom=rotorPreset(7);
Object.assign(custom[5],{x:.126,z:-.252,spin:1,channel:3});
assert.deepEqual(worldData(JSON.parse(JSON.stringify(sceneData(custom)))).items[0].rotorLayout,custom);

// Isolate the plant at a steady 11.1 V with pre-spun motors. The browser test
// separately exercises cold start, the wired board and battery under load.
function run(layout,check){
  const doc=sceneData(layout),o=doc.items[0],n=o.rotorLayout.length;
  const hover=60*Math.sqrt(o.mass*doc.gravity/(n*doc.density*o.ct*o.propD**4));
  const duty=inputs.map(()=>hover/o.maxRpm*100);
  const outputs=inputs.map((id,i)=>({id,type:"rotor",read:()=>duty[i]}));
  const model=prepare(doc,{outputs,items:[],levels:new Map()});
  const engine=model.physics=createPhysics(model),t=model.states.get("w1");
  assert.equal(t.error,"");
  t.bus=11.1;t.rotors=Array(n).fill(hover);
  const step=k=>{for(let i=0;i<k;i++)advanceScene(model,1/120)};
  try{check(t,step,duty,hover,o.mass*doc.gravity)}finally{engine.dispose()}
}
for(const n of [3,4,5,6,7,8]){
  run(rotorPreset(n),(t,step,duty,hover,weight)=>{
    step(240);
    near(t.y,5,.002);near(t.verticalSpeed,0,.002);near(t.lift,weight);
    near(Math.hypot(t.quat.x,t.quat.z),0,.001);
    assert.equal(t.rotorLift.length,n);assert.equal(t.phases.length,n);
    if(n%2)assert.ok(Math.abs(t.yawTorque)>.001&&Math.abs(t.quat.y)>.01);
    else{near(t.yawTorque,0);near(t.quat.y,0)}
    const power=t.electricPower;
    t.cutRotors=new Set([1]);step(90);
    assert.ok(t.rotors[1]<hover*.01&&t.rotorLift[1]<.001);
    t.rotors.forEach((rpm,i)=>{if(i!==1)near(rpm,hover)});
    near(t.electricPower,power*(n-1)/n);
    assert.ok(t.y<4.9&&Math.hypot(t.quat.x,t.quat.z)>.05);
    t.cutRotors.clear();step(90);assert.ok(t.rotors[1]>.99*hover);
    console.log(n+" rotors: balanced vertical thrust, yaw, drop and motor restart OK");
  });
}
run(rotorPreset(6),(t,step,duty,hover)=>{
  const channel=t.o.rotorLayout[1].channel;
  duty[channel]=undefined;step(120);
  assert.ok(t.missing);
  t.o.rotorLayout.forEach((m,i)=>near(t.rotors[i],m.channel===channel?0:hover,4));
  t.bus=0;step(120);assert.ok(t.rotors.every(v=>v<4));near(t.electricPower,0);
});
const offset=rotorPreset(4);offset[0].x=-.25;
run(offset,(t,step)=>{step(60);assert.ok(Math.abs(t.quat.z)>.1)});
console.log("OK: old quad, serialization, invalid mounts, channel loss, VBAT and asymmetric arms");
