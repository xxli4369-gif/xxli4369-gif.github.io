// Preserve the original composition. Only downsample and encode for browser delivery.
import sharp from "sharp";
import {readFile,stat,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {frontLayouts} from "../front-layouts.mjs";
import {createPeripherals} from "../peripheral-catalog.mjs";
import {createHash} from "node:crypto";
const work=join(import.meta.dirname,"..");
const models=createPeripherals();
const prompts=["# 器件独立正面图生成记录","","使用内置 image_gen 工具，每个条目独立生成。PNG 原稿及逐张提示词在 work/image-sources，工作台载入 work/front-renders 内的 WebP。坐标依据每张图单独标注，仅供仿真。",""];
const seen=new Set();
for(const [id,layout] of Object.entries(frontLayouts)){
  const model=models.find(m=>m.key===id);
  if(model?.photoSet!=="fronts")throw Error("Unknown device "+id);
  const stem=layout.source||id;
  const base=join(work,"image-sources",stem);
  const src=await readFile(base+".png"),hash=createHash("sha256").update(src).digest("hex");
  if(seen.has(hash))throw Error("Repeated photo: "+id);
  seen.add(hash);
  const image=sharp(src),{width,height}=await image.metadata();
  if(Math.abs(width/height/layout.ratio-1)>.01)throw Error("Wrong aspect ratio for "+id);
  const target=join(work,"front-renders",id+".webp");
  if((await stat(target).catch(()=>null))?.mtimeMs>=(await stat(base+".png")).mtimeMs){}else{
    await image.resize(1100,1100,{fit:"inside",withoutEnlargement:true}).webp({quality:91,smartSubsample:true}).toFile(target);
  }
  prompts.push("## "+model.name+" ("+id+")","",(await readFile(base+".txt","utf8")).trim(),"","原图 "+stem+".png · SHA256 "+hash,"");
  for(const [pin,[x,y,side]] of Object.entries(layout.points)){
    if(!(x>=0&&x<=100&&y>=0&&y<=100&&["left","right","top","bottom"].includes(side)))throw Error(id+" "+pin);
  }
}
await writeFile(join(work,"..","outputs","器件正面图提示词.md"),prompts.join("\n"));
console.log(seen.size+" unique generated sources mapped and encoded.");
