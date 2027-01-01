  const remoteKeys = {
    forward:["前进",50,25,1,1], left:["左转",30,39,-1,1], stop:["停车",50,39,0,0],
    right:["右转",69,39,1,-1], reverse:["后退",50,53,-1,-1],
  };
  const driverSpecs = {
    tb6612: { ground:"GND-A", logic:["VCC",2.7,5.5], enable:"STBY", supply:[2.5,13.5],
      channels:[["AIN1","AIN2","PWMA","AO1","AO2"],["BIN1","BIN2","PWMB","BO1","BO2"]] },
    l298n: { ground:"GND", logic:["5V",4.5,5.5], supply:[5,35],
      channels:[["IN1","IN2","ENA","OUT1","OUT2"],["IN3","IN4","ENB","OUT3","OUT4"]] },
    drv8833: { ground:"GND", supply:[2.7,10.8],
      channels:[["AIN1","AIN2",null,"AOUT1","AOUT2"],["BIN1","BIN2",null,"BOUT1","BOUT2"]] },
  };
  const waveNames = {sine:"正弦波",square:"方波",triangle:"三角波",sawtooth:"锯齿波"};
  const carPinDefaults = { IR_PIN:21, LINE_PIN:34, LEFT_1:26, LEFT_2:27, LEFT_PWM:25,
    RIGHT_1:18, RIGHT_2:19, RIGHT_PWM:23, STBY_PIN:4, CAR_SPEED:165 };
  const defaultCarTokens = weatherTokens(carSketch);
  let lastIR = null;
  let irTimer;
  let soundEnabled = false;
  let audioContext;
  const playing = new Map();

  function readCarSketch(source) {
    const edits = {};
    const normalized = source.replace(/\b(IR_PIN|LINE_PIN|LEFT_1|LEFT_2|LEFT_PWM|RIGHT_1|RIGHT_2|RIGHT_PWM|STBY_PIN|CAR_SPEED)\s*=\s*(\d+)/g,
      (_,key,value) => {
        edits[key] = Number(value);
        return key + " = " + carPinDefaults[key];
      });
    if (weatherTokens(normalized) !== defaultCarTokens) return null;
    return edits;
  }

  function carGpio(number) {
    return [34,35].includes(number) ? "D" + number : getGpio(number);
  }

  function configureCar(source,parameters) {
    const {CAR_SPEED:speed,...gpio} = parameters;
    if (!Number.isInteger(speed) || speed > 255) throw new Error("CAR_SPEED 需要在 0 到 255 之间。");
    const mapped = Object.fromEntries(Object.entries(gpio).map(([name,number]) => [name,
      ["LINE_PIN","IR_PIN"].includes(name) ? carGpio(number) : getGpio(number)]));
    if (Object.values(mapped).some((pin) => !pin) || new Set(Object.values(mapped)).size !== Object.keys(mapped).length) {
      throw new Error("小车的输入、输出和 PWM 要使用不同且可用的 GPIO。");
    }
    return {source,ide:ide.value,kind:"car",pins:mapped,speed,running:false,direction:[0,0]};
  }

  function addInteractivePart(part) {
    setUpOutput(part);
    const key = part.model.key;
    if(part.model.signal)part.level=part.model.signal[6]==="binary"?0:50;
    if(part.model.encoder)part.level=0;
    if(["trimpot","pot","slider"].includes(key))part.level=50;
    if (["pot10k","ldr","pir","button6"].includes(key)||["digital","analog"].includes(part.model.behavior)) {
      part.level=key==="pot10k"||key==="ldr"||part.model.behavior==="analog" ? 50 : 0;
      if (key==="button6") {
        const press=button("",()=>{},"按住开关");
        press.className="press-pad";press.setAttribute("aria-label","按住开关");
        const change=(down)=>{part.level=down?1:0;updateDisplays();};
        press.onpointerdown=e=>{press.setPointerCapture(e.pointerId);change(true);};
        press.onlostpointercapture=press.onpointercancel=()=>change(false);
        press.onkeydown=e=>{if (e.key===" "||e.key==="Enter") change(true);};
        press.onkeyup=press.onblur=()=>change(false);
        part.figure.append(press);
      }
      if (key==="pot10k") {
        const dial=button("",()=>{},"上下拖动旋钮，也可以用方向键调节");
        dial.className="dial";
        dial.style.setProperty("--knob-url",'url("'+part.model.src+'")');
        dial.setAttribute("aria-label","调节电位器");
        const turn=v=>{
          part.level=Math.max(0,Math.min(100,Math.round(v)));
          const control=find('[data-level="'+part.id+'"]');
          if (control) control.value=part.level;
          updateDisplays();
        };
        dial.onpointerdown=e=>{
          const y=e.clientY,prev=part.level;
          trackPointer(dial,e,m=>turn(prev+y-m.clientY),markChange);
        };
        dial.onkeydown=e=>{if(e.key.startsWith("Arrow")){e.preventDefault();turn(part.level+(/Up|Right/.test(e.key)?5:-5));markChange();}};
        part.figure.append(dial);
      }
    }
    if (key==="servo") {
      part.arm=node("div","","servo-arm");
      part.arm.hidden=true;
      part.figure.append(part.arm);
    }
    if (key === "generator") {
      part.generator = {on:false,shape:"sine",frequency:440};
      part.wave = node("div","","generator-wave");
      part.figure.append(part.wave);
    }
    if (key === "car-chassis") {
      part.wheels = ["left","right"].map((wheel) => {
        const mark = node("span","","car-wheel");
        mark.dataset.wheel = wheel;
        mark.hidden = true;
        part.figure.append(mark);
        return mark;
      });
    }
    if (key === "ir-remote") {
      for (const [command,[label,x,y]] of Object.entries(remoteKeys)) {
        const key = button("",() => sendRemote(part,command),label);
        key.setAttribute("aria-label",label);
        key.className = "remote-key";
        key.dataset.remoteControl = command;
        key.style.left = x + "%";
        key.style.top = y + "%";
        part.figure.append(key);
      }
    }
    if ((part.model.interactive && !part.model.breadboard) || ["tt","ps1240","white-led"].includes(key)) {
      part.feedback = node("output","","device-output");
      part.feedback.hidden = true;
      part.figure.append(part.feedback);
    }
  }

  function showPart(part,text,live = false) {
    if (!part.feedback) return;
    part.feedback.textContent = text;
    part.feedback.hidden = !text;
    part.feedback.dataset.live = String(live);
  }

  function circuitGraph(ignorePressed=false) {
    const parents = new Map([...pins.keys()].map((key) => [key,key]));
    function group(key) {
      if (!parents.has(key)) return null;
      while (parents.get(key) !== key) {
        parents.set(key,parents.get(parents.get(key)));
        key = parents.get(key);
      }
      return key;
    }
    function join(one,two) {
      const a = group(one), b = group(two);
      if (a && b && a !== b) parents.set(a,b);
    }
    for (const [a,b] of wires) join(a.key,b.key);
    for (const part of parts.values()) {
      const port = (id) => portKey(part.id,id);
      if(part.model.io==="switch"){
        const [[a],[b],c]=part.model.contacts;
        if(stageLevels.get(part.id)??part.params.closed)join(port(a),port(b));
        else if(c)join(port(a),port(c[0]));
      }
      if (part.model.key==="button6") {
        join(port("A1"),port("A2"));join(port("B1"),port("B2"));
        if(part.level&&!ignorePressed) join(port("A1"),port("B1"));
      }
      const ec=part.model.electrical;
      if(ec?.cpu){
        const nets=new Map();
        for(const [name,island] of [...ec.external,...ec.names]){
          const key=port(name);
          if(!parents.has(key))parents.set(key,key);
          if(nets.has(island))join(key,nets.get(island));else nets.set(island,key);
        }
        join(port("GND-L"),port("GND-R"));
      }
      for(const [a,b] of part.model.bridges||[])join(port(a),port(b));
      for(const prefix of part.model.buses||[]){
        const bus=part.model.contacts.filter(([name])=>name.startsWith(prefix));
        for(const [name] of bus)join(port(bus[0][0]),port(name));
      }
      if (part.model.stepper)join(port("GND"),port("GND-M"));
      if (part.model.breadboard) {
        for (const [name] of part.model.contacts) {
          const match = name.match(/^([A-J])(\d+)$/);
          const bus = match ? (match[1] < "F" ? "A" : "F") + match[2] : name.replace(/\d+$/,"1");
          join(port(name),port(bus));
        }
      }
      const ground = part.model.contacts.filter(([name]) => name.startsWith("GND-"));
      for (const [name] of ground) join(port(ground[0][0]),port(name));
    }
    const link=(a,ap,b,bp) => {
      const net = group(portKey(a,ap));
      return Boolean(net && net === group(portKey(b,bp)));
    };
    link.net=(id,p)=>group(portKey(id,p));
    relayGraph(link,join);return link;
  }

  function powerSources() {
    return [...parts.values()].flatMap(({id,model}) => {
      if (model.key==="usb5v") return [{id,positive:"5V",negative:"GND",volts:5}];
      if (model.key === "esp"||model.electrical?.cpu) return [
        {id,positive:"3V3",negative:"GND-R",volts:3.3},{id,positive:"VIN",negative:"GND-R",volts:5},
      ];
      if (model.volts) return [{id,positive:"+ 正极",negative:"− 负极",volts:model.volts}];
      return [];
    });
  }

  function railVoltage(link,sources,id,positive,negative) {
    if (link(id,positive,id,negative)) return 0;
    const values = new Set();
    for (const source of sources) {
      if (link(id,positive,source.id,source.positive) && link(id,negative,source.id,source.negative)) values.add(source.volts);
      if (link(id,positive,source.id,source.negative) && link(id,negative,source.id,source.positive)) values.add(-source.volts);
    }
    return values.size === 1 ? [...values][0] : 0;
  }

  function sendRemote(part,command) {
    if (!part || !remoteKeys[command]) return;
    lastIR = {id:part.id,command};
    clearTimeout(irTimer);
    irTimer = setTimeout(() => { lastIR = null; updateDisplays(); },650);
    updateDisplays();
  }

  function signedDriverOutput(link,channels,id,positive,negative,batteries) {
    if(link(id,positive,id,negative))return 0;
    for (const {driver,a,b,speed,volts} of channels) {
      if (volts < 2.5 || volts > 6 || !speed) continue;
      if (link(id,positive,driver,a) && link(id,negative,driver,b)) return speed;
      if (link(id,positive,driver,b) && link(id,negative,driver,a)) return -speed;
    }
    const voltage = railVoltage(link,batteries,id,positive,negative);
    return Math.abs(voltage) >= 3 && Math.abs(voltage) <= 6 ? Math.round(voltage/6*100) : 0;
  }

  function makeWave(part) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns,"svg");
    svg.setAttribute("viewBox","0 0 128 48");
    svg.setAttribute("preserveAspectRatio","none");
    svg.setAttribute("aria-hidden","true");
    const curve = document.createElementNS(ns,"polyline");
    const positions = Array.from({length:129},(_,x) => {
      const phase = (x/64)%1;
      const y = {sine:Math.sin(phase*Math.PI*2),square:phase < .5 ? 1 : -1,
        triangle:1 - 4*Math.abs(phase-.5),sawtooth:phase*2-1}[part.generator.shape];
      return x + "," + (24-y*16);
    });
    curve.setAttribute("points",positions.join(" "));
    curve.setAttribute("fill","none");
    curve.setAttribute("stroke","currentColor");
    curve.setAttribute("stroke-width","2");
    svg.append(curve);
    part.wave.replaceChildren(svg);
  }

  function playSounds(audible) {
    if (!soundEnabled || !audioContext) return;
    for (const [id,sound] of playing) {
      if (audible.has(id)) continue;
      sound.oscillator.stop();
      sound.oscillator.disconnect();
      sound.gain.disconnect();
      playing.delete(id);
    }
    for (const [id,{frequency,shape}] of audible) {
      let sound = playing.get(id);
      if (!sound) {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        gain.gain.value = .035;
        oscillator.connect(gain).connect(audioContext.destination);
        oscillator.start();
        sound = {oscillator,gain};
        playing.set(id,sound);
      }
      sound.oscillator.type = shape;
      sound.oscillator.frequency.value = frequency;
    }
  }

  // Resolve wiring once per batch. DIR and enable levels are sampled at the
  // STEP edge, even if several complete pulses occur before the next paint.
  function stepperCircuits(sketches,link,sources) {
    const all=[...parts.values()];
    return all.filter(p=>p.model.stepper).map(driver=>{
      const {id}=driver,a=driver.model.key==="a4988";
      const coils=a?["1A","1B","2A","2B"]:["A1","A2","B1","B2"];
      const motor=all.find(m=>m.model.key==="nema17"&&coils.every((pin,i)=>link(id,pin,m.id,m.model.contacts[i][0])));
      const vm=railVoltage(link,sources,id,"VMOT","GND-M");
      const supply=vm>=(a?8:8.2)&&vm<=(a?35:45);
      const inputs=new Map();
      for(const pin of ["STEP","DIR","SLP","RST","EN","VDD"]){
        if(link(id,pin,id,"GND"))continue;
        const v=railVoltage(link,sources,id,pin,"GND");
        if(v>=2.8&&v<=5.5){inputs.set(pin,{fixed:true});continue;}
        for(const [board,c] of sketches){
          if(!link(id,"GND",board,"GND-R"))continue;
          const contact=parts.get(board).model.contacts.find(([label])=>link(id,pin,board,label));
          if(contact){inputs.set(pin,{board,levels:c.levels,pad:contact[0]});break;}
        }
      }
      const high=pin=>{
        const input=inputs.get(pin);
        return !!input&&(input.fixed||input.levels[input.pad]>=0.5);
      };
      const powered=()=>supply&&(!a||high("VDD"));
      const enabled=()=>powered()&&high("SLP")&&high("RST")&&!high("EN");
      return {driver,motor,high,powered,enabled,step:inputs.get("STEP")};
    });
  }

  function stepperOutputs(board,link) {
    if(![...parts.values()].some(p=>p.model.stepper))return null;
    const sketches=[...firmware].filter(([,c])=>c.running&&c.kind==="sketch");
    const circuits=stepperCircuits(sketches,link,powerSources()).filter(c=>c.motor&&c.step?.board===board);
    return pin=>{
      let moved=false;
      for(const {motor,step,enabled,high} of circuits){
        if(pin!==step.pad||!enabled())continue;
        motor.steps=(motor.steps||0)+(high("DIR")?1:-1);
        moved=true;
      }
      return moved;
    };
  }

  function updateInteractiveParts(active,link) {
    const all = [...parts.values()];
    const sources = powerSources();
    const voltage = (id,a,b) => railVoltage(link,sources,id,a,b);
    const hasPower = (id,a,b,min,max) => {
      const v = voltage(id,a,b);
      return v >= min && v <= max;
    };
    const dark = stageSurface ?? (find("[data-car-surface]").value === "dark");
    const carPrograms = active.filter(([,config]) => config.kind === "car");
    const irPulse = lastIR && parts.has(lastIR.id);
    const receivers = all.filter((p) => p.model.key === "ir-receiver" && hasPower(p.id,"VS","GND",2.5,5.5));
    const reflectors = all.filter((p) => p.model.key === "line-sensor" && hasPower(p.id,"VCC","GND",3,5.5));
    const outputs = new Map();
    const sketches=active.filter(([,c])=>c.kind==="sketch");
    for (const [id,c] of sketches) outputs.set(id,c.levels);
    const signalAt=(id,pad,gnd,key)=>{
      for (const [board,c] of sketches) {
        if (!link(id,gnd,board,"GND-R") || link(id,pad,id,gnd)) continue;
        for (const [pin,val] of Object.entries(c[key])) if(link(id,pad,board,pin)) return val;
      }
    };
    for (const part of all) {part.stageOutputs=null;showPart(part,"");}
    const driven=new Set();
    for(const circuit of stepperCircuits(sketches,link,sources)){
      const {driver,motor,high}=circuit;
      const powered=circuit.powered(),enabled=circuit.enabled(),step=enabled&&high("STEP");
      showPart(driver,!powered?"检查电机和逻辑供电":!enabled?"检查 EN / RST / SLP":!motor?"检查两相接线":"整步 · STEP "+Number(step),enabled&&!!motor);
      if(!motor)continue;
      driven.add(motor);
      motor.steps??=0;
      motor.stageOutputs=enabled?[motor.steps*1.8]:null;
      const angle=((motor.steps%200+200)%200*1.8).toFixed(1);
      showPart(motor,enabled?motor.steps+" 步 · "+angle+"°":"等待驱动使能",enabled);
      motor.figure.style.setProperty("--shaft",angle+"deg");
    }
    for(const motor of all.filter(p=>p.model.key==="nema17"&&!driven.has(p)))showPart(motor,"等待连接步进驱动器");
    for (const part of receivers) showPart(part,irPulse ? "收到 " + remoteKeys[lastIR.command][0] : "等待红外",irPulse);
    for (const part of reflectors) showPart(part,dark ? "黑线 · LOW" : "浅色 · HIGH",dark);
    if (irPulse) showPart(parts.get(lastIR.id),"发送 " + remoteKeys[lastIR.command][0],true);

    for (const [id,config] of carPrograms) {
      const pin = config.pins;
      const sensed = (sensor,input) => link(sensor.id,"GND",id,"GND-R") &&
        link(sensor.id,sensor.model.key === "line-sensor" ? "DO" : "OUT",id,input);
      if (irPulse && config.lastCommand !== lastIR && receivers.some((p) => sensed(p,pin.IR_PIN))) {
        config.direction = remoteKeys[lastIR.command].slice(-2);
        config.lastCommand = lastIR;
      }
      const connectedLine=reflectors.find(p=>sensed(p,pin.LINE_PIN));
      const seeLine=!!connectedLine,black=seeLine&&((stageLevels.get(connectedLine.id)??(dark?0:1))===0);
      config.lineConnected=seeLine;
      const braking = black && config.direction.every((sign) => sign > 0);
      if (braking) config.direction = [0,0];
      const [left,right] = config.direction;
      outputs.set(id,{
        [pin.LEFT_1]:Number(left > 0),[pin.LEFT_2]:Number(left < 0),[pin.LEFT_PWM]:left ? config.speed/255 : 0,
        [pin.RIGHT_1]:Number(right > 0),[pin.RIGHT_2]:Number(right < 0),[pin.RIGHT_PWM]:right ? config.speed/255 : 0,
        [pin.STBY_PIN]:1,
      });
      config.carState = braking ? "检测到黑线，已停车" : black ? "黑线 · 可后退或转向" :
        "点击红外遥控器，改变小车方向。";
    }

    const channels = [];
    for (const part of all) {
      const spec = driverSpecs[part.model.key];
      if (!spec) continue;
      const id = part.id;
      const vm = voltage(id,"VM",spec.ground);
      const valueAt = (port) => {
        if (hasPower(id,port,spec.ground,2.5,5.5)) return 1;
        for (const [board,values] of outputs) {
          if (!link(id,spec.ground,board,"GND-R")) continue;
          for (const [pin,level] of Object.entries(values)) if (link(id,port,board,pin)) return level;
        }
        return 0;
      };
      const [min,max] = spec.supply;
      const enabled = vm >= min && vm <= max && (!spec.logic || hasPower(id,spec.logic[0],spec.ground,...spec.logic.slice(1))) &&
        (!spec.enable || valueAt(spec.enable) > .5);
      showPart(part,enabled ? vm + " V · 已使能" : vm ? "等待逻辑或使能" : "未接电机电源",enabled);
      if (!enabled) continue;
      for (const [inA,inB,pwm,a,b] of spec.channels) {
        const speed = Math.round((valueAt(inA) - valueAt(inB)) * (pwm ? valueAt(pwm) : 1) * 100);
        channels.push({driver:id,a,b,volts:vm,speed});
      }
    }

    const motion = [];
    const instruments = [];
    const pulses=refreshBuses(all,sketches,link,instruments);
    const gen = all.filter((p) => p.generator?.on);
    const loudness = find("[data-mic-level]").valueAsNumber / 100;
    const audible = new Map();
    for (const part of all) {
      const {id,model:{key,volts}} = part;
      if (key==="usb5v") showPart(part,link(id,"5V",id,"GND")?"输出短接":"5 V",!link(id,"5V",id,"GND"));
      if (part.level!==undefined) {
        const v=stageLevels.get(part.id)??part.level;
        const signal=part.model.signal;
        const label=part.model.encoder?["00","01","11","10"][v%4]+(part.pressed?" · 按下":""):key==="button6" ? (v?"按下":"松开") : key==="pir"?(v?"有人":"无人"):part.model.behavior==="digital"||signal?.[6]==="binary"?(v?"HIGH":"LOW"):v+"%";
        part.figure.style.setProperty("--turn",(v-50)*2.7+"deg");
        part.figure.dataset.pressed=String(Boolean(v));
        const meter=find('[data-meter="'+id+'"]');
        if (meter) meter.textContent=label+(part.calibration?" · ADC "+calibratedAdc(part.calibration,v):"");
        const powered=signal?hasPower(id,signal[3],signal[4],signal[5]-.31,signal[5]+.31):!part.model.encoder||hasPower(id,"+","GND",3,3.6);
        showPart(part,powered?(signal?signal[0]+" ":"")+label:"等待 "+(signal?.[5]||3.3)+" V",powered);
      }
      if(key==="mq2"){
        const trip=(stageLevels.get(part.id)??part.level)>=part.params.threshold,powered=hasPower(id,"VCC","GND",4.7,5.3);
        if(powered)showPart(part,"烟雾 "+(stageLevels.get(part.id)??part.level)+"% · DO "+(trip?"HIGH":"LOW"),true);
        if(part.ioStatus)part.ioStatus.textContent=powered?(trip?"达到阈值":"低于阈值")+" · 相对量演示":"等待 5 V 供电";
        part.figure.dataset.alarm=String(powered&&trip);
      }
      if (part.model.behavior){
        const [[vcc],[gnd],[signal]]=part.model.contacts;
        if (!hasPower(id,vcc,gnd,3.2,3.4))showPart(part,"等待 3.3 V");
        else if (part.model.behavior==="pwm"){
          const duty=signalAt(id,signal,gnd,"levels");
          if(duty!==undefined)part.stageOutputs=[duty*100];
          const value=duty===undefined?"等待信号":(duty*100).toFixed(0)+"%";
          showPart(part,value,!!duty);
          if(duty!==undefined) instruments.push([part.label,value]);
        }
      }
      if(key==="quad-demo"){
        const raw=["FL","FR","RL","RR"].map(pin=>signalAt(id,pin,"GND","levels"));
        if(hasPower(id,"3V3","GND",3,3.6)&&raw.some(Number.isFinite)){
          part.stageOutputs=raw.map(v=>Number.isFinite(v)?v*100:undefined);
          const status=part.stageOutputs.map(n=>n==null?"断线":n.toFixed(0)+"%").join(" / ");
          showPart(part,status,raw.every(Number.isFinite));instruments.push([part.label,status]);
        }else showPart(part,"等待 3V3、GND 和四路 PWM");
      }
      if(key==="servo"||part.model.io==="servo"){
        const [vcc,gnd,sig]=key==="servo"?["VCC 红线","GND 棕线","PWM 橙线"]:["VCC","GND","PWM"];
        const good=hasPower(id,vcc,gnd,4.8,6);
        const source=pulses.find(p=>link(id,sig,p.id,p.pin)&&link(id,gnd,p.id,p.gnd)&&!link(id,sig,id,gnd)&&!link(id,sig,id,vcc));
        const valid=source&&source.us>=450&&source.us<=2550&&source.hz>=40&&source.hz<=100;
        const angle=!good?undefined:valid?Math.round(Math.min(180,Math.max(0,(source.us-500)*.09))):signalAt(id,sig,gnd,"angles");
        const text=key==="fs90r"?Math.round((angle-90)/.9)+"%":angle+"°";
        const indicator=part.arm||part.indicator;
        indicator.hidden=angle===undefined;
        if(angle!==undefined){
          part.stageOutputs=[angle];
          indicator.style.transform="rotate("+(-angle)+"deg)";
          instruments.push([part.label,text]);
        }
        showPart(part,!good?"检查 5 V 供电":angle===undefined?(source?"检查脉宽与频率":"等待 PWM"):text,angle!==undefined);
      }
      if (volts) showPart(part,link(id,"+ 正极",id,"− 负极") ? "电池端子短接" : volts + " V",
        !link(id,"+ 正极",id,"− 负极"));
      if (part.generator) {
        part.wave.hidden = !part.generator.on;
        if (part.generator.on) {
          makeWave(part);
          const label = waveNames[part.generator.shape] + " · " + part.generator.frequency + " Hz";
          showPart(part,label,true);
          instruments.push([part.label,label]);
        }
      }
      if(["n20","motor130","motor775","pololu2381"].includes(key)&&part.model.io==="load"){
        const [[a],[b]]=part.model.contacts;
        const duty=signedDriverOutput(link,channels,id,a,b,sources);
        if(duty&&!link(id,a,id,b)){
          part.stageOutputs=[duty];
          showPart(part,(duty>0?"正转 ":"反转 ")+Math.abs(duty)+"%",true);
          part.indicator.dataset.on="true";
        }
      }
      if (["car-chassis","tt"].includes(key)) {
        const ends = key === "tt" ? [["M1 红线","M2 黑线"]] : [["L+","L−"],["R+","R−"]];
        const movement = ends.map(([a,b]) => signedDriverOutput(link,channels,id,a,b,sources));
        part.stageOutputs=movement;
        const label = movement.map((speed) => speed ? (speed > 0 ? "正转 " : "反转 ") + Math.abs(speed) + "%" : "停止");
        showPart(part,label.join(" / "),movement.some(Boolean));
        part.wheels?.forEach((wheel,i) => {
          wheel.hidden = !movement[i];
          wheel.dataset.reverse = String(movement[i] < 0);
          wheel.style.setProperty("--wheel-period",Math.max(.16,.65-Math.abs(movement[i])/220) + "s");
        });
        if (part.wheels) motion.push([part.label,label.join(" / ")]);
        else if (movement.some(Boolean)||sketches.length) instruments.push([part.label,label[0]]);
      }
      const speakerPins = key === "speaker8" ? ["SPK+","SPK−"] :
        key === "ps1240" ? ["端子 1","端子 2"] : null;
      if (speakerPins) {
        const hz=signalAt(id,speakerPins[0],speakerPins[1],"tones");
        if (hz && key==="ps1240") {
          audible.set(id,{frequency:hz,shape:"square"});
          showPart(part,hz+" Hz",true);instruments.push([part.label,hz+" Hz"]);
        }
        const signal = gen.find((g) => link(id,speakerPins[0],g.id,"OUT") && link(id,speakerPins[1],g.id,"GND"));
        if (signal && signal.generator.frequency <= 20000 && !link(id,speakerPins[0],id,speakerPins[1])) {
          audible.set(id,signal.generator);
          showPart(part,"发声 · " + signal.generator.frequency + " Hz",true);
        }
      }
      if (key === "buzzer-active" && hasPower(id,"+ 正极","− 负极",4,6)) {
        audible.set(id,{frequency:2600,shape:"square"});
        showPart(part,"蜂鸣 · 2.6 kHz",true);
      }
      if (key === "mic-max4466") {
        const vcc = voltage(id,"VCC","GND");
        const powered = vcc >= 2.4 && vcc <= 5.5;
        const label = powered ? "OUT · " + (vcc * loudness * .8).toFixed(2) + " Vpp" : "麦克风未供电";
        showPart(part,label,powered);
        if (powered) instruments.push([part.label,label]);
      }
      if (key==="ir-led" || key==="white-led" || key==="redled" || part.model.io==="led") {
        const [anode,cathode]=part.model.io==="led"?["A","K"]:["A 阳极","K 阴极"];
        const resistors=all.filter(p=>["resistor220","resistor10k","resistor","carbon","r0603","r0805","r1206","cement"].includes(p.model.key)&&p.model.spec!=="0 Ω");
        const intoLed=(source,port)=>resistors.some(r=>{
          const [[a],[b]]=r.model.contacts;
          return (link(source,port,r.id,a)&&link(r.id,b,id,anode))||(link(source,port,r.id,b)&&link(r.id,a,id,anode));
        });
        const source = gen.find((g) => intoLed(g.id,"OUT") && link(id,cathode,g.id,"GND"));
        const dc = sources.some((p) => p.volts <= 5 && intoLed(p.id,p.positive) && link(id,cathode,p.id,p.negative));
        let level=source||dc ? 1 : 0;
        for(const [board,pads] of outputs) if (link(id,cathode,board,"GND-R")) {
          for (const [pad,v] of Object.entries(pads)) if(intoLed(board,pad) && !link(board,pad,id,cathode)) level=v;
        }
        if (link(id,anode,id,cathode)) level=0;
        if(part.indicator)part.indicator.dataset.on=String(!!level);
        part.stageOutputs=[level*100];
        part.figure.style.setProperty("--light",level);
        const state=key==="ir-led" ? "红外发射中" : "LED 点亮 "+Math.round(level*100)+"%";
        if (level) showPart(part,state,true);
        if (sketches.length) instruments.push([part.label,level?state:"熄灭"]);
      }
    }
    for (const [,config] of carPrograms) config.readings = motion;
    for(const part of all)part.stageTone=audible.get(part.id)?.frequency||0;
    playSounds(audible);
    return instruments;
  }

  function renderInstruments() {
    const controls=find("[data-live-inputs]");
    controls.replaceChildren();
    for (const part of parts.values()) {
      instrumentControls(part,controls);
      if (part.level===undefined || part.model.key==="button6") continue;
      if(part.model.encoder){
        const row=node("div","","encoder-control");
        const turn=delta=>{part.level=(part.level+delta+4)%4;updateDisplays();markChange();};
        const sw=node("input");sw.type="checkbox";sw.checked=!!part.pressed;
        sw.onchange=()=>{part.pressed=sw.checked;updateDisplays();markChange();};
        const press=node("label","SW");press.append(sw);
        const meter=node("output");meter.dataset.meter=part.id;
        row.append(node("span",part.label),button("↶",()=>turn(-1),"逆时针一相"),button("↷",()=>turn(1),"顺时针一相"),press,meter);
        controls.append(row);continue;
      }
      const binary=part.model.key==="pir"||part.model.behavior==="digital"||part.model.signal?.[6]==="binary";
      const label=node("label",part.model.signal||part.model.behavior?part.label:binary?"人体感应":part.model.key==="ldr"?"环境光":"旋钮位置");
      const control=node("input"); control.type=binary?"checkbox":"range"; control.min=0;control.max=100;
      control.value=part.level;control.checked=Boolean(part.level);control.dataset.level=part.id;
      const meter=node("output");meter.dataset.meter=part.id;
      control.addEventListener("input",()=>{part.level=binary?Number(control.checked):Number(control.value);updateDisplays();});
      label.title=part.label;label.append(control,meter);controls.append(label);
    }
    controls.hidden=!controls.children.length;
    const choice = find("[data-generator-part]");
    const id = choice.value;
    const generators = [...parts.values()].filter((part) => part.generator);
    choice.replaceChildren(...generators.map((part) => new Option(part.label,part.id)));
    if (generators.some((part) => part.id === id)) choice.value = id;
    find("[data-generator-settings]").hidden = !generators.length &&
      ![...parts.values()].some((part) => ["buzzer-active","ps1240"].includes(part.model.key));
    for (const item of find("[data-generator-settings]").querySelectorAll(":scope > label, :scope > div, [data-generator-run]")) item.hidden=!generators.length;
    find("[data-generator-settings] legend").textContent=generators.length?"函数发生器":"声音";
    const generator = parts.get(choice.value)?.generator;
    find("[data-generator-frequency]").value = generator?.frequency || 440;
    find("[data-generator-shape]").value = generator?.shape || "sine";
    find("[data-generator-run]").disabled = !generator;
    find("[data-generator-run]").textContent = generator?.on ? "关闭输出" : "开启输出";
    find("[data-car-settings]").hidden = ![...parts.values()].some((part) =>
      ["ir-remote","line-sensor"].includes(part.model.key));
    find(".car-remote-tools").hidden=![...parts.values()].some(p=>p.model.key==="ir-remote");
    find("[data-car-settings] legend").textContent=find(".car-remote-tools").hidden?"红外反射":"小车输入";
    find("[data-mic-settings]").hidden = ![...parts.values()].some((part) => part.model.key === "mic-max4466");
  }

  function setUpInstruments() {
    find("[data-generator-part]").addEventListener("change",renderInstruments);
    for (const field of ["frequency","shape"]) {
      const input = find("[data-generator-" + field + "]");
      input.addEventListener("input",() => {
        const generator = parts.get(find("[data-generator-part]").value)?.generator;
        if (!generator || !input.validity.valid || !input.value) return;
        generator[field] = field === "frequency" ? input.valueAsNumber : input.value;
        updateDisplays();
      });
    }
    find("[data-generator-run]").addEventListener("click",() => {
      const generator = parts.get(find("[data-generator-part]").value)?.generator;
      if (!generator) return;
      generator.on = !generator.on;
      renderInstruments();
      updateDisplays();
    });
    const sound = find("[data-sound]");
    sound.addEventListener("click",async () => {
      if (!globalThis.AudioContext) { log("当前浏览器无法播放仿真音频。"); return; }
      if (!soundEnabled) {
        audioContext ??= new AudioContext();
        await audioContext.resume();
        soundEnabled = true;
        updateDisplays();
      } else {
        playSounds(new Map());
        soundEnabled = false;
      }
      sound.setAttribute("aria-pressed",String(soundEnabled));
      sound.textContent = soundEnabled ? "关闭声音" : "开启声音";
    });
    find("[data-car-surface]").addEventListener("change",updateDisplays);
    find("[data-mic-level]").addEventListener("input",updateDisplays);
    root.querySelectorAll("[data-car-command]").forEach((control) => control.addEventListener("click",() => {
      const remote = [...parts.values()].find((part) => part.model.key === "ir-remote");
      if (remote) sendRemote(remote,control.dataset.carCommand);
      else log("先从器件库添加 NEC 红外遥控器。");
    }));
  }

  function projectPresets() {
    const oled = {
      name:"OLED 文字实验", brand:"ESP32 · OLED 实验", source:sketch,
      devices:[["esp",52,22],["oled",487,147]],
      wires:[["esp","GND-R","oled","GND"],["esp","3V3","oled","VCC"],
        ["esp","D22","oled","SCL"],["esp","D21","oled","SDA"]],
      note:"烧录后运行，文字直接显示在画布里的 OLED 上。",
    };
    return {
      oled,
      create:{name:"未命名项目",brand:"自由创作",devices:[],wires:[],source:environments.arduino.source,note:"添加主控和器件，点击两端引脚接线。"},
      weather:{
        name:"温湿度天气站", brand:"ESP32 · OLED · DHT11 天气站", source:weatherSketch,
        devices:[...oled.devices,["dht11",480,335]],
        wires:[...oled.wires,["esp","3V3","dht11","VDD"],["esp","D4","dht11","DATA"],["esp","GND-R","dht11","GND"]],
        note:"接线已就绪，点击「烧录」和「运行」，在 OLED 上查看温湿度。",
      },
      car:{
        name:"红外遥控小车", brand:"ESP32 · 双路电机 · 红外遥控小车", source:carSketch,
        devices:[["esp",20,24],["tb6612",349,79],["ir-remote",624,21],["ir-receiver",260,230],
          ["line-sensor",615,202],["car-chassis",467,353],["aa4",45,513],["breadboard170",253,579]],
        wires:[
          ["esp","3V3","breadboard170","A2"],["esp","GND-R","breadboard170","A6"],
          ["breadboard170","C2","tb6612","VCC"],["breadboard170","D2","ir-receiver","VS"],
          ["breadboard170","E2","line-sensor","VCC"],["breadboard170","B6","tb6612","GND-A"],
          ["breadboard170","C6","ir-receiver","GND"],["breadboard170","D6","line-sensor","GND"],
          ["breadboard170","E6","aa4","− 负极"],["aa4","+ 正极","tb6612","VM"],
          ["esp","D21","ir-receiver","OUT"],["esp","D34","line-sensor","DO"],
          ["esp","D4","tb6612","STBY"],["esp","D26","tb6612","AIN1"],
          ["esp","D27","tb6612","AIN2"],["esp","D25","tb6612","PWMA"],
          ["esp","D18","tb6612","BIN1"],["esp","D19","tb6612","BIN2"],["esp","D23","tb6612","PWMB"],
          ["tb6612","AO1","car-chassis","L+"],["tb6612","AO2","car-chassis","L−"],
          ["tb6612","BO1","car-chassis","R+"],["tb6612","BO2","car-chassis","R−"],
        ],
        note:"烧录并运行，再点击遥控器。把传感器前的表面切换到黑线，小车会停止前进。",
      },
      signals:{
        name:"信号与声音实验", brand:"信号发生器 · 喇叭 · 红外发射",
        devices:[["generator",24,38],["breadboard170",28,260],["speaker8",494,50],["resistor220",415,278],["ir-led",620,271]],
        wires:[["generator","OUT","breadboard170","A3"],["generator","GND","breadboard170","A8"],
          ["breadboard170","C3","speaker8","SPK+"],["breadboard170","C8","speaker8","SPK−"],
          ["breadboard170","E3","resistor220","端子 1"],["resistor220","端子 2","ir-led","A 阳极"],
          ["breadboard170","E8","ir-led","K 阴极"]],
        note:"点击「开启输出」观察波形与器件状态，点击「开启声音」试听。",
      },
    };
  }

  function initializeProject() {
    const preset = presets[projectType] || presets.oled;
    const installed = new Map(preset.devices.map(([key,x,y,slot,spec]) => [slot||key,addPart(spec?withSpec(models.get(key),spec):models.get(key),{x,y})]));
    preset.slots=installed;
    const selfWire=hosted&&!pendingFile&&query.get("solo")==="1"&&!query.has("challenge")&&window.Academy?.lookup(query.get("lab"))?.route;
    for (const [a,ap,b,bp] of selfWire?[]:preset.wires) {
      wires.push([pins.get(portKey(installed.get(a).id,ap)),pins.get(portKey(installed.get(b).id,bp))]);
    }
    find(".studio-brand small").textContent = preset.brand;
    log(preset.note);
    if (root.hasAttribute("data-live-web")) {
      const links = find(".project-links");
      links.hidden = false;
      const page = {car:"/car",signals:"/signals",weather:"/weather",create:"/create"}[projectType];
      links.querySelector('[href="' + page + '"]')?.setAttribute("aria-current","page");
    }
  }
