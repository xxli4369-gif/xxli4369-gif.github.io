import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
globalThis.window=globalThis;
globalThis.document={documentElement:{hasAttribute:()=>false}};
for(const name of ["academy","mcu-tracks","pcb-course","study-bench"])await import("../project-results/"+name+".js");
const src=["course-circuits","chip-practice"].map(name=>readFileSync(new URL("../"+name+".js",import.meta.url),"utf8")).join("\n");
const parts=new Map(),nets=new Map(),node=(key,pin)=>key+":"+pin;
function root(k){while(nets.has(k))k=nets.get(k);return k}
const {courseDC,courseHardware}=runInNewContext(src+"\n({courseDC,courseHardware})",{
  parts,wires:[],models:{has:()=>true},Academy,circuitGraph:()=>({net:(k,p)=>root(node(k,p))})
});
const dc=courseDC();
dc.drive("V",3.3);dc.drive("G",0);
dc.branch("V","tap",10000);dc.branch("tap","G",10000);dc.branch("tap","G",10000);
assert.ok(Math.abs(dc.solve()("tap")-1.1)<1e-8);
assert.throws(()=>dc.drive("G",5),/短接/);
const broken=courseDC();broken.branch("x","y",10);assert.throws(()=>broken.solve(),/悬空/);
const diode=courseDC();diode.drive("A",0);diode.drive("K",3.3);
const current=diode.branch("A","K",10,2);
assert.equal(current(diode.solve()),0);
let direct=0,mixed=0,points=0,unsafe=0;
const failures=new Map();
for(const u of Academy.units.filter(u=>u.bench)){
  const [,lo,hi,step,start]=u.dial,plan=courseHardware(u,start);
  parts.clear();nets.clear();
  for(const [key] of plan.devices)parts.set(key,{id:key,model:{key},level:key==="pot10k"?50:0});
  for(const [a,b,c,d] of plan.edges){
    const one=root(node(a,b)),two=root(node(c,d));if(one!==two)nets.set(one,two);
  }
  assert.throws(()=>plan.compile(plan.starter),/赋值/);
  assert.throws(()=>plan.compile("int main(void){SETPOINT=0;}"),/只读/);
  if(u.bench.combined)mixed++;else direct++;
  for(let i=0;i<=Math.round((hi-lo)/step);i++){
    const x=Number((lo+i*step).toPrecision(12));plan.touch(x,true);
    if(u.id==="mcu-power"&&x===5){
      assert.throws(()=>plan.measure(plan.reference,x),/超出/);unsafe++;continue;
    }
    const expected=String(u.dial[6](x)),r=plan.measure(plan.reference,x);
    if(r.ok===false||r.reading!==expected){
      if(!failures.has(u.id))failures.set(u.id,[x,r.reading,expected]);
    }
    points++;
  }
}
console.log({direct,mixed,points,unsafe});
assert.equal(direct+mixed,95);
assert.deepEqual([...failures],[]);
