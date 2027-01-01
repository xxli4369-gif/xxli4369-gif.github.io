// Course metadata and the visible experiment supply the context. Never read personal notes.
(() => {
  "use strict";
  if(page!=="learn")return;
  const verification=import("/study-evidence.js").catch(()=>null);
  const {tracks,units,lookup,course,launch,practice,trackFor,read}=Academy;
  const star=`<svg xmlns="http://www.w3.org/2000/svg" class="star-art" viewBox="210 201 868 868" aria-hidden="true" focusable="false" fill="#000">
  <defs>
    <mask id="learn-cut" maskUnits="userSpaceOnUse" x="200" y="190" width="900" height="900">
      <rect x="200" y="190" width="900" height="900" fill="#fff"/>
      <path class="star-orbit" fill="#000" d="M440 797 Q704 723 916 577 L949 579 Q723 736 444 822Z"/>
    </mask>
  </defs>
  <path mask="url(#learn-cut)" d="M627 227C611 529 567 610 320 630C563 650 608 742 627 1045C647 742 692 650 935 630C688 610 643 529 627 227Z"/>
  <g class="star-orbit">
    <path d="M728 488C871 428 998 429 1014 484C1028 544 894 632 767 690C894 620 971 541 967 494C962 442 856 445 728 488Z"/>
    <path d="M379 691C243 787 242 846 357 839C470 833 666 748 767 690C654 747 463 817 367 814C282 812 292 760 379 691Z"/>
  </g>
  <g class="star-gaze" fill="#fff">
    <g class="star-blink">
      <ellipse cx="583" cy="598.5" rx="15.4" ry="29.5"/>
      <ellipse cx="670.5" cy="598.5" rx="15.4" ry="29.5"/>
    </g>
  </g>
</svg>`;
  const byId=id=>tracks.find(t=>t.id===id);
  const taskUrl=(u,value)=>u.pcb?Academy.pcb.link(u,value):practice(u,value)?.url||(u.experiment!==false&&u.route?launch(u):null);
  const limit=(n,a,b)=>Math.min(Math.max(n,a),Math.max(a,b));
  const link=(name,url)=>{const a=el("a",name);a.href=url;return a};
  const short=(s,n)=>String(s||"").slice(0,n);
  const button=(name,click)=>{
    const b=el("button",name);b.type="button";b.onclick=click;return b;
  };
  function circuit(track,bit){
    const esp=track.id==="esp32",u=lookup(esp?"led":track.id+"-gpio");
    const pin=esp?"D18":track.pin;
    const reading=esp?(bit?u.dial[6](220):"0.00 mA"):u.trainer.run(bit).reading;
    const low=track.id==="8051",on=parseFloat(reading)>0;
    const resistor=esp?"220 Ω":low?"2.2 kΩ":"1 kΩ";
    const rail=low?"5 V":"GND";
    const volts=esp?3.3:track.volts;
    return {track,u,pin,bit,on,low,reading,resistor,volts,rail,
      summary:track.model+"，"+pin+" 输出 "+bit+"，LED "+(on?"亮":"灭")+"，"+reading+"。"+u.hint};
  }

  // The levels and readings use the same course models as the workbench.
  function comparison(track,ask){
    const hero=$("#learn .study-feature");
    hero.classList.add("chip-hero");
    const box=el("section","","chip-compare");
    hero.querySelector(".study-art").replaceWith(box);
    box.setAttribute("aria-label","GPIO 对照实验");
    box.innerHTML=`<header><strong>GPIO 对照实验</strong><div role="group" aria-label="同时设置两路输出电平"><button aria-pressed="false">写 0</button><button aria-pressed="true">写 1</button></div></header>
      <div class="chip-pair"></div>
      <footer><span>红灯压降按 2 V 估算</span><button>问小芯原理 ↗</button></footer>`;
    const details=el("details","","chip-registers");
    const samples=el("div");
    details.append(el("summary","对照接线与代码"),samples);
    box.append(details);
    const levels=box.querySelectorAll("[aria-pressed]");
    let bit=1,rows=[];
    const holder=box.querySelector(".chip-pair");
    const choices=[track?.id||"stm32",track?.id==="8051"?"stm32":"8051"].map((id,i)=>{
      const side=el("div","","chip-side");
      const select=el("select");
      select.setAttribute("aria-label",i?"右侧芯片":"左侧芯片");
      for(const t of tracks)select.add(new Option(t.name,t.id));
      select.value=id;
      const diagram=el("div","","chip-diagram");
      const info=el("a");
      side.append(select,diagram,info);holder.append(side);
      select.onchange=()=>{
        const other=choices[1-i].select;
        if(select.value===other.value)other.value=rows[i].track.id;
        render();
      };
      return {select,diagram,info};
    });
    function render(){
      rows=choices.map(({select})=>circuit(byId(select.value),bit));
      levels.forEach((b,i)=>b.setAttribute("aria-pressed",String(bit===i)));
      samples.replaceChildren();
      rows.forEach(({u,pin,on,reading,low,rail,resistor,track,volts},i)=>{
        const {diagram,info}=choices[i];
        diagram.dataset.on=String(on);
        diagram.innerHTML=`<svg viewBox="0 0 210 66" aria-hidden="true">
          <g fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">
          <path d="M10 35H48l4 -6 7 12 7 -12 7 12 7 -12 5 6H200"/>
          <circle cx="10" cy="35" r="3" fill="white"/><circle cx="200" cy="35" r="3" fill="white"/>
          </g><text x="67" y="18">${resistor}</text><text x="7" y="58" text-anchor="start">${low?rail:pin}</text><text x="203" y="58" text-anchor="end">${low?pin:rail}</text>
          <circle class="bulb" cx="142" cy="35" r="10"/><circle fill="white" cx="139" cy="32" r="2.8"/></svg>`;
        info.href=course(u);info.textContent=(on?"亮":"灭")+" · "+reading+"  ↗";
        info.title=track.model+" · "+u.hint+" 点击查看接线与原理";
        info.setAttribute("aria-label",info.title+"。"+info.textContent);
        const excerpt=u.trainer?practice(u,bit).code:"pinMode(18, OUTPUT);\ndigitalWrite(18, "+(bit?"HIGH":"LOW")+");";
        const block=el("section");
        block.append(el("strong",track.model+" · "+volts+" V"),el("p",u.hint),
          el("pre",excerpt),link("进入"+track.name+" 点灯课 →",course(u)));
        samples.append(block);
      });
      samples.append(el("small","片段只展示本课设置。实物操作前请核对板卡供电、引脚复用和允许电流。"));
    }
    levels.forEach((b,i)=>b.onclick=()=>{bit=i;render()});
    box.querySelector("footer button").onclick=()=>ask("对照实验里，两个引脚都写 "+bit+"，请按电流方向解释两盏灯的亮灭，并算出电流。");
    render();
    return ()=>rows;
  }

  function localHelp(question,{lesson:u,track,quiz,rows,next,setting,value,trial},selected){
    if(u&&trial&&(question===trial.prompt||/读数|这题|预测|为什么|怎么算/.test(question))){
      return {text:setting+"。"+u.formula+"。"+u.principle,links:[]};
    }
    const related=rows.length&&/对照实验|两盏灯|两个引脚|两块板/.test(question);
    if(related){
      const info=rows.map(r=>r.track.name+" · "+r.pin+" 写 "+r.bit+"，灯"+(r.on?"亮":"灭")+"。"+
        (r.low?"此接法需要引脚输出低电平，电流才会从电源经电阻和 LED 流入引脚。":"此接法需要引脚输出高电平，电流才会经电阻和 LED 流向地。")+
        (r.on?"估算电流 ("+r.volts+" V − 2 V) ÷ "+r.resistor+" ≈ "+r.reading+"。":"当前没有足够的正向压差。"));
      return {text:info.join("\n\n")+"\n\n把输出切换到另一个电平，观察哪盏灯改变。",links:rows.map(r=>r.u)};
    }
    if(u?.pcb&&/检查方法|怎么检查|检查要点/.test(question))return {text:u.hint+"\n\n"+u.task,links:[u]};
    if(u&&/出.{0,6}题|练习题|考考我/.test(question)){
      const [label,min,max,,start,suffix,predict]=u.dial;
      const v=[min,max,start].find(n=>n!==Number(value)&&predict(n)!==predict(value))??min;
      return {text:"换个条件试试。把「"+label+"」调到 "+v+" "+suffix+"，其他条件不变。先预测读数，再去课程里验证。",links:[],
        solution:u.formula+"\n代入 "+v+" "+suffix+"，预测结果为 "+predict(v)+"。"};
    }
    if(u&&quiz&&/答题|自测|选项|选错|我的选择|这道题/.test(question))
      return {text:"你选择了「"+quiz.choice+"」。"+quiz.why+"\n\n再试一次，先说出你判断的依据。",links:[u]};
    if(u&&/本课|参数|当前读数|这节课|这里|实验结果/.test(question))
      return {text:u.principle+"\n\n"+setting+"\n"+u.formula+"\n\n动手试试　"+u.task,links:[u]};
    const query=question.toLowerCase().replaceAll("²","2");
    const family=/pcb|电路板|原理图|硬件设计/.test(query)?Academy.pcb:tracks.find(t=>[t.id,t.name,t.model].some(n=>query.includes(n.toLowerCase()))||t.id==="8051"&&/51单片机|51 单片机/.test(query))||track;
    if(/学习路线|先学|入门|怎么学|从哪|推荐.*课/.test(question)){
      const t=family||byId("esp32"),first=t.lessons.find(l=>!read(selected,l).mastered)||t.lessons[0];
      return {text:t.name+" · "+t.model+"\n建议从「"+first.title+"」开始。"+first.concept+"\n\n"+first.task,
        links:t.lessons.slice(t.lessons.indexOf(first),t.lessons.indexOf(first)+3)};
    }
    const terms=[...new Set(query.match(/[a-z0-9]+/g)||[])];
    for(const pair of query.matchAll(/(?=([\u4e00-\u9fff]{2}))/g))terms.push(pair[1]);
    const hits=units.map(v=>{
      const t=trackFor(v);
      const title=[v.title,v.lab,v.group,t?.name,t?.model,...(v.terms||[]).map(x=>x[0])].join(" ").toLowerCase().replaceAll("²","2");
      const body=[v.principle,v.concept,v.hint,v.formula].join(" ").toLowerCase();
      const score=terms.reduce((sum,s)=>sum+(title.includes(s)?4:body.includes(s)?1:0),0);
      return {v,score:score+(score&&t&&t===family?3:0)+(score&&v===u?2:0)};
    }).filter(h=>h.score>0).sort((a,b)=>b.score-a.score);
    const current=u&&/接线|接法|怎么接|这段|这个|为什么|不亮|如何算/.test(question)&&(!family||family===track);
    const best=current?u:hits[0]?.v;
    if(!best)return {text:"本机课程里没有找到匹配内容。可以换一个芯片型号或知识点，也可以稍后重试在线提问。",links:[u||next].filter(Boolean)};
    const term=best.terms?.find(([k])=>query.includes(k.toLowerCase()));
    const detail=/接线|接法|怎么接|不亮|故障/.test(question)?best.hint||best.task:term?term.join(" · "):best.principle;
    return {text:"《"+best.title+"》\n"+detail+(best.formula?"\n\n"+best.formula:""),links:[best,...hits.map(h=>h.v).filter(v=>v!==best).slice(0,1)]};
  }

  function floatingPet(pet,dialog,signal){
    const on=(target,event,fn)=>target.addEventListener(event,fn,{signal});
    let drag,skip=false,position;
    const key="chip.learning.pet."+(innerWidth<=650?"compact":"wide");
    try{const pos=JSON.parse(localStorage.getItem(key));if(pos?.length===2&&pos.every(Number.isFinite))position=pos}catch{}
    function place(){
      const w=document.documentElement.clientWidth,h=innerHeight,size=pet.offsetWidth;
      const inset=document.querySelector(".top")?.getBoundingClientRect().left||0;
      const x=limit(position?position[0]*w:w-size-(w<=650?16:24),inset+8,w-size-8);
      const y=limit(position?position[1]*h:w<=650?68:h-pet.offsetHeight-26,8,h-pet.offsetHeight-8);
      pet.style.left=x+"px";pet.style.top=y+"px";
      dialog.style.setProperty("--coach-x",limit(x+size/2<(w+inset)/2?x+size+16:x-dialog.offsetWidth-14,inset+10,w-dialog.offsetWidth-10)+"px");
      dialog.style.setProperty("--coach-y",limit(y+size-dialog.offsetHeight,10,h-dialog.offsetHeight-10)+"px");
    }
    on(window,"resize",place);
    if(window.visualViewport){
      const adjust=()=>{
        dialog.style.setProperty("--coach-height",visualViewport.height+"px");
        dialog.style.setProperty("--coach-top",visualViewport.offsetTop+"px");
      };
      on(visualViewport,"resize",adjust);on(visualViewport,"scroll",adjust);adjust();
    }
    on(pet,"pointerdown",e=>{
      if(e.button!==0||!e.isPrimary)return;
      skip=false;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:pet.offsetLeft,top:pet.offsetTop};
      pet.setPointerCapture(e.pointerId);
    });
    on(pet,"pointermove",e=>{
      if(drag?.id!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!skip&&Math.hypot(dx,dy)<6)return;
      skip=true;
      position=[limit((drag.left+dx)/document.documentElement.clientWidth,0,1),limit((drag.top+dy)/innerHeight,0,1)];
      place();
    });
    on(pet,"lostpointercapture",()=>{
      drag=null;
      if(skip)try{localStorage.setItem(key,JSON.stringify(position))}catch{}
    });
    on(pet,"keydown",e=>{
      if(e.key==="Home"){position=null;place();try{localStorage.removeItem(key)}catch{}}
    });
    if(!matchMedia("(prefers-reduced-motion:reduce)").matches)on(document,"pointermove",e=>{
      if(drag||e.pointerType==="touch"||!dialog.hidden)return;
      const r=pet.getBoundingClientRect();
      pet.style.setProperty("--dx",limit((e.clientX-r.x-32)/20,-12,12)+"px");
      pet.style.setProperty("--dy",limit((e.clientY-r.y-32)/22,-10,10)+"px");
    });
    place();
    return {place,wasDrag:e=>e.detail&&skip};
  }

  let destroy;
  function mount({lesson,track,next,account}){
    destroy?.();
    const controller=new AbortController(),{signal}=controller;
    const host=el("div","","learning-coach");
    host.innerHTML=`<button class="learning-pet" aria-label="打开小芯学习助手" title="点击提问，拖动换位置，Home 复位" aria-expanded="false" aria-controls="learning-chat">${star}<span>问小芯</span></button>
      <aside id="learning-chat" role="dialog" aria-label="小芯学习助手" hidden>
        <header><strong>小芯</strong><span>学习助手</span><button data-clear>清空对话</button><button data-close aria-label="关闭小芯">×</button></header>
        <div class="coach-context"></div>
        <div class="coach-log" role="log" aria-live="polite"></div>
        <div class="coach-tools"></div>
        <form><textarea rows="2" aria-label="向小芯提问" maxlength="1200" placeholder="输入你的问题，可连续追问…" required></textarea><button type="submit">发送</button></form>
        <div class="coach-privacy"><label><input type="checkbox" checked> 在线答疑</label><small>发送问题、近期对话及课程数据，不含笔记</small></div>
      </aside>`;
    document.body.append(host);
    const get=s=>host.querySelector(s);
    const mini=document.createElement("template");
    mini.innerHTML=star.replaceAll("learn-cut","coach-icon-cut");
    get("header").prepend(mini.content);
    const pet=get(".learning-pet"),panel=get("#learning-chat"),log=get(".coach-log"),input=get("textarea"),send=get("form button"),online=get("input");
    const scope=lesson?.title||track?.name||"嵌入式芯片";
    // A title can belong to several different MCUs. Keep the transcript visible,
    // but only send context for this particular course or track.
    const scopeId=lesson?"lesson:"+lesson.id:track?"track:"+track.id:"overview";
    const storage="chip.study.chat.v2."+(account?.id||"guest");
    let history=[],quiz=null,generation=0,busy=false,previousFocus;
    try{
      const raw=JSON.parse(sessionStorage.getItem(storage));
      if(Array.isArray(raw))history=raw.filter(m=>m&&["user","assistant"].includes(m.role)&&typeof m.content==="string").slice(-20);
      online.checked=sessionStorage.getItem(storage+".local")!=="1";
    }catch{}
    const remember=()=>{try{sessionStorage.setItem(storage,JSON.stringify(history))}catch{}};
    const privacy=get(".coach-privacy small");
    const notice=()=>privacy.textContent=online.checked?"发送问题、近期对话及课程数据，不含笔记":"仅查本机课程，问题不会发送";
    online.onchange=()=>{notice();try{sessionStorage.setItem(storage+".local",online.checked?"0":"1")}catch{}};
    notice();
    const petUI=floatingPet(pet,panel,signal);
    destroy=()=>{controller.abort();host.remove();generation++};
    function toggle(show){
      if(show&&panel.hidden)previousFocus=document.activeElement;
      panel.hidden=!show;
      pet.setAttribute("aria-expanded",String(show));
      pet.setAttribute("aria-label",show?"收起小芯学习助手":"打开小芯学习助手");
      if(show){
        petUI.place();log.scrollTop=log.scrollHeight;pet.removeAttribute("data-news");
        if(innerWidth>650)input.focus({preventScroll:true});
        else get("[data-close]").focus({preventScroll:true});
      }else (previousFocus?.isConnected?previousFocus:pet).focus({preventScroll:true});
    }
    pet.onclick=e=>{if(!petUI.wasDrag(e))toggle(panel.hidden)};
    get("[data-close]").onclick=()=>toggle(false);
    document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!panel.hidden&&!e.isComposing)toggle(false)},{signal});
    let targetTrial,askedValue;
    const trialLinks=new Map();
    function refreshTrials(){
      for(const [a,refresh] of trialLinks){
        if(!log.contains(a))trialLinks.delete(a);
        else refresh();
      }
    }
    pet.addEventListener("click",refreshTrials,{signal});
    window.addEventListener("pageshow",refreshTrials,{signal});
    const ask=(q,override)=>{
      toggle(true);
      if(busy)return;
      targetTrial=override;askedValue=undefined;showContext();refreshTrials();
      const draft=input.value;
      input.value=q;input.setCustomValidity("");get("form").requestSubmit();
      input.value=draft;
    };
    window.studyCoach.explainTrial=(question,id,trial)=>{
      if(lesson?.id===id&&Number.isFinite(trial?.value))ask(question,{...trial,prompt:question});
    };
    const pair=lesson||track?.pcb?null:comparison(track,ask);
    function snapshot(trial){
      const override=trial?.value??askedValue;
      const value=lesson?(override??Number($("#learn .dial-box input").value)):null;
      const setting=lesson?lesson.dial[0]+" "+(override!=null?value+" "+lesson.dial[5]+"，预测 "+lesson.dial[6](value):
        $("#setting").textContent+"，预测 "+$("#prediction").textContent):"";
      return {lesson,track,quiz:override==null?quiz:null,next,value,setting,trial,rows:pair?.()||[]};
    }
    function showContext(){
      const main=track?.model||"嵌入式芯片";
      get(".coach-context").textContent=lesson?main+" · "+lesson.title+"  /  "+(targetTrial?"本轮题设 · ":askedValue!=null?"提问条件 · ":"")+snapshot(targetTrial).setting:
        track?main+" · "+track.lessons.length+" 节课":"嵌入式芯片 · "+tracks.length+" 条路线 · "+units.length+" 节课";
    }
    const tools=get(".coach-tools");
    function prompts(){
      tools.replaceChildren();
      const questions=lesson?[
        ["讲讲本课","请用一个易懂的例子解释本课的核心原理。"],
        ...(lesson.pcb?[["检查要点","本课的设计怎么检查？请说明易错点。"]]:[]),
        ["分析读数","本课当前读数是怎么算的？换一个参数会发生什么？"],
        quiz?["讲解自测","请结合我在随堂自测中的选择，分析这道题。"]:["出一道题","请根据本课出一道不同的练习题，先不要公布答案。"]
      ]:track?.pcb?[["学习路线","我想学 PCB，从哪一节开始？"],["封装选型","如何核对焊盘与引脚映射？"],["布线检查","DRC 报断路应该如何排查？"]]:[["学习路线","我想学习"+(track?.name||"嵌入式芯片")+"，推荐从哪里开始？"],["对照实验","请解释对照实验中两盏灯的电流和亮灭。"],["动手练习","请推荐一个可动手验证的 GPIO 小实验。"]];
      for(const [label,q] of questions)tools.append(button(label,()=>ask(q)));
    }
    showContext();prompts();
    if(lesson){
      $("#learn .dial-box input").addEventListener("input",()=>{targetTrial=undefined;askedValue=undefined;showContext();refreshTrials()},{signal});
      $(".tutor [data-ask-lesson]").onclick=()=>{
        const question=$(".tutor form input").value.trim();
        if(question)ask(question);else toggle(true);
      };
      $("#learn .lesson").addEventListener("click",e=>{
        const b=e.target.closest("[data-answer],[data-extra-answer]");if(!b)return;
        const item=b.hasAttribute("data-answer")?lesson:lesson.quiz[+b.dataset.quiz];
        quiz={question:item.question,choice:item.options[+(b.dataset.answer??b.dataset.extraAnswer)],why:item.why};
        prompts();
        const selected=quiz;
        const feedback=b.closest(".answers").nextElementSibling;
        feedback.append(button("请小芯讲解",()=>{
          quiz=selected;
          ask("随堂自测中我的选择为什么"+(selected.choice===item.options[item.correct]?"正确":"不对")+"？请分步解释。");
        }));
      },{signal});
      const practiceBox=$("#learn .dial-box");
      const explain=button("请小芯解释当前读数 ↗",()=>ask("本课当前读数如何计算？请逐步代入参数。"));
      explain.className="coach-explain";practiceBox.append(explain);
    }

    function message(m){
      const item=el("article","",m.role==="user"?"coach-user":"coach-answer");
      if(m.role==="assistant")item.append(el("small",m.by||"小芯"));
      item.append(el("p",m.content));
      if(m.role==="assistant"&&typeof m.comparison==="string"){
        const card=el("div","","coach-contrast");
        card.append(el("strong","课程模型 · 输入对照"),el("p",m.comparison),el("small","页面滑块未改动，工作台将使用提问值。"));
        item.append(card);
      }
      if(m.solution&&typeof m.solution==="string"){
        const details=el("details");
        details.append(el("summary","展开计算过程"),el("p",m.solution));
        item.append(details);
      }
      if(m.code&&typeof m.code==="string"){
        const details=el("details");
        details.append(el("summary","查看示例代码"),el("pre",m.code));
        details.append(button("复制代码",async e=>{
          const b=e.currentTarget;
          try{await navigator.clipboard.writeText(m.code);b.textContent="已复制"}catch{b.textContent="请选中代码手动复制"}
        }));
        item.append(details);
      }
      for(const id of Array.isArray(m.links)?m.links:[]){
        const u=lookup(id);if(u)item.append(link((trackFor(u)?.name||"课程")+" · "+u.title+" →",course(u)));
      }
      if(m.lab){
        const u=lookup(m.lab),url=u&&taskUrl(u,m.value);
        if(m.trialId&&u&&Number.isFinite(m.check?.value)){
          const card=el("div","","coach-contrast");
          card.append(el("strong","课程模型 · 单变量对照"),
            el("p","题设　"+m.check.base+"\n对照　"+m.check.comparison),
            el("small","只调整「"+u.dial[0]+"」，其余条件不变。"));
          if(lesson?.id===u.id){
            card.append(button("在课程曲线上查看对照值 →",()=>{
              const dial=$("#learn .dial-box input");
              toggle(false);
              dial.value=m.check.value;
              dial.dispatchEvent(new Event("input",{bubbles:true}));
              dial.dispatchEvent(new Event("change",{bubbles:true}));
              dial.closest(".dial-box").scrollIntoView({block:"center"});
              dial.focus({preventScroll:true});
            }));
          }
          item.append(card);
        }
        if(m.trialId&&u){
          const a=el("a");
          const refresh=()=>{
            const latest=read(account,u).trials?.at(-1);
            const active=Academy.hasExercise(u)&&latest?.id===m.trialId&&latest.value===m.value&&!latest.measuredAt&&
              latest.expected===String(u.dial[6](m.value));
            a.textContent=active?"按本次题设去工作台验证 →":"回到本课预测练习 →";
            a.href=active?Academy.exercise(u,m.value,m.trialId):course(u)+"#trial";
          };
          trialLinks.set(a,refresh);a.onclick=refresh;refresh();item.append(a);
        }else{
          if(url)item.append(link(u.pcb?Academy.pcb.label(u)+" →":"带当前参数做配套实验 →",url));
          if(Academy.hasExercise(u))item.append(link(u.bench?.combined?"去工作台验证电路与设计计算 →":"去工作台自主接线编程 →",Academy.exercise(u,m.value)));
        }
      }
      log.append(item);
      while(log.children.length>20)log.firstElementChild.remove();
      return item;
    }
    function reset(){
      log.replaceChildren();
      if(history.length)history.forEach(message);
      else message({role:"assistant",by:"小芯 · "+scope,content:lesson?
        "正在学「"+scope+"」。可以问我原理、接线、代码，也可以调整参数后让我解释读数。":
        track?.pcb?"可以问我如何选封装、排查断线或检查制板文件，也可以告诉我想设计什么板。":"想从哪块芯片开始？告诉我手边的型号、想做的项目，或直接问一个问题。",links:lesson?[]:[next.id]});
    }
    reset();
    function loading(on){
      busy=on;send.disabled=on;
      tools.querySelectorAll("button").forEach(b=>b.disabled=on);
      pet.toggleAttribute("data-thinking",on);
    }
    get("[data-clear]").onclick=()=>{
      generation++;history=[];input.value="";targetTrial=undefined;askedValue=undefined;trialLinks.clear();showContext();remember();reset();loading(false);input.focus();
    };
    const request=async(q,s)=>{
      const u=s.lesson,t=s.track;
      const board=t?.model||"嵌入式芯片通识";
      const facts=u?[s.setting,s.original&&"页面滑块仍为 "+s.original+"。提问使用独立假设参数。不可把假设值当成页面原值。",u.concept,u.principle,u.formula,u.hint,u.task,
        u.bench&&"默认是 ESP32 接线实验，课程 C 的 SETPOINT 为输入参数。学习页看不到工作台接线、程序或测量结果，不得声称已检测。"+(u.bench.combined?"另需给 LAB_OUT 赋设计计算值。":"不要求 LAB_OUT。")+(s.trial?"":"模型表达式（x 为当前参数） "+u.bench.formula),
        s.quiz&&"最近自测题为"+s.quiz.question+"，学生选择"+s.quiz.choice+"。解析："+s.quiz.why,
        u.pcb&&"电路与 PCB 课程。区分网页仿真与实机，未读取学生板文件。"+(Academy.pcb.code(u,s.value)||""),
        u.trainer&&"本课为理想外设模型。实验片段 "+practice(u,s.value).code]:
        t?.pcb?[t.name,...t.stages.map(x=>x.title+" · "+x.goal),"推荐下一课："+s.next?.title]:["当前实验以 LED 正向压降 2 V 估算。",...s.rows.map(r=>r.summary),t?.platform,
          "可选芯片路线："+tracks.map(x=>x.name).join("、"),"推荐下一课："+s.next?.title];
      const materials=facts.filter(Boolean).flatMap(f=>String(f).match(/[\s\S]{1,350}/g)||[]).slice(0,18);
      // The student's choice describes a prediction, never a measured input or a performed action.
      const explain=s.trial?.prompt===q;
      const constraint="预测题中学生只选择输出读数，输入由系统指定。禁止推断学生填错了输入、如何操作或为什么选错。对照情况只能表述为假设。";
      const question=explain?q+" 只讲已知条件、原理和读数推导。平台自动给出验证步骤，不要提供操作步骤、实测建议、改动接线、额外元件或代码。"+constraint:
        s.original?q+" 请按这次假设的 "+s.setting+" 说明单位换算和计算步骤。页面未改动，不要推测用户以前使用的数值或操作。":q;
      if(s.trial&&!explain)materials.unshift("若追问涉及上一题，请区分题设和学生操作。"+constraint+"原题："+s.trial.prompt);
      const payload={question,study:{topic:scope,board,level:u?.level||"自主学习",materials},
        history:explain?[]:history.filter(m=>!m.local&&m.scopeId===scopeId&&m.trialId===s.trial?.id).slice(-6).map(m=>({role:m.role,content:short(m.content,1600)}))};
      const api=await import("/assistant-provider.js?v=chip3");
      return api.askOnline(payload);
    };
    input.onkeydown=e=>{
      if(e.key==="Enter"&&!e.shiftKey&&!e.isComposing&&e.keyCode!==229){
        e.preventDefault();if(!busy)get("form").requestSubmit();
      }
    };
    get("form").onsubmit=async e=>{
      e.preventDefault();
      const q=input.value.trim();if(!q||busy)return;
      if(/sk-[\w-]{16,}|-----BEGIN [\w ]*PRIVATE KEY/i.test(q)){
        input.setCustomValidity("请移除密钥后再提问");input.reportValidity();return;
      }
      const id=++generation,useOnline=online.checked;
      loading(true);input.value="";
      const evidence=await verification;
      if(generation!==id||signal.aborted)return;
      const query=targetTrial?.prompt===q?null:evidence?.resolveInput(lesson,q);
      if(query){
        targetTrial=undefined;askedValue=query.value;showContext();
      }
      const s=snapshot(targetTrial),user={role:"user",content:q,scope,scopeId,trialId:s.trial?.id};
      if(askedValue!=null){
        const [label,,,,,unit,compute]=lesson.dial;
        const initial=Number($("#learn .dial-box input").value);
        s.original=[label,initial,unit].filter(x=>x!=="").join(" ");
        if(query&&initial!==s.value)s.comparison="页面　"+s.original+" → "+compute(initial)+"\n假设　"+query.setting+" → "+query.reading;
        s.setting="提问假设 · "+s.setting;
      }
      const ref=query?{text:query.error||s.setting+"。\n"+lesson.formula+"。\n"+lesson.principle,links:[]}:localHelp(q,s,account);
      message(user);
      const pending=el("p","小芯正在思考…","coach-pending");log.append(pending);log.scrollTop=log.scrollHeight;
      let data,failed="";
      try{
        if(useOnline&&!query?.error)data=await request(q,s);
      }catch(err){failed=err.message||"暂时无法连接在线服务。"}
      if(generation!==id||signal.aborted)return;
      pending.remove();
      if(s.trial&&data?.text&&/(你|您|学生|同学).{0,18}(填成|填了|设成|设为|接错|弄反|写成|误以为|误把|误将|忽略了|忘记了|混淆了|之所以)|错误原因是|选错是因为/.test(data.text)){
        data=null;
      }
      const explain=s.trial?.prompt===q;
      const precise=explain||query?.reading||/本课当前读数|本课.*读数如何计算/.test(q);
      if(lesson&&precise&&data?.text&&evidence?.conflictsWithReading(data.text,String(lesson.dial[6](s.value))))data=null;
      if(s.original&&data?.text&&evidence?.misstatesOriginal(data.text,s.original))data=null;
      if(explain&&data?.text&&/验证(?:办法|方法|步骤)|万用表|示波器|采样电阻|(?:额外|再|另|加|增加|临时).{0,6}(?:串入|并入|串联|并联|接入)/.test(data.text))data=null;
      const result={role:"assistant",scope,scopeId,trialId:s.trial?.id,content:data?.text||ref.text,
        by:(data?"小芯 · 在线答疑":"本机课程参考")+(lesson&&!query?.error?" · "+s.setting:""),local:!data,
        links:(data&&lesson?[]:ref.links).filter(u=>u!==lesson).map(u=>u.id),lab:query?.error?null:lesson?.id,value:s.value,
        comparison:s.comparison,check:explain?s.trial.check:null,code:explain?null:data?.code?.content,solution:data?null:ref.solution};
      const answer=message(result);
      if(failed){
        const warn=el("div","","coach-warning");
        warn.append(el("span",short(failed,110)),button("重新提问",()=>{
          if(busy||input.value)return;
          if(s.trial)ask(q,s.trial);
          else{targetTrial=undefined;askedValue=undefined;showContext();input.value=q;input.focus()}
        }));
        answer.prepend(warn);
      }
      user.local=!data;
      history=[...history,user,result].slice(-20);
      remember();loading(false);
      if(answer.scrollHeight<log.clientHeight-25)log.scrollTop=log.scrollHeight;
      else log.scrollTop+=answer.getBoundingClientRect().top-log.getBoundingClientRect().top-4;
      if(panel.hidden)pet.setAttribute("data-news","");
    };
    input.oninput=()=>input.setCustomValidity("");
  }
  window.studyCoach={mount};
})();
