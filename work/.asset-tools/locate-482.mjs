// Detect bright protruding metal leads on the alpha silhouette. Never change the source.
import sharp from "sharp";
import {readFileSync,writeFileSync,existsSync} from "node:fs";
import {join} from "node:path";
const root=join(import.meta.dirname,"..");
const queue=JSON.parse(readFileSync(join(import.meta.dirname,"batch482.json")));
const models=new Map(queue.map(([k,name,cat,pins])=>[k,pins]));
const approved=JSON.parse(readFileSync(join(import.meta.dirname,"approved-482.json")));
const layouts={};
function segments(array,min){
 const parts=[];
 for(let i=0;i<array.length;){
   if(!array[i]){i++;continue}
   let j=i;while(j<array.length&&array[j])j++;
   if(j-i>=min)parts.push(Math.round((i+j-1)/2));
   i=j;
 }
 return parts;
}
function detect({width:w,height:h},data,side,n){
 const vertical=side==="left"||side==="right",m=vertical?h:w,r=vertical?w:h;
 const hit=(i,j)=>{
   const k=side==="right"||side==="bottom"?r-1-i:i;
   const a=vertical?(j*w+k)*4:(k*w+j)*4;
   return data[a+3]>175;
 };
 const min=Math.max(4,Math.floor(m/(n*14)));
 const candidates=[];
 for(let i=0;i<r*.36;i+=2){
   const peaks=segments(Array.from({length:m},(_,j)=>hit(i,j)),min);
   if(peaks.length===n&&peaks.slice(1).every((p,k)=>p-peaks[k]>m/(n*4.5)))candidates.push([i,peaks]);
 }
 const best=candidates.filter((c,i)=>candidates[i+5]?.[0]===c[0]+10)[0];
 if(!best)throw Error(side+" - failed to find "+n+" leads");
 const [u,peaks]=candidates.find(([i,p])=>i>=best[0]+Math.min(26,r*.02)&&p.every((v,k)=>Math.abs(v-best[1][k])<m/(n*7)))||best;
 const ax=side==="right"||side==="bottom"?r-u-1:u;
 return peaks.map(p=>vertical?[ax,p,side]:[p,ax,side]);
}
for(const [key,row] of Object.entries(approved)){
 const {source=key,width=144,dip,bottom,manual}=row;
 const file=join(root,"image-sources",source+".png");
 if(!existsSync(file)){console.error(key,"missing");process.exitCode=1;continue;}
 const {data,info}=await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true});
 const w=info.width,h=info.height;
 try{
   const coords={};
   if(manual){
     const [iw,ih,map]=manual;
     if(Math.abs(iw/ih-w/h)>.012)throw Error("ratio");
     for(const [name,[x,y,side]] of Object.entries(map))coords[name]=[x*w/iw,y*h/ih,side];
   }else{
     const pins=(dip||bottom).split(" ");
     const pts=dip?[...detect(info,data,"left",pins.length/2),...detect(info,data,"right",pins.length/2).reverse()]:detect(info,data,"bottom",pins.length);
     pins.forEach((pin,i)=>{coords[pin]=pts[i]});
   }
   const points={};
   if(models.get(key).toSorted().join("|")!==Object.keys(coords).sort().join("|"))throw Error("terminal mismatch");
   for(const [pin,[x,y,edge]] of Object.entries(coords)){
     if(!edge||x>=w||x<=0||y>=h||y<=0)throw Error("invalid coord "+pin);
     points[pin]=[Math.round(x/w*10000)/100,Math.round(y/h*10000)/100,edge];
   }
   layouts[key]={width,ratio:w/h,points,source,numbered:row.numbered??true,collection:"peripheral482"};
   console.log(key,Object.values(points).map(([x,y])=>dip?Math.round(y):Math.round(x)).join(" "));
 }catch(e){console.error(key,e.message);process.exitCode=1}
}
if(!process.exitCode)writeFileSync(join(root,"mapped-482.mjs"),"// Generated from manually reviewed reference views with .asset-tools/locate-482.mjs.\nexport default "+JSON.stringify(layouts,null,1)+";\n");
