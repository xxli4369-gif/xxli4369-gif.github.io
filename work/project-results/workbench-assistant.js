  const assistantPanel = find("#studio-assistant");
  const assistantToggle = find("[data-assistant-toggle]");
  const assistantForm = find("[data-assistant-form]");
  const assistantQuestion = find("[data-assistant-question]");
  const assistantMessages = find("[data-assistant-messages]");
  const assistantUndo = find("[data-assistant-undo]");
  const assistantBackups = new Map();
  const assistantHistory = [];
  let assistantProvider = null,wireCoach=null,labTutor=null;
  const routeFormat="请按 context.parts 的每个 ref 逐件核对所有必要端点，区分多个同型号模块。已接线按实际画布，不要改接或重复接。仅把待接的每条线写为 connections 数组中的独立字符串，严格使用 #1.D21 → #2.SDA 格式，ref 和引脚名必须逐字匹配，勿添加说明或序号。不要给 NC、可选脚强制配线。缺驱动、限流、电平转换、电源或资料不足时列在 text 中说明，不虚构器件或引脚。";
  function routeSummary(goal=""){
    if(!wireCoach||!parts.size)return null;
    try{return wireCoach.info(goal)}catch{return null}
  }
  function routeHints(info){
    return [routeFormat,"下列建议尚未接入，仅在与用户目标、已接网络和代码相符时采用。",...(info?.notes||[]),...(info?.lines||[])];
  }
  async function askTerminals(part){
    if(!assistantProvider||part.model.kind!=="pending"||privateSource(part.label))throw Error("无法查询");
    const {key,name}=part.model;
    return assistantProvider({
      question:"请识别指定型号的封装或模块版本，给出供用户对照数据手册的逻辑端子草稿。只在型号、封装唯一并且有把握时，使用 connections 字符串数组，每个元素只放一个唯一引脚名称，重复的电源脚加序号。不要写连接箭头，不要生成程序。text 简述封装与核对依据。版本不明、超出128脚或不确定时，connections 为空，说明需补充哪些资料。不要编造引脚或声称已查阅手册。型号 "+name.slice(0,140),
      context:{parts:[{key,label:name,ref:"#1",pins:[]}],wires:[]}
    })
  }
  async function askRoutes(goal){
    if(!assistantProvider||privateSource(goal))throw Error("请检查连接或移除敏感信息。");
    const payload={question:("只分析当前画布接线，不生成代码。"+routeFormat+"\n项目目标 "+goal).slice(0,1600),
      context:assistantProviderContext(assistantEditorContext()),
      reference:{name:"检查全画布",matched:false,parts:[],connections:[...routeHints(routeSummary(goal)),...(wireCoach?.firmware().lines||[])]}};
    // Older hosted adapters keep up to 56 names per part. Provide extra
    // addresses as bounded, unambiguous references for high pin count boards.
    const extra=[];
    for(const p of payload.context.parts){
      if(p.pins.length<=56)continue;
      let chunk="";
      for(const name of p.pins.slice(56)){
        const item=p.ref+"."+name;
        if(chunk.length+item.length>200){extra.push(chunk);chunk=""}
        chunk+=(chunk?", ":"")+item
      }
      if(chunk)extra.push(chunk)
    }
    if(extra.length)payload.reference.connections.splice(1,0,"补充的有效端点名称，由引脚表提供",...extra.slice(0,60));
    if(new TextEncoder().encode(JSON.stringify(payload)).length>384*1024)throw Error("请拆分子电路。");
    return assistantProvider(payload)
  }
  let lastAssistantCode = null;
  let lastAssistantProject = null;
  let lastAssistantPart = null;

  const partGuides = [
    ["water",/水位传感器|水位检测/,"电阻式水位传感器的 +、−、S 在水位示例中分别接 ESP32 的 3V3、GND 和 D34。运行后移动水位滑块，analogRead(34) 返回 0 至 4095。"],
    ["soil",/电容式土壤|土壤湿度/,"电容式土壤湿度示例用 3V3 和 GND 供电，AOUT 接 D34。湿度增加时 ADC 读数下降。实际探头需单独标定。"],
    ["nema17",/nema\s*17|a4988|步进电机/i,"打开添加器件，搜 NEMA 17，点击「试运行步进电机」。示例用 A4988 驱动，STEP 和 DIR 分别接 D18 和 D19，整步时每步 1.8°。"],
    ["ky040",/ky.?040|旋转编码器/i,"仿真中 + 接 3V3，GND 共地，CLK、DT、SW 分别接数字输入引脚。右侧方向按钮可逐相改变输出，SW 模拟按下。"],
    ["mq2",/mq.?2\b|烟雾传感器/i,"MQ-2 仿真使用 5 V 电源，AO 提供相对浓度，DO 以滑块的 50% 为阈值。真实模块的 5 V 输出不能直接接 ESP32 的 3.3 V 输入。"],
    ["oled",/\boled\b|ssd1306|有机发光屏/i,"ESP32 30 针示例中，OLED 的 SDA 接 D21，SCL 接 D22，VCC 接 3V3，GND 共地。可检查地址 0x3C 和 0x3D。"],
    ["dht11",/\bdht11\b|温湿度(?:模块|传感器)/i,"DHT11 的 VDD 接 3V3，DATA 接 D4（GPIO4），GND 共地，NC 留空。裸传感器的 DATA 通常需上拉到 3.3 V。"],
    ["tb6612",/\btb6612(?:fng)?\b/i,"VCC 接 3.3 V 逻辑电源，VM 接电机电源，GND 与主控共地。STBY 拉高后，AIN1/AIN2 和 BIN1/BIN2 控制方向，PWMA/PWMB 控制速度。"],
    ["drv8833",/\bdrv8833\b/i,"VM 接符合电机规格的电源，GND 与主控共地。AIN1/AIN2、BIN1/BIN2 控制两路电机，电机分别接 AOUT1/AOUT2 与 BOUT1/BOUT2。"],
    ["l298n",/\bl298n\b/i,"工作台的 L298N 按外接 5 V 逻辑供电模式建模。VM 接电机电源，5V 接逻辑电源，GND 共地。电机接 OUT1/OUT2 或 OUT3/OUT4，ENA/ENB 接使能或 PWM。真实模块先核对板上的稳压跳线。"],
    ["servo",/\bsg90\b|舵机/i,"SG90 的橙色 PWM 信号线可接 ESP32 D18，红线接匹配的 5 V 电源，棕线接 GND。外部电源的 GND 要与主控共地。"],
    ["sonar",/\bhc.?sr04\b|超声波/i,"HC-SR04 的 VCC 接 5 V，GND 与主控共地，TRIG 由主控输出。真实 ESP32 接 ECHO 时要把 5 V 回波降为 3.3 V，再接到输入 GPIO。"],
    ["ir-receiver",/\btsop38238\b|红外接收/i,"小车里 TSOP38238 的 VS 接 3V3，GND 共地，OUT 接 ESP32 D21。运行后点红外遥控器，接收器会显示收到的指令。"],
    ["line-sensor",/\btcrt5000\b|巡线|寻迹/i,"小车里 TCRT5000 的 VCC 接 3V3，GND 共地，DO 接 ESP32 D34。运行后可把表面切到黑线，观察检测结果。"],
    ["mic-max4466",/\bmax4466\b|麦克风/i,"MAX4466 的 VCC 接 3.3 V，GND 共地，OUT 可接主控 ADC。调「模拟声强」可观察输出幅度。"],
    ["generator",/信号发生器|发生器|正弦波|三角波/i,"把发生器 OUT 和 GND 接到不同孔组，从同组孔引出信号。开启输出看波形，开启声音可试听。"],
    ["speaker8",/喇叭|扬声器/i,"仿真里可以把发生器 OUT 接喇叭 SPK+、GND 接 SPK−，再开启输出和声音。实物中用能驱动该阻抗的功放连接喇叭。"],
    ["breadboard170",/170\s*孔|面包板/i,"同一列的 A–E 五孔互通，F–J 是另一组。跨过中央槽需要跳线。400 孔面包板另外有四条各自独立且连续的电源轨。"],
  ];
  const projectQuestions = [
    ["car",/小车|避障车|寻迹车|巡线车/],
    ["weather",/天气站|气象站|温湿度(?:计|显示|监测)|(?:测量|监测|读取|显示)温湿度|dht11.{0,12}oled|oled.{0,12}dht11/i],
    ["signals",/信号实验|声音实验|音频实验/],
    ["oled",/oled.{0,8}(文字|显示|实验)/i],
  ];
  const codeQuestion = /代码|程序|固件|sketch|编程|填入|填进|写入/i;
  const codeWrite = /(?:填|写|放)(?:入|进|到)|直接(?:填|写进去)|替换.{0,6}(?:编辑器|代码|程序)/;
  const codePreviewOnly = /(?:别|不要|不用|先不|暂不)\s*(?:直接)?(?:填|写|放)|(?:只|先)(?:看|预览)|(?:怎么|如何).{0,6}(?:填|写|替换)|(?:能|可以|会不会).{0,24}(?:填|写).{0,12}(?:吗|么)[？?]?$/;

  function assistantEditorContext() {
    const board = parts.get(target.value);
    return board && activeDraft && !editor.disabled ? {
      identity:activeDraft,project:currentKey,board:board.label,model:board.model.key,
      environment:ide.value, language:environments[ide.value].language, file:environments[ide.value].file,
    } : null;
  }

  function syncAssistantEditor() {
    const current = assistantEditorContext();
    const backup = current && assistantBackups.get(current.identity);
    find("[data-source-size]").textContent=current&&editor.value?editor.value.split("\n").length+" 行":"";
    find("[data-assistant-share]").disabled=!current;
    assistantUndo.hidden = !backup || backup.inserted !== editor.value;
    const context=find("[data-assistant-context]");
    context.textContent=parts.size+" 个器件 · "+wires.length+" 条导线"+(current?"　"+current.board+" · "+(environments[current.environment].name.includes(current.language)?environments[current.environment].name:current.language+" · "+environments[current.environment].name):"　查看画布");
    for(const control of root.querySelectorAll("[data-assistant-insert],[data-assistant-run],[data-file-insert],[data-hw-details]")){
      control.disabled=control.hasAttribute("data-blocked")||!current||control.dataset.draft!==current.identity||control.dataset.modelKey!==current.model||control.dataset.project!==currentKey;
      control.title=control.hasAttribute("data-blocked")?"网页试运行未通过，请先修正":control.disabled?"请切回生成文件时的主控和开发环境":control.hasAttribute("data-hw-details")?"查看实机准备":"替换烧录区的内容，可撤销";
    }
    for(const list of assistantMessages.querySelectorAll("[data-assistant-parts]"))updateInventory(list);
  }

  function assistantPin(model,pin) {
    if (model === "esp" && pin === "GND-R") return "右侧 GND";
    if (model === "esp" && /^D\d+$/.test(pin)) return pin + "（GPIO" + pin.slice(1) + "）";
    return pinName({id:pin,model:models.get(model)});
  }

  function assistantWire([a,ap,b,bp],preset=presets[projectType]) {
    const endpoint=(slot,pin)=>{
      const model=preset.devices.find(([key,x,y,id])=>(id||key)===slot)?.[0]||slot;
      const label=preset.slots?.get(slot)?.label||models.get(model)?.name||model;
      return label+" "+assistantPin(model,pin);
    };
    return endpoint(a,ap)+" → "+endpoint(b,bp);
  }

  function checkPresetWiring(preset) {
    if(chipLab&&preset===presets.create)return chipLab.reply("检查接线");
    const linked = circuitGraph();
    const boards = [...parts.values()];
    const available = (slot) => {
      const original=preset.slots?.get(slot);
      if(original&&parts.get(original.id)===original)return [original];
      if(preset.rules && slot!=="esp")return [];
      return boards.filter(p=>p.model.key===slot);
    };
    const missingParts = preset.devices.filter(([key,x,y,slot]) => !available(slot||key).length).map(([key,x,y,slot]) => preset.slots?.get(slot||key)?.label||models.get(key).name);
    const missingWires = preset.wires.filter(([a,ap,b,bp]) =>
      !available(a).some((left) => available(b).some((right) => linked(left.id,ap,right.id,bp))));
    const sources=powerSources();
    const shorted = sources.filter((power) => linked(power.id,power.positive,power.id,power.negative));
    if (shorted.length) return {
      text:"检测到供电端和地线在同一个节点。断开这些短接，再检查接线。",
      items:shorted.map(({id,positive,negative}) => parts.get(id).label + " " + positive + " ↔ " + negative),
    };
    const conflict=sources.flatMap((s,i)=>sources.slice(i+1).filter(t=>t.volts!==s.volts&&linked(s.id,s.positive,t.id,t.positive)).map(t=>
      parts.get(s.id).label+" · "+s.positive+" ("+s.volts+" V) ↔ "+parts.get(t.id).label+" · "+t.positive+" ("+t.volts+" V)"));
    if(conflict.length)return {text:"不同电压的电源正极接在同一节点，请断开检查。",items:conflict};
    const inputIssues=espInputAudit(parts.get(target.value),linked).issues;
    if(inputIssues.length)return {
      inputFault:true,text:inputIssues[0].text,items:inputIssues.slice(1).map(issue=>issue.text)
    };
    if(!preset.devices.length) {
      const isolated=boards.filter(p=>p.model.contacts.length&&!wires.some(pair=>pair.some(pin=>pin.part===p.id)));
      return {text:!boards.length?"画布还是空的。先添加主控和器件。":isolated.length?"以下器件尚未连接。":"已检查电源短接和孤立器件，未发现异常。自由接线还需核对程序引脚、工作电压和电流。",
        items:isolated.map(p=>p.label)};
    }
    if (missingParts.length) return {
      text:"按「" + preset.name + "」示例核对，当前画布还需添加以下器件。",
      items:missingParts, connections:missingWires.map(w=>assistantWire(w,preset)),
    };
    return missingWires.length ? {
      text:"按「" + preset.name + "」示例核对，下面这些连接还没接通。",
      connections:missingWires.map(w=>assistantWire(w,preset)),
    } : {matched:true,text:"「" + preset.name + "」示例需要的连接已接通，包括通过面包板相连的孔组。共检查 "
      + preset.wires.length + " 项。"};
  }

  function assistantCodeFor(question,key,context) {
    const preset = presets[key];
    if(key==="create"&&!preset.devices.length)return {text:"自由项目可以手写 ESP32 Arduino 的基础输入输出程序，也可以在「项目」中选择「新建多路联动项目」生成接线和程序。"};
    if (!preset.source) return {text:"信号实验用右侧发生器运行。选波形和频率后，开启输出和声音。"};
    if (!context || context.model !== "esp" || !["arduino","platformio"].includes(context.environment)) {
      return {text:"「" + preset.name + "」使用 ESP32 30 针开发板的 Arduino 环境。请先在右侧选中该主控与 Arduino IDE 或 PlatformIO · Arduino。"};
    }
    let content = preset.source;
    let text = "已准备「" + preset.name + "」的工作台示例，填入后可用示例接线烧录和运行。";
    const speed = key === "car" && question.match(/(?:CAR_SPEED|速度)(?:改成|设为|调到|为|[ =：:])* *(\d+)(\s*%)?/i);
    if (speed) {
      const entered = Number(speed[1]);
      const value = speed[2] ? Math.round(entered*255/100) : entered;
      if (value > 255) return {text:"小车的 CAR_SPEED 取值是 0 到 255，百分比速度是 0% 到 100%。"};
      content = (readCarSketch(editor.value) ? editor.value : content).replace(/\bCAR_SPEED\s*=\s*\d+/, "CAR_SPEED = " + value);
      text = "已将 CAR_SPEED 调整为 " + value + "。重新烧录和运行后生效。";
    }
    return {text,code:{content,label:preset.name + "示例"}};
  }

  function canvasWireAnswer() {
    return {
      text:"当前画布上有 " + parts.size + " 个器件，" + wires.length + " 条导线。",
      connections:wires.slice(0,40).map(([a,b]) => compactLabel(a) + " → " + compactLabel(b)),
    };
  }

  function localAssistantAnswer(question,context) {
    const query = normalize(question);
    const project = projectQuestions.find(([,pattern]) => pattern.test(question))?.[0];
    const guide = partGuides.find(([,pattern]) => pattern.test(question)) ||
      (/(?:它|这个模块|这个器件|该模块|该器件)/.test(question) ? partGuides.find(([key]) => key === lastAssistantPart) : null);
    const currentRequest = /当前|画布|这个项目|这套|这个示例|我现在/.test(question);
    const componentRequest = /需要.{0,8}(?:器件|元件|模块|材料|零件|配件|什么)|哪些(?:器件|元件|模块)|还缺什么|清单|怎么选|选型/.test(question);
    const wiringRequest = /怎么接|如何接|怎么连|接线|接到|接哪|引脚|连线|接法|供电/.test(question);
    const checkRequest = /检查|核对|接对|接错|少接|缺线/.test(question);
    const deviceProject = {dht11:"weather",oled:projectType === "weather" ? "weather" : "oled",
      tb6612:"car",generator:"signals",speaker8:"signals"};
    const key = project || (!currentRequest && deviceProject[guide?.[0]]) ||
      (!currentRequest && lastAssistantProject) || projectType;
    const preset = presets[key] || presets.oled;
    if(/扫码|授权遥控|远程控制|手机.*(?:查看|控制|遥控|连接)|怎么.*远程/.test(question)&&!codeQuestion.test(question)){
      return {text:"先烧录并运行，打开「连接与遥控」，选 Wi-Fi 局域网分享，生成只读链接。要操作仿真输入，再点「授权遥控仿真」，让同一可信局域网内的手机扫描新二维码。可随时撤销。蓝牙舵机和 Wi-Fi 调光示例也可直接在虚拟终端体验，不会控制实物。"};
    }
    const demoKey=[["wifi",/Wi.?Fi.*(?:调光|灯|亮度)|无线调光/i],["ble",/蓝牙.*舵机|HM.?10|BLE.*舵机/i],["hc12",/HC.?12/i],["zigbee",/zigbee/i],["gps",/NEO.?6M|GPS|卫星定位/i],["lora",/E32.?433|LoRa(?!WAN)/i],["pca9685",/PCA9685|双舵机/i],
      ["tm1637",/TM1637/i],["max7219",/MAX7219/i],["bme280",/BME280/i],["relay",/继电器.*水泵|水泵.*继电器/],
      ["sim7600",/SIM7600|4G/i],["mcp2515",/MCP2515|CAN总线/i],["rs485",/RS.?485|MAX3485/i],["pn532",/PN532|NFC/i]]
      .find(([,re])=>re.test(question))?.[0];
    if(demoKey&&(!currentRequest||preset.example===demoKey)&&!(checkRequest&&preset.example===demoKey)){
      const demo=peripheralExamples[demoKey]();
      const answer={text:"「"+demo.name+"」"+demo.note+" 可从器件库的「有运行示例」打开。",
        connections:wiringRequest?demo.wires.map(w=>assistantWire(w,demo)):[],
        items:componentRequest?demo.devices.map(([k])=>models.get(k).name):[]};
      if(codeQuestion.test(question)&&context?.model==="esp"&&["arduino","platformio"].includes(context.environment)){
        answer.code={content:demo.source,label:demo.name+"示例"};
      }
      return answer;
    }
    if (/接了哪些|现有导线|列出.{0,4}(?:导线|接线)/.test(question)) return canvasWireAnswer();
    if (/避障车|避障小车|超声波避障/.test(question)) return {
      text:"避障小车需要前向测距。可用 HC-SR04，真机的 ECHO 先降到 3.3 V 再接 ESP32。现有示例可验证电机和遥控，避障需要单独编程。",
      items:["ESP32 30 针开发板","TB6612FNG 双路电机驱动板","双 TT 电机底盘","4×AA 电池盒","HC-SR04 超声波模块"],
    };
    if (/机械臂/.test(question)) return {
      text:"小型机械臂可用 ESP32 和多个 SG90。给舵机配足电流的 5 V 电源，与主控共地，每个舵机用独立 PWM 通道。",
    };
    if (project === "car" && /蓝牙|BLE|Wi.?Fi|手机遥控/i.test(question) && /遥控|控制|代码|程序/.test(question)) {
      return {text:"运行智能小车示例，在「连接与遥控」里生成只读链接并授权遥控，手机扫码后可按方向键。该示例通过虚拟红外遥控器控制仿真小车，单次行驶 1.5 秒。"};
    }
    if (/烧录(?:失败|不了)|无法烧录|不能烧录|报错/.test(question) && !codeWrite.test(question)) {
      return {text:"程序区当前提示\n" + find("[data-log]").textContent
        + "\nESP32 Arduino 支持基础输入输出、条件判断、定时、舵机、蜂鸣器和指定的 DHT11、OLED 接口。完整 C++ 工程需要外部编译工具链。"};
    }
    if (/怎么烧录|如何烧录|在哪里烧录/.test(question)) return {text:"在右侧选择目标主控和开发环境，把对应示例填进编辑器，再依次点击「烧录」和「运行」。"};
    if (codeQuestion.test(question) && (project || !guide || deviceProject[guide[0]])) {
      if (codeWrite.test(question) && /刚才|上一条|那段|这段/.test(question) && lastAssistantCode) {
        return lastAssistantCode.identity === context?.identity ?
          {text:"可以把刚才的代码填入当前编辑器。",code:lastAssistantCode} :
          {text:"先切回生成刚才那段代码时的主控和开发环境。"};
      }
      lastAssistantProject = key;
      return assistantCodeFor(question,key,context);
    }
    if (checkRequest && (wiringRequest || currentRequest)) return checkPresetWiring(preset);
    if (key==="create"&&currentRequest&&(componentRequest||wiringRequest)) return {
      text:"当前项目有 "+parts.size+" 个器件、"+wires.length+" 条导线。可用「检查接线」核对初始方案。",
      items:componentRequest?[...parts.values()].map(p=>p.label):[],
      connections:wiringRequest?canvasWireAnswer().connections:[]
    };
    if (componentRequest || (wiringRequest && !guide) || (project && !guide)) {
      lastAssistantProject = key;
      const missing = preset.devices.filter(([model]) => ![...parts.values()].some((part) => part.model.key === model));
      return {
        text:"「" + preset.name + "」" + (componentRequest && missing.length ?
          "还需要补齐 " + missing.length + " 种器件。" : "可按这套方案搭建。"),
        items:componentRequest ? preset.devices.map(([model]) =>
          models.get(model).name + (missing.some(([missingModel]) => missingModel === model) ? " · 待添加" : " · 已在画布")) : [],
        connections:wiringRequest ? preset.wires.map(w=>assistantWire(w,preset)) : [],
      };
    }
    if (guide) {
      const [model,,text] = guide;
      lastAssistantPart = model;
      const matched = preset.wires.filter(([a,,b]) => a === model || b === model);
      return {text,connections:wiringRequest ? matched.map(w=>assistantWire(w,preset)) : []};
    }
    const category = ["电源","传感器","驱动","显示","声音"].find((label) => question.includes(label)) ||
      (/电池/.test(question) ? "电源" : null);
    if (category) return {text:"器件库里可以添加这些" + category + "器件。",
      items:[...models.values()].filter((model) => typeOf(model) === category).map(({name}) => name)};
    let known=null,score=0;
    for(const model of models.values()){
      for(const alias of [model.name,model.key,model.name.replace("Raspberry Pi ","树莓派"),...(model.tags||[])]){
        const stem=normalize(alias);
        if(stem.length>=4&&query.includes(stem)){
          const weight=stem.length*2+(alias===model.name?1:0);
          if(weight>score){score=weight;known=model;}
        }
      }
    }
    if (known) return {text:known.name + " · " + grades(known) + (known.note ? "\n" + known.note : ""),
      items:known.contacts.length <= 20 ? known.contacts.map(([name]) => assistantPin(known.key,name)) : []};
    if (/滚轮|缩放|适应画布/.test(question)) return {text:"鼠标放在接线画布内，上滚放大、下滚缩小。拖空白处平移，点「适应画布」看全。"};
    return {text:"本地暂时无法完成这个请求。可以先让我「检查接线」或「查看当前画布」。接好 ESP32 和 OLED 后，也可以试试「在屏幕上画一个笑脸」。"};
  }

  function assistantProviderContext(context) {
    const refs=new Map([...parts.keys()].map((key,i)=>[key,"#"+(i+1)]));
    const endpoint=p=>refs.get(p.part)+"."+p.id;
    return {
      target:refs.get(target.value),
      project:$("title").value||presets[projectType].name,
      model:context?.model||"",language:context?.language||"",oledAddress:oledSetting(),
      board:context?.board||"",environment:context?environments[context.environment].name:"",file:context?.file||"",
      totals:{parts:parts.size,wires:wires.length},plan:assistantPlan?planDevices(assistantPlan):[],
      parts:[...parts.values()].map(({id,model,label,hardwareNote,calibration,measuredAddress,params})=>({key:model.key,label,ref:refs.get(id),
        settings:model.pcb?JSON.stringify({onboard:model.pcb.sch?.parts?.map(({ref,type})=>[ref,type]),nets:model.bridges}).slice(0,450):params?JSON.stringify(Object.fromEntries(Object.entries(params).filter(([,v])=>["boolean","number"].includes(typeof v)))):undefined,variant:[model.spec,hardwareNote].filter(Boolean).join(" · "),
        calibration,measuredAddress:measuredAddress!=null?ioHex(measuredAddress):undefined,busAddress:params?.address!=null?ioHex(params.address):undefined,
        pins:model.contacts.map(([name])=>name)})),
      wires:wires.map(([a,b])=>endpoint(a)+" → "+endpoint(b)),
    };
  }

  function assistantStatus(text) {
    const status = find("[data-assistant-status]");
    status.textContent = text;
    status.hidden = !text;
  }

  function toggleAssistant(open,focus = true) {
    assistantPanel.hidden = !open;
    assistantToggle.setAttribute("aria-expanded",String(open));
    if (open) {syncAssistantEditor();assistantMessages.scrollTop = assistantMessages.scrollHeight;}
    if (focus) (open ? assistantQuestion : assistantToggle).focus({preventScroll:true});
  }

  function writeAssistantCode(code) {
    const current = assistantEditorContext();
    if (!current || current.identity !== code.identity || current.model!==code.model || current.project!==code.project) return false;
    const origin=programOrigins.get(code);
    if(code.incompatible||code.signature&&code.signature!==hwSignature()||origin!==undefined&&editor.value!==origin&&editor.value!==code.content){
      assistantStatus(code.incompatible?"该草稿未通过网页检查，请先修正。":"程序或接线已经改变，请按当前项目重新生成，避免覆盖新改动。");
      return false;
    }
    const content = code.content.replace(/\r\n?/g,"\n");
    if (editor.value !== content) {
      assistantBackups.set(current.identity,{previous:editor.value,inserted:content});
      editor.value = content;
      editor.dispatchEvent(new Event("input",{bubbles:true}));
    }
    assistantStatus("已填入 " + current.file + "。");
    log("已填入 " + current.file + "。"+(code.incompatible?"网页预检未通过。"+code.incompatible:"点击「实机准备」查看所需库和接线提醒。"));
    if(typeof code.incompatible==="string")find("[data-log]").append(adaptationButton(code.incompatible));
    if (!assistantPanel.hidden) {
      toggleAssistant(false,false);
      if (hosted&&matchMedia("(max-width:750px)").matches) $("show-code").click();
      editor.scrollIntoView({block:"nearest"});
      editor.focus({preventScroll:true});
    }
    return true;
  }

  const fileViewer=find(".assistant-source");
  const fileButton=find("[data-file-insert]");
  let viewedProgram=null;
  function validatedProgram(code){
    if(!code||!["model","identity","board","environment","content","file","project"].every(k=>typeof code[k]==="string")||
      code.project!==currentKey||!Object.hasOwn(environments,code.environment)||code.file!==environments[code.environment].file)return null;
    return code;
  }
  function saveProgram(code){
    lastAssistantCode=code;
    if(hosted&&owner)scheduleSave();
  }
  function bindProgram(button,code){
    button.toggleAttribute("data-blocked",!!code.incompatible);
    button.disabled=!!code.incompatible;
    button.dataset.draft=code.identity;button.dataset.modelKey=code.model;button.dataset.project=code.project;
  }
  function openProgram(code){
    viewedProgram=code;
    find("#assistant-file-title").textContent=code.file;
    find("[data-code-meta]").textContent=code.board+" · "+environments[code.environment].name+" · "+code.content.split("\n").length+" 行";
    find("[data-code-body]").textContent=code.content;
    $("code-libraries").replaceChildren(libraryCard(code));
    bindProgram(fileButton,code);syncAssistantEditor();
    const warning=find("[data-code-warning]");
    warning.textContent=fileButton.disabled?fileButton.title:code.warning||"填入将替换当前编辑区内容，可以撤销。";
    fileViewer.showModal();
    fileViewer.querySelector("pre").scrollTop=0;
  }
  function adaptationButton(reason){
    const retry=button("请小芯适配网页",()=>{
      toggleAssistant(true);
      const goal=assistantQuestion.value.trim();
      const hint="请按当前画布接线和原需求生成可在网页运行的 Arduino 代码，保留实机头文件和功能，先预览。上次检查提示："+reason.slice(0,200)+"。若模型缺失请指出，不能编造输出。项目需求：";
      assistantQuestion.value=hint+goal.slice(0,1600-hint.length);
      assistantQuestion.focus();assistantQuestion.setSelectionRange(assistantQuestion.value.length,assistantQuestion.value.length);
      assistantStatus("请补充需求后发送。可在面板上方控制是否共享当前程序。");
    });
    retry.dataset.adaptSketch="";
    return retry;
  }
  function programCard(code){
    const card=node("div","","assistant-file");
    const open=button("",()=>openProgram(code),"打开 "+code.file);
    open.dataset.assistantOpen="";
    const info=node("span");
    info.append(node("strong",code.file),node("small",code.label+" · "+code.content.split("\n").length+" 行"));
    open.append(node("b","</>"),info,node("span","打开"));
    const apply=button(code.incompatible?"未通过网页检查 · 仅可预览或下载":"一键填入烧录区",()=>writeAssistantCode(code));
    apply.className="primary";apply.dataset.assistantInsert="";bindProgram(apply,code);
    card.append(open);
    if(code.review)card.append(node("p",code.review,"assistant-env"));
    const changes=programChanges(code);
    if(changes)card.append(changes);
    card.append(libraryCard(code),apply);
    const lesson=code.environment==="lesson"&&chipLab?.active()?chipLab:null;
    if(code.review&&!code.incompatible&&(usesOledDemo()||lesson)&&code.signature){
      const run=button("填入并烧录运行",()=>{
        if(activeStage||[...firmware.values()].some(f=>f.running))return assistantStatus("请先退出演示空间并停止正在运行的程序。");
        if(code.signature!==hwSignature()||assistantEditorContext()?.identity!==code.identity)return assistantStatus("接线或目标主控已改变，请按实接重新生成。");
        if(lesson){
          if(lesson!==chipLab||!lesson.active())return assistantStatus("课程已切换，请重新预览。");
          const plan=lesson.wiringPlan();
          if(plan.issue||plan.pairs.length)return assistantStatus(plan.issue||"请先完成本课接线，再运行参考程序。");
          try{lesson.compile(code.content)}catch(e){return assistantStatus(e.message)}
        }else{
          const issue=validateCandidate(code,null);
          if(issue)return assistantStatus("运行前检查未通过。"+issue);
        }
        if(writeAssistantCode(code))find("[data-start]").click()
      });
      run.dataset.assistantRun="";bindProgram(run,code);card.append(run)
    }
    if(code.warning)card.append(node("small",code.warning,"assistant-warning"));
    if(typeof code.incompatible==="string")card.append(adaptationButton(code.incompatible));
    return card;
  }
  function updateInventory(list){
    const have=new Map(currentPartsList().map(({key,qty})=>[key,qty]));
    let count=0;
    for(const row of list.querySelectorAll("[data-material]")){
      const present=have.get(row.dataset.material)||0,need=Number(row.dataset.qty);
      const lack=Math.max(0,need-present);
      const action=row.querySelector("button");
      if(!action)continue;
      count+=lack;
      action.disabled=!lack;
      const label=!lack?"已在画布":present?"补 "+lack+" 件":"＋ 添加"+(need>1?" "+need+" 件":"");
      if(action.textContent!==label)action.textContent=label;
    }
    const addAll=list.querySelector("[data-add-missing]");
    if(addAll){
      addAll.hidden=!count;
      addAll.textContent="添加缺少的 "+count+" 件";
    }
  }
  function addRecommended(items){
    const todo=[];
    for(const item of items){
      const m=models.get(item.key);
      if(!m)continue;
      const present=[...parts.values()].filter(p=>p.model.key===item.key).length;
      for(let i=present;i<item.qty;i++)todo.push(withSpec(m));
    }
    if(!todo.length)return;
    if(parts.size+todo.length>250){assistantStatus("单个项目可保存 250 件，请分批选择。");return;}
    for(const model of todo)addPart(model,findSpace(model));
    find("[data-library]").open=false;refresh();fitView();
    assistantStatus("已添加 "+todo.length+" 件，原有器件和导线已保留。");
  }
  function materialList(reply){
    const list=node("section","","assistant-materials");
    list.dataset.assistantParts="";
    const heading=node("div","","material-heading");
    const entries=reply.inventory.filter(item=>models.has(item.key));
    heading.append(node("strong",(reply.snapshot?"画布器件":"器件清单")+" · "+entries.length+" 种"));
    if(!reply.snapshot){
      const all=button("",()=>addRecommended(entries),"把缺少的器件添加到画布");
      all.dataset.addMissing="";heading.append(all);
    }
    list.append(heading);
    for(const item of entries){
      const model=models.get(item.key);
      const row=node("div","","material-row");
      row.dataset.material=model.key;row.dataset.qty=item.qty;
      if(model.src){
        const img=node("img");img.src=model.src;img.alt="";img.loading="lazy";
        row.append(img);
      }else row.append(node("span",model.contacts.length?model.contacts.length+"P":"结构","material-pin"));
      const intro=node("div");
      intro.append(node("strong",model.name),node("small","× "+item.qty+"  ·  "+(item.role||grades(model))));
      row.append(intro);
      if(!reply.snapshot){
        const add=button("＋ 添加",()=>addRecommended([item]),"添加 "+model.name);
        row.append(add);
      }
      list.append(row);
    }
    updateInventory(list);
    return list;
  }
  function appendAssistantMessage(role,reply) {
    const message=node("li","","assistant-message");
    message.dataset.role=role;
    message.append(node("p",reply.text));
    if(reply.retryQuestion){
      const retry=node("button","重新提问","assistant-retry");
      retry.type="button";
      retry.onclick=()=>{
        if(assistantQuestion.value.trim()&&assistantQuestion.value!==reply.retryQuestion){
          assistantStatus("输入框已有草稿，请先发送或清空后再重新提问。");
          return;
        }
        assistantQuestion.value=reply.retryQuestion;
        assistantQuestion.focus();
        assistantStatus("已恢复原问题，点击发送重试。");
      };
      message.append(retry);
    }
    if(reply.inventory?.length)message.append(materialList(reply));
    if(reply.items?.length){
      const list=node("ul");
      list.append(...reply.items.map(item=>node("li",item)));
      message.append(list);
    }
    if(reply.routeReview&&wireCoach){
      const btn=node("button","查看漏线并选择自动接线 →","assistant-retry");
      btn.type="button";btn.dataset.reviewRoutes="";
      const {signature,goal,remote}=reply.routeReview;
      btn.onclick=()=>{
        const stale=signature!==wireCoach.snapshot();
        wireCoach.show(stale?"":goal,stale?[]:remote,stale?"画布已变化，已重新检查，旧建议未套用。":"")
      };
      message.append(btn)
    }
    if(reply.environment)message.append(node("p",reply.environment,"assistant-env"));
    if(reply.code)message.append(programCard(reply.code));
    if(reply.connections?.length){
      const details=node("details");
      details.open=reply.connections.length<=9&&!reply.code;
      const list=node("ol","","assistant-links");
      for(const line of reply.connections){
        const item=node("li");
        if(typeof line==="string")item.textContent=line;
        else {
          const badge=node("small",line.state);badge.dataset.connected=String(line.state==="已接");
          item.append(badge,document.createTextNode(line.text));
        }
        list.append(item);
      }
      details.append(node("summary",(reply.snapshot?"现有导线":"接线清单")+" · "+reply.connections.length+" 项"),list);
      message.append(details);
    }
    assistantMessages.append(message);
    while(assistantMessages.children.length>36)assistantMessages.firstElementChild.remove();
    assistantMessages.scrollTop+=message.getBoundingClientRect().top-assistantMessages.getBoundingClientRect().top;
    syncAssistantEditor();
  }

  function localCheck(){
    const check=checkPresetWiring({devices:[],wires:[]});
    return check.inputFault||/^(检测到供电端|不同电压)/.test(check.text)?check:null;
  }
  function resolveAssistantReply(question,context){
    const flags=assistantIntent(question);
    if(chipLab&&/检查|哪里|错误|纠错|不亮|不转|接线|提示|下一步|参考程序|参考代码|生成代码|写代码|怎么接|烧录|实验诊断/.test(question))
      return {flags,plan:null,answer:chipLab.reply(question)};
    const plan=requestPlan(question,flags);
    const current=[...parts.values()];
    if(question.startsWith("请按当前画布接线和原需求生成可在网页运行的 Arduino 代码")){
      return {flags:{...flags,code:true,wiring:false,check:false},plan:null,fallback:()=>({text:"在线服务暂时不可用，保留原始代码。请稍后重试。"})};
    }
    const onlyCanvas=flags.inspect||/接了哪些|现有导线|列出.{0,4}(?:导线|接线)/.test(question);
    const remote=assistantPlan?.remote&&(!plan||plan===assistantPlan||flags.current);
    const wantsPlan=flags.inventory||flags.wiring||flags.env||flags.code||flags.check;
    const local=()=>localPlanReply(question,flags,plan,context);
    const direct=answer=>({answer,flags,plan});
    const libraryRequest=/实机准备|(?:这个|当前|这段|编辑区|我的|刚才|上一份|上个).{0,16}(?:哪些库|什么库|依赖)|^(?:请问|请|我)?(?:要|需|还需|需要)?(?:要|另外|额外|手动)?(?:安装|下载|装|用|导入)?(?:哪些|什么)(?:第三方|函数|驱动)?库[呢吗？?。！!]*$/.test(question);
    if(context&&libraryRequest&&!/请生成|帮我生成|写一|重写|写代码|生成(?:一份|代码|程序)|填入|接线/.test(question)){
      const latest=lastAssistantCode;
      const useLast=latest?.project===currentKey&&latest.identity===context.identity&&latest.model===context.model&&/刚才|上一份|上个|上次/.test(question);
      const code=useLast?latest:readHardwareCode();
      const hints=moduleHints(code,scanLibraries(code));
      return direct({text:"已检查"+(useLast?"上次生成的 ":"编辑区的 ")+context.file+"。点击「实机准备」可核对库来源和实物接线。",items:[...librarySummary(code),...hints.map(s=>"按器件推荐，可选　"+s)]});
    }
    if(onlyCanvas&&!flags.code&&!flags.env&&!flags.check)return direct(canvasSummary());
    const literal=tryLocalEdit(question,context);
    if(literal)return direct(literal);
    const face=oledFaceReply(question,context);
    if(face&&(!face.code||face.preserves||starterSource()||/独立示例/.test(question)))return direct(localCheck()||face);
    const motion=constantStepperReply(question,context);
    if(motion&&(!motion.code||starterSource()||editor.value.trim()===stepperCircuit().source.trim()||lastAssistantCode?.content===editor.value&&lastAssistantCode?.constantStepper||/独立示例/.test(question)))return direct(localCheck()||motion);
    if(flags.check||flags.wiring){
      const problem=localCheck();
      if(problem)return direct(problem);
    }
    if(codeWrite.test(question)&&/刚才|上一个|上条|上一条|那段|这段/.test(question)&&lastAssistantCode){
      return direct({text:"这是上次生成的文件。",code:lastAssistantCode});
    }
    if(/报错|不能烧录|烧录失败|无法烧录|烧录不了|如何烧录|怎么烧录/.test(question)&&!flags.code&&!assistantProvider)return direct(localAssistantAnswer(question,context));
    const named=planFromQuestion(question);
    const isOtherProject=/我想|我要|设计|制作|做个|搭建|开发|项目/.test(question)&&!flags.current&&!named;
    const inScope=plan&&(!context||plan.devices.some(([k])=>k===context.model));
    const extra=plan&&current.some(p=>!plan.devices.some(([k])=>k===p.model.key)&&p.model.contacts.length&&!p.model.breadboard);
    const specific=/加上|另外|增加|新增|同时|再加|换成|改成|自定义|报警|定时|联网|远程|避免|避障|倒计时|闪两|周期|颜色|手机|蓝牙.*车|Wi.?Fi.*车|巡线车|阈值|自动关|倒转|实时上传|转速|\d+\s*(?:ms|毫秒|秒|度|%|％|次)|显示[“"「]|GPIO\s*\d+/i.test(question);
    const known=!!(plan&&plan.source&&inScope&&!remote&&!isOtherProject&&(!extra||named||projectType!=="create")&&(!specific||plan.name===presets.car.name&&/小车速度改成\s*\d{1,3}(?!\d)/.test(question)||plan.irrigation&&/浇|灌|湿度/.test(question)));
    if(!assistantProvider&&flags.env&&!flags.wiring&&!flags.code&&!flags.inventory&&context)return direct({text:"当前选择的开发环境如下。",environment:describeEnvironment(context,plan)});
    const shell=/^\s*void\s+setup\s*\(\s*\)\s*\{\s*\}\s*void\s+loop\s*\(\s*\)\s*\{\s*\}\s*$/.test(editor.value.replace(/\/\/[^\n]*/g,""));
    const knownDraft=shell||starterSource()||editor.value===presets[projectType]?.source||
      (lastAssistantCode?.content===editor.value&&lastAssistantCode.localTemplate===plan?.name);
    if(!assistantProvider&&known&&wantsPlan&&(!codeWrite.test(question)||shell)&&(knownDraft||programIntent(question,context)!=="edit")){
      assistantPlan=plan;
      return direct(local());
    }
    if(!parts.size&&flags.current&&!named&&!assistantPlan)return direct(canvasSummary());
    const fallback=()=>{
      if(isOtherProject&&(flags.inventory||flags.code))return {text:"暂时无法为这个项目匹配完整方案。请补充主控型号、要采集的信号和需要控制的器件。"};
      if(plan&&!plan.remote&&wantsPlan&&inScope&&!(flags.code&&extra&&!named)){
        assistantPlan=plan;
        const localAnswer=local();
        if(localAnswer&&extra&&!flags.inventory)localAnswer.text+=" 本地参考方案仅覆盖清单内的器件。";
        if(localAnswer&&extra)localAnswer.inventory=planDevices(plan);
        return localAnswer;
      }
      if(flags.env||flags.code||flags.wiring&&flags.current){
        const info=canvasSummary();
        return {...info,environment:describeEnvironment(context,plan),text:info.text+(flags.code?" 当前组合没有匹配的本地程序，需在线生成。":" 暂无匹配的本地接线方案。")};
      }
      return localAssistantAnswer(question,context);
    };
    return {flags,plan:!isOtherProject?plan:null,fallback};
  }

  async function askAssistant(question,localPreview=null) {
    const send=find("[data-assistant-send]");
    if(!question||send.disabled)return;
    const context=assistantEditorContext(),previousCode=editor.value,signature=hwSignature();
    const shouldWrite=codeWrite.test(question)&&!codePreviewOnly.test(question);
    const original=JSON.stringify(assistantProviderContext(context));
    const share=find("[data-assistant-share]");
    const intent=assistantIntent(question);
    const specified=parts.size&&wireCoach?.specified(question);
    const review=parts.size&&(specified||intent.wiring||intent.check||intent.inspect||/查看当前画布|自动配线|哪些线/.test(question));
    const auto=review&&(specified||/(?:自动|一键|帮我|帮忙|帮我把.*)(?:接线|配线|布线|补线|连接|接好|接上|连起来|接起来)|补齐.*(?:线|连接)|帮我.*(?:接好|补上|接起来|连起来)/.test(question))&&!/(不要|不用|别|无需|先不).{0,5}(自动|接线|配线|布线|补线|连接)/.test(question);
    if(!localPreview&&labTutor?.intercept(question,auto))return;
    const action=localPreview?undefined:(review||intent.inventory||intent.env)&&!intent.code?undefined:programIntent(question,context);
    const audit=review&&!localPreview?routeSummary(question):null;
    const currentRequest=()=>previousCode===editor.value&&context?.identity===assistantEditorContext()?.identity&&
      original===JSON.stringify(assistantProviderContext(assistantEditorContext()));
    appendAssistantMessage("user",{text:question});
    assistantMessages.querySelector(".assistant-welcome")?.remove();
    assistantQuestion.value="";
    const routeFirst=intent.code&&!question.startsWith("请按当前画布实际接线、")&&
      (specified||audit?.lines.length||audit?.isolated.length)&&!/(?:只|仅)生成代码/.test(question);
    if(auto&&audit&&(!chipLab||chipLab.active())&&(routeFirst||!intent.code&&!intent.inventory&&!intent.env)&&!/为什么|能否|可以吗|对吗|会不会|解释|原理|[?？]/.test(question)){
      appendAssistantMessage("assistant",{text:"已检查 "+parts.size+" 个器件和 "+wires.length+" 条导线。"+(routeFirst?"请核对待接导线，再点「确认补接并生成代码」。":"请在清单中确认要补接的线。"),routeReview:{signature:wireCoach.snapshot(),goal:question,remote:[]}});
      wireCoach.show(question,[],"",!specified&&question.length>9);
      return
    }
    send.disabled=true;
    assistantToggle.dataset.thinking="";assistantPanel.dataset.thinking="";
    assistantStatus("正在核对画布和器件库…");
    try {
      const request=localPreview?{answer:localPreview,flags:intent,plan:null}:resolveAssistantReply(question,context);
      let answer=request.answer;
      let remoteLines=[];
      const {flags,plan}=request;
      const verified=useVerifiedWiring(plan,context,question)?followCanvasPins(plan):null;
      let offline=false;
      if(!answer&&action){
        flags.code=action!=="inspect";
        if(action!=="create"&&previousCode.trim()&&!share.checked)
          answer={text:"源码共享已关闭。若需按原程序修改，请勾选上方选项后重新发送。也可在本机直接输入「把“原文”改成“新内容”」。"};
        else if(action!=="create"&&(privateSource(previousCode)||previousCode.length>40000))
          answer={text:"当前源码可能包含密码或密钥，或超过 40000 字符。未上传程序，请移除敏感信息或缩短文件。"};
      }
      if(answer&&!request.answer)request.answer=answer;
      if(!answer&&assistantProvider){
        try{
          assistantStatus("小芯正在分析项目…");
          let reference=plan&&!plan.remote?{name:plan.name,matched:!!verified,parts:planDevices(plan),
            connections:planWiring(followCanvasPins(plan)).map(l=>l.state+" "+l.text)}:undefined;
          if(chipLab){
            reference={name:chipLab.u.lab,matched:false,parts:[],connections:[chipLab.update(),chipLab.u.formula,"当前为课堂外设模型，LAB_ 为教学配置，非完整实机固件。"]};
          }
          if(context?.model==="esp"&&[...parts.values()].some(p=>p.model.key==="nema17")){
            const motion=stepperTarget(question);
            reference??={name:"当前画布",matched:false,parts:[],connections:[]};
            reference.connections.push("NEMA 17 仿真为 1.8° 整步，每圈 200 个 STEP 上升沿。ESP32 Arduino 工作台支持 delayMicroseconds 和 micros，按画布实际 STEP、DIR 接线编程。"+
              (motion?"整步直驱时 "+motion.speed+" 对应 "+motion.hz.toFixed(3)+" Hz，高低电平合计一个周期。":""));
          }
          if(flags.code&&context?.model==="esp"&&["arduino","platformio"].includes(context.environment)){
            reference??={name:"当前画布",matched:false,parts:[],connections:[]};
            reference.connections.push("网页免装库，保留实机 #include 并列出实机安装项。优先用数字常量、setup / loop、if、有限循环、基础类型数组、Arduino GPIO、millis、micros、delayMicroseconds。避免模板和复杂类型。仅在有对应行为模型时说明可仿真。");
            if([...parts.values()].some(p=>p.model.key==="vl53l0x"))
              reference.connections.push("VL53L0X 可用 Adafruit_VL53L0X 的 begin、readRange 或 rangingTest(&measure,false)，SSD1306 支持 128×64、drawLine、setCursor、print、display。");
          }
          if(review&&audit&&!chipLab){
            reference??={name:"全画布配线",matched:false,parts:[],connections:[]};
            if(!verified)reference.connections=flags.code?[...routeHints(audit),...reference.connections.filter(s=>!s.startsWith("待接 ")&&!s.startsWith("已接 "))]:[...routeHints(audit),...reference.connections];
          }
          if(!reference?.matched&&(flags.code||flags.inventory)&&!chipLab){
            reference??={name:"项目规划",parts:[],matched:false,connections:[]};
            reference.connections.unshift("按问题范围给出实施方案。综合项目需列全器件、主控与开发环境、接线、完整文件、依赖和验证步骤。回答原理问题不套用无关示例。");
          }
          if(flags.code&&wireCoach&&!chipLab&&parts.size){
            const netlist=wireCoach.firmware();
            reference??={name:"实际接线",matched:false,parts:[],connections:[]};
            const rules="按实接 GPIO、地址与实际选中主控编写完整可编译文件。已有程序仅修改必要部分。不可将待接建议作为实接，关键连接缺失时列出缺项，避免生成设置错误的控制程序。";
            reference.connections=[rules,...netlist.problems,...netlist.lines,...reference.connections]
          }
          const limits=question.match(/\d+(?:\.\d+)?\s*[%％]/g);
          if(verified?.irrigation&&flags.code&&limits?.length===1&&/低于|小于/.test(question)&&/达到|恢复|否则|关泵|停止/.test(question)){
            const {raw,operator}=soilThreshold(parseFloat(limits[0]));
            reference.connections.push("程序条件：仅采用用户指定的一个开关阈值。用 12 位 analogRead 的原始值 "+operator+" "+raw+" 时开泵，否则立即关泵，禁止添加另一个阈值或迟滞。");
          }
          const program=action?{action,source:action==="create"?"":previousCode,simulate:usesOledDemo()&&action!=="inspect"}:undefined;
          const evidence=labTutor?.spiceEvidence?.()||[];
          if(evidence.length){
            reference??={name:"SPICE 电路分析",matched:false,parts:[],connections:[]};
            reference.connections=[...evidence,...reference.connections];
          }
          const payload={question,context:JSON.parse(original),reference,history:assistantHistory.slice(-6),program};
          if(new TextEncoder().encode(JSON.stringify(payload)).length>384*1024){
            answer={text:"完整项目超出单次请求大小，未上传或截断。请先拆分子电路。"};
          }else answer=await requestProgram(payload,context,verified,()=>currentRequest()&&(share.checked||!program?.source));
        }catch{offline=true;}
      }
      const changed=!currentRequest()&&!request.answer;
      if(!answer)answer=action==="edit"&&previousCode.trim()&&!(lastAssistantCode?.localTemplate&&lastAssistantCode.content===previousCode&&lastAssistantCode.localTemplate===plan?.name)?{text:"未能按原程序完成修改，原稿已保留。可以重新提问，或在本机指定唯一内容，例如「把“delay(500);”改成“delay(200);”」。"}:request.fallback();
      else if(!request.answer){
        if(review&&Array.isArray(answer.connections))remoteLines=answer.connections.filter(s=>typeof s==="string");
        if(!answer.inventory?.length&&flags.inventory&&plan&&(verified||planFromQuestion(question)))answer.inventory=planDevices(plan);
        if(answer.inventory?.length){
          const good=answer.inventory.filter(item=>models.has(item.key)&&Number.isInteger(item.qty)&&item.qty>0&&item.qty<=250);
          answer.inventory=good;
          if(good.length&&!changed)assistantPlan=fromAssistantInventory(good,plan,question);
        }
        if(!changed&&verified&&(flags.wiring||flags.check||answer.connections?.length)){
          const lines=planWiring(verified);
          if(!answer.connections?.length)answer.connections=flags.check?lines.filter(l=>l.state!=="已接"):lines;
          if(!flags.code&&!flags.inventory){
            const count=lines.filter(l=>l.state==="已接").length;
            answer.text+="\n已核对「"+verified.name+"」的 "+lines.length+" 项接线。"+(count===lines.length?"全部接通。":"已接 "+count+" 项，待接 "+(lines.length-count)+" 项。");
          }
        }else if(!changed&&flags.wiring&&!answer.connections?.length&&plan?.wires?.length&&!flags.code)answer.connections=planWiring(followCanvasPins(plan));
        if(flags.env||flags.wiring||flags.code)answer.environment=describeEnvironment(context,plan);
        if(action==="inspect")answer.code=null;
      }
      if(!answer)throw Error("Empty reply");
      if(!changed&&audit&&!chipLab){
        const cleanLocal=!assistantProvider||offline;
        const problem=localCheck();
        if(cleanLocal&&!problem&&!intent.code&&!intent.inventory&&!intent.env&&!intent.inspect&&!answer.snapshot&&!verified&&!planFromQuestion(question)){
          answer={text:"已按实际画布核对 "+parts.size+" 个器件和 "+wires.length+" 条导线。",connections:audit.connections}
        }
        if(!problem&&!answer.snapshot&&!answer.connections?.length&&audit.connections.length)answer.connections=audit.connections;
        if(intent.inventory&&intent.current&&!answer.inventory?.length)answer.inventory=currentPartsList();
        if(!answer.snapshot&&!problem)answer.text+="\n画布检查 · "+audit.isolated.length+" 个器件未接入，本地建议补 "+audit.lines.length+" 条。未使用的引脚不一定需要接线。";
        if(audit.notes.length&&!answer.snapshot)answer.items=[...(answer.items||[]),...audit.notes.slice(0,6)];
        if(!answer.environment&&!answer.snapshot)answer.environment=describeEnvironment(context,plan);
        answer.routeReview={signature:wireCoach.snapshot(),goal:question,remote:remoteLines};
      }
      if(offline)answer.text="在线请求未完成。"+answer.text;
      if(changed){answer.text="等待期间程序或画布发生变化，已保留最新内容。请按当前项目重新提问。";answer.code=null;}
      let code=answer.code?.content&&context?{...context,signature,...answer.code}:null;
      if(code&&wrongFileType(code)){
        answer.text="返回的代码与 "+context.file+" 的语言不匹配，保留了原有草稿。请确认语言后重新生成。";
        code=null;
      }
      let pinWarning="";
      if(code){
        if(context.model==="esp"&&["arduino","platformio"].includes(context.environment)){
          if(code.label===code.file)code.label=plan?.name||"烧录程序";
          const error=validateCandidate(code,verified);
          if(error){
            code.incompatible=error;
            code.warning="网页预检未通过。"+error;
            answer.text="这份草稿未通过网页检查，原程序已保留。"+error;
          }else{
            code.review=(answer.repaired?"已自动修正一次 · ":"")+(parseExample(code.content).kind==="sketch"?"网页短时试运行通过":"内置程序预检通过")+
              (previousCode.trim()?" · "+sourceChangeSummary(previousCode,code.content):"");
          }
        }else if(chipLab?.active()){
          try{chipLab.compile(code.content);code.review="本课配置检查通过，运行前请检查接线。"}
          catch(e){code.warning=code.incompatible=e.message}
        }else code.warning="请下载后在对应的开发环境验证，网页不运行此语言或板型。";
        if(code.identity===activeDraft&&!changed){
          const warning=hwChecks(code).issues[0];
          if(warning){pinWarning=warning;code.warning=[warning,code.warning].filter(Boolean).join(" ");}
        }
        programOrigins.set(code,previousCode);
        saveProgram(code);
      }
      appendAssistantMessage("assistant",{...answer,code,retryQuestion:offline?question:null});
      if(auto&&!intent.code&&!intent.inventory&&!intent.env&&!specified&&answer.routeReview&&!assistantPanel.hidden&&!chipLab)wireCoach.show(question,remoteLines);
      if(assistantPanel.hidden)assistantToggle.dataset.newReply="";
      const brief=answer.text+(answer.inventory?.length?"\n"+answer.inventory.map(p=>p.key+" × "+p.qty).join(", "):"")+
        (answer.connections?.length?"\n"+answer.connections.map(l=>l.text||l).join("\n"):"");
      if(!offline)assistantHistory.push({role:"user",content:question},{role:"assistant",content:brief.slice(0,1600)});
      if(assistantHistory.length>12)assistantHistory.splice(0,2);
      assistantStatus("");
      if(code&&!code.incompatible&&shouldWrite&&!offline&&!pinWarning&&!changed&&editor.value===previousCode&&activeDraft===context.identity)writeAssistantCode(code);
    }catch(e){
      assistantStatus("没能整理出完整方案，请补充主控型号和期望的效果后重试。");
    }finally{
      send.disabled=false;
      assistantToggle.removeAttribute("data-thinking");assistantPanel.removeAttribute("data-thinking");
    }
  }

  function setupWorkbenchAssistant(){
    setupAssistantPet();
    find("[data-assistant-close]").onclick=()=>toggleAssistant(false);
    find("[data-assistant-context]").onclick=()=>askAssistant("查看当前画布上的器件和导线");
    find("[data-file-dismiss]").onclick=()=>fileViewer.close();
    fileButton.onclick=()=>{fileViewer.close();writeAssistantCode(viewedProgram);};
    find("[data-file-download]").onclick=()=>download(viewedProgram.content,viewedProgram.file.split("/").pop());
    assistantPanel.addEventListener("keydown",event=>{
      if(event.key==="Escape"&&!event.isComposing){event.preventDefault();event.stopPropagation();toggleAssistant(false);}
    });
    assistantQuestion.addEventListener("keydown",event=>{
      if(event.key==="Enter"&&!event.shiftKey&&!event.isComposing&&event.keyCode!==229){
        event.preventDefault();assistantForm.requestSubmit();
      }
    });
    assistantForm.onsubmit=event=>{event.preventDefault();askAssistant(assistantQuestion.value.trim());};
    for(const prompt of assistantPanel.querySelectorAll("[data-assistant-prompt]")){
      prompt.onclick=()=>{
        const goal=assistantQuestion.value.trim();
        const text=prompt.dataset.assistantPrompt;
        if(!goal)return askAssistant(text);
        const request=goal+"\n"+(text.includes("生成代码文件")?"请按当前接线和原程序修改代码，保留其他功能，先预览。":text);
        if(request.length>1600)return assistantStatus("需求较长，请精简后再发送。");
        askAssistant(request);
      };
    }
    assistantUndo.onclick=()=>{
      const backup=assistantBackups.get(activeDraft);
      if(!backup||editor.value!==backup.inserted)return;
      assistantBackups.delete(activeDraft);editor.value=backup.previous;
      editor.dispatchEvent(new Event("input",{bubbles:true}));log("已恢复助手写入前的代码。");editor.focus({preventScroll:true});
    };
    root.addEventListener("workbench-assistant-provider",({detail})=>{
      assistantProvider=detail;
      find("[data-assistant-mode]").hidden=!!detail;
    });
  }
  function restoreProgram(){
    if(!hosted||!owner||!lastAssistantCode)return;
    try{
      appendAssistantMessage("assistant",{text:"本项目上次生成的文件",code:lastAssistantCode});
    }catch{}
  }

