import {capture,stamp,makeCircuit,types,roles} from "./studio-spice-core.js";
import {official,loadModel,prepare} from "./studio-spice-models.js";
import {interpret,answer,pretty,decode,crossings,period} from "./studio-spice-results.js";

function saveFile(name,text){
  const link=document.createElement("a");
  const url=URL.createObjectURL(new Blob([text],{type:"text/plain;charset=utf-8"}));
  link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),3000);
}
const options=(el,choices,selected)=>{
  el.replaceChildren(...choices.map(([value,text])=>new Option(text,value,false,String(value)===String(selected))));
};
const clean=x=>String(x).replace(/[\r\n]/g," ").replace(/^[=+@-]/,"'$&").replaceAll('"','""');
const modes={op:"直流工作点",tran:"瞬态分析",ac:"交流扫频"};
export function mountSpice(api,ui){
  const {root}=api,{create,esc}=ui;
  const style=document.createElement("link");style.rel="stylesheet";style.href="/studio-spice.css";document.head.append(style);
  const launch=create("button","spice-entry",'<svg aria-hidden="true" viewBox="0 0 22 20"><path d="M1 10h4l3-8 5 16 3-8h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>SPICE');
  launch.dataset.spiceOpen="";launch.title="SPICE 电路仿真与虚拟仪器";launch.type="button";
  root.querySelector("[data-check]").before(launch);
  const box=create("dialog","spice-lab",`
    <header><div><small>ngspice 46 · 本机求解</small><h2>电路分析</h2></div>
      <button data-ask>小芯诊断</button><button data-close aria-label="关闭电路分析">×</button>
    </header>
    <div class="spice-main">
    <aside>
      <form>
      <label>分析方式<select name="mode"><option value="op">直流工作点</option><option value="tran">瞬态分析</option><option value="ac">交流扫频</option></select></label>
      <div data-time hidden><label>观察时长 ms<input type="number" name="ms" min=".001" max="10000" step="any" required value="10"></label>
        <label class="sp-check"><input type="checkbox" name="step">直流电源从零上电</label>
        <label class="sp-check"><input type="checkbox" name="replay">回放已采集的 GPIO 边沿</label></div>
      <div data-freq hidden><label>激励源 · 1 V 小信号<select name="excite"></select></label>
        <div class="sp-two"><label>起始 Hz<input name="low" type="number" required min=".01" max="1e9" step="any" value="10"></label>
        <label>终止 Hz<input name="high" type="number" required min=".01" max="1e9" step="any" value="1000000"></label></div>
      </div>
      <div class="sp-two">
        <label>温度 °C<input name="temp" required type="number" min="-55" max="150" value="27" step="any"></label>
        <label>逻辑阈值 V<input name="threshold" required type="number" min="-100" max="100" value="1.65" step="any"></label>
      </div>
      <label data-source-mode>原厂模型策略<select name="policy"><option value="auto">优先使用原厂模型</option><option value="required">已匹配型号必须用原厂模型</option><option value="generic">只用通用参数</option></select></label>
      <small data-vendor-note>仅匹配确切型号。首次分析会从 onsemi 下载对应文件并在本机校验。其余器件仍用各自等效模型。</small>
      <button data-solve type="submit">运行分析</button>
      <button data-stop type="button" hidden>取消求解</button>
      </form>
      <details class="sp-tools"><summary>添加仪器和电源</summary><div data-tools></div></details>
      <div class="sp-title"><b>模型与参数</b><button data-reset>恢复标称值</button></div>
      <p>仅用于 SPICE。修改后需重新分析，设置随项目保存。</p>
      <div data-models></div>
    </aside>
    <main>
      <div role="status" data-status></div>
      <div data-help>
        <h3>从画布接线开始</h3>
        <p>至少连接一个电源和负载。负极为参考地。设好参数后运行分析，可在任意两个节点间放置虚拟表笔。</p>
        <div data-examples><b>在空画布搭建示例</b><button data-example="led">LED 限流</button><button data-example="rc">RC 低通</button><button data-example="bridge">桥式分压</button></div>
        <h4>接入虚拟仪器</h4><ul>
          <li>万用表用 VΩ 与 COM 并联测压，或用 mA / 10A 与 COM 串联测流。测电阻时断开所有电源。</li>
          <li>双通道示波器分别接 CH1、GND1 和 CH2、GND2。输入为 1 MΩ 并联 15 pF，每通道独立参考。</li>
          <li>逻辑分析仪连接 GND 和 D0–D7，瞬态分析按设定阈值解码高低电平。</li>
          <li>信号发生器输出阻抗 50 Ω。扫频时仅激励所选源，其他独立源保持直流偏置。</li>
        </ul>
      </div>
      <div data-output hidden>
        <div data-warnings></div>
        <div class="sp-title"><h3>数字万用表</h3><span data-count></span></div>
        <div class="sp-two"><label>正表笔 ＋<select data-plus></select></label><label>负表笔 −<select data-minus></select></label></div>
        <section data-meter></section>
        <div data-plot hidden>
          <h3 data-chart-title></h3>
          <div class="sp-two"><label>通道 A<select data-a></select></label><label>通道 B<select data-b></select></label></div>
          <canvas aria-label="通道波形，横坐标为时间或对数频率" width="1200" height="426"></canvas>
          <input data-cursor aria-label="测量游标" type="range" min="0" step="1" value="0">
          <div data-values></div>
          <div class="sp-export sp-cursors"><button data-anchor>固定参考游标</button><button data-rise>下一上升沿</button><button data-fall>下一下降沿</button></div>
          <small data-delta></small><div data-logic></div>
          <div data-decode hidden><div class="sp-two"><label>逻辑解码<select data-format><option value="uart">UART 8N1 · D0</option><option value="i2c">I²C · D0 时钟 / D1 数据</option><option value="spi">SPI 模式 0 · D0 时钟 / D1 数据</option></select></label>
            <label>UART 波特率<input type="number" min="1" max="10000000" value="9600" data-baud></label></div><p data-frames></p></div>
        </div>
        <h3>支路与仪表</h3>
        <div class="sp-scroll"><table><thead></thead><tbody></tbody></table></div>
        <p data-note></p>
        <div class="sp-export"><button data-csv>导出 CSV</button><button data-cir>下载网表 .cir</button></div>
        <details><summary>查看网表与节点</summary><pre></pre></details>
      </div>
      <footer>使用通用元件与等效模型，按当前接线独立求解。请核实器件额定参数。<a href="/ngspice-notice.txt" target="_blank" rel="noopener">引擎与许可 ↗</a></footer>
    </main></div>`);
  document.body.append(box);
  box.setAttribute("aria-label","SPICE 电路分析");
  const q=s=>box.querySelector(s),form=q("form"),f=k=>form.elements.namedItem(k);
  const settings=()=>api.spiceSettings(),snap=()=>capture(api,settings());
  let result=null,job=null,token=0,lastProblem="",problemKey="";
  const badge=()=>root.querySelectorAll(".spice-badge").forEach(n=>n.remove());
  const status=(message,bad=false)=>{q("[data-status]").textContent=message;q("[data-status]").classList.toggle("sp-bad",bad)};
  const signature=()=>stamp(snap())+JSON.stringify(settings());
  function invalidate(message){
    result=null;lastProblem="";badge();q("[data-output]").hidden=true;q("[data-help]").hidden=false;
    status(message||"参数已变化，请重新运行分析。");
  }
  function busy(on){
    q("[data-solve]").hidden=on;q("[data-stop]").hidden=!on;
    for(const e of box.querySelectorAll("aside input,aside select,[data-reset],[data-tools] button,[data-example]"))e.disabled=on;
  }
  function stop(){
    token++;if(job){job.terminate();job=null}busy(false);
  }
  q("[data-stop]").onclick=()=>{stop();invalidate("求解已取消。")};
  box.onclose=()=>{if(job||q("[data-solve]").hidden){stop();invalidate("求解已取消。")}};
  q("[data-close]").onclick=()=>box.close();
  box.onkeydown=e=>e.stopPropagation();
  function add(key){
    const model=api.models.get(key);if(!model)return;
    box.close();api.addModel(api.withSpec(model));invalidate("已添加器件，请先接线。");
  }
  const tools={dmm:"数字万用表",scope:"双通道示波器",analyzer:"逻辑分析仪",generator:"信号发生器","spice-supply":"可调电源","spice-load":"电子负载"};
  for(const [key,name] of Object.entries(tools)){
    const b=create("button","",name);b.onclick=()=>add(key);b.dataset.meterAdd=key;q("[data-tools]").append(b);
  }
  function example(kind){
    if(api.parts.size||api.course())return;
    const rc=kind==="rc",bridge=kind==="bridge";
    const rows=bridge?[["dc5"],["r0805","1 kΩ"],["r0805","1 kΩ"],["r0805","1 kΩ"],["r0805","2 kΩ"],["dmm"]]:
      rc?[["generator"],["resistor","1 kΩ"],["ceramic","100 nF"],["scope"]]:
      [["dc5"],["resistor","330 Ω"],["redled"],["dmm"]];
    const edges=bridge?[[0,"+ 正极",1,"1"],[1,"2",2,"1"],[2,"2",0,"− 负极"],[0,"+ 正极",3,"1"],[3,"2",4,"1"],[4,"2",0,"− 负极"],[1,"2",5,"VΩ"],[3,"2",5,"COM"]]:
      rc?[[0,"OUT",1,"1"],[1,"2",2,"1"],[2,"2",0,"GND"],[3,"CH1",0,"OUT"],[3,"CH2",2,"1"],[3,"GND1",0,"GND"],[3,"GND2",0,"GND"]]:
      [[0,"+ 正极",1,"1"],[1,"2",2,"A 阳极"],[2,"K 阴极",0,"− 负极"],[3,"VΩ",2,"A 阳极"],[3,"COM",0,"− 负极"]];
    const locations=bridge?[[60,240],[430,65],[430,400],[785,65],[785,400],[1120,190]]:[[40,164],[465,52],[808,160],[415,384]];
    const devices=rows.map(([k,spec],i)=>api.addPart(api.withSpec(api.models.get(k),spec),{x:locations[i][0],y:locations[i][1]}));
    for(const [i,a,j,b] of edges)api.wires.push([api.pins.get(api.portKey(devices[i].id,a)),api.pins.get(api.portKey(devices[j].id,b))]);
    settings().panel={mode:rc?"tran":"op"};
    api.refresh();api.fitView();api.markChange();invalidate("已搭建示例。运行分析后可对照画布读数。");renderControls();
    box.close();
  }
  for(const b of box.querySelectorAll("[data-example]"))b.onclick=()=>example(b.dataset.example);
  function renderControls(){
    const all=snap(),panel=settings().panel||{};
    options(f("excite"),[["","自动选择"],...all.filter(p=>(["wave","V","board"].includes(p.type)||p.terminals.some(t=>t.role==="V"))&&p.wired.length).map(p=>[p.id,p.label])],panel.excite||"");
    for(const el of form.elements)if(el.name){
      const val=panel[el.name];
      if(el.type==="checkbox")el.checked=!!val;
      else if(el.name!=="excite")el.value=val??(el.name==="mode"?"op":el.name==="policy"?"auto":el.defaultValue);
    }
    showMode();q("[data-examples]").hidden=!!all.length||!!api.course();
    q("[data-source-mode]").hidden=q("[data-vendor-note]").hidden=!all.some(p=>official(p.key)&&!p.custom);
    const container=q("[data-models]");container.replaceChildren();
    if(!all.length)container.textContent="画布还是空的";
    for(const p of all){
      const entry=create("details","sp-part"),config=settings()[p.id]||{};
      entry.dataset.spiceId=p.id;
      entry.innerHTML="<summary>"+esc(p.label)+"<small>"+esc(p.wired.length?p.title:"未接线")+"</small></summary>";
      const vendor=!p.custom&&official(p.key);
      if(vendor){
        const link=create("a","","onsemi · "+vendor.name+" ↗");
        link.href=vendor.url;link.target="_blank";link.rel="noopener noreferrer";
        const label=create("label","","载入同版本原厂 .LIB");
        const file=document.createElement("input");file.type="file";file.accept=".lib,.txt";
        file.onchange=async()=>{
          if(!file.files.length)return;
          try{
            if(file.files[0].size>65536)throw Error("请选择对应的 .LIB 文件。");
            await loadModel(p.key,file.files[0]);
            invalidate(vendor.name+" 原厂文件校验通过，请运行分析。");
          }catch(e){status(e.message,true)}
          file.value="";
        };
        label.append(file);entry.append(link,label,create("small","","版本 "+vendor.hash.slice(0,10)+" · 原厂模型生效时，通用模型参数不参与求解。"));
      }
      const change=(name,value,rebuild=false)=>{
        const obj=settings()[p.id]={...(name==="eq"?{}:settings()[p.id]),key:p.key,[name]:value};
        if(!obj.eq)delete obj.eq;invalidate();api.markChange();
        if(rebuild){renderControls();[...container.children].find(el=>el.dataset.spiceId===p.id).open=true}
      };
      function select(name,text,items,val){
        const label=create("label","",esc(text)),el=create("select","");options(el,items,val);
        el.dataset.option=name;el.onchange=()=>change(name,el.value,true);label.append(el);entry.append(label);
      }
      if(p.type!=="link"&&p.pins.length>=2){
        select("eq","等效方式",[["","原器件模型"],...Object.entries(types)],config.eq||"");
        if(p.type==="ports"){
          entry.append(create("p","","只对已接线引脚设置独立负载或输出。参考端必须接线。内部供电、程序与协议不参与此等效。"));
          select("common","公共参考端",p.pins.map(([pin])=>[pin,pin]),p.common);
          for(const t of p.terminals)select(t.select,t.pin,Object.entries(roles),t.role);
        }else if(p.custom)for(const [name,text] of [["first","正端 / 阳极"],["last","负端 / 阴极"]])select(name,text,p.pins.map(([pin])=>[pin,pin]),p[name]);
      }
      if(p.type==="wave")select("shape","波形",[["sine","正弦"],["square","方波"],["triangle","三角"],["sawtooth","锯齿"]],p.shape);
      if(p.type==="dmm")select("mode","VΩ 档位",[["volts","电压"],["ohms","电阻 · 断电"]],p.mode);
      for(const field of p.fields){
        const label=create("label","",esc(field.label)),el=create("input","");
        Object.assign(el,{type:"number",min:field.min,max:field.max,step:"any",required:true,value:p.values[field.name]});
        el.dataset.option=field.name;
        el.oninput=()=>{invalidate();if(el.validity.valid)change(field.name,el.valueAsNumber)};
        label.append(el);entry.append(label);
      }
      if(p.type==="unknown")entry.append(create("p","","未建模。请根据手册选择两端或多引脚等效，并核对端子及数值。"));
      container.append(entry);
    }
  }
  function showMode(){
    q("[data-time]").hidden=f("mode").value!=="tran";q("[data-freq]").hidden=f("mode").value!=="ac";
    for(const k of ["ms","low","high"])f(k).disabled=f(k).closest("[data-time],[data-freq]").hidden;
  }
  const readOptions=()=>Object.fromEntries([...form.elements].filter(el=>el.name).map(el=>[el.name,el.type==="checkbox"?el.checked:el.type==="number"?el.valueAsNumber:el.value]));
  form.oninput=()=>{
    showMode();invalidate();if(form.checkValidity()){settings().panel=readOptions();api.markChange()}
  };
  q("[data-reset]").onclick=()=>{for(const key of Object.keys(settings()))delete settings()[key];api.markChange();renderControls();invalidate("已恢复画布标称值。")};
  function draw(){
    if(!result)return;
    const {r,plan}=result,x=r.x,ac=r.ac,cursor=q("[data-cursor]");
    const first=q("[data-plus]").value,last=q("[data-minus]").value;
    const probe=r.probe(first,last);
    r.signals.pop();
    const at=+cursor.value;
    const fmt=(s,i)=>pretty(s.y[i],s.unit)+(ac?" ∠ "+s.phase[i].toFixed(1)+"°":"");
    q("[data-meter]").textContent=fmt(probe,at)+(plan.mode==="tran"?"　有效值 "+pretty(probe.rms,"V")+"　峰峰值 "+pretty(probe.max-probe.min,"V"):"");
    const ohms=r.rows.find(row=>row.ohms&&((row.a===first&&row.b===last)||(row.b===first&&row.a===last)));
    if(ohms)q("[data-meter]").textContent="电阻档　"+pretty(ohms.voltage.y[0],"Ω")+"　测试电流 100 μA";
    if(plan.mode==="op")return;
    const canvas=q("canvas"),ctx=canvas.getContext("2d"),W=canvas.width,H=canvas.height;
    const left=128,width=W-256,top=42,height=H-113;
    const frac=i=>ac?Math.log(x[i]/x[0])/Math.log(x.at(-1)/x[0]):x[i]/x.at(-1);
    const coord=i=>left+width*frac(i);
    ctx.clearRect(0,0,W,H);ctx.strokeStyle="#26374e";ctx.lineWidth=2;
    for(let j=0;j<=10;j++){
      const xc=left+width*j/10;ctx.beginPath();ctx.moveTo(xc,top);ctx.lineTo(xc,height+top);ctx.stroke();
    }
    for(let j=0;j<=4;j++){const yc=top+height*j/4;ctx.beginPath();ctx.moveTo(left,yc);ctx.lineTo(left+width,yc);ctx.stroke()}
    const label=i=>pretty(x[i],ac?"Hz":"s");
    const mobile=canvas.clientWidth<480;ctx.font=mobile?"33px system-ui":"22px system-ui";ctx.fillStyle="#c1cede";ctx.textAlign="center";
    for(const i of [0,x.length-1])ctx.fillText(label(i),coord(i),H-25);
    const readout=q("[data-values]");readout.replaceChildren(create("strong","",label(at)));
    const anchor=result.anchor,locked=anchor!=null,delta=[];
    if(locked){
      ctx.save();ctx.setLineDash([8,9]);ctx.strokeStyle="#aab9cc";ctx.beginPath();
      ctx.moveTo(coord(anchor),top);ctx.lineTo(coord(anchor),top+height);ctx.stroke();ctx.restore();
      delta.push("参考 "+label(anchor),(ac?"Δf ":"Δt ")+pretty(x[at]-x[anchor],ac?"Hz":"s"));
    }
    q("[data-anchor]").textContent=locked?"清除参考游标":"固定参考游标";
    q("[data-rise]").hidden=q("[data-fall]").hidden=ac;
    for(const [j,s] of [q("[data-a]"),q("[data-b]")].entries()){
      const series=s.value==="probe"?probe:r.signals[+s.value];if(!series)continue;
      const color=j?"#ffb961":"#52dded";
      const display=ac?series.y.map(y=>20*Math.log10(Math.max(y,1e-12))):series.y;
      let min=Infinity,max=-Infinity;
      for(const y of display){min=Math.min(min,y);max=Math.max(max,y)}
      if(max-min<1e-10){min-=.5;max+=.5}
      const scale=v=>top+height*(max-v)/(max-min);
      ctx.textAlign=j?"left":"right";ctx.strokeStyle=ctx.fillStyle=color;ctx.lineWidth=3.5;
      for(const v of [max,min])ctx.fillText(ac?+v.toFixed(2)+" dB":pretty(v,series.unit),j?left+width+9:left-9,scale(v)+6,116);
      ctx.beginPath();
      for(let i=0;i<display.length;i++)ctx.lineTo(coord(i),scale(display[i]));
      ctx.stroke();ctx.beginPath();ctx.arc(coord(at),scale(display[at]),7,0,2*Math.PI);ctx.fill();
      const item=create("span","", (j?"B　":"A　")+fmt(series,at)+(ac?" · "+display[at].toFixed(2)+" dB":" · 峰峰 "+pretty(series.max-series.min,series.unit)));
      if(!j){
        result.trigger=series;
        if(!ac){
          const T=period(series,x);
          if(T)delta.push("A 通道约 "+pretty(1/T,"Hz")+" · 周期 "+pretty(T,"s"));
        }
      }
      if(locked)delta.push((j?"ΔB ":"ΔA ")+pretty(series.y[at]-series.y[anchor],series.unit));
      readout.append(item);
    }
    ctx.strokeStyle="#f1f4fa";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(coord(at),top);ctx.lineTo(coord(at),top+height);ctx.stroke();
    q("[data-delta]").textContent=delta.join("　");
    const logic=q("[data-logic]");logic.replaceChildren();
    q("[data-decode]").hidden=!r.logic.length;
    if(r.logic.length)q("[data-frames]").textContent=decode(r,q("[data-format]").value,+q("[data-baud]").value);
    for(const s of r.logic){
      const line=create("div","sp-logic"),wave=create("canvas","");wave.width=880;wave.height=44;
      const pen=wave.getContext("2d");pen.lineWidth=2;pen.strokeStyle="#46db94";pen.beginPath();
      let edges=0;
      for(let i=0;i<s.bits.length;i++){
        if(i&&s.bits[i]!==s.bits[i-1]){pen.lineTo(frac(i)*880,s.bits[i-1]?6:38);edges++}
        pen.lineTo(frac(i)*880,s.bits[i]?6:38);
      }
      pen.stroke();pen.fillStyle="white";pen.fillRect(frac(at)*880,0,2,44);
      line.append(s.label+"　"+s.bits[at]+" · "+edges+" 次跳变",wave);logic.append(line);
    }
  }
  q("[data-anchor]").onclick=()=>{
    if(!result)return;
    result.anchor=result.anchor==null?+q("[data-cursor]").value:null;draw();
  };
  for(const rising of [true,false])q(rising?"[data-rise]":"[data-fall]").onclick=()=>{
    if(!result?.trigger)return;
    const slider=q("[data-cursor]"),edges=crossings(result.trigger,result.r.x,rising);
    if(!edges.length){q("[data-delta]").textContent="通道 A 未检测到对应的中点跳变。";return}
    slider.value=(edges.find(e=>e.i>+slider.value)||edges[0]).i;draw();
  };
  function moveCursor(fraction){
    if(!result)return;
    const {r}=result,x=r.x,value=r.ac?x[0]*(x.at(-1)/x[0])**fraction:x.at(-1)*fraction;
    let lo=0,hi=x.length-1;while(lo<hi){const mid=(lo+hi)>>1;if(x[mid]<value)lo=mid+1;else hi=mid}
    q("[data-cursor]").value=lo;draw();
  }
  q("canvas").onpointerdown=e=>moveCursor(Math.max(0,Math.min(1,(e.offsetX/e.target.clientWidth*1200-128)/944)));
  for(const el of box.querySelectorAll("[data-plus],[data-minus],[data-a],[data-b],[data-cursor],[data-format],[data-baud]"))el.oninput=draw;
  function render(){
    const {r,plan}=result,ac=r.ac,time=plan.mode==="tran";
    q("[data-output]").hidden=false;q("[data-help]").hidden=true;q("[data-plot]").hidden=plan.mode==="op";
    q("[data-count]").textContent=r.x.length+" 个采样点";
    const warn=q("[data-warnings]");warn.replaceChildren();
    for(const model of plan.provenance)warn.append(create("p","","原厂模型已采用 · "+esc(model)));
    for(const text of plan.warnings.filter(s=>s.includes("使用通用模型")))warn.append(create("p","sp-alert",esc(text)));
    for(const message of r.alerts)warn.append(create("p","sp-alert",esc(message)));
    if(plan.warnings.length){
      const d=create("details","","<summary>模型假设与范围 · "+plan.warnings.length+"</summary>");
      for(const text of plan.warnings)d.append(create("p","",esc(text)));warn.append(d);
    }
    const ports=[["0","0 · 参考地"],...plan.ports.map(([title,n])=>[n,title])];
    const selected=r.rows.find(row=>row.ohms)||r.rows[0];
    for(const [s,n] of [["[data-plus]",selected?.a],["[data-minus]",selected?.b]]){
      options(q(s),ports);q(s).value=n||"0";
    }
    const signals=[["probe","表笔差分"],...r.signals.map((s,i)=>[i,s.label])];
    options(q("[data-a]"),signals,0);
    const second=r.rows[1]?.voltage;
    options(q("[data-b]"),[["-1","关闭"],...signals],second?r.signals.indexOf(second):-1);
    const input=q("[data-cursor]");input.max=r.x.length-1;input.value=0;
    q("[data-chart-title]").textContent=ac?"幅频响应 · 对数频率":"双通道示波器 · 独立纵轴";
    q("thead").innerHTML="<tr><th>器件 / 测量点</th><th>电压或读数</th><th>电流</th><th>功率</th></tr>";
    const rows=q("tbody");rows.replaceChildren();
    for(const row of r.rows){
      const tr=document.createElement("tr");
      const format=s=>s?pretty(time?s.rms:s.y[0],s.unit):"—";
      for(const text of [row.label,format(row.voltage),format(row.amps),row.power?pretty(row.power.mean,"W"):"—"]){
        const td=document.createElement("td");td.textContent=text;tr.append(td);
      }
      rows.append(tr);
      const p=api.parts.get(row.owner);
      if(p&&!ac&&!p.figure.querySelector(".spice-badge")){
        const badge=create("span","spice-badge");badge.textContent="SPICE · "+format(["source","gpio","probe"].includes(row.kind)?row.voltage:row.amps);
        badge.title=row.label+" · 最近一次分析";p.figure.append(badge);
      }
    }
    q("[data-note]").textContent=ac?"表格为首个频点的幅值。波形以 1 V 或 1 A 为 0 dB，角度为相位。":(time?"电压和电流为有效值，功率为时段平均值。":"电流以模型正端流入为正。")+"负功率代表端口供能。多端器件仅列测量支路。";
    result.deck=plan.deck.replace("* XC circuit","* XC circuit\n"+plan.ports.map(([label,n])=>"* "+n+" "+label.replace(/[\r\n]/g," ")).join("\n"));
    q("pre").textContent=result.deck;draw();
  }
  q("[data-cir]").onclick=()=>{if(result)saveFile("xc-circuit.cir",result.deck)};
  q("[data-csv]").onclick=()=>{
    if(!result)return;
    const {r,plan}=result;
    const cols=r.signals.flatMap(s=>[[s.label+" ("+s.unit+")",s.y],...(r.ac?[[s.label+" (deg)",s.phase]]:[])]);
    const rows=[[r.ac?"Hz":plan.mode==="op"?"index":"s",...cols.map(([label])=>'"'+clean(label)+'"')].join(",")];
    for(let i=0;i<r.x.length;i++)rows.push([r.x[i],...cols.map(([,values])=>values[i])].join(","));
    saveFile("xc-measurements.csv","\ufeff"+rows.join("\r\n"));
  };
  async function solve(){
    stop();
    const invalid=q("[data-models] input:invalid");
    if(invalid){invalid.closest("details").open=true;invalid.reportValidity();return}
    const ticket=token,key=signature();
    invalidate("正在加载本机 ngspice 引擎并求解…");
    function failed(message){
      if(ticket!==token)return;
      stop();lastProblem=message;problemKey=key;status(message,true);
    }
    try{
      const opts=readOptions(),snapshot=snap();busy(true);
      if(opts.policy!=="generic"&&snapshot.some(p=>p.wired.length&&!p.custom&&official(p.key)))status("正在核验原厂模型…");
      const library=await prepare(snapshot,opts.policy);
      if(ticket!==token)return;
      if(signature()!==key)return failed("电路发生变化，请重新分析。");
      const plan=makeCircuit(snapshot,{...opts,library});
      status("正在本机求解…");
      job=new Worker(new URL("./studio-spice-worker.js",import.meta.url),{type:"module"});
      setTimeout(()=>failed("超过 20 秒，已停止分析。请降低频率、缩短时长或分开测试。"),20000);
      job.onerror=()=>failed("求解器未加载。请检查网络及浏览器 WebAssembly 支持，重新载入后再试。");
      job.onmessage=({data})=>{
        if(ticket!==token)return;
        if(signature()!==key)return failed("画布或程序输出发生变化，已丢弃旧结果。请在信号稳定后重新运行。");
        if(data.error)return failed(data.error);
        try{
          const r=interpret(plan,data,opts.threshold);
          result={key,plan,r};render();
          status(modes[plan.mode]+" · 已求解 · "+opts.temp+" °C"+(plan.provenance.length?" · "+plan.provenance.length+" 个器件使用原厂模型":"")+(r.alerts.length?" · "+r.alerts.length+" 项提醒":""));
          q("main").scrollTop=0;
          if(box.clientWidth<700)q("main").scrollIntoView({block:"start"});
          stop();
        }catch(e){result=null;failed(e.message)}
      };
      job.postMessage({deck:plan.deck});
    }catch(e){failed(e.message)}
  }
  form.onsubmit=e=>{e.preventDefault();solve()};
  function fresh(){
    if(result&&result.key!==signature())invalidate("接线、输出或参数已变化，需重新分析。");
    return result;
  }
  function open(){
    renderControls();fresh();
    if(!result&&!job)status(lastProblem&&problemKey===signature()?lastProblem:"分析当前画布 · "+api.parts.size+" 个器件 · "+api.wires.length+" 条导线");
    if(!box.open)box.showModal();
  }
  launch.onclick=open;
  function reply(question){
    if(/什么是\s*spice|spice\s*是什么|怎么用\s*spice/i.test(question))return "SPICE 根据接线和元件模型求解节点电压与支路电流。在画布下方点 SPICE。查供电选直流工作点，看充放电或脉冲选瞬态分析，测滤波器选交流扫频。先核对模型参数和参考地，再运行分析。";
    if(fresh()){
      const {plan,r}=result;
      const tip=api.course()?"课程判分使用教学模型。SPICE 会计入输出阻抗、负载和非线性效应，两种结果可能不同。":"";
      const pos=q("[data-plus]"),neg=q("[data-minus]"),n=+q("[data-cursor]").value;
      const probes=/表笔|万用表|游标/.test(question)?[pos,neg].map(e=>e.selectedOptions[0]?.textContent).join(" − ")+"　"+q("[data-meter]").textContent+(plan.mode==="op"?"":"\n"+q("[data-delta]").textContent):"";
      return [answer(plan,r,question,n),probes,tip].filter(Boolean).join("\n");
    }
    if(lastProblem&&problemKey===signature())return "SPICE 未完成分析。\n"+lastProblem;
    try{makeCircuit(snap(),readOptions())}catch(e){return "SPICE 接线预检 · "+e.message}
    return "当前没有可核对的 SPICE 读数。请点击画布下方的 SPICE，选择分析方式后运行。改变输入或接线后需要重新求解。";
  }
  const say=question=>{
    api.appendAssistantMessage("user",{text:question});api.appendAssistantMessage("assistant",{text:reply(question)});
  };
  q("[data-ask]").onclick=()=>{box.close();api.toggleAssistant(true);api.spiceAssist?.();say("小芯，请诊断当前 SPICE 仿真。")};
  for(const event of ["project-results","spice-change"])root.addEventListener(event,()=>{if(result)fresh()});
  return {evidence(){
    if(!fresh())return [];
    const {plan,r}=result;
    return ["当前 ngspice 46 求解结果，仅作模型估算。勿推断实物安全或未测引脚。",...answer(plan,r).split("\n")].slice(0,16);
  },intercept(question,mode){
    if(/代码|烧录|自动接线/.test(question)||mode==="solo")return false;
    if(!/spice|电路分析|仿真读数|仪表读数|支路功率/i.test(question)&&!(result&&!api.course()&&/电流|电压|发热|功耗|过载|波形|限流|不亮|反接|过流|过压|表笔|截止频率|游标/.test(question)&&!/如果|假如|改成|换成|设为|假设|原理|什么是/.test(question)))return false;
    if(/打开|启动|进入/.test(question)&&/spice|电路分析/i.test(question)){open();return true}
    ui.q("[data-assistant-question]").value="";api.spiceAssist?.();say(question);return true;
  }};
}
