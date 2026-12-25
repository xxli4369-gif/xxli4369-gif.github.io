(() => {
  const init=JSON.parse(document.getElementById("vault-init")?.textContent||"{}");
  async function request(path,method="GET",data){
    const body=JSON.stringify(data);
    const response=await fetch(path,{method,headers:body?{"Content-Type":"application/json"}:{},body,
      cache:"no-store",signal:AbortSignal.timeout(18000),
      keepalive:method==="PUT"&&body.length<15000});
    const result=await response.json();
    if(!response.ok)throw new Error(result.error||"请求失败，请重试。");
    return result;
  }
  const prefix="chip.studio.project.v1.";
  const binding="chip.studio.legacy.owner";
  const channel=typeof BroadcastChannel!=="undefined"?new BroadcastChannel("chip.studio.auth"):null;
  function canMigrate(uid){
    try{return !!uid&&(!localStorage.getItem(binding)||localStorage.getItem(binding)===uid)&&Object.keys(localStorage).some(k=>k.startsWith(prefix))}catch{return false}
  }
  function claim(uid){
    if(!canMigrate(uid))return false;
    if(localStorage.getItem(binding)===uid)return true;
    if(!confirm("仅当本机旧版项目属于你时继续。确认将旧版项目的迁移入口绑定到当前账号？其他账号将无法从这个浏览器迁移。"))return false;
    localStorage.setItem(binding,uid);return true;
  }
  function localList(uid){
    if(!uid||localStorage.getItem(binding)!==uid)return [];
    const items=[];
    for(const key of Object.keys(localStorage)){
      if(!key.startsWith(prefix))continue;
      try{
        const doc=JSON.parse(localStorage.getItem(key));
        if(doc?.version===1&&Array.isArray(doc.parts)&&Array.isArray(doc.wires))
          items.push({id:key.slice(prefix.length),name:doc.name,parts:doc.parts.length,wires:doc.wires.length,updated:doc.updated});
      }catch{}
    }
    return items.sort((a,b)=>b.updated-a.updated);
  }
  function watch(current,changed){
    const compare=uid=>{if((current()||null)!==(uid||null))changed()};
    const check=()=>{if(!document.hidden)request("/api/account").then(data=>compare(data.user?.id)).catch(()=>{})};
    channel?.addEventListener("message",e=>compare(e.data));
    addEventListener("visibilitychange",check);setInterval(check,60000);
    if(current())check();
  }
  window.studioVault={init,request,prefix,localList,watch,canMigrate,claim,announce:id=>channel?.postMessage(id),
    key:()=>Date.now().toString(36)+"-"+crypto.getRandomValues(new Uint32Array(2)).join("-"),
    list:async owner=>{
      const list=await request("/api/files");
      if(owner!==list.owner)throw new Error("登录账号已更改，请刷新页面。");
      return list.items;
    },
    write:(owner,id,revision,doc)=>request("/api/files/"+encodeURIComponent(id),"PUT",{owner,revision,doc}),
    remove:(owner,id,revision)=>request("/api/files/"+encodeURIComponent(id),"DELETE",{owner,revision})
  };
})();
