  // A composition describes the initial layout only. Runtime I/O always goes through the live nets.
  const inputs = {
    pot10k:["旋钮电位器","旋转调节","analogRead(34)",4095],
    wifi:["Wi-Fi 遥控","连接虚拟热点后发送一个字节","wifiByte",255],
    ble:["蓝牙遥控","连接虚拟 HM-10 后发送一个字节","bleByte",255],
    button6:["轻触按键","按下或松开","!digitalRead(27)",1],
    ldr:["光敏电阻","改变环境光","analogRead(34)",4095],
    water:["水位传感器","调节水位","analogRead(34)",4095],
    soil:["土壤湿度","调节湿度，湿度越高读数越低","analogRead(34)",4095],
    pir:["人体感应","模拟有人经过","digitalRead(27)",1],
    dht11:["环境温度","调节温度","sensor.readTemperature()",50],
    humidity:["空气湿度","调节湿度","sensor.readHumidity()",100],
    "line-sensor":["红外反射","切换深浅表面","!digitalRead(27)",1],
    clock:["循环定时","每秒切换","(millis() / 1000) % 2",1]
  };
  const outputs = {
    servo:["微型舵机","转动角度"],redled:["红光 LED","改变亮度"],"white-led":["白光 LED","改变亮度"],
    ps1240:["无源蜂鸣器","改变音调"],tt:["直流减速电机","调整转速"],oled:["OLED 显示屏","显示读数"],
    serial:["串口监视器","打印读数"]
  };
  const inputPhoto = (key) => ({wifi:"esp",ble:"hm10",clock:"esp",humidity:"dht11"}[key] || key);
  const outputPhoto = (key) => key === "serial" ? "esp" : key;
  function stepperCircuit(){
    return {
      name:"步进电机正反转",example:"stepper",brand:"ESP32 · A4988 · NEMA 17",
      note:"点击「烧录并运行」，观察轴上的标记。每 4 秒换向，仿真按整步计算。",
      devices:[["esp",0,0],["a4988",365,126],["nema17",720,-8],["dc12",695,341]],
      wires:[
        ...[["D19","DIR"],["D18","STEP"],["GND-R","EN"],["3V3","RST"],["3V3","SLP"],["3V3","VDD"],["GND-R","GND"]].map(([pin,pad])=>["esp",pin,"a4988",pad]),
        ...["A+","A-","B+","B-"].map((pad,i)=>["a4988",["1A","1B","2A","2B"][i],"nema17",pad]),
        ["a4988","VMOT","dc12","+ 正极"],["a4988","GND-M","dc12","− 负极"]
      ],
      source:[
        "// 整步演示 · 200 步为一圈，每 4 秒改变方向",
        "const int STEP_PIN = 18;","const int DIR_PIN = 19;","",
        "void setup() {","  pinMode(STEP_PIN, OUTPUT);","  pinMode(DIR_PIN, OUTPUT);","}","",
        "void loop() {","  int forward = (millis() / 4000) % 2 == 0;",
        "  digitalWrite(DIR_PIN, forward);","  digitalWrite(STEP_PIN, HIGH);","  delay(40);",
        "  digitalWrite(STEP_PIN, LOW);","  delay(40);","}"
      ].join("\n")
    };
  }
  function createCircuit(input,output) {
    const [name,,read,maximum] = inputs[input];
    const [actuator] = outputs[output];
    const devices = [["esp",252,40]], wires = [];
    const add = (key,x,y) => devices.push([key,x,y]);
    const wire = (a,ap,b,bp) => wires.push([a,ap,b,bp]);
    const board = (ap,b,bp) => wire("esp",ap,b,bp);
    const includes = [], setup = ["Serial.begin(115200);"], body = [];
    const key = inputPhoto(input);
    let receive="";
    if(input==="wifi"){
      includes.push("#include <WiFi.h>","#include <WiFiUdp.h>","WiFiUDP udp;","int wifiByte = 0;");
      setup.push('WiFi.softAP("Studio-Control");',"udp.begin(4210);");
      receive="if (udp.parsePacket()) { wifiByte = udp.read(); }";
    }else if(input==="ble"){
      add("hm10",-60,115);
      board("3V3","hm10","VCC");board("GND-L","hm10","GND");board("TX2","hm10","RX");board("RX2","hm10","TX");
      includes.push("int bleByte = 0;");setup.push("Serial2.begin(9600, SERIAL_8N1, 16, 17);");
      receive="if (Serial2.available()) { bleByte = Serial2.read(); Serial2.println(bleByte); }";
    }else if (key==="water"||key==="soil"){
      const [,sig,,vcc,gnd]=models.get(key).signal;
      add(key,key==="soil"?-35:0,85);
      board("3V3",key,vcc); board("GND-L",key,gnd); board("D34",key,sig);
    } else if (key === "pot10k") {
      add(key,20,104);
      board("GND-L",key,"GND"); board("D34",key,"SIG"); board("3V3",key,"VCC");
    } else if (key === "button6") {
      add(key,45,180);
      board("D27",key,"A2"); board("GND-L",key,"B2");
      setup.push("pinMode(27, INPUT_PULLUP);");
    } else if (key === "ldr") {
      add(key,55,42); add("resistor10k",22,267);
      board("3V3",key,"端子 1"); board("D34",key,"端子 2");
      wire(key,"端子 2","resistor10k","端子 1"); board("GND-L","resistor10k","端子 2");
    } else if (key === "pir" || key === "line-sensor") {
      add(key,55,106);
      board("3V3",key,"VCC"); board("GND-L",key,"GND"); board("D27",key,key==="pir"?"OUT":"DO");
      setup.push("pinMode(27, INPUT);");
    } else if (key === "dht11") {
      add(key,18,88); add("resistor10k",24,267);
      board("3V3",key,"VDD"); board("GND-L",key,"GND"); board("D27",key,"DATA");
      wire(key,"DATA","resistor10k","端子 1"); wire(key,"VDD","resistor10k","端子 2");
      includes.push("#include <DHT.h>","DHT sensor(27, DHT11);");
      setup.push("sensor.begin();");
    }
    body.push("// " + name + " → " + actuator, (key==="dht11"?"float":"int")+" value = " + read + ";","Serial.println(value);");
    const mapTo = n => "map(value, 0, " + maximum + ", 0, " + n + ")";
    if (output === "servo") {
      add("servo",605,65); add("usb5v",634,293);
      board("D18",output,"PWM 橙线"); board("GND-R","usb5v","GND");
      wire("usb5v","5V",output,"VCC 红线"); wire("usb5v","GND",output,"GND 棕线");
      includes.push("#include <ESP32Servo.h>","Servo arm;");
      setup.push("arm.attach(18);");
      body.push("arm.write(" + mapTo(180) + ");");
    } else if (output === "redled" || output === "white-led") {
      add("resistor220",595,65); add(output,638,218);
      board("D18","resistor220","端子 1"); wire("resistor220","端子 2",output,"A 阳极"); board("GND-R",output,"K 阴极");
      setup.push("pinMode(18, OUTPUT);");
      body.push(maximum===1 ? "digitalWrite(18, value);" : "analogWrite(18, " + mapTo(255) + ");");
    } else if (output === "ps1240") {
      add(output,632,152); board("D18",output,"端子 1"); board("GND-R",output,"端子 2");
      setup.push("pinMode(18, OUTPUT);");
      body.push("if (value > 0) {","  tone(18, 220 + " + mapTo(660) + ");","} else {","  noTone(18);","}");
    } else if (output === "tt") {
      add("drv8833",625,24); add("tt",608,214); add("usb5v",646,327);
      board("D18","drv8833","AIN1"); board("GND-R","drv8833","AIN2");
      board("GND-R","drv8833","GND"); wire("usb5v","GND","drv8833","GND"); wire("usb5v","5V","drv8833","VM");
      wire("drv8833","AOUT1","tt","M1 红线"); wire("drv8833","AOUT2","tt","M2 黑线");
      setup.push("pinMode(18, OUTPUT);"); body.push("analogWrite(18, " + mapTo(255) + ");");
    } else if (output === "oled") {
      add("oled",614,136);
      board("D21",output,"SDA");board("D22",output,"SCL");board("GND-R",output,"GND");board("3V3",output,"VCC");
      includes.push("#include <Wire.h>","#include <Adafruit_GFX.h>","#include <Adafruit_SSD1306.h>",
        "Adafruit_SSD1306 screen(128, 64, &Wire, -1);");
      setup.push("Wire.begin(21, 22);","screen.begin(SSD1306_SWITCHCAPVCC, 0x3C);","screen.setTextColor(SSD1306_WHITE);","screen.setTextSize(2);");
      body.push("screen.clearDisplay();","screen.setCursor(0, 0);",'screen.println("Value");',"screen.println(value);","screen.display();");
    }
    body.push(key === "dht11" ? "delay(2000);" : "delay(50);");
    const loop=receive?[receive,...body]:body;
    const source = [...includes,"","void setup() {",...setup.map(line=>"  "+line),"}","","void loop() {",...loop.map(line=>"  "+line),"}",""].join("\n").trimStart();
    return {name:name+" · "+actuator,brand:name+" → "+actuator,source,devices,wires,input,output,includes,setup,body,receive,
      note:"点击「烧录并运行」，"+inputs[input][1]+"，观察"+actuator+"。"};
  }

  function validateRules(rules) {
    if (!Array.isArray(rules) || !rules.length || rules.length>4) throw new Error("每个自动生成的项目支持 1 到 4 路联动。");
    let displays=0;
    for(const r of rules){
      if (!r || typeof r.input!=="string" || !Object.hasOwn(inputs,r.input) ||
        typeof r.output!=="string" || !Object.hasOwn(outputs,r.output) ||
        !["follow","above","below"].includes(r.condition)||!Number.isInteger(r.threshold)||r.threshold<0||r.threshold>inputs[r.input][3]) throw new Error("请检查联动类型和阈值范围。");
      if (r.output==="oled" && ++displays>1) throw new Error("自动接线只分配一个 0x3C 地址，请把另一块屏改成串口监视器。");
    }
  }
  function combineCircuits(rules) {
    validateRules(rules);
    const devices=[["esp",310,0,"esp"]], wires=[],sources=new Map(),headers=new Set(),globals=new Set(),setup=new Set(),code=[];
    const inputPins=[27,26,14,13],analogPins=[34,35,32,33],outputPins=[18,19,23,25];
    let topIn=0,topOut=0;
    rules.forEach(({input,output,condition,threshold},index)=>{
      const channel=createCircuit(input,output);
      const type=input==="wifi"?"wifi":inputPhoto(input),n=index+1;
      const fresh=!sources.has(type);
      const analog=["ldr","pot10k","water","soil"].includes(type);
      if (fresh) sources.set(type,{prefix:"input-"+n+"-",pin:analog?analogPins.shift():inputPins.shift()});
      const src=sources.get(type),outPin=outputPins[index];
      const side=k=>k==="esp" ? "board" : k===type||k==="resistor10k"?"in":"out";
      const id=k=>k==="esp"?k:(side(k)==="in"?src.prefix:"out-"+n+"-")+k;
      for(const lane of ["in","out"]){
        if(lane==="in"&&!fresh)continue;
        const items=channel.devices.filter(([k])=>side(k)===lane);
        if(!items.length)continue;
        const yMin=Math.min(...items.map(([,x,y])=>y)),yEnd=Math.max(...items.map(([k,x,y])=>y+models.get(k).height));
        const offset=(lane==="in"?topIn:topOut)-yMin;
        for(const [k,x,y] of items) devices.push([k,x+(lane==="in"?0:130),y+offset,id(k)]);
        if(lane==="in")topIn+=yEnd-yMin+74;
        else topOut+=yEnd-yMin+74;
      }
      for (const [a,ap,b,bp] of channel.wires) {
        if (!fresh && (side(a)==="in"||side(b)==="in"))continue;
        const pad=a==="esp"?({D18:"D"+outPin,D27:"D"+src.pin,D34:"D"+src.pin}[ap]||ap):ap;
        wires.push([id(a),pad,id(b),bp]);
      }
      const remap=line=>line.replace(/\b18\b/g,String(outPin)).replace(/\b(27|34)\b/g,String(src.pin)).replace(/\barm\b/g,"arm"+n).replace(/\bvalue\b/g,"value"+n);
      channel.includes.forEach(line=>(line.startsWith("#")?headers:globals).add(remap(line)));
      channel.setup.forEach(line=>setup.add(remap(line)));
      const lines=channel.body.slice(0,-1).map(remap);
      if(condition!=="follow") {
        const max=inputs[input][3];
        lines.splice(3,0,"value"+n+" = value"+n+(condition==="above"?" >= ":" < ")+threshold+" ? "+max+" : 0;");
      }
      lines.splice(2,0,'Serial.print("CH'+n+' = ");');
      if(fresh&&channel.receive)code.push(channel.receive);
      code.push(...lines,"");
    });
    const height=Math.max(topIn,topOut,497);
    for(const d of devices) d[2]+=Math.round((height-(d[0]==="esp"?497:d[3].startsWith("input")?topIn:topOut))/2);
    const source=[...headers,...globals,"","void setup() {",...[...setup].map(s=>"  "+s),"}","","void loop() {",...code.map(s=>s?"  "+s:""),"  delay(50);","}",""].join("\n").trimStart();
    return {name:rules.length+" 路联动项目",brand:"ESP32 · 自由创作",rules,devices,wires,source,
      note:"已分配 GPIO 和连接导线。点击「烧录并运行」，调节输入查看各路输出。"};
  }

  // Small allowlisted Arduino interpreter. No dynamic JavaScript or access to browser globals.
  function readSketch(source) {
    const unsupported = msg => { throw new Error(msg + "。完整 C++ 工程需要外部编译工具链。"); };
    if (source.length > 40000) unsupported("程序过长");
    const cleaned = source.replace(/"(?:\\.|[^"\\])*"|\/\/[^\n]*|\/\*[\s\S]*?\*\//g,s=>s.startsWith("/") ? s.replace(/[^\n]/g," ") : s)
      .replace(/^\s*#include\s*[<"](Arduino|WiFi|WiFiUdp|Wire|SPI|mcp_can|Adafruit_PN532|Adafruit_GFX|Adafruit_SSD1306|DHT|ESP32Servo|Servo|TinyGPSPlus|TinyGPS\+\+|HardwareSerial|Adafruit_PWMServoDriver|Adafruit_BME280|Adafruit_BMP280|Adafruit_SHT31|Adafruit_Sensor|BH1750|AHTxx|TM1637Display|LedControl)\.h[>"]/gm, s=>s.replace(/[^\n]/g," "))
      .replace(/^([ \t]*)#define\s+(\w+)[ \t]+(0x[\da-fA-F]+|\d+)[ \t]*$/gm,"$1const int $2 = $3;")
      .replace(/"(?:\\.|[^"\\])*"|'(\\[nrt]|[^'\\])'/g,(s,c)=>c===undefined?s:String(JSON.parse('"'+c.replace('"','\\"')+'"').charCodeAt(0)));
    const tokens = [...cleaned.matchAll(/"(?:\\.|[^"\\])*"|0x[\da-f]+|0b[01]+|\d+(?:\.\d+)?|[a-z_]\w*(?:\.[a-z_]\w*)*|==|!=|>=|<=|&&|\|\||\S/gi)];
    let pos = 0;
    const peek = () => tokens[pos]?.[0];
    const fail = message => unsupported("第 "+cleaned.slice(0,tokens[pos]?.index ?? cleaned.length).split("\n").length+" 行，"+message);
    function take(t) { if (peek()!==t) return false; pos++; return true; }
    function need(t) { if (!take(t)) fail("需要 "+t+"，遇到 "+(peek()||"结尾")); }
    function identifier() { if (!/^[a-z_]\w*$/i.test(peek()||"")) fail("需要变量名"); return tokens[pos++][0]; }
    const precedence = new Map([["||",1],["&&",2],["==",3],["!=",3],["<",4],[">",4],["<=",4],[">=",4],["+",5],["-",5],["*",6],["/",6],["%",6]]);
    const functions = new Map(Object.entries({digitalRead:1,analogRead:1,millis:0,micros:0,map:5,constrain:3,abs:1,min:2,max:2,
      digitalWrite:2,analogWrite:2,pinMode:2,delay:1,delayMicroseconds:1,tone:2,noTone:1,"Serial.begin":1,"Serial.println":[0,1,2],"Serial.print":[1,2],"Serial.write":1,"Wire.begin":[0,2]}));
    const drivers=new Map();
    const register=(type,name,args)=>{
      if(drivers.has(name))fail("重复声明 "+name);
      drivers.set(name,{type,args});
      for(const [method,count] of Object.entries(ioDrivers[type].methods))functions.set(name+"."+method,count);
    };
    register("HardwareSerial","Serial1",[{literal:1}]);
    register("WiFiAP","WiFi",[]);
    register("HardwareSerial","Serial2",[{literal:2}]);
    register("WireBus","Wire",[]);
    functions.set("String",1);functions.set("SPI.begin",0);
    const constants = {HIGH:1,LOW:0,true:1,false:0,OUTPUT:1,INPUT:0,INPUT_PULLUP:2,INPUT_PULLDOWN:3,LED_BUILTIN:2,PI:Math.PI,TWO_PI:2*Math.PI,
      SSD1306_WHITE:1,SSD1306_SWITCHCAPVCC:2,DHT11:11,DHT22:22,DHT21:21,AM2301:21,DHT_TYPE_22:22,
      SERIAL_8N1:0x800001c,AHTXX_ADDRESS_X38:56,AHT1x_SENSOR:1,AHT2x_SENSOR:2,
      PN532_MIFARE_ISO14443A:0,CAN_OK:0,CAN_MSGAVAIL:3,CAN_NOMSG:4,MCP_ANY:3,MCP_NORMAL:0,
      CAN_125KBPS:125,CAN_250KBPS:250,CAN_500KBPS:500,CAN_1000KBPS:1000,MCP_8MHZ:8,MCP_16MHZ:16};
    const names = new Set(Object.keys(constants));
    const servos = new Set(),sensors = new Map();
    let screen = "";
    const declared = key => { if (!names.has(key)) fail("未声明的变量 "+key); };
    function expression(min = 0) {
      const t = peek();
      if (!t) fail("缺少表达式");
      pos++;
      let tree;
      if (t==="(") { tree=expression(); need(")"); }
      else if (t==="!"||t==="-") tree={unary:t,arg:expression(7)};
      else if (t==="&"){const name=identifier();declared(name);tree={reference:name};}
      else if (/^\d/.test(t)) tree={literal:Number(t)};
      else if (t[0]==='"') tree={literal:JSON.parse(t)};
      else if (take("(")) {
        if (!functions.has(t)) fail("尚不支持 "+t+"()");
        const args=[];
        if (peek()!==")") do { args.push(expression()); } while (take(","));
        need(")");
        if (![functions.get(t)].flat().includes(args.length)) fail(t+" 的参数数量不匹配");
        tree={call:t,args};
      } else {
        declared(t);tree={variable:t};
        if(take("[")){tree.index=expression();need("]");}
      }
      while (precedence.has(peek()) && precedence.get(peek())>=min) {
        const op=tokens[pos++][0];
        tree={op,left:tree,right:expression(precedence.get(op)+1)};
      }
      if (!min && take("?")) {const yes=expression(); need(":"); tree={test:tree,yes,no:expression()};}
      return tree;
    }
    const commands=[], sections={};
    function statement() {
      if (take("{")) { while (!take("}")) statement(); return; }
      if(take("return")){
        if(sections.setup===undefined)fail("return 必须在函数内");
        need(";");commands.push({endFunction:true});return;
      }
      if(take("while")){
        need("(");const test=expression();need(")");
        const start=commands.length;
        const branch={test};commands.push(branch);statement();
        commands.push({to:start});branch.to=commands.length;return;
      }
      if (take("if")) {
        need("("); const test=expression(); need(")");
        const branch={test}; commands.push(branch); statement();
        if (take("else")) {
          const jump={}; commands.push(jump); branch.to=commands.length;
          statement(); jump.to=commands.length;
        } else branch.to=commands.length;
        return;
      }
      if(Object.hasOwn(ioDrivers,peek())&&peek()!=="WireBus"){
        const type=identifier(),name=identifier(),args=[];
        if(take("="))need(type);
        if(take("(")){
          if(peek()!==")")do{args.push(expression());}while(take(","));
          need(")");
        }
        if(!ioDrivers[type].params.includes(args.length))fail(type+" 构造参数不匹配");
        register(type,name,args);
        commands.push({init:name});
      }else if (take("Servo")) {
        const obj=identifier(); servos.add(obj); functions.set(obj+".attach",1); functions.set(obj+".write",1);
      } else if (take("DHT")) {
        const obj=identifier(); need("("); const pin=expression(); need(","); const type=expression(); need(")");
        sensors.set(obj,{pin,type});
        for (const f of ["begin","readTemperature","readHumidity"]) functions.set(obj+"."+f,0);
      } else if (take("Adafruit_SSD1306")) {
        screen=identifier(); need("("); need("128");need(",");need("64");need(",");need("&");need("Wire");need(",");need("-");need("1");need(")");
        for (const [key,count] of Object.entries({begin:2,setTextSize:1,setTextColor:1,setCursor:2,clearDisplay:0,print:[1,2],println:[1,2],display:0})) functions.set(screen+"."+key,count);
      } else if (["const","unsigned","int","long","float","bool","byte","uint32_t","uint8_t","uint16_t","int16_t","String","double"].includes(peek())) {
        take("const");take("unsigned");
        const type=identifier();
        if (!["int","long","float","bool","byte","uint32_t","uint8_t","uint16_t","int16_t","String","double"].includes(type)) fail("不支持类型 "+type);
        do {
          const name=identifier(); names.add(name);
          if(take("[")){
            const count=Number(peek());pos++;need("]");
            if(!Number.isInteger(count)||count<1||count>64)fail("缓冲区长度应为 1–64");
            const items=[];
            if(take("=")){
              need("{");if(peek()!=="}")do{items.push(expression());}while(take(","));need("}");
              if(items.length>count)fail("缓冲区初始值过多");
            }
            commands.push({set:name,expr:{count,items}});
          }else commands.push({set:name,expr:take("=")?expression():{literal:0}});
        } while (take(","));
      } else if(tokens[pos+1]?.[0]==="["){
        const name=identifier();declared(name);need("[");const index=expression();need("]");need("=");
        commands.push({set:name,index,expr:expression()});
      } else if (tokens[pos+1]?.[0]==="=") {
        const name=identifier(); declared(name);need("="); commands.push({set:name,expr:expression()});
      } else {
        const expr=expression();
        if (!expr.call) fail("需要函数调用或赋值");
        commands.push({expr});
      }
      need(";");
    }
    while (pos<tokens.length) {
      if (!take("void")) { if (sections.setup!==undefined) fail("请将全局变量放在 setup 之前"); statement(); continue; }
      const key=identifier();
      if (key!==(sections.setup===undefined?"setup":"loop") || sections[key]!==undefined) fail("按顺序定义 setup 和 loop");
      need("(");need(")");
      sections[key]=commands.length;
      if (peek()!=="{") fail("需要函数体");
      statement();
    }
    if (sections.loop===undefined) fail("需要 void setup() 和 void loop()");
    return {source,ide:ide.value,kind:"sketch",running:false,commands,sections,constants,servos,sensors,screen,drivers};
  }

  function startSketch(board,config) {
    let virtual=stageClock,epoch=performance.now();
    const now=()=>virtual??performance.now()-epoch;
    const variables=new Map(Object.entries(config.constants)), modes=new Map(), attached=new Map();
    let pc=0,buffer="",serial="",timeUs=0,connected,onRise,moved;
    let loopDelayed=false,polling=false;
    function writeOutput(pin,level){
      const rising=level>=0.5&&!(config.levels[pin]>=0.5);
      config.levels[pin]=level;
      if(rising&&onRise?.(pin))moved=true;
    }
    Object.assign(config,{levels:{},tones:{},angles:{},serial:"程序运行中",value:"",readings:[],error:null,sda:null,scl:null});
    const pinFor = (n,input) => {
      const name = input && n===36 ? "VP" : input && n===39 ? "VN" : input ? carGpio(n) : getGpio(n);
      if (!name) throw new Error("GPIO "+n+" 无法用作"+(input?"输入":"输出"));
      return name;
    };
    const peripherals=setupPeripheralIO(board,config,pinFor,value);
    function readPin(n,analog) {
      const pin=pinFor(n,true);
      const has=(p,id,pad,target="GND-R")=>connected(p.id,id,pad,target);
      const match=(p,id)=>has(p,id,board,pin);
      const rail=(p,id)=>has(p,id,board,"3V3");
      const low=(p,id)=>has(p,id,board);
      if (connected(board,pin,board,"GND-R")) return 0;
      if (connected(board,pin,board,"3V3")) return analog?4095:1;
      for (const p of parts.values()) {
        const key=p.model.key;
        let v;
        const spec=globalThis.deviceSpecs?.[key];
        if(spec?.thermal&&analog&&match(p,"OUT")&&low(p,"GND")){
          const supply=railVoltage(connected,powerSources(),p.id,"VCC","GND");
          const measured=stageClimate.get(p.id);
          const volts=measured?measured.outV:spec.thermal.zero+24*spec.thermal.slope;
          if(supply>=spec.vmin&&supply<=spec.vmax&&Number.isFinite(volts))v=Math.max(0,Math.min(1,volts/3.3));
        }
        if(key==="plate-xy"&&rail(p,"3V3")&&low(p,"GND")){
          for(const pad of ["X","Z","HIT"])if(match(p,pad))v=stageLevels.get(p.id)?.[pad]??0;
        }
        if(p.model.signal){
          const [,ao,dout,vcc,gnd,supply,mode]=p.model.signal;
          if(((ao&&match(p,ao))||(dout&&match(p,dout))) && low(p,gnd) &&
            Math.abs(railVoltage(connected,powerSources(),p.id,vcc,gnd)-supply)<0.31){
            const sensed=stageLevels.get(p.id)??p.level;
            const level=mode==="binary"?Number(!!sensed):sensed/100;
            if(analog&&ao&&match(p,ao)&&p.calibration)return calibratedAdc(p.calibration,sensed);
            v=ao&&match(p,ao)?(mode==="reverse"?1-level:level):Number(level>=(p.params?.threshold??50)/100);
          }
        }
        if(p.model.encoder&&low(p,"GND")&&rail(p,"+")){
          const phase=[0,1,3,2][p.level%4];
          if(match(p,"CLK"))v=phase>>1;
          if(match(p,"DT"))v=phase&1;
          if(match(p,"SW"))v=Number(!p.pressed);
        }
        if (["digital","analog"].includes(p.model.behavior)) {
          const [[vcc],[gnd],[signal]]=p.model.contacts;
          if (rail(p,vcc)&&low(p,gnd)&&match(p,signal)) {
            const level=stageLevels.get(p.id)??p.level;
            if(analog&&p.calibration)return calibratedAdc(p.calibration,level);
            v=p.model.behavior==="digital"?Number(!!level):level/100;
          }
        }
        if (key==="pot10k" && match(p,"SIG")) {
          const value=stageLevels.get(p.id)??p.level;
          if (rail(p,"VCC")&&low(p,"GND")) v=value/100;
          if (rail(p,"GND")&&low(p,"VCC")) v=1-value/100;
        }
        if (key==="ldr") for (const [a,b] of [["端子 1","端子 2"],["端子 2","端子 1"]]) {
          if (!match(p,a)) continue;
          for (const r of parts.values()) if (r.model.key==="resistor10k") for (const [c,d] of [["端子 1","端子 2"],["端子 2","端子 1"]]) {
            if (!match(r,c)) continue;
            const ohms=100000*Math.pow(.005,(stageLevels.get(p.id)??p.level)/100);
            if (rail(p,b)&&low(r,d)) v=10000/(10000+ohms);
            if (low(p,b)&&rail(r,d)) v=ohms/(10000+ohms);
          }
        }
        if (key==="pir" && match(p,"OUT") && low(p,"GND") && rail(p,"VCC")) v=(stageLevels.get(p.id)??p.level)?1:0;
        if (key==="line-sensor" && match(p,"DO") && low(p,"GND") && rail(p,"VCC")) v=stageLevels.get(p.id)??((stageSurface??(find("[data-car-surface]").value==="dark"))?0:1);
        if (v!==undefined) return analog?Math.round(v*4095):Number(v>=.5);
      }
      if(analog&&stageAdc){const a=stageAdc(board,pin);if(a!=null)return a;}
      return modes.get(n)===2 ? (analog?4095:1) : 0;
    }
    function call(label,...args) {
      const [a,b,c,d,e]=args;
      const [obj,...path]=label.split("."),method=path.join(".");
      if(label==="String")return String(a);
      if(label==="SPI.begin")return 0;
      if(label==="Wire.begin"){config.sda=pinFor(a??21);config.scl=pinFor(b??22);if(config.sda===config.scl)throw new Error("SDA 与 SCL 不能使用同一个 GPIO");return 1;}
      if(config.drivers.has(obj))return peripherals.call(obj,method,args,connected);
      if (config.servos.has(obj)) {
        if (method==="attach") attached.set(obj,pinFor(a));
        else if (attached.has(obj)) config.angles[attached.get(obj)]=Math.max(0,Math.min(180,Math.round(a)));
        return 0;
      }
      if (config.sensors.has(obj) && method!=="begin") {
        const sensor=config.sensors.get(obj),type=value(sensor.type),pad=pinFor(value(sensor.pin),true);
        const ok=[...parts.values()].find(p=>p.model.key===({11:"dht11",21:"am2301",22:"dht22"})[type] && wired(board,p.id,{VDD:"3V3",GND:"GND",DATA:pad}));
        if (!ok) throw new Error("DHT"+type+" 无响应，请检查 3V3、GND 和 "+pad+"，再运行");
        if(stageClimate.has(ok.id))return stageClimate.get(ok.id)[method==="readHumidity"?"rh":"temp"];
        if(ok.params)return method==="readHumidity"?ok.params.rh:ok.params.temp;
        return find(method==="readHumidity"?"[data-weather-humidity]":"[data-weather-temperature]").valueAsNumber;
      }
      if (obj===config.screen) {
        if (method==="clearDisplay") buffer="";
        if (method==="print"||method==="println") buffer=(buffer+ioFormat(a,b)+(method==="println"?"\n":"")).slice(-128);
        if (method==="display") config.value=buffer.trimEnd();
        if (method==="begin"&&b!==60) throw new Error("此文字屏支持 0x3C");
        return 1;
      }
      switch(label){
        case "pinMode": pinFor(a,b!==1);modes.set(a,b);break;
        case "digitalRead": return readPin(a,false);
        case "analogRead": return readPin(a,true);
        case "digitalWrite": writeOutput(pinFor(a),Number(Boolean(b)));break;
        case "analogWrite": writeOutput(pinFor(a),Math.max(0,Math.min(255,b))/255);break;
        case "tone": config.tones[pinFor(a)]=Math.max(0,Math.min(20000,b));break;
        case "noTone": delete config.tones[pinFor(a)];break;
        case "millis": return Math.floor(timeUs/1000);
        case "micros": return timeUs>>>0;
        case "delay":
        case "delayMicroseconds": {
          if(!Number.isFinite(a)||a<0)throw new Error(label+" 延时必须为非负数");
          const duration=Math.min(3600000000,Math.trunc(a)*(label==="delay"?1000:1));
          timeUs+=duration;
          if(duration&&pc>config.sections.loop)loopDelayed=true;
          break;
        }
        case "map": if (b===c) throw new Error("map 输入范围不能为零"); return Math.trunc((a-b)*(e-d)/(c-b))+d;
        case "constrain":return Math.max(b,Math.min(c,a));
        case "abs":return Math.abs(a);
        case "min":return Math.min(a,b);
        case "max":return Math.max(a,b);
        case "Serial.write":case "Serial.print":case "Serial.println":
          serial=(serial+(method==="write"?String.fromCharCode(a):ioFormat(a,b))).slice(-240);
          if(serial.trim()){config.serial="串口 · "+serial.trim();config.readings=[["串口",serial.trim()]];}
          if(method==="println"||serial.endsWith("\n")) serial="";break;
      }
      return 0;
    }
    function arrayIndex(buffer,i){
      if(!(buffer instanceof Uint8Array)||!Number.isInteger(i)||i<0||i>=buffer.length)throw new Error("缓冲区下标越界");
      return i;
    }
    function value(t) {
      if ("literal" in t) return t.literal;
      if(t.reference)return {save:n=>variables.set(t.reference,n)};
      if(t.items){const arr=new Uint8Array(t.count);arr.set(t.items.map(value));return arr;}
      if(t.variable){
        const v=variables.get(t.variable);
        return t.index?v[arrayIndex(v,value(t.index))]:v;
      }
      if (t.unary) return t.unary==="!" ? Number(!value(t.arg)) : -value(t.arg);
      if (t.test) return value(t.test)?value(t.yes):value(t.no);
      if (t.call) return call(t.call,...t.args.map(value));
      const a=value(t.left);
      if (t.op==="&&") return Number(Boolean(a&&value(t.right)));
      if (t.op==="||") return Number(Boolean(a||value(t.right)));
      const b=value(t.right);
      if(t.op==="+"&&(typeof a==="string"||typeof b==="string"))return String(a+b).slice(0,512);
      if (typeof a!=="number"||typeof b!=="number") throw new Error("运算仅支持数值");
      if ((t.op==="/"||t.op==="%")&&!b) throw new Error("除数不能为零");
      return {"+":a+b,"-":a-b,"*":a*b,"/":Math.trunc(a/b),"%":a%b,"==":+(a===b),"!=":+(a!==b),">":+(a>b),"<":+(a<b),">=":+(a>=b),"<=":+(a<=b)}[t.op];
    }
    const step = () => {
      // The browser timer only schedules rendering. Keep all delay deadlines
      // on the same integer microsecond clock in the bench and the 3D stage.
      const until=Math.floor(now()*1000);
      if(timeUs>until)return;
      if(polling){timeUs=until;polling=false;}
      try {
        connected=circuitGraph();
        onRise=stepperOutputs(board,connected);
        moved=false;
        const before=JSON.stringify([config.levels,config.tones,config.angles,config.serial,config.value]);
        let uninterrupted=0,previousUs=timeUs;
        for (let n=0;timeUs<=until;n++) {
          if(pc===config.commands.length){
            pc=config.sections.loop;
            if(!loopDelayed){polling=true;break;}
            loopDelayed=false;
            continue;
          }
          if(previousUs!==timeUs){uninterrupted=0;previousUs=timeUs;}
          if(++uninterrupted>2000)throw new Error("单轮指令过多");
          if(n>=50000)throw new Error("当前脉冲频率或积压指令超过仿真处理能力，请降低频率后重试");
          const cmd=config.commands[pc++];
          if(cmd.endFunction){pc=pc<=config.sections.loop?config.sections.loop:config.commands.length;continue;}
          if(cmd.init){peripherals.init(cmd.init);continue;}
          if (cmd.to!==undefined) { if (!cmd.test||!value(cmd.test)) pc=cmd.to; continue; }
          const result=value(cmd.expr);
          if(cmd.index){
            const buf=variables.get(cmd.set);buf[arrayIndex(buf,value(cmd.index))]=result;
          }else if (cmd.set) variables.set(cmd.set,result);
        }
        if (moved || peripherals.changed || before!==JSON.stringify([config.levels,config.tones,config.angles,config.serial,config.value])) {
          peripherals.changed=false;updateDisplays();
        }
      } catch(error) {
        stopFirmware(config);renderFirmware();updateDisplays();log(error.message);
      }
    };
    config.physicsTick=ms=>{virtual=ms;step();};
    config.transferClock=sync=>{
      if(sync){clearInterval(config.timer);return virtual=Math.floor(now());}
      epoch=performance.now()-virtual;virtual=null;config.timer=setInterval(step,25);
    };
    if(virtual===null)config.timer=setInterval(step,25);
    step();
  }
