import { createAdmin } from "./admin-api.mjs";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { homedir } from "node:os";
import { createHash, createHmac, randomBytes, randomInt, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive=promisify(scrypt), token=n=>randomBytes(n).toString("base64url");
const digest=s=>createHash("sha256").update(s).digest("hex");
const reject=(status,message)=>{throw Object.assign(new Error(message),{status,publicMessage:message})};
const days=14,ttl=days*86400;
const idPattern=/^[a-zA-Z0-9_-]{10,64}$/;
const local=req=>["127.0.0.1","::1","::ffff:127.0.0.1"].includes(req.socket.remoteAddress)&&
  /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i.test(req.headers.host||"");
const safeUser=row=>row?{id:row.id,phone:row.phone.slice(0,3)+"****"+row.phone.slice(-4)}:null;

// Alibaba Cloud Dysmsapi, RPC signature v1.0. Template variable: code.
async function sendCode(settings,phone,code){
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

export function createAccounts({publicOrigin,send,json,checkOrigin,env=process.env,deliver=sendCode}){
  const secure=publicOrigin?.startsWith("https://");
  const production=!!publicOrigin||env.NODE_ENV==="production";
  const base=env.WORKBENCH_DATA_DIR||join(env.LOCALAPPDATA||homedir(),"ElectronicsWorkbench","accounts");
  mkdirSync(base,{recursive:true,mode:0o700});
  const db=new DatabaseSync(join(base,production?"accounts.sqlite":"local-preview.sqlite"));
  db.exec('PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=3000;'+
    'CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY,phone TEXT NOT NULL UNIQUE,salt TEXT,hash BLOB,created INTEGER);'+
    'CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,uid TEXT REFERENCES users(id) ON DELETE CASCADE,expires INTEGER);'+
    'CREATE TABLE IF NOT EXISTS files(uid TEXT REFERENCES users(id) ON DELETE CASCADE,id TEXT,name TEXT,parts INTEGER,wires INTEGER,updated INTEGER,revision INTEGER,body TEXT,PRIMARY KEY(uid,id));'+
    'CREATE INDEX IF NOT EXISTS user_files ON files(uid,updated DESC);');
  const sql=q=>db.prepare(q);
  const admin=createAdmin({db,sql,base,env,production,secure,publicOrigin,local,mode,limit,checkOrigin,send,json,reject});
  const cookie=secure?"__Host-chip_sid":"chip_preview_sid";
  const credential=req=>req.headers.cookie?.split(/;\s*/).find(c=>c.startsWith(cookie+"="))?.slice(cookie.length+1)||"";
  function mode(req){
    if(!production)return local(req)?"local":"disabled";
    return secure&&["SMS_KEY_ID","SMS_KEY_SECRET","SMS_TEMPLATE","SMS_SIGN"].every(k=>!!env[k])?"sms":"disabled";
  }
  const member=req=>{
    if(!credential(req)||(!production&&!local(req))||production&&!secure)return null;
    return safeUser(sql("SELECT id,phone FROM users u JOIN sessions s ON s.uid=u.id WHERE s.hash=? AND s.expires>? AND u.disabled=0").get(digest(credential(req)),Date.now()));
  };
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
  },600000);sweep.unref();
  let working=0;
  async function passwordKey(password,salt){
    if(working>=4)reject(503,"服务繁忙，请稍后再试。");
    working++;
    try{return await derive(password,salt,32,{N:32768,r:8,p:2,maxmem:64*1024*1024})}
    finally{working--}
  }
  async function auth(req,res,op){
    const how=mode(req);
    if(req.method==="GET"&&!op){
      const user=member(req);
      if(user)sql("UPDATE sessions SET seen=? WHERE hash=? AND seen<?").run(Date.now(),digest(credential(req)),Date.now()-20000);
      return send(res,200,{user,mode:how});
    }
    if(req.method!=="POST")reject(405,"请求方式错误。");
    checkOrigin(req);
    if(production&&req.headers.origin!==publicOrigin)reject(403,"请从本站登录。");
    const data=await json(req,4096);
    if(op==="logout"){const user=member(req);if(user)admin.record("logout",user.id,req);issue(req,res,null);return send(res,200,{ok:true})}
    if(!["login","register","code","reset"].includes(op))reject(404,"没有此服务。");
    if(!secure&&how!=="local")reject(403,"此地址仅支持访客使用，请在本机或正式 HTTPS 网站登录。");
    if(how==="disabled"&&op!=="login")reject(503,"暂未开通短信验证，注册与找回密码暂不可用。");
    const {phone,password,code}=data||{};
    if(typeof phone!=="string"||!/^1[3-9]\d{9}$/.test(phone))reject(400,"请输入有效的 11 位大陆手机号。");
    const ip=production&&env.WORKBENCH_TRUST_PROXY==="1"?req.headers["x-real-ip"]||req.socket.remoteAddress:req.socket.remoteAddress;
    limit("auth"+ip,60,600000);
    if(op==="code"){
      if(how!=="sms")reject(403,"未开启短信服务。");
      limit("send"+phone,1,60000);limit("daily"+phone,6,86400000);limit("ip"+ip,12,3600000);
      limit("all",100,3600000);
      const value=String(randomInt(100000,1000000));
      try{await deliver(env,phone,value)}catch{reject(502,"验证码发送失败，请稍后再试。")}
      challenges.set(phone,{hash:digest(value),until:Date.now()+300000,attempts:0});
      return send(res,200,{ok:true});
    }
    limit("attempt"+phone,12,600000);
    if(typeof password!=="string"||password.length<8||password.length>128||!password.trim())reject(400,"密码长度为 8 至 128 个字符。");
    if(op==="reset"&&how!=="sms")reject(403,"找回密码需要短信服务。");
    if(op!=="login"&&how==="sms"){
      const entry=challenges.get(phone);
      if(!entry||entry.until<=Date.now()||++entry.attempts>5||typeof code!=="string"||digest(code)!==entry.hash)
        reject(400,"验证码错误或已失效，请重新获取。");
      challenges.delete(phone);
    }
    let row=sql("SELECT * FROM users WHERE phone=?").get(phone);
    const salt=op==="login"&&row?row.salt:token(16);
    const key=await passwordKey(password,salt);
    if(op==="login"){
      if(!row||!timingSafeEqual(key,row.hash)||!sql("SELECT 1 FROM users WHERE id=? AND salt=?").get(row.id,salt))
        {admin.record("failed",row?.id,req);reject(401,"手机号或密码错误。");}
    }else if(op==="register"){
      row={id:token(18),phone};
      if(!sql("INSERT OR IGNORE INTO users(id,phone,salt,hash,created) VALUES(?,?,?,?,?)").run(row.id,phone,salt,key,Date.now()).changes)
        reject(409,"该手机号已注册，请直接登录。");
    }else{
      if(!row)reject(404,"该手机号尚未注册。");
      sql("UPDATE users SET salt=?,hash=? WHERE id=?").run(salt,key,row.id);
      sql("DELETE FROM sessions WHERE uid=?").run(row.id);
    }
    if(sql("SELECT disabled FROM users WHERE id=?").get(row.id)?.disabled)reject(403,"该账号已被停用，请联系管理员。");
    issue(req,res,row.id);admin.record(op,row.id,req);send(res,200,{user:safeUser(row),mode:how});
  }
  const get=(uid,id)=>sql("SELECT revision,body FROM files WHERE uid=? AND id=?").get(uid,id);
  function bootstrap(req){
    const user=member(req),key=new URL(req.url,"http://localhost").searchParams.get("cloud");
    const file=user&&key&&idPattern.test(key)?get(user.id,key):null;
    return {user,doc:file?JSON.parse(file.body):null,revision:file?.revision||0};
  }
  async function files(req,res,id){
    const user=member(req);
    if(!user)reject(401,"请先登录后再访问账号项目。");
    const uid=user.id;
    if(id&&!idPattern.test(id))reject(400,"项目编号无效。");
    if(req.method==="GET"&&!id){
      return send(res,200,{owner:uid,items:sql("SELECT id,name,parts,wires,updated,revision FROM files WHERE uid=? ORDER BY updated DESC").all(uid)});
    }
    if(!id||!["DELETE","PUT"].includes(req.method))reject(405,"请求方式错误。");
    checkOrigin(req);
    if(production&&req.headers.origin!==publicOrigin)reject(403,"请从本站保存。");
    const data=await json(req,req.method==="DELETE"?2048:16*1024*1024);
    if(data?.owner!==uid||member(req)?.id!==uid)reject(403,"账号已切换，请导出备份后重新登录。");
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
  return {auth,files,bootstrap,member,admin:admin.handle,close(){clearInterval(sweep);db.close()}};
}

