"use strict";
const $=selector=>document.querySelector(selector);
const all=selector=>document.querySelectorAll(selector);
const vault=window.studioVault;
const icons={
 lab:"M9 3h6m-5 0v7L4 19q-1 2 2 2h12q3 0 2-2l-6-9V3M8 14h8M10 17h1",
 book:"M12 6C9 4 6 4 2 5v14q5-1 10 1 5-2 10-1V5q-6-1-10 1v14",
 user:"M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21a8 7 0 0 1 16 0",
 help:"M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3c-1 .4-1 1-1 2m0 3h.01",
 plus:"M12 4v16M4 12h16",arrow:"M4 12h16m-6-6 6 6-6 6",close:"m6 6 12 12M18 6 6 18",
 folder:"M2.5 17.5V6.2A2.2 2.2 0 0 1 4.7 4H9l2.4 2.7h7.9a2.2 2.2 0 0 1 2.2 2.2v8.6a2.5 2.5 0 0 1-2.5 2.5H5a2.5 2.5 0 0 1-2.5-2.5ZM3 10h18",
 grid:"M5 3h4a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM15 3h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1ZM4 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1ZM15 14h5a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1Z",
 cpu:"M5 5h14v14H5zM9 9h6v6H9zM8 2v3m4-3v3m4-3v3M8 19v3m4-3v3m4-3v3M2 8h3m-3 4h3m-3 4h3m14-8h3m-3 4h3m-3 4h3",
 import:"M4 14v5h16v-5M12 3v12m-5-5 5 5 5-5",
 search:"M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0m-2 6 6 6"
};
function icon(name){
 const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");
 for(const [k,v] of Object.entries({viewBox:"0 0 24 24",fill:"none",stroke:"currentColor","stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":"true"}))svg.setAttribute(k,v);
 path.setAttribute("d",icons[name]);svg.append(path);return svg;
}
function el(tag,text,cls){
 const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;
}
function action(text,handler,cls){
 const btn=el("button",text,cls);
 btn.onclick=async()=>{btn.disabled=true;try{await handler()}catch(e){notify(e.message)}finally{btn.disabled=false}};
 return btn;
}
function pic(key){
 const img=el("img");img.alt="";img.loading="lazy";img.src="/parts/"+encodeURIComponent(key)+".webp";return img;
}
let toastTimer;
function notify(message){
 $("#toast").textContent=message;$("#toast").hidden=false;
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>$("#toast").hidden=true,4200);
}
const route=location.pathname.replace(/\/+$/,"").split("/").pop();
const page=!route||route==="index.html"?"home":route.replace(/\.html$/,"");
if(location.hash==="#examples"&&page==="home")location.replace("/explore");
$("#"+page).hidden=false;
if(page==="login")document.body.classList.add("embedded-login");
else if(page!=="home")document.title=$("#"+page+" h1").textContent+" · 芯创工坊";
for(const n of all("[data-icon]"))n.prepend(icon(n.dataset.icon));
for(const btn of all("[data-close]"))btn.onclick=()=>btn.closest("dialog").close();
for(const d of all("dialog"))d.onclick=e=>{
 if(e.target!==d)return;
 const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();
};
for(const btn of all("[data-guide],[data-privacy]"))btn.onclick=()=>{
 const guide=btn.hasAttribute("data-guide");
 $("#guide").hidden=!guide;$("#privacy").hidden=guide;$("#info-title").textContent=guide?"使用指南":"隐私与数据";$("#info").showModal();
};
const dialog=$("#auth"),form=$("#signin"),login=$("[data-login]"),otp=$("#send-code");
let account=null,mode="disabled",providers={sms:false,email:false},op="login",space="account",cooldown=0,cooldownTimer;
function identifierType(value){
 const text=String(value||"").trim();
 return text.includes("@")||/[^\d\s()+\-]/.test(text)?"email":"phone";
}
function codeChannels(){
 return mode!=="local"&&mode!=="disabled"&&(providers.sms||providers.email);
}
function updateUser(result){
 account=result.user;mode=result.mode||mode;providers=result.providers||providers;space="account";
 login.textContent=account?account.name:"登录 / 注册";login.prepend(icon("user"));
 if(account){
  $("#signed-note").textContent="当前账号："+account.name+" · "+account.contact+" · 新项目会自动保存至此账号。";
  $("#display-name").value=account.name;
 }
 if(Academy.pages){
   $("[data-save-guide]").textContent="在工作台点击「项目 → 导出项目」下载 JSON。下次从首页「导入项目」继续编辑。普通工作台支持刷新恢复，关闭标签页前请导出。";
   $("[data-account-notice]").textContent="当前预览站无需登录。个人中心展示本机学习进度，多台设备之间请用文件交接项目。";
   $("[data-storage-notice]").textContent="公开预览版没有账号存储。普通工作台在当前标签页暂存最近 3 个编辑页的接线、程序和项目内容，刷新可恢复。在「项目」中取消勾选可清除当前页草稿。课程练习请按教学提示保存记录。跨设备或关闭页面前，请导出项目文件。";
   login.textContent="个人中心";login.prepend(icon("user"));$(".edition").hidden=false;
 }
 if(page==="projects")showProjects();
 window.dispatchEvent(new Event("account-update"));
 if(page==="login"&&account)parent.postMessage({type:"studio-auth",user:account},location.origin);
}
const ready=(Academy.pages?Promise.resolve({user:null}):vault.request("/api/account")).then(updateUser).catch(()=>{
 notify("账号服务暂时不可用，可先试用工作台。");if(page==="projects")showProjects();
});
function authMode(next){
 op=next;
 const isLogin=op==="login",isCode=op==="login-code",isReset=op==="reset",isRegister=op==="register";
 const hasCode=codeChannels(),verify=(isRegister||isReset||isCode)&&mode!=="local"&&mode!=="disabled";
 form.hidden=!!account;$(".signed").hidden=!account;
 $("#auth-title").textContent=account?"我的账号":isLogin?"登录芯创工坊":isCode?"验证码登录":isReset?"重设密码":"注册芯创工坊";
 $("#auth-note").textContent=account?account.name+" · "+account.contact+" · 新项目自动保存至此账号。":isLogin?"使用手机号或邮箱和密码登录，登录后可保存作品并在其他设备继续创作。":isCode?"向已注册的手机号或邮箱发送一次性验证码，验证后登录。":isReset?"验证手机号或邮箱后设置新密码。":"使用手机号或邮箱创建账号，并设置一个用于展示的名字。显示名称不能用于登录。";
 $("#name-label").hidden=!isRegister;form.elements.name.disabled=!isRegister;form.elements.name.required=isRegister;
 $("#verify").hidden=!verify;form.elements.code.required=verify;form.elements.code.disabled=!verify;
 if(!verify)form.elements.code.value="";
 $("#verify-label").textContent=identifierType(form.elements.identifier.value)==="email"?"邮箱验证码":"短信验证码";
 $("#pass-wrap").hidden=isCode;form.elements.password.disabled=isCode;form.elements.password.required=!isCode;
 $("#forgot-password").hidden=!isLogin||!hasCode;
 $("#code-login").hidden=!(isLogin||isCode)||!hasCode;
 $("#code-login").textContent=isCode?"使用密码登录":"验证码登录";
 $("#pass-label").textContent=isLogin?"密码":isReset?"新密码":"设置密码";
 form.elements.password.placeholder=isLogin?"请输入密码":"至少 8 个字符";
 form.elements.password.autocomplete=isLogin?"current-password":"new-password";
 $("#switch-auth").textContent=isLogin||isCode?"没有账号？立即注册":"已有账号？返回登录";
 $(".error").textContent="";$(".submit").textContent=isLogin?"登录":isCode?"验证码登录":isReset?"重设并登录":"注册并登录";
 const open=[providers.email?"邮箱":null,providers.sms?"手机":null].filter(Boolean).join(" / ");
 $("#mode-note").textContent=mode==="local"?"本机预览使用独立账号库，手机号或邮箱仅作为登录名，不发送验证码。":mode==="disabled"?"公开注册尚未开启。登录需通过本机或正式 HTTPS 地址访问。":"已开启 "+open+" 验证码；验证码 5 分钟内有效，请勿向他人提供。";
}
async function openAuth(){
 await ready;
 if(Academy.pages){if(page==="login")parent.postMessage({type:"studio-cancel"},location.origin);else location.href="/profile";return}
 form.reset();authMode("login");if(!dialog.open)dialog.showModal();if(!account)form.elements.identifier.focus();
}
login.onclick=openAuth;
if(page==="projects"){
 const params=new URLSearchParams(location.search);
 if(params.has("login"))openAuth();
 if(params.has("missing"))notify("项目不存在、格式错误或当前账号没有访问权限。");
 if(params.has("login")||params.has("missing"))history.replaceState(null,"","/projects");
}
$("#switch-auth").onclick=()=>authMode(["login","login-code"].includes(op)?"register":"login");
$("#code-login").onclick=()=>authMode(op==="login-code"?"login":"login-code");
$("#forgot-password").onclick=()=>authMode("reset");
dialog.onclose=()=>{form.reset();if(page==="login"&&!account)parent.postMessage({type:"studio-cancel"},location.origin);};
if(page==="login")ready.then(()=>{if(!account)openAuth()});
form.elements.identifier.addEventListener("input",()=>{
 $("#verify-label").textContent=identifierType(form.elements.identifier.value)==="email"?"邮箱验证码":"短信验证码";
});
otp.onclick=async()=>{
 const identifier=form.elements.identifier;
 if(!identifier.reportValidity()||Date.now()<cooldown)return;
 otp.disabled=true;
 const type=identifierType(identifier.value),purpose=op==="register"?"register":op==="reset"?"reset":"login";
 try{
  await vault.request("/api/account/code","POST",{identifier:identifier.value,purpose});
  cooldown=Date.now()+60000;
  $(".error").textContent="已向该"+(type==="email"?"邮箱":"手机号")+"发送验证码，5 分钟内有效。";
  otp.textContent="60 秒";
  clearInterval(cooldownTimer);
  cooldownTimer=setInterval(()=>{
   const remaining=Math.ceil((cooldown-Date.now())/1000);
   if(remaining<=0){clearInterval(cooldownTimer);otp.disabled=false;otp.textContent="重新获取"}
   else otp.textContent=remaining+" 秒";
  },500);
 }catch(e){$(".error").textContent=e.message;otp.disabled=false}
};
form.onsubmit=async event=>{
 event.preventDefault();const submit=$(".submit");if(submit.disabled)return;
 submit.disabled=true;$(".error").textContent="";
 try{
  const result=await vault.request("/api/account/"+op,"POST",Object.fromEntries(new FormData(form)));
  dialog.close();updateUser(result);vault.announce(result.user.id);notify(op==="register"?"注册成功，已登录并自动保存新项目。":"已登录，新项目将自动保存到账号。");
 }catch(e){$(".error").textContent=e.message}finally{submit.disabled=false}
};
$("#profile-form").onsubmit=async event=>{
 event.preventDefault();const submit=event.currentTarget.querySelector("button"),error=$("#profile-error");
 submit.disabled=true;error.textContent="";
 try{
  const result=await vault.request("/api/account/profile","POST",{name:$("#display-name").value});
  updateUser(result);notify("显示名称已保存。");
 }catch(e){error.textContent=e.message}finally{submit.disabled=false}
};
$("#logout").onclick=async()=>{
 try{await vault.request("/api/account/logout","POST",{});dialog.close();updateUser({mode,user:null});vault.announce(null);notify("已退出登录。")}
 catch(e){$("#mode-note").textContent=e.message}
};
for(const trigger of all("[data-import]"))trigger.onclick=async()=>{await ready;if(!account&&!Academy.pages)return openAuth();$("#import").click()};
$("#import").onchange=async event=>{
 const input=event.target,file=input.files[0];input.value="";
 if(!file)return;
 try{
  await ready;
  if(file.size>32*1024*1024)throw Error("文件过大，请选择 32 MB 以内的项目文件。");
  const doc=JSON.parse(await file.text());
  if(doc?.version!==1||!doc.name||!Array.isArray(doc.wires)||!Array.isArray(doc.parts)||!Array.isArray(doc.drafts)||!Array.isArray(doc.custom))throw Error();
  if(Academy.pages)return Academy.handoff(doc);
  const id=vault.key();
  if(!account)return openAuth();
  await vault.write(account.id,id,0,doc);
  location.href="/create?cloud="+id;
 }catch(e){notify(e.name==="Error"&&e.message||"无法导入，请检查项目文件和可用空间。")}
};
function empty(area,message,label,to){
 const n=el("div","","empty");n.append(el("p",message));
 if(typeof to==="function")n.append(action(label,to,"primary"));
 else if(to){const a=el("a",label,"primary");a.href=to;n.append(a)}
 area.append(n);
}
let epoch=0;
async function showProjects(){
 const request=++epoch,list=$(".project-list"),cloud=space==="account";
 list.replaceChildren();
 $("#projects input").oninput=null;
 $("#projects .filterbar").hidden=$("#projects .actions").hidden=!account;
 if(Academy.pages){
   $("#projects .actions").hidden=false;
   $("#access").textContent="文件模式 · 此预览站没有账号服务。在工作台选择「项目 → 导出项目」，下次导入 JSON 即可继续。";
   return empty(list,"项目由你保管，本站不会把代码上传到公共仓库。","从此设备打开项目",()=>$("#import").click());
 }
 if(!account){
   $("#projects input").value="";
   $("#access").textContent="登录后可查看和管理你的作品。";
   return empty(list,"还未登录，请先登录或注册。","登录 / 注册",openAuth);
 }
 const canMigrate=vault.canMigrate(account.id);
 $("[data-space=local]").hidden=!canMigrate;
 if(!cloud&&(!canMigrate||!vault.claim(account.id))){
   space="account";return showProjects();
 }
 $("#access").textContent=cloud?(account?"已登录 "+account.name+"（"+account.contact+"），这里的项目可以跨设备打开。":"登录后查看与此账号关联的项目。"):"仅保存在当前浏览器中。清理浏览器数据前请先导出备份。";
 for(const b of all("[data-space]")){
  b.classList.toggle("active",b.dataset.space===space);
  b.onclick=()=>{space=b.dataset.space;$("#projects input").value="";showProjects()};
 }
 
 try{
  const owner=account?.id;
  const files=cloud?await vault.list(owner):vault.localList(owner);
  if(request!==epoch)return;
  const filter=()=>{
   const q=$("#projects input").value.trim().toLowerCase();
   list.replaceChildren();
   for(const f of files.filter(f=>String(f.name).toLowerCase().includes(q))){
    const row=el("div","","project-row"),mark=el("span","","glyph"),link=el("a");
    mark.append(icon("folder"));if(cloud)link.href="/create?cloud="+encodeURIComponent(f.id);
    link.append(el("strong",f.name),el("small",f.parts+" 个器件 · "+f.wires+" 条导线　"+new Date(f.updated).toLocaleString("zh-CN",{dateStyle:"medium",timeStyle:"short"})));
    row.append(mark,link);
    if(cloud)row.append(action("进入演示",()=>{location.href=link.href+"&stage=auto";},"open-demo"));
    if(!cloud&&account)row.append(action("复制到账号",async()=>{
     const doc=JSON.parse(localStorage.getItem(vault.prefix+f.id));
     await vault.write(owner,vault.key(),0,doc);space="account";notify("已复制，本机原文件保留。");await showProjects();
    }));
    row.append(action("删除",async()=>{
     if(!confirm("确定删除"+(cloud?"账号":"本机")+"项目「"+f.name+"」？此操作无法撤销。"))return;
     if(cloud)await vault.remove(owner,f.id,f.revision);else localStorage.removeItem(vault.prefix+f.id);
     await showProjects();
    },"remove"));list.append(row);
   }
   if(!list.childElementCount)empty(list,q?"没有找到匹配的项目。":"这里还没有保存的项目。","开始创作","/create");
  };
  $("#projects input").oninput=filter;filter();
 }catch(e){if(request===epoch)empty(list,e.message,"重新加载",showProjects)}
}
if(page==="explore"){
 const examples=[
 ["桌面气象站","温湿度 · OLED","/weather","dht11","oled","传感器"],
 ["电机与齿轮试验台","电池放电 · 扭矩与堵转","/create?example=dyno&stage=world","aa4","tt","运动控制"],
 ["双轴平衡载物台","刚体物理 · 小球位置反馈","/create?example=balance&stage=world","servo","tt","运动控制"],
 ["智能工作间","自由搭建 · 感应门、照明与通风","/create?example=room&stage=world","pir","servo","传感器"],
 ["智能小车","红外遥控 · 双电机","/car","ir-remote","car-chassis","运动控制"],
 ["小车定向巡航","编辑航点 · 场景遥控","/car?stage=rover","esp","car-chassis","运动控制"],
 ["四旋翼试飞","气动力 · 电池与四路升力","/create?example=quad&stage=world","esp","pot10k","运动控制"],
 ["机械臂演示","双关节 · 轨迹跟踪","/create?example=pca9685&stage=arm","pca9685","servo","运动控制"],
 ["水位调节","水泵 · 实时反馈","/create?example=relay&stage=tank","water","pump","传感器"],
 ["蓝牙舵机","HM-10 · 遥控角度","/create?example=ble","esp","servo","无线通信"],
 ["感应夜灯","人体感应 · LED","/create?in=pir&out=white-led","pir","white-led","传感器"],
 ["无线调光灯","Wi-Fi · 手机调光","/create?example=wifi","esp","redled","无线通信"],
 ["变调蜂鸣器","旋钮调音 · 蜂鸣器","/create?in=pot10k&out=ps1240","pot10k","ps1240","基础实验"],
 ["光控风扇电机","光敏电阻 · 电机驱动","/create?in=ldr&out=tt","ldr","tt","传感器"],
 ["信号实验","函数发生器 · 喇叭","/signals","generator","speaker8","基础实验"],
 ["定时闪灯","循环定时 · LED","/create?in=clock&out=redled","esp","redled","基础实验"],
 ["按键开关","轻触按键 · 舵机","/create?in=button6&out=servo","button6","servo","基础实验"],
 ["卫星定位","GPS · OLED 经纬度","/create?example=gps","gps","oled","无线通信"],
 ["无线传信","LoRa · 双串口透传","/create?example=lora","lora","lora","无线通信"],
 ["双舵机联动","PCA9685 · 旋钮调角","/create?example=pca9685","pca9685","servo","运动控制"],
 ["无线电机","Wi-Fi · 调速驱动","/create?in=wifi&out=tt","esp","tt","运动控制"],
 ["蓝牙显示屏","BLE · OLED 数值回显","/create?in=ble&out=oled","esp","oled","无线通信"],
 ["OLED 笑脸","ESP32 · 屏幕绘图","/create?example=smile","esp","oled","基础实验"],
 ["测距与步进电机","VL53L0X · OLED 距离曲线","/create?example=ranging","vl53l0x","nema17","运动控制"],
 ["步进电机","A4988 · 周期换向","/create?example=stepper","esp","nema17","运动控制"]];
 let category="全部";
 const area=$(".examples"),search=$("#explore input");
 function display(){
  area.replaceChildren();
  for(const [name,description,url,a,b,group] of examples){
   if(category!=="全部"&&group!==category||![name,description,a,b].join(" ").toLowerCase().includes(search.value.trim().toLowerCase()))continue;
   const card=el("a","","example"),pics=el("div","","pictures"),title=el("strong",name);
   card.href=url;pics.append(pic(a),pic(b));title.append(icon("arrow"));card.append(pics,title,el("small",description));area.append(card);
  }
  if(!area.childElementCount)empty(area,"没有找到匹配的项目，请换个关键词。");
 }
 for(const name of ["全部","基础实验","传感器","运动控制","无线通信"]){
  const btn=el("button",name);btn.classList.toggle("active",name===category);
  btn.onclick=()=>{category=name;for(const b of all("[data-categories] button"))b.classList.toggle("active",b===btn);display()};
  $("[data-categories]").append(btn);
 }
 search.oninput=display;display();
}
if(page==="library"){
 const area=$(".components"),search=$("#library input"),group=$("#library select"),more=$(".more");
 search.value=(new URLSearchParams(location.search).get("q")||"").slice(0,120);
 vault.request("/catalog.json").then(data=>{
  group.add(new Option("全部主控","@boards"));
  for(const status of ["参数参与计算","供电检查","资料参考","待核实"])group.add(new Option(status,"#"+status));
  for(const name of new Set(data.map(d=>d[2].split(" · ")[0])))group.add(new Option(name,name));
  let matches=[],at=0;
  function append(){
   const end=Math.min(at+40,matches.length);
   for(;at<end;at++){
    const [key,name,cat,photo,pins]=matches[at],n=el("a","","component"),image=el("div","","pictures");
    const variants=matches[at][8];n.href=variants?"/create?library="+encodeURIComponent(name):"/create?part="+encodeURIComponent(key);
    if(photo===2){
      const drawing=el("img");drawing.loading="lazy";drawing.src="/diagrams/"+key+".svg";drawing.alt="";image.append(drawing);
    }else image.append(photo?pic(key):icon("cpu"));
    n.append(image,el("strong",name),el("small",cat+(pins?" · "+pins+" 个引脚":"")+(photo===2?(pins?" · 示意图":variants?" · 可选 "+variants+" 种封装":" · 引脚待核对"):photo?"":" · 引脚卡")));
    if(matches[at][9])n.append(el("small",matches[at][9]+(matches[at][10]?" · "+matches[at][10]:""),"spec-grade"));area.append(n);
   }
   more.hidden=at>=matches.length;
  }
  function refresh(){
   area.replaceChildren();at=0;const term=search.value.trim().toLowerCase();
   const clean=s=>s.toLowerCase().replace(/[^\p{L}\p{N}+]/gu,""),parts=term.split(/\s+/).map(clean);
   matches=data.filter(d=>(!group.value||(group.value==="@boards"?d[7]:group.value.startsWith("#")?d[9]===group.value.slice(1):d[2].split(" · ")[0]===group.value))&&parts.every(t=>clean([d[0],d[1],d[2],d[5],d[10],d[1].replace("Raspberry Pi","树莓派")].join(" ")).includes(t)));
   if(term||group.value){const q=clean(term),rank=d=>q&&(clean(d[1])===q||d[0]===q)?0:(d[4]?0:4)+(clean(d[1]).startsWith(q)?1:2)+(d[3]===1?0:.5);matches.sort((a,b)=>rank(a)-rank(b))}
   $(".count").textContent="找到 "+matches.length+" 个器件";append();
   if(!matches.length)empty(area,"请尝试其他型号或分类。");
  }
  group.onchange=search.oninput=refresh;more.onclick=append;refresh();
 }).catch(()=>{more.hidden=true;empty(area,"器件库加载失败，请刷新重试。")});
}
if(page!=="login"){
 vault.watch(()=>account?.id,()=>{account=null;$(".project-list").replaceChildren();location.reload()});
 addEventListener("pageshow",event=>{if(event.persisted)location.reload()});
}
