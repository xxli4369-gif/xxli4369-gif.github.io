import assert from "node:assert/strict";
import {prepare,worldData,advanceScene} from "../project-results/world-model.js";
import {createEnergy,sample} from "../project-results/world-model.js";
import {createPhysics} from "../project-results/world-physics.js";

const near=(a,b,r=.001)=>assert.ok(Math.abs(a-b)<=r,a+" vs "+b);
function base(items=[],ports={}){
 return {items,outputs:[],levels:new Map(),climate:new Map(),net:()=> (id,p)=>ports[id+p]??(id+"."+p),sources:()=>[],refreshParts:()=>{}};
}
const r=(id,spec)=>({id,model:{key:"resistor",contacts:[["1"],["2"]],spec}});
const battery={id:"b",model:{key:"aa4"}};
const src=()=>[{id:"b",positive:"+",negative:"-",volts:6}];
const raw={id:"b.+",capacity:3,soc:100,internal:.5,limit:10};
function testLoad(extra,params=raw){
 const A=base([battery,r("r1","100 Ω"),r("r2","0.2 kΩ")],{"b+":"plus","b-":"gnd","r11":"plus","r12":"tap","r21":"tap","r22":"gnd",...extra});
 A.sources=src;
 return createEnergy(prepare(worldData({power:[params]}),A));
}
let energy=testLoad();
energy.step(1/120);near(energy.sources[0].current,6/300.5,1e-6);near(energy.branches[1].voltage,6*200/300.5);
energy=testLoad({"r11":"plus","r12":"gnd","r21":"plus","r22":"gnd"});
for(let i=0;i<120;i++)energy.step(1/120);
near(energy.sources[0].current,.0893,.0002);assert.ok(energy.sources[0].soc<100);
assert.equal(energy.branches[0].warn,"超过额定功率");
energy=testLoad({"b+":"gnd"});energy.step(.01);assert.equal(energy.sources[0].trip,"短路保护");
energy=testLoad({},{...raw,soc:0});energy.step(.01);near(energy.branches[0].current,0);
energy=testLoad({},{...raw,limit:.01});for(let i=0;i<30;i++)energy.step(.01);near(energy.branches[0].current,0);
const ac=base([battery,r("r1","1 kΩ"),{id:"c",model:{key:"cap",spec:"1000 µF",contacts:[["+"],["-"]]}}],{"b+":"p","b-":"g","r11":"p","r12":"tap","c+":"tap","c-":"g"});
ac.sources=src;
const rc=createEnergy(prepare(worldData(),ac));for(let i=0;i<120;i++)rc.step(1/120);near(rc.branches[1].voltage,6*(1-1/Math.E),.02);
console.log("DC series/parallel, power, short, depletion, protection, RC at 1 time constant",rc.branches[1].voltage);
const probe=()=>({o:worldData({items:[{kind:"probe",id:"w1",period:50,sensorDelay:100,bias:2,noise:0,quantum:1}]}).items[0]});
const s={doc:worldData(),time:0},p=probe();
near(sample(s,p,"temp",20),0);s.time=.08;near(sample(s,p,"temp",31),0);s.time=.12;near(sample(s,p,"temp",42),22);s.time=.18;near(sample(s,p,"temp",22),33);
function noise(seed){
 const x=probe();x.o.noise=2;s.doc.seed=seed;
 return Array.from({length:90},(_,i)=>{s.time=i*.05;return sample(s,x,"temp",23)});
}
assert.deepEqual(noise(12),noise(12));assert.notDeepEqual(noise(12),noise(20));
console.log("Sample hold, bias, repeatable noise, quantization and latency passed");
function run(items,check,A=base(),params={}){
 const model=prepare(worldData({...params,items:items.map((o,i)=>({...o,id:"w"+i}))}),A);
 model.energy=createEnergy(model);
 const engine=model.physics=createPhysics(model);
 const step=n=>{for(let i=0;i<n;i++)advanceScene(model,1/120)};
 try{check([...model.states.values()],step,engine,model)}finally{engine.dispose()}
}
const anchor={kind:"box",y:3,h:.2,w:.2,d:.2};
const weight={kind:"ball",dynamic:true,y:1.8,w:.2,mass:.5,anchor:"w0",length:1};
for(const link of ["rod","rope","spring","hinge","slide"]){
 run([anchor,{...weight,link,axis:"x",pivot:.15}],([a,b],step,engine)=>{
   engine.push("w1",.22,0);step(600);
   assert.ok(Number.isFinite(b.span));
   if(link==="rod")near(b.span,1.2,.005);
   if(link==="rope")assert.ok(b.span<1.01);
   if(link==="spring")near(b.span,1+.5*9.81/40,.02);
   if(link==="slide"){near(b.y,1.8,.01);assert.ok(b.x>0&&b.x<=1.01)}
   if(link==="hinge")near(b.x,0,.01);
   console.log(link,b.span.toFixed(4));
 });
}
const quad={id:"q",model:{key:"quad-demo"}};
function fly(duty,wind=0,disconnect=false,density=1.225){
 const A=base([quad,{id:"b",model:{key:"lipo3"}}],{"b+":"p","b-":"g",qVBAT:disconnect?"other":"p",qGND:"g"});
 A.sources=()=>[{id:"b",positive:"+",negative:"-",volts:11.1}];
 A.outputs=duty.map((d,i)=>({part:quad,id:"r"+i,type:"rotor",read:()=>d}));
 let result;
 run([{kind:"flight",inputs:A.outputs.map(o=>o.id)}],([q],step)=>{
   step(170);result={height:q.y,lift:q.lift,z:q.z,roll:q.quat.x};
 },A,{wind,density});
 return result
}
const up=fly([60,60,60,60]),slip=fly([60,60,60,60],6),rot=fly([61,58,61,58]);
assert.ok(up.height>.45&&slip.z>up.z+.25&&Math.abs(rot.roll)>.06);
near(fly([60,60,60,60],0,true).lift,0);near(fly([60,60,60,60],0,false,0).lift,0);
console.log("free flight",up,"wind shift",slip.z,"roll",rot.roll);

const gpio=base([r("r","220 Ω"),{id:"led",model:{key:"redled",contacts:[["a"],["k"]]}}],{espD18:"out","espGND-R":"gnd",r1:"out",r2:"mid",leda:"mid",ledk:"gnd"});
gpio.board="esp";gpio.gpio=()=>({D18:.2});
const pwm=createEnergy(prepare(worldData(),gpio));pwm.step(.01);
near(pwm.branches[1].current,.2*(3.3-1.85)/258,1e-6);near(pwm.branches[0].power,.2*220*((3.3-1.85)/258)**2,1e-6);
console.log("PWM mean LED current and RMS resistor heating passed");
