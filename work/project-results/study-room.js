import {memory,consent,consentText,recommend,urlFor,variation} from "./study-data.js";
import {mountTrial,trialStats,reviewList,exportTrials} from "./study-trial.js";

const subjects=[
  ["单片机学院","mcu-first mcu-boards mcu-power mcu-blink mcu-register mcu-states mcu-port"],
  ["电子电路基础","led ohm-power series-parallel rc-time-constant diode-basics bjt-switch mosfet-thermal opamp-feedback ldo-thermal buck-duty"],
  ["传感器与执行器","divider adc sensor-calibration error-budget weather servo motor step pump"],
  ["通信协议","uart-frame spi-bus i2c ble wifi stm32-uart 8051-uart"],
  ["PCB 设计","pcb"],
  ["嵌入式操作系统","mcu-rtos mcu-millis timer-interrupt mcu-irq mcu-memory mcu-dma mcu-watchdog stm32-dma"],
  ["控制算法","sampling-aliasing digital-filter pid-basics pump pwm stm32-alarm"],
  ["机器人技术","gear-ratio motor step servo rover rotor-thrust rotor-vector rotor-moment rotor-response"]
];
const challenges=[
  ["跨芯片点灯","比较两块板的限流电阻和 LED 方向，用电流方向解释为什么亮灯电平不同。","stm32-gpio","8051-gpio"],
  ["测量与标定","先读两组电压，再用分压器代替旋钮。说明 ADC 读数如何随光照变化。","adc","divider"],
  ["共享总线","让 OLED 显示读数，再换成气象站，确认屏幕地址和传感器采样间隔。","i2c","weather"],
  ["机械运动","先改变电机转速，再完成双轮差速实验。解释两轮速度差如何决定转向。","motor","rover"],
  ["自动控制","先观察阈值开关，改用另一种主控实现报警，验证等于阈值时的行为。","pump","stm32-alarm"],
  ["从原理到制板","绘制最小电路、检查封装与连通性，再在工作台验证外部负载。","pcb-project","led"]
];
const {ordered,course,read,write,lookup,tracks,trackFor,esc}=Academy;
const link=(u,text=u.title)=>'<a href="'+esc(course(u))+'">'+esc(text)+" →</a>";
const dates=d=>d?new Date(d).toLocaleDateString("zh-CN"):"";
const courseRows=list=>list.map(u=>'<div class="room-item">'+link(u)+'<small>'+esc(trackFor(u)?.name||u.group)+"</small></div>").join("");
function practice(owner,u,solo){
  const fallback=lookup(u.related);
  const related=u.trainer||u.program||u.pcb||u.route?u:fallback?.route?fallback:lookup("led");
  return urlFor(solo?u:related,owner,solo);
}
function lessonFlow(area,user,u){
  const flow=document.createElement("section");
  flow.className="room-flow";
  const record=read(user,u),other=variation(u),linked=lookup(u.related);
  const task=u.trainer||u.program||u.route||u.pcb?u:linked?.route?linked:null;
  const path=task?practice(user,u,false):"/create";
  const first=task===u?path:path+(path.includes("?")?"&":"?")+"fromLesson="+encodeURIComponent(u.id);
  const prompt="先预测 "+u.dial[0]+" 改变时的输出，再用实验解释差异。";
  const hand=task?(u.pcb?"开始设计":u.trainer?"自主接线编程":u.program?"练习程序":"进入配套实验"):"自主接线编程";
  const topic=[trackFor(u)?.model,u.title].filter(Boolean).join(" ");
  flow.innerHTML=`<div class="room-row"><strong>本课实验路径</strong><a href="#trial">预测练习 ↓</a><a href="/knowledge?q=${encodeURIComponent(topic)}" target="_blank" rel="noopener">查本课资料 ↗</a></div>
    <div class="room-row lesson-workbench"><a class="room-primary" data-lesson-workbench>工作台 · 接线实验 →</a><small>${u.bench?.combined?"先接线通电，再用程序核算设计参数":"自己接线、编写程序并虚拟烧录"}</small>${u.bench?'<a data-calculation>单独练习公式 →</a>':""}</div>
    <ol>${["学习知识","原理演示","预测结果",u.pcb?"绘制电路":"自己接线","编写程序","烧录运行","小芯检查","独立变式","报告复习"].map((title,i)=>'<li><b>'+(i+1)+'</b>'+title+'</li>').join("")}</ol>
    <details><summary>记录预测，开始实验</summary>
      <label>${esc(prompt)}<input data-forecast maxlength="500" placeholder="写下输入条件、预期输出和理由"></label>
      <p data-saved role="status">预测会随本课保存到当前浏览器。</p>
      <div class="room-row"><a class="room-primary" href="${esc(first)}" data-room-go>${hand} →</a>
      <a href="${esc(practice(user,other,true))}">独立变式 · ${esc(other.title)} ↗</a></div>
      <p>${u.bench?"工作台使用课程 C 子集与等效模型，接线后打开实验手册查看可用变量。材料特性和制造工艺需另行实测。":"进入工作台后可在实验助教中逐级查看提示、采集读数并导出报告。"}</p>
      <label>复盘与复习<input data-lesson-review maxlength="600" placeholder="我的预测和测量差异来自哪里？"></label>
      <div class="room-row"><button data-finish>保存复盘</button><button data-notes-report>导出本课报告</button></div>
    </details>`;
  const q=s=>flow.querySelector(s),input=q("[data-forecast]"),review=q("[data-lesson-review]");
  input.value=record.prediction||"";review.value=record.reviewText||"";
  const save=()=>{q("[data-saved]").textContent=write(user,u,{prediction:input.value,reviewText:review.value})?"已保存在本机课程记录中":"本机存储失败，请先导出报告。"};
  input.oninput=review.oninput=q("[data-finish]").onclick=save;
  q("[data-notes-report]").onclick=()=>{
    const d=read(user,u);
    Academy.download(u.title+"-学习记录.txt",[u.title,u.task,u.formula,"预测　"+input.value,
      "实验记录　"+(d.sample||d.observation||"未记录"),"学习笔记　"+(d.note||""),"复盘　"+review.value].join("\n"));
  };
  const dial=area.querySelector('input[type="range"]');
  const refresh=()=>{
    q("[data-lesson-workbench]").href=Academy.exercise(u,dial?.value);
    if(u.bench)q("[data-calculation]").href=Academy.exercise(u,dial?.value)+"&mode=calc";
    if(!task)q("[data-room-go]").href=Academy.exercise(u,dial?.value);
    if(dial&&(u.program||u.trainer||u.pcb))q("[data-room-go]").href=u.pcb?Academy.pcb.link(u,+dial.value):
      Academy.practice(u,+dial.value)[u.trainer?"exercise":"url"];
  };
  refresh();
  dial?.addEventListener("input",refresh);
  area.querySelector(".lesson .lead").after(flow);
  mountTrial(user,u);
}
function frequent(list){
  const counts=new Map();
  for(const word of list)counts.set(word,(counts.get(word)||0)+1);
  return [...counts].sort((a,b)=>b[1]-a[1]).slice(0,6).map(([word,n])=>esc(word)+" × "+n).join("　")||"暂无记录";
}
export function mountRoom(area,user,u,track){
  if(u)return lessonFlow(area,user,u);
  const room=document.createElement("section");room.className="learning-room";
  const state=u=>read(user,u),history=ordered.filter(u=>state(u).updated).sort((a,b)=>state(b).updated-state(a).updated);
  const last=history.find(u=>state(u).visited||state(u).passed)||lookup("mcu-first");
  const mistakes=history.filter(u=>state(u).needsReview);
  const cards=memory(user).read(),rec=recommend(user);
  const stats=trialStats(user,ordered);
  if(stats.due.length){
    rec.lesson=stats.due[0].u;
    rec.reason="上次预测有误或已到复习日，换个参数再试。";
  }
  const nav=["今日学习","我的实验记录","我的错题本","学习能力分析","综合项目挑战"];
  room.innerHTML=`<div class="room-nav">${nav.map((t,i)=>'<button data-section="'+i+'">'+t+'</button>').join("")}<a href="/knowledge">我的知识库 ↗</a></div>
    <div data-room-view></div>`;
  const view=room.querySelector("[data-room-view]");
  const choose=(i)=>{
    for(const b of room.querySelectorAll("[data-section]"))b.setAttribute("aria-pressed",String(+b.dataset.section===i));
    if(i===0){
      view.innerHTML=`<div class="today-grid">
        <article><small>${history.length?"继续上次学习":"推荐起点"}</small>${link(last)}<p>${esc(trackFor(last)?.name||last.group)}　${esc(last.level)}</p></article>
        <article><small>小芯推荐任务</small>${stats.due.length?'<a href="'+esc(course(rec.lesson))+'#trial">'+esc(rec.lesson.title)+' →</a>':link(rec.lesson)}<p>${esc(rec.reason)}</p></article>
        <article><small>待复习知识 · ${new Set([...mistakes,...stats.due.map(t=>t.u)]).size} 课</small>${mistakes.length?link(mistakes[0]):stats.due.length?'<button data-review>查看到期练习 →</button>':'<button data-challenge>尝试独立挑战 →</button>'}<p>${mistakes.length||stats.due.length?"重新作答，找出容易混淆的步骤":"完成随堂自测后可在这里复习"}</p></article>
      </div>
      <div class="room-subjects">${subjects.map(([name],j)=>'<button data-subject="'+j+'">'+name+'</button>').join("")}</div>
      <div data-topics hidden></div>`;
      const topics=view.querySelector("[data-topics]");
      view.querySelector("[data-challenge]")?.addEventListener("click",()=>choose(4));
      view.querySelector("[data-review]")?.addEventListener("click",()=>choose(2));
      for(const button of view.querySelectorAll("[data-subject]"))button.onclick=()=>{
        const index=+button.dataset.subject;
        const show=button.getAttribute("aria-pressed")!=="true";
        for(const b of view.querySelectorAll("[data-subject]"))b.setAttribute("aria-pressed",String(b===button&&show));
        topics.hidden=!show;
        if(!show)return;
        const ids=subjects[index][1];
        topics.innerHTML=(index===0?'<div class="room-links">'+tracks.map(t=>'<a href="/learn?track='+t.id+'">'+esc(t.name)+"</a>").join("")+"</div>":"")+
          (ids==="pcb"?'<a href="/learn?track=pcb">打开电路与 PCB 全部课程 →</a>'+courseRows(Academy.pcb.lessons.slice(0,5)):courseRows(ids.split(" ").map(lookup).filter(Boolean)));
      };
    }else if(i===1){
      const lessons=history.filter(u=>{const r=state(u);return r.sample||r.passed||r.observation||r.prediction||r.reviewText});
      view.innerHTML=`<h2>我的实验记录</h2><div class="room-list">${cards.map(r=>`<article><strong>${esc(r.name)}</strong> · ${esc(r.board)} · ${dates(r.time)}
        <p>${r.independent?"独立复测达标":r.verified?(r.custom?"自定目标达标":"课程条件达标"):r.sample?"已采样 · 待复核":"练习中"}　${r.help?"最高帮助 L"+r.help:"无提示记录"}</p>
        <p>${esc(r.sample||r.faults.join(" / "))}</p>${lookup(r.lesson)?link(lookup(r.lesson)):""}</article>`).join("")}
        ${lessons.map(u=>{const r=state(u);return `<article>${link(u)}<p>${esc([r.prediction,r.sample,r.observation,r.reviewText].filter(Boolean).join(" / ")||"已练习")}</p></article>`}).join("")}
        ${cards.length||lessons.length?"":"<p>先在课程写下预测，或到工作台采集读数。</p>"}</div>`;
    }else if(i===2){
      view.innerHTML='<h2>我的错题本</h2><p>再次答对后自动移出。实验中发现的问题可在能力分析里复习。</p><div class="room-list">'+
        (mistakes.map(u=>{const d=state(u);return "<article>"+link(u)+[d.wrong&&u.question,...(d.quizWrong||[]).map(j=>u.quiz?.[j]?.question)].filter(Boolean).map(s=>"<p>"+esc(s)+"</p>").join("")+"</article>"}).join("")||"<p>目前没有待订正的题目。</p>")+"</div>";
    }else if(i===3){
      view.innerHTML=`<h2>学习能力分析</h2><p>按当前浏览器记录统计。自测通过与课程实验达标分开计算，独立复测仅统计未请求帮助且满足课程判定的采样。</p>
        <div class="today-grid"><article><small>自测通过</small><strong>${history.filter(u=>state(u).mastered).length} / ${ordered.length}</strong></article>
        <article><small>使用过帮助的实验</small><strong>${cards.filter(r=>r.help).length} 轮</strong></article>
        <article><small>独立复测达标</small><strong>${cards.filter(r=>r.independent&&!r.help).length} 轮</strong></article></div>
        <p>练习芯片　${frequent(cards.map(c=>c.board))}</p><p>常见问题　${frequent(cards.flatMap(c=>c.faults))}</p><p>待复核引脚　${frequent(cards.flatMap(c=>c.pins))}</p>
        <p>${esc(rec.reason)}　${link(rec.lesson)}</p>
        <details><summary>各芯片学习进度</summary>${tracks.map(t=>'<div class="room-item"><a href="/learn?track='+t.id+'">'+esc(t.name)+'</a><span>自测 '+t.lessons.filter(u=>state(u).mastered).length+' · 实验 '+t.lessons.filter(u=>state(u).handsOn).length+' / '+t.lessons.length+'</span></div>').join("")}</details>`;
    }else{
      view.innerHTML='<h2>综合项目挑战</h2><div class="room-challenges">'+challenges.map(([title,goal,a,b])=>`<article><h3>${title}</h3><p>${goal}</p><div class="room-row"><a href="${esc(urlFor(lookup(a),user))}">第一轮 · 练习</a><a href="${esc(urlFor(lookup(b),user,true))}">第二轮 · 独立验证 →</a></div></article>`).join("")+"</div>";
    }
    if(i===2&&stats.due.length)view.insertAdjacentHTML("beforeend",'<h2>到期的预测练习</h2><div class="room-list">'+reviewList(stats.due)+'</div>');
    if(i===3){
      const panel=document.createElement("section");
      panel.className="trial-summary";
      panel.innerHTML=`<div class="room-row"><h2>预测与验证</h2><button data-trial-export ${stats.all.length?"":"disabled"}>导出练习记录</button></div>
        <p>每课保留最近 24 轮。预测有误时立即复习，使用提示后答对隔一天复习，直接答对隔三天复习。</p>
        <div class="trial-readings"><div>无提示答对<b>${stats.correct} / ${stats.all.length}</b></div><div>工作台独立验证<b>${stats.verified} 轮</b></div><div>今日待复习<b>${stats.due.length} 课</b></div></div>
        <div class="room-list">${reviewList(stats.all.slice(0,5))||"打开任一课程，试试「换个条件，先预测」。"}</div>`;
      panel.querySelector("[data-trial-export]").onclick=()=>exportTrials(stats.all);
      view.append(panel);
    }
    if(i>0&&i<4){
      const label=document.createElement("label");label.className="room-consent";
      label.innerHTML='<input type="checkbox"> '+consentText;view.append(label);
      const toggle=label.querySelector("input");toggle.checked=memory(user).enabled();
      toggle.onchange=()=>{if(consent(user,toggle)){cards.splice(0,cards.length,...memory(user).read());Object.assign(rec,recommend(user));choose(i)}};
    }
  };
  for(const b of room.querySelectorAll("[data-section]"))b.onclick=()=>choose(+b.dataset.section);
  area.querySelector(".study-heading").after(room);
  choose(0);
}
