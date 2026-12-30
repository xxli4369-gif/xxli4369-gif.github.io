import {mkdtemp} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import assert from "node:assert/strict";
import {createAccounts} from "../project-results/accounts.mjs";
const path=await mkdtemp(join(tmpdir(),"chip-account-test-"));
const publicOrigin="https://studio.example.test";
const env={WORKBENCH_DATA_DIR:path,SMS_SIGN:"test",SMS_TEMPLATE:"test",SMS_KEY_ID:"test",SMS_KEY_SECRET:"test",
  RESEND_API_KEY:"test-resend",MAIL_FROM:"Xinchuang <no-reply@example.test>",WORKBENCH_ADMIN_SECRET:"test-admin-secret-0123456789abcdef"};
let sms,email;
const options={publicOrigin,env,deliverSms:async(_,to,code)=>{sms={to,code}},
  deliverEmail:async(_,to,code)=>{email={to,code}},
  send:(res,status,data)=>Object.assign(res,{status,data}),json:req=>req.data,checkOrigin:()=>{}};
let service=createAccounts(options);
const number="19900000666",address="Creator@Example.com",pass="test-passphrase";
async function call(op,data={},cookie="",origin=publicOrigin){
 const res={setHeader(k,v){this.cookie=v}};
 const req={method:op?"POST":"GET",data,headers:{cookie,origin},socket:{remoteAddress:"127.0.0.1"}};
 await service.auth(req,res,op);
 return res;
}
async function restart(){service.close();service=createAccounts(options);}
try{
 assert.equal((await call()).data.mode,"sms+email");
 assert.deepEqual((await call()).data.providers,{sms:true,email:true});
 await assert.rejects(call("register",{identifier:"not-an-identity",name:"无身份",password:pass}),{status:400});

 // Phone registration requires a one-time SMS code in production.
 await call("code",{identifier:number,purpose:"register"});
 assert.equal(sms.to,number);assert.match(sms.code,/^\d{6}$/);
 await assert.rejects(call("code",{identifier:number,purpose:"register"}),{status:429});
 await assert.rejects(call("register",{identifier:number,name:"无验证码",password:pass}),{status:400});
 await assert.rejects(call("register",{identifier:number,name:"错误验证码",password:pass,code:"000000"}),{status:400});
 const response=await call("register",{identifier:"+86 "+number,name:"  小芯 创作者  ",password:pass,code:sms.code});
 assert.match(response.cookie,/HttpOnly.*Secure/);
 assert.equal(response.status,200);
 assert.equal(response.data.user.name,"小芯 创作者");
 assert.equal(response.data.user.phone,"199****0666");
 assert.equal(response.data.user.email,"");
 await assert.rejects(call("register",{identifier:number,name:"重复",password:pass,code:sms.code}),{status:400});
 const cookie=response.cookie.split(";")[0],who=response.data.user;
 const request={method:"PUT",data:{owner:who.id,revision:0,doc:{type:"create",version:1,name:"持久化测试",wires:[],parts:[],custom:[],drafts:[]}},headers:{cookie,origin:publicOrigin}};
 const id="file-number-001";
 const res={};await service.files(request,res,id);assert.equal(res.data.revision,1);
 await assert.rejects(service.files(request,{},id),{status:409});
 await assert.rejects(service.files({...request,data:{...request.data,owner:"another"}},{},id),{status:403});
 await restart();
 assert.equal((await call(null,{},cookie)).data.user.id,who.id);
 assert.equal((await call(null,{},cookie)).data.user.name,"小芯 创作者");
 assert.equal(service.bootstrap({...request,url:"/create?cloud="+id}).doc.name,"持久化测试");

 // Phone password reset, session invalidation, logout and legacy `phone` field.
 await call("code",{identifier:number,purpose:"reset"});
 const fresh=await call("reset",{identifier:number,password:pass+"2",code:sms.code});
 assert.equal((await call(null,{},cookie)).data.user,null);
 await assert.rejects(call("login",{identifier:number,password:pass}),{status:401});
 await assert.rejects(call("login",{identifier:number,password:pass+"2"},"","https://other.example.test"),{status:403});
 const next=fresh.cookie.split(";")[0];
 await call("logout",{},next);
 assert.equal((await call(null,{},next)).data.user,null);
 assert.equal((await call("login",{phone:number,password:pass+"2"})).status,200,"legacy phone field and password login still work");

 // Email registration, display-name editing, code login and email reset.
 await call("code",{identifier:address,purpose:"register"});
 assert.equal(email.to,"creator@example.com");
 await assert.rejects(call("register",{identifier:address,name:"邮件用户",password:pass,code:"111111"}),{status:400});
 const mailUser=await call("register",{identifier:address,name:"邮件用户",password:pass,code:email.code});
 assert.equal(mailUser.data.user.name,"邮件用户");
 assert.equal(mailUser.data.user.email,"c***@example.com");
 assert.equal(mailUser.data.user.phone,"");
 const mailCookie=mailUser.cookie.split(";")[0];
 assert.equal((await call("login",{identifier:"CREATOR@example.com",password:pass})).data.user.id,mailUser.data.user.id);
 await assert.rejects(call("login",{identifier:"邮件用户",password:pass}),{status:400},"display name is not a login identifier");
 const profile=await call("profile",{name:"  新 名字  "},mailCookie);
 assert.equal(profile.data.user.name,"新 名字");
 await assert.rejects(call("profile",{name:""},mailCookie),{status:400});
 await assert.rejects(call("profile",{name:"访客"},""),{status:401});

 await restart();
 email=null;await call("code",{identifier:address,purpose:"login"});
 const loginCode=email.code;
 await assert.rejects(call("code-login",{identifier:address,code:"000000"}),{status:400});
 // Wrong code consumed one attempt, but the challenge remains for the real code.
 await assert.rejects(call("code-login",{identifier:address,code:"000000"}),{status:400});
 const codeLogin=await call("code-login",{identifier:address,code:loginCode});
 assert.equal(codeLogin.status,200);assert.equal(codeLogin.data.user.name,"新 名字");
 await restart();
 email=null;await call("code",{identifier:address,purpose:"reset"});
 const resetCode=email.code;
 const reset=await call("reset",{identifier:address,password:"second-password",code:resetCode});
 assert.equal(reset.status,200);
 assert.equal((await call(null,{},mailCookie)).data.user,null);
 assert.equal((await call("login",{identifier:address,password:"second-password"})).status,200);

 // Provider capabilities, disabled registrations and existing-account password login.
 env.RESEND_API_KEY="";
 assert.equal((await call()).data.mode,"sms");
 assert.equal((await call()).data.providers.email,false);
 await assert.rejects(call("code",{identifier:"another@example.com",purpose:"register"}),{status:403});
 env.SMS_KEY_ID="";
 assert.equal((await call()).data.mode,"disabled");
 await assert.rejects(call("register",{identifier:"new@example.com",name:"新用户",password:pass,code:"123456"}),{status:503});
 assert.equal((await call("login",{identifier:number,password:pass+"2"})).status,200,"existing password login stays available when providers are off");
 assert.equal((await call("login",{identifier:address,password:"second-password"})).status,200);
 console.log("Simulated SMS + email codes, verified registration, masks, display name, profile, code login, reset, sessions and missing-provider checks passed.");

 // Local preview remains usable without external verification providers or a public origin.
 const localDir=await mkdtemp(join(tmpdir(),"chip-local-account-"));
 const local=createAccounts({...options,publicOrigin:null,env:{...env,WORKBENCH_DATA_DIR:localDir}});
 const localCall=(op,data={},cookie="")=>{const r={setHeader(k,v){this.cookie=v}};const q={method:op?"POST":"GET",data,headers:{cookie,origin:"",host:"127.0.0.1:8765"},socket:{remoteAddress:"127.0.0.1"}};return local.auth(q,r,op).then(()=>r)};
 try{
  assert.equal((await localCall()).data.mode,"local");
  const reg=await localCall("register",{identifier:"Local@Example.com",name:"本机 用户",password:"local-password"});
  assert.equal(reg.status,200);assert.equal(reg.data.user.name,"本机 用户");
  const ck=reg.cookie.split(";")[0];
  assert.equal((await localCall("profile",{name:"改名成功"},ck)).data.user.name,"改名成功");
  assert.equal((await localCall("register",{identifier:"139 0000 0000",name:"手机用户",password:"local-password"})).status,200);
  await assert.rejects(localCall("register",{identifier:"LOCAL@example.com",name:"重复",password:"local-password"}),{status:409});
 }finally{local.close()}
}finally{service.close()}
