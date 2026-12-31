import { createVision } from "./studio-vision.mjs";
import { studioAssets, assetType } from "./studio-assets.mjs";
import { validSnapshot, capacity } from "./stage-model.js";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { networkInterfaces } from "node:os";
import { randomBytes } from "node:crypto";
import qrcode from "qrcode-generator";
import { createAccounts } from "./accounts.mjs";
import { packageSVG } from "./controller-models.mjs";
import { createDeepSeekAssistant, extendedModels } from "./deepseek-assistant.mjs";

const host = process.env.WORKBENCH_HOST || "127.0.0.1";
const port = Number(process.env.WORKBENCH_PORT || 8765);
const privateAddresses = () => Object.values(networkInterfaces()).flat().filter(({family,internal,address}) =>
  family === "IPv4" && !internal && /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address)
).map(({address}) => address);
const lanAddresses = privateAddresses();
const publicOrigin = process.env.WORKBENCH_PUBLIC_URL ?
  new URL(process.env.WORKBENCH_PUBLIC_URL).origin : null;
const projects = new Map();
const boardLookup=new Map(extendedModels.map(m=>[m.key,m]));
const assistant = createDeepSeekAssistant();
const vision=createVision();
const assistantLocalOnly = process.env.WORKBENCH_ASSISTANT_LOCAL_ONLY === "1";
const lifespan = 8 * 60 * 60 * 1000;
const assets = new Map([
  ...[...studioAssets].map(([url,path])=>["/"+url,[path,assetType(url)]]),
  ...["/","/projects","/explore","/library","/login","/lab","/learn","/knowledge","/team","/profile"].map(path=>[path,["portal.html","text/html; charset=utf-8"]]),
  ["/admin",["admin.html","text/html; charset=utf-8"]],
  ["/admin.js",["admin.js","text/javascript; charset=utf-8"]],
  ["/admin.css",["admin.css","text/css; charset=utf-8"]],
  ["/KICAD-LICENSE.txt",["KICAD-LICENSE.txt","text/plain; charset=utf-8"]],
  ["/ESP-LICENSE.txt",["ESP-LICENSE.txt","text/plain; charset=utf-8"]],
  ["/ST-LICENSE.txt",["ST-LICENSE.txt","text/plain; charset=utf-8"]],
  ...["stage.js","stage-view.js","stage-model.js","stage-map.js","world.js","world-view.js","world-model.js","assembly.js","modeling.js","mesh-tools.js","solid-csg.js","cad-review.js","mates.js","world-physics.js","rapier.mjs","three.module.min.js"].map(name=>["/"+name,[name,"text/javascript; charset=utf-8"]]),
  ["/world.css",["world.css","text/css; charset=utf-8"]],
  ["/stage.css",["stage.css","text/css; charset=utf-8"]],
  ["/RAPIER-LICENSE.txt",["RAPIER-LICENSE.txt","text/plain; charset=utf-8"]],
  ["/THREE-LICENSE.txt",["THREE-LICENSE.txt","text/plain; charset=utf-8"]],
  ["/library-index.js",["library-index.js","text/javascript; charset=utf-8"]],
  ["/controllers.js",["controllers.js","text/javascript; charset=utf-8"]],
  ...["academy.js","mcu-tracks.js","pcb-course.js","study-pages.js","study-coach.js","study-coach.css","bench-guide.js","pcb-engine.js","pcb-design.js","pcb-fab.js","pcb-tools.js","pcb-editor.js","pcb-editor.css","academy.css"].map(name=>["/"+name,[name,name.endsWith(".css")?"text/css; charset=utf-8":"text/javascript; charset=utf-8"]]),
  ["/portal.js",["portal.js","text/javascript; charset=utf-8"]],
  ["/workspace.css",["workspace.css","text/css; charset=utf-8"]],
  ["/workspace.js",["workspace.js","text/javascript; charset=utf-8"]],
  ["/project-art.svg",["project-art.svg","image/svg+xml; charset=utf-8"]],
  ["/portal.css",["portal.css","text/css; charset=utf-8"]],
  ["/vault.js",["vault.js","text/javascript; charset=utf-8"]],
  ["/catalog.json",["catalog.json","application/json; charset=utf-8"]],
  ["/pcb-library.json",["pcb-library.json","application/json; charset=utf-8"]],
  ["/brand.svg",["brand.svg","image/svg+xml; charset=utf-8"]],
  ["/portal-board.svg",["portal-board.svg","image/svg+xml; charset=utf-8"]],
  ["/create", ["create-workbench.html","text/html; charset=utf-8"]],
  ["/weather", ["workbench.html","text/html; charset=utf-8"]],
  ["/car", ["car-workbench.html","text/html; charset=utf-8"]],
  ["/signals", ["signal-workbench.html","text/html; charset=utf-8"]],
  ["/ble", ["viewer.html","text/html; charset=utf-8"]],
  ["/results-view.js", ["results-view.js","text/javascript; charset=utf-8"]],
  ["/publish.js", ["publish.js","text/javascript; charset=utf-8"]],
  ["/viewer.js", ["viewer.js","text/javascript; charset=utf-8"]],
  ["/assistant-provider.js", ["assistant-provider.js","text/javascript; charset=utf-8"]],
  ["/site.css", ["site.css","text/css; charset=utf-8"]],
  ["/results-view.css", ["results-view.css","text/css; charset=utf-8"]],
]);
const readable = (value, limit) => typeof value === "string" && value.length <= limit;
const token = (size) => randomBytes(size).toString("base64url");

function send(response,status,body,type = "application/json; charset=utf-8") {
  response.writeHead(status,{ "Content-Type":type, "Cache-Control":"no-store" });
  response.end(!Buffer.isBuffer(body)&&type.startsWith("application/json") ? JSON.stringify(body) : body);
}

function bad(status = 400) {
  return Object.assign(new Error("Invalid request"),{status});
}

function checkOrigin(request) {
  const origin = request.headers.origin;
  if (request.headers["sec-fetch-site"] === "cross-site" ||
    (origin && origin !== "http://" + request.headers.host && origin !== "https://" + request.headers.host &&
      origin !== publicOrigin)) throw bad(403);
}

function canUseAssistant(request,visionOnly=false) {
  if(visionOnly&&(publicOrigin||process.env.NODE_ENV==="production")&&!accounts.member(request))return false;
  return !assistantLocalOnly || (
    ["127.0.0.1","::1","::ffff:127.0.0.1"].includes(request.socket.remoteAddress) &&
    /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i.test(request.headers.host || "")
  );
}

async function json(request,limit=128*1024) {
  if (!request.headers["content-type"]?.startsWith("application/json")) throw bad(415);
  const chunks = [];
  let size = 0;
  for await (const chunk of request.iterator({destroyOnReturn:false})) {
    size += chunk.length;
    if (size > limit) { request.resume(); throw bad(413); }
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw bad(); }
}

function metrics(value) {
  if (!Array.isArray(value) || value.length > 6) throw bad();
  const seen = new Set();
  return value.map((reading) => {
    const {name,value,unit = ""} = reading || {};
    if (!readable(name,40) || !name.trim() || seen.has(name) || !readable(unit,12) ||
      typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > 1e12) throw bad();
    seen.add(name);
    return {name,value,unit};
  });
}

function controlList(list = []) {
  if (!Array.isArray(list) || list.length > 32) throw bad();
  const seen = new Set();
  return list.map(item => {
    const {id,name,kind,max,value} = item || {};
    if (!readable(id,90) || !id || seen.has(id) || !readable(name,120) ||
      !["range","switch","connect","drive"].includes(kind) ||
      !Number.isInteger(max) || max < 1 || max > 255 ||
      !Number.isInteger(value) || value < 0 || value > max) throw bad();
    seen.add(id);
    return {id,name,kind,max,value};
  });
}

function snapshot(value) {
  const {board,status,fields,history = []} = value || {};
  if (!readable(board,100) || !readable(status,60) || !Array.isArray(fields) || fields.length > 12 ||
    !Array.isArray(history) || history.length > 60) throw bad();
  let stage;
  if(value.stage!=null){
    if(value.stage.mode==="world"){
      const {width,depth,shapes,live}=value.stage;
      if(typeof live!=="boolean"||![width,depth].every(n=>Number.isFinite(n)&&n>=4&&n<=48)||
        !Array.isArray(shapes)||shapes.length>capacity||!shapes.every(row=>Array.isArray(row)&&(row.length===9||row.length===10&&typeof row[9]==="string"&&/^[a-z]{1,16}$/.test(row[9]))&&
        row.slice(0,7).every(n=>Number.isFinite(n)&&Math.abs(n)<10000)&&/^#[a-f0-9]{6}$/i.test(String(row[7]))&&typeof row[7]==="string"&&typeof row[8]==="string"&&row[8].length<=26))throw bad();
      stage={mode:"world",width,depth,live,shapes};
    }else{
    if(!validSnapshot(value.stage))throw bad();
    const {mode,live,paused,x,z,h,yaw,speed,level,a,line,contact,goal,route,blocks}=value.stage;
    stage={mode,live,paused,x,z,h,yaw,speed,level,a,line,contact,goal,route,blocks};
    }
  }
  return {board,status,stage,controls:controlList(value.controls),fields:fields.map((field) => {
    if (!Array.isArray(field) || field.length !== 2 || !readable(field[0],100) || !readable(field[1],1000)) throw bad();
    return field;
  }),history:history.map((sample) => {
    const {at,metrics:readings} = sample || {};
    if (!Number.isSafeInteger(at) || at < 0 || at > Date.now() + 60_000) throw bad();
    return {at,metrics:metrics(readings)};
  }).sort((a,b) => a.at - b.at)};
}

function emit(response,event,detail) {
  if (response.writableLength > 256 * 1024) { response.destroy(); return; }
  response.write("event: " + event + "\ndata: " + JSON.stringify(detail) + "\n\n");
}

function revoke(project) {
  if (!project.grant) return;
  for (const entry of project.grant.pending.values()) entry.finish(false);
  project.grant = null;
  for (const listener of project.listeners) emit(listener,"revoked",null);
}

function closeProject(id,project) {
  revoke(project);
  projects.delete(id);
  for (const listener of project.listeners) {
    emit(listener,"closed",null);
    listener.end();
  }
  if (sharedServer && ![...projects.values()].some(p => p.shared)) {
    sharedServer.close();
    sharedServer = null;
    startingShare = null;
  }
}

// Local preview can share a single viewer without exposing the editor or accounts.
const shareOnDemand = process.env.WORKBENCH_SHARE_LAN === "1" &&
  host === "127.0.0.1" && !publicOrigin && process.env.NODE_ENV !== "production";
const viewerFiles = new Set(["/site.css","/brand.svg","/results-view.css","/results-view.js",
  "/viewer.js","/stage-map.js","/stage-model.js"]);
let sharedServer = null, startingShare = null;
function startShare() {
  if (startingShare) return startingShare;
  const address = privateAddresses()[0];
  if (!address) return null;
  const receiver = createServer((req,res) => serve(req,res,true));
  startingShare = new Promise(resolve => {
    receiver.once("error",() => {
      startingShare = null;
      resolve(null);
    });
    receiver.listen(server.address().port,address,() => {
      sharedServer = receiver;
      resolve("http://" + address + ":" + receiver.address().port);
    });
  });
  return startingShare;
}

function projectOrigin(request) {
  if (publicOrigin) return publicOrigin;
  const requested = request.headers.host || ("localhost:" + port);
  if (host === "0.0.0.0" && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(requested) && lanAddresses.length) {
    return "http://" + lanAddresses[0] + ":" + server.address().port;
  }
  return "http://" + requested;
}

async function file(response, filename, type) {
  const data = await readFile(new URL(filename,import.meta.url));
  send(response,200,data,type);
}

const accounts=createAccounts({publicOrigin,send,json,checkOrigin});
const server = createServer((request,response) => serve(request,response,false));
async function serve(request,response,remote) {
  response.setHeader("Referrer-Policy","no-referrer");
  response.setHeader("X-Content-Type-Options","nosniff");
  try {
    const pathname = new URL(request.url,"http://localhost").pathname;
    // Accept shared Pages links locally, without changing API or asset URLs.
    const page = pathname.endsWith("/") ? pathname.slice(0,-1) : pathname;
    const path = request.method==="GET" && assets.get(page)?.[1].startsWith("text/html") ? page : pathname;
    response.setHeader("X-Frame-Options","SAMEORIGIN");
    if (remote) {
      const viewing = request.method === "GET" && (viewerFiles.has(path) ||
        /^\/view\/[\w-]{24}$/.test(path) || /^\/api\/projects\/[\w-]{24}\/events$/.test(path));
      const input = request.method === "POST" && /^\/api\/projects\/[\w-]{24}\/(command|verify|readings)$/.test(path);
      if (!viewing && !input) throw bad(404);
    }
    if(path.startsWith("/api/admin/"))return await accounts.admin(request,response,path.slice(11),{shares:projects.size,assistant:assistant.enabled,providers:accounts.providers(),up:Math.floor(process.uptime())});
    if(/^\/api\/account(?:\/[a-z-]+)?$/.test(path))return await accounts.auth(request,response,path.split("/")[3]);
    if(/^\/api\/files(?:\/[\w-]+)?$/.test(path))return await accounts.files(request,response,path.split("/")[3]);
    const diagram=path.match(/^\/(diagrams|overlays)\/([\w-]+)\.svg$/);
    if(diagram&&request.method==="GET"){
      const m=boardLookup.get(diagram[2]);if(!m)throw bad(404);
      response.writeHead(200,{"Content-Type":"image/svg+xml","Cache-Control":"private,max-age=120","Content-Security-Policy":"default-src 'none'"});
      response.end(packageSVG(m,diagram[1]==="overlays"));return;
    }
    const photo=path.match(/^\/parts\/([a-z0-9_-]+)\.webp$/i);
    if(request.method==="GET"&&photo){
      try{
        const bytes=await readFile(new URL("../front-renders/"+photo[1]+".webp",import.meta.url));
        response.writeHead(200,{"Content-Type":"image/webp","Cache-Control":"private,max-age=900"});
        response.end(bytes);
      }catch{throw bad(404);}
      return;
    }
    if (request.method === "GET" && assets.has(path)) {
      const [name,mime]=assets.get(path);
      if(name.endsWith("workbench.html")){
        const html=await readFile(new URL(name,import.meta.url),"utf8");
        const boot=JSON.stringify(accounts.bootstrap(request)).replaceAll("<","\\u003c");
        send(response,200,html.replace("<!--vault-init-->",()=>'<script type="application/json" id="vault-init">'+boot+'</script>'),mime);
      }else await file(response,name,mime);
      return;
    }
    if(request.method==="GET"&&path==="/api/vision/status"){
      send(response,200,{enabled:vision.enabled&&canUseAssistant(request,true)});return;
    }
    if(request.method==="POST"&&path==="/api/vision/analyze"){
      checkOrigin(request);
      if(!canUseAssistant(request,true))throw bad(403);
      const uid=accounts.member(request)?.id||null,started=Date.now();let telemetry=null,recorded=false;
      const record=()=>{if(recorded||!telemetry)return;recorded=true;accounts.recordUsage({uid,kind:"vision-analyze",endpoint:"/api/vision/analyze",...telemetry,durationMs:Date.now()-started});};
      let result;
      try{result=await vision.analyze(await json(request,3000000),uid||request.socket.remoteAddress,value=>{telemetry=value;});}
      catch(error){record();throw error;}
      record();
      send(response,200,result);return;
    }
    if (request.method === "GET" && path === "/api/assistant/status") {
      send(response,200,{enabled:assistant.enabled && canUseAssistant(request)});
      return;
    }
    if (request.method === "POST" && path === "/api/assistant/chat") {
      checkOrigin(request);
      if (!canUseAssistant(request)) throw bad(403);
      const uid=accounts.member(request)?.id||null,started=Date.now();let telemetry=null,recorded=false;
      const record=()=>{if(recorded||!telemetry)return;recorded=true;accounts.recordUsage({uid,kind:"assistant-chat",endpoint:"/api/assistant/chat",...telemetry,durationMs:Date.now()-started});};
      let answer;
      try{answer=await assistant.ask(await json(request),uid||request.socket.remoteAddress,value=>{telemetry=value;});}
      catch(error){record();throw error;}
      record();
      send(response,200,answer);
      return;
    }
    if (request.method === "POST" && path === "/api/projects") {
      checkOrigin(request);
      if (projects.size >= 64) throw bad(503);
      const body = await json(request);
      if (body?.source !== "simulation" && body?.source !== "device") throw bad();
      const id = token(18);
      const writeToken = token(32);
      const project = { source:body.source, writeToken, expiresAt:Date.now()+lifespan, listeners:new Set(), current:{
        board:"等待项目数据", status:"等待数据", fields:[], history:[],
      } };
      if (shareOnDemand && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(request.headers.host || "")) throw bad(403);
      const viewerOrigin = shareOnDemand ? await startShare() : null;
      project.shared = Boolean(viewerOrigin);
      project.viewUrl = (viewerOrigin || projectOrigin(request)) + "/view/" + id;
      projects.set(id,project);
      send(response,201,{id,writeToken,viewUrl:project.viewUrl,source:project.source});
      return;
    }
    const [,id,route] = path.match(/^\/api\/projects\/([A-Za-z0-9_-]{24})(?:\/(events|snapshot|readings|qr|grant|next|command|verify))?$/) || [];
    const viewId = path.match(/^\/view\/([A-Za-z0-9_-]{24})$/)?.[1];
    const project = projects.get(id || viewId);
    if (!project || (remote && !project.shared) || project.expiresAt <= Date.now()) throw bad(404);
    if (request.method === "GET" && viewId) { await file(response,"viewer.html","text/html; charset=utf-8"); return; }
    if (request.method === "GET" && route === "qr") {
      const qr = qrcode(0,"M");
      qr.addData(project.viewUrl);
      qr.make();
      send(response,200,qr.createSvgTag({cellSize:4,margin:16}),"image/svg+xml");
      return;
    }
    if (request.method === "GET" && route === "events") {
      if (project.listeners.size >= 32) throw bad(503);
      response.writeHead(200,{ "Content-Type":"text/event-stream", "Cache-Control":"no-store", "X-Accel-Buffering":"no" });
      project.listeners.add(response);
      response.on("close",() => project.listeners.delete(response));
      emit(response,"results",{source:project.source,...project.current});
      return;
    }
    if (request.method === "POST" && (route === "command" || route === "verify")) {
      checkOrigin(request);
      const command = await json(request);
      const g = project.grant;
      if (!g || g.until <= Date.now() || request.headers.authorization !== "Bearer " + g.key) throw bad(403);
      if (Date.now() - g.seen > 3500) throw bad(409);
      if (route === "verify") {send(response,200,{until:g.until});return;}
      const control = project.current.controls.find(c => c.id === command?.id);
      if (!control || !Number.isInteger(command.value) || command.value < 0 || command.value > control.max) throw bad();
      if (g.pending.size >= 12 || Date.now() - g.last < 35) throw bad(429);
      g.last = Date.now();
      const seq = token(12);
      const ok = await new Promise(resolve => {
        const finish = result => { clearTimeout(timer); g.pending.delete(seq); resolve(result); };
        const timer = setTimeout(() => finish(false),2600);
        g.pending.set(seq,{finish,command:{seq,id:control.id,value:command.value,ttl:Date.now()+1800}});
      });
      send(response,ok ? 200 : 409,{ok});
      return;
    }
    if (request.headers.authorization !== "Bearer " + project.writeToken) throw bad(403);
    if (route === "grant" && project.source === "simulation") {
      checkOrigin(request);
      if (request.method === "DELETE") {
        revoke(project);
        send(response,200,{ok:true});
        return;
      }
      if (request.method !== "POST" || !project.current.controls?.length) throw bad(409);
      revoke(project);
      const key = token(32), until = Math.min(Date.now()+30*60*1000,project.expiresAt);
      project.grant = {key,until,seen:Date.now(),last:0,pending:new Map()};
      const url = project.viewUrl + "#control=" + key;
      const code = qrcode(0,"M");
      code.addData(url);
      code.make();
      send(response,200,{url,until,qr:"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(code.createSvgTag({cellSize:5,margin:20}))});
      return;
    }
    if (route === "next" && request.method === "POST") {
      checkOrigin(request);
      const body = await json(request);
      const g = project.grant;
      if (!g || g.until <= Date.now() || Date.now()-g.seen > 10000) { revoke(project); throw bad(409); }
      g.seen = Date.now();
      if (Array.isArray(body?.ack)) for (const item of body.ack) g.pending.get(item?.seq)?.finish(item.ok === true);
      const commands = [];
      for (const entry of g.pending.values()) {
        if (!entry.sent && entry.command.ttl > Date.now()) {
          entry.sent = true;
          commands.push(entry.command);
        }
      }
      send(response,200,{commands});
      return;
    }
    if (request.method === "DELETE" && !route) {
      closeProject(id,project);
      send(response,200,{ok:true});
      return;
    }
    if (request.method === "PUT" && route === "snapshot" && project.source === "simulation") {
      project.current = snapshot(await json(request));
      if (!project.current.controls.length) revoke(project);
    } else if (request.method === "POST" && route === "readings" && project.source === "device") {
      const body = await json(request);
      if (!readable(body?.board,100)) throw bad();
      const readings = metrics(body.metrics);
      const history = [...project.current.history,{at:Date.now(),metrics:readings}].slice(-60);
      const fields = readings.map(({name,value,unit}) => [name,String(value) + (unit ? " " + unit : "")]);
      project.current = {board:body.board,status:"已收到上报",fields,history};
    } else throw bad(404);
    if (!projects.has(id)) throw bad(404);
    for (const listener of project.listeners) emit(listener,"results",{source:project.source,...project.current});
    send(response,200,{ok:true});
  } catch (error) {
    if (!response.headersSent && !response.destroyed) {
      send(response,error.status || 500,{error:error.publicMessage || (error.status===413?"项目过大，单个账号项目上限为 16 MB。":error.status ? "请求无法完成" : "服务处理失败")});
    }
    if (!error.status) console.error(error.message);
  }
}
const maintenance = setInterval(() => {
  for (const [id,project] of projects) {
    if (project.grant && (project.grant.until <= Date.now() || Date.now()-project.grant.seen > 10000)) revoke(project);
    if (project.expiresAt <= Date.now()) closeProject(id,project);
    else for (const listener of project.listeners) listener.write(": heartbeat\n\n");
  }
},15_000);
maintenance.unref();
server.listen(port,host,() => {
  const actualPort = server.address().port;
  console.log("工作台 http://" + (host === "0.0.0.0" ? "127.0.0.1" : host) + ":" + actualPort);
  if (host === "0.0.0.0") for (const address of lanAddresses) console.log("局域网 http://" + address + ":" + actualPort);
  if (publicOrigin) console.log("共享地址 " + publicOrigin);
});
