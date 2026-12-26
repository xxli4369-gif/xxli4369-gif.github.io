  let activeStage=null,stageSurface=null,stageSettings;
  let stageClock=null,stageAdc;
  const stageLevels=new Map(),stageClimate=new Map();
  function setupStage(){
    if(!hosted)return;
    const open=$("stage-open");
    open.hidden=false;
    open.onclick=()=>launch(query.get("stage"));
    async function launch(requested){
      if(activeStage||open.disabled)return;
      open.disabled=true;
      const custom=requested==="world"||(!requested||requested==="auto")&&(stageSettings?.editor!==false);
      const config=()=>firmware.get(target.value);
      const startedHere=!config()?.running;
      const running=()=>projectType==="signals"?instrumentsRunning:!!(config()?.running&&config().source===editor.value&&config().ide===ide.value);
      const status=()=>running()?"运行中":config()?.running?"已修改源码，请先回到工作台重新烧录":$("log").textContent;
      const setSurface=value=>{if(value!==stageSurface){stageSurface=value;updateDisplays();}};
      const reset=()=>{
        stageClock=null;stageAdc=null;stageSurface=null;stageLevels.clear();stageClimate.clear();releaseDrives();
        if(startedHere&&config()?.running)runButton.click();
        const url=new URL(location.href);
        if(url.searchParams.has("stage")){url.searchParams.delete("stage");history.replaceState(history.state,"",url);}
        activeStage=null;updateDisplays();open.disabled=false;open.focus();
      };
      try{
        const {mountStage}=await import(custom?"/world.js":"/stage.js");
        toggleAssistant(false,false);toggleMonitor(false);$("library").open=false;
        const outputs=[];
        const add=(id,label,type,read)=>outputs.push({id,label,type,read});
        const items=[...parts.values()];
        for(const p of items){
          const {key,io}=p.model;
          const labels=key==="car-chassis"?["左轮","右轮"]:key==="quad-demo"?["左前","右前","左后","右后"]:
            ["tt","servo","nema17","redled","white-led","ir-led"].includes(key)||["servo","led","load"].includes(io)?[""]:[];
          const type=key==="car-chassis"||key==="tt"?"wheel":key==="quad-demo"?"rotor":key==="servo"||io==="servo"?"joint":
            key==="nema17"?"step":io==="load"?"load":"lamp";
          labels.forEach((suffix,i)=>add(p.id+"-"+i,p.label+" "+suffix,type,()=>p.stageOutputs?.[i]));
          if(p.screen||io==="matrix"||io==="digits")add(p.id+"-screen",p.label,"display",()=>p.stageText);
          if(["buzzer-active","ps1240","speaker8"].includes(key))add(p.id+"-audio",p.label,"audio",()=>p.stageTone||0);
          if(p.model.behavior==="pwm")add(p.id+"-pwm",p.label,"lamp",()=>p.stageOutputs?.[0]);
          if(key==="fs90r"){
            const speed=outputs.find(o=>o.id===p.id+"-0");
            if(speed){speed.type="wheel";speed.read=()=>p.stageOutputs?((p.stageOutputs[0]-90)/.9):undefined;}
          }
        }
        for(const ch of outputs){
          const p=items.find(x=>ch.id.startsWith(x.id+"-"));
          ch.key=p?.model.key;ch.part=p;ch.index=Number(ch.id.slice(ch.id.lastIndexOf("-")+1))||0;
          if(ch.type==="load"&&["n20","motor130","motor775","pololu2381"].includes(ch.key))ch.type="wheel";
        }
        const remote=items.find(p=>p.model.key==="ir-remote");
        const start=sync=>{
          if(sync&&running()&&config()?.transferClock)stageClock=config().transferClock(true);
          if(!running()&&!config()?.running&&!$("start").disabled){
            if(sync)stageClock=0;
            $("start").click();
            if(!running()||!config()?.physicsTick)stageClock=null;
          }
          return running();
        };
        const transition=kind=>{activeStage.exit();launch(kind);};
        activeStage=mountStage({
          root,title:$("title").value,example:presets[projectType].example,items,outputs,
          settings:stageSettings,requested,transition,
          wiring:wires.map(w=>w.map(pin=>pin.key)),
          locate:id=>{activeStage.exit();fitView();const el=[...root.querySelectorAll(".device")].find(n=>n.dataset.part===id);
            el?.animate([{outline:"5px solid #076aff"},{outline:"4px solid transparent"}],{duration:1200,iterations:3});},
          sources:powerSources,net:()=>circuitGraph().net,drivers:driverSpecs,
          gpio:()=>config()?.running?config().levels:null,board:target.value,adc:f=>stageAdc=f,
          save:value=>{stageSettings=custom?{...stageSettings,editor:true,world:value}:{...value,editor:false,world:stageSettings?.world};markChange();},
          tick:t=>{if(stageClock!=null&&config()?.running){config().physicsTick?.(stageClock+Math.round(t*1000));}},
          stop:()=>{
            if(!startedHere&&stageClock!=null&&config()?.running)config().transferClock?.(false);
            stageClock=null;stageAdc=null;releaseDrives();if(startedHere&&config()?.running)runButton.click();
          },
          refreshParts:updateDisplays,climate:stageClimate,
          controller:parts.get(target.value)?.label||"无主控",running,start,status,
          hasDrive:()=>running()&&config()?.kind==="car"&&!!remote,lineConnected:()=>!!config()?.lineConnected,
          drive:direction=>{if(remote){clearTimeout(driveTimers.get(remote));driveTimers.delete(remote);sendRemote(remote,direction);}},
          monitor:()=>monitorOutput,serial:()=>running()?config()?.serial||config()?.carState||"":"",
          controls:()=>simulationInputs().map(a=>a.control),applyInput,renderRemoteControls,
          share:open=>toggleMonitor(open),sharing:()=>!find("#studio-monitor").hidden,
          refresh:()=>{if(!find("#studio-monitor").hidden)renderMonitor();publishMonitorSnapshot();},
          surface:setSurface,levels:stageLevels,download,close:reset
        });
        activeStage.init();
      }catch(e){
        console.error(e);root.querySelector(".sim-stage")?.remove();delete root.dataset.stage;
        for(const child of root.children)if(child.hasAttribute("data-stage-inert")){child.inert=false;child.removeAttribute("data-stage-inert");}
        reset();log("演示空间载入失败，请刷新页面后再试。");
      }
    };
    if(["rover","flight","arm","tank","bench","auto","world"].includes(query.get("stage"))){
      open.click();query.delete("stage");
    }
  }
