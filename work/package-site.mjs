import {readFile,copyFile,mkdir, mkdtemp, readdir} from "node:fs/promises";
import {join,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {execFileSync} from "node:child_process";
import { studioAssets } from "./project-results/studio-assets.mjs";
const work=dirname(fileURLToPath(import.meta.url)),root=dirname(work);
const site=join(work,"project-results"),doc=join(work,"deploy"),out=join(root,"outputs");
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
await add(doc,["compose.yaml","Caddyfile","Dockerfile","env.example",".dockerignore","上线说明.md"]);
await add(work,["interactive-parts.mjs","generated-front-models.mjs","front-layouts.mjs","mapped-482.mjs","peripheral-catalog.mjs"]);
await add(site,["admin-api.mjs","admin.js","admin.css","admin.html","controller-models.mjs","controllers.js","library-index.js","stage.css","world.css","world.js","world-view.js","world-model.js","assembly.js","modeling.js","mesh-tools.js","solid-csg.js","cad-review.js","mates.js","world-physics.js","rapier.mjs","RAPIER-LICENSE.txt","stage.js","stage-model.js","stage-map.js","stage-view.js","three.module.min.js","THREE-LICENSE.txt","controllers.json","ST-LICENSE.txt","ESP-LICENSE.txt","KICAD-LICENSE.txt",
  "package.json","package-lock.json","server.mjs","accounts.mjs","deepseek-assistant.mjs",
  "assistant-provider.js","portal.css","portal.html","portal.js","academy.js","mcu-tracks.js","study-pages.js","bench-guide.js","academy.css","brand.svg","portal-board.svg","catalog.json","vault.js",
  "results-view.css","results-view.js","publish.js","viewer.html","viewer.js","site.css",
  "car-workbench.html","create-workbench.html","signal-workbench.html","workbench.html"],"project-results");
await add(site,["studio-vision.mjs","studio-assets.mjs",...[...studioAssets.values()].filter(f=>!f.startsWith("node_modules/"))],"project-results");
const photos=JSON.parse(await readFile(join(site,"catalog.json"),"utf8")).filter(row=>row[3]===1).map(row=>row[0]+".webp");
if(photos.some(n=>!/^[\w-]+\.webp$/.test(n)))throw Error("Invalid asset key");
await add(join(work,"front-renders"),photos,"front-renders");
const name=join(out,"芯创工坊-网站部署包.zip");
execFileSync("tar",["-a","-cf",name,"-C",tmp,"."]);
await copyFile(join(doc,"上线说明.md"),join(out,"网站上线说明.md"));
console.log("Packaged "+photos.length+" component photos in "+name);
console.log(tmp);
