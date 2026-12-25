import assert from "node:assert/strict";
import {networkInterfaces} from "node:os";
import {connect} from "node:net";
const base="http://127.0.0.1:8771";
const ip=Object.values(networkInterfaces()).flat().find(a=>a.family==="IPv4"&&!a.internal&&/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address))?.address;
assert.ok(ip,"LAN address required");
async function listening(){
  return new Promise(resolve=>{
    const socket=connect(8771,ip);
    socket.on("connect",()=>{socket.destroy();resolve(true);});
    socket.on("error",()=>resolve(false));
  });
}
async function add(source){
  const r=await fetch(base+"/api/projects",{method:"POST",headers:{Origin:base,"Content-Type":"application/json"},body:JSON.stringify({source})});
  assert.equal(r.status,201);
  return r.json();
}
async function close(p){
  const r=await fetch(base+"/api/projects/"+p.id,{method:"DELETE",headers:{Authorization:"Bearer "+p.writeToken}});
  assert.equal(r.status,200);
}
assert.equal(await listening(),false);
const [a,b]=await Promise.all([add("simulation"),add("device")]);
try{
  const origin="http://"+ip+":8771";
  assert.equal(new URL(a.viewUrl).origin,origin);
  assert.equal(new URL(b.viewUrl).origin,origin);
  assert.equal(await listening(),true);
  for(const path of ["/","/admin","/api/account","/api/files","/api/assistant/status","/api/admin/login","/car","/api/projects"]){
    const r=await fetch(origin+path);
    assert.equal(r.status,404);
  }
  const opts={method:"POST",headers:{Origin:origin,"Content-Type":"application/json"},body:"{}"};
  assert.equal((await fetch(origin+"/api/projects",opts)).status,404);
  assert.equal((await fetch(origin+"/api/projects/"+a.id+"/grant",opts)).status,404);
  assert.equal((await fetch(origin+"/api/projects/"+a.id+"/command",opts)).status,403);
  const input=origin+"/api/projects/"+b.id+"/readings";
  assert.equal((await fetch(input,opts)).status,403);
  const r=await fetch(input,{...opts,headers:{...opts.headers,Authorization:"Bearer "+b.writeToken},body:JSON.stringify({board:"test",metrics:[{name:"x",value:1,unit:"m"}]})});
  assert.equal(r.status,200);
  assert.equal((await fetch(a.viewUrl)).status,200);
}finally{
  await close(a);
  assert.equal(await listening(),true);
  await close(b);
}
assert.equal(await listening(),false);
const c=await add("simulation");
try{assert.equal((await fetch(c.viewUrl)).status,200);}finally{await close(c);}
assert.equal(await listening(),false);
console.log("Sharing on demand, two sessions, limited LAN access, authorized device input, shutdown and restart passed.");

