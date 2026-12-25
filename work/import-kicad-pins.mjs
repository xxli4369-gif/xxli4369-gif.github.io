// Only the numbered contact lists. No graphics. See project-results/KICAD-LICENSE.txt.
import {readFile,writeFile} from "node:fs/promises";
const data=[],cache=new Map(),at=path=>new URL(path,import.meta.url);
for(const lib of ["MCU_Nordic","MCU_RaspberryPi","MCU_SiFive","MCU_Texas_MSP430","MCU_Microchip_PIC32","MCU_Module","RF_Module","MCU_Espressif"]){
 const text=process.argv.includes("--refresh")?await (async()=>{
  const response=await fetch("https://gitlab.com/kicad/libraries/kicad-symbols/-/raw/9.0.6/"+lib+".kicad_sym");
  if(!response.ok)throw Error("KiCad HTTP "+response.status);return response.text();
 })():await readFile(at(".asset-tools/cache/ki-"+lib+".txt"),"utf8");
 for(const sym of text.replace(/\r/g,"").split(/\n\t\(symbol /).slice(1)){
  const key=sym.match(/^"([^"]+)"/)[1];
  if(!/^(nRF|RP2040$|MSP430|PIC32|FE310|RaspberryPi-CM|ESP32-PICO-D4$|ESP32-WROOM-32(?:U|D|E)?$)/.test(key))continue;
  const parent=sym.match(/\(extends "([^"]+)"/)?.[1];
  let footprint=sym.match(/\(property "Footprint" "([^"]*)"/)?.[1].split(":").pop().split('_')[0]||"";
  const table=new Map();
  for(const pin of sym.split(/\n\t\t\t\(pin /).slice(1)){
   let name=pin.match(/\(name "([^"]+)"/)?.[1];
   const n=pin.match(/\(number "([^"]+)"/)?.[1];
   if(!name||!n||/[|=]/.test(name))throw Error(key+" unexpected pin "+n+" "+name);
   name=name.replace(/~\{([^}]+)\}/g,"!$1").replace(/_\{([^}]+)\}/g,"_$1").replaceAll(":","/").replace(/^~$/,"PAD_"+n);
   if(table.has(n))throw Error(key+" duplicate pad "+n);
   table.set(n,name);
  }
  let str=[...table].sort(([a],[b])=>a.localeCompare(b,"en",{numeric:true})).map(([p,n])=>p+"="+n).join("|");
  if(parent){if(!cache.get(parent))throw Error("Missing "+parent);str=cache.get(parent).str;footprint=footprint||cache.get(parent).footprint}
  if(!str)throw Error("Empty "+key);
  cache.set(key,{str,footprint});
  let name=key.replace("RaspberryPi-CM","Compute Module ").replace("_Q","-Q");
  let group=key.startsWith("nRF")?"Nordic nRF":key.startsWith("MSP")?"TI":key.startsWith("PIC")?"Microchip":key.startsWith("ESP")?"Espressif":key.startsWith("FE")?"SiFive":"Raspberry Pi";
  const pkg=footprint.replace(/^([A-Z]+)-(\d+).*$/,"$1$2");
  const pins=str.split("|");
  const sequential=pins.every((p,i)=>p.startsWith((i+1)+"="));
  const physical=/^(TQFP|QFN|VQFN|TSSOP|SOIC|LQFP)\d+$/.test(pkg)&&sequential;
  data.push([name,group,physical?pkg:"pads",str,lib]);
 }
}
console.log(data.length,"terminal lists, total contacts",data.reduce((n,row)=>n+row[3].split("|").length,0));
await writeFile(at("ki-pins.json"),"["+data.map(r=>JSON.stringify(r)).join(",\n")+"]\n");

