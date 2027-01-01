// Only explicit learning summaries are shared between pages. Project files own the full notebook.
export const urlFor = (u, owner, solo=false) => {
  if(!u)return "/learn";
  const {practice,launch,read,pcb}=Academy;
  const value=read(owner,u).setting;
  if(u.bench&&(solo||(!u.pcb&&!u.program&&!u.route)))return Academy.exercise(u,value)+(solo?"&independent=1":"");
  if(u.pcb)return pcb.link(u,value);
  if(u.trainer)return practice(u,value).exercise+(solo?"&independent=1":"");
  if(u.program)return practice(u,value).url+(solo?"&solo=1":"");
  if(u.route&&u.experiment!==false)return launch(u)+(solo?"&solo=1":"");
  return Academy.course(u);
};
export function variation(u){
  if(!u)return;
  const pair={"stm32-gpio":"8051-gpio","8051-gpio":"stm32-gpio","adc":"divider","divider":"adc",
    "servo":"pwm","pwm":"servo","i2c":"weather","weather":"i2c","motor":"rover","rover":"motor",
    "step":"motor","led":"button","button":"led","ble":"wifi","wifi":"ble","pump":"weather"};
  if(pair[u.id])return Academy.lookup(pair[u.id]);
  if(u.pcb)return Academy.pcb.related(u)||Academy.lookup("led");
  if(u.trainer&&!u.bench){
    const other=Academy.trackFor(u)?.id==="stm32"?"8051":"stm32";
    const same=Academy.lookup(u.id.startsWith("chip-")?"chip-"+other:other+"-"+u.id.split("-").at(-1));
    if(same?.trainer)return same;
    const list=Academy.trackFor(u)?.lessons||[];
    return list[(list.indexOf(u)+1)%list.length];
  }
  return Academy.lookup(u.related)||Academy.lookup("led");
}
export const reviewTopics={
  "电源安全":"mcu-power","器件参数":"ohm-power","驱动与负载":"motor","总线通信":"i2c",
  "信号与引脚":"mcu-register","线路连通":"led","程序与环境":"mcu-blink","目标验证":"mcu-if"
};
const prefix=owner=>"xc.tutor.v1."+(owner?.id||"visitor");
export function memory(owner){
  const key=prefix(owner);
  const enabled=()=>{try{return localStorage.getItem(key+".allow")==="yes"}catch{return false}};
  const read=()=>{
    if(!enabled())return [];
    try{
      const rows=JSON.parse(localStorage.getItem(key)||"[]");
      return Array.isArray(rows)?rows.filter(r=>r&&typeof r.name==="string"&&Array.isArray(r.faults)&&Array.isArray(r.pins)).slice(0,120):[];
    }catch{return []}
  };
  function remember(item){
    if(!enabled())return false;
    const rows=read(),prev=rows.find(r=>r.id===item.id);
    const combined={...prev,...item,time:Date.now(),
      help:Math.max(prev?.help||0,item.help||0),
      faults:[...new Set([...(prev?.faults||[]),...(item.faults||[])])].slice(0,10),
      pins:[...new Set([...(prev?.pins||[]),...(item.pins||[])])].slice(0,24)};
    if(combined.help)combined.independent=false;
    try{localStorage.setItem(key,JSON.stringify([combined,...rows.filter(r=>r.id!==item.id)].slice(0,120)));return true}
    catch{return false}
  }
  function toggle(allow){
    try{
      if(allow)localStorage.setItem(key+".allow","yes");
      else{
        localStorage.removeItem(key);localStorage.removeItem(key+".allow");
        localStorage.removeItem("xinchuang.review.v1."+(owner?.id||"visitor"));
      }
      return true
    }catch{return false}
  }
  return {read,enabled,toggle,remember};
}
export function consent(owner,box){
  const m=memory(owner);
  if(!box.checked&&!confirm("关闭并清空本机小芯实验记忆？已保存的项目记录与课程笔记会保留。")){
    box.checked=m.enabled();return false;
  }
  if(!m.toggle(box.checked)){box.checked=m.enabled();return false}
  return true;
}
export const consentText="允许小芯在此浏览器记住项目名称、芯片、易错引脚、用过的提示和实验结果，用于推荐练习。关闭时清空。";
export function recommend(owner){
  const rows=memory(owner).read(),counts=new Map();
  for(const r of rows)for(const name of r.faults)counts.set(name,1+(counts.get(name)||0));
  const [name,n]=[...counts].sort((a,b)=>b[1]-a[1])[0]||[];
  const latest=rows.find(r=>r.verified&&r.help&&Academy.lookup(r.lesson));
  const wrong=Academy.ordered.find(u=>Academy.read(owner,u).needsReview);
  if(n>=2&&Object.hasOwn(reviewTopics,name))return {reason:n+" 轮实验出现「"+name+"」问题",lesson:Academy.lookup(reviewTopics[name])};
  if(latest)return {reason:"上次使用了提示，换一道题独立验证",lesson:variation(Academy.lookup(latest.lesson))};
  if(wrong)return {reason:"上次自测仍需复习",lesson:wrong};
  return {reason:"练习判定电平与电流方向",lesson:Academy.lookup("stm32-gpio")};
}
