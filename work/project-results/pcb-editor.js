(() => {
"use strict";
const {fresh,validate,pad,line,inspect,graphic,toKi,load,esc,mm}=XCBoard;
function sample(){
  const b=fresh("四路转接板",42,24);
  ["3V3","SDA","SCL","GND"].forEach((name,i)=>{
    const y=6+i*4;
    b.pads.push(pad("J1."+name,4,y,2.3,2.3,1,0,"rect",0,name),pad("J2."+name,38,y,2.3,2.3,1,0,"circle",0,name));
    const layer=i%2+1,w=i===0||i===3?.65:.35;
    const dy=(i-1.5)*1.9;
    const pts=[[4,y],[9,y],[13,y+dy],[29,y+dy],[33,y],[38,y]];
    for(let j=1;j<pts.length;j++)b.traces.push(line(...pts[j-1],...pts[j],w,layer,name))
  });
  return b
}
window.openBoardEditor=function({insert,initial,example,schematic,owner}){
  const host=document.createElement("div"),shadow=host.attachShadow({mode:"open"});
  const syncTheme=()=>{host.dataset.theme=document.documentElement.dataset.theme||"light"};
  syncTheme();
  const themeObserver=new MutationObserver(syncTheme);
  themeObserver.observe(document.documentElement,{attributeFilter:["data-theme"]});
  document.body.append(host);
  const tools={select:"选择",pad:"通孔",smd:"贴片",via:"过孔",trace:"布线",pan:"平移"};
  const icons={select:"M5 3l14 10-7 1-3 7z",pad:"M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18m0 6a3 3 0 1 1 0 6 3 3 0 1 1 0-6",smd:"M4 7h16v10H4zM7 10h10v4H7z",via:"M2 5h7l3 3m0 8 3 3h7M12 8a4 4 0 1 1 0 8 4 4 0 1 1 0-8",trace:"M3 16h7l7-8h4M2 14h3v4H2zm17-8h3v4h-3z",pan:"M12 2v20M2 12h20M9 5l3-3 3 3M9 19l3 3 3-3M5 9l-3 3 3 3M19 9l3 3-3 3"};
  shadow.innerHTML=`<link rel="stylesheet" href="/pcb-editor.css"><dialog aria-label="PCB 设计">
  <header><b>PCB 设计</b><input id="title" aria-label="板名" maxlength="42"><button id="new">新建</button><button id="example">示例</button>
  <button id="open">打开文件</button><input type="file" id="file" hidden accept=".json,.kicad_pcb,.epro2,.epro,.epru,.epcb,.zip,.eprj2">
  <button id="save">保存</button><button id="export">导出</button><button id="insert" class="primary">${initial?"更新工作台":"加入工作台"}</button>${initial?'<button id="copy">添加为新板</button>':""}<button id="close" aria-label="退出编辑器">×</button></header>
  <div class="designbar"><button id="schematic">原理图与封装库</button><button id="design-tools">布线与 DRC</button><button id="three">三维预览</button><small id="stack"></small></div>
  <div class="layout"><nav>${Object.keys(tools).map(k=>`<button data-mode="${k}"><svg viewBox="0 0 24 24"><path d="${icons[k]}"/></svg>${tools[k]}</button>`).join("")}</nav>
  <main><div class="bar"><button id="undo" title="撤销">↶</button><button id="redo" title="重做">↷</button>
    <select id="layer" aria-label="当前层"><option value="1">顶层铜</option><option value="2">底层铜</option></select>
    <label>线宽 <input type="number" id="width" min=".1" max="8" step=".05" value="0.4"></label>
    <select id="snap" aria-label="网格间距">${[1,.5,.25,.1,1.27,2.54].map(x=>`<option value="${x}" ${x===.5?"selected":""}>${x} mm</option>`).join("")}</select></div>
    <div class="stage"><svg id="view"><defs><pattern id="grid" patternUnits="userSpaceOnUse"><circle cx=".04" cy=".04" r=".035" fill="#cce7db" opacity=".5"/></pattern></defs><rect id="board" fill="#105847" rx=".7"/><rect id="mesh" fill="url(#grid)"/><g id="copper"></g><g id="overlay" pointer-events="none"></g></svg>
    <div class="zoom"><button id="out">−</button><button id="fit">适应画布</button><button id="in">＋</button></div><small id="xy"></small></div>
    <footer role="status"></footer>
  </main><aside><div class="tabs"><button data-tab="props">属性</button><button data-tab="nets">导通检查</button><button data-tab="files">我的板</button></div><section></section></aside></div></dialog>`;
  const q=s=>shadow.querySelector(s),all=s=>shadow.querySelectorAll(s),on=(id,f)=>q("#"+id).onclick=f;
  const dialog=q("dialog"),view=q("#view"),info=q("section"),footer=q("footer");
  const storageKey="xc.boards.v1."+(owner?.id||"guest");
  let b=initial?validate(initial):example?sample():fresh(),selected="",start,drag,mode="select",tab="props",box,undo=[],redo=[],dirty=false;
  const status=(s,error=false)=>{footer.textContent=s;footer.classList.toggle("error",error)};
  const hint=()=>status(({select:"选择焊盘可移动或改名。滚轮缩放，中键拖动画布。",trace:"点起点，再逐点布线。点焊盘结束，右键或 Esc 收笔。",pan:"拖动平移，滚轮缩放。",pad:"点击板面放置双面通孔焊盘。",via:"放置过孔，把顶层与底层走线接通。",smd:"点击板面放置当前层的贴片焊盘。"})[mode]);
  const guard=f=>async(...args)=>{try{await f(...args)}catch(e){status(e instanceof SyntaxError?"无法解析文件，请检查文件格式。":e.message,true)}};
  const remember=(prev=JSON.stringify(b))=>{undo.push(prev);if(undo.length>30||b.traces.length>1500&&undo.length>6)undo.shift();redo=[];dirty=true};
  const current=()=>selected?(selected[0]==="p"?b.pads:b.traces)[Number(selected.slice(1))]:null;
  const P=(p,side)=>p.side?side===p.side:true;
  const layer=()=>+q("#layer").value,grid=()=>+q("#snap").value;
  function frame(){
    const {w,h,x,y}=box;view.setAttribute("viewBox",[x,y,w,h].join(" "));
    const interval=grid()*Math.max(1,Math.ceil(w/180/grid()));
    for(const prop of ["width","height"]){
      q("#grid").setAttribute(prop,interval);
      for(const id of ["board","mesh"])q("#"+id).setAttribute(prop,b[prop==="width"?"w":"h"])
    }
  }
  function fit(){box={x:-b.w*.09,y:-b.h*.1,w:b.w*1.18,h:b.h*1.2};frame()}
  function zoom(n,p={x:box.x+box.w/2,y:box.y+box.h/2}){
    if(box.w*n<b.w/100||box.w*n>b.w*6)return;
    box={x:p.x+(box.x-p.x)*n,y:p.y+(box.y-p.y)*n,w:box.w*n,h:box.h*n};frame()
  }
  function preview(p){
    const c=current();
    q("#overlay").innerHTML=(c?c.id?`<circle cx="${c.x}" cy="${c.y}" r="${Math.max(c.w,c.h)*.65+.22}" fill="none" stroke="white" stroke-width=".12"/>`:`<line x1="${c.x}" y1="${c.y}" x2="${c.X}" y2="${c.Y}" stroke="white" stroke-width=".13"/>`:"")+
      (start&&p?`<line x1="${start.x}" y1="${start.y}" x2="${p.x}" y2="${p.y}" stroke="#fff" stroke-dasharray=".4 .2" stroke-width=".15"/>`:"")
  }
  function paint(){
    q("#title").value=b.name;frame();
    q("#copper").innerHTML=graphic(b,b.pads.length<=150)+XCDesign.silk(b);
    const select=q("#layer");
    if(select.options.length!==b.layers){
      while(select.options.length>2)select.remove(2);
      for(let j=3;j<=b.layers;j++)select.add(new Option("内层 "+(j-2),j));
      if(!select.value)select.value="1"
    }
    q("#stack").textContent=b.layers+" 层 · "+b.w+" × "+b.h+" mm"+(b.sch?" · "+b.sch.parts.length+" 个器件":"");
    q("#undo").disabled=!undo.length;q("#redo").disabled=!redo.length;preview();
  }
  function tool(m){
    mode=m;start=null;drag=null;view.dataset.mode=m;
    all("[data-mode]").forEach(e=>e.classList.toggle("active",e.dataset.mode===m));hint();preview()
  }
  function refresh(t=tab){
    tab=t;paint();all("[data-tab]").forEach(e=>e.classList.toggle("active",e.dataset.tab===t));
    if(t==="tools")return XCWorkspace.tools({b,info,guard,layer,width:()=>+q("#width").value,apply:(next,msg)=>{
      const validated=validate(next);remember();b=validated;selected="";tool("select");refresh("tools");status(msg)
    }});
    if(t==="files")return files();
    if(t==="nets")return networks();
    if(t==="export")return downloads();
    const p=current(),o=p||b;
    if(t==="props")info.parentElement.scrollTop=0;
    function field(k,label,type="number"){
      return `<label>${label}<input data-key="${k}" value="${esc(o[k])}" type="${type}" step="any" maxlength="48"></label>`
    }
    const component=p?.id&&b.sch?.parts.find(c=>p.id.startsWith(c.ref+"."));
    const f=component&&XCDesign.definition(component);
    const pin=f?.pins?.find(t=>component.ref+"."+t.name===p.id);
    info.innerHTML=`<h3>${!p?"板框":p.id?"焊盘":"铜线"} <small>mm</small></h3>`+
      (pin?`<p class="pad-part"><strong>${esc(component.ref+" · "+f.title)}</strong><br>${esc(f.footprint||f.id)}<br>引脚 ${esc(pin.name+" "+(pin.label||""))}</p>`:"")+
      (!p?`<div class="pair">${field("w","宽度")}${field("h","高度")}</div>
       <h3>快捷封装</h3><div class="pair"><label>针数<input id="num" type="number" value="4" min="2" max="40"></label><label>间距<input id="pitch" type="number" step=".01" value="2.54"></label></div>
       <button id="header">放置单排排针</button><button id="dip">放置双列 DIP</button>
       <p>排针和 DIP 按每排针数放置，DIP 排距 7.62 mm。点击焊盘可修改名称和外接状态。</p>
       <h3>外接引脚</h3><button id="ports">管理焊盘 · ${b.pads.length}</button>`:
       (p.id?field("id","引脚名","text"):"")+field("net","网络名（选填）","text")+`<div class="pair">${field("x","X")}${field("y","Y")}
       ${p.id?field("w","宽度")+field("h","高度")+field("angle","角度 °")+(p.side===0?field("drill","孔径"):""):
        field("X","终点 X")+field("Y","终点 Y")+field("width","线宽")}</div>`+
        (p.id?`<label>形状<select data-key="shape"><option value="circle">圆形</option><option value="oval">椭圆</option><option value="rect">矩形</option></select></label><label class="inline"><input type="checkbox" data-key="port" ${p.port?"checked":""}>工作台外接引脚</label>`:"")+
        (p.side?`<label>铜层<select data-key="side"><option value="1">顶层</option><option value="2">底层</option>${p.id?"":Array.from({length:b.layers-2},(_,i)=>`<option value="${i+3}">内层 ${i+1}</option>`).join("")}</select></label>`:"<p>贯穿所有铜层</p>")+
        '<button id="remove">删除所选</button><button id="deselect">板框属性</button>')+
      `<h3>板上图形</h3><p>${b.pads.length} 个焊盘 / ${b.traces.length} 段走线</p><p><i></i> 顶层　<i class="blue"></i> 底层</p>
      <p>从原理图生成的 ESP32 板可在工作台虚拟烧录。分立器件按简化电气模型计算，裸焊盘和导入的铜层仅提供连接。</p>${b.notes.map(s=>"<p class='warn'>"+esc(s)+"</p>").join("")}`;
    for(const el of all("[data-key]")){
      const k=el.dataset.key;
      if(el.tagName==="SELECT")el.value=o[k];
      if(p?.id&&b.sch?.parts.some(c=>p.id.startsWith(c.ref+"."))&&!["net","port"].includes(k))el.disabled=true;
      el.onchange=guard(()=>{
        const prev=JSON.stringify(b);
        try{
          const v=el.type==="checkbox"?el.checked:el.type==="number"||k==="side"?Number(el.value):el.value.trim();
          if(!p&&b.outline.length)throw Error("导入板边保持原尺寸。");
          if((k==="id"&&(!v||v.includes(":")))||((k==="drill"||k==="width"||k==="w"||k==="h")&&v<=0))throw Error("尺寸或引脚名无效。");
          if(p?.id&&["x","y"].includes(k))move(p,{...p,[k]:v});else o[k]=v;
          b=validate(b);remember(prev);if(!p)fit();refresh()
        }catch(e){b=JSON.parse(prev);refresh();throw e}
      })
    }
    if(p){on("remove",remove);on("deselect",()=>{selected="";refresh()})}
    else {on("header",()=>array(false));on("dip",()=>array(true));on("ports",ports)}
  }
  function ports(){
    info.innerHTML='<h3>工作台引脚</h3><button id="none">全部取消</button><button id="all">全部选中</button><p>只勾选需要接线的焊盘。内部焊盘仍参与导通。</p><div id="rows"></div>';
    const render=()=>q("#rows").innerHTML=b.pads.map((p,i)=>`<label class="inline"><input type="checkbox" data-port="${i}" ${p.port?"checked":""}>${esc(p.id)}　${esc(p.net)}</label>`).join("");
    render();q("#rows").onchange=e=>{remember();b.pads[+e.target.dataset.port].port=e.target.checked;paint()};
    for(const id of ["all","none"])on(id,()=>{remember();b.pads.forEach(p=>p.port=id==="all");paint();render()})
  }
  function networks(){
    const r=inspect(b);
    info.innerHTML=`<h3>导通检查</h3><p>${r.ports.length} 个外接引脚 · ${r.groups.length} 组，点按查看铜线</p>`+
      [...r.issues,...r.warnings].slice(0,12).map(s=>'<p class="warn">'+esc(s)+'</p>').join("")+
      r.groups.map((g,i)=>'<button class="net" data-group="'+i+'">'+g.map(esc).join(" ↔ ")+"</button>").join("")+
      "<p>检查铜箔接触、断网、异名短接、孔径和矩形范围。生产前仍需在 EDA 中核对间距、板边、钻孔和设计规则。</p>"
    function highlight(e){
      const g=r.groups[Number(e.currentTarget.dataset.group)];
      const root=r.ids[b.pads.findIndex(p=>p.id===g[0])];
      all("[data-group]").forEach(btn=>btn.classList.toggle("active",btn===e.currentTarget));
      for(const v of all("#copper [data-hit]")){
        const key=v.dataset.hit;
        if(key.startsWith("o"))continue;
        const i=Number(key.slice(1))+(key.startsWith("t")?b.pads.length:0);
        v.style.opacity=r.ids[i]===root?1:.14;
      }
      status(g.join(" ↔ "))
    }
    all("[data-group]").forEach(el=>el.onclick=highlight)
  }
  function array(dip){
    const n=+q("#num").value,s=+q("#pitch").value;
    if(!(Number.isInteger(n)&&n>=2&&n<=40&&s>=1.9&&s*(n-1)<=b.w-2&&b.h>=(dip?10:3)))return status("请检查针数、间距和板框尺寸。",true);
    remember();let j=1;while(b.pads.some(p=>p.id.startsWith("J"+j+".")))j++;
    const x=(b.w-(n-1)*s)/2,y=b.h/2-(dip?3.81:0);
    for(let i=0;i<(dip?2*n:n);i++)b.pads.push(pad("J"+j+"."+(i+1),x+s*(i<n?i:2*n-1-i),y+(i<n?0:7.62),1.7,1.7,.9,0,i?"circle":"rect"));
    refresh();status("已居中放置。选择焊盘后拖动，按住 Shift 可整体移动同一排针组。")
  }
  function remove(){
    if(!current())return;if(current().id&&b.sch?.parts.some(c=>current().id.startsWith(c.ref+".")))return status("请从原理图删除封装。",true);remember();(selected.startsWith("p")?b.pads:b.traces).splice(+selected.slice(1),1);selected="";refresh("props")
  }
  function move(p,to){
    for(const l of b.traces)if(P(p,l.side)){
      if(l.x===p.x&&l.y===p.y){l.x=to.x;l.y=to.y}
      if(l.X===p.x&&l.Y===p.y){l.X=to.x;l.Y=to.y}
    }
    p.x=to.x;p.y=to.y
  }

  const point=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(view.getScreenCTM().inverse());
  function snap(e){
    const p=point(e),step=grid(),hit=e.target.closest("[data-hit]")?.dataset.hit;
    if(mode==="trace"&&hit?.startsWith("p")){const a=b.pads[+hit.slice(1)];return {x:a.x,y:a.y,side:a.side}}
    return {x:mm(Math.round(p.x/step)*step),y:mm(Math.round(p.y/step)*step)}
  }
  function travel(from,to){
    if(!from.length)return;to.push(JSON.stringify(b));b=JSON.parse(from.pop());dirty=true;selected="";tool("select");refresh("props")
  }
  view.oncontextmenu=e=>{e.preventDefault();start=null;preview();hint()};
  view.onwheel=e=>{e.preventDefault();zoom(e.deltaY<0?.85:1/.85,point(e))};
  view.onpointerdown=e=>{
    if(e.button===2)return;
    const pos=snap(e),hit=e.target.closest("[data-hit]")?.dataset.hit;
    if(mode==="pan"||e.button===1){view.setPointerCapture(e.pointerId);drag={pan:true,pos:point(e)};return}
    if(mode==="select"){
      selected=hit&&!hit.startsWith("o")?hit:"";
      if(selected.startsWith("p")){
        view.setPointerCapture(e.pointerId);
        const p=current(),key=p.id.split(".")[0]+".";
        drag={prev:JSON.stringify(b),p,group:(e.shiftKey||b.sch?.parts.some(c=>c.ref+"."===key))&&p.id.includes(".")?b.pads.filter(p=>p.id.startsWith(key)):[p],x:e.clientX,y:e.clientY}
      }
      refresh("props");return
    }
    if(pos.x<0||pos.y<0||pos.x>b.w||pos.y>b.h)return;
    if(mode==="trace"){
      if(pos.side&&pos.side!==layer())return status("贴片焊盘在另一层，请切换铜层或使用过孔。",true);
      if(!start){start=pos;status("点下一处布线，点焊盘结束。");return}
      if(start.x===pos.x&&start.y===pos.y)return;
      const w=+q("#width").value;if(w<.1||w>8)return status("线宽范围 0.1 到 8 mm。",true);
      remember();b.traces.push(line(start.x,start.y,pos.x,pos.y,w,layer()));start=pos.side!=null?null:pos;selected="";
      if(!start)hint();
    }else{
      if(mode==="smd"&&layer()>2)return status("贴片焊盘只能放在顶层或底层。",true);
      remember();const via=mode==="via",smd=mode==="smd";
      let i=1,prefix=via?"V":"P";while(b.pads.some(p=>p.id===prefix+i))i++;
      selected="p"+b.pads.length;
      b.pads.push(pad(prefix+i,pos.x,pos.y,via?1:2,via?1:smd?1.2:2,via?.45:smd?0:1,smd?layer():0,smd?"rect":"circle",0,"",!via))
    }
    refresh("props")
  };
  view.onpointermove=e=>{
    const pos=snap(e);q("#xy").textContent=pos.x+" , "+pos.y+" mm";
    if(drag?.pan){const a=point(e);box.x+=drag.pos.x-a.x;box.y+=drag.pos.y-a.y;frame();return}
    if(drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>3){
      const dx=pos.x-drag.p.x,dy=pos.y-drag.p.y;
      for(const p of drag.group)move(p,{x:mm(p.x+dx),y:mm(p.y+dy)});
      drag.changed=true;paint()
    }
    if(start)preview(pos)
  };
  view.onpointercancel=view.onpointerup=()=>{if(drag?.changed){remember(drag.prev);refresh()}drag=null};
  function replace(next){
    if(dirty&&!confirm("当前修改未保存，仍要切换电路板吗？"))return;
    b=validate(next);dirty=false;undo=[];redo=[];selected="";tool("select");fit();refresh("props");
    if(b.notes.length)status(b.notes.find(s=>s.includes("内层走线"))||b.notes[0],true)
  }
  const saved=()=>JSON.parse(localStorage.getItem(storageKey)||"[]");
  function files(){
    const list=saved();
    info.innerHTML='<h3>保存在此浏览器</h3><p>换电脑前请导出 PCB 文件。</p>'+list.map((v,i)=>`<div class="stored"><button data-read="${i}">${esc(v.name)}</button><button data-del="${i}" title="删除此存档">×</button></div>`).join("");
    all("[data-read]").forEach(el=>el.onclick=guard(()=>replace(list[el.dataset.read])));
    all("[data-del]").forEach(el=>el.onclick=guard(()=>{if(confirm("删除此浏览器里的这份电路板？")){list.splice(+el.dataset.del,1);localStorage.setItem(storageKey,JSON.stringify(list));files()}}))
  }
  function download(s,ext){
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([s],{type:"application/octet-stream"}));a.download=b.name+ext;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)
  }
  function downloads(){
    info.innerHTML=`<h3>导出电路板</h3><button id="native">芯创 PCB · JSON</button><p>保留所有可编辑图形和外接引脚设置，适合继续设计。</p>
    <button id="ki">KiCad · .kicad_pcb</button><p>导出板边、焊盘、走线和网络。焊盘合并为一个封装，过孔转为通孔焊盘。导入文件的原有元件库、铺铜和设计规则不保留。</p>
    <h3>制造与装配</h3><button id="pack">Gerber 与钻孔 · ZIP</button><button id="bom">BOM 与贴片坐标 · ZIP</button><p>按默认规则复查。生产前需在 CAM 中核对板边、孔位、铜层及阻焊。坐标原点为左下角。</p>
    <h3>可打开的文件</h3><p>芯创 JSON、KiCad PCB、嘉立创标准版 PCB 源码 JSON、专业版 EPRO2 / EPRU / EPRO / EPCB。建议优先使用完整工程包。</p>`;
    on("pack",guard(()=>{download(XCFab.zip(XCFab.fabrication(validate(b))),"-CAM.zip");status("已导出工程预览包，请勿未经核对直接投产。")}));
    on("bom",guard(()=>{if(!b.sch)throw Error("未绑定封装，请从原理图生成 PCB。");download(XCFab.zip(XCFab.assembly(b)),"-BOM.zip")}));
    on("native",guard(()=>{download(JSON.stringify(validate(b),null,2),".xcpcb.json");dirty=false;status("已导出可编辑 PCB。")}));
    on("ki",guard(()=>{const r=inspect(b);r.issues=r.issues.filter(s=>!s.includes("外接引脚"));checkExport(r);download(toKi(b),".kicad_pcb");status("已导出 KiCad 铜层设计，请在生产前完整复核。")}))
  }
  function checkExport(r){
    if(r.issues.length)throw Error(r.issues[0]);
    if(r.warnings.length&&!confirm(r.warnings.slice(0,4).join("\n")+"\n仅按当前可见铜层继续吗？"))throw Error("已取消，请核对导通检查。")
  }
  on("open",()=>q("#file").click());
  q("#file").onchange=guard(async e=>{
    const file=e.target.files[0];e.target.value="";if(!file)return;
    status("正在本机读取 PCB 文件…");
    const list=await load(file);
    if(!list.length)throw Error("没有识别到 PCB，请导出含 PCB 的完整工程。");
    if(list.length===1)return replace(list[0]);
    info.innerHTML="<h3>选择电路板</h3>"+list.map((v,i)=>`<button data-read="${i}">${esc(v.name)} · ${v.pads.length} 个焊盘</button>`).join("");
    all("[data-read]").forEach(el=>el.onclick=guard(()=>replace(list[el.dataset.read])));
  });
  on("save",guard(()=>{
    const list=saved(),n=list.findIndex(s=>s.name===b.name);
    if(n>=0){if(!confirm("替换本机保存的同名电路板？"))return;list.splice(n,1)}
    try{localStorage.setItem(storageKey,JSON.stringify([validate(b),...list]))}catch{throw Error("本机存储空间不足，请导出 JSON。")}
    dirty=false;status("已保存至此浏览器的「我的板」。");refresh("files")
  }));
  on("new",()=>replace(fresh("新电路板")));on("example",()=>replace(sample()));
  on("export",()=>refresh("export"));
  q("#title").onchange=e=>{remember();b.name=e.target.value.trim()||"新电路板";paint()};
  on("undo",()=>travel(undo,redo));on("redo",()=>travel(redo,undo));
  on("in",()=>zoom(.8));on("out",()=>zoom(1.25));on("fit",fit);
  q("#layer").onchange=()=>{start=null;preview();hint()};
  q("#snap").onchange=frame;
  all("[data-mode]").forEach(el=>el.onclick=()=>{tool(el.dataset.mode);selected="";refresh("props")});
  all("[data-tab]").forEach(el=>el.onclick=guard(()=>refresh(el.dataset.tab)));
  const close=()=>{themeObserver.disconnect();dialog.close();host.remove()};
  on("close",()=>{if(!dirty||confirm("未保存的修改将丢失，退出设计吗？"))close()});
  dialog.oncancel=e=>{e.preventDefault();if(mode!=="select")tool("select");else q("#close").click()};
  dialog.onkeydown=e=>{
    e.stopPropagation();if(e.target.matches("input,select"))return;
    if(e.key==="Delete")remove();
    if((e.ctrlKey||e.metaKey)&&e.key==="z"){e.preventDefault();q(e.shiftKey?"#redo":"#undo").click()}
    if((e.ctrlKey||e.metaKey)&&e.key==="s"){e.preventDefault();q("#save").click()}
  };
  function apply(update){
    const r=inspect(b);if(r.issues.length)refresh("nets");checkExport(r);insert(validate(b),update);close()
  }
  on("insert",guard(()=>apply(!!initial)));
  if(initial)on("copy",guard(()=>apply(false)));
  function design(demo){
    XCWorkspace.schematic(dialog,b,(next,failed)=>{
      const validated=validate(next);remember();b=validated;selected="";tool("select");fit();refresh("tools");
      status(failed.length?"还有 "+failed.length+" 条连接需手动布线 · "+failed[0]:"已生成 PCB。请检查 DRC，确认后加入工作台。",!!failed.length)
    },demo)
  }
  on("schematic",()=>design(false));
  on("three",()=>XCWorkspace.preview(dialog,b));
  on("design-tools",guard(()=>{refresh("tools");info.parentElement.scrollTop=0}));
  dialog.showModal();fit();tool("select");refresh();
  if(schematic)design(true);
};
})();
