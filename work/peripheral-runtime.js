  // The sketch engine dispatches only these methods. Each bus resolves devices on live nets.
  const ioDrivers={
    WiFiAP:{params:[0],methods:{softAP:1,softAPgetStationNum:0}},
    WiFiUDP:{params:[0],methods:{begin:1,parsePacket:0,available:0,read:0}},
    HardwareSerial:{params:[1],methods:{begin:[1,2,4],print:[1,2],println:[0,1,2],write:1,available:0,read:0,readString:0,readStringUntil:1,flush:0}},
    WireBus:{methods:{setClock:1,beginTransmission:1,write:1,endTransmission:[0,1]}},
    Adafruit_PN532:{params:[2],key:"pn532",addr:36,methods:{begin:0,getFirmwareVersion:0,SAMConfig:0,readPassiveTargetID:[3,4]}},
    MCP_CAN:{params:[1],methods:{begin:3,setMode:1,sendMsgBuf:4,checkReceive:0,readMsgBuf:3}},
    TinyGPSPlus:{params:[0],methods:{encode:1,"location.lat":0,"location.lng":0,"location.isValid":0,"location.isUpdated":0,"satellites.value":0,"altitude.meters":0}},
    Adafruit_PWMServoDriver:{params:[0,1],key:"pca9685",addr:64,methods:{begin:0,setPWMFreq:1,setPWM:3,setPin:[2,3],writeMicroseconds:2}},
    Adafruit_VL53L0X:{params:[0],key:"vl53l0x",addr:41,methods:{begin:[0,1,2],rangingTest:[1,2],getSingleRangingMeasurement:[1,2],readRange:0,readRangeStatus:0}},
    VL53L0X:{params:[0],key:"vl53l0x",addr:41,methods:{init:[0,1],setTimeout:1,timeoutOccurred:0,startContinuous:[0,1],stopContinuous:0,readRangeContinuousMillimeters:0,readRangeSingleMillimeters:0}},
    Adafruit_BME280:{params:[0],key:"bme280",addr:119,methods:{begin:[0,1],readTemperature:0,readHumidity:0,readPressure:0}},
    Adafruit_BMP280:{params:[0],key:"bmp280",addr:119,methods:{begin:[0,1],readTemperature:0,readPressure:0}},
    Adafruit_SHT31:{params:[0],key:"sht31",addr:68,methods:{begin:[0,1],readTemperature:0,readHumidity:0}},
    BH1750:{params:[0,1],key:"bh1750",addr:35,methods:{begin:0,readLightLevel:0}},
    AHTxx:{params:[0,2],key:"aht20",addr:56,methods:{begin:0,readTemperature:0,readHumidity:0}},
    TM1637Display:{params:[2,3],methods:{setBrightness:[1,2],clear:0,showNumberDec:[1,2,3,4],showNumberDecEx:[1,2,3,4,5]}},
    LedControl:{params:[4],methods:{shutdown:2,setIntensity:2,clearDisplay:1,setLed:4,setRow:3,setColumn:3}},
  };
  const ioFormat=(v,d)=>typeof v==="number"&&d!==undefined?v.toFixed(Math.min(8,Math.max(0,d))):String(v??"");
  const ioAddress=p=>p.params?.address??p.model.address;
  const ioHex=n=>"0x"+Number(n).toString(16).toUpperCase().padStart(2,"0");
  const ioParameters=model=>model.params&&Object.fromEntries(model.params.map(([key,,initial])=>[key,initial]));
  function checkParameters(model,data){
    if(!model.params||!data||typeof data!=="object")return false;
    return model.params.every(([key,,v,lo,hi,step])=>typeof v==="boolean"?typeof data[key]==="boolean":
      Number.isFinite(data[key])&&data[key]>=lo&&data[key]<=hi&&(step!==1||Number.isInteger(data[key])));
  }
  function instrumentControls(p,parent){
    if(!p.model.params)return;
    const group=node("section","","io-group"),title=node("div");
    title.append(node("strong",p.label));group.append(title);
    const footer=node("div","","io-status");p.ioStatus=footer;
    for(const [key,label,initial,min,max,step] of p.model.params){
      const holder=node("label",label),control=node("input");
      control.dataset.io=key;control.setAttribute("aria-label",p.label+" "+label);
      const toggle=typeof initial==="boolean",address=key==="address";
      control.type=toggle?"checkbox":"number";
      if(toggle)control.checked=p.params[key];
      else {control.min=min;control.max=max;control.step=step;control.value=p.params[key];}
      const readout=node("span",address?ioHex(p.params[key]):"","io-value");
      const apply=()=>{
        if(!toggle&&(!control.validity.valid||!Number.isFinite(control.valueAsNumber)))return;
        const val=toggle?control.checked:control.valueAsNumber;
        if(val===p.params[key])return;
        p.params[key]=val;
        if(address)readout.textContent=ioHex(val);
        if(key==="channel"){p.received=null;p.sent=null;}
        updateDisplays();markChange();
      };
      control.oninput=apply;
      control.onchange=()=>{apply();if(!toggle)control.value=p.params[key];};
      holder.append(control);if(address)holder.append(readout);group.append(holder);
    }
    group.append(footer);parent.append(group);
  }

  function ioActiveBoards(){
    return [...firmware].filter(([,c])=>c.running&&c.kind==="sketch"&&c.io);
  }
  function voltageAt(p,link){
    const driver=p.model.io==="pca";
    return railVoltage(link,powerSources(),p.id,driver?"VCC-L":"VCC",driver?"GND-L":"GND");
  }
  function ioPower(p,link){
    const volts=voltageAt(p,link);
    const spec=globalThis.deviceSpecs?.[p.model.key];
    return volts>=(spec?.vmin??3)&&volts<=(spec?.vmax??5.5);
  }
  function busMatch(p,board,c,link){
    if(!c.sda||!c.scl||!ioPower(p,link))return false;
    if(p.model.key==="vl53l0x"&&logicAt(p,"XSHUT","GND",link)===0)return false;
    const pin=n=>n+(p.model.io==="pca"?"-L":"");
    return link(p.id,pin("SDA"),board,c.sda)&&link(p.id,pin("SCL"),board,c.scl)&&link(p.id,pin("GND"),board,"GND-R")
      &&!link(board,c.sda,board,c.scl)&&![c.sda,c.scl].some(k=>link(board,k,board,"GND-R")||link(board,k,board,"3V3"));
  }
  function i2cDevice(board,c,address,link){
    const found=[...parts.values()].filter(p=>ioAddress(p)===address&&busMatch(p,board,c,link));
    return found.length===1?found[0]:null;
  }
  function logicAt(p,pin,gnd,link){
    if(link(p.id,pin,p.id,gnd))return 0;
    if(railVoltage(link,powerSources(),p.id,pin,gnd)>2.5)return 1;
    for(const [id,c] of ioActiveBoards())if(link(id,"GND-R",p.id,gnd)){
      for(const [pad,v] of Object.entries(c.levels))if(link(id,pad,p.id,pin))return Number(v>=.5);
    }
  }
  function radioReady(p,link){
    if(!ioPower(p,link))return false;
    if(p.model.key==="hc12")return logicAt(p,"SET","GND",link)!==0;
    return p.model.key!=="lora"||["M0","M1"].every(pin=>logicAt(p,pin,"GND",link)===0);
  }
  function serialMatch(p,board,port,link,receive){
    const pin=receive?port.rx:port.tx;
    const suffix=p.model.key==="lora"?"D":"";
    const pad=(receive?"TX":"RX")+suffix;
    return pin && link(board,"GND-R",p.id,"GND") && link(board,pin,p.id,pad) &&
      !link(board,pin,p.id,"GND")&&!link(board,pin,p.id,"VCC")&&!link(board,pin,board,"3V3")&&
      !link(p.id,pad,p.id,(receive?"RX":"TX")+suffix);
  }
  function radioPeers(p,link){
    return [...parts.values()].filter(other=>other!==p&&other.model.io==="radio"&&other.model.key===p.model.key&&
      other.params.channel===p.params.channel&&radioReady(other,link));
  }
  function deliverRadio(board,port,bytes,link){
    if(port.baud!==9600||!bytes.length)return;
    for(const tx of parts.values()){
      if(tx.model.io!=="radio"||!serialMatch(tx,board,port,link,false)||!radioReady(tx,link))continue;
      tx.sent={board,count:(tx.sent?.count||0)+1,channel:tx.params.channel};
      for(const rx of radioPeers(tx,link)){
        rx.received={board,from:tx.id,channel:rx.params.channel,count:(rx.received?.count||0)+1,message:new TextDecoder().decode(bytes).trim().slice(0,48)};
        for(const [id,c] of ioActiveBoards())for(const dest of c.io.ports.values()){
          if(dest.baud!==9600||!serialMatch(rx,id,dest,link,true))continue;
          dest.buffer.push(...bytes);dest.buffer=dest.buffer.slice(-2048);
        }
      }
    }
  }
  function gpsNmea(params){
    const {lat,lon,sats,alt,fix}=params;
    const d=new Date(),time=d.toISOString().slice(11,19).replaceAll(":","")+".00";
    const date=String(d.getUTCDate()).padStart(2,"0")+String(d.getUTCMonth()+1).padStart(2,"0")+String(d.getUTCFullYear()).slice(-2);
    const dm=(v,width)=>{
      const minutes=Math.round(Math.abs(v)*6000000)/100000;
      return String(Math.floor(minutes/60)).padStart(width,"0")+(minutes%60).toFixed(5).padStart(8,"0");
    };
    const coords=fix?[dm(lat,2),lat<0?"S":"N",dm(lon,3),lon<0?"W":"E"].join(","):",,,";
    const nmea=body=>"$"+body+"*"+ioHex([...body].reduce((sum,ch)=>sum^ch.charCodeAt(0),0)).slice(2)+"\r\n";
    return nmea(["GPRMC",time,fix?"A":"V",coords,"0.0","0.0",date,"","",fix?"A":"N"].join(","))+
      nmea(["GPGGA",time,coords,fix?1:0,fix?String(sats).padStart(2,"0"):"00",fix?"1.0":"99.9",fix?alt:"","M","0.0","M","",""].join(","));
  }
  function inputBytes(board,port,link){
    if(port.baud!==9600)return;
    const gps=[...parts.values()].filter(p=>p.model.io==="gps"&&ioPower(p,link)&&serialMatch(p,board,port,link,true));
    if(gps.length!==1){
      if(port.gps){port.buffer=[];port.gps=null;}
      return;
    }
    const now=performance.now(),p=gps[0];
    if(port.gps!==p.id){port.gps=p.id;port.buffer=[];port.nextFix=0;}
    if(now>=port.nextFix){
      port.nextFix=now+1000;
      port.buffer.push(...new TextEncoder().encode(gpsNmea(p.params)));
      port.buffer=port.buffer.slice(-2048);
    }
  }
  function tinyGpsCall(state,method,byte){
    if(method==="encode"){
      if(byte===36){state.sentence="$";return 0;}
      if(!state.sentence)return 0;
      if(byte!==10){
        if(state.sentence.length>110)state.sentence="";
        else if(byte!==13)state.sentence+=String.fromCharCode(byte);
        return 0;
      }
      const [body,checksum]=state.sentence.slice(1).split("*");state.sentence="";
      if([...body].reduce((n,ch)=>n^ch.charCodeAt(0),0)!==parseInt(checksum,16))return 0;
      const fields=body.split(","),gga=fields[0].endsWith("GGA");
      if(!gga&&!fields[0].endsWith("RMC"))return 0;
      const pos=gga?2:3;
      state.valid=gga?Number(fields[6])>0:fields[2]==="A";
      if(gga){state.sats=Number(fields[7]);state.alt=Number(fields[9]);}
      if(state.valid){
        const decimal=i=>(Math.floor(Number(fields[i])/100)+Number(fields[i])%100/60)*("SW".includes(fields[i+1])?-1:1);
        state.lat=decimal(pos);state.lon=decimal(pos+2);state.updated=true;
      }else{state.lat=state.lon=0;state.updated=false;}
      return 1;
    }
    if(method==="location.lat"||method==="location.lng")state.updated=false;
    return ({"location.isValid":Number(!!state.valid),"location.isUpdated":Number(!!state.updated),
      "location.lat":state.lat,"location.lng":state.lon,"altitude.meters":state.alt,"satellites.value":state.sats})[method]||0;
  }

  function displayDevice(board,state,link){
    const matrix=state.type==="LedControl";
    return [...parts.values()].find(p=>p.model.io===(matrix?"matrix":"digits")&&ioPower(p,link)&&
      link(p.id,"GND",board,"GND-R")&&state.pads.every(([pin,pad],i,all)=>link(board,pad,p.id,pin)&&
      !link(board,pad,p.id,"GND")&&!link(board,pad,p.id,"VCC")&&all.every(([other],j)=>i===j||!link(p.id,other,p.id,pin))));
  }
  function updateSegment(state,method,args){
    const [num,dotsOrZero]=args,extra=method==="showNumberDecEx";
    if(method==="setBrightness"){state.intensity=Math.max(0,Math.min(7,num));state.enabled=args[1]??true;return;}
    if(method==="clear"){state.digits="    ";state.colon=false;return;}
    const [zeros,length=4,pos=0]=args.slice(extra?2:1);
    if(!Number.isInteger(pos)||!Number.isInteger(length)||pos<0||length<1||pos+length>4)throw new Error("数码管位置或位数超出范围");
    const text=String(Math.trunc(num)).slice(-length).padStart(length,zeros?"0":" ");
    state.colon=extra&&!!(dotsOrZero&0x40);
    state.digits=state.digits.slice(0,pos)+text+state.digits.slice(pos+length);
  }
  function updateMatrix(state,method,[device,a,b,v]){
    if(device!==0)throw new Error("本模型支持一块 MAX7219，设备号为 0");
    if(method==="shutdown"){state.enabled=!a;return;}
    if(method==="setIntensity"){state.intensity=Math.max(0,Math.min(15,a));return;}
    if(method==="clearDisplay"){state.rows.fill(0);return;}
    const valid=n=>Number.isInteger(n)&&n>=0&&n<8;
    if(!valid(a)||method==="setLed"&&!valid(b))throw new Error("点阵的行和列范围是 0–7");
    const set=(row,col,on)=>{const bit=128>>col;state.rows[row]=on?state.rows[row]|bit:state.rows[row]&~bit;};
    if(method==="setLed")set(a,b,v);
    if(method==="setRow")state.rows[a]=b&255;
    if(method==="setColumn")for(let i=0;i<8;i++)set(i,a,b&(128>>i));
  }
  function setupPeripheralIO(board,config,pinFor,value){
    const states=new Map(),ports=new Map(),chips=new Map(),screens=new Map();
    const io=config.io={ports,chips,screens,states,can:new Map(),changed:false,trial:config.trial};
    function init(name){
      const descriptor=config.drivers.get(name),{type}=descriptor;
      const args=descriptor.args.map(value),[a,b,c,d]=args;
      const state={type,args,address:ioDrivers[type].addr,device:ioDrivers[type].key};
      states.set(name,state);
      if(type==="MCP_CAN")state.cs=pinFor(a);
      if(type==="Adafruit_PN532"){state.irq=pinFor(a,true);state.rst=pinFor(b);}
      if(type==="HardwareSerial"){
        if(a!==1&&a!==2)throw new Error("模拟扩展串口仅支持 UART1、UART2");
        state.port=a;
      }
      if(type==="Adafruit_PWMServoDriver"||type==="BH1750"||type==="AHTxx")state.address=a??state.address;
      if(type==="AHTxx"&&b===1)state.device="aht10";
      if(type==="TM1637Display")Object.assign(state,{pads:[["CLK",pinFor(a)],["DIO",pinFor(b)]],enabled:true,digits:"    ",intensity:7});
      if(type==="LedControl"){
        if(d!==1)throw new Error("本模型支持一块 MAX7219 点阵");
        Object.assign(state,{pads:[["DIN",pinFor(a)],["CLK",pinFor(b)],["CS",pinFor(c)]],enabled:false,rows:Array(8).fill(0),intensity:8});
      }
    }
    for(const obj of ["Serial1","Serial2","Wire","WiFi"])init(obj);
    function serial(state,method,args,link){
      const [a,b,rx,tx]=args,n=state.port;
      if(method==="begin"){
        if(b!==undefined&&b!==config.constants.SERIAL_8N1)throw new Error("模拟串口仅支持 SERIAL_8N1");
        const port={baud:a,rx:rx===-1?null:pinFor(rx??(n===2?16:26),true),tx:tx===-1?null:pinFor(tx??(n===2?17:27)),buffer:[]};
        if(port.rx&&port.rx===port.tx)throw new Error("串口 TX 与 RX 要选不同 GPIO");
        ports.set(n,port);io.changed=true;return 0;
      }
      const port=ports.get(n);
      if(!port)throw new Error("请先初始化串口 Serial"+n+".begin()");
      if(method==="flush")return 0;
      if(["print","println","write"].includes(method)){
        const bytes=method==="write"&&typeof a==="number"?Uint8Array.of(a):
          new TextEncoder().encode(ioFormat(a,b)+(method==="println"?"\r\n":""));
        if(config.trial)return bytes.length;
        deliverRadio(board,port,bytes.slice(0,512),link);
        deliverSerial(board,port,bytes.slice(0,512),link);
        io.changed=true;return bytes.length;
      }
      inputBytes(board,port,link);
      if(method==="available")return port.buffer.length;
      if(method==="read")return port.buffer.shift()??-1;
      const end=method==="readStringUntil"?port.buffer.indexOf(a):-1;
      const bytes=port.buffer.splice(0,end<0?port.buffer.length:end);
      if(end>=0)port.buffer.shift();
      return new TextDecoder().decode(Uint8Array.from(bytes)).replace(/\r$/,"");
    }
    function chipFor(p){
      if(!chips.has(p.id))chips.set(p.id,{addr:ioAddress(p),freq:50,pwm:new Map(),regs:new Uint8Array(256)});
      return chips.get(p.id);
    }
    function pwmCall(chip,method,[channel,on,off]){
      if(method==="setPWMFreq"){
        if(channel<24||channel>1526)throw new Error("PCA9685 模拟频率范围 24–1526 Hz");
        chip.freq=channel;return 0;
      }
      if(!Number.isInteger(channel)||channel<0||channel>15)throw new Error("PCA9685 通道范围 0–15");
      let width;
      if(method==="setPWM"){
        if(![on,off].every(n=>Number.isInteger(n)&&n>=0&&n<=4096))throw new Error("PCA9685 计数范围 0–4096");
        width=off===4096?0:on===4096?4096:(4096+off-on)%4096;
      }else if(method==="setPin"){
        const ticks=Math.min(4095,Math.max(0,on));
        width=off?4095-ticks:ticks;
      }else width=Math.max(0,Math.min(4096,Math.round(on*chip.freq*4096/1e6)));
      chip.pwm.set(channel,width);return 0;
    }
    function wire(state,method,a,link){
      if(method==="setClock")return 1; // Bus timing is idealized.
      if(method==="beginTransmission"){state.target=a;state.data=[];return 0;}
      if(!state.data)throw new Error("请先调用 Wire.beginTransmission()");
      if(method==="write"){if(state.data.length>=128)return 0;state.data.push(a&255);return 1;}
      const [address,...bytes]=state.data;state.data=null;
      const p=i2cDevice(board,config,state.target,link);
      if(!p)return 2;
      if(!bytes.length)return 0;
      if(p.model.io!=="pca")return 3;
      const chip=chipFor(p);io.changed=true;
      for(let i=0;i<bytes.length;i++){
        const reg=(address+(chip.regs[0]&32?i:0))&255;
        chip.regs[reg]=bytes[i];
        if(reg===254)chip.freq=25000000/(4096*(bytes[i]+1));
        if(reg<6||reg>=70)continue;
        const ch=Math.floor((reg-6)/4),base=6+ch*4;
        const count=j=>Math.min(4096,chip.regs[j]+((chip.regs[j+1]&31)<<8));
        pwmCall(chip,"setPWM",[ch,count(base),count(base+2)]);
      }
      return 0;
    }
    function call(name,method,args,link){
      const s=states.get(name),[a]=args;
      if(!s)throw new Error("请先初始化 "+name);
      if(s.type==="WiFiAP"){
        if(method==="softAP"){
          if(typeof a!=="string"||!a.trim()||a.length>32)throw new Error("模拟热点名称需要 1–32 个字符");
          io.wifi={ssid:a,port:0,buffer:[],online:false,value:0};io.changed=true;return 1;
        }
        return Number(!!io.wifi?.online);
      }
      if(s.type==="WiFiUDP"){
        const w=io.wifi;
        if(!w)throw new Error("请先用 WiFi.softAP 启动模拟热点");
        if(method==="begin"){
          if(!Number.isInteger(a)||a<1||a>65535)throw new Error("UDP 端口需在 1–65535 之间");
          if(w.socket&&w.socket!==s)throw new Error("目前每块板支持一个 UDP 监听端口");
          w.port=a;w.socket=s;io.changed=true;return 1;
        }
        if(w.socket!==s)throw new Error("请先用 udp.begin 初始化端口");
        return method==="read"?(w.buffer.shift()??-1):Number(w.buffer.length>0);
      }
      if(s.type==="TinyGPSPlus")return tinyGpsCall(s,method,a);
      if(s.type==="HardwareSerial")return serial(s,method,args,link);
      if(s.type==="WireBus")return wire(s,method,a,link);
      if(s.device==="vl53l0x"){
        if(method==="setTimeout"){s.timeout=a;return 0;}
        if(method==="init"||method==="begin"){
          config.sda??="D21";config.scl??="D22";
          if(method==="begin")s.address=a??41;
          s.begun=true;
        }
        if(!s.begun)throw new Error("请先初始化 VL53L0X");
        const sensor=i2cDevice(board,config,s.address,link);
        if(sensor?.model.key!=="vl53l0x")throw new Error("VL53L0X 无响应，请检查 0x29、3V3、共地、SDA、SCL、XSHUT 和地址冲突");
        chipFor(sensor);
        if(method==="init"||method==="begin"){io.changed=true;return 1;}
        if(method==="startContinuous"||method==="stopContinuous"){s.continuous=method==="startContinuous";return 0;}
        if(method==="readRangeContinuousMillimeters"&&!s.continuous)throw new Error("请先调用 startContinuous()");
        if(method==="timeoutOccurred"||method==="readRangeStatus")return 0;
        const mm=sensor.params.distance;
        if(method==="rangingTest"||method==="getSingleRangingMeasurement"){
          if(!a?.measure)throw new Error("测距调用请传入 &measure");
          a.measure(mm,0);return 0;
        }
        return mm;
      }
      if(s.type==="MCP_CAN")return canCall(board,io,s,method,args,link);
      if(s.pads){
        const p=displayDevice(board,s,link);
        if(!p)return 0;
        if(s.type==="LedControl")updateMatrix(s,method,args);else updateSegment(s,method,args);
        screens.set(p.id,s);io.changed=true;return 0;
      }
      if(method==="begin"){
        config.sda??="D21";config.scl??="D22";s.address=a??s.address;s.begun=true;
      }
      if(!s.begun)throw new Error("请先调用 "+name+".begin()");
      const p=i2cDevice(board,config,s.address,link);
      if(p?.model.key!==s.device&&!(s.device==="sht31"&&["sht30","sht35"].includes(p?.model.key))){
        if(method==="begin")return 0;
        throw new Error(ioHex(s.address)+" 无响应，请核对 "+name+" 的地址、电源、SDA、SCL 和地址冲突");
      }
      const chip=chipFor(p);
      if(s.type==="Adafruit_PN532")return nfcCall(board,io,s,p,method,args,link);
      if(method==="begin"){io.changed=true;return 1;}
      if(s.type==="Adafruit_PWMServoDriver"){io.changed=true;return pwmCall(chip,method,args);}
      const env=stageClimate.get(p.id)||p.params;
      return ({readTemperature:env.temp,readHumidity:env.rh,readPressure:p.params.pressure*100,readLightLevel:env.lux})[method];
    }
    return Object.assign(io,{init,call});
  }

  function setUpOutput(p){
    const kind=p.model.io;
    p.params=ioParameters(p.model);
    if(kind==="digits"||kind==="matrix"){
      p.face=node("div","","io-face");p.face.setAttribute("role","img");
      if(kind==="matrix")for(let i=0;i<64;i++)p.face.append(node("i"));
      p.figure.append(p.face);
    }
    if(kind==="servo"||kind==="load"||kind==="led"){
      p.indicator=node("i","","io-indicator");p.figure.append(p.indicator);
    }
  }
  function drawPhotoDigits(face,text){
    if(face.dataset.segments===text)return;
    face.dataset.segments=text;
    face.textContent=text;
    if(!text)return;
    const active=["abcdef","bc","abdeg","abcdg","bcfg","acdfg","acdefg","abc","abcdefg","abcdfg"];
    const letters=text.replace(":","");
    // Segments sit directly over the unlit lenses on this TM1637 board.
    const segments=[[7,0,34,7],[42,4,7,31],[42,38,7,30],[7,65,34,7],[0,38,7,30],[0,4,7,31],[7,32,34,7]];
    function illuminate(x,y,w,h,tilt=0){
      const seg=node("i");
      Object.assign(seg.style,{left:x/3.44+"%",top:y/1.15+"%",width:w/3.44+"%",height:h/1.15+"%",transform:"skewX("+tilt+"deg)"});
      face.append(seg);
    }
    [53,118,208,273].forEach((x,i)=>{
      const mask=letters[i]==="-"?"g":active[letters[i]]||"";
      for(const letter of mask){
        const [dx,dy,w,h]=segments[letter.charCodeAt(0)-97];
        illuminate(x+dx+(36-dy-h/2)*.12,22+dy,w,h,h>w?-7:0);
      }
    });
    if(text.includes(":")){illuminate(184,33,8,8);illuminate(181,72,8,8);}
  }
  function ioShow(p,label,live,detail){
    showPart(p,label,live);
    if(p.ioStatus){
      p.ioStatus.dataset.live=String(live);
      p.ioStatus.textContent=detail||label;
    }
  }
  function refreshBuses(all,sketches,link,instruments){
    const pulses=[];
    const boards=sketches.filter(([,c])=>c.io);
    const addrParts=all.filter(p=>p.model.io==="i2c"||p.model.io==="pca");
    for(const [id,c] of boards){
      const w=c.io.wifi;
      if(w)instruments.push(["Wi-Fi · "+w.ssid,(w.online?"已连接":"等待连接")+(w.port?" · UDP "+w.port+(w.online?" · 最近输入 "+w.value:""):" · 未监听")]);
    }
    renderConnections(all,boards,link,instruments);
    for(const p of all){
      const {id,model:{io}}=p;
      if(io==="switch"){
        const closed=!!(stageLevels.get(id)??p.params.closed);ioShow(p,closed?"已闭合":"常态",closed);
      }else if(io==="relay"){
        const channels=p.relayContacts||[];
        const active=channels.flatMap((on,i)=>on?[i+1]:[]);
        const text=active.length?"吸合 "+active.join("、"):"常闭端接通";
        showPart(p,text,!!active.length);
        instruments.push([p.label,text]);
      }else if(io==="load"){
        const [[pos],[neg]]=p.model.contacts;
        const voltage=railVoltage(link,powerSources(),id,pos,neg);
        p.stageOutputs=[Math.sign(voltage)*100];
        const state=voltage?(voltage<0?"反向通电":"已通电")+" · "+Math.abs(voltage)+" V":"未通电";
        showPart(p,state,!!voltage);p.indicator.dataset.on=String(!!voltage);
        instruments.push([p.label,state]);
      }else if(io==="dht"){
        const ok=boards.some(([board])=>link(id,"VDD",board,"3V3")&&link(id,"GND",board,"GND-R")&&
          [...parts.get(board).model.contacts].some(([pin])=>/^D\d+$/.test(pin)&&link(board,pin,id,"DATA")));
        ioShow(p,ok?p.params.temp+" °C · "+p.params.rh+"%":"等待单总线",ok);
      }else if(io==="bluetooth"){
        const matches=boards.flatMap(([board,c])=>[...c.io.ports.values()].filter(port=>port.baud===9600&&
          matchesUart(p,board,port,link,true)&&matchesUart(p,board,port,link,false)));
        const issue=!ioPower(p,link)?"检查供电":matches.length!==1?"检查 TX/RX 交叉、共地与 9600 波特率":"";
        if(issue)p.bt=null;
        else if(p.bt?.port!==matches[0])p.bt={port:matches[0],online:false,value:0,reply:""};
        const state=issue||(p.bt.online?"已连接 · 收到 "+p.bt.value+(p.bt.reply?" · 应答 "+p.bt.reply:""):"等待连接");
        ioShow(p,state,!!p.bt?.online);
        instruments.push([p.label,state]);
      }else if(io==="gps"||io==="radio"){
        const gps=io==="gps";
        const ports=boards.flatMap(([board,c])=>[...c.io.ports.values()].map(port=>({port,board})));
        const connected=ports.filter(({board,port})=>serialMatch(p,board,port,link,true)||(!gps&&serialMatch(p,board,port,link,false)));
        const online=connected.filter(({port})=>port.baud===9600);
        let issue=!ioPower(p,link)?"检查供电":!gps&&!radioReady(p,link)?(p.model.key==="hc12"?"SET 需拉高或悬空":"M0、M1 需接地"):!ports.length?"等待串口程序":
          !connected.length?"检查串口接线":!online.length?"波特率需 9600":"";
        if(issue){
          ioShow(p,issue,false,issue+(issue==="检查串口接线"?(gps?" · TX 接主控 RX，GND 共地":" · TXD 接 RX，RXD 接 TX，GND 共地"):""));
          if(!gps)p.received=p.sent=null;
          continue;
        }
        if(gps){
          const {fix,lat,lon,sats,alt}=p.params;
          const text=fix?lat.toFixed(4)+", "+lon.toFixed(4):"未定位";
          ioShow(p,fix?sats+" 星 · "+text:"未定位",fix,fix?"NMEA · "+sats+" 颗卫星 · 海拔 "+alt+" m":"失锁 · 定位标志 V");
          instruments.push([p.label,text]);
        }else{
          const peers=radioPeers(p,link);
          const channel="CH "+p.params.channel;
          const incoming=p.received;
          const hasRx=online.some(({port,board})=>serialMatch(p,board,port,link,true));
          const hasTx=online.some(({port,board})=>serialMatch(p,board,port,link,false));
          if(!peers.length||!hasRx||!peers.some(x=>x.id===incoming?.from))p.received=null;
          if(!hasTx||!peers.length)p.sent=null;
          const badge=!peers.length?"无同频道模块":p.received?"接收 "+p.received.count:p.sent?"发送 "+p.sent.count:"等待数据";
          ioShow(p,channel+" · "+(p.received?"收到 "+p.received.message.slice(0,18):badge),!!(p.sent||p.received),!peers.length?"请检查对端供电、模式和频道":
            p.received?badge+" · "+p.received.message:badge+" · "+(hasTx?"TX → RXD":"TXD → RX"));
          instruments.push([p.label,p.received?.message||badge]);
        }
      }else if(io==="digits"||io==="matrix"){
        const state=boards.map(([board,c])=>{
          const s=c.io.screens.get(id);return s&&displayDevice(board,s,link)===p?s:null;
        }).find(Boolean);
        const active=!!state?.enabled;
        p.face.style.setProperty("--brightness",active ? .25+.75*state.intensity/(io==="digits"?7:15) : 0);
        let text="";
        if(io==="digits"){
          text=active?state.digits.slice(0,2)+(state.colon?":":"")+state.digits.slice(2):"";
          if(p.model.layout==="mapped")drawPhotoDigits(p.face,text);
          else p.face.textContent=text;
        }else{
          [...p.face.children].forEach((dot,i)=>{dot.classList.toggle("lit",active&&!!(state.rows[i>>3]&(128>>(i%8))));});
          text=p.face.querySelectorAll(".lit").length+" 点亮起";
        }
        p.stageText=!state?undefined:!active?"":io==="digits"?text:
          Array.from({length:8},(_,i)=>Array.from({length:8},(_,j)=>state.rows[i]&(128>>j)?"●":"·").join("")).join("\n");
        const message=active?text:!ioPower(p,link)?"检查供电":!state?"等待显示数据":"已关闭";
        p.face.setAttribute("aria-label",message);
        showPart(p,message,active);
        if(active)instruments.push([p.label,text]);
      }
    }
    for(const p of addrParts){
      const {id,model:{io}}=p,addr=ioAddress(p),name=ioHex(addr);
      const connected=boards.filter(([board,c])=>busMatch(p,board,c,link));
      const conflict=connected.some(([board,c])=>!i2cDevice(board,c,addr,link));
      const chip=connected.map(([,c])=>c.io.chips.get(id)).find(ch=>ch?.addr===addr);
      const issue=!ioPower(p,link)?"检查逻辑供电":!connected.length?"等待 I²C":conflict?"地址冲突":!chip?"等待寻址":"";
      if(io==="i2c"){
        const text=issue||p.model.params.filter(([key])=>key!=="address").map(([key,label])=>p.params[key]+" "+label.split(" ")[1]).join(" · ");
        ioShow(p,name+" · "+text,!issue);if(!issue)instruments.push([p.label,text]);continue;
      }
      const oe=logicAt(p,"OE-L","GND-L",link);
      const disabled=issue||(oe?"OE 高电平":chip.regs[0]&16?"休眠":"");
      const supply=railVoltage(link,powerSources(),id,"V+-P","GND-P");
      const channels=[];
      for(let i=0;i<16;i++){
        const ticks=!disabled&&chip.pwm.get(i);
        const pin="PWM"+i;
        pins.get(portKey(id,pin))?.control.classList.toggle("pwm-active",!!ticks);
        if(!ticks)continue;
        channels.push(i);
        const us=ticks*1e6/(4096*chip.freq);
        pulses.push({id,pin,gnd:"GND-L",us,hz:chip.freq});
      }
      const msg=disabled||(!supply?"检查舵机 V+":Math.round(chip.freq)+" Hz · "+channels.length+" 路输出");
      ioShow(p,name+" · "+msg,!disabled&&!!supply,disabled||"V+ "+supply+" V · "+(channels.length?"PWM "+channels.join(" / "):"等待 PWM"));
      if(!disabled)instruments.push([p.label,msg]);
    }
    return pulses;
  }
  function relayGraph(link,join){
    for(const p of parts.values()){
      if(p.model.io!=="relay")continue;
      const {id}=p;
      const volts=voltageAt(p,link);
      const count=p.model.contacts.filter(([name])=>/^IN\d+$/.test(name)).length;
      p.relayContacts=Array.from({length:count},(_,i)=>volts>=4.5&&volts<=5.5&&logicAt(p,"IN"+(i+1),"GND",link)===1);
      p.relayContacts.forEach((on,i)=>join(portKey(id,"COM"+(i+1)),portKey(id,(on?"NO":"NC")+(i+1))));
    }
  }


  // UART endpoints, NFC tag, and standard CAN frames stay inside this canvas.
  function uartPins(p){
    if(p.model.io==="modem"||p.model.io==="bluetooth"||p.model.key==="ttl485")return ["RX","TX"];
    return ["DI","RO"];
  }
  function matchesUart(p,board,port,link,output){
    const [di,ro]=uartPins(p),pad=output?di:ro,pin=output?port.tx:port.rx;
    return pin&&link(board,pin,p.id,pad)&&link(board,"GND-R",p.id,"GND")&&
      !["GND","VCC",output?ro:di].some(other=>link(p.id,pad,p.id,other));
  }
  function rsEnabled(p,output,link){
    if(!ioPower(p,link))return false;
    if(p.model.key==="ttl485")return true;
    const de=logicAt(p,"DE","GND",link);
    return output?de===1:de===0&&logicAt(p,"RE","GND",link)===0;
  }
  function pairConnected(a,b,h,l,link){
    return a!==b&&link(a.id,h,b.id,h)&&link(a.id,l,b.id,l)&&link(a.id,"GND",b.id,"GND")&&!link(a.id,h,a.id,l);
  }
  function modemAnswer(cmd,{sim,network,csq}){
    const online=sim&&network&&csq>0;
    const answer={
      "AT":"","ATE0":"","ATI":"SIMULATED LTE MODEM",
      "AT+CSQ":"+CSQ: "+(network?csq:99)+",99",
      "AT+CPIN?":sim?"+CPIN: READY":"+CME ERROR: SIM not inserted",
      "AT+CEREG?":"+CEREG: 0,"+(online?1:0),
      "AT+CREG?":"+CREG: 0,"+(online?1:0),
      "AT+CGATT?":"+CGATT: "+Number(online)
    };
    if(!Object.hasOwn(answer,cmd))return "ERROR";
    const text=answer[cmd];return text.includes("ERROR")?text:text?text+"\r\nOK":"OK";
  }
  function deliverSerial(board,port,bytes,link){
    const push=(dest,data)=>{dest.buffer.push(...data);dest.buffer=dest.buffer.slice(-2048);};
    for(const p of parts.values()){
      const kind=p.model.io;
      if(kind==="bluetooth"&&p.bt?.port===port&&p.bt.online&&ioPower(p,link)&&matchesUart(p,board,port,link,true)){
        p.bt.reply=new TextDecoder().decode(bytes).trim().slice(0,48);continue;
      }
      if(!["modem","rs485"].includes(kind)||!matchesUart(p,board,port,link,true)||!ioPower(p,link))continue;
      const message=new TextDecoder().decode(bytes);
      if(kind==="modem"){
        if(port.baud!==115200||logicAt(p,"RST","GND",link)===0)continue;
        const commands=((p.pending||"")+message).slice(-512).split(/[\r\n]+/);
        p.pending=commands.pop();
        for(const cmd of commands.filter(Boolean)){
          const answer=modemAnswer(cmd.trim().toUpperCase(),p.params);
          p.packet={board,text:answer.split("\r")[0]};
          if(matchesUart(p,board,port,link,false))push(port,new TextEncoder().encode(answer+"\r\n"));
        }
        continue;
      }
      if(!rsEnabled(p,true,link))continue;
      p.packet={board,tx:true,text:message.trim()};
      for(const peer of parts.values()){
        if(peer.model.io!=="rs485"||!rsEnabled(peer,false,link)||!pairConnected(p,peer,"A","B",link))continue;
        for(const [id,c] of ioActiveBoards())for(const dest of c.io.ports.values()){
          if(dest.baud!==port.baud||!matchesUart(peer,id,dest,link,false))continue;
          push(dest,bytes);peer.packet={board:id,from:p.id,text:message.trim()};
        }
      }
    }
  }
  function canChip(board,s,link){
    const candidates=[...parts.values()].filter(p=>p.model.io==="can"&&ioPower(p,link)&&
      [["GND","GND-R"],["CS",s.cs],["SCK","D18"],["MOSI","D23"],["MISO","D19"]].every(([a,b])=>link(p.id,a,board,b))&&
      ["SCK","MOSI","MISO","GND","VCC"].every(pad=>!link(p.id,"CS",p.id,pad)));
    return candidates.length===1?candidates[0]:null;
  }
  function checkBuffer(buf,len){
    if(!(buf instanceof Uint8Array)||buf.length<len)throw new Error("字节缓冲区至少需要 "+len+" 字节");
  }
  function saveNumber(ref,n){
    if(typeof ref?.save!=="function")throw new Error("输出长度或帧 ID 需要传入 &变量名");
    ref.save(n);
  }
  function canCall(board,io,s,method,[a,b,c,d],link){
    const p=canChip(board,s,link);
    if(!p)return method==="checkReceive"?4:1;
    if(method==="begin"){
      if(![125,250,500,1000].includes(b)||![8,16].includes(c))throw new Error("请检查 MCP2515 比特率和晶振");
      Object.assign(s,{rate:b,queue:[],normal:false});io.can.set(p.id,s);io.changed=true;return 0;
    }
    if(!s.rate||io.can.get(p.id)!==s)return 1;
    if(method==="setMode"){s.normal=a===0;io.changed=true;return Number(!s.normal);}
    if(!s.normal)return 1;
    if(method==="checkReceive")return s.queue.length?3:4;
    if(method==="readMsgBuf"){
      if(!s.queue.length)return 4;
      const packet=s.queue.shift();checkBuffer(c,packet.bytes.length);
      saveNumber(a,packet.id);saveNumber(b,packet.bytes.length);c.set(packet.bytes);return 0;
    }
    if(!Number.isInteger(a)||a<0||a>2047||b!==0||!Number.isInteger(c)||c<0||c>8)throw new Error("CAN 仅支持 11 位标准 ID 和 0–8 个数据字节");
    checkBuffer(d,c);
    let count=0;
    if(io.trial)return 1;
    const packet={id:a,bytes:d.slice(0,c)};
    for(const [id,receiver] of ioActiveBoards())for(const [peerId,state] of receiver.io.can){
      const peer=parts.get(peerId);
      if(!peer||state.rate!==s.rate||!state.normal||canChip(id,state,link)!==peer||!pairConnected(p,peer,"CANH","CANL",link))continue;
      state.queue.push(packet);if(state.queue.length>16)state.queue.shift();
      state.last="接收 "+ioHex(a)+" · "+c+" B";count++;receiver.io.changed=true;
    }
    s.last=count?"发送 "+ioHex(a)+" · "+c+" B":"无应答，检查总线与速率";io.changed=true;return count?0:1;
  }
  function nfcCall(board,io,state,p,method,[type,buf,len],link){
    if(!link(board,state.irq,p.id,"IRQ")||!link(board,state.rst,p.id,"RST"))return 0;
    if(method==="begin"){io.changed=true;state.deviceId=p.id;return 1;}
    if(state.deviceId!==p.id)return 0;
    if(method==="getFirmwareVersion")return 0x32010607;
    if(method==="SAMConfig"){state.enabled=true;return 1;}
    if(!state.enabled||type!==0||!p.params.present)return 0;
    const uid=[4,0x51,0x20,p.params.tag];
    checkBuffer(buf,4);saveNumber(len,4);buf.set(uid);
    const text=uid.map(n=>ioHex(n).slice(2)).join(" ");
    if(p.packet?.text!==text)io.changed=true;
    p.packet={board,text};return 1;
  }
  function renderConnections(all,boards,link,instruments){
    for(const p of all){
      const kind=p.model.io;
      if(!["rs485","nfc","modem","can"].includes(kind))continue;
      const ready=ioPower(p,link);
      let text=ready?"等待程序":"检查供电",live=false,detail="";
      if(!ready||!boards.some(([id])=>p.packet?.board===id))p.packet=null;
      if(ready&&boards.length){
        if(kind==="nfc"){
          const ok=boards.some(([board,c])=>i2cDevice(board,c,36,link)===p&&c.io.chips.has(p.id)&&
            [...c.drivers.keys()].some(name=>{const s=c.io.states.get(name);return s?.type==="Adafruit_PN532"&&s.enabled&&link(p.id,"IRQ",board,s.irq)&&link(p.id,"RST",board,s.rst);}));
          if(!ok||!p.params.present)p.packet=null;
          text=!ok?"检查 I²C、IRQ、RST":!p.params.present?"未检测到卡":p.packet?"UID "+p.packet.text:"等待读卡";
          live=!!p.packet;
        }else if(kind==="can"){
          const s=boards.map(([id,c])=>{const state=c.io.can.get(p.id);return state&&canChip(id,state,link)===p?state:null;}).find(Boolean);
          const peer=s?.normal&&boards.some(([board,c])=>[...c.io.can.values()].some(dev=>{
            if(!dev.normal||dev.rate!==s.rate||dev===s)return false;
            const other=canChip(board,dev,link);
            return other&&pairConnected(p,other,"CANH","CANL",link);
          }));
          text=!s?"检查 SPI 与 CS":!s.normal?"等待正常模式":!peer?"检查总线与速率":s.last||s.rate+" kbps";
          live=!!peer&&!text.includes("无应答");
        }else{
          const ports=boards.flatMap(([id,c])=>[...c.io.ports.values()].map(port=>({id,port})));
          const has=(output,baud)=>ports.some(({id,port})=>(!baud||port.baud===baud)&&matchesUart(p,id,port,link,output));
          if(kind==="modem"){
            const ok=has(true,115200)&&has(false,115200)&&logicAt(p,"RST","GND",link)!==0;
            text=!ok?"检查串口 115200 / RST":!p.params.sim?"未插入 SIM":p.params.network&&p.params.csq>0?"模拟 4G · 已注册":"模拟 4G · 无服务";
            live=ok&&p.params.sim&&p.params.network&&p.params.csq>0;
            detail=ok&&p.packet?"模拟应答 · "+p.packet.text:"";
          }else{
            const tx=rsEnabled(p,true,link)&&has(true),rx=rsEnabled(p,false,link)&&has(false);
            const peer=all.find(q=>q.model.io===kind&&pairConnected(q,p,"A","B",link)&&((tx&&rsEnabled(q,false,link))||(rx&&rsEnabled(q,true,link))));
            if(!peer)p.packet=null;
            text=!tx&&!rx?"检查方向和串口":!peer?"检查 A/B 与对端":!p.packet?"等待串口数据":(p.packet.tx?"发送 ":"接收 ")+p.packet.text.slice(0,18);
            live=!!p.packet;
          }
        }
      }
      ioShow(p,text,live,detail);instruments.push([p.label,detail||text]);
    }
  }
