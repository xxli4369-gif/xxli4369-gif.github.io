import {diagnose,pinEdit} from "./studio-diagnosis.js";
import {memory,consent,consentText,urlFor,variation,recommend} from "./study-data.js";
import {searchPanel,putDocument} from "./study-library.js";
import {resolveInput} from "./study-evidence.js";
import {latest,observe} from "./study-trial.js";

const modes={qa:"智能问答",guide:"教学模式",create:"创作模式",diagnose:"诊断模式"};
const levels=["观察现象","定位问题","理解原理","修改方案","确认修复"];
const brief=s=>String(s||"").trim().slice(0,720);
const fmt=at=>new Date(at).toLocaleString("zh-CN",{hour12:false});
const secrets=/sk-[\w-]{15,}|(?:password|密码|密钥|api_?key|secret|token)\s*[:=]|WiFi\.begin\(/i;
export function experimentTutor(api,ui,coach){
  const {root,editor,parts,wires,course,owner}=api,{create,box,q,esc,open,close,say}=ui;
  const panel=ui.view("tutor"),el=s=>panel.querySelector(s);
  const entry=create("button","tutor-entry",'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 9 10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 9v7"/></svg><span>实验助教</span><i></i>');
  entry.dataset.tutorOpen="";entry.setAttribute("aria-label","小芯实验助教");
  ui.button.before(entry);
  const mini=create("button","tutor-mini","实验助教");
  q(".kit-assist").prepend(mini);
  entry.onclick=mini.onclick=()=>open("tutor");
  const toast=create("aside","tutor-notice",'<button data-detail></button><button aria-label="收起助教提醒">×</button>');
  toast.hidden=true;toast.setAttribute("role","status");root.append(toast);
  toast.firstChild.onclick=()=>open("tutor");
  toast.lastChild.onclick=()=>toast.hidden=true;
  panel.innerHTML=`<div class="tutor-head"><h2>小芯实验助教</h2><a href="/learn" target="_blank" rel="noopener">学习中心 ↗</a></div>
    <div class="tutor-modes">${Object.entries(modes).map(([key,t])=>'<button data-mode="'+key+'">'+t+'</button>').join("")}</div>
    <p data-purpose></p>
    <section class="kit-card tutor-findings"><div class="tutor-head"><b data-tutor-title></b><small data-tutor-badge></small></div>
      <p data-goal></p><div data-steps></div><div data-hint-text aria-live="polite"></div>
      <div class="kit-line"><button class="go" data-hint></button><button data-locate>查看位置</button><button data-repair>预览修复</button><button data-recheck>重新检查</button></div>
      <details data-evidence><summary>检查依据与待核对项</summary><div></div></details>
    </section>
    <div class="kit-line tutor-actions"><button data-discussion>向小芯提问</button><button data-auto-plan>核对接线</button><button data-inquire>查我的资料</button></div>
    <section data-personal hidden><a href="/knowledge" target="_blank" rel="noopener">管理我的知识库 ↗</a><div></div><button data-keep-project>把当前项目存入知识库</button></section>
    <section class="tutor-note"><div class="tutor-head"><h3 data-round></h3><button data-solo>独立复测</button></div>
      <label>先预测结果<input maxlength="500" data-predict placeholder="改变哪个条件？输出会怎样？"></label>
      <details data-criteria><summary>设定可验证的输出目标</summary>
        <p>先运行程序，再选择观测量。数字按当前显示单位比较，多项读数请用“包含”检查文字。</p>
        <div class="kit-line"><select data-field aria-label="观测量"></select>
          <select data-op aria-label="比较方式"><option>=</option><option>≥</option><option>≤</option><option>&gt;</option><option>&lt;</option><option>包含</option></select>
          <input data-expect maxlength="80" placeholder="例如 90" aria-label="期望值"></div>
        <div class="kit-line"><button data-set-goal>设定目标</button><button data-clear-goal>清除目标</button></div>
      </details>
      <div class="kit-line"><button data-measure class="go">采集本次读数</button><span data-capture></span></div>
      <label>实验复盘<textarea maxlength="1000" rows="2" data-reflect placeholder="结果和预测一致吗？如何排除另一种原因？"></textarea></label>
      <div class="kit-line"><button data-record-book>保存本轮记录</button><button data-journal>查看实验报告</button><a data-variant></a></div>
      <details data-timeline><summary>过程记录</summary><ol></ol></details></section>
    <div class="tutor-memory"><label><input type="checkbox" data-memory> ${consentText}</label><p data-suggestion></p></div>`;
  let seed,timer,hide,last="",failed,answerEpoch=0,activeOwner,stored;
  const current=()=>api.getBook()||seed;
  function init(){
    const lesson=course(),trial=api.trial(),solo=!!trial||api.query.get("independent")==="1"||api.query.get("solo")==="1";
    const prediction=lesson&&latest(owner(),lesson,trial)?.choice;
    const from=window.Academy?.lookup(api.query.get("fromLesson"));
    const origin=from&&from.related===lesson?.id?from:lesson;
    seed={version:1,id:api.newBookId(),round:1,mode:solo?"solo":origin?"guide":"create",
      topic:"",level:0,prediction:origin?String(prediction||Academy.read(owner(),origin).prediction||"").slice(0,500):"",reflection:"",events:[]};
  }
  init();
  const stats=()=>memory(owner());
  function remember(row,more={}){
    if(!stats().enabled()||!parts.size)return;
    const s=current(),first=row?.rows[0],board=parts.get(api.target());
    // Unfinished connections during assembly are normal. Count them only on a
    // verification attempt or when the learner explicitly asks for guidance.
    const r=first?.topic==="线路连通"&&!row.active&&!failed&&!s.level?null:first;
    const meta={id:s.id+"-"+s.round,name:q("[data-title]").value.trim().slice(0,60)||"未命名项目",board:board?.label||"信号电路",
      lesson:course()?.id,mode:s.mode,help:Math.max(0,...s.events.filter(e=>e.round===s.round).map(e=>e.level)),
      faults:r?[r.topic]:[],pins:r?.pins.map(p=>p.id)||[],...more};
    if(!stats().remember(meta)&&box.open&&!panel.hidden)say("本机学习记录空间不足，请先导出实验报告。");
  }
  function save(change,kind="",text="",level=0){
    const b={...current(),...change};
    if(level)b.assisted=true;
    if(kind){
      const e={round:b.round,at:Date.now(),kind,text:brief(text),level};
      b.events=[...b.events.slice(-59),e];
      coach.log(kind+" · "+e.text);
    }
    api.saveExperiment(b);
    return b;
  }
  const key=()=>[api.wireSignature(),api.target(),q("[data-ide]").value,editor.value,
    api.current()?"running":"idle",q(".course-strip input[type=range]")?.value,
    q(".course-strip output")?.textContent].join("|");
  function readings(){
    const data=new Map(),counts=new Map();
    for(const [name,raw] of api.monitorSnapshot().fields){
      if(!String(raw).trim()||raw==="—")continue;
      const i=1+(counts.get(name)||0);counts.set(name,i);
      data.set(String(name).slice(0,175)+" · "+i,String(raw).trim());
    }
    for(const p of parts.values()){
      const raw=p.figure?.querySelector(".device-output")?.textContent.trim();
      if(raw)data.set(p.id+" "+p.label.slice(0,155),raw);
    }
    return data;
  }
  function judge(test){
    const {field,op,value}=test,actual=readings().get(field);
    if(!actual)return {msg:"目标读数暂不可用，请核对输出通道。"};
    if(op==="包含")return {ok:actual.includes(value),msg:"目标 "+field+" 包含 "+value+"，实际 "+actual};
    const measured=actual.match(/^([+-]?(?:\d+(?:\.\d*)?|\.\d+))\s*[^\d]*$/);
    if(!measured||!Number.isFinite(+value))return {msg:"目标输出含多个值或文字，请改用“包含”核对。"};
    const x=Number(measured[1]),y=Number(value);
    return {ok:({"=":x===y,"≥":x>=y,"≤":x<=y,">":x>y,"<":x<y})[op],msg:"目标 "+field+" "+op+" "+value+"，实际 "+actual};
  }
  function read(){
    const d=diagnose(api,coach,q);
    if(current().test&&!course()?.trainer&&d.active){
      d.test=judge(current().test);
      if(!d.test.ok)d.rows.push({priority:4,topic:"目标验证",message:brief(d.test.msg),pins:[],
        place:"检查输入条件、读数单位和比较运算符。",why:"在阈值两侧和等于阈值时分别测试，确认程序是否包含边界。"});
      d.verified=!!d.test.ok&&!d.rows.length;
    }
    if(failed?.key===key()&&!d.active&&!d.rows.some(r=>r.message===failed.msg)){
      d.rows.push({priority:3,topic:"程序与环境",message:failed.msg,pins:[],
        place:"检查报错行与上一行的语法，以及当前选择的开发环境。",why:"网页仿真只识别部分语法。区分源码错误和未建模的库或函数。"});
    }
    return d;
  }
  const issue=d=>d.rows[0];
  const topic=d=>d.test&&issue(d)?.topic==="目标验证"?JSON.stringify(current().test).slice(0,300):issue(d)?.message.slice(0,300)||"";
  const shown=d=>current().topic===topic(d)?current().level:0;
  const grade=d=>d.rows.length?issue(d).topic:d.verified?d.test?"自定目标达标":"课程达标":d.ready?"正在运行":parts.size?"等待验证":"等待添加器件";
  const goal=d=>{
    const test=current().test;
    if(course()?.trainer)return "目标读数 "+(api.trial()?.goal||course().trainer.goal);
    if(test)return d.test?.msg||"目标 "+test.field+" "+test.op+" "+test.value;
    return course()?.task||"写下预期输出，运行后可选择观测量来核验。";
  };
  function guidance(d,n){
    const f=issue(d);
    if(!f)return [!parts.size?"先选择主控与外设，或导入已有电路。":d.verified?"指定条件已达标。改变输入再测一次，说明输出变化的原因。":
      d.active?"当前模型正在运行。请对照预期采样，检查边界条件。":"当前规则没有发现明确异常。运行后再检查输出。"];
    const edit=n>=4?pinEdit(api,d):null;
    return [
      f.priority===0?f.message:"发现「"+f.topic+"」相关问题。"+(/程序使用|程序指定/.test(f.message)?"程序与实接信号可能不一致。":/未接|请连接/.test(f.message)?"信号可能没有到达目标端。":"先预测该问题会让哪一个读数变化。"),
      f.place+(f.pins.length?" 涉及 "+[...new Set(f.pins.map(p=>parts.get(p.part)?.label+" · "+p.id))].join("、"):""),
      f.why+(course()?.formula?" 本课关系式 "+course().formula:""),
      f.message+(edit?" 建议把第 "+edit.line+" 行中的 "+edit.from+" 改为 "+edit.to+"，然后重新烧录。":" 修正后重新检查，只改变一个条件并比较前后的读数。"),
      f.priority===0?"涉及安全风险，请先断电并手动排除。":edit?"请核对下方修改，确认后仅替换对应引脚。":"可以预览已支持的补线或课程参考程序。未确认的参数和冲突接线需要手动检查。"
    ].slice(0,Math.max(1,n));
  }
  function report(){
    const b=current();
    const d=read();
    return ["小芯实验记录 · 第 "+b.round+" 轮 · "+(modes[b.mode]||"独立复测"),goal(d),
      "当前判定　"+grade(d),...d.rows.map(r=>"检查　"+r.message),
      "本轮预测　"+(b.prediction||"未填写"),"本轮复盘　"+(b.reflection||"未填写"),
      ...b.events.map(e=>fmt(e.at)+"　第 "+e.round+" 轮　"+e.kind+(e.level?" L"+e.level:"")+"　"+e.text)];
  }
  function update(d=read(),reset=false){
    const b=current(),n=shown(d),f=issue(d),solo=b.mode==="solo",detailed=b.mode==="diagnose"||n>=4;
    for(const button of panel.querySelectorAll("[data-mode]"))button.setAttribute("aria-pressed",String(button.dataset.mode===b.mode));
    el("[data-purpose]").textContent=({
      qa:"可问原理、手册和代码。提问时结合当前器件与接线，个人资料需另行选择。",
      guide:"先写预测，再按需查看五级提示。每次修改都会重新检查。",
      create:"可以让小芯选型、预览接线与生成程序。保留当前草稿，确认后再应用。",
      diagnose:"按实际网络、程序和运行反馈检查。触及安全风险时需要手动处理。",
      solo:"已收起自动提示。请独立完成新条件下的验证。请求帮助会标记本轮。"
    })[b.mode];
    el("[data-tutor-title]").textContent=solo&&f?.priority!==0?"独立验证":grade(d);
    el("[data-tutor-badge]").textContent=parts.size+" 个器件 · "+wires.length+" 条线";
    el("[data-goal]").textContent=goal(d);
    el("[data-steps]").hidden=!f||solo;
    el("[data-steps]").innerHTML=levels.map((t,i)=>'<span class="'+(n>i?"seen":"")+'">'+(i+1)+" "+t+"</span>").join("");
    el("[data-hint-text]").innerHTML=(!f||f.priority===0||detailed||n?guidance(d,detailed?Math.max(4,n):n):[solo?"先独立验证，遇到困难可以开启教学提示。":"先说说你观察到了什么，再点一级提示。"]).map(t=>"<p>"+esc(t)+"</p>").join("");
    el("[data-hint]").hidden=!f||n>=5||b.mode==="diagnose";
    el("[data-hint]").textContent=solo?"请求提示":n===5?"已查看全部提示":(n+1)+" 级 · "+levels[n];
    el("[data-locate]").hidden=!f||(!detailed&&n<2);
    el("[data-repair]").hidden=!f||f.priority===0||(b.mode!=="diagnose"&&n<5);
    el("[data-evidence]").hidden=!!f&&!detailed;
    el("[data-evidence] div").innerHTML=[...d.rows.map(r=>r.message),...d.manual,"当前为网页仿真。未建模的电气参数、负载与协议需结合数据手册复核。"].map(t=>"<p>"+esc(t)+"</p>").join("");
    el("[data-round]").textContent="实验记录 · 第 "+b.round+" 轮";
    el("[data-criteria]").hidden=!!course()?.trainer;
    if(reset||!el("[data-criteria]").open){
      const select=el("[data-field]"),fields=d.active?[...readings().keys()]:[];
      select.replaceChildren(...(fields.length?fields:[b.test?.field||"请先运行程序"]).map(k=>new Option(k,k)));
      if(b.test&&fields.includes(b.test.field))select.value=b.test.field;
      el("[data-op]").value=b.test?.op||"=";
      el("[data-expect]").value=b.test?.value||"";
    }
    el("[data-solo]").hidden=solo;
    if(reset||document.activeElement!==el("[data-predict]"))el("[data-predict]").value=b.prediction;
    if(reset||document.activeElement!==el("[data-reflect]"))el("[data-reflect]").value=b.reflection;
    const recent=b.events.filter(e=>e.round===b.round);
    el("[data-capture]").textContent=recent.filter(e=>e.kind.includes("采样")).length+" 次采样 · "+(recent.some(e=>e.level)?"已使用帮助":"未使用提示");
    el("[data-timeline] summary").textContent="过程记录 · "+b.events.length+" 条";
    el("[data-timeline] ol").innerHTML=b.events.slice().reverse().map(e=>"<li>"+esc(fmt(e.at)+"　"+e.kind+"　"+e.text)+"</li>").join("");
    const next=variation(course())||recommend(owner()).lesson;
    el("[data-variant]").textContent="独立变式 · "+next.title+" ↗";
    el("[data-variant]").href=urlFor(next,owner(),true);el("[data-variant]").target="_blank";
    el("[data-memory]").checked=stats().enabled();
    el("[data-suggestion]").textContent=stats().enabled()?recommend(owner()).reason:"仅保留项目内的实验记录。";
  }
  const clear=()=>{for(const e of root.querySelectorAll(".tutor-focus"))e.classList.remove("tutor-focus")};
  function locate(){
    const d=read(),f=issue(d);
    if(!f)return update(d);
    close();clear();api.toggleAssistant(false,false);
    const row=f.message.match(/第\s*(\d+)\s*行/);
    const line=Number(row?.[1])||pinEdit(api,d)?.line;
    if(line){
      const rows=editor.value.split("\n"),pos=rows.slice(0,line-1).join("\n").length+(line>1?1:0);
      if(editor.offsetParent===null)q(".mobile-switch button:last-child")?.click();
      editor.focus();editor.setSelectionRange(pos,pos+(rows[line-1]?.length||0));
      editor.scrollTop=Math.max(0,(line-4)*(parseFloat(getComputedStyle(editor).lineHeight)||20));
    }
    if(f.pins.length){
      const link=api.circuitGraph(),nets=new Set(f.pins.map(p=>link.net(p.part,p.id)));
      for(const p of f.pins){
        p.control?.classList.add("tutor-focus");parts.get(p.part)?.figure?.classList.add("tutor-focus");
      }
      wires.forEach(([p],i)=>{if(nets.has(link.net(p.part,p.id)))q('[data-path-index="'+i+'"]')?.classList.add("tutor-focus")});
    }
    if(!line&&!f.pins.length){open("tutor");say("这项检查没有唯一的引脚或代码行，请按提示核对器件参数。")}
  }
  function assist(kind,level=4){
    if(current().mode==="create"&&!course()&&!stats().enabled()&&!api.getBook())return;
    save({},kind,"使用了额外帮助",level);remember();
  }
  function hint(){
    const d=read(),f=issue(d);if(!f)return update(d);
    const n=Math.min(5,shown(d)+1);
    save({level:n,topic:topic(d),mode:"guide"},"提示 "+n+" · "+levels[n-1],guidance(d,n).at(-1),n);
    remember(d);update(d);
  }
  function repair(){
    const d=read(),f=issue(d);if(!f||f.priority===0)return update(d);
    if(current().mode!=="diagnose"&&shown(d)<5)return update(d);
    if(api.active()||api.running())return say("请先停止运行并退出演示空间。");
    const edit=pinEdit(api,d);
    if(edit){
      if(!confirm("把第 "+edit.line+" 行的 GPIO "+edit.from+" 修改为 GPIO "+edit.to+"？其他代码保持不变，可撤销。"))return;
      editor.value=edit.content;editor.dispatchEvent(new Event("input",{bubbles:true}));
      save({topic:"",level:0},"确认修复","第 "+edit.line+" 行 GPIO "+edit.from+" → "+edit.to,5);
      remember(d);update();say("已修改，请重新烧录并验证。");return;
    }
    if(d.lesson&&!d.lesson.pairs.length&&!d.lesson.issue&&d.linked){
      close();q(".course-strip [data-manual]").click();q(".course-guide details").open=true;return;
    }
    open("coach");coach.canvas.show("");
  }
  function sample(){
    const d=read();
    if(!d.active||d.rows.some(r=>r.priority===0))return say("先排除供电风险，并烧录运行编辑区的当前版本。");
    const text=[...api.monitorSnapshot().fields.filter(([,v])=>v!==""&&v!=="—").map(a=>a.join(" ")),
      ...[...root.querySelectorAll(".device-output")].map(e=>e.textContent.trim()).filter(Boolean)].join(" / ");
    if(!text)return say("尚无输出读数，请等待器件响应后再试。");
    const b=current(),used=b.assisted||b.events.some(e=>e.round===b.round&&e.level);
    const result=(d.rows.length?"待核对":d.verified?grade(d):"已采样，目标待自评");
    const evidence=brief((b.prediction?"预测 "+b.prediction.slice(0,125)+" / ":"")+(d.test?d.test.msg+" / ":"")+text);
    save({},"采样 · "+result,evidence);
    const valid=!!d.verified&&!d.rows.length;
    const independent=b.mode==="solo"&&!used&&valid&&!d.test&&attempted;
    remember(d,{sample:evidence,verified:valid,custom:!!d.test,independent});
    let note="";
    if(api.trial()&&valid){
      const actual=api.monitorSnapshot().fields.find(([name])=>name===course().trainer.signal)?.[1];
      const done=String(actual)===String(api.trial().goal)&&observe(owner(),course(),api.trial(),{independent,actual:String(actual)});
      note=done?"本轮验证已写回课程。":"未匹配当前浏览器的练习，请检查是否已换题或存储不可用。";
    }
    update(d);say(result+"　"+note+brief(text));
  }
  function sync(){
    const b=current();
    const prediction=el("[data-predict]").value,reflection=el("[data-reflect]").value;
    if(b.prediction!==prediction||b.reflection!==reflection)save({prediction,reflection});
  }
  function newRound(){
    const b=current();
    if(b.round>=1000000)return;
    if(!confirm("保留电路和原程序，换一个输入、阈值或目标独立复测？本轮将收起提示并单独记录。"))return;
    save({},"本轮小结",b.prediction+" / "+b.reflection);
    attempted=false;
    save({mode:"solo",prediction:"",reflection:"",round:b.round+1,level:0,topic:"",assisted:false},"独立复测","开始新一轮");
    check();update(read(),true);el("[data-predict]").focus();
  }
  function check(){
    if(stored&&stored!==api.getBook()&&!api.getBook())init();
    stored=api.getBook();
    const b=current(),d=read(),f=issue(d);
    root.dataset.tutorMode=b.mode;
    const quiet=b.mode==="solo"&&f?.priority!==0;
    const status=f&&!quiet?f.topic:d.verified?grade(d):"实验助教";
    entry.dataset.alert=f&&!quiet?f.priority===0?"risk":"notice":"";
    entry.querySelector("span").textContent=status;
    entry.title="小芯实验助教 · "+status;
    const fingerprint=topic(d);
    if(last!==fingerprint||activeOwner!==owner()?.id){
      activeOwner=owner()?.id;
      if(last&&api.getBook()?.topic===last)save({topic:"",level:0},"重新检查",f?"诊断结果有变化，请复查。":"上次异常已消失，请运行验证。");
      last=fingerprint;toast.hidden=true;
      if(f&&!quiet&&(f.priority===0||b.mode==="diagnose"||failed)&&!box.open){
        toast.firstChild.textContent="小芯 · "+(f.priority===0?f.message:f.topic+"需要检查")+"　查看";
        toast.hidden=false;clearTimeout(hide);hide=setTimeout(()=>toast.hidden=true,6500);
      }
      if(f&&(wires.length||failed)&&(!course()||wires.length||failed)&&!quiet)remember(d);
    }
    if(box.open&&!panel.hidden)update(d);
  }
  function schedule(){
    clear();answerEpoch++;
    clearTimeout(timer);timer=setTimeout(check,360);
  }
  root.addEventListener("studio-edit",schedule);
  let attempted=false;
  editor.addEventListener("input",()=>{if(current().mode==="solo")attempted=true});
  let recheck;
  root.addEventListener("project-results",()=>{
    if(!current().test||recheck)return;
    recheck=setTimeout(()=>{recheck=null;check()},800);
  });
  new MutationObserver(schedule).observe(root,{attributes:true,attributeFilter:["data-running"]});
  for(const selector of ["[data-start]","[data-flash]","[data-run]"]){
    q(selector)?.addEventListener("click",()=>setTimeout(()=>{
      const msg=q("[data-log]").textContent.trim();
      failed=!api.current()&&/失败|不支持|未加载|错误|未声明|异常/.test(msg)?{key:key(),msg}:null;
      check();
    },140));
  }
  for(const b of panel.querySelectorAll("[data-mode]"))b.onclick=()=>{
    const m=b.dataset.mode;
    save({mode:m,level:0,topic:""},"切换模式",modes[m],m==="diagnose"&&issue(read())?4:0);
    check();if(m==="qa"){close();api.toggleAssistant(true)}
  };
  el("[data-hint]").onclick=hint;
  el("[data-locate]").onclick=locate;
  el("[data-repair]").onclick=repair;
  el("[data-recheck]").onclick=()=>{check();say("已根据当前画布重新检查。")};
  el("[data-solo]").onclick=newRound;
  el("[data-set-goal]").onclick=()=>{
    const field=el("[data-field]").value,op=el("[data-op]").value,value=el("[data-expect]").value.trim();
    if(!read().active||!readings().has(field))return say("请运行当前程序，等待读数后重新打开实验助教。");
    if(!value||op!=="包含"&&!Number.isFinite(+value))return say("请填写有效的目标数值或切换为“包含”。");
    save({test:{field,op,value}},"设定目标",field+" "+op+" "+value);
    el("[data-criteria]").open=false;check();say("已按当前输出检查目标。");
  };
  el("[data-clear-goal]").onclick=()=>{
    save({test:undefined},"清除目标","改为自行复核。");el("[data-criteria]").open=false;check();say();
  };
  el("[data-measure]").onclick=sample;
  el("[data-discussion]").onclick=()=>{close();api.toggleAssistant(true)};
  el("[data-auto-plan]").onclick=()=>{assist("查看接线方案");open("coach");coach.canvas.show("")};
  const context=()=>[course()?.title,...[...parts.values()].map(p=>p.label),
    ...wires.map(([a,b])=>parts.get(a.part).label+" "+a.id+" → "+parts.get(b.part).label+" "+b.id)].filter(Boolean).join(" / ").slice(0,600);
  el("[data-inquire]").onclick=()=>{
    const area=el("[data-personal]");area.hidden=!area.hidden;
    if(area.hidden)return;
    searchPanel(area.querySelector("div"),owner(),{context,initial:q("[data-assistant-question]").value||parts.get(api.target())?.label,
      onUse:()=>assist("查阅个人资料",2)});
    area.scrollIntoView({block:"nearest"});
  };
  el("[data-keep-project]").onclick=async()=>{
    if(!confirm("在当前浏览器的个人知识库保存项目副本？包含源码、接线和批注，请先移除凭据。"))return;
    try{
      const {extract}=await import("./study-import.js"),doc=api.serialize();
      if(doc.drafts.some(([,s])=>secrets.test(s)))return say("代码中可能有凭据，请移除后再保存。");
      await putDocument(owner(),await extract(new File([JSON.stringify(doc)],doc.name+".json",{type:"application/json"})));
      say("已保存到本机知识库。");
    }catch(e){say(e.message)}
  };
  el("[data-journal]").onclick=()=>{open("coach");coach.report()};
  el("[data-record-book]").onclick=()=>{
    sync();save({},"本轮小结",current().prediction+" / "+current().reflection);
    remember(read());update();say("已写入当前项目，离开前请保存或导出项目文件。");
  };
  el("[data-predict]").oninput=el("[data-reflect]").oninput=sync;
  el("[data-memory]").onchange=e=>{if(consent(owner(),e.target)&&e.target.checked)remember();update()};
  box.addEventListener("switch",e=>{if(e.detail==="tutor"){toast.hidden=true;check();update(read(),true)}});
  root.addEventListener("click",e=>{
    if(e.target.closest(".course-guide [data-copy],[data-assistant-run],[data-assistant-insert]"))assist("使用参考程序",5);
    else if(e.target.closest(".course-strip [data-manual], [data-auto], [data-diagnose], [data-inspect]"))assist("查看指导");
  },true);
  box.addEventListener("click",e=>{
    if(e.target.closest("[data-build],[data-route-build-code]"))assist("请求自动接线",5);
    else if(e.target.closest("[data-canvas-plan],[data-checkup],[data-teach],[data-route-code]"))assist("查看参考方案");
  },true);
  // Follow-ups are scoped to the same circuit, program, account and round. No
  // locally answered question, private note or previous project is sent later.
  let threadKey,turns=[];
  function localGuide(question,d,stage){
    const lesson=course(),f=issue(d);
    if(f?.priority===0)return f.message+"\n"+f.why;
    if(lesson?.mode==="circuit"&&/SETPOINT|LAB_IN|LAB_OUT|多点|对照输入|固定答案/i.test(question))
      return "SETPOINT 是当前"+lesson.dial[0]+"（"+(lesson.dial[5]||"无量纲")+"）。"+(lesson.bench.combined?"LAB_OUT 需要用这个输入计算，电路检查和多点校验均须通过。":"请写入实验手册指定的引脚或配置变量，本实验不使用 LAB_OUT。");
    if(lesson?.mode==="calc"&&/LAB_IN|LAB_OUT|多点|对照输入|固定答案/i.test(question))
      return "LAB_IN 是量值源给出的"+lesson.dial[0]+"，单位为 "+(lesson.dial[5]||"本课计数值")+"。LAB_OUT 应由 LAB_IN 计算得到。"+lesson.formula+"。\n请改变量值源，再检查读数表是否随之变化。";
    if(/为什么|原理|解释|区别|是什么|如何计算|怎么算|怎么计算|含义|怎么理解|作用|是否/.test(question)){
      if(lesson&&/读数|公式|怎么算|计算|输出|电平|亮|本课/.test(question))
        return [lesson.title,lesson.principle,lesson.formula,"改变一个输入，观察哪个输出随之改变。"].filter(Boolean).join("\n");
      if(f)return f.why+"\n"+f.place;
      if(lesson)return [lesson.title,lesson.concept,lesson.principle].filter(Boolean).join("\n");
    }
    return guidance(d,stage).at(-1);
  }
  // A teaching question never delegates actions or writes to the editor.
  async function teach(question,d,stage){
    const send=q("[data-assistant-send]");
    send.disabled=true;
    const stamp=key(),epoch=answerEpoch,book=current(),lesson=course();
    const scope=[stamp,book.id,book.round,owner()?.id,book.mode,lesson?.id].join("|");
    if(scope!==threadKey){threadKey=scope;turns=[]}
    const local=localGuide(question,d,stage);
    try{
      const material=issue(d)?.message||grade(d);
      const prompt=["你是嵌入式实验助教。只用简体中文纯文本，不生成代码，不代操作。区分仿真与实机。目标不是实测。不能根据旧对话推断本轮操作。先回应学生问题。当前实验 "+goal(d),
        lesson?brief(lesson.title+" "+lesson.formula).slice(0,160):"",
        lesson?.mode==="circuit"?"ESP32 课程 C。SETPOINT 是设定值，不能当成实测。"+(lesson.bench.combined?"通电检查与 LAB_OUT 设计计算分开验证。":"只按本课输出变量运行，没有 LAB_OUT。")+(stage>=3?brief(api.lessonWiring()?.meaning||"").slice(0,180):""):lesson?.mode==="calc"?"工程计算课。LAB_IN 是虚拟量值源输入，LAB_OUT 是学生程序计算值，至少核对两个输入点，不等同真实器件测量。":"",
        "提示级别 "+stage+"。"+(stage===1?"仅解释现象并提出一个引导问题，不给出具体接线和答案。":stage===2?"只指出检查位置。":stage===3?"解释原理，不给出最终代码。":"说明解决办法，要求学生自行验证。"),
        "已知检查结果 "+material.slice(0,300),api.current()?"当前读数 "+api.monitorSnapshot().fields.slice(0,4).map(v=>v.join(" ")).join(" / ").slice(0,200):"编辑区当前程序没有在运行，不得声称已经实测或达标。",
        "学生提问 "+question].join("\n");
      if(prompt.length>1600)throw Error("too-long");
      const answer=await api.tutorReply(prompt,turns);
      if(!answer)throw Error();
      const changed=stamp!==key()||epoch!==answerEpoch||book.id!==current().id;
      if(!changed)turns=[...turns,{role:"user",content:question},{role:"assistant",content:answer.slice(0,1200)}].slice(-6);
      api.appendAssistantMessage("assistant",{text:changed?"实验已变化，请按当前画布重新提问。":"助教 · "+stage+" 级\n"+answer});
    }catch(e){
      const reason=e.message==="too-long"?"请将长问题拆开提问。":e.message?.startsWith("内容可能")?e.message:"在线回答暂不可用";
      api.appendAssistantMessage("assistant",{text:"本机指导 · "+reason+"\n"+(stamp===key()&&epoch===answerEpoch?local:guidance(read(),1)[0])+"\n可以打开实验助教逐级检查，或在知识库检索相关资料。"});
    }finally{send.disabled=false}
  }
  function intercept(question,auto){
    const b=current();
    if(!auto&&api.spice?.intercept(question,b.mode))return true;
    const circuitQuestion=course()?.mode==="circuit"&&b.mode!=="solo"&&!auto&&!/代码|给我写|自动接线/.test(question);
    if(circuitQuestion){
      const hypothesis=resolveInput(course(),question);
      if(hypothesis){
        const {setting,reading,error}=hypothesis,live=api.current()&&api.monitorSnapshot().fields.find(([name])=>name===course().trainer.signal);
        const caution=course().id==="mcu-power"&&hypothesis.value===5?"分压高于 3.3 V，工作台会停止采样，请勿直接接入。":"";
        assist("参数推算",3);q("[data-assistant-question]").value="";
        api.appendAssistantMessage("user",{text:question});
        api.appendAssistantMessage("assistant",{text:error||["按课程模型推算 · "+setting+" → "+reading,course().formula,caution,
          live?"当前运行读数仍为 "+live[1]+"，画布参数没有改变。":"尚无运行读数，以上是推算值。"].filter(Boolean).join("\n")});
        return true;
      }
    }
    if(circuitQuestion&&
      /(?:当前|现在|实测|实际|刚才).{0,10}(?:电流|电压|亮度|输出|转角|角度|哪里接错|接线|哪根线|哪个引脚)|(?:电流|电压|输出|角度|亮度|转角)(?:现在|到底|实际)?(?:是)?多少|为什么.{0,6}(?:不亮|不转|没反应|不达标|不通过|读数不对|没有输出)|(?:哪些|哪个|哪根|还有几).{0,5}(?:没接|接错|未连|漏接|线错|引脚不对)|还差几根线/.test(question.trim())&&
      !/如果|假如|改成|换成|设为|假设|[0-9]\s*(?:k?Ω|欧|伏|V|mA|毫安|安培)/i.test(question)){
      const d=read(),live=api.current(),strip=q(".course-strip"),wire=api.lessonWiring();
      const output=strip.querySelector("output").textContent;
      const reading=api.monitorSnapshot().fields.find(([name])=>name===course().trainer.signal);
      const fault=issue(d),connected=strip.dataset.connected==="true";
      const evidence=live&&reading?"当前仿真 · "+output:"没有可核对的运行读数。"+output;
      const wiring=wire?.issue||(wire?.pairs.length?"待补 "+wire.pairs.length+" 条连接。":"");
      const details=[connected?(live&&d.verified&&!fault?"本课判定通过":"接线已通过，实验尚未达标"):"接线待检查",wiring,evidence,
        fault?.message!==output&&fault?.message!==wiring?fault?.message:"",connected&&!d.verified?wire?.meaning:"",
        course().bench.combined?"设计计算值与电路通电检查分开记录。":"仅报告本课模型提供的量，未采样的节点无法确认。"];
      assist("查看电路诊断",3);q("[data-assistant-question]").value="";
      api.appendAssistantMessage("user",{text:question});
      api.appendAssistantMessage("assistant",{text:"工作台检查 · "+details.filter(Boolean).join("\n")});return true;
    }
    if(course()?.trainer&&/^(?:请问|小芯|帮我看看|告诉我)?(?:现在|我|本次|本轮|当前|程序|实验|的|已经|是否|有没|有没有|运行|实际|仿真|工作台)*(?:达标了吗|达标了没|通过了吗|达标|读数是多少|读数是什么|测到多少|烧录成功了吗)[？?。！!]*$/.test(question.trim())){
      const d=read(),live=api.current(),measured=api.monitorSnapshot().fields.find(([name])=>name===course().trainer.signal);
      const evidence=live&&measured?measured.join(" · "):"当前程序没有可核对的运行读数。";
      const status=!live?"尚未运行编辑区的当前程序。":d.verified&&!d.rows.length?"已通过本课判定。":"当前尚未达标。";
      q("[data-assistant-question]").value="";
      api.appendAssistantMessage("user",{text:question});
      api.appendAssistantMessage("assistant",{text:"工作台检查 · "+status+"\n"+evidence+"\n"+goal(d)+(issue(d)?"\n"+issue(d).message:"")});
      return true;
    }
    if(b.mode==="create"){if(stats().enabled()||course())assist("创作问答");return false}
    if(b.mode==="qa"){assist("智能问答",2);return false}
    if(b.mode==="guide"&&auto&&!/为什么|能否|可以吗|对吗|会不会|解释|原理|[?？]/.test(question)){
      assist("请求自动接线",5);return false;
    }
    if(question==="请检查我的课程实验，下一步怎么做？"&&b.mode!=="solo")return false;
    q("[data-assistant-question]").value="";
    api.appendAssistantMessage("user",{text:question});
    const d=read();
    const explanation=/为什么|为何|原理|解释|意思|区别|怎么理解|怎么算|如何计算|怎么计算|作用|能否|有什么|是什么|是否/.test(question);
    if(b.mode==="diagnose"&&!explanation){
      assist("请求诊断",4);
      api.appendAssistantMessage("assistant",{text:[grade(d),...d.rows.map(r=>r.message),...d.manual].join("\n")});
      open("tutor");return true;
    }
    if(!explanation&&/提示|修复|改错|下一步|检查|哪里.{0,5}(错|问题)|接错|怎么接线/.test(question)&&issue(d)){
      hint();api.appendAssistantMessage("assistant",{text:guidance(d,shown(d)).at(-1)+"\n可在实验助教中继续查看提示。"});
      open("tutor");return true;
    }
    const stage=Math.max(1,shown(d));
    assist("助教提问",stage);teach(question,d,stage);return true;
  }
  check();
  api.spiceAssist=()=>assist("SPICE 仿真诊断",3);
  return {intercept,report,spiceEvidence:()=>api.spice?.evidence()||[]};
}
