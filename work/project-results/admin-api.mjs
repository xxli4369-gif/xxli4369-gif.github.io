import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { maskPhone, maskEmail } from "./identity.mjs";

const hash=value=>createHash("sha256").update(String(value)).digest();
const token=()=>randomBytes(32).toString("base64url");
const clock=()=>Date.now();
const day=86400000,zone=8*3600000;
const chinaDay=t=>Math.floor((t+zone)/day)*day-zone;

export function createAdmin({db,sql,base,env,production,secure,publicOrigin,local,mode,limit,checkOrigin,send,json,reject}){
  db.exec("CREATE TABLE IF NOT EXISTS events (id INTEGER PRIMARY KEY,at INTEGER NOT NULL,action TEXT NOT NULL,uid TEXT,device TEXT);"+
    "CREATE INDEX IF NOT EXISTS event_type ON events(action,at);CREATE INDEX IF NOT EXISTS event_uid ON events(uid,at);"+
    "CREATE INDEX IF NOT EXISTS sessions_uid ON sessions(uid);"+
    "CREATE TABLE IF NOT EXISTS api_usage(id INTEGER PRIMARY KEY,at INTEGER NOT NULL,uid TEXT,kind TEXT NOT NULL,endpoint TEXT NOT NULL,model TEXT,status TEXT NOT NULL,input_tokens INTEGER NOT NULL DEFAULT 0,output_tokens INTEGER NOT NULL DEFAULT 0,total_tokens INTEGER NOT NULL DEFAULT 0,cached_tokens INTEGER NOT NULL DEFAULT 0,duration_ms INTEGER NOT NULL DEFAULT 0,error TEXT);"+
    "CREATE INDEX IF NOT EXISTS usage_uid_at ON api_usage(uid,at DESC);CREATE INDEX IF NOT EXISTS usage_at ON api_usage(at DESC);");
  for(const [table,field] of [["users","disabled"],["sessions","seen"]]){
    if(!sql("PRAGMA table_info("+table+")").all().some(c=>c.name===field))
      db.exec("ALTER TABLE "+table+" ADD COLUMN "+field+" INTEGER NOT NULL DEFAULT 0");
  }
  const path=join(base,"admin-local-key.txt");
  let secret=env.WORKBENCH_ADMIN_SECRET;
  if(!production&&!secret){
    if(!existsSync(path))writeFileSync(path,token()+"\n",{mode:0o600,flag:"wx"});
    secret=readFileSync(path,"utf8").trim();
  }
  const secretHash=secret?.length>=24?hash(secret):null;
  const cookie=secure?"__Host-chip_ops":"chip_ops_local";
  const sessions=new Map();
  const kinds=["register","login","login-code","reset","profile","logout","failed","admin-login","admin-logout","disabled","enabled","revoke","reveal","remove-file","export","export-usage"];
  const record=(action,uid,req)=>{
    const agent=String(req.headers["user-agent"]||"");
    const device=/Android/.test(agent)?"Android":/iPhone|iPad/.test(agent)?"iOS":/Windows/.test(agent)?"Windows":/Macintosh/.test(agent)?"macOS":/Linux/.test(agent)?"Linux":"其他";
    sql("INSERT INTO events(at,action,uid,device) VALUES(?,?,?,?)").run(clock(),action,uid||null,device);
  };
  function clean(){
    sql("DELETE FROM events WHERE at<?").run(clock()-90*day);
    sql("DELETE FROM api_usage WHERE at<?").run(clock()-180*day);
    for(const [key,t] of sessions)if(t<=clock())sessions.delete(key);
  }
  clean();
  function overview(req,service){
    const today=chinaDay(clock());
    const one=(q,...args)=>sql(q).get(...args).n;
    const trends=sql("SELECT CAST((at+?)/? AS INTEGER)*?-? AS d, COUNT(*) AS logins FROM events WHERE at>=? AND action IN ('login','login-code','register','reset') GROUP BY 1").all(zone,day,day,zone,today-day*13);
    const registered=sql("SELECT CAST((created+?)/? AS INTEGER)*?-? AS d, COUNT(*) AS n FROM users WHERE created>=? GROUP BY 1").all(zone,day,day,zone,today-day*13);
    const total=sql("SELECT count(*) calls,coalesce(sum(total_tokens),0) tokens,coalesce(sum(input_tokens),0) inputs,coalesce(sum(output_tokens),0) outputs,coalesce(sum(CASE WHEN status!='ok' THEN 1 ELSE 0 END),0) errors,count(distinct uid) users FROM api_usage").get();
    const usageToday=sql("SELECT count(*) calls,coalesce(sum(total_tokens),0) tokens,coalesce(sum(input_tokens),0) inputs,coalesce(sum(output_tokens),0) outputs,coalesce(sum(CASE WHEN status!='ok' THEN 1 ELSE 0 END),0) errors FROM api_usage WHERE at>=?").get(today);
    return {now:clock(),users:one("SELECT COUNT(*) n FROM users"),disabled:one("SELECT COUNT(*) n FROM users WHERE disabled=1"),
      newToday:one("SELECT COUNT(*) n FROM users WHERE created>=?",today),
      active:one("SELECT COUNT(DISTINCT uid) n FROM sessions WHERE expires>? AND seen>=?",clock(),clock()-300000),
      signed:one("SELECT COUNT(DISTINCT uid) n FROM sessions WHERE expires>?",clock()),
      visits:one("SELECT COUNT(*) n FROM events WHERE at>=? AND action IN ('login','login-code','register','reset')",today),
      people:one("SELECT COUNT(DISTINCT uid) n FROM events WHERE at>=? AND action IN ('login','login-code','register','reset')",today),
      projects:one("SELECT COUNT(*) n FROM files"),storage:one("SELECT coalesce(sum(length(CAST(body AS BLOB))),0) n FROM files"),
      updated:one("SELECT COUNT(*) n FROM files WHERE updated>=?",today),
      trends:Array.from({length:14},(_,i)=>{const d=today-(13-i)*day;return {d,registrations:registered.find(t=>t.d===d)?.n||0,logins:trends.find(t=>t.d===d)?.logins||0}}),
      apiCalls:Number(total.calls)||0,apiTokens:Number(total.tokens)||0,apiInputTokens:Number(total.inputs)||0,
      apiOutputTokens:Number(total.outputs)||0,apiErrors:Number(total.errors)||0,apiUsers:Number(total.users)||0,
      apiToday:Number(usageToday.calls)||0,apiTokensToday:Number(usageToday.tokens)||0,
      apiInputToday:Number(usageToday.inputs)||0,apiOutputToday:Number(usageToday.outputs)||0,apiErrorsToday:Number(usageToday.errors)||0,
      mode:mode(req),...service};
  }
  function list(params){
    const kind=params.get("view")||"users";
    if(!["users","files","events","usage"].includes(kind))reject(400,"未知视图。");
    const search=(params.get("search")||"").slice(0,64),state=params.get("status");
    const page=Math.min(100000,Math.max(1,parseInt(params.get("page"))||1));
    const fields={
      users:"u.id,u.phone,u.email,u.display_name,u.created,u.disabled,(SELECT count(*) FROM files WHERE uid=u.id) AS files,"+
        "(SELECT count(*) FROM sessions WHERE uid=u.id AND expires>?) AS sessions,"+
        "(SELECT max(seen) FROM sessions WHERE uid=u.id AND expires>?) AS seen,"+
        "(SELECT max(at) FROM events WHERE uid=u.id AND action IN ('login','login-code','register','reset')) AS lastLogin,"+
        "(SELECT count(*) FROM events WHERE uid=u.id AND action IN ('login','login-code','register','reset')) AS logins,"+
        "(SELECT count(*) FROM api_usage WHERE uid=u.id) AS apiCalls,"+
        "(SELECT coalesce(sum(total_tokens),0) FROM api_usage WHERE uid=u.id) AS apiTokens",
      files:"u.id,u.phone,u.email,u.display_name,f.name,f.parts,f.wires,f.updated,length(CAST(f.body AS BLOB)) AS size",
      events:"e.uid AS id,u.phone,u.email,u.display_name,e.at,e.action,e.device",
      usage:"a.id,u.id AS uid,u.phone,u.email,u.display_name,a.at,a.kind,a.endpoint,a.model,a.status,a.input_tokens,a.output_tokens,a.total_tokens,a.cached_tokens,a.duration_ms,a.error"
    };
    const source={users:"users u",files:"files f JOIN users u ON u.id=f.uid",events:"events e LEFT JOIN users u ON e.uid=u.id",usage:"api_usage a LEFT JOIN users u ON u.id=a.uid"}[kind];
    const args=[],filters=[];
    if(search){
      if(kind==="usage"){
        filters.push("(instr(coalesce(u.phone,''),?)>0 OR instr(coalesce(u.email,''),?)>0 OR instr(coalesce(u.display_name,''),?)>0 OR instr(coalesce(u.id,''),?)>0 OR instr(coalesce(a.model,''),?)>0 OR instr(a.kind,?)>0 OR instr(a.status,?)>0)");
        args.push(...Array(7).fill(search));
      }else{
        filters.push("(instr(coalesce(u.phone,''),?)>0 OR instr(coalesce(u.email,''),?)>0 OR instr(coalesce(u.display_name,''),?)>0 OR instr(u.id,?)>0"+(kind==="files"?" OR instr(f.name,?)>0":"")+")");
        args.push(search,search,search,search);if(kind==="files")args.push(search);
      }
    }
    if(kind==="users"&&["enabled","disabled"].includes(state)){filters.push("u.disabled=?");args.push(state==="disabled"?1:0)}
    if(kind==="users"&&state==="active"){filters.push("EXISTS(SELECT 1 FROM sessions s WHERE s.uid=u.id AND s.expires>? AND s.seen>=?)");args.push(clock(),clock()-300000)}
    if(kind==="events"&&kinds.includes(state)){filters.push("e.action=?");args.push(state)}
    if(kind==="usage"&&["ok","error"].includes(state)){filters.push("a.status=?");args.push(state)}
    const from=" FROM "+source+(filters.length?" WHERE "+filters.join(" AND "):"");
    const total=sql("SELECT count(*) n"+from).get(...args).n;
    const order={users:"u.created DESC",events:"e.id DESC",files:"f.updated DESC",usage:"a.id DESC"}[kind];
    const items=sql("SELECT "+fields[kind]+from+" ORDER BY "+order+" LIMIT 20 OFFSET ?").all(...(kind==="users"?[clock(),clock()]:[]),...args,(page-1)*20);
    return {items:items.map(r=>({...r,phone:maskPhone(r.phone),email:maskEmail(r.email)})),total,page};
  }
  async function handle(req,res,path,service){
    if(!(production?secure:local(req)))reject(403,"管理端只允许本机或正式 HTTPS 站点访问。");
    if(!secretHash)reject(503,"请在服务器配置至少 24 位的管理密钥。");
    checkOrigin(req);
    if(production&&req.method!=="GET"&&req.headers.origin!==publicOrigin)reject(403,"来源无效。");
    const key=req.headers.cookie?.split(/;\s*/).find(c=>c.startsWith(cookie+"="))?.slice(cookie.length+1);
    const set=(value,age)=>res.setHeader("Set-Cookie",cookie+"="+value+"; Path=/; HttpOnly; SameSite=Strict; Max-Age="+age+(secure?"; Secure":""));
    if(req.method==="POST"&&path==="login"){
      const ip=production&&env.WORKBENCH_TRUST_PROXY==="1"?req.headers["x-real-ip"]||req.socket.remoteAddress:req.socket.remoteAddress;
      limit("ops:"+ip,10,600000);
      const input=await json(req,1024);
      if(typeof input?.key!=="string"||!timingSafeEqual(hash(input.key),secretHash))reject(401,"管理密钥无效。");
      sessions.delete(key);
      const sid=token();
      sessions.set(sid,clock()+8*3600000);set(sid,28800);record("admin-login",null,req);
      return send(res,200,{ok:true});
    }
    if(!key||!(sessions.get(key)>clock()))reject(401,"请先登录管理后台。");
    if(req.method==="GET"&&path==="overview")return send(res,200,overview(req,service));
    if(req.method==="POST"&&path==="logout"){sessions.delete(key);set("",0);record("admin-logout",null,req);return send(res,200,{ok:true})}
    if(req.method==="POST"&&path==="list"){
      const {view,search,status,page}=await json(req,2048);
      return send(res,200,list(new URLSearchParams({view,search:search||"",status:status||"",page})));
    }
    if(req.method==="POST"&&path==="export"){
      record("export",null,req);
      return send(res,200,sql("SELECT id,phone,email,display_name,created,disabled,(SELECT count(*) FROM files f WHERE f.uid=u.id) files,(SELECT count(*) FROM api_usage a WHERE a.uid=u.id) apiCalls,(SELECT coalesce(sum(total_tokens),0) FROM api_usage a WHERE a.uid=u.id) apiTokens FROM users u ORDER BY created DESC").all().map(r=>({...r,phone:maskPhone(r.phone),email:maskEmail(r.email)})));
    }
    if(req.method==="POST"&&path==="usage-export"){
      record("export-usage",null,req);
      return send(res,200,sql("SELECT a.id,a.at,u.id AS uid,u.phone,u.email,u.display_name,a.kind,a.endpoint,a.model,a.status,a.input_tokens,a.output_tokens,a.total_tokens,a.cached_tokens,a.duration_ms,a.error FROM api_usage a LEFT JOIN users u ON u.id=a.uid ORDER BY a.id DESC LIMIT 50000").all().map(r=>({...r,phone:maskPhone(r.phone),email:maskEmail(r.email)})));
    }
    if(req.method==="POST"&&path==="user"){
      const {id,action}=await json(req,2048);
      if(!["enabled","disabled","revoke","reveal"].includes(action)||typeof id!=="string")reject(400,"请求无效。");
      const user=sql("SELECT id,phone,email FROM users WHERE id=?").get(id);
      if(!user)reject(404,"未找到此账号。");
      if(action==="disabled"||action==="enabled")sql("UPDATE users SET disabled=? WHERE id=?").run(action==="disabled"?1:0,id);
      if(action==="disabled"||action==="revoke")sql("DELETE FROM sessions WHERE uid=?").run(id);
      record(action,id,req);
      return send(res,200,action==="reveal"?{phone:user.phone||"",email:user.email||""}:{ok:true});
    }
    reject(404,"没有这个管理操作。");
  }
  return {handle,record,clean};
}
