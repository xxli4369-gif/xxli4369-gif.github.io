// Create one Worker ES module from the same project-aware prompt and model list as the Node server.
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from "node:url";
import {frontModels} from "./generated-front-models.mjs";
import {createPeripherals} from "./peripheral-catalog.mjs";
import {extendedModels} from "./project-results/deepseek-assistant.mjs";
const here=name=>new URL(name,import.meta.url);
const shared=(await readFile(here("project-results/deepseek-assistant.mjs"),"utf8")).replaceAll("\r\n","\n");
const api=await readFile(here("team-assistant.mjs"),"utf8");
const start=shared.indexOf("const describe =");
if(start<0)throw Error("Cannot find the shared assistant implementation");
const fields=({key,name,contacts,tags,interactive,breadboard,note})=>({key,name,contacts:contacts.map(([pin])=>[pin]),tags,interactive,breadboard,note});
const literal=v=>"JSON.parse("+JSON.stringify(JSON.stringify(v))+")";
const prefix=[
 "const frontModels="+literal(frontModels.map(fields))+";",
 "const createPeripherals=()=>"+literal(createPeripherals().map(fields))+";",
 "const extendedModels="+literal(extendedModels.map(({key,name})=>[key,name]))+".map(([key,name])=>({key,name,contacts:[],note:'按画布中的实际引脚表核对。'}));"
].join("\n");
const worker=[prefix,shared.slice(start).replace("export function createDeepSeekAssistant","function createDeepSeekAssistant").replace("apiKey = process.env.DEEPSEEK_API_KEY?.trim()","apiKey").replace("model = process.env.DEEPSEEK_MODEL?.trim()","model"),api.replace(/^import .*deepseek-assistant.mjs.*$/m,"")].join("\n");
if(worker.includes("process.env")||/sk-[\w-]{24,}/.test(worker))throw Error("Nonportable Worker");
const file=process.argv[2]||fileURLToPath(here(".asset-tools/cache/xiaoxin-ai-site/worker/index.js"));
await writeFile(file,worker);
console.log("Generated team assistant Worker",Buffer.byteLength(worker),"bytes");
