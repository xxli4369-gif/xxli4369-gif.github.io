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

  if(fresh&&query.has("trainer")&&serialize().type==="create"&&
    [...query.keys()].every(k=>["trainer","value"].includes(k))){
    Promise.resolve().then(()=>{
      const lesson=lookup(query.get("trainer"));
      if(lesson?.trainer)openPeripheralLab(lesson,query.get("value"),header,owner);
    }).catch(()=>header.after(mount("div","experiment-strip","外设实验加载失败，请刷新重试。")));
    return;
  }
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
  const solo=fresh&&!challenge&&query.get("solo")==="1"&&initial.ide==="arduino";
  if(useTask&&!solo){
    const editor=q("[data-sketch]");
    editor.value=Academy.practice(task,query.get("value")).code;
    editor.dispatchEvent(new Event("input",{bubbles:true}));
  }
  if(solo){
    const editor=q("[data-sketch]");
    editor.value="void setup() {\n  // 初始化引脚和外设\n}\n\nvoid loop() {\n  // 读取输入并控制输出\n}";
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
    <section><h3>01　${solo?"自行连接器件":challenge?"补上缺失的导线":"核对接线"}</h3>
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

/** A scoped instrument, independent of the free-form project's parts, code and saves. */
function openPeripheralLab(u,value,header,owner){
  const {trackFor,practice,course,read,write,download}=Academy;
  const track=trackFor(u),{signal,stimulus,run}=u.trainer;
  const next=track.lessons[u.order];
  const initial=practice(u,value);
  const strip=document.createElement("div");
  strip.className="experiment-strip";
  strip.innerHTML=`<a href="${course(u)}">‹ 返回课程</a><b>${track.name} · ${u.lab}</b><button>打开外设实验</button>`;
  header.after(strip);
  const dialog=document.createElement("dialog");
  dialog.className="trainer";dialog.setAttribute("aria-labelledby","trainer-title");
  const slider=([label,min,max,step,start,unit],id,v=start)=>`<label>${label}<output for="${id}"></output>
    <input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}">
    <small>${min} ${unit}</small><small>${max} ${unit}</small></label>`;
  dialog.innerHTML=`<header><a href="${course(u)}">← 返回第 ${u.order} 课</a><span>创作工作台　/　外设实验</span><button data-close>自由接线</button></header>
    <div class="tr-main"><div><small>${track.model}　·　${u.level}</small><h2 id="trainer-title">${u.lab}</h2>
    <p>${u.task}</p>
    <section class="tr-scope">
      <div><i></i><strong>${signal}</strong><span data-mode></span></div>
      <svg viewBox="0 0 500 152" aria-label="信号波形" role="img">
        <defs><pattern id="grid-tr" width="25" height="25" patternUnits="userSpaceOnUse"><path d="M25 0H0V25" fill="none" stroke="#cbdff7"/></pattern></defs>
        <rect width="500" height="151" fill="url(#grid-tr)"/>
        <path d="M0 125H500 M0 25H500" stroke="#8eafcf" stroke-dasharray="3 4"/>
        <path data-trace fill="none" stroke="#0069e6" stroke-width="3" stroke-linejoin="round"/>
      </svg>
      <b data-reading></b><span data-detail></span>
    </section>
    <p>${u.formula}</p><p><strong>接线与条件　</strong>${u.hint}</p>
    <div class="tr-actions"><button data-probe>断开探头</button><button data-reset>恢复默认值</button></div>
    </div><div class="tr-config"><h3>实验设置</h3>
      ${slider(u.dial,"tr-value",initial.value)}${stimulus?slider(stimulus,"tr-input"):""}
      <pre></pre><p>配置示意 · 本课按理想外设模型运行，未编译整板固件。设置仅在此实验内生效。</p>
      <div class="tr-actions"><button data-run></button><button data-save>保存读数</button></div>
      <div class="tr-goal"><strong>达标练习</strong><p>调节${u.dial[0]}，让读数达到 <b>${u.trainer.goal}</b>。${stimulus?"将"+stimulus[0]+"保持在 "+stimulus[4]+" "+stimulus[5]+"。":""}</p><button data-verify>验证结果</button></div>
      <p data-message role="status"></p>
      <div data-history></div>
    </div></div>
    <footer><a href="/learn?track=${track.id}">${track.name} · 课程目录</a><button data-export>导出记录</button>
    <a href="${next?course(next):"/profile"}">${next?"下一课":"学习记录"} →</a></footer>`;
  document.body.append(dialog);
  const q=s=>dialog.querySelector(s),setting=q("#tr-value"),input=q("#tr-input");
  const history=()=>{const rows=read(owner(),u).measurements;return Array.isArray(rows)?rows.filter(x=>typeof x==="string").slice(-8):[]};
  function list(){
    const rows=history();
    q("[data-history]").textContent=rows.slice(-2).reverse().join("\n");
    q("[data-export]").disabled=!rows.length;
  }
  let running=true,connected=true,sample="";
  function render(){
    const v=+setting.value,x=input?+input.value:undefined;
    const s=run(v,x),active=running&&connected;
    const describe=(n,d)=>n+" "+d[5];
    q("[for=tr-value]").textContent=describe(v,u.dial);
    if(input)q("[for=tr-input]").textContent=describe(x,stimulus);
    q("pre").textContent=practice(u,v).code;
    q("[data-run]").textContent=running?"停止":"运行";
    q("[data-probe]").textContent=connected?"断开探头":"接回探头";
    q("[data-save]").disabled=q("[data-verify]").disabled=!active;
    q("[data-message]").textContent="";
    q("[data-reading]").textContent=active?s.reading:running?"探头断开":"已停止";
    q("[data-detail]").textContent=active?s.detail:"";
    const bits=s.bits,periodic=s.period>0;
    const mode=bits?bits.length+" 位 · 从左到右":periodic?"两周期 · "+Number((2*s.period).toPrecision(5))+" ms":s.analog?"相对满量程":"逻辑状态";
    q("[data-mode]").textContent=active?mode:"无读数";
    const lamp=q("i");
    lamp.style.opacity=active ? .2+.8*(s.light??s.duty??1) : .15;
    lamp.style.background=active?"#008a6e":"#718298";
    let path="";
    if(bits)path=bits.map((bit,i)=>(i?"V":"M0 ")+(125-100*bit)+"H"+500*(i+1)/bits.length).join("");
    else if(periodic&&s.duty>0&&s.duty<1){
      const up=s.inverted?125:25,down=150-up,width=250*(s.inverted?1-s.duty:s.duty);
      path="M0 "+up+"H"+width+"V"+down+"H250V"+up+"H"+(250+width)+"V"+down+"H500";
    }else path="M0 "+(125-100*s.duty)+"H500";
    q("[data-trace]").setAttribute("d",active?path:"");
    sample=[u.dial[0]+" "+describe(v,u.dial),input?stimulus[0]+" "+describe(x,stimulus):"",s.reading,s.detail].filter(Boolean).join(" · ");
  }
  setting.oninput=render;if(input)input.oninput=render;
  q("[data-run]").onclick=()=>{running=!running;render()};
  q("[data-probe]").onclick=()=>{connected=!connected;render()};
  q("[data-reset]").onclick=()=>{setting.value=u.dial[4];if(input)input.value=stimulus[4];connected=running=true;render()};
  function save(verified=false){
    if(!running||!connected)return;
    const saved=write(owner(),u,{...(verified?{goalMet:true}:{}),setting:+setting.value,measurements:[...history(),sample].slice(-8),passed:true,sample,sampledAt:Date.now()});
    q("[data-message]").textContent=saved?(verified?"达标！本次读数已保存。":"已保存到本机，可在个人中心查看。"):"无法保存，请检查浏览器存储。";
    list();
  };
  q("[data-save]").onclick=()=>save();
  q("[data-verify]").onclick=()=>{
    const message=q("[data-message]");
    if(input&&+input.value!==stimulus[4]){
      message.textContent="先把"+stimulus[0]+"调回 "+stimulus[4]+" "+stimulus[5]+"，保持测试条件一致。";
      return;
    }
    if(run(+setting.value).reading!==u.trainer.goal){
      message.textContent="当前读数 "+run(+setting.value).reading+"，还未达标。请对照公式调整"+u.dial[0]+"。";
      return;
    }
    save(true);
  };
  q("[data-export]").onclick=()=>download(u.id+".txt",[track.model,u.lab,"外设行为仿真 · 最近 8 次记录",u.formula,...history()].join("\n"));
  q("[data-close]").onclick=()=>dialog.close();
  strip.querySelector("button").onclick=()=>{render();list();dialog.showModal()};
  strip.querySelector("button").click();
}
