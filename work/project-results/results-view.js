function renderProjectResults(root, { board, status, fields, history = [] }) {
  const find = (selector) => root.querySelector(selector);
  const make = (tag, text) => {
    const element = document.createElement(tag);
    if (text !== undefined) element.textContent = text;
    return element;
  };
  find("[data-monitor-state]").textContent = status;
  find("[data-monitor-board]").textContent = board;
  find("[data-monitor-fields]").replaceChildren(...fields.map(([label,value]) => {
    const row = make("div");
    row.append(make("dt",label),make("dd",value || "空白显示"));
    // Indicators use the circuit's reported output, never the requested input.
    const visual=make("div");
    visual.setAttribute("aria-hidden","true");
    const servo=/^(\d{1,3})°$/.exec(value);
    const led=/^(?:LED 点亮 (\d{1,3})%|熄灭)$/.exec(value);
    if(/舵机/.test(label)&&servo){
      visual.className="dial-readout";
      const pointer=make("i");
      pointer.style.transform="rotate(-"+Math.min(180,Number(servo[1]))+"deg)";
      visual.append(pointer);row.classList.add("with-dial");
    }else if(/LED/i.test(label)&&led){
      visual.className="led-readout";
      visual.style.setProperty("--brightness",Math.min(100,Number(led[1]||0))+"%");
      visual.style.setProperty("--lamp",/红/.test(label)?"#f04646":/绿/.test(label)?"#16ac6b":/黄/.test(label)?"#e7a200":"#3489ed");
    }else if(/^(停止|[正反]转 \d+%)( \/ (停止|[正反]转 \d+%))?$/.test(value)){
      visual.className="motor-readout";
      for(const text of value.split(" / ")){
        const track=make("div"),fill=make("i");
        const speed=Math.min(100,parseInt(text.slice(3))||0);
        fill.style.width=speed/2+"%";fill.className=text.startsWith("反")?"back":"ahead";
        track.append(fill);visual.append(track);
      }
    }
    if(visual.className)row.append(visual);
    return row;
  }));
  const charts = find("[data-monitor-charts]");
  const metrics = history.at(-1)?.metrics || [];
  const ns = "http://www.w3.org/2000/svg";
  const shape = (tag,attrs) => {
    const element = document.createElementNS(ns,tag);
    for (const [key,value] of Object.entries(attrs)) element.setAttribute(key,value);
    return element;
  };
  charts.hidden = !metrics.length;
  const start = history[0]?.at;
  const end = history.at(-1)?.at;
  const clock = new Intl.DateTimeFormat("zh-CN",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
  charts.replaceChildren(...metrics.map(({name,unit}) => {
    const samples = history.map(({at,metrics}) => ({at,value:metrics.find((metric) =>
      metric.name === name && metric.unit === unit)?.value})).filter(({value}) => Number.isFinite(value));
    const values = samples.map(({value}) => value);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const figure = make("figure");
    figure.setAttribute("aria-label",name + "趋势");
    const axis = make("div");
    axis.className = "monitor-chart-axis";
    axis.append(make("span",clock.format(start)),make("span",clock.format(end)));
    const svg = shape("svg",{viewBox:"0 0 280 50",preserveAspectRatio:"none","aria-hidden":"true"});
    const points = samples.map(({at,value}) => [
      3 + (end > start ? (at - start) * 274 / (end - start) : 274),
      max > min ? 44 - (value - min) * 38 / (max - min) : 25,
    ]);
    svg.append(shape("line",{x1:0,y1:49,x2:280,y2:49,class:"monitor-axis-line"}),
      shape("polyline",{points:points.map((point) => point.join(",")).join(" "),class:"monitor-trend-line"}));
    const [cx,cy] = points.at(-1);
    svg.append(shape("circle",{cx,cy,r:2.8,class:"monitor-trend-dot"}));
    const caption = make("figcaption",name + (unit ? " · " + unit : ""));
    figure.append(caption,svg,axis);
    return figure;
  }));
}

function renderRemoteControls(parent,controls,send){
  parent.hidden=!controls.length;
  const key=JSON.stringify(controls.map(({id,name,kind,max})=>[id,name,kind,max]));
  if(parent.layoutKey!==key){
    parent.layoutKey=key;
    const el=(tag,text,style)=>{
      const element=document.createElement(tag);
      if(text)element.textContent=text;
      if(style)element.className=style;
      return element;
    };
    parent.replaceChildren(el("strong",parent.hasAttribute("data-local-remote")?"虚拟无线终端":"仿真遥控","remote-heading"));
    for(const {id,name,kind,max} of controls){
      const row=el("div",null,"remote-row");
      row.dataset.control=id;
      const line=el("div",null,"remote-line");line.append(el("span",name));row.append(line);
      const action=(text,value,style)=>{
        const btn=el("button",text,style);btn.type="button";
        btn.onclick=()=>send(id,typeof value==="function"?value():value);
        return btn;
      };
      if(kind==="range"){
        const readout=el("output");line.append(readout);
        const group=el("div",null,"remote-track"),slider=el("input");
        slider.type="range";slider.min=0;slider.max=max;slider.setAttribute("aria-label",name);
        slider.oninput=()=>{slider.dragging=true;readout.textContent=slider.value;};
        slider.onchange=()=>{slider.dragging=false;send(id,Number(slider.value));};
        slider.onpointercancel=()=>{slider.dragging=false;};
        group.append(action("0",0),slider,action(String(max),max));row.append(group);
      }else if(kind==="drive"){
        const pad=el("div",null,"drive-pad");
        for(const n of [1,2,0,3,4])pad.append(action(["停车","前进","左转","右转","后退"][n],n,"drive-"+n));
        row.append(pad);
      }else{
        const b=action("",()=>Number(!Number(row.dataset.value)));
        line.append(b);
      }
      parent.append(row);
    }
    if(parent.hasAttribute("data-local-remote")) {
      const note=el("small","在此模拟手机。跨设备操作请打开顶部「连接与遥控」。");
      parent.append(note);
    }
  }
  controls.forEach(({value,kind},i)=>{
    const row=parent.children[i+1];row.dataset.value=value;
    if(kind==="range"){
      const slider=row.querySelector("input");
      if(!slider.dragging){slider.value=value;row.querySelector("output").textContent=value;}
    }else if(kind!=="drive"){
      const b=row.querySelector("button");
      b.textContent=kind==="connect"?(value?"断开":"连接"):(value?"已开启":"已关闭");
      b.setAttribute("aria-pressed",String(Boolean(value)));
    }
  });
}
