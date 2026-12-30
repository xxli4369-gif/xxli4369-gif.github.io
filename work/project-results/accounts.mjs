import { createAdmin } from "./admin-api.mjs";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { createHash, createHmac, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import {
  normalizeDisplayName,
  parseIdentifier,
  maskPhone,
  maskEmail,
} from "./identity.mjs";

const derive=promisify(scrypt), token=n=>randomBytes(n).toString("base64url");
const digest=s=>createHash("sha256").update(s).digest("hex");
const digestBuffer=s=>createHash("sha256").update(s).digest();
const reject=(status,message)=>{throw Object.assign(new Error(message),{status,publicMessage:message})};
const days=14,ttl=days*86400;
const idPattern=/^[a-zA-Z0-9_-]{10,64}$/;
const local=req=>["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress)&&
  /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host||"");
const SMS_KEYS=["SMS_KEY_ID","SMS_KEY_SECRET","SMS_TEMPLATE","SMS_SIGN"];
const EMAIL_KEYS=["RESEND_API_KEY","MAIL_FROM"];
const safeUser=row=>row?{
  id:row.id,
  name:row.display_name||"用户"+row.id.slice(0,6),
  phone:maskPhone(row.phone),
  email:maskEmail(row.email),
  contact:maskEmail(row.email)||maskPhone(row.phone),
  created:row.created,
}:null;

// Alibaba Cloud Dysmsapi, RPC signature v1.0. Template variable: code.
async function sendSmsCode(settings,phone,code){
  const enc=s=>encodeURIComponent(s).replace(/[!'()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase());
  const fields={Action:"SendSms",AccessKeyId:settings.SMS_KEY_ID,Format:"JSON",PhoneNumbers:phone,
    RegionId:"cn-hangzhou",SignName:settings.SMS_SIGN,SignatureMethod:"HMAC-SHA1",SignatureNonce:randomUUID(),
    SignatureVersion:"1.0",TemplateCode:settings.SMS_TEMPLATE,TemplateParam:JSON.stringify({code}),
    Timestamp:new Date().toISOString().replace(/\.\d+Z$/,"Z"),Version:"2017-05-25"};
  const body=Object.keys(fields).sort().map(k=>enc(k)+"="+enc(fields[k])).join("&");
  const signature=createHmac("sha1",settings.SMS_KEY_SECRET+"&").update("POST&%2F&"+enc(body)).digest("base64");
  const r=await fetch("https://dysmsapi.aliyuncs.com/",{method:"POST",signal:AbortSignal.timeout(9000),
    headers:{"Content-Type":"application/x-www-form-urlencoded"},body:body+"&Signature="+enc(signature)});
  if(!r.ok||(await r.json()).Code!=="OK")throw new Error("SMS delivery failed");
}

// Resend HTTPS API. A verified sending domain is required for production mail.
async function sendEmailCode(settings,email,code){
  const text="芯创工坊\n\n你的验证码是："+code+"\n5 分钟内有效，仅限当前操作使用。请勿转发给他人。\n\n如果这不是你本人操作，请忽略此邮件。";
  const html="<div style=\"font:15px/1.8 system-ui,sans-serif;color:#182b48\"><p>芯创工坊</p><p>你的验证码是：</p><p style=\"font-size:30px;font-weight:700;letter-spacing:5px\">"+code+"</p><p>5 分钟内有效，仅限当前操作使用。请勿转发给他人。</p><p>如果这不是你本人操作，请忽略此邮件。</p></div>";
  const r=await fetch("https://api.resend.com/emails",{method:"POST",signal:AbortSignal.timeout(9000),
    headers:{"Authorization":"Bearer "+settings.RESEND_API_KEY,"Content-Type":"application/json"},
    body:JSON.stringify({from:settings.MAIL_FROM,to:[email],subject:"芯创工坊验证码",text,html})});
  if(!r.ok)throw new Error("Mail delivery failed");
}

function migrateUsers(db){
  const columns=db.prepare("PRAGMA table_info(users)").all();
  if(!columns.length||(columns.some(c=>c.name==="email")&&columns.some(c=>c.name==="display_name")&&!columns.find(c=>c.name==="phone")?.notnull))return;
  const hasDisabled=columns.some(c=>c.name==="disabled"),hasEmail=columns.some(c=>c.name==="email"),hasDisplay=columns.some(c=>c.name==="display_name");
  const emailExpr=hasEmail?"email":"NULL";
  const nameExpr=hasDisplay?"CASE WHEN display_name IS NOT NULL AND display_name<>'' THEN display_name ELSE '用户'||substr(id,1,6) END":"'用户'||substr(id,1,6)";
  db.exec("PRAGMA foreign_keys=OFF;BEGIN IMMEDIATE;");
  try{
    db.exec("CREATE TABLE users_next(id TEXT PRIMARY KEY,phone TEXT UNIQUE,email TEXT UNIQUE,display_name TEXT NOT NULL DEFAULT '',salt TEXT,hash BLOB,created INTEGER NOT NULL,disabled INTEGER NOT NULL DEFAULT 0);");
    db.exec("INSERT INTO users_next(id,phone,email,display_name,salt,hash,created,disabled) SELECT id,phone,"+emailExpr+","+nameExpr+",salt,hash,created,"+(hasDisabled?"disabled":"0")+" FROM users;");
    db.exec("DROP TABLE users;ALTER TABLE users_next RENAME TO users;COMMIT;");
  }catch(e){
    try{db.exec("ROLLBACK;");}catch{}
    throw e;
  }
  db.exec("PRAGMA foreign_keys=ON;");
  const broken=db.prepare("PRAGMA foreign_key_check").all();
  if(broken.length)throw new Error("账号数据库迁移后外键校验失败");
}

export function createAccounts({publicOrigin,send,json,checkOrigin,env=process.env,deliver,deliverSms,deliverEmail=sendEmailCode}){
  const secure=publicOrigin?.startsWith("https://");
  const production=!!publicOrigin||env.NODE_ENV==="production";
  const base=env.WORKBENCH_DATA_DIR||join(env.LOCALAPPDATA||homedir(),"ElectronicsWorkbench","accounts");
  mkdirSync(base,{recursive:true,mode:0o700});
  const db=new DatabaseSync(join(base,production?"accounts.sqlite":"local-preview.sqlite"));
  db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=3000;");
  migrateUsers(db);
  db.exec("PRAGMA foreign_keys=ON;"+
    "CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,phone TEXT UNIQUE,email TEXT UNIQUE,display_name TEXT NOT NULL DEFAULT '',salt TEXT,hash BLOB,created INTEGER NOT NULL,disabled INTEGER NOT NULL DEFAULT 0);"+
    "CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,uid TEXT REFERENCES users(id) ON DELETE CASCADE,expires INTEGER,seen INTEGER NOT NULL DEFAULT 0);"+
    "CREATE TABLE IF NOT EXISTS files(uid TEXT REFERENCES users(id) ON DELETE CASCADE,id TEXT,name TEXT,parts INTEGER,wires INTEGER,updated INTEGER,revision INTEGER,body TEXT,PRIMARY KEY(uid,id));"+
    "CREATE INDEX IF NOT EXISTS user_files ON files(uid,updated DESC);"+
    "CREATE TABLE IF NOT EXISTS api_usage(id INTEGER PRIMARY KEY,at INTEGER NOT NULL,uid TEXT,kind TEXT NOT NULL,endpoint TEXT NOT NULL,model TEXT,status TEXT NOT NULL,input_tokens INTEGER NOT NULL DEFAULT 0,output_tokens INTEGER NOT NULL DEFAULT 0,total_tokens INTEGER NOT NULL DEFAULT 0,cached_tokens INTEGER NOT NULL DEFAULT 0,duration_ms INTEGER NOT NULL DEFAULT 0,error TEXT);"+
    "CREATE INDEX IF NOT EXISTS usage_uid_at ON api_usage(uid,at DESC);CREATE INDEX IF NOT EXISTS usage_at ON api_usage(at DESC);");
  const sql=q=>db.prepare(q);
  const smsSender=deliverSms||deliver||sendSmsCode;
  function providers(){return{sms:SMS_KEYS.every(k=>!!env[k]),email:EMAIL_KEYS.every(k=>!!env[k])};}
  function mode(req){
    if(!production)return local(req)?"local":"disabled";
    if(!secure)return "disabled";
    const p=providers();
    return p.sms&&p.email?"sms+email":p.sms?"sms":p.email?"email":"disabled";
  }
  const admin=createAdmin({db,sql,base,env,production,secure,publicOrigin,local,mode,limit,checkOrigin,send,json,reject});
  const cookie=secure?"__Host-chip_sid":"chip_preview_sid";
  const credential=req=>req.headers.cookie?.split(/;\s*/).find(c=>c.startsWith(cookie+"="))?.slice(cookie.length+1)||"";
  const memberRow=req=>{
    if(!credential(req)||(!production&&!local(req))||production&&!secure)return null;
    return sql("SELECT u.id,u.phone,u.email,u.display_name,u.created FROM users u JOIN sessions s ON s.uid=u.id WHERE s.hash=? AND s.expires>? AND u.disabled=0").get(digest(credential(req)),Date.now());
  };
  const member=req=>safeUser(memberRow(req));
  function issue(req,res,id){
    sql("DELETE FROM sessions WHERE hash=? OR expires<=?").run(digest(credential(req)),Date.now());
    const sid=id?token(32):"";
    if(id)sql("INSERT INTO sessions(hash,uid,expires,seen) VALUES(?,?,?,?)").run(digest(sid),id,Date.now()+ttl*1000,Date.now());
    res.setHeader("Set-Cookie",cookie+"="+sid+"; HttpOnly; Path=/; SameSite=Lax; Max-Age="+(id?ttl:0)+(secure?"; Secure":""));
  }
  const limits=new Map(),challenges=new Map();
  function limit(key,max,window){
    let item=limits.get(key);
    if(!item||item.until<=Date.now())limits.set(key,item={until:Date.now()+window,n:0});
    if(++item.n>max)reject(429,"操作过于频繁，请稍后再试。");
  }
  const sweep=setInterval(()=>{
    admin.clean();
    for(const entries of [limits,challenges])for(const [key,r] of entries)if(r.until<=Date.now())entries.delete(key);
    sql("DELETE FROM sessions WHERE expires<=?").run(Date.now());
    sql("DELETE FROM api_usage WHERE at<?").run(Date.now()-180*86400);
  },600000);sweep.unref();
  let working=0;
  async function passwordKey(password,salt){
    if(working>=4)reject(503,"服务繁忙，请稍后再试。");
    working++;
    try{return await derive(password,salt,32,{N:32768,r:8,p:2,maxmem:64*1024*1024})}
    finally{working--}
  }
  const findUser=id=>sql(id.type==="phone"?"SELECT * FROM users WHERE phone=?":"SELECT * FROM users WHERE email=?").get(id.value);
  function consumeCode(id,purpose,code){
    const key=purpose+":"+id.key,entry=challenges.get(key);
    if(!entry||entry.until<=Date.now()||entry.attempts>=5)reject(400,"验证码错误或已失效，请重新获取。");
    entry.attempts++;
    if(typeof code!=="string"||!/^\d{6}$/.test(code)||!timingSafeEqual(digestBuffer(code),Buffer.from(entry.hash,"hex")))
      reject(400,"验证码错误或已失效，请重新获取。");
    challenges.delete(key);
  }
  function authPayload(req,extra={}){return{...extra,mode:mode(req),providers:providers()};}
  async function auth(req,res,op){
    const how=mode(req);
    if(req.method==="GET"&&!op){
      const user=member(req);
      if(user)sql("UPDATE sessions SET seen=? WHERE hash=? AND seen<?").run(Date.now(),digest(credential(req)),Date.now()-20000);
      return send(res,200,{user,mode:how,providers:providers()});
    }
    if(req.method!=="POST")reject(405,"请求方式错误。");
    checkOrigin(req);
    if(production&&req.headers.origin!==publicOrigin)reject(403,"请从本站登录。");
    const data=await json(req,4096)||{};
    if(op==="logout"){const user=member(req);if(user)admin.record("logout",user.id,req);issue(req,res,null);return send(res,200,{ok:true})}
    if(!["login","register","code","code-login","reset","profile"].includes(op))reject(404,"没有此服务。");
    if(op==="profile"){
      const current=member(req);if(!current)reject(401,"请先登录。");
      const name=normalizeDisplayName(data.name);if(!name)reject(400,"显示名称需为 1 至 30 个字符，且不能包含控制字符。");
      sql("UPDATE users SET display_name=? WHERE id=?").run(name,current.id);
      const row=sql("SELECT id,phone,email,display_name,created FROM users WHERE id=?").get(current.id);
      admin.record("profile",current.id,req);
      return send(res,200,authPayload(req,{user:safeUser(row)}));
    }
    if(!secure&&how!=="local")reject(403,"此地址仅支持访客使用，请在本机或正式 HTTPS 网站登录。");
    if(how==="disabled"&&op!=="login")reject(503,"暂未开通短信或邮箱验证，注册、验证码登录与找回密码暂不可用。");
    const id=parseIdentifier(data.identifier??data.phone??data.email);
    if(!id)reject(400,"请输入有效的手机号或邮箱地址。");
    const ip=production&&env.WORKBENCH_TRUST_PROXY==="1"?req.headers["x-real-ip"]||req.socket.remoteAddress:req.socket.remoteAddress;
    limit("auth"+ip,90,600000);
    if(op==="code"){
      const purpose=["register","login","reset"].includes(data.purpose)?data.purpose:"register";
      const available=providers()[id.type==="email"?"email":"sms"];
      if(!available)reject(403,id.type==="email"?"未开启邮箱验证码服务。":"未开启短信验证码服务。");
      const existing=findUser(id);
      if(purpose==="register"&&existing)reject(409,"该手机号或邮箱已注册，请直接登录。");
      if(purpose!=="register"&&!existing)reject(404,"该手机号或邮箱尚未注册。");
      limit("send"+id.key,1,60000);limit("daily"+id.key,6,86400000);limit("ip"+ip,20,3600000);limit("all",200,3600000);
      const value=String(randomInt(100000,1000000));
      try{
        await (id.type==="email"?deliverEmail(env,id.value,value):smsSender(env,id.value,value));
      }catch{reject(502,"验证码发送失败，请稍后再试。");}
      challenges.set(purpose+":"+id.key,{hash:digest(value),until:Date.now()+300000,attempts:0});
      return send(res,200,{ok:true,channel:id.type,expiresIn:300});
    }
    limit("attempt"+id.key,15,600000);
    if(op==="code-login"){
      const row=findUser(id);
      if(!row){consumeCode(id,"login",data.code);reject(404,"该手机号或邮箱尚未注册。");}
      consumeCode(id,"login",data.code);
      if(sql("SELECT disabled FROM users WHERE id=?").get(row.id)?.disabled)reject(403,"该账号已被停用，请联系管理员。");
      issue(req,res,row.id);admin.record("login-code",row.id,req);
      return send(res,200,authPayload(req,{user:safeUser(row)}));
    }
    if(typeof data.password!=="string"||data.password.length<8||data.password.length>128||!data.password.trim())
      reject(400,"密码长度为 8 至 128 个字符。");
    let row=findUser(id);
    if(op==="register"){
      const name=normalizeDisplayName(data.name);
      if(!name)reject(400,"请填写 1 至 30 个字符的显示名称。");
      if(how!=="local"){
        if(!providers()[id.type==="email"?"email":"sms"])reject(503,id.type==="email"?"未开启邮箱验证码服务。":"未开启短信验证码服务。");
        consumeCode(id,"register",data.code);
      }
      if(row)reject(409,"该手机号或邮箱已注册，请直接登录。");
      const salt=token(16),key=await passwordKey(data.password,salt);
      const newRow={id:token(18),phone:id.type==="phone"?id.value:null,email:id.type==="email"?id.value:null,display_name:name};
      try{
        sql("INSERT INTO users(id,phone,email,display_name,salt,hash,created) VALUES(?,?,?,?,?,?,?)")
          .run(newRow.id,newRow.phone,newRow.email,newRow.display_name,salt,key,Date.now());
      }catch(cause){reject(409,"该手机号或邮箱已注册，请直接登录。");}
      row=sql("SELECT * FROM users WHERE id=?").get(newRow.id);
    }else if(op==="reset"){
      if(!row)reject(404,"该手机号或邮箱尚未注册。");
      if(how!=="local"){
        if(!providers()[id.type==="email"?"email":"sms"])reject(503,id.type==="email"?"未开启邮箱验证码服务。":"未开启短信验证码服务。");
        consumeCode(id,"reset",data.code);
      }
      const salt=token(16),key=await passwordKey(data.password,salt);
      sql("UPDATE users SET salt=?,hash=? WHERE id=?").run(salt,key,row.id);
      sql("DELETE FROM sessions WHERE uid=?").run(row.id);
    }else{
      // Password login: allow existing accounts even when verification providers are off.
      const salt=row?.salt||token(16),key=await passwordKey(data.password,salt);
      if(!row||!row.salt||!row.hash||!timingSafeEqual(key,row.hash)||!sql("SELECT 1 FROM users WHERE id=? AND salt=?").get(row.id,salt)){
        admin.record("failed",row?.id,req);reject(401,"手机号、邮箱或密码错误。");
      }
    }
    if(sql("SELECT disabled FROM users WHERE id=?").get(row.id)?.disabled)reject(403,"该账号已被停用，请联系管理员。");
    issue(req,res,row.id);admin.record(op,row.id,req);
    return send(res,200,authPayload(req,{user:safeUser(row)}));
  }
  const get=(uid,id)=>sql("SELECT revision,body FROM files WHERE uid=? AND id=?").get(uid,id);
  function bootstrap(req){
    const user=member(req),key=new URL(req.url,"http://localhost").searchParams.get("cloud");
    const file=user&&key&&idPattern.test(key)?get(user.id,key):null;
    return {user,doc:file?JSON.parse(file.body):null,revision:file?.revision||0};
  }
  async function files(req,res,id){
    const current=memberRow(req);
    if(!current)reject(401,"请先登录后再访问账号项目。");
    const uid=current.id;
    if(id&&!idPattern.test(id))reject(400,"项目编号无效。");
    if(req.method==="GET"&&!id){
      return send(res,200,{owner:uid,items:sql("SELECT id,name,parts,wires,updated,revision FROM files WHERE uid=? ORDER BY updated DESC").all(uid)});
    }
    if(!id||!["DELETE","PUT"].includes(req.method))reject(405,"请求方式错误。");
    checkOrigin(req);
    if(production&&req.headers.origin!==publicOrigin)reject(403,"请从本站保存。");
    const data=await json(req,req.method==="DELETE"?2048:16*1024*1024);
    if(data?.owner!==uid||memberRow(req)?.id!==uid)reject(403,"账号已切换，请导出备份后重新登录。");
    const previous=sql("SELECT revision,length(CAST(body AS BLOB)) AS bytes FROM files WHERE uid=? AND id=?").get(uid,id);
    if(data.revision!==(previous?.revision||0))reject(409,"项目已在别处修改或删除，请导出备份后重新打开。");
    if(req.method==="DELETE"){
      if(!previous)reject(404,"没有此项目。");
      sql("DELETE FROM files WHERE uid=? AND id=?").run(uid,id);admin.record("remove-file",uid,req);return send(res,200,{ok:true});
    }
    const v=data.doc;
    if(!v||v.version!==1||!["create","weather","car","signals","oled"].includes(v.type)||typeof v.name!=="string"||!v.name.trim()||v.name.length>50||
      !Array.isArray(v.parts)||v.parts.length>250||!Array.isArray(v.wires)||v.wires.length>3000||!Array.isArray(v.drafts)||!Array.isArray(v.custom))
      reject(400,"无法识别项目文件。");
    const body=JSON.stringify(v),updated=Date.now(),revision=data.revision+1;
    const usage=sql("SELECT count(*) AS n,coalesce(sum(length(CAST(body AS BLOB))),0) AS bytes FROM files WHERE uid=?").get(uid);
    if((!previous&&usage.n>=500)||usage.bytes-(previous?.bytes||0)+Buffer.byteLength(body)>256*1024*1024)
      reject(413,"账号空间已满，请先导出备份并清理旧项目。");
    sql("INSERT INTO files VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(uid,id) DO UPDATE SET name=excluded.name,parts=excluded.parts,wires=excluded.wires,updated=excluded.updated,revision=excluded.revision,body=excluded.body")
      .run(uid,id,v.name,v.parts.length,v.wires.length,updated,revision,body);
    send(res,200,{revision,updated});
  }
  function recordUsage({uid=null,kind="assistant-chat",endpoint="/api/assistant/chat",model="",status="ok",inputTokens=0,outputTokens=0,totalTokens=0,cachedTokens=0,durationMs=0,error=""}={}){
    const clean=n=>Number.isFinite(Number(n))?Math.max(0,Math.min(1e12,Math.round(Number(n)))):0;
    const inp=clean(inputTokens),out=clean(outputTokens),total=clean(totalTokens)||inp+out;
    const result=sql("INSERT INTO api_usage(at,uid,kind,endpoint,model,status,input_tokens,output_tokens,total_tokens,cached_tokens,duration_ms,error) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)")
      .run(Date.now(),uid||null,String(kind).slice(0,40),String(endpoint).slice(0,80),String(model||"").slice(0,80),status==="ok"?"ok":"error",inp,out,total,clean(cachedTokens),clean(durationMs),String(error||"").slice(0,120));
    return Number(result.lastInsertRowid);
  }
  return {auth,files,bootstrap,member,admin:admin.handle,recordUsage,providers,close(){clearInterval(sweep);db.close()}};
}
