"use strict";
// Added only to the hosted workbench. The embedded offline preview has no portal.
window.attachBenchGuide=function({root,query,serialize,owner,monitorSnapshot,toggleAssistant,fresh,preset,check,current,isolate,setReview}){

  const {units,lookup,read,write,download,course,launch,esc}=Academy;
  const q=s=>root.querySelector(s);
  const header=q(".studio-header"),links=q(".project-links"),brand=q(".studio-brand");
  const mount=(tag,cls,html)=>{
    const el=document.createElement(tag);el.className=cls;el.innerHTML=html;return el;
  };
  const menu=mount("button","studio-menu","☰");
  menu.setAttribute("aria-label","打开网站导航");menu.setAttribute("aria-expanded","false");
  const list=mount("div","studio-menu-list",links.innerHTML);list.hidden=true;
  const close=()=>{list.hidden=true;menu.setAttribute("aria-expanded","false")};
  const left=mount("div","studio-left","");header.prepend(left);left.append(menu,brand,list);
  menu.onclick=()=>{list.hidden=!list.hidden;menu.setAttribute("aria-expanded",String(!list.hidden))};
  document.addEventListener("click",e=>{if(!menu.contains(e.target))close()});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!list.hidden){close();menu.focus()}});
  links.querySelector('a[href="/create"]').setAttribute("aria-current","page");
  const start=mount("div","work-start",`<strong>从这里开始搭电路</strong><p>选好器件后，依次点两个引脚就能接线</p>
    <div><button data-starter="esp">加入 ESP32</button><button data-starter="file">导入项目</button>
    <button data-starter="rules">生成联动</button></div>
    <a href="${launch(units[0])}">第一次接线？试试 LED 实验 →</a>`);
  q(".empty-canvas").append(start);
  start.querySelector('[data-starter="esp"]').onclick=()=>q("[data-add-board]").click();
  start.querySelector('[data-starter="file"]').onclick=()=>q("[data-load]").click();
  start.querySelector('[data-starter="rules"]').onclick=()=>q("[data-recompose]").click();

  const files=q(".files-panel:not(.composer,.inspector-report)");
  const reviews=mount("div","bench-review","");q("[data-current-file]").append(reviews);
  function showTasks(){
    const tasks=serialize().review||[];reviews.replaceChildren();reviews.hidden=!tasks.length;
    if(!tasks.length)return;
    reviews.append(mount("strong","","交接任务 · "+tasks.filter(t=>t.done).length+" / "+tasks.length));
    for(const t of tasks){
      const label=mount("label","","<input type='checkbox'>"+esc(t.author+" · "+t.text));
      const input=label.querySelector("input");input.checked=t.done;
      input.onchange=()=>{t.done=input.checked;setReview(tasks);showTasks()};
      reviews.append(label);
    }
  }
  files.addEventListener("toggle",()=>{if(files.open)showTasks()});
  for(const el of [q("[data-files]"),q("[data-project-name]")])el.addEventListener("click",showTasks);
  if(serialize().review?.length)q("[data-files]").textContent="项目 · 任务";

  const base=lookup(query.get("lab"));
  if(!base?.route||!preset.wires.length)return;
  const initial=serialize(),challenge=query.has("challenge")&&fresh;
  const expected=new URL(base.route,location.origin);
  const correctProject=doc=>expected.pathname==="/create"?doc.type==="create"&&
    ["example","input","output"].every((k,i)=>(doc[k]||null)===expected.searchParams.get(["example","in","out"][i])):doc.type===expected.pathname.slice(1);
  if(!correctProject(initial))return;
  const task=lookup(query.get("practice"));
  const useTask=fresh&&!challenge&&task?.program&&task.related===base.id&&
    !["cloud","handoff","project","rules"].some(k=>query.has(k))&&initial.ide==="arduino";
  const u=useTask?{...task,watch:task.task,task:task.concept,hint:base.hint}:base;
  if(useTask){
    const editor=q("[data-sketch]");
    editor.value=Academy.practice(task,query.get("value")).code;
    editor.dispatchEvent(new Event("input",{bubbles:true}));
  }
  if(challenge){
    const index=preset.wires.findIndex(([key,pin])=>key==="esp"&&/^(D\d+|TX2|RX2)$/.test(pin));
    isolate(Math.max(0,index));
  }
  const strip=mount("div","experiment-strip",`<a href="/lab">‹ 实验室</a><b>${u.lab}</b><span></span><button>实验手册　→</button>`);
  header.after(strip);const status=strip.querySelector("span");
  const dialog=mount("dialog","experiment-manual",`<header><a href="${course(u)}" target="_blank" rel="noopener">第 ${Academy.ordered.findIndex(v=>v.id===u.id)+1} 课 · 查看原理 ↗</a><button aria-label="关闭实验手册" data-back>×</button></header>
    <h2>${u.lab}</h2><p>${u.task}</p>
    <section><h3>01　${challenge?"补上缺失的导线":"核对接线"}</h3>
    <p data-circuit></p><details><summary>查看排查提示</summary><p>${u.hint}</p><ul></ul></details></section>
    <section><h3>02　烧录并运行</h3><p data-runtime></p><p>${u.watch}</p></section>
    <section><h3>03　记录观察</h3><p class="lab-readings"></p>
    <div class="lab-tools"><button data-sample>再采一次</button><details><summary>本次实验最近 8 次有效采样</summary><ol data-samples></ol></details></div>
    <textarea maxlength="2000" aria-label="实验观察" placeholder="调整了什么？结果和预测有何不同？"></textarea>
    <p data-tip role="status"></p></section>
    <div class="lab-tools"><button data-coach>问小芯</button><button data-report>导出报告</button><button data-record>保存实验记录</button></div>`);
  document.body.append(dialog);
  const d=s=>dialog.querySelector(s);
  const memo=d("textarea"),tip=d("[data-tip]");
  memo.value=read(owner(),u).observation||"";
  const snapshots=[];
  let sample="",sampledAt="",verified=false,previousDoc="";
  const readSample=()=>{
    const fields=monitorSnapshot().fields.filter(([,value])=>value&&value!=="—").map(([key,value])=>key+" · "+value);
    const output=Array.from(root.querySelectorAll(".device-output")).map(e=>e.textContent.trim()).filter(Boolean);
    return [...new Set([...fields,...output,q("[data-log]").textContent.trim()].filter(Boolean))].join("  /  ").slice(0,600);
  };
  function update(capture=false){
    const doc=serialize(),same=correctProject(doc),report=check();
    const linked=same&&report.matched===true;
    const running=Boolean(current());
    status.textContent=!same?"项目已切换":!linked?"请检查接线":!running?"接线通过 · 等待烧录":"运行中 · 打开手册记录读数";
    status.dataset.ok=linked&&running?"1":"0";
    if(!capture)return;
    d("[data-circuit]").textContent=same?report.text:"当前项目已经切换，重新进入本实验才能记录。";
    d("ul").replaceChildren(...[...(report.items||[]),...(report.connections||[])].map(item=>{
      const li=document.createElement("li");li.textContent=item;return li;
    }));
    d("[data-runtime]").textContent=running?"编辑区当前版本正在运行。":"请关闭手册，在「程序和烧录」中运行当前版本，再打开手册采样。";
    sample=running?readSample():"";
    sampledAt=new Date().toLocaleString("zh-CN");
    verified=!!(linked&&running&&sample);
    previousDoc=JSON.stringify([doc.wires,doc.target,doc.drafts]);
    if(verified){
      snapshots.push(sampledAt+"　"+sample);
      if(snapshots.length>8)snapshots.shift();
    }
    d(".lab-readings").textContent=sample?"当前快照 · "+sample:"暂无读数，运行后重新打开手册。";
    d("[data-record]").disabled=!verified;
    d("[data-samples]").replaceChildren(...snapshots.map(line=>{
      const li=document.createElement("li");li.textContent=line;return li;
    }));
    tip.textContent=verified?"记录保存到此浏览器。接线和运行检查不判断实验结论。":"接通实验线路并运行当前程序后可保存记录。";
  }
  let timer;
  const deferred=()=>{clearTimeout(timer);timer=setTimeout(()=>update(),100)};
  const observer=new MutationObserver(deferred);
  observer.observe(root,{attributes:true,attributeFilter:["data-running"]});
  observer.observe(q(".wires"),{childList:true});
  q("#studio-code").addEventListener("input",deferred);
  update();
  const show=()=>{update(true);dialog.showModal();dialog.scrollTop=0};
  strip.querySelector("button").onclick=show;
  d("[data-sample]").onclick=()=>update(true);
  d("[data-back]").onclick=()=>dialog.close();
  d("[data-coach]").onclick=()=>{
    dialog.close();toggleAssistant(true);
    const input=q("[data-assistant-question]");input.value="正在做「"+u.lab+"」，请根据当前画布检查接线，给我排查提示。";input.focus();
  };
  d("[data-record]").onclick=()=>{
    if(!memo.value.trim()){tip.textContent="请写下你的观察或疑问。";memo.focus();return}
    if(!verified||!current()||!check().matched){update(true);return}
    const doc=serialize();
    if(previousDoc!==JSON.stringify([doc.wires,doc.target,doc.drafts])){update(true);tip.textContent="项目已变动，请确认新快照。";return}
    tip.textContent=write(owner(),u,{passed:true,sample,observation:memo.value.trim(),sampledAt,challenge})?"已记录，可在个人中心查看。":"存储已满，请导出报告。";
  };
  d("[data-report]").onclick=()=>{
    const doc=serialize();
    download(u.lab+"-实验记录.txt",[
      "芯创工坊 · "+u.lab,sampledAt,challenge?"缺线挑战":"跟做实验",u.task,
      "接线核对　"+d("[data-circuit]").textContent,"运行状态　"+d("[data-runtime]").textContent,
      "器件　"+doc.parts.map(p=>p.id+" = "+p.key).join("，"),"导线",...doc.wires.map(w=>w.join(" ↔ ")),
      "当前仿真快照　"+(sample||"未采集"),"历史采样",...snapshots,"原理　"+u.formula,"观察　"+(memo.value.trim()||"未填写"),
      "此记录仅描述浏览器仿真，未验证实物表现。"
    ].join("\n"));
  };
  if(challenge)show();
};
