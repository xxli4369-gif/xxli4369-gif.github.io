// Editable two-layer copper geometry in millimetres. No executable content from files.
(() => {
"use strict";
const mm=n=>Math.round(n*1e5)/1e5, rad=a=>a*Math.PI/180;
const clean=(s,n=60)=>String(s??"").replace(/[\u0000-\u001f\u007f]/g," ").trim().slice(0,n);
const esc=s=>clean(s,512).replace(/[<>&"']/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;","'":"&#39;"}[c]));
function check(ok,msg="文件数据不完整或坐标超出编辑范围"){if(!ok)throw Error(msg)}
function fresh(name="转接板",w=50,h=32){return {format:"XC-PCB-1",name,w,h,layers:2,pads:[],traces:[],outline:[],notes:[]}}
function pad(id,x,y,w=2,h=w,drill=1,side=0,shape="circle",angle=0,net="",port=true){
  return {id:clean(id).replaceAll(":","-"),x:mm(x),y:mm(y),w:mm(w),h:mm(h),drill:mm(drill),side,shape,angle:mm(angle),net:clean(net),port:!!port}
}
const line=(x,y,X,Y,width=.4,side=1,net="")=>({x:mm(x),y:mm(y),X:mm(X),Y:mm(Y),width:mm(width),side,net:clean(net)});
function validate(raw){
  check(raw?.format==="XC-PCB-1","请选择芯创 PCB、KiCad PCB 或嘉立创 PCB 文件。");
  const b=fresh(clean(raw.name)||"未命名板",raw.w,raw.h);
  if([2,4,6].includes(raw.layers))b.layers=raw.layers;
  if(raw.sch)b.sch=XCDesign.validate(raw.sch);
  const num=v=>Number.isFinite(v)&&Math.abs(v)<=5000;
  check([b.w,b.h].every(v=>num(v)&&v>=1&&v<=1500),"板宽和板高需在 1 到 1500 mm 之间。");
  check(Array.isArray(raw.pads)&&raw.pads.length<=8000&&Array.isArray(raw.traces)&&raw.traces.length<=24000&&Array.isArray(raw.outline)&&raw.outline.length<=4000,"本版最多支持 8000 个焊盘、24000 段走线和 4000 条板边。");
  const names=new Set();
  for(const p of raw.pads){
    check([p.x,p.y,p.w,p.h,p.drill,p.angle].every(num)&&p.w>0&&p.h>0&&p.drill>=0&&[0,1,2].includes(p.side)&&["rect","circle","oval"].includes(p.shape));
    const q=pad(p.id,p.x,p.y,p.w,p.h,p.drill,p.side,p.shape,p.angle,p.net,p.port);
    check(q.id&&!names.has(q.id)&&!/^(NC|Reserved)(-?\d+)?$/i.test(q.id),"引脚名不可重复、留空或使用 NC。");names.add(q.id);b.pads.push(q);
  }
  for(const list of ["traces","outline"])for(const l of raw[list]){
    check([l.x,l.y,l.X,l.Y,l.width].every(num)&&l.width>0&&Number.isInteger(l.side)&&l.side>=1&&l.side<=b.layers);
    b[list].push(line(l.x,l.y,l.X,l.Y,l.width,l.side,l.net));
  }
  b.notes=(raw.notes||[]).slice(0,20).map(s=>clean(s,140));
  return b;
}
const rot=(x,y,a)=>[x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];
function dist(x,y,a,b,c,d){
  const u=c-a,v=d-b,t=Math.min(1,Math.max(0,((x-a)*u+(y-b)*v)/(u*u+v*v||1)));
  return Math.hypot(x-a-t*u,y-b-t*v)
}
function seg(a,b){
  const cross=(l,x,y)=>(l.X-l.x)*(y-l.y)-(l.Y-l.y)*(x-l.x);
  const split=(l,r)=>cross(l,r.x,r.y)*cross(l,r.X,r.Y)<0;
  if(split(a,b)&&split(b,a))return 0;
  const ends=(l,r)=>Math.min(dist(l.x,l.y,r.x,r.y,r.X,r.Y),dist(l.X,l.Y,r.x,r.y,r.X,r.Y));
  return Math.min(ends(a,b),ends(b,a));
}
// Circles, ovals and traces use capsule distances. Rectangles use rotated edges.
function primitive(p){
  let r=0,pts=[];
  if(p.X!=null){pts=[[p.x,p.y],[p.X,p.Y]];r=p.width/2}
  else{
    const a=p.w/2,b=p.h/2;
    if(p.shape==="rect")pts=[[-a,-b],[a,-b],[a,b],[-a,b]];
    else{r=Math.min(a,b);pts=[[r-a,r-b],[a-r,b-r]]}
    pts=pts.map(([u,v])=>{const [x,y]=rot(u,v,rad(-p.angle));return [p.x+x,p.y+y]})
  }
  const xs=pts.map(v=>v[0]),ys=pts.map(v=>v[1]);
  const edges=pts.map(([x,y],i)=>{const [X,Y]=pts[(i+1)%pts.length];return {x,y,X,Y}});
  if(pts.length===2)edges.pop();
  return {p,r,edges,l:Math.min(...xs)-r,t:Math.min(...ys)-r,h:Math.max(...ys)+r,w:Math.max(...xs)+r};
}
function touches(a,b){
  if(a.p.side&&b.p.side&&a.p.side!==b.p.side)return false;
  const inside=(m,n)=>m.edges.length===4&&m.edges.every(l=>(l.X-l.x)*(n.y-l.y)>=(l.Y-l.y)*(n.x-l.x));
  return inside(a,b.p)||inside(b,a.p)||a.edges.some(l=>b.edges.some(k=>seg(l,k)<=a.r+b.r+1e-6))
}
function inspect(b){
  const items=b.pads.concat(b.traces),parent=items.map((_,i)=>i);
  function root(i){while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i}
  const issues=new Set(),warnings=new Set(b.notes);
  const bounds=items.map((p,i)=>({...primitive(p),i})).sort((a,b)=>a.l-b.l);
  let budget=2500000;
  for(let i=0;i<bounds.length;i++){
    const a=bounds[i];
    if(a.l<-.001||a.t<-.001||a.w>b.w+.001||a.h>b.h+.001)issues.add("存在越过板框范围的铜线或焊盘");
    if(a.p.id&&!a.p.side&&!a.p.drill)issues.add("通孔焊盘需要非零孔径");
    if(a.p.id&&a.p.drill>=Math.min(a.p.w,a.p.h))issues.add("钻孔不能大于或等于焊盘尺寸");
    for(let j=i+1;j<bounds.length&&bounds[j].l<=a.w+.000001;j++){
      check(--budget>0,"铜图形过密，请拆分设计后重试。");
      const z=bounds[j];if(z.t>a.h||z.h<a.t)continue;
      if(touches(a,z))parent[root(z.i)]=root(a.i);
    }
  }
  const names=new Map(),nets=new Map(),groups=new Map();
  items.forEach((p,i)=>{
    const k=root(i);
    if(p.net){
      if(names.has(k)&&names.get(k)!==p.net)issues.add("网络短接 "+names.get(k)+" / "+p.net);
      if(nets.has(p.net)&&nets.get(p.net)!==k)warnings.add("网络未连通 "+p.net);
      names.set(k,p.net);nets.set(p.net,k);
    }
    if(!groups.has(k))groups.set(k,[]);
    if(p.port)groups.get(k).push(p.id);
  });
  const ports=b.pads.filter(p=>p.port);
  if(!ports.length&&!b.sch?.parts.length)issues.add("请选择至少一个焊盘作为外接引脚");
  if(ports.length>512)issues.add("工作台最多支持 512 个外接引脚，请减少勾选");
  const links=[...groups.values()].flatMap(g=>g.slice(1).map(n=>[g[0],n]));
  if(!links.length)warnings.add("外接引脚之间尚无导通路径");
  return {ports,links,groups:[...groups.values()].filter(g=>g.length),issues:[...issues],warnings:[...warnings],ids:items.map((_,i)=>root(i)),names};
}
function graphic(b,labels=false){
  const color=s=>["","#f8b35f","#80baff","#fba1cf","#bcadff","#87e3c3","#f5f599"][s];
  const path=(p,i,kind)=>`<line data-hit="${kind}${i}" x1="${p.x}" y1="${p.y}" x2="${p.X}" y2="${p.Y}" stroke="${kind==="t"?color(p.side):"#f4fff7"}" stroke-width="${p.width}" stroke-linecap="round"/>`;
  return b.outline.map((p,i)=>path(p,i,"o")).join("")+b.traces.map((p,i)=>path(p,i,"t")).join("")+b.pads.map((p,i)=>
    `<g data-hit="p${i}"><rect x="${p.x-p.w/2}" y="${p.y-p.h/2}" width="${p.w}" height="${p.h}" rx="${p.shape==="rect"?0:Math.min(p.w,p.h)/2}" transform="rotate(${-p.angle} ${p.x} ${p.y})" fill="${p.side===2?"#a8d7ff":"#ffda84"}" stroke="#67482b" stroke-width=".055"/>${p.drill?`<circle cx="${p.x}" cy="${p.y}" r="${p.drill/2}" fill="#091f28"/>`:""}${labels&&p.port?`<text x="${p.x}" y="${p.y-p.h/2-.43}" text-anchor="middle" font-family="sans-serif" font-size="1.02" fill="white" pointer-events="none">${esc(p.id)}</text>`:""}</g>`).join("")
}
function model(raw,key){
  const b=validate(raw),r=inspect(b);check(!r.issues.length,r.issues.slice(0,2).join("，"));
  const electrical=b.sch?XCDesign.circuit(b,r):null;
  if(electrical){
    check(electrical.parts.length===b.sch.parts.length,"封装焊盘不完整，请重新生成。");
    const errs=XCDesign.drc(b).errors;
    check(!errs.length,errs[0])
  }
  const ratio=b.w/b.h,width=Math.min(740,Math.max(310,b.w*9),640*ratio);
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${b.w} ${b.h}" width="${Math.round(b.w*12)}" height="${Math.round(b.h*12)}"><rect width="100%" height="100%" rx="0.8" fill="#10604f"/>${graphic(b,r.ports.length<50)}${b.sch?XCDesign.silk(b):""}</svg>`;
  return {key,electrical,controller:!!electrical?.cpu,name:b.name,category:"自定义",tags:["PCB","电路板"],pcb:b,width,height:width/ratio,ratio,layout:"pcb",
    contacts:r.ports.map(p=>[p.id,p.x*100/b.w,p.y*100/b.h]),bridges:r.links,src:"data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg)}
}
function imported(name){
  const b=fresh(name),ids=new Set();
  function add(p){
    let base=p.id.slice(0,48)||"P",i=1;
    if(/^(NC|Reserved)(-?\d+)?$/i.test(base))base="PAD-"+base;
    p.id=base;while(ids.has(p.id))p.id=base+"-"+(++i);
    ids.add(p.id);b.pads.push(p)
  }
  function finish(){
    check(b.pads.length<=8000&&b.traces.length<=24000&&b.outline.length<=4000,"工程超出编辑器容量。");
    check(b.pads.length||b.traces.length,"没有读到可用的 PCB 焊盘或铜线，请确认文件含有 PCB 文档。");
    const xs=[],ys=[];
    for(const p of b.outline.length?b.outline:b.pads.concat(b.traces)){
      xs.push(p.x,p.X??p.x);ys.push(p.y,p.Y??p.y)
    }
    const margin=b.outline.length?0:Math.max(3,...b.pads.map(p=>Math.max(p.w,p.h)/2+1));
    const x=Math.min(...xs)-margin,y=Math.min(...ys)-margin;
    b.w=mm(Math.max(...xs)-x+margin);b.h=mm(Math.max(...ys)-y+margin);
    for(const p of [...b.outline,...b.pads,...b.traces]){
      p.x=mm(p.x-x);p.y=mm(p.y-y);if(p.X!=null){p.X=mm(p.X-x);p.Y=mm(p.Y-y)}
    }
    if(!b.outline.length)b.notes.push("未识别完整板边，已按铜图形估算矩形范围");
    b.notes.push("仅转换支持的直线铜箔、焊盘和直线板边。KiCad 最多保留四个内层，嘉立创仅转换外层。丝印、敷铜、弧形、规则和元件行为不导入，异形焊盘近似显示。");
    if(!b.pads.some(p=>p.port)&&b.pads.length<129)for(const p of b.pads)p.port=!p.via;
    return validate(b)
  }
  return {b,add,finish}
}

function kiTree(text){
  const stack=[[]];
  for(const m of text.matchAll(/"(?:[^"\\]|\\.)*"|[()]|[^\s()"]+/g)){
    const a=m[0],top=stack.at(-1);
    if(a==="("){const n=[];top.push(n);stack.push(n);check(stack.length<140)}
    else if(a===")"){check(stack.length>1);stack.pop()}
    else top.push(a.startsWith('"')?a.slice(1,-1).replace(/\\(["\\])/g,"$1"):a);
  }
  check(stack.length===1&&stack[0].length===1&&Array.isArray(stack[0][0]),"KiCad 文件结构不完整。");
  return stack[0][0]
}
// A standalone footprint is a component template, never an entire PCB. Reject
// unsupported geometry instead of quietly dropping part of a footprint.
function readFootprint(text){
  check(typeof text==="string"&&text.length<=2000000,"单个封装文件限 2 MB。");
  const root=kiTree(text),child=(r,k)=>r.find(t=>Array.isArray(t)&&t[0]===k)||[];
  check(["footprint","module"].includes(root[0])&&typeof root[1]==="string","请选择 KiCad .kicad_mod 封装文件。");
  check(child(root,"layer")[1]==="F.Cu"&&!child(root,"zone").length,"暂仅支持不含区域的正面封装。");
  const pins=[];
  for(const p of root.filter(t=>Array.isArray(t)&&t[0]==="pad")){
    const [,name,mode,form]=p,layers=child(p,"layers");
    if(!name&&mode==="smd"&&layers.length>1&&layers.slice(1).every(l=>/\.(Paste|Mask)$/.test(l)))continue;
    const [,x,y,a=0]=child(p,"at"),drill=child(p,"drill");
    let [,w,h]=child(p,"size");
    check((mode==="smd"&&layers.includes("F.Cu")&&!drill.length||mode==="thru_hole"&&layers.includes("*.Cu")&&drill.length===2&&+drill[1]>0)&&
      ["rect","roundrect","circle","oval"].includes(form)&&Number(a)%90===0,"封装含特殊孔、角度或焊盘，暂不支持完整转换。");
    if(a%180)[w,h]=[h,w];
    pins.push({name,label:child(p,"pinfunction")[1]||"",x:+x,y:+y,w:+w,h:+h,d:+(drill[1]||0),shape:form==="roundrect"?"rect":form});
    check(pins.length<=256,"单个封装最多 256 脚。")
  }
  for(const [axis,size] of [["x","w"],["y","h"]]){
    const center=(Math.min(...pins.map(p=>p[axis]-p[size]/2))+Math.max(...pins.map(p=>p[axis]+p[size]/2)))/2;
    for(const p of pins)p[axis]-=center;
  }
  return XCDesign.spec({title:root[1].slice(0,100),footprint:root[1],prefix:"U",kind:"passive",pins})
}
function parseKi(text,name){
  const root=kiTree(text);check(root[0]==="kicad_pcb","KiCad 文件结构不完整。");
  const all=(a,k)=>a.filter(v=>Array.isArray(v)&&v[0]===k);
  const get=(a,k)=>all(a,k)[0]||[];
  const nets=new Map(all(root,"net").map(n=>[n[1],n[2]]));
  const net=a=>get(a,"net")[2]||nets.get(get(a,"net")[1])||get(a,"net")[1]||"";
  const {b,add,finish}=imported(name);
  const layer=a=>["","F.Cu","B.Cu","In1.Cu","In2.Cu","In3.Cu","In4.Cu"].indexOf(get(a,"layer")[1]);
  for(const l of get(root,"layers"))if(Array.isArray(l)&&/^In[1-4]\.Cu$/.test(l[1]))b.layers=Math.max(b.layers,Number(l[1][2])>2?6:4);
  const omitted=all(root,"segment").filter(e=>layer(e)<1).length;
  if(omitted)b.notes.push("有 "+omitted+" 段内层走线未转换，不能按完整多层板验证");
  if(all(root,"zone").length)b.notes.push("敷铜区域未导入，请复核地网和电源");
  for(const e of root.slice(1)){
    if(!Array.isArray(e))continue;
    const [,x,y]=get(e,"start"),[,X,Y]=get(e,"end"),[,u,v,A=0]=get(e,"at");
    if(e[0]==="segment"&&layer(e)>0)b.traces.push(line(x,y,X,Y,get(e,"width")[1],layer(e),net(e)));
    if(e[0]==="via"){
      const layers=get(e,"layers");if(!layers.includes("F.Cu")||!layers.includes("B.Cu"))continue;
      const w=get(e,"size")[1];add({...pad("V"+(b.pads.length+1),u,v,w,w,get(e,"drill")[1],0,"circle",0,net(e),false),via:true});
    }
    if(get(e,"layer")[1]==="Edge.Cuts"){
      if(e[0]==="gr_line")b.outline.push(line(x,y,X,Y,.12));
      if(e[0]==="gr_rect")b.outline.push(line(x,y,X,y,.12),line(X,y,X,Y,.12),line(X,Y,x,Y,.12),line(x,Y,x,y,.12));
    }
    if(!["footprint","module"].includes(e[0]))continue;
    const ref=all(e,"property").find(p=>p[1]==="Reference")?.[2]||all(e,"fp_text").find(p=>p[1]==="reference")?.[2]||"U";
    for(const p of all(e,"pad")){
      if(p[2]==="np_thru_hole")continue;
      const layers=get(p,"layers"),side=layers.includes("*.Cu")?0:layers.includes("F.Cu")?1:layers.includes("B.Cu")?2:-1;
      if(side<0)continue;
      const [,px,py,angle=0]=get(p,"at"),[,w,h]=get(p,"size"),d=get(p,"drill");
      const [dx,dy]=rot(+px,+py,rad(-A));
      const label=ref==="XC"?p[1].replace(/^_XC_/,""):ref+"."+p[1];
      add(pad(label,+u+dx,+v+dy,w,h,d[d[1]==="oval"?2:1]||0,side,["circle","oval"].includes(p[3])?p[3]:"rect",angle,net(p),ref==="XC"?!p[1].startsWith("_XC_"):/^(J|P\d|CN|TP|H\d)/i.test(ref)))
    }
  }
  return finish()
}
function toKi(b){
  const r=inspect(b),q=s=>JSON.stringify(s),ids=[...new Set(r.ids)];
  check(!r.issues.some(s=>s.startsWith("网络短接")),"请先解决网络短接再导出。");
  const index=new Map(),used=new Set(r.names.values()),names=[""];
  for(const k of ids){
    let n=r.names.get(k);
    if(!n){n="XC-"+(k+1);while(used.has(n))n+="_";used.add(n)}
    if(!index.has(n)){index.set(n,names.length);names.push(n)}
    index.set(k,index.get(n))
  }
  const out=['(kicad_pcb (version 20211014) (generator xinchuang)','(general (thickness 1.6)) (paper "A4")',
    '(layers (0 "F.Cu" signal) (31 "B.Cu" signal) (35 "F.Paste" user) (36 "B.SilkS" user "B.Silkscreen") (37 "F.SilkS" user "F.Silkscreen") (38 "B.Mask" user) (39 "F.Mask" user) (44 "Edge.Cuts" user))',
    '(setup (pad_to_mask_clearance 0))',...names.map((s,i)=>`(net ${i} ${q(s)})`)];
  const sides=["","F.Cu","B.Cu","In1.Cu","In2.Cu","In3.Cu","In4.Cu"];
  out[2]=out[2].replace('(31 "B.Cu"',sides.slice(3,b.layers+1).map((s,i)=>'('+(i+1)+' "'+s+'" signal)').join(" ")+' (31 "B.Cu"');
  const outline=b.outline.length?b.outline:[line(0,0,b.w,0),line(b.w,0,b.w,b.h),line(b.w,b.h,0,b.h),line(0,b.h,0,0)];
  for(const l of outline)out.push(`(gr_line (start ${l.x} ${l.y}) (end ${l.X} ${l.Y}) (layer "Edge.Cuts") (width 0.1))`);
  out.push('(footprint "Xinchuang:BoardPads" (layer "F.Cu") (at 0 0)','(fp_text reference "XC" (at 0 0) (layer "F.SilkS") hide (effects (font (size 1 1) (thickness 0.15))))');
  b.pads.forEach((p,i)=>{
    const id=index.get(r.ids[i]);
    const layers=p.side?q(sides[p.side])+" "+q(p.side===1?"F.Mask":"B.Mask"):'"*.Cu" "*.Mask"';
    out.push(`(pad ${q(p.port?p.id:"_XC_"+p.id)} ${p.side?"smd":"thru_hole"} ${p.shape} (at ${p.x} ${p.y} ${p.angle}) (size ${p.w} ${p.h}) ${p.side?"":"(drill "+p.drill+")"} (layers ${layers}) (net ${id} ${q(names[id])}))`)
  });
  out.push(")");
  b.traces.forEach((l,i)=>out.push(`(segment (start ${l.x} ${l.y}) (end ${l.X} ${l.Y}) (width ${l.width}) (layer "${sides[l.side]}") (net ${index.get(r.ids[b.pads.length+i])}))`));
  return out.join("\n")+"\n)\n";
}
function standard(doc,name){
  if(doc.dataStr)doc=typeof doc.dataStr==="string"?JSON.parse(doc.dataStr):doc.dataStr;
  check(Array.isArray(doc.shape)&&(!doc.head?.docType||+doc.head.docType===3),"请选择嘉立创标准版的 PCB 源文件 JSON，原理图不能直接布线。");
  const {b,add,finish}=imported(name),scale=.254;
  let count=0;
  function read(s,ref=""){
    const [base,...children]=s.split("#@$"),v=base.split("~"),type=v[0],unit=i=>Number(v[i])*scale;
    if(type==="LIB"){
      const prefix=(children.find(c=>c.startsWith("TEXT~P~"))||"").split("~")[10]||"U"+(++count);
      for(const item of children)read(item,prefix);
    }
    if(type==="PAD"&&[1,2,11].includes(+v[6])){
      const side=+v[6]===11?0:+v[6];
      add(pad((ref?ref+".":"")+(v[8]||v[7]||"P"),unit(2),unit(3),unit(4),unit(5),unit(9)*2,side,/ELLIPSE|OVAL/.test(v[1])?"oval":"rect",+v[11]||0,v[7],!ref||/^(J|P\d|CN|TP|H\d)/i.test(ref)));
    }
    if(type==="TRACK"&&[1,2,10].includes(+v[2])){
      const edge=+v[2]===10,points=v[4].trim().split(/[\s,]+/).map(n=>+n*scale);
      for(let i=2;i<points.length;i+=2)(edge?b.outline:b.traces).push(line(...points.slice(i-2,i+2),unit(1)||.1,edge?1:+v[2],v[3]));
    }
    if(type==="VIA")add({...pad("V",unit(1),unit(2),unit(3),unit(3),unit(5)*2,0,"circle",0,v[4],false),via:true});
  }
  for(const s of doc.shape)read(s);
  return finish()
}

function professional(files,name){
  const boards=[],footprints=new Map(),unit=.0254;
  for(const [path,text] of files){
    let doc;
    const open=(type,key)=>{
      const p={name,lines:[]};
      if(type==="PCB")boards.push(p);
      else if(type==="FOOTPRINT")footprints.set(key,p);
      else return;
      return p;
    };
    const file=path.split("/").pop();
    if(/\.(epcb|efoo)$/i.test(path))doc=open(/epcb$/i.test(path)?"PCB":"FOOTPRINT",file.split(".")[0]);
    for(const raw of text.split(/\r?\n/)){
      if(raw.startsWith("{")){
        const i=raw.indexOf("||");if(i<0)continue;
        const h=JSON.parse(raw.slice(0,i)),o=JSON.parse(raw.slice(i+2).replace(/\|\s*$/,""));
        if(h.type==="DOCHEAD")doc=open(o.docType,o.uuid);
        else if(doc&&o){
          if(h.type==="META")doc.name=clean(o.title)||name;
          if(h.type==="PAD_NET"&&h.id.startsWith("[")){
            const a=JSON.parse(h.id);o.parentId=a[1];o.pin=a.at(-1)
          }
          doc.lines.push([h.type,h.id,o]);
        }
      }else if(doc&&raw.startsWith("[")){
        const a=JSON.parse(raw),[k,id,,n,l,x,y]=a;
        const o= k==="PAD"?{netName:n,layerId:l,num:x,centerX:y,centerY:a[7],padAngle:a[8],hole:{width:a[9]?.[1]},defaultPad:{padType:a[10]?.[0],width:a[10]?.[1],height:a[10]?.[2]}}:
          k==="COMPONENT"?{layerId:n,x:l,y:x,angle:y}:k==="ATTR"?{parentId:n,key:a[7],value:a[8]}:
          k==="PAD_NET"?{parentId:id,pin:a[2],padNet:n}:k==="LINE"?{netName:n,layerId:l,startX:x,startY:y,endX:a[7],endY:a[8],width:a[9]}:
          k==="VIA"?{netName:n,centerX:x,centerY:y,holeDiameter:a[7],viaDiameter:a[8]}:
          k==="POLY"?{layerId:l,path:y}:null;
        if(o)doc.lines.push([k,id,o]);
      }
    }
  }
  return boards.map(board=>{
    const {b,add,finish}=imported(board.name);
    const props=new Map(),nets=new Map();
    let missing=0,inner=0;
    for(const [k,,o] of board.lines){
      if(k==="ATTR")props.set(o.parentId+"/"+o.key,o.value);
      if(k==="PAD_NET")nets.set(o.parentId+"/"+o.pin,o.padNet);
    }
    const put=(p,id,c,ref)=>{
      if(![1,2,12].includes(p.layerId)||p.plated===false&&p.layerId===12)return;
      const {padType,width,height}=p.defaultPad||{};
      if(!(width>0&&height>0)){missing++;return}
      const mirror=c.layerId===2?-1:1;
      const [x,y]=rot(mirror*p.centerX,p.centerY,rad(c.angle||0));
      const side=p.layerId===12?0:mirror===1?p.layerId:3-p.layerId;
      const net=nets.get(c.id+"/"+id)??nets.get(c.id+"/"+p.num)??p.netName;
      const drill=p.hole?.holeType==="SLOT"?Math.min(p.hole.width,p.hole.height):p.hole?.width||0;
      if(p.hole?.holeType==="SLOT"&&!b.notes.includes("长槽孔按短径圆孔近似"))b.notes.push("长槽孔按短径圆孔近似");
      if(!side&&!drill){missing++;return}
      add(pad((ref?ref+".":"")+(p.num||id),(x+c.x)*unit,-(y+c.y)*unit,width*unit,height*unit,drill*unit,side,/ELLIPSE|OVAL/.test(padType)?"oval":"rect",(c.angle||0)+mirror*(p.padAngle||0),net,!ref||/^(J|P\d|CN|TP|H\d)/i.test(ref)))
    };
    for(const [k,id,o] of board.lines){
      if(k==="LINE"){
        const edge=o.layerId===11;
        if(edge||[1,2].includes(o.layerId))(edge?b.outline:b.traces).push(line(o.startX*unit,-o.startY*unit,o.endX*unit,-o.endY*unit,o.width*unit||.1,edge?1:o.layerId,o.netName));
        else if(o.layerId>=15&&o.layerId<=46)inner++;
      }
      if(k==="POLY"&&o.layerId===11&&Array.isArray(o.path)){
        const [x,y,cmd,...points]=o.path;
        if(cmd!=="L"||!points.every(Number.isFinite))continue;
        const a=[x,y,...points];for(let i=2;i<a.length;i+=2)b.outline.push(line(a[i-2]*unit,-a[i-1]*unit,a[i]*unit,-a[i+1]*unit,.1))
      }
      if(k==="VIA")add({...pad("V",o.centerX*unit,-o.centerY*unit,o.viaDiameter*unit,o.viaDiameter*unit,o.holeDiameter*unit,0,"circle",0,o.netName,false),via:true});
      if(k==="PAD")put(o,id,{x:0,y:0},"");
      if(k!=="COMPONENT")continue;
      const ref=props.get(id+"/Designator")||id,f=footprints.get(props.get(id+"/Footprint"));
      if(!f){missing++;continue}
      for(const [type,pid,p] of f.lines)if(type==="PAD")put(p,pid,{...o,id},ref)
    }
    if(inner)b.notes.push("有 "+inner+" 段内层走线未转换，不能按完整多层板验证");
    if(missing)b.notes.push(missing+" 个封装或特殊焊盘未识别");
    if(!b.pads.length&&!b.traces.length)return null;
    return finish();
  }).filter(Boolean)
}
async function unpack(bytes){
  const view=new DataView(bytes.buffer),i16=p=>view.getUint16(p,true),i32=p=>view.getUint32(p,true);
  const decode=b=>new TextDecoder().decode(b);
  let end=bytes.length-22;
  while(end>=0&&i32(end)!==0x06054b50)end--;
  check(end>=0,"工程包目录损坏。");
  const files=[];let size=0;
  for(let p=i32(end+16),count=i16(end+10);count-->0;){
    check(i32(p)===0x02014b50);
    const path=decode(bytes.slice(p+46,p+46+i16(p+28))),offset=i32(p+42),method=i16(p+10),len=i32(p+20),expected=i32(p+24);
    p+=46+i16(p+28)+i16(p+30)+i16(p+32);
    if(!/\.(epru|epcb|efoo|kicad_pcb)$/i.test(path))continue;
    check(i32(offset)===0x04034b50&&[0,8].includes(method),"请解压工程包后打开 PCB 文件。");
    const start=offset+30+i16(offset+26)+i16(offset+28);
    check(start+len<=bytes.length&&size+expected<=64000000,"工程解压后超过 64 MB。");
    let stream=new Blob([bytes.subarray(start,start+len)]).stream();
    if(method===8)stream=stream.pipeThrough(new DecompressionStream("deflate-raw"));
    const reader=stream.getReader(),chunks=[];let total=0;
    for(;;){const {done,value}=await reader.read();if(done)break;total+=value.length;check(total<=expected);chunks.push(value)}
    check(total===expected);size+=total;files.push([path,await new Blob(chunks).text()]);
  }
  return files
}
async function load(file){
  check(!/\.eprj2$/i.test(file.name),"请在嘉立创专业版打开本地数据库后导出 .epro2 工程包。");
  check(file.size<=32000000,"文件超过 32 MB，请单独导出 PCB。");
  const name=clean(file.name.replace(/\.[^.]+$/,"")),bytes=new Uint8Array(await file.arrayBuffer());
  if(bytes[0]===80&&bytes[1]===75){
    const files=await unpack(bytes);
    const boards=files.filter(([f])=>/\.kicad_pcb$/i.test(f)).map(([f,t])=>parseKi(t,f.split("/").pop()));
    return boards.concat(professional(files.filter(([f])=>!/\.kicad_pcb$/i.test(f)),name))
  }
  const s=new TextDecoder().decode(bytes).trim();
  check(!s.startsWith("SQLite format"),"这是嘉立创本地数据库，请先在专业版导出 .epro2 工程包。");
  if(s.startsWith("(kicad_pcb"))return [parseKi(s,name)];
  if(/\.(epru|epcb)$/i.test(file.name))return professional([[file.name,s]],name);
  const doc=JSON.parse(s);
  return [doc.format?validate(doc):standard(doc,name)]
}
window.XCBoard={primitive,touches,fresh,pad,line,inspect,validate,graphic,model,toKi,load,readFootprint,mm,esc};
})();
