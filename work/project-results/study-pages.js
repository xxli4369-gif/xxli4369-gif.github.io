// Uses the shared portal session and icon helpers. All notes and file content are untrusted.
(() => {
  "use strict";
  const {units,lookup,course,launch,esc,read,write,download,pages,review,validDoc,handoff}=Academy;
  const menu=$(".menu-btn"),nav=$("#main-menu");
  function toggle(open){
    menu.setAttribute("aria-expanded",open);
    menu.setAttribute("aria-label",open?"收起导航":"展开导航");
    nav.classList.toggle("opened",open);
    menu.textContent=open?"×":"☰";
  }
  menu.onclick=()=>toggle(!nav.classList.contains("opened"));
  document.addEventListener("click",e=>{if(!menu.contains(e.target))toggle(false)});
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&nav.classList.contains("opened")){toggle(false);menu.focus()}});
  const area=$("#"+page);
  if(!area?.classList.contains("academy"))return;
  const state=u=>read(account,u);
  const save=(u,changes)=>{
    if(write(account,u,changes))return true;
    notify("浏览器存储不可用，请先复制笔记。");return false;
  };
  const params=new URLSearchParams(location.search);
  const done=(u,lab)=>!!state(u)[lab?"passed":"mastered"];
  const date=t=>new Date(t).toLocaleDateString("zh-CN",{month:"numeric",day:"numeric"});
  function artwork(u){
    if(!u.scene)return '<img class="study-part" alt="" src="/parts/'+u.photo+'.webp">';
    const arms=Array.from({length:6},(_,i)=>`<g transform="rotate(${i*60})">
      <path d="M0 0V-39" stroke="#244e77" stroke-width="5"/>
      <circle cy="-39" r="14" stroke="${i%2?"#0779da":"#e47d1a"}" stroke-width="2.6" fill="#f2f9ff"/>
      <path d="m-8 -43 16 8" stroke="#29496b" stroke-width="4" stroke-linecap="round"/>
      <circle cy="-39" r="3" fill="#168dcc"/></g>`).join("");
    const drawing=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-60 -60 120 120">
      <circle r="55" fill="#edf6ff"/><g transform="rotate(30)">${arms}</g>
      <rect x="-14" y="-18" width="28" height="36" rx="7" fill="#0667ce"/>
      <path d="M0 -12 7 2 0 -1 -7 2Z" fill="#fff"/><path d="M-6 9H6" stroke="#84f3d1" stroke-width="3"/></svg>`;
    return '<img class="study-part" alt="" src="data:image/svg+xml,'+encodeURIComponent(drawing)+'">';
  }
  const {path,core,ordered,practice,tracks,trackFor}=Academy;
  const selectedTrack=tracks.find(t=>t.id===params.get("track"));
  const routeFor=t=>"/learn?track="+t.id;
  const trackBar=()=>`<div role="navigation" class="track-bar" aria-label="选择单片机系列">
    <a href="/learn" ${!selectedTrack?'aria-current="page"':""}>全部课程</a>
    ${tracks.slice(0,5).map(t=>`<a href="${routeFor(t)}" ${selectedTrack===t?'aria-current="page"':""}>${t.name}<small>${t.lessons.length}</small></a>`).join("")}
    <select aria-label="全部单片机路线"><option value="">更多系列 · 共 ${tracks.length} 条</option>${tracks.map(t=>`<option value="${t.id}" ${selectedTrack===t?"selected":""}>${t.name} · ${t.lessons.length} 课</option>`).join("")}</select>
    </div>`;
  const num=u=>String(u.order||ordered.indexOf(u)+1).padStart(2,"0");
  const stageOf=u=>path.find(s=>s.lessons.includes(u));
  const poolFor=lab=>lab?units.filter(u=>u.experiment!==false):selectedTrack?.lessons||ordered;
  function suggested(lab){
    const pool=poolFor(lab);
    if(!lab&&!selectedTrack){
      const last=pool.filter(c=>state(c).visited||state(c).passed).sort((a,b)=>state(b).updated-state(a).updated)[0];
      if(last?.track){
        const series=trackFor(last).lessons;
        const resume=!done(last,false)?last:series.find(c=>!done(c,false));
        if(resume)return resume;
      }
    }
    const mainPending=!lab&&!selectedTrack&&core.some(c=>!done(c,false));
    const unfinished=pool.filter(u=>!done(u,lab)&&(!mainPending||core.includes(u)));
    return unfinished.sort((a,b)=>(state(b).updated||0)-(state(a).updated||0))[0]||pool[0]||units[0];
  }
  function intro(title,description,extra=""){
    return '<header class="study-heading"><div><h1>'+title+'</h1><p>'+description+'</p></div>'+extra+'</header>';
  }
  function catalog(lab){
    const pool=poolFor(lab),next=suggested(lab),count=pool.filter(u=>done(u,lab)).length;
    const title=lab?"虚拟实验室":"AI 学习中心";
    const noun=lab?"实验":"课程";
    const stage=stageOf(next),family=!lab&&selectedTrack,focused=family&&family.id!=="esp32",feature=next.track&&trackFor(next);
    area.innerHTML=intro(title,lab?"先观察完整电路，再挑战独立补线。每项实验都能在工作台修改和运行。":family?family.name+" · "+family.model+"　从第一盏灯到综合项目，按顺序学习或直接选择实验。":"选择单片机系列，从看懂引脚、写出第一段程序，到独立完成控制项目。",'<a class="study-progress" href="/profile"><strong>'+count+' / '+pool.length+'</strong> '+(lab?"实验已记录":"自测已通过")+'<progress max="'+pool.length+'" value="'+count+'"></progress></a>')+
    (lab?"":trackBar())+`<section class="study-feature ${lab?"lab-feature":""}">
      <div><span class="kicker">${count===pool.length?"温故知新":state(next).updated?"继续"+noun:count?"下一步":"推荐起点"}　/　${lab?"":feature?feature.name+" · ":stage?"阶段 "+(stage.index+1)+" · ":"拓展 · "}第 ${num(next)} 课</span>
      <h2>${lab?next.lab:next.title}</h2><p>${lab?next.task:next.concept}</p>
      <div class="study-actions">${lab?'<a class="primary" href="'+launch(next)+'">跟做实验　→</a><a class="secondary" href="'+launch(next,true)+'">缺线挑战</a>':'<a class="primary" href="'+course(next)+'">进入课程　→</a><a href="/profile">我的笔记</a>'}</div></div>
      <div class="study-art" aria-hidden="true">
        <svg viewBox="0 0 480 200" fill="none" stroke="currentColor" stroke-width="1.6">
          <path d="M3 98h40V62h48v36h43V62h48v36h92M30 139h81l23-23h128l37 37h92l20-20h73M86 32h89l22 22h87l28-28h95M322 87h52l22-22h82"/>
          <g fill="#fff"><circle cx="30" cy="139" r="5"/><circle cx="86" cy="32" r="5"/><circle cx="407" cy="26" r="5"/><circle cx="391" cy="153" r="5"/><circle cx="396" cy="65" r="5"/></g>
        </svg>
        <img class="study-board" src="/parts/${feature?feature.photo:"esp"}.webp" alt="">${next.photo===(feature?feature.photo:"esp")?"":artwork(next)}
      </div>
    </section>
    ${lab||focused?"":`<section class="mcu-path" aria-label="单片机学习路线">
      <header><h2>单片机学习路线</h2><span>主线已通过 ${core.filter(u=>done(u,false)).length} / ${core.length} 课</span></header>
      <div class="mcu-steps">${path.map(s=>{
        const n=s.lessons.filter(u=>done(u,false)).length;
        return '<button type="button" data-stage="'+s.index+'" aria-pressed="false"><span>0'+(s.index+1)+'</span><strong>'+s.title+'</strong><small>'+n+' / '+s.lessons.length+' 课</small><progress max="'+s.lessons.length+'" value="'+n+'"></progress></button>';
      }).join("")}</div>
    </section>`}
    <div class="study-filter ${family?"track-filter":""}">
     <div class="tabs" aria-label="知识方向"></div>
     <div class="study-inputs"><select aria-label="筛选进度或难度"><option>全部难度</option><option>入门</option><option>基础</option><option>进阶</option><option>综合</option><option>未完成</option><option>已完成</option>${lab?"":"<option>已收藏</option><option>待复习</option>"}</select>
     <label class="search"><input type="search" aria-label="搜索${noun}" placeholder="搜索${noun}、器件或知识点"></label></div>
    </div>
    <div class="study-grid"></div>`;
    if(lab){
      const more=el("section","","scene-shelf");
      more.innerHTML='<h2>空间实验</h2><p>把电路放进动态场景，观察运动与反馈。</p><div class="study-actions">'+
        [["自由搭建","/create?stage=world"],["小车巡航","/car?stage=rover"],["六桨偏航",lookup("rotor-moment").scene],["双轴平衡台","/create?example=balance&stage=world"],["机械臂","/create?example=pca9685&stage=arm"],["水箱反馈","/create?example=relay&stage=tank"]].map(([title,url])=>'<a class="secondary" href="'+url+'">'+title+' ↗</a>').join("")+'</div>';
      area.append(more);
    }
    area.querySelector(".search").prepend(icon("search"));
    const listing=area.querySelector(".study-grid"),search=area.querySelector("input"),filter=area.querySelector(".study-inputs select");
    if(!lab)area.querySelector(".track-bar select").onchange=e=>{
      const track=tracks.find(t=>t.id===e.target.value);
      location.assign(track?routeFor(track):"/learn");
    };
    let group="全部",selected=!lab&&!focused&&path.find(s=>String(s.index+1)===params.get("stage"));
    const steps=Array.from(area.querySelectorAll("[data-stage]"));
    const groups=family?["全部"]:lab?["全部",...new Set(pool.map(u=>u.group))]:["全部","单片机主线","系列课程","拓展专题"];
    const tabs=area.querySelector(".tabs");
    const subject=el("select");
    if(!lab&&!family){
      subject.setAttribute("aria-label","按知识方向筛选");
      subject.add(new Option("全部方向",""));
      for(const name of new Set(pool.map(u=>u.group)))subject.add(new Option(name,name));
      filter.after(subject);
      subject.onchange=render;
    }
    function choose(g,s){
      group=g;selected=s;
      search.value="";filter.selectedIndex=0;subject.value="";
      if(!lab){
        const url=new URL(location.href);
        if(s)url.searchParams.set("stage",s.index+1);else url.searchParams.delete("stage");
        history.replaceState(null,"",url);
      }
      render();
    }
    for(const b of steps)b.onclick=()=>choose("全部",selected===path[b.dataset.stage]?null:path[b.dataset.stage]);
    function render(){
      const term=search.value.trim().toLowerCase(),f=filter.value;
      for(const b of steps)b.setAttribute("aria-pressed",path[b.dataset.stage]===selected);
      for(const t of tabs.children){
        const active=!selected&&t.textContent===group;
        t.classList.toggle("active",active);t.setAttribute("aria-pressed",active);
      }
      const haystack=u=>[trackFor(u)?.name,trackFor(u)?.model,u.group,u.title,u.lab,u.concept,u.photo,u.principle,u.hint,u.route,u.formula,stageOf(u)?.title,core.includes(u)?"单片机 MCU":"",u.experiment!==false||u.program?"ESP32 Arduino":"",...(u.objectives||[]),...(u.terms||[]).flat(),...(u.deep||[]).flat()].join(" ").toLowerCase().replaceAll("²","2");
      const shown=pool.filter(u=>(selected?selected.lessons.includes(u):group==="全部"||group===u.group||group==="单片机主线"&&core.includes(u)||group==="拓展专题"&&!u.track&&!core.includes(u))
        &&(!subject.value||subject.value===u.group)
        &&(f==="全部难度"||u.level===f||f==="未完成"&&!done(u,lab)||f==="已完成"&&done(u,lab)||f==="已收藏"&&state(u).star||f==="待复习"&&state(u).wrong&&!done(u,false))
        &&haystack(u).includes(term.replaceAll("²","2")));
      let previous;
      listing.innerHTML=shown.map(u=>{
        const section=stageOf(u),series=u.track&&trackFor(u);
        const title=series?series.name+" · "+series.model:section?"0"+(section.index+1)+"　"+section.title:"拓展专题";
        const goal=series?series.lessons.length+" 课 · 工作台可运行外设实验":section?.goal||"按需要深入电路设计、信号处理、自动控制和飞行动力学。";
        const heading=!lab&&previous!==title?`<header class="mcu-heading"><h2>${title}</h2><p>${goal}</p></header>`:"";
        previous=title;
        return heading+`<article class="study-tile">
        <div class="tile-line"><span class="number">${num(u)}</span><span>${u.trainer?"外设实验":u.program?"编程实验":u.group}　·　${u.level}</span>
        <span class="tile-state">${done(u,lab)?lab?"已记录 ✓":"已通过 ✓":!lab&&state(u).star?"已收藏":u.minutes+" 分钟"}</span></div>
        <div class="tile-body"><div><h3><a href="${lab?launch(u):course(u)}">${lab?u.lab:u.title}</a></h3>
        <p>${lab?u.task:u.concept}</p></div>${artwork(u)}</div>
        <div class="tile-actions">${lab?'<a href="'+launch(u)+'">跟做实验 →</a><a href="'+launch(u,true)+'">缺线挑战</a><a href="'+course(u)+'">原理</a>':'<a href="'+course(u)+'">学习本课 →</a>'+(u.trainer?'<a href="'+practice(u).url+'">工作台实验 →</a>':u.program?'<a href="'+practice(u).url+'">运行示例</a>':u.scene?'<a href="'+u.scene+'">三维试飞 →</a>':u.experiment===false?(lookup(u.related)?'<a href="'+launch(lookup(u.related))+'">相关实验</a>':'<a href="/lab">虚拟实验室</a>'):'<a href="'+launch(u)+'">进入实验</a>')}</div>
        </article>`}).join("");
      if(!shown.length)empty(listing,"没有匹配的"+noun+"，可以更换关键词或筛选条件。","重置筛选",()=>{search.value="";filter.selectedIndex=0;area.querySelector(".tabs button").click()});
    }
    if(family)tabs.style.display="none";
    for(const g of groups){
      const b=el("button",g);b.setAttribute("aria-pressed",g===group);b.classList.toggle("active",g===group);
      b.onclick=()=>choose(g,null);
      area.querySelector(".tabs").append(b);
    }
    search.oninput=filter.onchange=render;render();
  }
  function lesson(u){
    const series=trackFor(u),scope=series?.lessons||ordered.filter(v=>!trackFor(v));
    const index=scope.indexOf(u),stage=stageOf(u);
    const record=state(u),next=scope[index+1],previous=scope[index-1];
    const [label,min,max,step,start,suffix,compute]=u.dial;
    document.title=u.title+" · 芯创工坊";
    save(u,{visited:true});
    const related=u.experiment===false&&u.related?lookup(u.related):null;
    const labPanel=u.trainer?`<div class="lab-card">${artwork(u)}<span class="kicker">${series.model} · 外设行为仿真</span><h2>${u.lab}</h2><p>${u.task}</p><a class="primary" data-practice>进入工作台实验 →</a><a class="secondary" href="${routeFor(series)}">本系列目录 · ${index+1} / ${scope.length}</a></div>`:u.program?`<div class="lab-card">${artwork(u)}<span class="kicker">ESP32 · Arduino</span><h2>${u.lab}</h2><p>${u.task}</p><a class="primary" data-practice>带入工作台 →</a></div>`:u.scene
      ? `<div class="lab-card">${artwork(u)}<span class="kicker">三维实验　${num(u)}</span><h2>${u.lab}</h2><p>${u.task}</p>
         <a class="primary" data-trial href="${u.scene}">进入六桨试飞 →</a>${u.source?`<a class="secondary" href="${u.source[1]}" target="_blank" rel="noopener noreferrer">${u.source[0]} ↗</a>`:""}</div>`
      : u.experiment===false
      ? `<div class="lab-card">${artwork(u)}<span class="kicker">专业专题　${num(u)}</span><h2>${u.lab}</h2><p>${u.task}</p>${related?`<a class="primary" href="${launch(related)}">相关实验 · ${related.lab} →</a>`:""}<a class="secondary" href="/lab">打开虚拟实验室 →</a></div>`
      : `<div class="lab-card">${artwork(u)}<span class="kicker">配套实验　${num(u)}</span><h2>${u.lab}</h2><p>${u.task}</p>
      <a class="primary" href="${launch(u)}">进入工作台　→</a>
      <a class="secondary" href="${launch(u,true)}">尝试缺线挑战</a></div>`;
    area.innerHTML=`<div class="study-crumb"><a href="/learn">← AI 学习中心</a>　/　${u.trainer?'<a href="'+routeFor(series)+'">'+series.name+'</a>':stage?'<a href="/learn?stage='+(stage.index+1)+'">阶段 '+(stage.index+1)+' · '+stage.title+'</a>':u.group}　/　第 ${num(u)} 课</div>
    <div class="study-columns"><article class="lesson">
     <div class="tile-line"><span class="kicker">${u.level}　·　约 ${u.minutes} 分钟</span>${u.trainer?'<a class="mobile-launch" data-practice>工作台实验 →</a>':u.scene?'<a class="mobile-launch" data-trial href="'+u.scene+'">三维试飞 →</a>':u.experiment===false?'<a class="mobile-launch" href="/lab">虚拟实验室 →</a>':'<a class="mobile-launch" href="'+launch(u)+'">动手实验 →</a>'}</div>
     <h1>${u.title}</h1><p class="lead">${u.concept}</p>
     ${u.id==="mcu-boards"?'<div class="study-actions">'+tracks.map(v=>'<a href="'+routeFor(v)+'">'+v.name+' →</a>').join("")+'</div>':""}
     ${u.objectives?.length?`<section class="study-goals"><h2>你将学会</h2><ul>${u.objectives.map(x=>'<li>'+x+'</li>').join("")}</ul></section>`:""}
     <h2>工作原理</h2><p>${u.principle}</p>
     ${u.terms?.length?`<section class="study-terms"><h2>关键术语</h2><dl>${u.terms.map(([term,description])=>'<div><dt>'+term+'</dt><dd>'+description+'</dd></div>').join("")}</dl></section>`:""}
     ${(u.deep||[]).map(([heading,body])=>`<section class="study-deep"><h2>${heading}</h2><p>${body}</p></section>`).join("")}
     <section class="dial-box"><div class="dial-read"><div><span class="kicker">理想模型 · 拖动试算</span><h3>${label}</h3></div><output id="prediction"></output></div>
      <label><input type="range" aria-label="${label}" min="${min}" max="${max}" step="${step}" value="${start}"><strong id="setting"></strong></label>
      <code>${u.formula}</code>
      <figure class="relation"><svg role="img" aria-label="拖动滑块查看输入与预测值的关系" viewBox="0 0 360 92">
        <defs><pattern id="guide-grid" width="43" height="19" patternUnits="userSpaceOnUse" x="8" y="8"><path d="M0 19V0H43" fill="none" stroke="#ccdcf2" stroke-width=".9"/></pattern></defs>
        <rect width="344" height="76" x="8" y="8" fill="url(#guide-grid)" stroke="#d7e5f6"/>
        <path id="curve" stroke="#0b70ec" fill="none" stroke-width="2"/>
        <path id="guide-to-value" fill="none" stroke="#337fd4" stroke-width="1.5" stroke-dasharray="3 3"/>
        <circle id="curve-dot" fill="#0964df" stroke="white" stroke-width="2.5" r="5.7"/>
      </svg><figcaption><span>${min} ${suffix}</span><span>${label} →</span><span>${max} ${suffix}</span></figcaption></figure>
      ${u.sceneAngle?'<div class="study-actions"><a class="primary" data-trial></a></div>':""}</section>
     ${u.trainer?`<section class="mcu-code"><h2>工作台实验 · ${u.trainer.signal}</h2><p>${u.hint}</p><pre><code></code></pre><p>随滑块更新配置示意。工作台按本课外设模型运行，不编译完整固件。</p><a class="primary" data-practice>带入参数做实验 →</a></section>`:u.program?`<section class="mcu-code"><h2>动手写程序</h2><p>${u.task}</p><pre><code></code></pre><a class="primary" data-practice>带入工作台 →</a></section>`:""}
     ${u.example?`<section class="study-example"><h2>例题拆解</h2><h3>${u.example.title}</h3><ol>${u.example.steps.map(s=>'<li>'+s+'</li>').join("")}</ol><p class="example-result"><strong>结论</strong>　${u.example.result}</p></section>`:""}
     ${u.pitfalls?.length?`<section class="study-pitfalls"><h2>常见误区</h2><ul>${u.pitfalls.map(x=>'<li>'+x+'</li>').join("")}</ul></section>`:""}
     <h2>随堂自测</h2><p>${u.question}</p>
     <div class="answers">${u.options.map((o,i)=>'<button data-answer="'+i+'"><b>'+"ABC"[i]+'</b>'+o+'</button>').join("")}</div>
     <p class="feedback" role="status">${record.mastered?"上次已通过。"+u.why:""}</p>
     ${(u.quiz||[]).map((x,qi)=>`<section class="study-quiz"><p class="kicker">进阶自测　${qi+1}</p><p>${x.question}</p><div class="answers" data-quiz="${qi}">${x.options.map((o,i)=>'<button type="button" data-extra-answer="'+i+'" data-quiz="'+qi+'"><b>'+"ABC"[i]+'</b>'+o+'</button>').join("")}</div><p class="feedback" data-extra-feedback="${qi}" role="status"></p></section>`).join("")}
     <div class="tutor"><h2>小芯答疑</h2>
      <p data-tutor-mode>本机指引 · 按问题检索课程和接线提示</p>
      <form><input aria-label="输入课程问题" placeholder="例如，为什么要串联电阻？" maxlength="500" required><button class="secondary">查找解答</button></form>
      <label class="online-opt" hidden><input type="checkbox"> 使用在线 AI，发送问题和本课原理</label>
      <div class="tutor-reply" role="status"></div></div>
     <div class="tile-actions">${previous?'<a href="'+course(previous)+'">← 上一课</a>':""}<a href="${next?course(next):"/profile"}">${next?"下一课 · "+next.title:"查看学习记录"} →</a></div>
    </article><aside class="study-side">
      ${labPanel}
      <div class="side-note"><div class="tile-line"><h3>学习笔记</h3><button id="star"></button></div>
      <textarea maxlength="3000" placeholder="记下预测、疑问或新的想法…" aria-label="学习笔记"></textarea><small role="status">保存在当前浏览器</small></div>
    </aside></div>`;
    const dial=area.querySelector('input[type="range"]');
    if(u.trainer&&record.setting!=null)dial.value=practice(u,record.setting).value;
    const value=x=>u.id==="button"?x:parseFloat(compute(u.trainer?Math.round(x):x));
    const low=Math.min(value(min),value(max)),range=Math.abs(value(max)-value(min))||1;
    const point=x=>[8+344*(x-min)/(max-min),84-76*(value(x)-low)/range];
    const count=Math.min(172,Math.round((max-min)/step));
    const samples=Array.from({length:count+1},(_,i)=>point(min+(max-min)*i/count));
    $("#curve").setAttribute("d",u.id==="button"?"M8 84H352V8":"M"+samples.join("L"));
    dial.oninput=()=>{
      const v=+dial.value,[x,y]=point(v);
      if(u.program||u.trainer){
        const exercise=practice(u,v);
        $(".mcu-code code").textContent=exercise.code;
        for(const a of area.querySelectorAll("[data-practice]"))a.href=exercise.url;
      }
      $("#prediction").textContent=compute(v);$("#setting").textContent=dial.value+" "+suffix;
      if(u.sceneAngle)for(const link of all("[data-trial]")){
        link.href=u.scene+"&tilt="+v;
        link.textContent="带入 "+v+"° 试飞 →";
      }
      $("#curve-dot").setAttribute("cx",x);$("#curve-dot").setAttribute("cy",y);
      $("#guide-to-value").setAttribute("d","M8 "+y+"H"+x+"V84");
    };
    dial.oninput();
    if(u.trainer)dial.onchange=()=>save(u,{setting:+dial.value});
    for(const b of all("[data-answer]"))b.onclick=()=>{
      const ok=+b.dataset.answer===u.correct;
      for(const other of all("[data-answer]"))other.className=other===b?(ok?"yes":"no"):"";
      $(".feedback").textContent=(ok?"正确。":"再想一想。")+u.why;
      save(u,ok?{mastered:true,wrong:false}:{wrong:true,mastered:false});
    };
    for(const b of all("[data-extra-answer]"))b.onclick=()=>{
      const qi=+b.dataset.quiz,item=u.quiz[qi],ok=+b.dataset.extraAnswer===item.correct;
      for(const other of all('[data-extra-answer][data-quiz="'+qi+'"]'))other.className=other===b?(ok?"yes":"no"):"";
      area.querySelector('[data-extra-feedback="'+qi+'"]').textContent=(ok?"正确。":"再想一想。")+item.why;
      if(ok)save(u,{quizCorrect:[...new Set([...(state(u).quizCorrect||[]),qi])]});
    };
    const note=area.querySelector("textarea"),star=$("#star");
    note.value=record.note||"";note.oninput=()=>{$(".side-note small").textContent=save(u,{note:note.value})?"笔记已保存到本机":"保存失败"};
    const renderStar=()=>{star.textContent=state(u).star?"★ 已收藏":"☆ 收藏";star.setAttribute("aria-pressed",!!state(u).star)};
    star.onclick=()=>{save(u,{star:!state(u).star});renderStar()};renderStar();
    tutor(u);
  }
  function tutor(u){
    const form=$(".tutor form"),reply=$(".tutor-reply"),online=$(".online-opt input");
    if(pages)import("/assistant-provider.js?v=public2").then(m=>{
      if(m.onlineAvailable)$(".online-opt").hidden=false;
    }).catch(()=>{});
    else vault.request("/api/assistant/status").then(r=>{
      if(r.enabled)$(".online-opt").hidden=false;
    }).catch(()=>{});
    online.onchange=()=>{
      form.querySelector("button").textContent=online.checked?"提问":"查找解答";
      $("[data-tutor-mode]").textContent=online.checked?"在线回答请结合数据手册核对，勿输入个人信息。":"本机指引 · 按问题检索课程和接线提示";
    };
    form.onsubmit=async e=>{
      e.preventDefault();const q=form.querySelector("input").value.trim();if(!q)return;
      const submit=form.querySelector("button");
      let fallback="";
      if(online.checked){
        submit.disabled=true;reply.textContent="正在查询…";
        try{
          const board=u.trainer?trackFor(u).model:"ESP32";
          const data={question:"学生正在学习《"+u.title+"》。请按"+u.level+"程度讲解，给出一个可验证的小练习，区分网页演示和实物操作。"+u.principle+" 学生提问 "+q,context:{project:u.title,environment:board==="ESP32"?"Arduino IDE":"",model:board==="ESP32"?"esp":"",board}};
          const result=pages?await (await import("/assistant-provider.js?v=public2")).askOnline(data):await vault.request("/api/assistant/chat","POST",data);
          if(result.text){reply.textContent=result.text;return}
        }catch(e){fallback=pages?e.message:"在线服务暂不可用。"}finally{submit.disabled=false}
      }
      if(/^(?:请问|这里|这个实验|本课|请教我)?(?:怎么接线|如何接线|怎么接|接线|接法)[？?。]*$/.test(q)){
        const wiring=lookup(u.related)||u;
        reply.textContent=fallback+"本机参考 · "+wiring.lab+"\n"+(wiring.hint||wiring.task);
        return;
      }
      const term=u.terms?.find(([word])=>q.toLowerCase().includes(word.toLowerCase()));
      if(term&&/是什么|什么意思|解释|含义/.test(q)){
        reply.textContent=fallback+term[0]+" · "+term[1]+"。\n"+u.deep[0][1];
        return;
      }
      const terms=q.toLowerCase().match(/[a-z0-9]+/g);
      const words=[...(terms||[]).filter(Boolean),...Array.from(q.matchAll(/(?=([\u4e00-\u9fff]{2}))/g),m=>m[1])];
      const best=units.map(v=>{
        const t=[v.title,v.lab,v.concept,v.principle,v.hint,v.photo,v.formula,...(v.objectives||[]),...(v.terms||[]).flat(),...(v.deep||[]).flat()].join(" ").toLowerCase();
        return [v,words.reduce((sum,word)=>sum+Number(t.includes(word)),v===u ? 0.3 : v.track&&v.track===u.track ? 0.1 : 0)];
      }).sort((a,b)=>b[1]-a[1])[0][0];
      reply.textContent=fallback+"本机参考 · "+best.title+"\n"+(/接线|引脚|不亮|故障|怎么接|没反应|接法/.test(q)?best.hint||best.task:/公式|计算|多少/.test(q)?best.formula+"\n"+best.why:best.principle);
      const link=el("a","查看"+best.title+" →");link.href=course(best);reply.append(link);
    };
  }

  function profile(){
    const records=units.filter(u=>state(u).updated).sort((a,b)=>state(b).updated-state(a).updated);
    const stats=[["自测通过","mastered"],["实验记录","passed"],["待复习","wrong"],["收藏","star"]];
    area.innerHTML=intro("个人中心",pages?"公开预览 · 学习记录仅保存在当前浏览器，项目可通过 JSON 文件带走。":account?esc(account.phone)+" · 项目保存在账号中，学习记录保存在本机。":"访客 · 学习记录保存在本机，登录后可以保存项目。",
      pages?'<a class="secondary" href="/projects">打开项目文件</a>':'<button class="secondary" id="auth-link">'+(account?"管理账号":"登录 / 注册")+"</button>")+
      '<div class="study-stats">'+stats.map(([label,key])=>'<div><strong>'+records.filter(u=>state(u)[key]).length+'</strong>'+label+'</div>').join("")+'</div>'+
      '<div class="study-heading"><h2>学习足迹</h2><a class="primary" href="'+course(suggested(false))+'">继续学习 →</a></div>'+
      '<div class="study-records"></div><div class="study-actions"><button data-backup class="secondary">导出学习笔记</button><button data-reset>清除本机学习记录</button></div>';
    if($("#auth-link"))$("#auth-link").onclick=openAuth;
    const recordsBox=$(".study-records");
    if(!records.length)empty(recordsBox,"还没有学习记录，从第一个实验开始吧。","进入虚拟实验室","/lab");
    for(const u of records){
      const d=state(u),tags=[d.goalMet&&"达标练习通过",d.star&&"已收藏",d.wrong&&"待复习",d.mastered&&"自测通过",d.passed&&"实验已记录"].filter(Boolean);
      const item=el("section");item.innerHTML=`<div class="tile-line"><span class="number">${num(u)}</span><h3><a href="${course(u)}">${u.track?trackFor(u).name+" · ":""}${u.title}</a></h3><span>${date(d.updated)}</span></div>
      <p>${tags.join("　·　")||"已浏览"}</p>${d.note?"<p>笔记　"+esc(d.note)+"</p>":""}${d.observation?"<p>观察　"+esc(d.observation)+"</p>":""}
      ${d.sample?"<p>采样　"+esc(d.sample)+"</p>":""}<a href="${u.trainer?practice(u,d.setting).url:u.scene||launch(u)}">${u.lab} →</a>`;
      recordsBox.append(item);
    }
    const reviewKey="xinchuang.review.v1."+(account?.id||"visitor");
    let mistakes={};try{mistakes=JSON.parse(localStorage.getItem(reviewKey))||{}}catch{}
    const ranked=[["供电与极性","led"],["总线与寻址","i2c"],["程序与引脚","button"],["线路连通","divider"]].filter(([n])=>mistakes[n]>0).sort(([a],[b])=>mistakes[b]-mistakes[a]);
    if(ranked.length){
      const panel=el("section","","scene-shelf");
      panel.innerHTML="<h2>小芯推荐练习</h2><p>按主动诊断中各类问题出现的次数推荐，点击练习排查方法。</p><div class='study-actions'>"+
        ranked.map(([key,id])=>'<a class="secondary" href="'+launch(lookup(id),true)+'">'+key+' · '+Number(mistakes[key])+' 次 →</a>').join("")+"</div>";
      $(".study-stats").after(panel);panel.style.marginBottom="24px";
    }
    $("[data-backup]").disabled=!records.length;
    $("[data-reset]").disabled=!records.length&&!ranked.length;
    $("[data-backup]").onclick=()=>download("芯创工坊-学习笔记.txt",records.map(u=>{
      const d=state(u);return [trackFor(u)?.model,u.title,u.formula,d.note,u.lab,d.sample,d.observation].filter(Boolean).join("\n");
    }).join("\n\n"));
    $("[data-reset]").onclick=()=>{
      if(!confirm("清除当前身份在此浏览器的学习笔记、诊断统计、测验和实验记录？此操作无法撤销。"))return;
      localStorage.removeItem("xinchuang.review.v1."+(account?.id||"visitor"));
      for(const u of units)localStorage.removeItem("xinchuang.learn.v1."+(account?.id||"visitor")+"."+u.id);
      profile();
    };
  }
  function team(){
    area.innerHTML=intro("团队协作","通过项目文件交接接线与代码。队友可以查看改动、分配任务，再带着评审记录继续创作。",'<a class="primary" href="/create?collaborate=1">实时多端协同 →</a>')+
    `<div class="team-stage">
      <section><span class="kicker">01　选择项目</span><h2>打开队友的工作台文件</h2>
      <p>从工作台的「项目」菜单导出 JSON。文件只在本机处理，请自行把副本发给队友。如需实时接收读数、遥控和项目接续，请使用上方「实时多端协同」。</p>
      <label class="upload-box">打开项目或交接文件<input type="file" id="team-file" accept=".json,application/json"></label>
      <p id="team-name" role="status"></p>
      <label hidden class="upload-box" id="compare">选择另一版对比<input type="file" accept=".json,application/json"></label>
      <p id="changes" role="status"></p></section>
      <section><span class="kicker">02　分工与评审</span><h2>记录下一步</h2>
      <p>添加负责人和任务，完成后勾选。导出的交接文件包含当前项目和任务，可直接在工作台打开。</p>
      <form id="review"><input maxlength="30" placeholder="负责人" aria-label="负责人" required>
      <input maxlength="600" placeholder="例如，复核 OLED 接线" aria-label="评审任务" required><button class="secondary">添加</button></form>
      <div id="task-list"></div>
      <div class="study-actions"><button class="primary" id="take">进入工作台 →</button><button class="secondary" id="share">导出交接文件</button></div>
      <p>交接前请移除代码中的密码、密钥和隐私信息。</p></section>
    </div>`;
    let doc=null,notes=[];
    const render=()=>{
      $("#take").disabled=$("#share").disabled=!doc;
      $("#compare").hidden=!doc;$("#task-list").replaceChildren();
      for(const [i,t] of notes.entries()){
        const row=el("div"),label=el("label"),toggle=el("input");toggle.type="checkbox";toggle.checked=t.done;
        toggle.onchange=()=>{t.done=toggle.checked;render()};
        label.append(toggle,el("span",t.author+" · "+t.text));
        row.append(label,action("移除",()=>{notes.splice(i,1);render()}));$("#task-list").append(row);
      }
    };
    render();
    const load=async(input,compare)=>{
      const f=input.files[0];if(!f)return;input.value="";
      try{
        if(f.size>32*1024*1024)throw Error();
        const other=JSON.parse(await f.text());if(!validDoc(other))throw Error();
        if(compare){
          const delta=(a,b)=>{const diff=new Map();for(const k of a)diff.set(k,(diff.get(k)||0)+1);for(const k of b)diff.set(k,(diff.get(k)||0)-1);
            const counts=[...diff.values()];return "新增 "+counts.reduce((s,n)=>s+Math.max(n,0),0)+"，移除 "+counts.reduce((s,n)=>s+Math.max(-n,0),0)};
          const parts=d=>d.parts.map(p=>p.key),wires=d=>d.wires.map(w=>w.slice().sort().join(" ↔ "));
          $("#changes").textContent="相对「"+other.name+"」，当前项目器件"+delta(parts(doc),parts(other))+"。按端点编号对比，导线"+delta(wires(doc),wires(other))+"。程序草稿"+(JSON.stringify(doc.drafts)===JSON.stringify(other.drafts)?"相同。":"有改动。");return;
        }
        if(doc&&!confirm("要用新项目替换当前交接内容吗？请先导出需要保留的任务。"))return;
        notes=[...review(other.review),...(!doc?notes:[])].slice(-50);doc=other;
        $("#team-name").textContent=doc.name+" · "+doc.parts.length+" 个器件 · "+doc.wires.length+" 条导线";
        $("#changes").textContent="";render();
      }catch{notify("无法识别，请选择 32 MB 以内的工作台项目 JSON。")}
    };
    $("#team-file").onchange=e=>load(e.target,false);$("#compare input").onchange=e=>load(e.target,true);
    $("#review").onsubmit=e=>{
      e.preventDefault();const [a,b]=e.target.elements;if(!a.value.trim()||!b.value.trim())return;
      if(notes.length>=50)return notify("一个文件最多记录 50 条任务。");
      notes.push({author:a.value.trim(),text:b.value.trim(),done:false});b.value="";render();
    };
    $("#take").onclick=()=>{try{handoff({...doc,review:notes})}catch(e){notify(e.message)}};
    $("#share").onclick=()=>download(doc.name+"-交接.json",JSON.stringify({...doc,review:notes},null,2),"application/json");
  }
  function open(){
    const u=lookup(params.get("lesson"));
    if(page==="learn"&&u)return lesson(u);
    if(page==="team")return team();
    if(page==="profile")return profile();
    catalog(page==="lab");
  }
  ready.then(()=>{
    open();
    window.addEventListener("account-update",()=>{if(page!=="team")open()});
  });
})();
