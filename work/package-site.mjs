import {readFile,copyFile,mkdir, mkdtemp} from "node:fs/promises";
import { runtimeFiles } from "./site-runtime-files.mjs";
import {join,dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import { studioAssets } from "./project-results/studio-assets.mjs";
const work=dirname(fileURLToPath(import.meta.url)),root=dirname(work);
const site=join(work,"project-results"),doc=join(work,"deploy"),out=process.argv[2]?resolve(process.argv[2]):join(root,"outputs");
await mkdir(out,{recursive:true});
const cache=join(work,".asset-tools","cache");
await mkdir(cache,{recursive:true});
const tmp=await mkdtemp(join(cache,"deploy-"));
for(const dir of ["front-renders","project-results"])await mkdir(join(tmp,dir));
async function add(from,files,dest=""){
 for(const file of files){
  const src=join(from,file);
  if(!file.endsWith(".webp")&&/\bsk-[\w-]{24,}/.test(await readFile(src,"utf8")))throw new Error("Credential check failed in "+file);
  await copyFile(src,join(tmp,dest,file));
 }
}
await add(doc,["compose.yaml","Caddyfile","Dockerfile","env.example",".dockerignore","上线说明.md","演示指南.md","humidity-window.json"]);
await add(work,["interactive-parts.mjs","generated-front-models.mjs","front-layouts.mjs","mapped-482.mjs","peripheral-catalog.mjs"]);
await add(site,[...runtimeFiles,"admin-api.mjs","admin.js","admin.css","admin.html","controller-models.mjs","controllers.json",
  "package.json","package-lock.json","server.mjs","accounts.mjs","identity.mjs","deepseek-assistant.mjs","portal.html","viewer.html",
  "car-workbench.html","create-workbench.html","signal-workbench.html","workbench.html"],"project-results");
await add(site,["studio-vision.mjs","studio-assets.mjs",...[...studioAssets.values()].filter(f=>!f.startsWith("node_modules/"))],"project-results");
const photos=JSON.parse(await readFile(join(site,"catalog.json"),"utf8")).filter(row=>row[3]===1).map(row=>row[0]+".webp");
if(photos.some(n=>!/^[\w-]+\.webp$/.test(n)))throw Error("Invalid asset key");
await add(join(work,"front-renders"),photos,"front-renders");
const name=join(out,"芯创工坊-网站部署包.zip");
execFileSync("tar",["-a","-cf",name,"-C",tmp,"."]);
await copyFile(join(doc,"上线说明.md"),join(out,"网站上线说明.md"));
for(const file of ["演示指南.md","humidity-window.json"])await copyFile(join(doc,file),join(out,file));
console.log("Packaged "+photos.length+" component photos in "+name);
console.log(tmp);
