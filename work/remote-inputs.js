  // Rebuild the allowlist from running sketches and actual connections on every command.
  const driveActions=["stop","forward","left","right","reverse"];
  const driveTimers=new Map();
  function releaseDrives(){
    for(const [p,timer] of driveTimers){
      clearTimeout(timer);
      if(parts.has(p.id))sendRemote(p,"stop");
    }
    driveTimers.clear();
  }
  function simulationInputs(){
    const active=[...firmware].filter(([,config])=>config.running);
    if(activeStage?.idle?.())return [];
    if(!active.length)return [];
    const actions=[];
    function add(id,name,kind,max,value,apply,local=false){
      if(actions.length<32)actions.push({control:{id,name:name.slice(0,110),kind,max,value:Number(value)},apply,local});
    }
    function wireless(id,name,session,queue,bt){
      add(id+"-link",name,"connect",1,session.online,v=>{
        session.online=!!v;queue.length=0;
        if(!v)session.reply="";
      },true);
      if(!session.online)return;
      const servo=bt&&active.some(([,c])=>c.servos?.size&&/angle\s*<=\s*180/.test(c.source)&&[...c.io.ports.values()].includes(session.port));
      const lamp=!bt&&session.ssid==="Studio-Light";
      add(id+"-byte",servo?"舵机角度 (°)":lamp?"LED 亮度":"发送字节", "range",servo?180:255,session.value,v=>{
        if(queue.length>=64)queue.shift();
        session.value=v;queue.push(v);
      },true);
    }
    for(const [id,c] of active){
      const w=c.io?.wifi;
      if(w?.port)wireless(id+"-wifi","Wi-Fi · "+w.ssid+" / "+w.port,w,w.buffer,false);
    }
    for(const p of parts.values()){
      if(p.bt)wireless(p.id+"-bt",p.label,p.bt,p.bt.port.buffer,true);
      if(p.model.key==="ir-remote"&&active.some(([,c])=>c.kind==="car")){
        add(p.id+"-drive","红外遥控 · 每次行驶 1.5 秒","drive",4,0,v=>{
          clearTimeout(driveTimers.get(p));
          driveTimers.delete(p);
          sendRemote(p,driveActions[v]);
          if(v)driveTimers.set(p,setTimeout(()=>{
            driveTimers.delete(p);if(parts.has(p.id))sendRemote(p,"stop");
          },1500));
        });
      }
    }
    for(const p of parts.values()){
      if(p.level!==undefined&&!activeStage?.sensing?.(p.id)&&!p.model.encoder&&p.model.key!=="button6"){
        const binary=p.model.key==="pir"||p.model.behavior==="digital"||p.model.signal?.[6]==="binary";
        add(p.id+"-level",p.label+(binary?"":" (%)"),binary?"switch":"range",binary?1:100,p.level,v=>{
          p.level=v;
          const el=find('[data-level="'+p.id+'"]');
          if(el){el.checked=!!v;el.value=v;}
          markChange();
        });
      }
      if(p.model.io==="switch"&&!activeStage?.sensing?.(p.id))add(p.id+"-switch",p.label,"switch",1,p.params.closed,v=>{
        p.params.closed=!!v;
        const el=p.ioStatus?.parentElement.querySelector("[data-io=closed]");
        if(el)el.checked=!!v;
        markChange();
      });
    }
    return actions;
  }
  function applyInput(id,value){
    const input=simulationInputs().find(x=>x.control.id===id);
    if(!input||!Number.isInteger(value)||value<0||value>input.control.max)return false;
    if(activeStage?.onInput(id,value)===false)return false;
    input.apply(value);updateDisplays();return true;
  }
  root.addEventListener("simulation-command",({detail})=>{detail.ok=applyInput(detail.id,detail.value);});
  root.addEventListener("simulation-revoke",()=>{activeStage?.revoke();releaseDrives();});
  function paintInputs(){
    const actions=simulationInputs();
    const local=actions.filter(a=>a.local).map(a=>a.control);
    renderRemoteControls(find("[data-local-remote]"),local,applyInput);
    renderRemoteControls(find("[data-preview-remote]"),actions.map(a=>a.control),applyInput);
  }
