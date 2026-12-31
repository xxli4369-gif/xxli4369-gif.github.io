// Shared navigation for the portal and the hosted workbench. Only appearance is persisted.
(()=>{
  "use strict";
  const doc=document,html=doc.documentElement;
  const read=k=>{try{return localStorage.getItem("xc.ui."+k)}catch{return null}};
  const save=(k,v)=>{try{localStorage.setItem("xc.ui."+k,v)}catch{/* Private browsing */}};
  const path=location.pathname.replace(/\/+$/,"").split("/").pop().replace(/\.html$/,"");
  const bench=["create","weather","car","signals"].includes(path);
  const key=!path||path==="index"?"home":bench?"create":path;
  const storedTheme=()=>read("theme")==="light"?"light":"dark";
  html.dataset.theme=storedTheme();
  function applyTheme(value){
    html.dataset.theme=value;
    for(const button of doc.querySelectorAll(".ws-appearance [data-scheme]")){
      button.setAttribute("aria-pressed",String(button.dataset.scheme===value));
    }
    const toggle=doc.querySelector("#ws-rail .ws-theme");
    if(toggle){
      const dark=value==="dark";
      toggle.title=dark?"切换浅色模式":"切换深色模式";
      toggle.setAttribute("aria-label",toggle.title);
      toggle.innerHTML=icon(dark?"sun":"moon");
    }
  }
  function chooseTheme(value){
    save("theme",value);
    applyTheme(value);
  }
  addEventListener("storage",e=>{
    if(e.key==="xc.ui.theme"||e.key===null)applyTheme(storedTheme());
  });
  addEventListener("pageshow",e=>{if(e.persisted)applyTheme(storedTheme())});
  if(key==="login")return;
  html.dataset.shell=bench?"bench":"portal";
  const mq=matchMedia(bench?"(max-width:1179px)":"(max-width:960px)");
  html.toggleAttribute("data-folded",!mq.matches&&read("folded")==="yes");
  const icons={
    panel:"M4.5 3.5h15a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2h-15a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2ZM9 4v16",
    search:"M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2.2 5.3L21 21",
    home:"M3 10a2 2 0 0 1 .7-1.5l7-5.6a2 2 0 0 1 2.6 0l7 5.6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2h-4v-7H9v7H5a2 2 0 0 1-2-2Z",
    create:"M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M8.5 15.5l1-4 9-9a1.5 1.5 0 0 1 2 0l1 1a1.5 1.5 0 0 1 0 2l-9 9Z",
    projects:"M2 7V5a1.8 1.8 0 0 1 2-2h5l3 3h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7Zm0 2h20",
    library:"M7 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM9 9h6v6H9zm0-7v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3",
    pcb:"M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 3v6l4 4v2M16 21v-7l-3-3M14 9a2 2 0 1 0 4 0 2 2 0 0 0-4 0ZM6 15a2 2 0 1 0 4 0 2 2 0 0 0-4 0Z",
    lab:"M8 3h8m-6 0v7l-6 8a2 2 0 0 0 1.7 3h12.6a2 2 0 0 0 1.7-3l-6-8V3M7 14h10",
    learn:"M12 6C9 4 6 3 2 4v15c4-1 7 0 10 2 3-2 6-3 10-2V4c-4-1-7 0-10 2Zm0 0v15",
    knowledge:"M4 4v16M8 4v16M12 6v14m3-15 5 14",
    team:"M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-12 12v-1a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v1M17 4.5a4 4 0 0 1 0 7m2 3a5 5 0 0 1 3 5",
    explore:"M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM16 8l-2.4 5.6L8 16l2.4-5.6Z",
    profile:"M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM4 20c.5-7 15.5-7 16 0",
    sun:"M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
    moon:"M21 14A9.4 9.4 0 0 1 10 3a9.2 9.2 0 1 0 11 11Z",
    help:"M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM9 9c0-4 6-4 6 0 0 2-3 2-3 4.5m0 3.5v.2",
    arrow:"M5 12h14m-6-6 6 6-6 6",down:"m6 9 6 6 6-6",forward:"m9 6 6 6-6 6",
    upload:"M12 16V3M7 8l5-5 5 5M3 14v5a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5",
    plus:"M5 12h14M12 5v14",close:"M6 6l12 12M6 18 18 6",
    route:"m2 9 10-5 10 5-10 5Zm4 2v6q6 5 12 0v-6m4-2v7"
  };
  const icon=id=>'<svg aria-hidden="true" class="ws-icon" viewBox="0 0 24 24"><path d="'+icons[id]+'"/></svg>';
  window.createThemePicker=()=>{
    const group=doc.createElement("div");
    group.className="ws-appearance";
    group.setAttribute("role","group");
    group.setAttribute("aria-label","界面主题");
    for(const [value,name,glyph] of [["light","浅色","sun"],["dark","深色","moon"]]){
      const button=doc.createElement("button");
      button.type="button";
      button.dataset.scheme=value;
      button.setAttribute("aria-pressed",String(html.dataset.theme===value));
      button.innerHTML=icon(glyph)+name;
      button.onclick=()=>chooseTheme(value);
      group.append(button);
    }
    return group;
  };
  const entries=[["home","首页","/"],["create","创作工作台","/create"],["projects","我的项目","/projects"],["pcb","PCB 设计","/create?pcb=schematic"],["library","器件库","/library"],
    ["lab","虚拟实验室","/lab"],["learn","AI 学习中心","/learn"],["knowledge","我的知识库","/knowledge"],["explore","项目广场","/explore"],["team","团队协作","/team"]];
  const tracks=[["stm32","STM32"],["8051","51 单片机"],["esp32","ESP32"],["pcb","电路与 PCB"]].map(([k,t])=>["route",t,"/learn?track="+k]);
  const action=(name,title,cls="")=>'<button type="button" class="ws-button '+cls+'" title="'+title+'" aria-label="'+title+'">'+icon(name)+'</button>';
  const link=([id,t,href])=>'<a href="'+href+'" title="'+t+'" aria-label="'+t+'" '+(key===id?'aria-current="page"':'')+'>'+icon(id)+'<span>'+t+'</span></a>';
  window.mountWorkspace=()=>{
    if(doc.getElementById("ws-rail"))return;
    const q=s=>doc.querySelector(s);
    const header=q(bench?".studio-header":".top"),brand=q(bench?".studio-brand":".brand"),login=q("[data-login]");
    const rail=doc.createElement("aside"),shade=doc.createElement("div");
    rail.id="ws-rail";rail.setAttribute("aria-label","芯创工坊导航");
    shade.id="ws-shade";shade.hidden=true;
    rail.innerHTML='<div class="ws-brand">'+action("panel","收起侧栏","ws-fold")+'</div>'+
      '<div class="ws-scroll"><button class="ws-search">'+icon("search")+'<span>搜索</span><kbd>Ctrl K</kbd></button>'+
      '<nav id="main-menu" aria-label="网站导航"><h2>工作空间</h2>'+entries.slice(0,5).map(link).join("")+'<h2>学习与协作</h2>'+entries.slice(5).map(link).join("")+'</nav>'+
      '<details class="ws-paths" open><summary>学习路线'+icon("down")+'</summary>'+tracks.map(link).join("")+'</details></div>'+
      '<div class="ws-account">'+link(["profile","个人中心","/profile"])+action("sun","切换主题","ws-theme")+'</div>';
    rail.querySelector(".ws-brand").prepend(bench?brand.cloneNode(true):brand);
    if(bench)brand.hidden=true;
    if(login&&!html.hasAttribute("data-pages")){
      const profile=rail.querySelector(".ws-account a");
      profile.className="ws-button";profile.querySelector("span").remove();
      profile.setAttribute("aria-label","个人中心");
      rail.querySelector(".ws-account").prepend(login);
    }
    const name=entries.find(a=>a[0]===key)?.[1]||"个人中心";
    const lead=doc.createElement("div");lead.className="ws-heading";
    lead.innerHTML=action("panel","展开导航","menu-btn")+'<span>'+name+'</span>';
    if(key==="home")lead.insertAdjacentHTML("beforeend",'<a class="ws-mobile-brand" href="/"><img src="/brand.svg" alt="" width="24" height="24">芯创工坊</a>');
    if(bench){
      header.querySelector(".project-links").hidden=true;
      header.prepend(lead);
    }else{
      header.prepend(lead);
      q("[data-top-guide]").insertAdjacentHTML("afterbegin",icon("help"));
    }
    doc.body.prepend(rail,shade);
    const menu=lead.querySelector("button"),fold=rail.querySelector(".ws-fold");
    const search=rail.querySelector(".ws-search"),theme=rail.querySelector(".ws-theme");
    search.title="搜索页面和课程 (Ctrl K)";search.setAttribute("aria-label","搜索页面和课程");
    const label=(btn,title)=>{btn.title=title;btn.setAttribute("aria-label",title)};
    rail.querySelector(".ws-account").before(window.createThemePicker());
    applyTheme(html.dataset.theme);
    theme.onclick=()=>chooseTheme(html.dataset.theme==="dark"?"light":"dark");
    function sync(open=false){
      const drawer=mq.matches,shown=drawer&&open;
      const expanded=drawer?shown:!html.hasAttribute("data-folded");
      html.toggleAttribute("data-drawer",shown);
      shade.hidden=!shown;rail.inert=drawer&&!shown;
      for(const el of [menu,fold]){
        el.setAttribute("aria-controls",rail.id);el.setAttribute("aria-expanded",String(expanded));
        label(el,expanded?"收起侧栏":"展开导航");
      }
      fold.innerHTML=icon(drawer?"close":"panel");
      if(shown)fold.focus();else if(drawer&&rail.contains(doc.activeElement))menu.focus();
    }
    const close=()=>{sync();menu.focus()};
    menu.onclick=()=>sync(true);shade.onclick=close;
    fold.onclick=()=>{
      if(mq.matches)return close();
      const folded=html.toggleAttribute("data-folded");
      save("folded",folded?"yes":"no");sync();
      window.dispatchEvent(new Event("resize"));
    };
    mq.addEventListener("change",()=>{
      html.toggleAttribute("data-folded",!mq.matches&&read("folded")==="yes");sync();
    });sync();
    const selected=new URLSearchParams(location.search).get("track");
    if(key==="learn"&&selected)for(const a of rail.querySelectorAll("details a"))
      if(new URL(a.href).searchParams.get("track")===selected)a.setAttribute("aria-current","true");
    rail.addEventListener("click",e=>{
      if(e.target.closest("[data-login]")&&mq.matches)sync();
      const a=e.target.closest("a");
      if(!a)return;
      if(bench&&a.getAttribute("href")==="/create?pcb=schematic"&&!e.ctrlKey&&!e.metaKey){
        e.preventDefault();q("[data-pcb]")?.click();
      }
      if(mq.matches)sync();
    });
    doc.querySelectorAll("[data-ws-icon]").forEach(el=>el.insertAdjacentHTML("afterbegin",icon(el.dataset.wsIcon)));
    const dialog=doc.createElement("dialog");
    dialog.id="ws-finder";dialog.setAttribute("aria-label","搜索页面和课程");
    dialog.innerHTML='<div>'+icon("search")+'<input type="search" placeholder="搜索页面、课程或器件…" aria-label="搜索页面、课程或器件" maxlength="120" autocomplete="off">'+action("close","关闭搜索")+'</div><section></section>';
    doc.body.append(dialog);
    const input=dialog.querySelector("input"),list=dialog.querySelector("section");
    const topics=(window.Academy?.ordered||[]).map(u=>["learn",u.title,Academy.course(u),Academy.trackFor(u)?.name||"课程"]);
    const projects=[...doc.querySelectorAll(".ws-featured .ws-tiles a")].map(a=>["projects",a.querySelector("strong").textContent,a.getAttribute("href"),"精选项目"]);
    const pages=[...entries,["profile","个人中心","/profile"],...tracks,...projects,...topics];
    function filter(){
      const val=input.value.trim(),needle=val.toLowerCase();
      const results=pages.filter(([,text,,cat])=>(text+" "+(cat||"")).toLowerCase().includes(needle)).slice(0,24);
      if(val)results.splice(results.length?1:0,0,["library","在器件库搜索「"+val+"」","/library?q="+encodeURIComponent(val),"器件"]);
      list.replaceChildren();
      for(const [id,title,url,cat] of results){
        const a=doc.createElement("a"),span=doc.createElement("span"),small=doc.createElement("small");
        a.innerHTML=icon(id);a.href=url;span.textContent=title;small.textContent=cat||(id==="route"?"学习路线":"页面");
        a.append(span,small);list.append(a);
      }
      list.scrollTop=0;
    }
    function openFinder(){
      if(mq.matches)sync();
      input.value="";filter();dialog.showModal();input.focus()
    }
    dialog.onclose=()=>{if(mq.matches)menu.focus()};
    search.onclick=openFinder;input.oninput=filter;
    dialog.querySelector("button").onclick=()=>dialog.close();
    dialog.addEventListener("click",e=>{if(e.target===dialog)dialog.close()});
    dialog.addEventListener("keydown",e=>{
      if(e.key==="Escape"&&!e.isComposing){e.preventDefault();dialog.close();return}
      if(e.isComposing)return;
      const a=[...list.children],i=a.indexOf(doc.activeElement);
      if(e.key==="Enter"&&e.target===input){e.preventDefault();a[0]?.click()}
      else if(e.key==="ArrowDown"){e.preventDefault();a[Math.min(i+1,a.length-1)]?.focus()}
      else if(e.key==="ArrowUp"){e.preventDefault();(a[i-1]||input).focus()}
    });
    doc.addEventListener("keydown",e=>{
      if(e.defaultPrevented||doc.querySelector("dialog[open]")||doc.activeElement?.shadowRoot?.querySelector("dialog[open]"))return;
      if(e.key.toLowerCase()==="k"&&(e.ctrlKey||e.metaKey)){e.preventDefault();openFinder();return}
      if(shade.hidden)return;
      if(e.key==="Escape"){e.preventDefault();close()}
      if(e.key==="Tab"){
        const nodes=[...rail.querySelectorAll("a,button,summary")].filter(n=>n.offsetWidth);
        if(e.shiftKey&&doc.activeElement===nodes[0]){e.preventDefault();nodes.at(-1).focus()}
        else if(!e.shiftKey&&doc.activeElement===nodes.at(-1)){e.preventDefault();nodes[0].focus()}
      }
    });
  };
})();
