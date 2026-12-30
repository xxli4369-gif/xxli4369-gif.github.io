"use strict";
const $=s=>document.querySelector(s);
const make=(tag,txt="",cls="")=>{const el=document.createElement(tag);el.textContent=txt;el.className=cls;return el};
const time=t=>t?new Date(t).toLocaleString("zh-CN",{timeZone:"Asia/Shanghai",hour12:false}):"—";
const size=n=>n<1048576?(n/1024).toFixed(1)+" KB":(n/1048576).toFixed(2)+" MB";
const num=n=>Number(n||0).toLocaleString("zh-CN");
const labels={register:"注册并登录",login:"密码登录","login-code":"验证码登录",reset:"重设密码",profile:"修改显示名称",logout:"退出",failed:"登录失败","admin-login":"管理员登录","admin-logout":"管理员退出",disabled:"停用",enabled:"启用",revoke:"强制退出",reveal:"查阅联系方式","remove-file":"删除项目",export:"导出脱敏用户表","export-usage":"导出脱敏用量表"};
const callLabels={"assistant-chat":"小芯问答","vision-analyze":"图片识别"};
const modeLabels={local:"本机预览",sms:"短信验证码",email:"邮箱验证码","sms+email":"短信 + 邮箱验证码",disabled:"未开启验证"};
let view="users",page=1,epoch=0,timer,delay;
function lock(msg=""){
 ++epoch;$("#lock").hidden=false;$("#dashboard").hidden=$("#logout").hidden=true;$("#error").textContent=msg;
 $("tbody").replaceChildren();$("#search").value="";$("#stats").replaceChildren();$("form").reset();
}
function notice(message){
 $("#toast").hidden=false;$("#toast").textContent=message;clearTimeout(timer);timer=setTimeout(()=>$("#toast").hidden=true,3600);
}
async function api(path,body){
 const r=await fetch("/api/admin/"+path,{method:body?"POST":"GET",headers:body?{"Content-Type":"application/json"}:{},body:JSON.stringify(body),cache:"no-store"});
 const data=await r.json();
 if(!r.ok){if([401,403,503].includes(r.status))lock(r.status===401&&path!=="login"?"":data.error);throw Error(data.error)}
 return data;
}
function contact(r){return r.email||r.phone||"—"}
function headline(data){
 $("#dashboard").hidden=$("#logout").hidden=false;$("#lock").hidden=true;
 $("#stamp").textContent=time(data.now)+" 更新";
 const stats=$("#stats");stats.replaceChildren();
 for(const [name,total,caption] of [
  ["注册用户",num(data.users),"今日新增 "+data.newToday],
  ["今日登录人数",num(data.people),"共登录 "+data.visits+" 次"],
  ["近 5 分钟活跃",num(data.active),"有效登录账号 "+data.signed],
  ["API 调用",num(data.apiCalls),"今日 "+data.apiToday+" 次 · 异常 "+data.apiErrors+" 次"],
  ["Token 消耗",num(data.apiTokens),"今日 "+num(data.apiTokensToday)+" · 输入/输出 "+num(data.apiInputTokens)+"/"+num(data.apiOutputTokens)],
  ["账号项目",num(data.projects),"今日更新 "+data.updated],
  ["项目占用空间",size(data.storage),"已停用账号 "+data.disabled]
 ]){
  const card=make("article");card.append(make("h2",name),make("strong",total),make("small",caption));stats.append(card);
 }
 const chart=$(".chart"),peak=Math.max(1,...data.trends.flatMap(t=>[t.logins,t.registrations]));
 chart.replaceChildren();
 for(const t of data.trends){
  const column=make("span"),day=new Date(t.d+28800000).toISOString().slice(5,10).replace("-","/");
  column.title=day+"　登录 "+t.logins+" 次，新增 "+t.registrations+" 人";
  for(const n of [t.logins,t.registrations]){const bar=make("i");bar.style.height=(n?Math.max(2,n/peak*92):0)+"%";column.append(bar)}
  column.append(make("b",day));chart.append(column);
 }
 const indicators=$("dl");indicators.replaceChildren();
 const channels=[data.providers?.sms?"短信":null,data.providers?.email?"邮箱":null].filter(Boolean).join(" / ")||"未配置";
 for(const [k,v] of [["账号验证",modeLabels[data.mode]||data.mode],["验证码通道",channels],["DeepSeek",data.assistant?"已配置":"未配置"],["临时分享",data.shares+" 个"],["数据库","SQLite"],["服务运行",Math.floor(data.up/3600)+" 小时 "+Math.floor(data.up/60)%60+" 分钟"]])indicators.append(make("dt",k),make("dd",v));
}
function button(row,text,action,cell){
 const b=make("button",text,action==="disabled"?"danger":"");
 b.onclick=async()=>{
  if(action==="history"){switchView("events",row.id);return}
  if(!confirm((action==="reveal"?"查看完整联系方式？此操作会写入操作日志。":"确认对 "+(row.display_name||contact(row))+"（"+contact(row)+"）执行「"+text+"」？")))return;
  b.disabled=true;
  try{
   const result=await api("user",{id:row.id,action});
   if(action==="reveal"){
    const span=cell.querySelector("span"),original=contact(row);
    span.textContent=row.email?result.email:result.phone;span.title="完整联系方式";
    setTimeout(()=>{span.textContent=original;span.title="";b.disabled=false},12000);
    return;
   }
   notice("操作已完成");await refresh();
  }catch(e){notice(e.message);b.disabled=false}
 };
 cell.append(b);
}
function userBlock(r,withId=true){
 const td=make("td");
 td.append(make("span",r.display_name||"未登录访客"));
 if(withId&&r.id)td.append(make("small",r.id));
 return td;
}
function contactCell(tr,r){
 const td=make("td");td.append(make("span",contact(r)));
 if(view==="users"&&r.id)button(r,"查看","reveal",td);
 tr.append(td);return td;
}
async function rows(){
 const seq=++epoch;
 const data=await api("list",{view,search:$("#search").value.trim(),status:$("#state").value,page});
 if(seq!==epoch)return;
 if(!data.items.length&&data.total&&page>1){page--;return rows()}
 const fields={
  users:["用户 / ID","联系方式","注册时间","最近登录 / 最近活跃","API 调用 / Token","项目数","状态","操作"],
  usage:["时间","账号","调用类型 / 入口","模型","状态","输入 Token","输出 Token","总 Token","耗时"],
  files:["所属账号","联系方式","项目名称","器件","导线","空间","更新时间"],
  events:["时间","事件","相关账号 / ID","联系方式","设备"]
 }[view];
 const header=make("tr");header.append(...fields.map(f=>make("th",f)));$("thead").replaceChildren(header);const body=$("tbody");body.replaceChildren();
 for(const r of data.items){
  const tr=make("tr"),append=(text,cls)=>{const td=make("td",text,cls);tr.append(td);return td};
  if(view==="users"){
   tr.append(userBlock(r));
   contactCell(tr,r);
   append(time(r.created));const recent=append(time(r.lastLogin));recent.append(make("small",r.logins+" 次"));
   const apiCell=append(num(r.apiCalls));apiCell.append(make("small",num(r.apiTokens)+" tokens"));
   append(r.files);
   append(r.disabled?"已停用":r.seen>=Date.now()-300000?"活跃":r.sessions?"已登录":"离线",r.disabled?"bad":r.sessions?"good":"");
   const tools=append("");button(r,"日志","history",tools);
   if(r.sessions)button(r,"强制退出","revoke",tools);
   button(r,r.disabled?"启用":"停用",r.disabled?"enabled":"disabled",tools);
  }else if(view==="usage"){
   append(time(r.at));tr.append(userBlock({display_name:r.display_name||"未登录访客",id:r.uid},true));
   const action=append(callLabels[r.kind]||r.kind);action.append(make("small",r.endpoint));
   append(r.model||"—");append(r.status==="ok"?"成功":"失败",r.status==="ok"?"good":"bad");append(num(r.input_tokens));append(num(r.output_tokens));append(num(r.total_tokens));append(num(r.duration_ms)+" ms");
  }else if(view==="files"){
   tr.append(userBlock({id:r.id,display_name:r.display_name},true));contactCell(tr,r);append(r.name);append(r.parts);append(r.wires);append(size(r.size));append(time(r.updated));
  }else{
   append(time(r.at));append(labels[r.action]||r.action);tr.append(userBlock({id:r.id,display_name:r.display_name},true));contactCell(tr,r);append(r.device);
  }
  body.append(tr);
 }
 if(!data.items.length){const tr=make("tr"),cell=make("td","暂无记录");cell.colSpan=fields.length;tr.append(cell);body.append(tr)}
 const pages=Math.max(1,Math.ceil(data.total/20));$("#prev").disabled=page===1;$("#next").disabled=page>=pages;
 $("#total").textContent="共 "+data.total+" 条";$("#number").textContent=page+" / "+pages;
}
function switchView(tab,term=""){
 view=tab;page=1;$("#search").value=term;
 $("#search").placeholder=view==="usage"?"名称、手机号、邮箱、模型、类型或用户 ID":view==="files"?"手机号、邮箱、名称或项目名":"名称、手机号、邮箱或用户 ID";
 const state=$("#state");state.hidden=view==="files";
 const options=view==="users"?{active:"近 5 分钟活跃",enabled:"正常",disabled:"已停用"}:view==="usage"?{ok:"调用成功",error:"上游失败"}:labels;
 state.replaceChildren(new Option("全部",""),...Object.entries(options).map(([key,v])=>new Option(v,key)));
 for(const b of document.querySelectorAll("[data-tab]"))b.classList.toggle("active",b.dataset.tab===view);
 $("#export").hidden=view!=="users";$("#export-usage").hidden=view!=="usage";
 if(!$("#dashboard").hidden)rows().catch(e=>notice(e.message));
}
async function refresh(){
 try{headline(await api("overview"));await rows()}
 catch(e){if(!$("#dashboard").hidden)notice(e.message);else if($("#lock").hidden)lock("服务不可用。")}
}
$("form").onsubmit=async e=>{
 e.preventDefault();const field=$("form input"),submit=$("form button");submit.disabled=true;
 try{await api("login",{key:field.value});field.value="";await refresh()}catch(e){$("#error").textContent=e.message}
 finally{submit.disabled=false}
};
$("#logout").onclick=async()=>{try{await api("logout",{});lock()}catch(e){notice(e.message)}};
function downloadCsv(name,lines){
 const a=make("a");a.href=URL.createObjectURL(new Blob(["\ufeff"+lines.map(r=>r.map(x=>'"'+String(x).replace(/^[=+@-]/,"'$&").replaceAll('"','""')+'"').join(",")).join("\r\n")],{type:"text/csv"}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
$("#export").onclick=async()=>{
 try{
  const data=await api("export",{}),lines=[["用户ID","显示名称","手机号","邮箱","注册时间","状态","项目数","API调用","Token"],...data.map(r=>[r.id,r.display_name,r.phone,r.email,time(r.created),r.disabled?"停用":"正常",r.files,r.apiCalls,r.apiTokens])];
  downloadCsv("用户统计.csv",lines);
 }catch(e){notice(e.message)}
};
$("#export-usage").onclick=async()=>{
 try{
  const data=await api("usage-export",{}),lines=[["时间","用户ID","显示名称","手机号","邮箱","调用类型","入口","模型","状态","输入Token","输出Token","总Token","缓存Token","耗时ms","错误"],...data.map(r=>[time(r.at),r.uid,r.display_name,r.phone,r.email,r.kind,r.endpoint,r.model,r.status,r.input_tokens,r.output_tokens,r.total_tokens,r.cached_tokens,r.duration_ms,r.error])];
  downloadCsv("API调用与Token用量.csv",lines);
 }catch(e){notice(e.message)}
};
for(const b of document.querySelectorAll("[data-tab]"))b.onclick=()=>switchView(b.dataset.tab);
$("#search").oninput=$("#state").onchange=()=>{clearTimeout(delay);delay=setTimeout(()=>{page=1;rows().catch(e=>notice(e.message))},260)};
$("#refresh").onclick=refresh;
$("#prev").onclick=()=>{page--;rows().catch(e=>notice(e.message))};
$("#next").onclick=()=>{page++;rows().catch(e=>notice(e.message))};
addEventListener("pageshow",e=>{if(e.persisted){lock();refresh()}});
switchView("users");refresh();
setInterval(()=>{if(!document.hidden&&!$("#dashboard").hidden)refresh()},60000);
