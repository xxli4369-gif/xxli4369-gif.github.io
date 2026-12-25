import {mkdtemp} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import assert from "node:assert/strict";
import {createAccounts} from "../project-results/accounts.mjs";
const path=await mkdtemp(join(tmpdir(),"chip-account-test-"));
const publicOrigin="https://studio.example.test";
const env={WORKBENCH_DATA_DIR:path,SMS_SIGN:"test",SMS_TEMPLATE:"test",SMS_KEY_ID:"test",SMS_KEY_SECRET:"test"};
let sms;
const options={publicOrigin,env,deliver:async(_,phone,code)=>{sms={phone,code}},
 send:(res,status,data)=>Object.assign(res,{status,data}),json:req=>req.data,checkOrigin:()=>{}};
let service=createAccounts(options);
const number="19900000666",pass="test-passphrase";
async function call(op,data={},cookie="",origin=publicOrigin){
 const res={setHeader(k,v){this.cookie=v}};
 const req={method:op?"POST":"GET",data,headers:{cookie,origin},socket:{remoteAddress:"127.0.0.1"}};
 await service.auth(req,res,op);
 return res;
}
try{
 assert.equal((await call()).data.mode,"sms");
 const data={phone:number,password:pass};
 await assert.rejects(call("register",data),{status:400});
 await call("code",data);
 assert.equal(sms.phone,number);
 await assert.rejects(call("code",data),{status:429});
 await assert.rejects(call("register",{...data,code:"000000"}),{status:400});
 const response=await call("register",{...data,code:sms.code});
 assert.match(response.cookie,/HttpOnly.*Secure/);
 assert.equal(response.data.user.phone,"199****0666");
 await assert.rejects(call("register",{...data,code:sms.code}),{status:400});
 const cookie=response.cookie.split(";")[0],who=response.data.user;
 const request={method:"PUT",data:{owner:who.id,revision:0,doc:{type:"create",version:1,name:"持久化测试",wires:[],parts:[],custom:[],drafts:[]}},headers:{cookie,origin:publicOrigin}};
 const id="file-number-001";
 const res={};await service.files(request,res,id);assert.equal(res.data.revision,1);
 await assert.rejects(service.files(request,{},id),{status:409});
 await assert.rejects(service.files({...request,data:{...request.data,owner:"another"}},{},id),{status:403});
 service.close();service=createAccounts(options);
 assert.equal((await call(null,{},cookie)).data.user.id,who.id);
 assert.equal(service.bootstrap({...request,url:"/create?cloud="+id}).doc.name,"持久化测试");
 await call("code",data);
 const fresh=await call("reset",{...data,password:pass+"2",code:sms.code});
 assert.equal((await call(null,{},cookie)).data.user,null);
 await assert.rejects(call("login",data),{status:401});
 await assert.rejects(call("login",data,"","https://other.example.test"),{status:403});
 const next=fresh.cookie.split(";")[0];
 await call("logout",{},next);
 assert.equal((await call(null,{},next)).data.user,null);
 env.SMS_KEY_ID="";
 assert.equal((await call()).data.mode,"disabled");
 await assert.rejects(call("register",data),{status:503});
 console.log("Simulated SMS, single use, throttling, HTTPS session, conflict, restart, reset, logout and missing provider checks passed.");
}finally{service.close()}

