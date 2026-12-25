const root = document.getElementById("studio-workbench");
const find = (selector) => root.querySelector(selector);
const status = find("[data-monitor-connection]");
const details = find("[data-share-details]");
const start = find("[data-share-start]");
const stop = find("[data-share-stop]");
const source = find("[data-share-source]");
const link = find("[data-share-link]");
const url = find("[data-share-url]");
const qr = find("[data-share-qr]");
const upload = find("[data-share-upload]");
const endpoint = find("[data-share-endpoint]");
const writeToken = find("[data-share-token]");
let project = null;
let currentSnapshot = null;
let sending = false;
let sent = "";
let access = null;
const grantButton = find("[data-grant]");
function displayAccess(next) {
  if (access && !next) root.dispatchEvent(new Event("simulation-revoke"));
  access = next;
  grantButton.setAttribute("aria-pressed",String(Boolean(access)));
  grantButton.textContent = access ? "撤销遥控权限" : "授权遥控仿真";
  find("[data-url-label]").textContent = access ? "遥控链接 · 仅发给可信的人" : "只读查看链接";
  link.textContent = access ? "打开遥控页" : "打开成果页";
  if (project) {
    url.value = link.href = access?.url || project.viewUrl;
    qr.src = access?.qr || path(project)+"/qr";
    qr.alt = access ? "手机扫码遥控仿真" : "手机扫码只读查看";
    const local = ["localhost","127.0.0.1","[::1]"].includes(new URL(project.viewUrl).hostname);
    let hint = find("[data-share-local]");
    if (!hint) {
      hint = document.createElement("p");
      hint.dataset.shareLocal = "";
      hint.textContent = "此链接仅能在当前电脑打开。手机访问需要连接可信 Wi-Fi，并使用 -ShareLan 启动工作台后重新分享。";
      details.prepend(hint);
    }
    hint.hidden = !local;
    qr.hidden = local;
  }
  updateSharing();
}
async function receive(owner,session,ack=[]) {
  if(project!==owner || access!==session)return;
  try {
    const response=await fetch(path(owner)+"/next",{method:"POST",headers:headers(owner),body:JSON.stringify({ack}),signal:AbortSignal.timeout(3000)});
    if(!response.ok)throw new Error();
    const {commands}=await response.json();
    if(project!==owner || access!==session)return;
    const answers=commands.map(({seq,id,value})=>{
      const detail={id,value,ok:false};
      if(access===session)root.dispatchEvent(new CustomEvent("simulation-command",{detail}));
      return {seq,ok:detail.ok};
    });
    setTimeout(()=>receive(owner,session,answers),answers.length?10:240);
  }catch{
    if(project===owner && access===session){
      displayAccess(null);note("遥控已暂停，检查连接后可重新授权。");
      fetch(path(owner)+"/grant",{method:"DELETE",headers:headers(owner)}).catch(()=>{});
    }
  }
}
grantButton.addEventListener("click",async()=>{
  const owner=project;
  if(owner?.source!=="simulation")return;
  grantButton.disabled=true;
  const removing=Boolean(access);
  try{
    const response=await fetch(path(owner)+"/grant",{method:removing?"DELETE":"POST",headers:headers(owner)});
    if(!response.ok)throw new Error();
    if(project!==owner)return;
    if(removing){displayAccess(null);note("已撤销遥控，原只读链接仍可使用。");}
    else{
      const permit=await response.json();
      displayAccess(permit);
      receive(owner,permit);
      note("已开启遥控 · 请保持本页打开");
    }
  }catch{note("未能更改权限。请检查程序是否正在运行，或停止分享。");}
  finally{updateSharing();}
});
addEventListener("pagehide",()=>{
  if(project&&access)fetch(path(project)+"/grant",{method:"DELETE",headers:headers(project),keepalive:true}).catch(()=>{});
});

function note(message) {
  status.textContent = message;
  status.hidden = !message || find("[data-monitor-route]").value !== "wifi";
}

function updateSharing() {
  start.hidden = Boolean(project);
  source.disabled = Boolean(project);
  details.hidden = !project;
  upload.hidden = project?.source !== "device";
  find("[data-grant-controls]").hidden = project?.source !== "simulation";
  const ready=Boolean(currentSnapshot?.controls?.length);
  grantButton.disabled=!access&&(!ready||!sent);
  find("[data-grant-note]").textContent=access?"扫码可操作仿真输入，有效至 "+new Date(access.until).toLocaleTimeString()+"。停止运行或撤销后失效。":ready?"默认只读。授权后将生成独立的遥控二维码。":"运行带可调输入或无线模块的程序后可授权。";
}

function path(project) { return "/api/projects/" + project.id; }
function headers(project) {
  return {"Content-Type":"application/json",Authorization:"Bearer " + project.writeToken};
}

async function publish() {
  if (sending || project?.source !== "simulation" || !currentSnapshot) return;
  const active = project;
  const body = JSON.stringify(currentSnapshot);
  if (body === sent) return;
  sending = true;
  let delivered = false;
  try {
    const response = await fetch(path(active) + "/snapshot",{method:"PUT",headers:headers(active),body});
    if (!response.ok) throw new Error("Update rejected");
    if (project === active) {
      delivered = true;
      sent = body;
      if(access&&!JSON.parse(body).controls?.length)displayAccess(null);
      updateSharing();
      note(access?"遥控已开启 · 仿真数据同步中":"分享中 · 手机和电脑同步接收仿真结果");
    }
  } catch {
    if (project === active) note("分享暂未同步。检查连接，或停止后重新生成链接。");
  } finally {
    sending = false;
    if (project !== active || (delivered && currentSnapshot && sent !== JSON.stringify(currentSnapshot))) publish();
  }
}

root.addEventListener("project-results",({detail}) => {
  currentSnapshot = detail;
  if(project)updateSharing();
  publish();
});
root.dispatchEvent(new Event("project-results-request"));
find("[data-monitor-context]").textContent = "Wi‑Fi 局域网分享 · 虚拟遥控 · 实物 BLE 读取";
find("[data-monitor-route]").addEventListener("change",() => note(status.textContent));

start.addEventListener("click",async () => {
  start.disabled = true;
  note("正在生成查看链接");
  try {
    const response = await fetch("/api/projects",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({source:source.value})});
    if (!response.ok) throw new Error("Share unavailable");
    project = await response.json();
    sent = "";
    displayAccess(null);
    endpoint.value = new URL(path(project) + "/readings",project.viewUrl).href;
    writeToken.value = project.writeToken;
    updateSharing();
    link.focus();
    if (project.source === "device") note("链接已生成 · 等待实物上报");
    else publish();
  } catch {
    note("暂时无法生成链接，请稍后重试。");
  } finally {
    start.disabled = false;
  }
});

find("[data-share-copy]").addEventListener("click",async () => {
  try {
    await navigator.clipboard.writeText(url.value);
    note(access?"遥控链接已复制":"查看链接已复制");
  } catch {
    url.focus();
    url.select();
    note(document.execCommand("copy") ? "查看链接已复制" : "链接已选中，可手动复制。");
  }
});

stop.addEventListener("click",async () => {
  if (!project) return;
  stop.disabled = true;
  try {
    const response = await fetch(path(project),{method:"DELETE",headers:headers(project)});
    if (!response.ok && response.status !== 404) throw new Error("Share could not be closed");
    project = null;
    displayAccess(null);
    sent = "";
    url.value = endpoint.value = writeToken.value = "";
    link.removeAttribute("href");
    qr.removeAttribute("src");
    updateSharing();
    note("分享已停止");
    start.focus();
  } catch {
    note("停止失败，请检查连接后重试。");
  } finally {
    stop.disabled = false;
  }
});
