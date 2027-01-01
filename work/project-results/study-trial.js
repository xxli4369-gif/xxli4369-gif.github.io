// Derive the prediction and distractors from the same lesson model as the bench.
// Store bounded observations, never a computed "mastery" score or the user's source.
const day=86400000;
const {read,write,esc,course,trackFor}=Academy;
function reading(u,n){return String(u.trainer?u.trainer.run(n).reading:u.dial[6](n))}
function conditions(u){
  const [,lo,hi,step,start]=u.dial;
  const count=Math.round((hi-lo)/step);
  const values=[hi,lo,start,...[1,3,2].map(k=>Number((lo+Math.round(count*k/4)*step).toPrecision(12)))];
  // The 5 kΩ case exceeds the ADC rail. It remains an intentional fault on the dial.
  const rows=[...new Set(values)].filter(x=>u.id!=="mcu-power"||x>5).map(value=>({value,answer:reading(u,value)}));
  return rows.filter((r,i)=>rows.findIndex(x=>x.answer===r.answer)===i);
}
export function task(u,sequence=0){
  const choices=conditions(u);
  if(choices.length<2)return null;
  const pick=choices[sequence%choices.length];
  const answers=[pick,...choices.filter(r=>r!==pick)].slice(0,3).map(r=>r.answer);
  const pos=(sequence+u.id.length)%answers.length;
  answers.splice(pos,0,answers.shift());
  return {...pick,answers};
}
function history(owner,u){
  const t=read(owner,u).trials;
  return Array.isArray(t)?t.filter(r=>r&&Number.isSafeInteger(r.at)&&typeof r.id==="string"&&Number.isFinite(r.value)).slice(-24):[];
}
export function latest(owner,u,trial){
  const r=history(owner,u).at(-1);
  return trial&&r?.id===trial.id&&r.value===trial.value&&r.expected===trial.goal?r:null;
}
export function observe(owner,u,trial,observation){
  if(!u||!trial)return;
  const rows=history(owner,u),r=latest(owner,u,trial);
  if(!r)return;
  // A repeat sample is not a second attempt. Keep first evidence of completion.
  if(r.measuredAt)return r;
  const updated={...r,...observation,measuredAt:Date.now()};
  return write(owner,u,{trials:[...rows.slice(0,-1),updated]})?updated:null;
}
function label(u,r){
  const stimulus=u.trainer?.stimulus;
  const fixed=stimulus?"，固定"+stimulus[0]+"为 "+stimulus[4]+" "+stimulus[5]:"";
  return (u.dial[0]+" = "+r.value+" "+u.dial[5]).trim()+fixed;
}
// A distractor is a real reading under a different condition. It does not tell us
// which mistake, if any, the student made while reasoning about this question.
export function contrast(u,r){
  const goal=reading(u,r.value);
  if(goal!==r.expected)return;
  const alternatives=conditions(u).filter(row=>row.answer!==goal);
  const other=alternatives.find(row=>row.answer===r.choice)||alternatives[0];
  if(!other)return;
  const line=value=>[u.dial[0],value,u.dial[5]].filter(n=>n!=="").join(" ")+" → "+reading(u,value);
  return {base:line(r.value),comparison:line(other.value),value:other.value};
}
const recap=r=>r.measuredAt?(r.independent?"独立验证通过":"已完成验证")+" · "+r.actual:"待到工作台验证";
const badge=r=>r.choice===r.expected?(r.hinted?"提示后答对":"首次答对"):"预测有误";
export function trialStats(owner,units){
  const all=units.flatMap(u=>history(owner,u).map(r=>({u,r}))).sort((a,b)=>b.r.at-a.r.at);
  const latest=new Map();
  for(const item of all)if(!latest.has(item.u.id))latest.set(item.u.id,item);
  const due=[...latest.values()].filter(({r})=>r.reviewAt<=Date.now()).sort((a,b)=>a.r.reviewAt-b.r.reviewAt);
  return {all,due,correct:all.filter(({r})=>r.choice===r.expected&&!r.hinted).length,
    verified:all.filter(({r})=>r.independent).length};
}
export function reviewList(items){
  return items.map(({u,r})=>`<article><a href="${esc(course(u))}#trial">${esc(trackFor(u)?.name||u.group)} · ${esc(u.title)} →</a>
    <p>${esc(label(u,r))}　${badge(r)}　${esc(r.choice)} → ${esc(r.expected)}</p>
    <p>${Academy.hasExercise(u)?esc(recap(r))+"　":""}复习日 ${new Date(r.reviewAt).toLocaleDateString("zh-CN")}</p></article>`).join("");
}
export function exportTrials(items){
  const lines=items.map(({u,r})=>[new Date(r.at).toLocaleString("zh-CN"),trackFor(u)?.name,u.title,label(u,r),
    "首次选择 "+r.choice,"模型预期 "+r.expected,badge(r),u.bench?.combined?"电路检查和设计计算":"外设模型",Academy.hasExercise(u)?recap(r):"原理预测"].filter(Boolean).join(" · "));
  Academy.download("芯创工坊-预测与验证.txt",["仅含本机练习记录。独立验证指本轮未调用平台提示且采样时通过模型判定。",...lines].join("\n"));
}
export function mountTrial(owner,u){
  const box=document.createElement("section");
  box.id="trial";box.className="room-card trial-card";
  const rows=history(owner,u);
  let seq=rows.at(-1)?.seq??-1;
  const dial=document.querySelector("#learn .dial-box input");
  const explain=(r)=>{
    const question="「"+u.title+"」固定题设为 "+label(u,r)+"。我在候选读数中选择了 "+r.choice+"，模型预期为 "+r.expected+"。请按题设推导读数。";
    window.studyCoach?.explainTrial?.(question,u.id,{value:r.value,id:r.id,check:contrast(u,r)});
  };
  function problem(){
    const item=task(u,++seq);
    if(!item)return;
    box.innerHTML=`<div class="room-row"><strong>换个条件，先预测</strong><small>第 ${seq+1} 轮</small></div>
      <p>${esc(label(u,item))}，输出读数是多少？提交后再看推导。</p>
      <div class="room-row trial-options">${item.answers.map((s,i)=>'<button data-pick="'+i+'">'+esc(s)+'</button>').join("")}</div>
      <details data-trial-hint><summary>需要提示</summary><p>${esc(u.formula)}</p></details><p role="status"></p>`;
    let hinted=false;
    box.querySelector("details").ontoggle=e=>{if(e.target.open)hinted=true};
    for(const b of box.querySelectorAll("[data-pick]"))b.onclick=()=>{
      const choice=item.answers[Number(b.dataset.pick)],at=Date.now();
      const current=history(owner,u);
      if(current.at(-1)?.id!==rows.at(-1)?.id){
        box.querySelector('[role="status"]').textContent="另一页面已更新练习，请刷新后继续。";return;
      }
      hinted=hinted||box.querySelector("details").open;
      const ok=choice===item.answer;
      const r={seq,id:window.studioVault.key(),value:item.value,choice,expected:item.answer,hinted,at,
        reviewAt:at+(!ok?0:hinted?day:3*day)};
      if(!write(owner,u,{trials:[...current.slice(-23),r]})){
        box.querySelector('[role="status"]').textContent="无法保存本机记录。模型读数为 "+r.expected;return;
      }
      rows.push(r);result(r);
      dial.value=r.value;dial.dispatchEvent(new Event("input",{bubbles:true}));
    };
  }
  function result(r){
    const live=Academy.hasExercise(u)&&reading(u,r.value)===r.expected;
    const route=live?Academy.exercise(u,r.value,r.id):"";
    box.innerHTML=`<div class="room-row"><strong>预测与验证</strong><small>${badge(r)}</small></div>
      <p>${esc(label(u,r))}</p>
      <div class="trial-readings"><div>我的预测<b>${esc(r.choice)}</b></div><div>模型预期<b>${esc(r.expected)}</b></div>
      ${live?'<div>'+(u.bench?.combined?"设计计算值":"工作台读数")+'<b>'+esc(r.actual||"未采样")+'</b></div>':""}</div>
      <p>${esc(u.formula)}</p>
      ${live?'<p>'+(r.measuredAt?esc(recap(r))+"。可以换题检验另一种条件。":u.bench?.combined?"在工作台完成电路检查和设计公式的多点验证，通过后在实验助教采样。":"按本轮条件接线、编程并运行，再到实验助教采集读数。")+'</p>':""}
      <div class="room-row trial-options">${live&&!r.measuredAt?'<a class="room-primary" href="'+esc(route)+'">在工作台验证 →</a>':""}
      <button data-trial-explain>请小芯讲解</button><button data-trial-dial>对照曲线</button><button data-trial-next>换一道题</button></div>`;
    box.querySelector("[data-trial-next]").onclick=problem;
    box.querySelector("[data-trial-explain]").onclick=()=>explain(r);
    box.querySelector("[data-trial-dial]").onclick=()=>{
      dial.value=r.value;dial.dispatchEvent(new Event("input",{bubbles:true}));dial.dispatchEvent(new Event("change",{bubbles:true}));
      dial.closest(".dial-box").scrollIntoView({block:"center"});
    };
  }
  const prior=rows.at(-1);
  if(prior)result(prior);else problem();
  if(!box.childNodes.length)return;
  dial.closest(".dial-box").before(box);
  if(location.hash==="#trial")box.scrollIntoView({block:"start"});
  // Returning via the back button can restore a pre-measurement page from BFCache.
  window.addEventListener("pageshow",e=>{
    if(e.persisted&&box.isConnected){
      const r=history(owner,u).at(-1);
      if(r)result(r);else location.reload();
    }
  });
}
