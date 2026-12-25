// Pass only IDs of verified single-row boards whose photo matches contact order.
// Measured positions are committed to the layout source. Reject ambiguous cases.
import {readFile,appendFile} from "node:fs/promises";
import {join} from "node:path";
import {createPeripherals} from "../peripheral-catalog.mjs";
import {frontLayouts} from "../front-layouts.mjs";
const root=join(import.meta.dirname,".."),catalog=createPeripherals({});
const cache=JSON.parse(await readFile(join(import.meta.dirname,"cache","rows.json"),"utf8"));
const rows=[],failed=[];
for(const key of new Set(process.argv.slice(2))){
 if(frontLayouts[key])continue;
 const m=catalog.find(c=>c.key===key);
 if(!cache[key]||!m){failed.push(key);continue;}
 const [w,h,...pos]=cache[key],y=pos.pop();
 if(m.contacts.length!==pos.length)throw Error("Count mismatch "+key);
 const pins=m.contacts.map(p=>p[0]).join(" ");
 const width=Math.round(Math.max(134,Math.min(244,218*w/h,184+4*pos.length)));
 const gap=(pos[1]-pos[0])*width/w;
 if(gap<12||y/h<.7||pos[0]/w>.40||pos.at(-1)/w<.6){failed.push(key);continue;}
 rows.push("part("+JSON.stringify(key)+","+width+","+w+","+h+",line("+JSON.stringify(pins)+",["+pos.join(",")+"],"+y+"));");
}
if(rows.length)await appendFile(join(root,"front-layouts.mjs"),rows.join("\n")+"\n");
console.log("registered",rows.length,"unresolved",failed.join(" "));
