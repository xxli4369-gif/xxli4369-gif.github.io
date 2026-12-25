import {frontModels} from "../generated-front-models.mjs";
import {createPeripherals} from "../peripheral-catalog.mjs";
import sharp from "sharp";
import {mkdir} from "node:fs/promises";
import {join} from "node:path";
const dir=join(import.meta.dirname,"..");
await mkdir(join(dir,"inline-renders"),{recursive:true});
let size=0;
for(const m of [...frontModels,...createPeripherals()].filter(m=>!m.card)){
  const source=join(dir,"front-renders",m.key+(["esp","pico","sonar"].includes(m.key)?".jpg":".webp"));
  const result=await sharp(source).resize({width:Math.max(135,Math.round(m.width*1.45)),withoutEnlargement:true})
    .webp({quality:68}).toFile(join(dir,"inline-renders",m.key+".webp"));
  size+=result.size;
}
console.log("Preview image bytes",size);
