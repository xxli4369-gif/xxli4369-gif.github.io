import assert from "node:assert/strict";
import {prepare,worldData,advanceScene} from "../project-results/world-model.js";
import {createPhysics} from "../project-results/world-physics.js";
const ball={kind:"ball",dynamic:true,w:.2,bounce:0,friction:.7,mass:.1};
const box={kind:"box",dynamic:true,w:.3,d:.3,h:.3,bounce:0,friction:.7};
function run(items,check,params={}){
 const doc=worldData({...params,items:items.map((o,i)=>({...o,id:"w"+i}))});
 const model=prepare(doc,{outputs:[{type:"wheel",id:"tt",read:()=>80}],items:[],levels:new Map()});
 const engine=model.physics=createPhysics(model);
 const frames=n=>{for(let i=0;i<n;i++)advanceScene(model,1/120)};
 try{check([...model.states.values()],frames,engine)}finally{engine.dispose()}
}
function near(a,b,r=.01){assert.ok(Math.abs(a-b)<r,a+" vs "+b)}
run([{...ball,y:2}],([t],step)=>{
 step(36);near(t.y,2-.5*9.81*.3**2);console.log("0.3s free fall m",2-t.y);
 step(220);near(t.y,0);assert.equal(t.hit,"地面")
});
run([{...ball,y:2}],([t],step)=>{step(120);near(t.y,2)},{gravity:0});
run([{...ball,y:1,mass:.1},{...ball,y:1,mass:.2,z:2}],([a,b],step,e)=>{
 e.push("w0",.1,0);e.push("w1",.1,0);step(4);near(a.speed,1);near(a.speed/b.speed,2)
},{gravity:0});
run([{...ball,x:-.5,y:1,bounce:1},{...ball,x:.5,y:1,bounce:1}],([a,b],step,e)=>{
 e.push("w0",.2,0);step(72);near(b.x,.89,.05);near(a.x,.30,.05)
},{gravity:0});
run([box,{...box,y:.45},{kind:"cyl",dynamic:true,y:.9,w:.18,h:.22}],([a,b,c],step)=>{
 step(220);near(a.y,0);near(b.y,.30);near(c.y,.60);console.log("stack m",c.y)
});
run([{kind:"box",incline:15,w:3,h:.12,d:1,y:.52},{...ball,y:.72}],([,t],step)=>{
 step(110);assert.ok(t.x<-.5);assert.ok(Math.abs(t.quat.z)>.01);
 console.log("slope x m",t.x)
});
run([{kind:"belt",inputs:["tt"],rate:1,response:.15,w:3},{...box,x:-.9,y:.46}],([,t],step)=>{
 step(180);console.log("belt displacement m",t.x+.9);assert.ok(t.x>.04);near(t.y,.45)
});
console.log("OK: gravity, floor, inertia, collision, stack, slope and conveyor")
const thruster={...box,propulsion:true,inputs:["tt"],thrust:10,elevation:90,response:.01,mass:.5};
run([thruster],([t],step)=>{step(60);console.log("vertical thrust m",t.y);near(t.y,.75,.04)});
run([{...thruster,mass:1}],([t],step)=>{step(60);near(t.y,0)});
run([{...thruster,inputs:[]}],([t],step)=>{step(60);near(t.y,0);assert.ok(t.error)});
console.log("OK: same 8 N can lift 500 g, stays grounded with 1 kg or disconnected source")
