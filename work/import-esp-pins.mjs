import {readFile,writeFile} from "node:fs/promises";
const source="https://raw.githubusercontent.com/espressif/kicad-libraries/master/symbols/Espressif.kicad_sym";
const at=f=>new URL(f,import.meta.url);
const input=process.argv.includes("--refresh")?await (async()=>{
 const response=await fetch(source);if(!response.ok)throw Error("Espressif HTTP "+response.status);return response.text();
})():await readFile(at(".asset-tools/cache/esp-symbol.txt"),"utf8");
const pins={};
for(const sym of input.replace(/\r/g,"").split(/\n\t\(symbol /).slice(1)){
 const key=sym.match(/^"([^"]+)"/)[1];
 const ext=sym.match(/\(extends "([^"]+)"/)?.[1];
 if(ext){if(!pins[ext])throw Error("Missing parent "+ext);pins[key]=pins[ext];continue}
 const values=new Map();
 for(const block of sym.split(/\n\t\t\t\(pin /).slice(1)){
  const name=block.match(/\(name "([^"]+)"/)?.[1];
  const positions=block.match(/\(number "([^"]+)"/)?.[1];
  if(!name||!positions||/[|=:]/.test(name))throw Error(key+" "+name+" "+positions);
  for(const term of positions.replace(/[[\]]/g,"").split(",")){
   const [from,end]=term.split("-").map(Number);
   for(let n=from;n<=(end??from);n++){
    if(values.has(n))throw Error(key+" duplicated position "+n);
    values.set(n,name);
   }
  }
 }
 if(!values.size||values.size!==(sym.match(/\(number "/g)||[]).length&&!sym.includes('(number "['))throw Error("Unexpected symbol "+key);
 pins[key]=[...values].sort(([a],[b])=>a-b).map(([n,s])=>n+"="+s).join("|");
}
if(!pins["ESP32-S3"]||pins["ESP32-S3"].split("|").length!==57)throw Error("ESP32-S3 package");
await writeFile(at("esp-pins.json"),JSON.stringify(pins,null,1)+"\n");
console.log(Object.keys(pins).length,"official Espressif symbols. Pin numbers and names only.");

