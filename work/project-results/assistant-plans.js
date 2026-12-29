  // Plans use the same model keys and numbered device slots as the workbench.
  let assistantPlan=null;
  const assistantDemoPatterns=[
    ["wifi",/Wi.?Fi.*(?:调光|灯|亮度)|无线调光/i],["ble",/蓝牙.*舵机|HM.?10|BLE.*舵机/i],
    ["stepper",/步进电机|NEMA.?17|A4988/i],["hc12",/HC.?12/i],["zigbee",/zigbee/i],
    ["gps",/NEO.?6M|GPS|卫星定位/i],["lora",/E32.?433|LoRa(?!WAN)/i],["pca9685",/PCA9685|双舵机/i],
    ["tm1637",/TM1637/i],["max7219",/MAX7219/i],["bme280",/BME280/i],
    ["relay",/水位.*(?:水泵|抽水)|水泵.*水位|继电器.*水泵|水泵.*继电器/],
    ["sim7600",/SIM7600|4G模块/i],["mcp2515",/MCP2515|CAN总线/i],["rs485",/RS.?485|MAX3485/i],
    ["pn532",/PN532|NFC/i],["mq2",/MQ.?2\b|烟雾/i],["ky040",/KY.?040|旋转编码器/i]
  ];
  const planInputs=[["soil",/土壤|泥土/],["water",/水位/],["pot10k",/电位器|旋钮/],["ldr",/光敏|光照|光控/],
    ["button6",/按键|按钮/],["pir",/人体|感应灯|PIR\b/i],["line-sensor",/红外反射/],["humidity",/空气湿度/],
    ["dht11",/DHT11|温度/i],["wifi",/wi.?fi/i],["ble",/蓝牙|BLE\b/i]];
  const planOutputs=[["servo",/舵机|SG90/i],["white-led",/白光|白灯/],["ps1240",/蜂鸣|声音报警/],
    ["redled",/\bled\b|亮灯|闪烁|闪灯|指示灯|感应灯|光控灯|台灯|夜灯|开灯|关灯|点灯/i],
    ["tt",/直流电机|减速电机/],["oled",/OLED|显示屏|屏幕/i],["serial",/串口/]];
  function planDevices(plan) {
    const counts=new Map();
    for(const [key] of plan.devices)counts.set(key,(counts.get(key)||0)+1);
    return [...counts].map(([key,qty])=>({key,qty}));
  }
  function planOnCanvas(plan){
    const available=[...parts.values()].sort((a,b)=>Number(b.id===target.value)-Number(a.id===target.value));
    const used=new Set(),slots=new Map();
    for(const [key,,,slot=key] of plan.devices){
      const actual=available.find(p=>!used.has(p.id)&&p.model.key===key);
      if(actual)used.add(actual.id);
      slots.set(slot,actual);
    }
    return slots;
  }
  function planFits(plan){
    return plan.devices.length>0&&[...planOnCanvas(plan).values()].every(Boolean);
  }
  function irrigationPlan(percent=40){
    const p=peripheralExamples.relay();
    const swap=k=>k==="water"?"soil":k;
    const pad={"+":"VCC","-":"GND",S:"AOUT"};
    const {raw,operator}=soilThreshold(percent);
    return {...p,name:"自动浇水",example:null,irrigation:true,percent,
      intro:"土壤湿度低于 "+percent+"% 时，ESP32 通过继电器打开水泵，湿度恢复后停泵。",
      devices:p.devices.map(([k,...rest])=>[swap(k),...rest]),
      wires:p.wires.map(([a,x,b,y])=>[a,x,swap(b),b==="water"?pad[y]:y]),
      source:p.source.replace("level < 2048","level "+operator+" "+raw)};
  }
  function planWeather(type="dht11"){
    if(type==="dht11")return {...presets.weather,intro:"ESP32 读取 DHT11 的温湿度，每两秒在 OLED 上刷新一次。"};
    const name=type==="dht22"?"DHT22":"DHT21";
    const p=createCircuit("dht11","oled");
    const change=k=>k==="dht11"?type:k;
    return {...p,name:name+" 温湿度显示",intro:"用 "+name+" 采集温度和湿度，在 OLED 上显示两项读数。",
      devices:p.devices.map(([k,...rest])=>[change(k),...rest]),
      wires:p.wires.map(([a,x,b,y])=>[change(a),x,change(b),y]),
      source:p.source.replace("DHT11",name).replace('screen.println("Value");','screen.print("C: ");').replace("screen.display();","screen.print(\"RH: \");\n  screen.println(sensor.readHumidity());\n  screen.display();")};
  }
  function planSignal(key,output){
    const [name,ao,digital,vcc,ground,volts]=models.get(key).signal;
    const p=createCircuit("water",output);
    const pin=ao?"D34":"D27",signal=ao||digital;
    if(!signal||!vcc||!ground)return null;
    const pads={"+":vcc,"-":ground,S:signal};
    const remap={S:pin,"+":volts===5?"VIN":"3V3","-":"GND-L"};
    return {...p,name:name+" · "+outputs[output][0],intro:"采集"+name+"的"+(ao?"模拟量":"数字量")+"，通过"+outputs[output][0]+"查看读数。"+(volts===5?"实物的 5 V 信号须先降至安全电平。":""),
      devices:p.devices.map(([k,...rest])=>[k==="water"?key:k,...rest]),
      wires:p.wires.map(([a,x,b,y])=>b==="water"?[a,remap[y],key,pads[y]]:[a,x,b,y]),
      source:p.source.replace("// 水位传感器","// "+name).replace("analogRead(34)",ao?"analogRead(34)":"digitalRead(27)").replace("4095",ao?"4095":"1")};
  }
  function planFromQuestion(question){
    if(/灌溉|浇花|浇水|盆栽|土壤.*(?:泵|浇)/.test(question))return irrigationPlan();
    if(/机械臂/.test(question)&&!/六轴|六自由度|6轴|6自由度/.test(question)){
      const p=peripheralExamples.pca9685();
      return {...p,name:"双舵机机械臂",intro:"用旋钮控制两个关节反向转动。骨架可以摆放，仿真显示两只舵机的角度。",devices:[...p.devices,["arm",0,0]]};
    }
    if(/避障.*车|小车.*避障/.test(question))return {...presets.car,name:"避障小车",source:null,wires:[],
      intro:"用超声波测距，主控根据距离控制电机。实物的 ECHO 需要降到 3.3 V。",devices:[...presets.car.devices.filter(([k])=>!["ir-remote","ir-receiver","line-sensor"].includes(k)),["sonar",0,0],["logicshift",0,0]]};
    if(/小车|巡线车|寻迹车/.test(question))return {...presets.car,intro:"用红外遥控器控制两侧电机，巡线传感器检测到黑线时停止前进。"};
    if(/信号实验|声音实验|音频实验/.test(question))return presets.signals;
    const demo=assistantDemoPatterns.find(([,pattern])=>pattern.test(question))?.[0];
    if(demo)return peripheralExamples[demo]();
    if(/气象站|天气站|温湿度|DHT(?:11|21|22).*(?:显示|oled)|oled.*dht/i.test(question)){
      return planWeather(/DHT22/i.test(question)?"dht22":/DHT21|AM2301/i.test(question)?"am2301":"dht11");
    }
    const input=planInputs.find(([,re])=>re.test(question))?.[0],output=planOutputs.find(([,re])=>re.test(question))?.[0];
    if(!input&&output==="oled")return presets.oled;
    if(input||output&&output!=="serial")return createCircuit(input||"clock",output||"serial");
    return null;
  }
  function planFromCanvas(){
    const keys=new Set([...parts.values()].map(p=>p.model.key));
    const has=k=>keys.has(k);
    const preset=presets[projectType];
    if(preset.devices.length&&(!target.value||preset.devices.some(([k])=>k===parts.get(target.value)?.model.key)))return preset;
    if(!has("esp")||parts.get(target.value)?.model.key!=="esp")return null;
    if(has("soil")&&(has("pump")||has("relay1")))return irrigationPlan();
    if(has("tb6612")||has("car-chassis"))return presets.car;
    const dht=["dht11","dht22","am2301"].find(has);
    if(dht&&has("oled"))return planWeather(dht);
    const demo=[["a4988","stepper"],["nema17","stepper"],["pca9685","pca9685"],["pump","relay"],["relay1","relay"],
      ["hm10","ble"],["max3485","rs485"],["gps"],["bme280"],["tm1637"],["max7219"],["sim7600"],["mcp2515"],["pn532"],["ky040"],["lora"],["hc12"],["zigbee"]].find(([k])=>has(k));
    if(demo)return peripheralExamples[demo[1]||demo[0]]();
    const output=Object.keys(outputs).find(has)||"serial";
    const input=Object.keys(inputs).find(has);
    if(input)return createCircuit(input,output);
    const signal=[...parts.values()].find(p=>p.model.signal);
    if(signal)return planSignal(signal.model.key,output);
    if(output==="oled")return presets.oled;
    return output!=="serial"?createCircuit("clock",output):null;
  }

  // Only substitute pin arguments at supported call sites, never every matching number in a sketch.
  function followCanvasPins(plan) {
    const slots=planOnCanvas(plan),board=slots.get("esp");
    if(!board||!plan.source||(!plan.input&&!plan.irrigation&&plan.example!=="stepper"&&plan.name!==presets.oled.name&&plan.name!==presets.weather.name))return plan;
    const linked=circuitGraph(),changes=new Map();
    const lines=plan.wires.map(([a,x,b,y])=>{
      const other=slots.get(b);
      if(a!=="esp"||!other||!/^D\d+$/.test(x))return [a,x,b,y];
      const candidates=board.model.contacts.map(c=>c[0]).filter(id=>/^D\d+$/.test(id)&&linked(board.id,id,other.id,y));
      const pin=candidates[0];
      if(candidates.length!==1||pin===x||(+pin.slice(1)>=34&&x!=="D34")||(x==="D34"&&!/^D3[2345]$/.test(pin)))return [a,x,b,y];
      changes.set(x.slice(1),pin.slice(1));
      return [a,pin,b,y];
    });
    if(!changes.size)return plan;
    const source=plan.source.replace(/(\b(?:pinMode|analogRead|digitalRead|digitalWrite|analogWrite|tone|noTone|attach|sensor)\s*\()(\d+)/g,(_,prefix,n)=>prefix+(changes.get(n)||n))
      .replace(/Wire\.begin\((\d+),\s*(\d+)\)/g,(_,a,b)=>"Wire.begin("+(changes.get(a)||a)+", "+(changes.get(b)||b)+")")
      .replace(/(const int (?:STEP|DIR)_PIN = )(\d+)/g,(_,prefix,n)=>prefix+(changes.get(n)||n));
    const corrected=plan.name!==presets.weather.name?source:source.replace(/(#define\s+(?:I2C_SDA_PIN|I2C_SCL_PIN|DHT_PIN)\s+)(\d+)(?:[ \t]*\/\/[ \t]*D\d+)?/g,(_,prefix,n)=>prefix+(changes.get(n)||n))
      .replace(/(SDA->D|SCL->D|DATA->GPIO)(\d+)/g,(_,prefix,n)=>prefix+(changes.get(n)||n));
    return {...plan,source:corrected,wires:lines};
  }
  function planWiring(plan) {
    const slots=planOnCanvas(plan),linked=circuitGraph();
    return plan.wires.map(([a,x,b,y])=>{
      const left=slots.get(a),right=slots.get(b);
      const name=(s,p)=>{
        const row=plan.devices.find(([k,,,slot=k])=>slot===s);
        const key=row[0],model=models.get(key);
        const peers=plan.devices.filter(([k])=>k===key);
        const title=slots.get(s)?.label||model.name+(peers.length>1?" "+(peers.indexOf(row)+1):"");
        return title+" "+assistantPin(key,p);
      };
      return {text:name(a,x)+" → "+name(b,y),state:!left||!right?"缺件":linked(left.id,x,right.id,y)?"已接":"待接"};
    });
  }


  function describeEnvironment(context,plan){
    if(!context)return plan?.name===presets.signals.name?"使用右侧信号发生器，无需烧录。":"先添加并选择主控。ESP32 30 针开发板可选 Arduino IDE。";
    const env=environments[context.environment];
    const live=(context.model==="esp"||!!parts.get(target.value)?.model.electrical?.cpu)&&["arduino","platformio"].includes(context.environment);
    return context.board+" · "+env.name+" · "+context.file+"\n"+(live?"网页免装库，按已支持的器件和接口仿真。实机请按清单安装并编译。":"此环境可编辑和下载源文件。编译烧录请使用 "+env.build+"。");
  }

  function currentPartsList(){
    const counts=new Map();
    for(const {model} of parts.values())counts.set(model.key,(counts.get(model.key)||0)+1);
    return [...counts].map(([key,qty])=>({key,qty}));
  }
  function canvasSummary(){
    return {text:parts.size?"画布上有 "+parts.size+" 个器件、"+wires.length+" 条导线。":"画布还是空的。告诉我想做什么项目，我可以先列出器件。",
      inventory:currentPartsList(),snapshot:true,connections:wires.map(([a,b])=>compactLabel(a)+" → "+compactLabel(b))};
  }
  function assistantIntent(q){
    const inventory=/需要.{0,10}(器件|元件|模块|材料|零件|配件|什么|哪些|硬件|原件|东西|设备)|(?:要用|用到|要买|要|有什么|列出).{0,4}(?:哪些|什么|器件|元件|模块)|还缺|清单|选型|准备什么|材料表|物料|配件|配齐/.test(q);
    const code=/代码|程序|固件|sketch|编程|填入|填进|写入|烧录文件/i.test(q)&&!/(?:不要|先不|不用|别|无需)(?:生成|给|写|输出)?(?:代码|程序|固件)/.test(q);
    const wiring=/怎么接|如何接|怎么连|接线|接到|接哪|引脚|连线|接法|接好|布线|供电|如何连|补线|漏线|漏接|没接|未接|没连|未连|还差.*线|接上|配线|接一下|连起来|接起来|一键连接/.test(q);
    const env=/开发环境|环境|烧录软件|烧录工具|用什么.{0,5}烧录|选什么.{0,5}IDE/i.test(q);
    const current=/当前|画布|这个项目|这套|这个示例|我现在|已添加|已加入|现有|刚才|上面/.test(q);
    const inspect=/(?:画布|现在|当前|已经|已添加|已加入|现有).*(?:有哪些|有什么|加了|放了|已有|哪些器件|哪些元件)|(?:列出|读取|查看).*(?:画布|已有|已添加)|画布器件/.test(q)&&!/(需要|缺|怎么|如何|程序|代码|接线|推荐)/.test(q);
    const check=/检查|核对|接对|接错|少接|缺线|接好|漏接|漏线|未接|没接|未连|没连/.test(q);
    return {inventory,code,wiring,env,current,inspect,check};
  }
  // Only simple requests use the local renderer. Conditions, animations and
  // requests about other modules still go to the general assistant.
  function oledFaceReply(question,context){
    const normalized=question.toLowerCase().replace(/[\s，。！!、,：:~～]/g,"");
    const face=normalized.match(/微笑表情|微笑的?脸|笑脸|笑容|哭脸|平静脸|🙂|😊|😃|☹️?/u)?.[0];
    if(!face)return;
    const remaining=normalized.replace(face,"").replace(/ssd1306|oled|显示屏|屏幕|显示器|小屏|液晶屏|esp32|arduino|创作工作台|工作台|小芯|代码|程序|画布|表情|出现|显示|绘制|生成|添加|改成|变成|换成|直接|填入|写入|烧录|输出|看到|看见|让|帮|请|希望|需要|一个|一张|这块|当前|上面|[我想要给在能把的到上有个张画出写做放加来一下吧点]/g,"");
    if(remaining)return;
    const expression=/哭|☹/.test(face)?"哭脸":face==="平静脸"?face:"笑脸";
    if(!context||context.model!=="esp"||!["arduino","platformio"].includes(context.environment))return;
    const screens=[...parts.values()].filter(p=>p.model.key==="oled");
    if(screens.length!==1)return;
    const board=target.value,screen=screens[0].id,link=circuitGraph();
    const pins=pad=>Array.from({length:34},(_,n)=>n).filter(n=>getGpio(n)&&link(board,getGpio(n),screen,pad));
    const data=pins("SDA"),clock=pins("SCL"),sda=data[0],scl=clock[0];
    if(data.length!==1||clock.length!==1||sda===scl||
        !busMatch(parts.get(screen),board,{sda:getGpio(sda),scl:getGpio(scl)},link)){
      return {text:"找到 OLED，但没有确认两条独立的信号线和供电。请核对 VCC → 3V3、GND → GND，SDA 和 SCL 分别接两个可输出的 GPIO，例如 D21 和 D22。接好后再让我画"+expression+"。"};
    }
    const label="OLED "+expression;
    const original=editor.value.replace(/\r\n?/g,"\n").trim();
    const preset=peripheralExamples.ranging().source.trim().replace("Wire.begin(21, 22);","Wire.begin("+sda+", "+scl+");");
    // Touch only the stock example or a prior face version of it.
    const routine="void drawDistance(int distance) {";
    const render=mood=>preset.slice(0,preset.indexOf(routine))+
      [routine,"  display.clearDisplay();",
        ...faceCommands("display",mood,26).map(s=>"  "+s),
        "  display.setCursor(46, 56);","  display.print(distance);",'  display.print(" mm");',
        "  display.display();","}"].join("\n");
    const keep=preset.includes(routine)&&(original===preset||["笑脸","哭脸","平静脸"].some(m=>original===render(m)));
    const graphic=m=>faceCommands("screen",m).map(line=>"  "+line).join("\n");
    const prior=["笑脸","哭脸","平静脸"].map(graphic).find(block=>original.includes(block)&&original.indexOf(block)===original.lastIndexOf(block));
    const standalone=prior&&original.replace(prior,()=>graphic(expression))
      .replace(/Wire\.begin\(\d+, \d+\);/,"Wire.begin("+sda+", "+scl+");");
    const content=keep?render(expression):standalone||oledFaceExample(sda,scl,expression).source;
    return {preserves:keep||!!prior,text:"已根据当前 OLED 接线（SDA → GPIO"+sda+"，SCL → GPIO"+scl+"）在本机生成"+expression+"程序。"+
      (keep?"保留测距和电机控制，屏幕上方显示"+expression+"，下方显示距离。":prior?"已在独立的显示示例中更新绘图，保留其他代码。":"这是独立的显示示例，填入会替换编辑区程序，可撤销。")+
      "点击「一键填入烧录区」，再点「烧录并运行」。",environment:describeEnvironment(context),code:{label,content}};
  }
  function stepperTarget(question){
    const normalized=question.toLowerCase().replace(/\s+/g,"");
    const speeds=[...normalized.matchAll(/(\d+(?:\.\d+)?)(rad[\/／]s|弧度[\/／每]秒|rpm|转[\/／每]分(?:钟)?)/g)];
    if(speeds.length!==1)return;
    const [speed,amount,unit]=speeds[0];
    const hz=Number(amount)*200/(/rpm|转/.test(unit)?60:2*Math.PI);
    return {normalized,speed,hz};
  }

  // Use actual nets for single-speed requests. Leave compound motion and
  // other boards to the provider, with a full-step reference for comparison.
  function constantStepperReply(question,context){
    if(context?.model!=="esp"||!["arduino","platformio"].includes(context.environment))return;
    const requested=stepperTarget(question);
    if(!requested)return;
    const {normalized,speed,hz}=requested;
    const reverse=/逆时针|反转/.test(normalized);
    if(reverse===/顺时针|正转/.test(normalized))return;
    const rest=normalized.replace(speed,"")
      .replace(/esp32|nema17|a4988|drv8825|arduino(?:ide)?|platformio|c\+\+|步进电机|电机|马达/g,"")
      .replace(/(?:顺|逆)时针|正转|反转|角速度|转速|速度|恒速|匀速|整步|转动|旋转|运转|连续|持续|一直|控制/g,"")
      .replace(/生成|代码|程序|固件|烧录|填入|写入|直接|一键|画布|当前|仿真|运行|使用|需要|这个|一个|一份|[写请帮我想要让给以为是在用按的此并把，。、,！!：:]/g,"");
    if(rest)return;
    const all=[...parts.values()],drivers=all.filter(p=>p.model.stepper);
    if(drivers.length!==1||all.filter(p=>p.model.key==="nema17").length!==1)return;
    const link=circuitGraph(),driver=drivers[0],board=target.value;
    const select=driver.model.key==="a4988"?["MS1","MS2","MS3"]:["M0","M1","M2"];
    if(select.some(pin=>wires.some(pair=>pair.some(p=>p.key===portKey(driver.id,pin)))&&!link(driver.id,pin,board,"GND-R")))return;
    const gpio=pad=>{
      const matches=Array.from({length:34},(_,n)=>n).filter(n=>getGpio(n)&&link(board,getGpio(n),driver.id,pad));
      return matches.length===1?matches[0]:null;
    };
    const step=gpio("STEP"),dir=gpio("DIR");
    if(step===null||dir===null||step===dir)return {text:"请将 STEP 和 DIR 分别接到两个独立的 ESP32 输出引脚，再生成恒速程序。"};
    const period=Math.round(1e6/hz);
    if(hz>10000||hz<0.5)return {text:"这组转速超出当前恒速模板的范围（0.5–10,000 Hz）。请核对转速单位和驱动器参数。"};
    const hi=Math.floor(period/2),lo=period-hi;
    const label="步进电机"+(reverse?"逆时针":"顺时针")+" "+speed;
    const pulse=us=>[
      ...(us>=1000?["  delay("+Math.floor(us/1000)+");"]:[]),
      ...(us%1000?["  delayMicroseconds("+us%1000+");"]:[])
    ];
    const content=[
      "#include <Arduino.h>","// "+label+"，整步 200 步/圈，目标 "+hz.toFixed(2)+" Hz",
      "const int STEP_PIN = "+step+";","const int DIR_PIN = "+dir+";","",
      "void setup() {","  pinMode(STEP_PIN, OUTPUT);","  pinMode(DIR_PIN, OUTPUT);",
      "  digitalWrite(STEP_PIN, LOW);","  digitalWrite(DIR_PIN, "+(reverse?"LOW":"HIGH")+");","  delayMicroseconds(5);","}","",
      "void loop() {","  digitalWrite(STEP_PIN, HIGH);",...pulse(hi),
      "  digitalWrite(STEP_PIN, LOW);",...pulse(lo),"}"
    ].join("\n");
    return {text:label+"。按 1.8° 整步计算，目标 STEP 频率 "+hz.toFixed(2)+" Hz。GPIO"+step+" 高电平 "+hi+" µs、低电平 "+lo+" µs，GPIO"+dir+" 控制方向。实机方向取决于线圈接法，带载启动请从低速加速。",
      environment:describeEnvironment(context),code:{label,content,constantStepper:true}};
  }
  function requestPlan(q,flags){
    const onCanvas=planFromCanvas();
    const explicit=planFromQuestion(q);
    const known=assistantPlan&&(!parts.size||assistantPlan.devices.some(([key])=>key!=="esp"&&[...parts.values()].some(p=>p.model.key===key)));
    let p=explicit||((known||(!onCanvas&&assistantPlan))?assistantPlan:onCanvas);
    if(onCanvas&&flags.current&&!/刚才|上次|上一个/.test(q)&&(!known||!planFits(assistantPlan)&&planFits(onCanvas)))p=onCanvas;
    if(!p)return null;
    if(p.irrigation){
      const percent=q.match(/(\d{1,3})\s*[%％]/);
      p=irrigationPlan(percent&&Number(percent[1])<=100?Number(percent[1]):p.percent);
    }
    if(p.source&&p.name===presets.oled.name){
      const words=q.match(/(?:显示|写上|打印|输出)\s*(?:文字|文本|内容)?[“"「『]([^"”」』\n]{1,80})[”"」』]/);
      if(words)p={...p,source:p.source.replace('"Hello ESP32"',()=>JSON.stringify(words[1]))};
    }
    if(p.source&&p.output==="servo"){
      const angle=q.match(/(\d{1,3})\s*(?:度|°)/);
      if(angle&&+angle[1]<=180)p={...p,source:p.source.replace(/arm\.write\([^\n]+;/,"arm.write("+Number(angle[1])+");")};
    }
    if(p.input==="clock"&&["redled","white-led"].includes(p.output)){
      const interval=q.match(/(\d+(?:\.\d+)?)\s*(毫秒|ms|秒|s)/i);
      if(interval){
        const ms=Math.round(Number(interval[1])*(/^(ms|毫秒)$/i.test(interval[2])?1:1000));
        if(ms>0&&ms<=86400000)p={...p,source:p.source.replace("millis() / 1000","millis() / "+ms).replace("delay(50)","delay("+Math.min(ms,50)+")")};
      }
    }
    return p;
  }
  function localPlanReply(q,flags,plan,context){
    if(!plan)return null;
    const p=followCanvasPins(plan);
    const inventory=planDevices(p);
    const missing=!planFits(p);
    const lines=planWiring(p);
    const outstanding=lines.filter(w=>w.state!=="已接");
    const wiring=flags.wiring||flags.check;
    const result={text:p.intro||("「"+p.name+"」"+(p.input?inputs[p.input][1]+"，通过"+outputs[p.output][0]+"查看变化。":p.note||""))};
    if(flags.inventory||missing||(!flags.code&&!wiring&&!flags.env))result.inventory=inventory;
    if(wiring){
      result.connections=flags.check?outstanding:lines;
      if(!flags.inventory)result.text=!outstanding.length&&lines.length?"「"+p.name+"」已接通，共检查 "+lines.length+" 项。":
        outstanding.length?"「"+p.name+"」有 "+outstanding.length+" 项还没接通。":"请先补充器件型号和期望的运行效果。";
    }
    if(wiring||flags.env||flags.code)result.environment=describeEnvironment(context,p);
    if(flags.code){
      if(!p.source)return {...result,text:"这套方案还没有可直接套用的本地程序。请说明输入条件和输出动作，或使用在线模式生成。"};
      if(!context)return {...result,text:"先把清单中的主控添加到画布，再点击「生成代码」。"};
      if(context.environment==="micropython"&&context.model==="esp"&&p.name===presets.weather.name){
        const pins=weatherPins();
        if(pins?.data!=null&&pins.sda!=null){
          result.code={label:p.name,content:microWeather(pins)};
          result.text="已按接线生成 MicroPython 气象站，显示温湿度并输出串口读数。";
          return result;
        }
      }
      if(context.model!=="esp"||!["arduino","platformio"].includes(context.environment))return {...result,text:"当前选择的语言需要在线生成这套程序，已保留草稿。"};
      let content=p.source;
      if(p.name===presets.car.name){
        const answer=assistantCodeFor(q,"car",context);
        if(!answer.code)return answer;
        content=answer.code.content;
      }
      if(context.environment==="platformio"&&!content.includes("<Arduino.h>"))content="#include <Arduino.h>\n"+content;
      result.code={label:p.name,content,localTemplate:p.name};
      result.text="已生成「"+p.name+"」代码文件。"+(outstanding.length?"运行前还需核对 "+outstanding.length+" 项连接。":"");
      if(!wiring&&outstanding.length)result.connections=outstanding;
    }
    return result;
  }


  function sameMaterials(plan,items){
    if(!plan||plan.remote)return false;
    const entries=planDevices(plan);
    return items.length===entries.length&&entries.every(({key,qty})=>items.some(m=>m.key===key&&m.qty===qty));
  }
  function useVerifiedWiring(plan,context,question){
    if(!plan||plan.remote||!plan.wires?.length||!context||context.model!=="esp")return false;
    if(/换成|改接|改到|不用|新增|再加|替换|增加|不同接法|重选|引脚指定|指定引脚|(?:GPIO|D)\s*\d+/i.test(question))return false;
    const devices=currentPartsList().filter(m=>!models.get(m.key).breadboard||plan.devices.some(([k])=>k===m.key));
    return sameMaterials(plan,devices);
  }
  function fromAssistantInventory(entries,plan,question){
    if(sameMaterials(plan,entries))return plan;
    const inferred=planFromCanvas();
    if(sameMaterials(inferred,entries))return inferred;
    return {remote:true,name:question,devices:entries.flatMap(({key,qty})=>Array.from({length:qty},(_,i)=>[key,0,0,key+"-"+i])),wires:[]};
  }
  function verifiedPinWarning(source,plan){
    if(!plan?.irrigation)return "";
    // Resolve literal pin numbers and common named pin declarations without executing generated code.
    const constants=new Map([...source.matchAll(/(?:#define\s+|\b(?:int|byte|uint8_t|auto)\s+)(\w+)(?:\s*=\s*|\s+)(\d+)\b/g)].map(m=>[m[1],m[2]]));
    for(const [fn,module] of [["analogRead","soil"],["digitalWrite","relay1"]]){
      const expected=plan.wires.find(([a,x,b])=>a==="esp"&&x.startsWith("D")&&b===module)?.[1];
      const arg=source.match(new RegExp(fn+"\\s*\\(\\s*(\\w+)"))?.[1];
      const pin=constants.get(arg)||arg;
      if(expected&&pin&&/^\d+$/.test(pin)&&"D"+pin!==expected)return "请核对引脚，"+fn+" 使用 D"+pin+"，当前接线表为 "+expected+"。";
    }
    return "";
  }

