// Run with ONSEMI_DIR pointing at a local collection of the manufacturer's .LIB files.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {join} from "node:path";
import {capture,makeCircuit} from "../project-results/studio-spice-core.js";
import {supported,official,verify,prepare} from "../project-results/studio-spice-models.js";
import {interpret} from "../project-results/studio-spice-results.js";
const folder=new URL("../project-results/",import.meta.url);
const worker=readFileSync(new URL("studio-spice-worker.js",folder),"utf8")
  .replace("./studio-assets/ngspice-46.js",new URL("node_modules/@o.z/ngspice-wasm/ngspice.js",folder).href);
let raw,fail=0;
globalThis.self={postMessage:r=>raw=r};
await import("data:text/javascript;base64,"+Buffer.from(worker).toString("base64"));
await assert.rejects(verify("ss34",new Uint8Array([1,2,3])),/不符/);
for(const key of supported)try{
  const spec=official(key);
  const file=readFileSync(join(process.env.ONSEMI_DIR,spec.name+".LIB"));
  await verify(key,file);
  const pnp=/3906|127/.test(key),mos=/7002|bss/.test(key);
  const component=mos?{D:"y",S:"g",G:"p"}:spec.element==="D"||key==="1n4148wt"?{A:"y",K:"g"}:{C:"y",B:"b",E:pnp?"p":"g"};
  const items=[["dc5",{"+ 正极":"p","− 负极":"g"}],["resistor",{1:pnp?"g":"p",2:"y"}],[key,component]];
  if(component.B)items.push(["resistor",{1:pnp?"g":"p",2:"b"}]);
  const rows=items.map(([key,map],i)=>({id:"p"+i,label:key,model:{key,spec:i===3?"4.7 kΩ":"1 kΩ",volts:i?0:5,contacts:Object.keys(map).map(pin=>[pin])}}));
  const parts=capture({parts:new Map(rows.map(p=>[p.id,p])),wires:rows.map(p=>p.model.contacts.map(([id])=>({part:p.id,id}))),
    circuitGraph:()=>({net:(id,pin)=>items[+id.slice(1)][1][pin]})});
  const library=await prepare(parts,"required");
  for(const mode of ["op","tran","ac"]){
    const plan=makeCircuit(parts,{library,mode,temp:25});
    assert.equal(plan.provenance.length,1);
    await self.onmessage({data:{deck:plan.deck}});
    if(raw.error)throw Error(raw.error);
    const r=interpret(plan,raw);
    if(mode==="op"){
      const current=r.rows[2].amps.mean;
      console.log(key,current.toPrecision(4),raw.warnings.join(" ").slice(0,100));
      assert.ok((pnp?-1:1)*current>.0001&&Math.abs(current)<.0051);
    }
  }
}catch(e){console.log(key,e.message.slice(0,180));fail++}
assert.equal(fail,0);
console.log(supported.length,"verified manufacturer files passed DC, AC and transient tests");
