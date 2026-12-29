(()=>{
"use strict";
const {esc,mm,validate,inspect}=XCBoard;
const {lib,bodies,nets,layout,route,drc}=XCDesign;
function modal(root,cls,title,html){
  const box=document.createElement("dialog");
  box.className=cls;box.setAttribute("aria-label",title);
  box.innerHTML=html;root.append(box);
  box.onkeydown=e=>e.stopPropagation();
  box.oncancel=e=>e.stopPropagation();box.onclose=()=>box.remove();box.showModal();
  return {box,q:s=>box.querySelector(s),all:s=>box.querySelectorAll(s)}
}
function schematic(root,b,commit,preset){
  const {box,q,all}=modal(root,"schematic","原理图",`
    <header><b>原理图</b><input id="sch-name" maxlength="42" value="${esc(preset?"ESP32 指示灯板":b.name)}">
      <button id="sch-smaller">−</button><button id="sch-fit">适应</button><button id="sch-larger">＋</button><button id="sch-reset">清空</button><button id="sch-sample">ESP32 示例</button>
      <button id="sch-undo">撤销</button><select id="sch-layers">${[2,4,6].map(n=>`<option value="${n}" ${b.layers===n?"selected":""}>${n} 层</option>`).join("")}</select>
      <button id="generate" class="primary">生成 PCB →</button><button id="sch-close">返回</button></header>
    <div class="sch-main"><aside><h3>封装库 · ${Object.keys(lib).length}</h3>
      <input id="filter" placeholder="型号、名称或封装"><div id="shelf"></div></aside>
    <div class="sheet"><svg id="diagram" xmlns="http://www.w3.org/2000/svg"></svg></div>
    <aside id="sch-info"></aside></div><footer></footer>`);
  let s=preset?XCDesign.demo():structuredClone(b.sch||{parts:[],wires:[]}),active="",wire=-1,start="",drag,history=[];
  const msg=(v,bad=false)=>{q("footer").textContent=v;q("footer").classList.toggle("error",bad)};
  const svg=q("#diagram");
  if(preset){
    const params=new URLSearchParams(location.search);
    if(params.get("boardLesson")==="blank"){
      s={parts:[],wires:[]};q("#sch-name").value="我的练习板"
    }else{
      const series=Number(params.get("pcbR")),pull=Number(params.get("pcbPull"));
      if(Number.isInteger(series)&&series>=100&&series<=2000)s.parts.find(p=>p.ref==="R1").value=series;
      if(Number.isInteger(pull)&&pull>=1&&pull<=47)s.parts.find(p=>p.ref==="R2").value=pull*1000
    }
  }
  let scale=1;
  const zoom=n=>{scale=Math.min(2,Math.max(.3,n));svg.style.zoom=String(scale)};
  const fit=()=>{zoom(Math.min(1,q(".sheet").clientWidth/+svg.getAttribute("width"),q(".sheet").clientHeight/+svg.getAttribute("height")));q(".sheet").scrollTo(0,0)};
  q("#sch-fit").onclick=fit;
  q("#sch-smaller").onclick=()=>zoom(scale/1.2);
  q("#sch-larger").onclick=()=>zoom(scale*1.2);
  const say=()=>msg("点两个引脚建立网络 · 拖动符号调整位置 · 选中导线或器件后可删除");
  function shelf(){
    const key=q("#filter").value.trim().toLowerCase();
    q("#shelf").innerHTML=Object.values(lib).filter(f=>(f.title+" "+f.id).toLowerCase().includes(key)).map(f=>
      `<button data-type="${f.id}"><strong>${f.title}</strong><small>${f.id} · ${f.kind==="passive"?"仅封装":f.kind==="header"?"外接端子":"可仿真"}</small></button>`).join("");
    for(const el of all("[data-type]"))el.onclick=()=>{
      const type=el.dataset.type,f=lib[type];
      if(type==="ESP30"&&s.parts.some(p=>p.type===type))return msg("暂支持一个 ESP32 主控。",true);
      if(s.parts.length>=60)return msg("本版每板最多 60 个器件。",true);
      remember();let i=1;while(s.parts.some(p=>p.ref===f.prefix+i))i++;
      const existing=s.parts.filter(p=>p.type!=="ESP30");
      const n=existing.length,x=type==="ESP30"?50:400+305*(n%2),y=type==="ESP30"?45:55+existing.filter((_,i)=>i%2===n%2).reduce((a,p)=>a+size(p).h+85,0);
      const part={ref:f.prefix+i,type,x,y,value:f.value};s.parts.push(part);
      active=part.ref;wire=-1;draw();q(".sheet").scrollTo({left:x*scale-150,top:y*scale-140});say()
    }
  }
  function size(p){
    const f=lib[p.type],n=f.pins.length,w=n>2?218:172,h=n>2?Math.ceil(n/2)*31+52:84;
    return {w,h,points:f.pins.map((t,i)=>({id:p.ref+"."+t.name,name:t.name,x:p.x+(i>=n/2?w:0),y:p.y+(n>2?50+31*(i%Math.ceil(n/2)):51),right:i>=n/2}))}
  }
  function remember(){history.push(structuredClone(s));if(history.length>60)history.shift()}
  function reset(){active=start="";wire=-1;draw();say()}
  const glyph={r:"M-52 0H-30l5 -10 10 20 10 -20 10 20 10 -20 10 20 5 -10H52",c:"M-52 0H-5M-5 -15V15M5 -15V15M5 0H52",key:"M-52 0H-20L18 -13M20 0H52",led:"M-52 0H-12V-13L12 0 -12 13V0M12 -13V13M12 0H52M-4 -14l8 -8m0 6v-6h-6M8 -12l8 -8m0 6v-6h-6",diode:"M-52 0H-12V-13L12 0 -12 13V0M12 -13V13M12 0H52"};
  function draw(refresh=true){
    const points=new Map();let W=1050,H=740;
    const blocks=s.parts.map(p=>{
      const f=lib[p.type],{w,h,points:pins}=size(p);
      W=Math.max(W,p.x+w+65);H=Math.max(H,p.y+h+60);
      for(const t of pins)points.set(t.id,t);
      return `<g data-part-ref="${p.ref}" class="${active===p.ref?"chosen":""}">
        <rect x="${p.x+18}" y="${p.y}" width="${w-36}" height="${h}" rx="9" fill="white" stroke="${p.ref===active?"#0868e8":"#95aac1"}" stroke-width="1.5"/>
        <text x="${p.x+w/2}" y="${p.y+21}" font-weight="bold" text-anchor="middle">${p.ref} · ${f.unit?p.value+" "+f.unit:f.id}</text>
        ${glyph[f.kind]?`<path d="${glyph[f.kind]}" transform="translate(${p.x+w/2} ${p.y+51})" fill="none" stroke="#274671" stroke-width="1.7"/>`:""}
        ${pins.map(t=>`<g data-node="${t.id}"><path d="M${t.x} ${t.y}h${t.right?-20:20}" stroke="#284d75"/><text x="${t.x+(t.right?-25:25)}" y="${t.y+(pins.length===2?21:4)}" text-anchor="${t.right?"end":"start"}">${t.name}</text><circle cx="${t.x}" cy="${t.y}" r="6" fill="${start===t.id?"#ff9a22":"#fff"}" stroke="#0868e8" stroke-width="2"/></g>`).join("")}</g>`
    }).join("");
    const colors=new Map(),palette=["#0868df","#00806f","#684aba","#008ba3","#926006"];
    for(const [i,g] of nets(s).entries()){
      const color=g.some(n=>/\.GND-/.test(n))?"#47576d":g.some(n=>/\.(3V3|VIN)$/.test(n))?"#d94954":palette[i%palette.length];
      for(const k of g)colors.set(k,color)
    }
    const paths=s.wires.map(([u,v],i)=>{
      const a=points.get(u),z=points.get(v);
      const mid=a.right===z.right?(a.right?Math.max(a.x,z.x)+24+i%5*5:Math.min(a.x,z.x)-24-i%5*5):(a.x+z.x)/2+((i%5)-2)*8;
      const direction=t=>t.right?1:-1;
      const x=a.x+direction(a)*(24+i%4*9),X=z.x+direction(z)*(24+i%4*9);
      const y=Math.max(a.y,z.y)+58+i%4*8;
      const between=(v,a,b)=>Math.min(a,b)<v&&v<Math.max(a,b);
      const around=(mid-a.x)*direction(a)<12||(mid-z.x)*direction(z)<12||
        s.parts.some(p=>{
          const {w,h}=size(p);
          return between(mid,p.x+10,p.x+w-10)&&Math.min(a.y,z.y)<p.y+h&&Math.max(a.y,z.y)>p.y
        });
      const d=around?`M${a.x} ${a.y}H${x}V${y}H${X}V${z.y}H${z.x}`:`M${a.x} ${a.y}H${mid}V${z.y}H${z.x}`;
      if(around)H=Math.max(H,y+20);
      return `<path d="${d}" fill="none" stroke="#fbfcfe" stroke-width="6" pointer-events="none"/><path data-wire-index="${i}" d="${d}" fill="none" stroke="${wire===i?"#ea7505":colors.get(u)}" stroke-width="${wire===i?4:2.2}"><title>${u} ↔ ${v}</title></path>`
    }).join("");
    svg.setAttribute("width",W);svg.setAttribute("height",H);
    svg.innerHTML=paths+blocks+(blocks?"":'<text x="55" y="80" font-size="19">从封装库放置器件，或打开 ESP32 示例</text>');
    if(!refresh)return;
    const part=s.parts.find(p=>p.ref===active),f=part&&lib[part.type];
    q("#sch-info").innerHTML=`<h3>电路信息</h3><p>${s.parts.length} 个器件 · ${nets(s).length} 个网络</p>
    ${part?`<b>${active} · ${f.title}</b>${f.unit?`<label>数值（${f.unit}）<input id="value" type="number" min=".001" max="100000000" step="any" value="${part.value}"></label>`:""}<button id="delete-symbol">移除器件</button>`:""}
    <h3>连接 · ${s.wires.length}</h3>${s.wires.map(([a,z],i)=>`<button class="net ${wire===i?"active":""}" style="border-left:3px solid ${colors.get(a)}" data-wire="${i}">${a} ↔ ${z}</button>${wire===i?'<button id="delete-wire">删除这条连线</button>':""}`).join("")}
    <p>ESP30 为带 USB 供电的 30 针开发板座。DIP 只提供焊盘。生成后请检查网络，再加入工作台。</p>`;
    if(q("#value"))q("#value").onchange=e=>{
      const v=+e.target.value;if(!(v>=.001&&v<=1e8)){e.target.value=part.value;return msg("数值范围 0.001 到 100000000",true)}
      remember();part.value=v;draw()
    };
    if(part)q("#delete-symbol").onclick=()=>{
      remember();s.parts.splice(s.parts.indexOf(part),1);s.wires=s.wires.filter(g=>!g.some(t=>t.startsWith(active+".")));reset()
    };
    for(const el of all("[data-wire]"))el.onclick=()=>{active=start="";wire=+el.dataset.wire;draw()};
    if(q("#delete-wire"))q("#delete-wire").onclick=()=>{remember();s.wires.splice(wire,1);reset()};
    q("#sch-undo").disabled=!history.length
  }
  svg.onpointerdown=e=>{
    const pin=e.target.closest("[data-node]")?.dataset.node;
    if(pin){
      if(!start){start=pin;msg("已选 "+pin+"，请点另一个引脚。")}
      else{
        if(start!==pin&&!s.wires.some(g=>g.includes(start)&&g.includes(pin))&&s.wires.length<180){remember();s.wires.push([start,pin])}
        start="";say()
      }
      draw();return
    }
    active=e.target.closest("[data-part-ref]")?.dataset.partRef||"";
    wire=Number(e.target.dataset.wireIndex??-1);start="";
    if(active){const part=s.parts.find(p=>p.ref===active);drag={part,x:part.x-e.clientX/scale,y:part.y-e.clientY/scale};svg.setPointerCapture(e.pointerId)}
    draw();say()
  };
  svg.onpointermove=e=>{
    if(!drag)return;
    if(!drag.changed){remember();drag.changed=true}
    drag.part.x=Math.max(32,Math.min(5000,Math.round((e.clientX/scale+drag.x)/8)*8));drag.part.y=Math.max(24,Math.min(5500,Math.round((e.clientY/scale+drag.y)/8)*8));draw(false)
  };
  svg.onpointerup=svg.onpointercancel=()=>{drag=null;q("#sch-undo").disabled=!history.length};
  q("#sch-undo").onclick=()=>{if(history.length){s=history.pop();reset()}};
  q("#sch-sample").onclick=()=>{remember();s=XCDesign.demo();q("#sch-name").value="ESP32 指示灯板";reset();fit()};
  q("#sch-reset").onclick=()=>{remember();s={parts:[],wires:[]};reset()};
  q("#filter").oninput=shelf;
  const discard=()=>!history.length||confirm("放弃尚未生成到 PCB 的原理图修改？");
  q("#sch-close").onclick=()=>{if(discard())box.close()};
  box.oncancel=e=>{e.stopPropagation();if(!discard())e.preventDefault()};
  q("#generate").onclick=()=>{
    try{
      const board=layout(s,q("#sch-name").value.trim()||"新电路板",+q("#sch-layers").value);
      const failed=s.wires.length?route(board):[];
      if((b.pads.length||b.traces.length)&&!confirm("将根据原理图重新布局和布线，当前板可通过撤销恢复。继续吗？"))return;
      commit(board,failed);box.close()
    }catch(e){msg(e.message,true)}
  };
  shelf();draw();say();requestAnimationFrame(fit)
}

// Orthographic 3D view with depth-sorted faces, independent of GPU availability.
function preview(root,b){
  const {box,q}=modal(root,"three","PCB 三维预览",`<header><b>三维预览</b> ${esc(b.name)} <button id="top">俯视</button><button id="iso">轴测</button><button id="back3">返回</button></header><canvas></canvas><footer>拖动旋转 · 滚轮缩放　　${b.w} × ${b.h} mm · 板厚 1.6 mm · ${b.layers} 层　　封装外形为近似模型</footer>`);
  const canvas=q("canvas"),ctx=canvas.getContext("2d"),parts=bodies(b);
  let yaw=-.48,tilt=.87,zoom=1,drag;
  function draw(){
    const W=canvas.clientWidth,H=canvas.clientHeight,scale=.8*Math.min(W,H)/Math.max(b.w,b.h)*zoom;
    if(!W||!H)return;
    canvas.width=W*2;canvas.height=H*2;ctx.scale(2,2);
    const co=Math.cos(yaw),si=Math.sin(yaw),C=Math.cos(tilt),S=Math.sin(tilt);
    function xyz(x,y,z){
      x-=b.w/2;y-=b.h/2;
      const u=x*co-y*si,v=x*si+y*co;
      return [W/2+u*scale,H/2+(v*C-z*S)*scale,(v*S+z*C)]
    }
    const faces=[];
    function cube(x,y,z,w,h,d,colors){
      const points=[];
      for(const Z of [z,z+d])for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]])points.push(xyz(x+i*w/2,y+j*h/2,Z));
      for(const [i,indices] of [[0,[0,1,5,4]],[1,[1,2,6,5]],[2,[2,3,7,6]],[3,[3,0,4,7]],[4,[4,5,6,7]]]){
        const pts=indices.map(k=>points[k]);
        faces.push({pts,z:pts.reduce((s,p)=>s+p[2],0)/4,color:colors[i===4?0:1+i%2]})
      }
    }
    function flush(){
      for(const f of faces.sort((a,b)=>a.z-b.z)){
        ctx.beginPath();for(const p of f.pts)ctx.lineTo(p[0],p[1]);ctx.closePath();ctx.fillStyle=f.color;ctx.fill()
      }
      faces.length=0
    }
    cube(b.w/2,b.h/2,-1.6,b.w,b.h,1.6,["#126854","#B8914C","#867147"]);flush();
    ctx.save();const p=xyz(0,0,0);ctx.transform(co*scale,si*C*scale,-si*scale,co*C*scale,p[0],p[1]);
    ctx.fillStyle="#126854";ctx.fillRect(0,0,b.w,b.h);
    for(const l of b.traces)if(l.side===1){ctx.strokeStyle="#42a180";ctx.lineWidth=l.width;ctx.beginPath();ctx.moveTo(l.x,l.y);ctx.lineTo(l.X,l.Y);ctx.stroke()}
    for(const p of b.pads)if(p.side!==2){
      ctx.save();ctx.translate(p.x,p.y);ctx.rotate(-p.angle*Math.PI/180);ctx.fillStyle="#f5c264";
      ctx.beginPath();ctx.roundRect(-p.w/2,-p.h/2,p.w,p.h,p.shape==="rect"?0:Math.min(p.w,p.h)/2);ctx.fill();
      if(p.drill){ctx.fillStyle="#0d2933";ctx.beginPath();ctx.arc(0,0,p.drill/2,0,2*Math.PI);ctx.fill()}ctx.restore()
    }
    ctx.restore();
    const black=["#344156","#142132","#233043"],metal=["#e1e5ed","#8692a2","#adb6c7"];
    for(const {x,y,w,h,f,pins} of parts){
      if(f.kind==="esp"){
        for(const dx of [-12.7,12.7])cube(x+dx,y,0,2.4,38,3,black);
        flush();cube(x,y,3,w,h,1.5,black);flush();
        for(const t of pins)cube(t.x,t.y,4.5,.95,.95,.35,metal);
        cube(x,y-9,4.5,17,17,2.2,metal);cube(x,y+22,4.5,9,7,3,metal);
        for(const dx of [-8,8])cube(x+dx,y+16,4.5,3.2,3.2,1.5,metal);
        for(const dy of [3,6,9])cube(x,y+dy,4.5,6,1.5,.75,["#101b22","#111","#223"]);
        flush()
      }else if(f.kind==="header"){
        cube(x,y,0,w,2.4,2,black);flush();for(const p of pins)cube(p.x,p.y,2,.65,.65,5,["#ffda82","#e4a845","#ae7b31"])
      }else cube(x,y,0,f.kind==="passive"?w*.85:Math.max(2,w*.67),f.kind==="passive"?h:Math.min(4,h/2),f.height,
        f.kind==="led"?["#ff5753","#ae292c","#d43735"]:f.kind==="c"?["#e3ab65","#956538","#b87743"]:black)
    }
    flush()
  }
  const observer=new ResizeObserver(draw);observer.observe(canvas);box.addEventListener("close",()=>observer.disconnect());
  q("#back3").onclick=()=>box.close();q("#top").onclick=()=>{tilt=yaw=0;draw()};q("#iso").onclick=()=>{yaw=-.48;tilt=.87;zoom=1;draw()};
  canvas.onpointerdown=e=>{drag=[e.clientX,e.clientY,yaw,tilt];canvas.setPointerCapture(e.pointerId)};
  canvas.onpointermove=e=>{if(drag){yaw=drag[2]+(e.clientX-drag[0])*.008;tilt=Math.min(1.48,Math.max(0,drag[3]+(e.clientY-drag[1])*.008));draw()}};
  canvas.onpointercancel=canvas.onpointerup=()=>drag=null;
  canvas.onwheel=e=>{e.preventDefault();zoom=Math.min(5,Math.max(.25,zoom*(e.deltaY>0?.9:1.1)));draw()};draw()
}
function tools({b,info,guard,layer,width,apply}){
  const opts=b.pads.map((p,i)=>`<option value="${i}">${esc(p.id)}</option>`).join("");
  info.innerHTML=`<h3>铜层与布线</h3><label>板层数<select id="layers">${[2,4,6].map(n=>`<option ${n===b.layers?"selected":""}>${n}</option>`).join("")}</select></label>
  <button id="auto">按原理图重新布线</button><p>替换当前走线，保留焊盘位置。自动寻路仅通过已有通孔换层。</p>
  <h3>规则检查 · mm</h3><div class="pair"><label>最小间距<input id="gap" type="number" value=".18" step=".01"></label><label>最小线宽<input id="min" type="number" value=".15" step=".01"></label><label>距板边<input id="edge" type="number" value=".25" step=".01"></label></div>
  <button id="run-drc">执行 DRC</button><div id="checks"></div>
  <h3>当前层铺铜</h3><label>目标网络焊盘<select id="pourpad">${opts}</select></label><button id="pour">铺铜并去除孤岛</button>
  <p>生成相互重叠的铜带。改动其他图形后需重新布线、铺铜和检查。</p>
  <h3>差分对 · 直线等长</h3><div class="pair">${["正端起点","正端终点","负端起点","负端终点"].map((n,i)=>`<label>${n}<select id="pair${i}">${opts}</select></label>`).join("")}</div><label>线间净距 mm<input id="pairgap" type="number" value=".25" step=".01"></label><button id="match">生成等长差分对</button><p>使用当前层与工具栏线宽，适用于平行焊盘对。阻抗需按实际板材与叠层复核。</p>`;
  const q=id=>info.querySelector("#"+id);
  const value=id=>{const n=Number(q(id).value);if(!(n>=.05&&n<=8))throw Error("尺寸范围 0.05 到 8 mm");return n};
  const run=guard(()=>{
    const r=drc(b,value("gap"),value("min"),value("edge"));
    q("checks").innerHTML=`<strong>${r.errors.length} 项错误 · ${r.warnings.length} 项提醒</strong>`+[...r.errors,...r.warnings].slice(0,20).map(m=>"<p class='warn'>"+esc(m)+"</p>").join("")
  });
  q("run-drc").onclick=run;run();
  q("layers").onchange=guard(e=>{
    const n=Number(e.target.value);if(b.traces.some(t=>t.side>n)){e.target.value=b.layers;throw Error("被移除的内层上仍有走线。")}
    apply({...b,layers:n},"已切换为 "+n+" 层")
  });
  q("auto").onclick=guard(()=>{
    if(b.traces.length&&!confirm("根据当前焊盘位置重新布线？原走线及铺铜会被替换。"))return;
    const next={...b,traces:[]},miss=route(next);
    apply(next,miss.length?"待手动连接 "+miss.join("、"):"已重新布线，请核对 DRC。")
  });
  q("pour").onclick=guard(()=>{
    const next=structuredClone(b),n=XCFab.pour(next,Number(q("pourpad").value),layer(),value("gap"));
    apply(next,"已生成 "+n+" 段铺铜")
  });
  q("match").onclick=guard(()=>{
    const next=structuredClone(b),group=[0,1,2,3].map(i=>next.pads[+q("pair"+i).value]);
    if(!(width()>=.1&&width()<=8))throw Error("请设置工具栏线宽。");
    const n=XCFab.pair(next,group,layer(),width(),value("pairgap"));
    apply(next,"两条线各长 "+n+" mm")
  })
}
window.XCWorkspace={schematic,preview,tools};
})();
