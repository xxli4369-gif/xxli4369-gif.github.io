// Analyze white through-hole centers in native images for review. No changes to the underlying images.
import {createPeripherals} from "../peripheral-catalog.mjs";
import sharp from "sharp";
import {readdir,writeFile,readFile} from "node:fs/promises";
import {join} from "node:path";
const root=join(import.meta.dirname,"..");
const models=createPeripherals({}), cachePath=join(import.meta.dirname,"cache","rows.json");
const saved=JSON.parse(await readFile(cachePath,'utf8').catch(()=>"{}"));
const args=process.argv.slice(2);
const all=(await readdir(join(root,"image-sources"))).filter(file=>file.endsWith(".png")).map(f=>f.slice(0,-4));
async function detect(id,n){
 const {data,info:{width:w,height:h}}=await sharp(join(root,"image-sources",id+".png")).resize(600,600,{fit:"inside"}).removeAlpha().raw().toBuffer({resolveWithObject:true});
 const proposals=[];
 for(const threshold of [236,205,180,156]){
  const px=new Uint8Array(w*h);
  for(let i=Math.floor(.55*h)*w;i<w*h;i++)px[i]=Math.min(data[i*3],data[i*3+1],data[i*3+2])>=threshold?1:0;
  const blobs=[];
  for(let i=0;i<px.length;i++){
    if(!px[i])continue;
    px[i]=0;
    const queue=[i];
    let x0=w,y0=h,x1=0,y1=0;
    for(let j=0;j<queue.length;j++){
      const pos=queue[j],x=pos%w,y=Math.floor(pos/w);
      x0=Math.min(x,x0);y0=Math.min(y,y0);x1=Math.max(x,x1);y1=Math.max(y,y1);
      for(const near of [pos-w,pos+w,pos-1,pos+1])if(px[near]){queue.push(near);px[near]=0;}
    }
    const dx=x1-x0+1,dy=y1-y0+1,area=queue.length/(dx*dy),x=(x1+x0+1)/2,y=(y0+y1+1)/2;
    if(dx<8||dx>w*.16||dy<8||Math.abs(dx/dy-1)>.22||area<.66||area>.93||y/h<.65||y/h>.986)continue;
    blobs.push({x,y,d:(dx+dy)*.5,area});
  }
  for(const b of blobs){
    const row=blobs.filter(a=>Math.abs(a.y-b.y)<Math.max(b.d*.24,4)&&Math.abs(a.d/b.d-1)<.23).sort((a,b)=>a.x-b.x);
    if(row.length!==n)continue;
    const xs=row.map(x=>x.x),ys=row.map(x=>x.y),spacing=(xs.at(-1)-xs[0])/(n-1);
    if(spacing<w*.05||spacing>b.d*6.5||spacing<b.d*1.21)continue;
    const residual=Math.max(...xs.map((x,i)=>Math.abs(x-xs[0]-spacing*i)/spacing));
    if(residual>.1)continue;
    const score=b.d*(1-residual*4)*b.y/h;
    proposals.push({score,pts:[w,h,...xs,ys.reduce((a,b)=>a+b,0)/n]});
  }
 }
 if(!proposals.length)return null;
 return proposals.sort((a,b)=>b.score-a.score)[0].pts.map(v=>Math.round(v*10)/10);
}
for(const id of args.length?args:all){
 const model=models.find(m=>m.key===id);
 if(!model||model.contacts.length<3||model.contacts.length>10||!all.includes(id))continue;
 const coords=saved[id]||await detect(id,model.contacts.length);
 if(coords)saved[id]=coords;
 if(args.length||!coords)console.log(id,coords?.join(",")||"manual");
}
await writeFile(cachePath,JSON.stringify(saved));
console.log(Object.keys(saved).length,"rows with geometric matches");
