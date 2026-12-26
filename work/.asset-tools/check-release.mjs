import {spawn,execFileSync} from "node:child_process";
import {mkdtempSync,readFileSync} from "node:fs";
import assert from "node:assert/strict";
import {join,resolve} from "node:path";
import {randomBytes} from "node:crypto";
const cwd=mkdtempSync(resolve("work/.asset-tools/cache/test-release-"));
const pkg=resolve("outputs/芯创工坊-网站部署包.zip");
const list=execFileSync("tar",["-tf",pkg],{encoding:"utf8"}).split(/\r?\n/);
assert.equal(list.some(path=>/admin-local-key|\.sqlite|\.env$|\.pem$|\.db$|\.log$|node_modules|\.\.\//i.test(path)),false);
execFileSync("tar",["-xf",pkg,"-C",cwd]);
const site=join(cwd,"project-results"),models=JSON.parse(readFileSync(join(site,"catalog.json"),"utf8"));
assert.equal(models.length,new Set(models.map(a=>a[0])).size);
for(const [key,,,type] of models)if(type===1)assert(list.some(f=>f.endsWith("/"+key+".webp")),key);
console.log("No accounts, keys or .env included. Manifest complete.");
const npm=join(process.execPath,"..","node_modules","npm","bin","npm-cli.js");
execFileSync(process.execPath,[npm,"ci","--ignore-scripts","--offline","--no-audit","--no-fund"],{cwd:site});
const key=randomBytes(32).toString("hex"),origin="https://studio.example.test";
const env={...process.env,WORKBENCH_ADMIN_SECRET:key,WORKBENCH_PUBLIC_URL:origin,NODE_ENV:"production",WORKBENCH_HOST:"127.0.0.1",WORKBENCH_PORT:"0",WORKBENCH_DATA_DIR:join(cwd,"data")};
for(const name of Object.keys(env))if(name.startsWith("SMS_")||name.startsWith("DEEPSEEK_"))delete env[name];
const p=spawn(process.execPath,["server.mjs"],{cwd:site,env});
p.stderr.on("data",c=>console.log(c.toString().slice(0,260)));
try{
 const url=await new Promise((done,fail)=>{p.stdout.once("data",buf=>done(buf.toString().match(/http:\/\/127\.0\.0\.1:\d+/)[0]));p.once("exit",()=>fail(Error("Failed boot")))});
 for(const [path,status] of Object.entries({"/":200,"/admin":200,"/brand.svg":200,"/create":200,"/projects":200,"/controllers.js":200,"/library-index.js":200,"/stage.css":200,"/stage.js":200,"/three.module.min.js":200,"/stage-view.js":200,"/stage-model.js":200,"/stage-map.js":200,"/world.js":200,"/assembly.js":200,"/modeling.js":200,"/mesh-tools.js":200,"/solid-csg.js":200,"/cad-review.js":200,"/mates.js":200,"/world.css":200,"/world-model.js":200,"/world-view.js":200,"/world-physics.js":200,"/rapier.mjs":200,"/RAPIER-LICENSE.txt":200,"/api/admin/overview":401,"/api/files":401,"/ST-LICENSE.txt":200,"/ESP-LICENSE.txt":200,"/parts/pi4.webp":200,"/overlays/pi4.svg":200,"/diagrams/esp32-s3.svg":200})){
  const r=await fetch(url+path);assert.equal(r.status,status,path);await r.arrayBuffer();
 }
 const images=models.filter(row=>row[3]===1);
 for(let start=0;start<images.length;start+=8) {
  await Promise.all(images.slice(start,start+8).map(async ([id])=>{
   const img=await fetch(url+"/parts/"+id+".webp");
   assert.equal(img.status,200,id);
   assert.match(img.headers.get("content-type")||"",/^image\/webp/i,id);
   const data=Buffer.from(await img.arrayBuffer());
   assert.equal(data.toString("ascii",8,12),"WEBP",id);
   assert.ok(data.equals(readFileSync(join(cwd,"front-renders",id+".webp"))),id);
  }));
 }
 console.log("Verified production image responses:",images.length);
 const response=await fetch(url+"/api/admin/login",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify({key})});
 assert.equal(response.status,200);const header=response.headers.get("set-cookie");assert(header.includes("Secure")&&header.includes("HttpOnly"));
 const stats=await (await fetch(url+"/api/admin/overview",{headers:{cookie:header.split(";")[0]}})).json();
 assert.equal(stats.users,0);assert.equal(stats.mode,"disabled");
 console.log("Isolated production-mode server, secure admin login, no guest project access and release resources passed.");
}finally{p.kill()}
