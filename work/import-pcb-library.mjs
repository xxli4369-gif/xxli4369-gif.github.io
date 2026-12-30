// Regenerate the redistributable PCB data from unmodified KiCad 9.0.6 archives.
// Run with --refresh to download the two upstream archives. No network at build time.
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {gunzipSync} from "node:zlib";
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const here=p=>new URL(p,import.meta.url);
const version="9.0.6";
const hashes={footprints:"5b0584754954534d5da949239bab859631de75da8c5cdd5bd70f9decaecaf69e",symbols:"b1dc389dafe81029aa348a5731f22074945c50f22809f09e928ebfa6a1aeccbe"};
const licenses=[];
function archive(type,visit){
  const stem="kicad-"+type+"-"+version;
  const file=here(".asset-tools/cache/"+stem+".tar.gz");
  if(process.argv.includes("--refresh")){
    mkdirSync(new URL(".",file),{recursive:true});
    execFileSync("curl",["-fsSL","--retry","2","https://gitlab.com/kicad/libraries/kicad-"+type+"/-/archive/"+version+"/"+stem+".tar.gz","-o",fileURLToPath(file)]);
  }
  const gz=readFileSync(file);
  if(createHash("sha256").update(gz).digest("hex")!==hashes[type])throw Error("Verify the upstream archive "+type);
  const data=gunzipSync(gz);
  let next="";
  for(let pos=0;pos<data.length-512;){
    const read=(at,len)=>data.toString("utf8",pos+at,pos+at+len).split("\0")[0];
    const prefix=read(345,155);
    const size=parseInt(read(124,12),8),kind=read(156,1),name=next||((prefix?prefix+"/":"")+read(0,100));
    if(!name)break;
    next="";
    if(!Number.isFinite(size))throw Error("Invalid tar header");
    const text=data.toString("utf8",pos+512,pos+512+size);
    if(kind==="x")next=text.match(/\d+ path=(.+)/)?.[1]||"";
    else if(kind==="L")next=text.split("\0")[0];
    else if(name===stem+"/LICENSE.md")licenses.push(text);
    else if(name.startsWith(stem+"/")&&kind==="0")visit(name.slice(stem.length+1),text);
    pos+=512+Math.ceil(size/512)*512;
  }
}
const footprints=[],symbols=[],labels=[],byName=new Map(),byPins=new Map();
const round=v=>Math.round(v*1e5)/1e5;
const stats={};
function skip(reason){stats[reason]=(stats[reason]||0)+1}
// Only footprints whose entire copper pattern is representable by XC-PCB.
// Keep pad numbers. Cosmetic roundrect corners become rectangular, rotations
// of multiples of 90 degrees are folded into the dimensions.
archive("footprints",(file,text)=>{
  if(!file.endsWith(".kicad_mod"))return;
  const key=file.replace(".pretty/",":").replace(".kicad_mod","");
  const pads=[],numbers=new Set();
  if(!key.includes(":")||key.length>200||/\(zone\s/.test(text))return skip("zone or invalid");
  for(const block of text.split(/\n\t\(pad /).slice(1)){
    const pad=block.split(/\n\t\)/)[0];
    let [,num,mode,form]=pad.match(/^"([^"]*)" (\w+) (\w+)/)||[];
    // The tab and a lead can have the same number. Give the additional
    // physical pad its own unambiguous id and display the shared function.
    if(numbers.has(num)&&key.includes("_TabPin"+num))num="TAB"+num;
    const layers=pad.match(/\(layers ([^)]*)\)/)?.[1]||"";
    if(!num&&mode==="smd"&&layers&&!layers.includes(".Cu"))continue; // paste aperture
    if(!/^[\w+-]{1,12}$/.test(num||"")||numbers.has(num)||!["thru_hole","smd"].includes(mode)||
      !["rect","circle","oval","roundrect"].includes(form)||!(mode==="smd"?layers.includes('"F.Cu"'):layers.includes('"*.Cu"')))return skip("unsupported pad");
    const [x,y,a=0]=(pad.match(/\(at ([-.0-9 ]+)\)/)?.[1]||"").split(" ").map(Number);
    let [w,h]=(pad.match(/\(size ([-.0-9 ]+)\)/)?.[1]||"").split(" ").map(Number);
    const drill=mode==="smd"?0:Number(pad.match(/\(drill ([.0-9]+)\)/)?.[1]);
    if(![x,y,w,h,a,drill].every(Number.isFinite)||a%90||Math.min(w,h)<=drill||Math.max(w,h)>150||Math.min(w,h)<.1)return skip("slot or angle");
    if(a%180)[w,h]=[h,w];
    numbers.add(num);
    pads.push([num,x,y,w,h,drill,form==="roundrect"?"rect":form]);
  }
  if(!pads.length||pads.length>256)return skip("pin count");
  // Reject boards requiring compound or overlapping copper pads.
  for(let i=0;i<pads.length;i++)for(let j=0;j<i;j++){
    const a=pads[i],z=pads[j];
    if(Math.abs(a[1]-z[1])<=(a[3]+z[3])/2+.00001&&Math.abs(a[2]-z[2])<=(a[4]+z[4])/2+.00001)return skip("overlap");
  }
  for(const d of [1,2]){
    const hi=Math.max(...pads.map(p=>p[d]+p[d+2]/2)),lo=Math.min(...pads.map(p=>p[d]-p[d+2]/2));
    if(hi-lo>300)return skip("size");
    for(const p of pads)p[d]=round(p[d]-(hi+lo)/2);
  }
  pads.sort((a,b)=>a[0].localeCompare(b[0],"en",{numeric:true}));
  byName.set(key,footprints.length);
  footprints.push([key,pads]);
});
// Some families (74xx, op amps, etc.) specify a list of compatible packages
// instead of a single default. Keep these separate and require explicit selection.
const models=new Set(),pool=new Map(),filters=new Map();
for(const [i,[key,pads]] of footprints.entries()){
  if(!pool.has(pads.length))pool.set(pads.length,[]);
  pool.get(pads.length).push([i,key.split(":")[1]]);
}
function options(filtersText,n){
  if(!filtersText)return [];
  const key=n+"|"+filtersText;
  if(!filters.has(key)){
    const patterns=filtersText.split(/\s+/).filter(x=>x.length>2).map(x=>new RegExp("^"+x.replace(/[^\w*-]/g,c=>"\\"+c).replaceAll("*",".*")+"$","i"));
    filters.set(key,(pool.get(n)||[]).filter(([,title])=>patterns.some(p=>p.test(title))).map(([i])=>i));
  }
  return filters.get(key);
}
archive("symbols",(file,text)=>{
  if(!file.endsWith(".kicad_sym")||file.endsWith("_IEEE.kicad_sym"))return;
  const group=file.split(".")[0],source=new Map();
  for(const sym of text.split(/\n\t\(symbol /).slice(1)){
    const name=sym.match(/^"([^"]+)"/)?.[1];
    if(!name)continue;
    const prop=k=>sym.match(new RegExp('\\(property "'+k+'" "([^"]*)"'))?.[1];
    const parent=sym.match(/\(extends "([^"]+)"/)?.[1];
    const pins=new Map();
    for(const block of sym.split(/\n\t\t\t\(pin /).slice(1)){
      const pin=block.split(/\n\t\t\t\)/)[0];
      const n=pin.match(/\(number "([^"]+)"/)?.[1];
      const label=pin.match(/\(name "([^"]+)"/)?.[1]||"";
      if(!n)continue;
      const text=label.replace(/~\{([^}]+)\}/g,"!$1").replace(/_\{([^}]+)\}/g,"_$1").replace(/^~$/,"");
      if(!pins.has(n))pins.set(n,text);
    }
    source.set(name,{parent,pins,prefix:prop("Reference"),fp:prop("Footprint"),filtersText:prop("ki_fp_filters"),keywords:prop("ki_keywords")});
  }
  for(const [name,row] of source){
    let {fp,prefix,pins,parent,filtersText,keywords}=row;
    for(let i=0;parent&&i<8;i++){
      const p=source.get(parent);if(!p)break;
      fp||=p.fp;prefix||=p.prefix;filtersText||=p.filtersText;keywords||=p.keywords;if(!pins.size)pins=p.pins;
      parent=p.parent;
    }
    const matches=(fp?[byName.get(fp)]:options(filtersText,pins.size)).filter(i=>{
      if(i==null)return false;
      const nums=footprints[i][1].map(([n])=>n.replace(/^TAB(?=\d)/,""));
      return new Set(nums).size===pins.size&&nums.every(n=>pins.has(n))
    });
    const rank=i=>{
      const title=footprints[i][0].split(":")[1];
      return /^(DIP|SOIC)-\d+_/.test(title)&&!/(Pads|Socket)/.test(title)?0:1;
    };
    matches.sort((a,b)=>rank(a)-rank(b));
    if(!matches.length)continue;
    const pads=footprints[matches[0]][1];
    const list=pads.map(([n])=>pins.get(n.replace(/^TAB(?=\d)/,"")));
    if(name.length>100||list.some(s=>s.length>100))continue;
    const sig=JSON.stringify(list);
    if(!byPins.has(sig)){byPins.set(sig,labels.length);labels.push(list)}
    if(models.has(name+" "+fp))continue;
    models.add(name+" "+fp);
    symbols.push([name,group,/^[A-Z]{1,5}$/.test(prefix)?prefix:"U",fp?matches[0]:matches,byPins.get(sig),keywords||""]);
  }
});
const license=readFileSync(here("project-results/KICAD-LICENSE.txt"),"utf8");
const norm=s=>s.replace(/\s+/g," ").trim();
if(licenses.length!==2||!licenses.every(l=>norm(license).includes(norm(l))))throw Error("Check licence texts");
const about={version,credit:"KiCad library contributors, CC BY-SA 4.0 with KiCad exception. Selected, centered, normalized pad geometry and pin assignments. See KICAD-LICENSE.txt and work/PCB.md.",sources:["symbols","footprints"].map(k=>"https://gitlab.com/kicad/libraries/kicad-"+k+"/-/tree/"+version)};
const rows=a=>"[\n"+a.map(r=>JSON.stringify(r)).join(",\n")+"\n]";
const out='{"about":'+JSON.stringify(about)+',\n"footprints":'+rows(footprints)+',\n"labels":'+rows(labels)+',\n"symbols":'+rows(symbols)+'\n}\n';
console.log({footprints:footprints.length,symbols:symbols.length,labels:labels.length,bytes:out.length,skipped:stats});
if(symbols.length<4000||footprints.length<1000)throw Error("Check archive format");
writeFileSync(here("project-results/pcb-library.json"),out);
