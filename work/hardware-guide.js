  // The guide reads the file locally. It never loads libraries or runs source.
  function syncLanguage(compatible) {
    const select=find("[data-language]");
    const choices=[...new Set(compatible.map(id=>environments[id].language))];
    select.replaceChildren(...choices.map(lang=>new Option(lang,lang)));
    if(choices.length)select.value=environments[ide.value].language;
    else select.add(new Option("请先选择主控",""));
    select.disabled=!choices.length;
    find("[data-hardware]").disabled=!choices.length;
    select.title=choices.length?"切换语言会选择对应的开发环境，并保留当前草稿":"请先选择主控";
  }

  const knownHeaders={
    "Adafruit_SSD1306.h":"Adafruit SSD1306","Adafruit_GFX.h":"Adafruit GFX Library",
    "Adafruit_Sensor.h":"Adafruit Unified Sensor","Adafruit_I2CDevice.h":"Adafruit BusIO",
    "DHT.h":"DHT sensor library","DHT_U.h":"DHT sensor library",
    "Adafruit_BME280.h":"Adafruit BME280 Library","Adafruit_BMP280.h":"Adafruit BMP280 Library",
    "BH1750.h":"BH1750","AHTxx.h":"AHTxx","Adafruit_SHT31.h":"Adafruit SHT31 Library",
    "Adafruit_MPU6050.h":"Adafruit MPU6050","Adafruit_NeoPixel.h":"Adafruit NeoPixel",
    "Adafruit_PWMServoDriver.h":"Adafruit PWM Servo Driver Library","Adafruit_PN532.h":"Adafruit PN532",
    "Adafruit_ST7735.h":"Adafruit ST7735 and ST7789 Library","Adafruit_ST7789.h":"Adafruit ST7735 and ST7789 Library",
    "Adafruit_ILI9341.h":"Adafruit ILI9341","Adafruit_VL53L0X.h":"Adafruit_VL53L0X","VL53L0X.h":"VL53L0X",
    "TinyGPS++.h":"TinyGPSPlus","TinyGPSPlus.h":"TinyGPSPlus","ArduCAM.h":"ArduCAM",
    "mcp_can.h":"mcp_can","ESP32Servo.h":"ESP32Servo","ArduinoJson.h":"ArduinoJson",
    "LedControl.h":"LedControl","TM1637Display.h":"TM1637","PubSubClient.h":"PubSubClient",
    "FastLED.h":"FastLED","U8g2lib.h":"U8g2","RTClib.h":"RTClib","MFRC522.h":"MFRC522",
    "OneWire.h":"OneWire","DallasTemperature.h":"DallasTemperature","AccelStepper.h":"AccelStepper",
    "Servo.h":"Servo","LiquidCrystal.h":"LiquidCrystal","IRremote.hpp":"IRremote","SD.h":"SD"
  };
  const commonDeps={
    "Adafruit_VL53L0X":["Adafruit SSD1306","Adafruit GFX Library"],
    "Adafruit SSD1306":["Adafruit GFX Library"],"Adafruit GFX Library":["Adafruit BusIO"],
    "DHT sensor library":["Adafruit Unified Sensor"],"Adafruit BME280 Library":["Adafruit Unified Sensor","Adafruit BusIO"]
  };
  const hwGet=(obj,key)=>obj&&Object.hasOwn(obj,key)?obj[key]:undefined;
  function hwStrip(source,py=false) {
    // Keep quoted include paths but ignore commented imports.
    return py?source.replace(/'''[\s\S]*?'''|"""[\s\S]*?"""|#[^\n]*/g,""):
      source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g," ");
  }
  function scanLibraries(code){
    const {content,environment:id,model}=code;
    const env=environments[id],py=env.file.endsWith(".py"),arduino=["arduino","platformio"].includes(id);
    const esp32=model==="esp"||/esp.?32|huzzah32/i.test(model+" "+code.board);
    const index=window.chipLibraryIndex;
    const list={install:new Map(),included:new Map(),verify:new Map(),suggested:new Map()};
    const add=(group,name,note="")=>{
      const records=list[group];
      if(!records.has(name))records.set(name,note);
    };
    const install=(name,reason)=>{
      if(list.install.has(name))return;
      add("install",name,reason);
      const meta=hwGet(index?.packages,name);
      if(esp32&&meta?.[1]&& !meta[1].split(",").some(arch=>["*","esp32"].includes(arch)))add("verify",name,"库索引未声明支持 ESP32，请核对版本或替代驱动");
      for(const dep of meta?.[0]||hwGet(commonDeps,name)||[])install(dep,name+" 的依赖");
    };
    const syntax=hwStrip(content,py);
    if(arduino)add("included",esp32?"ESP32 Arduino Core":"Arduino 板卡核心","先在开发环境中选择并安装目标板卡支持包");
    if(py){
      const micro=id==="micropython",circuit=id==="circuitpython";
      const names=new Set();
      for(const m of syntax.matchAll(/^\s*(?:from\s+([\w.]+)\s+import\b|import\s+([^\n;]+))/gm)){
        for(const item of (m[1]||m[2]).split(","))names.add(item.trim().split(/\s+/)[0]);
      }
      for(const module of names){
        const base=module.split(".")[0];
        if(/^(sys|time|os|math|json|gc|random|struct|io|re|binascii)$/.test(base)||
           micro&&/^(machine|micropython|utime|ujson|uos|ubinascii|ustruct|framebuf)$/.test(base)||
           micro&&esp32&&/^(dht|esp|esp32|network|bluetooth|espnow|neopixel)$/.test(base)||
           circuit&&/^(board|busio|digitalio|analogio|pwmio|microcontroller|supervisor|storage|displayio|usb_cdc)$/.test(base)||
           id==="linux"&&/^(datetime|threading|pathlib|asyncio|subprocess|typing|collections|socket|logging|urllib|queue|argparse|csv)$/.test(base)){
          add("included",module,id==="linux"?"Python 标准库":"通常随固件提供，以板上 import 测试为准");
        }else if(micro&&base==="ssd1306")add("install","ssd1306.py","MicroPython SSD1306 驱动，复制到板上 /lib，已内置时可跳过");
        else if(circuit&&/^adafruit_(dht|ssd1306|bus_device|framebuf|bme280|motor|servokit|pca9685)$/.test(base))
          add("install",base,"从对应固件主版本的 CircuitPython Library Bundle 复制模块和依赖到 CIRCUITPY/lib");
        else if(id==="linux"&&/^(gpiozero|smbus2|RPi\.GPIO|serial|PIL|cv2|numpy|requests|picamera2|spidev|paho\.mqtt\.client)$/.test(module))
          add("install",hwGet({serial:"pyserial",PIL:"Pillow",cv2:"opencv-python","paho.mqtt.client":"paho-mqtt"},module)||module,"提供 "+module+"，先检查系统预装包和板卡兼容性");
        else add("verify",module,"检查固件、项目本地文件或第三方包来源");
      }
    }else{
      for(const m of syntax.matchAll(/^\s*#\s*include\s*([<"])([^>"\r\n]+)[>"]/gm)){
        const h=m[2].trim(),core=esp32?"ESP32 Arduino Core":"Arduino 板卡核心";
        if(/^(?:assert|ctype|errno|float|inttypes|limits|math|stdbool|stdint|stdio|stddef|stdlib|string|time|stdarg|unistd|memory)\.h$|^(?:vector|iostream|algorithm|array|string|cmath|memory|functional|map|utility|cstdint|cstring|cstdio|cstdlib|chrono|thread)$/.test(h)){
          add("included",h,"工具链或系统头文件，需确认目标平台支持");continue;
        }
        if(arduino&&(/^(Arduino|SPI|Wire|EEPROM|WString|HardwareSerial|Stream|Print)\.h$/.test(h)||
            esp32&&/^(WiFi|WiFiClient|WiFiClientSecure|WiFiUdp|HTTPClient|WebServer|ArduinoOTA|ESPmDNS|BluetoothSerial|BLE\w+|Preferences|SD|SD_MMC|FS|SPIFFS|LittleFS|ESP|Update|esp_camera|esp_now|esp_wifi|esp_system|esp_sleep)\.h$/.test(h))){
          add("included",h,core+"，无需单独下载");continue;
        }
        if(arduino){
          if(h==="Servo.h"&&esp32){add("verify",h,"常见 Servo 库与部分 ESP32 核心不兼容，请核实 ESP32Servo 和对应 API");continue;}
          if(["MPU6050.h","LiquidCrystal_I2C.h","LoRa.h"].includes(h)){
            add("verify",h,"有同名或不同 API 的驱动，请按代码和作者选择");continue;
          }
          const mapped=hwGet(knownHeaders,h),matches=hwGet(index?.headers,h)||[];
          if(mapped||matches.length===1){install(mapped||matches[0],h+(mapped?(mapped==="DHT sensor library"?" · Adafruit":""):" · Arduino 索引匹配"));continue;}
          if(matches.length){add("verify",h,"存在多个匹配项，如 "+matches.slice(0,3).join("、"));continue;}
        }
        if(["espidf","pioEspidf"].includes(id)&&/^(?:driver\/|freertos\/|soc\/|hal\/|esp_(?:log|err|system|wifi|event|timer|netif|now|http_client|sleep|chip_info)\.h$|sdkconfig\.h$|nvs_flash\.h$)/.test(h)||
          ["cube","keil","iar","arm"].includes(id)&&/^(stm32\w+|cmsis\w*|core_cm\w+|main)\.h$/i.test(h)||
          id==="pico"&&/^(pico|hardware)\//.test(h)||["zephyr","nrf"].includes(id)&&/^zephyr\//.test(h)||
          ["avr","mplab","microchip"].includes(id)&&/^(avr|util)\//.test(h)){
          add("included",h,"由 SDK 或工程生成，请检查组件启用与链接配置");continue;
        }
        if(["espidf","pioEspidf"].includes(id)&&h==="esp_camera.h")install("espressif/esp32-camera","ESP-IDF 组件管理器 · "+h);
        else add("verify",h,m[1]==='"'?"请检查项目本地头文件或驱动包":"未确定提供该头文件的库，请核对厂商示例");
      }
    }
    if(arduino){
      // Header-free sketches still need a useful shopping list on real hardware.
      const declarations=syntax.replace(/^[ \t]*#[^\n]*|"(?:\\.|[^"\\])*"/gm,"");
      for(const [,type] of declarations.matchAll(/\b([A-Za-z_]\w*)\s+[A-Za-z_]\w*\s*[(;=]/g)){
        const header=({Servo:esp32?"ESP32Servo.h":"Servo.h",TinyGPSPlus:"TinyGPS++.h",MCP_CAN:"mcp_can.h",TM1637Display:"TM1637Display.h"})[type]||type+".h";
        const name=hwGet(knownHeaders,header);
        if(!name||list.install.has(name))continue;
        install(name,type+" 声明");
        add("verify",header,"按声明推断。实机源码请确认包含 #include <"+header+">");
      }
    }
    if(Array.isArray(code.dependencies))for(const d of code.dependencies.slice(0,24)){
      if(typeof d?.name!=="string"||!d.name.trim())continue;
      const normalized=n=>n.toLowerCase().replace(/\.h$|[\s_-]/g,"");
      if([...list.install.keys(),...list.included.keys()].some(n=>normalized(n)===normalized(d.name)))continue;
      add("suggested",d.name,typeof d.note==="string"?d.note:"");
    }
    return list;
  }


  function oledSetting(){
    return [...parts.values()].some(p=>p.model.key==="oled")?Number($("weather-address").value)===61?"0x3D":"0x3C":"";
  }
  function hwSignature(){
    const snapshot=JSON.stringify([[...parts.values()].map(p=>[p.id,p.model.key,p.model.spec,p.model.terminalNames,p.hardwareNote||"",p.calibration,p.measuredAddress,p.params?.address]),
      wires.map(pair=>pair.map(p=>p.key)),oledSetting()]);
    let hash=2166136261;
    for(let i=0;i<snapshot.length;i++)hash=Math.imul(hash^snapshot.charCodeAt(i),16777619);
    return (hash>>>0).toString(36);
  }
  function readHardwareCode(){
    const context=assistantEditorContext();
    if(!context)return null;
    const prev=lastAssistantCode;
    return prev&&prev.identity===context.identity&&prev.project===currentKey&&prev.model===context.model&&prev.content===editor.value?
      prev:{...context,content:editor.value};
  }
  function hwChecks(code){
    const board=parts.get(target.value),link=circuitGraph(),sources=powerSources(),all=[...parts.values()];
    const issues=new Set(),manual=new Set(),evidence=[];
    const topology=checkPresetWiring({devices:[],wires:[]});
    if(topology.items.length)issues.add(topology.text+" "+topology.items.join("、"));
    if(code.signature&&code.signature!==hwSignature())issues.add("生成程序后器件、接线或实测记录已变更，请核对引脚和阈值，按需重新生成。");
    if(wrongFileType(code))issues.add("源码语法与当前语言不符，请检查开发环境或文件类型。");
    if(!code.content.trim())issues.add("编辑区为空，尚无可核对的程序。");
    const py=code.file.endsWith(".py"),src=hwStrip(code.content,py);
    const constants=new Map();
    for(const m of src.matchAll(/(?:#\s*define\s+|\b(?:int|byte|uint8_t|auto|gpio_num_t)\s+|^\s*)(\w+)(?:\s*=\s*|[ \t]+)(?:GPIO_NUM_)?(0x[\da-f]+|\d+)\b/gim))constants.set(m[1],Number(m[2]));
    const value=v=>constants.get(v)??(/^(?:0x[\da-f]+|\d+)$/i.test(v)?Number(v):undefined);
    const eps=board?.model.key==="esp";
    const num=name=>hwGet({VP:36,VN:39,RX0:3,TX0:1,RX2:16,TX2:17},name)??(/^D\d+$/.test(name)?Number(name.slice(1)):null);
    const ports=eps?board.model.contacts.map(([pin])=>pin).filter(pin=>num(pin)!==null):[];
    const group=key=>all.filter(p=>p.model.key===key);
    const verify=(part,signal,expected,asInput=false)=>{
      if(!eps)return;
      const pins=ports.filter(pin=>link(part.id,signal,board.id,pin));
      const label=part.label+" · "+signal;
      if(!pins.length){issues.add(label+" 未直连当前 ESP32 的 GPIO，请核对中间电路。");return;}
      const actual=pins.map(pin=>"GPIO"+num(pin)).join("、");
      if(pins.length>1)issues.add(label+" 同时连到 "+actual+"，请排查误接。");
      if(expected!==undefined&&!pins.some(pin=>num(pin)===expected))issues.add(label+" 画布接 "+actual+"，程序指定 GPIO"+expected+"。");
      else evidence.push(label+" → "+actual+(expected===undefined?" · 需手动比对程序":" · 与程序声明一致"));
      if(!asInput&&signal!=="MISO"&&pins.some(pin=>num(pin)>=34))issues.add(label+" 接到了仅支持输入的 GPIO，无法驱动信号。");
    };
    if(eps){
      for(const pin of ports){
        const supply=sources.find(s=>s.volts>3.3&&link(board.id,pin,s.id,s.positive));
        if(supply)issues.add("GPIO"+num(pin)+" 与 "+supply.volts+" V 电源直连，请断开并核对输入电平。");
      }
      for(const m of src.matchAll(/\b(?:pinMode|Pin)\s*\(\s*(\w+)\s*,\s*(?:OUTPUT|Pin\.OUT)\b/g)){
        if([34,35,36,39].includes(value(m[1])))issues.add("GPIO"+value(m[1])+" 仅能输入，不能配置为输出。");
      }
      manual.add("这块 ESP32 使用 3.3 V 逻辑。核对启动配置脚、输入电平及总线的上拉电压，GPIO 不可直接输入 5 V。");
    }
    const wire=src.match(/\bWire\s*\.\s*begin\s*\(\s*(\w+)\s*,\s*(\w+)/);
    const spi=src.match(/\bSPI\s*\.\s*begin\s*\(\s*(\w+)\s*,\s*(\w+)\s*,\s*(\w+)/);
    const dht=src.match(/\bDHT\s+\w+\s*\(\s*(\w+)/)||src.match(/\bDHT(?:11|22)\s*\(\s*(?:machine\.)?Pin\s*\(\s*(\w+)/);
    const address=oledSetting(),busInfo=checkBuses(all,link,issues);
    const oneController=all.filter(canProgram).length===1;
    const analogReads=[...new Set([...src.matchAll(/\banalogRead\s*\(\s*(\w+)\s*\)/g)].map(m=>value(m[1])).filter(n=>n!==undefined))];
    const oneSensor=oneController&&all.filter(p=>adcEligible(p.model)||["pot10k","ldr"].includes(p.model.key)).length===1;
    const oneBus=oneController&&!/\b(?:Wire1|TwoWire)\b/.test(src)&&[...src.matchAll(/(?:\bWire\s*\.\s*begin\s*\(|\b(?:Soft)?I2C\s*\()/g)].length<=1;
    const defaultPins=/\bWire\s*\.\s*begin\s*\(\s*\)/.test(src);
    const sda=value(wire?.[1]||src.match(/\bsda\s*=\s*(?:machine\.)?Pin\s*\(\s*(\w+)/)?.[1])??(defaultPins?21:undefined);
    const scl=value(wire?.[2]||src.match(/\bscl\s*=\s*(?:machine\.)?Pin\s*\(\s*(\w+)/)?.[1])??(defaultPins?22:undefined);
    for(const part of all){
      const {model,id,label}=part;
      if(model.custom||model.terminalNames||model.kind==="pending")manual.add(label+" 使用自定义或待核对端子，需对照实物封装图确认脚号。");
      if(eps&&["dht11","oled","arducam","relay1","soil"].includes(model.key)){
        const vcc=model.key==="dht11"?"VDD":"VCC";
        if(!link(id,"GND",board.id,"GND-R"))issues.add(label+" 未检测到与 ESP32 共地，请核对供电与隔离方式。");
        const volts=railVoltage(link,sources,id,vcc,"GND");
        if(!volts)issues.add(label+" 未识别到有效供电，请确认 "+vcc+" 和 GND。");
        else if(volts<0)issues.add(label+" 供电极性可能接反，请断电检查。");
        else if(model.key==="relay1"&&volts!==5)issues.add(label+" 画布电压为 "+volts+" V，当前型号标称 5 V。");
        else if(volts>3.3&&model.key!=="relay1")issues.add(label+" 供电为 "+volts+" V，请核对额定电压及信号是否需要电平转换。");
      }
      const bus=i2cPins(part);
      if(bus&&oneBus){
        const attached=bus.some(name=>ports.some(pin=>link(id,name,board.id,pin)));
        if(attached||["oled","arducam"].includes(model.key)||model.io==="i2c"||model.io==="pca"){
          verify(part,bus[0],sda);
          verify(part,bus[1],scl);
        }
      }
      if(eps&&adcEligible(model)){
        const output=model.signal?.[1]||model.contacts[2][0];
        const adcPins=ports.filter(pin=>link(id,output,board.id,pin));
        if(adcPins.length){
          verify(part,output,oneSensor&&analogReads.length===1?analogReads[0]:undefined,true);
          for(const pin of adcPins){
            if(![2,4,12,13,14,15,25,26,27,32,33,34,35,36,39].includes(num(pin)))
              issues.add(label+" 接在 GPIO"+num(pin)+"，此 ESP32 引脚不支持 ADC。");
            else if(num(pin)<32&&/\b(?:WiFi|esp_wifi_start)\b/.test(src))issues.add(label+" 接在 ADC2，经典 ESP32 使用 Wi-Fi 时请优先使用 ADC1。");
          }
          if(model.signal?.[5]>3.3)manual.add(label+" 为 "+model.signal[5]+" V 供电，请实测模拟输出上限并按需分压，确保在 ESP32 输入范围内。");
        }
        if(part.calibration)evidence.push(label+" 的 12 位 ADC 标定　0% → "+part.calibration[0]+"，100% → "+part.calibration[1]+"，当前 "+part.level+"% → "+calibratedAdc(part.calibration,part.level));
      }
      if(model.key==="oled"){
        const addr=src.match(/\.begin\s*\(\s*SSD1306_SWITCHCAPVCC\s*,\s*(\w+)/)?.[1]||src.match(/\baddr\s*=\s*(0x3[cd])/i)?.[1];
        if(value(addr)!==undefined&&Number(address)!==value(addr)&&!/i2cPing|\.scan\s*\(/.test(src))
          issues.add("OLED 画布地址为 "+address+"，程序指定 0x"+value(addr).toString(16).toUpperCase()+"。");
        manual.add("OLED 的仿真地址为 "+address+"。实机先扫描 I²C 总线，分清 SSD1306 与 SH1106、分辨率及 VCC/GND 排列。");
      }
      if(model.key==="dht11"){
        verify(part,"DATA",group("dht11").length===1?value(dht?.[1]):undefined);
        manual.add("DHT11 裸传感器需按数据手册配置 DATA 上拉，三针模块可能已集成。核对实际型号、采样间隔和测量误差。");
      }
      if(model.key==="arducam"){
        for(const [i,pin] of ["SCK","MISO","MOSI"].entries())verify(part,pin,value(spi?.[i+1]));
        verify(part,"CS",value(src.match(/\bArduCAM\s+\w+\s*\(\s*\w+\s*,\s*(\w+)/)?.[1]));
        manual.add("ArduCAM 需核对摄像头版本、驱动配置、SPI 片选和 I²C 控制口。网页接线无法验证实际帧率与图像传输。");
      }
      if(model.key==="soil")manual.add("请用实际土壤的干、湿读数重新标定传感器阈值，检查模拟输入电压。");
      if(model.key==="relay1")manual.add("当前继电器模型高电平触发。请确认实物的触发极性、上电默认状态和线圈电源。");
      if(/电机|舵机|水泵/.test(model.name))manual.add("按负载堵转或启动电流选择独立电源和驱动，先空载测试。不要用 GPIO 直接供电。");
    }
    const missing=all.filter(p=>p!==board&&!p.model.interactive&&!p.model.breadboard&&p.model.contacts.length);
    if(missing.length)manual.add("以下器件未标明交互模型，需实测功能和时序　"+missing.map(p=>p.label).join("、"));
    if(group("oled").length>1)manual.add("多个 OLED 共用总线时，检查地址是否冲突。");
    return {issues:[...issues],manual:[...manual],evidence,busInfo};
  }


  function librarySummary(code){
    const libs=scanLibraries(code);
    const rows=[];
    if(libs.install.size)rows.push("实机需安装　"+[...libs.install.keys()].join("、"));
    else rows.push("实机依赖　未识别到明确需另装的库");
    if(libs.included.size)rows.push("环境提供　"+[...libs.included.keys()].join("、"));
    if(libs.verify.size)rows.push("需核对　"+[...libs.verify.keys()].join("、"));
    if(libs.suggested.size)rows.push("小芯建议，待核对　"+[...libs.suggested.keys()].join("、"));
    return rows;
  }
  function libraryCard(code){
    const summary=node("div","","library-summary");
    if(["arduino","platformio"].includes(code.environment))summary.append(node("p","网页免装库 · 以下清单仅供实机使用"));
    for(const line of librarySummary(code))summary.append(node("p",line));
    const show=button("查看实机准备 ›",()=>showHardwareGuide(code));
    show.dataset.hwDetails="";
    bindProgram(show,code);
    summary.append(show);
    return summary;
  }
  function hwSetupText(code){
    const env=environments[code.environment];
    return hwGet({
      lesson:"课程程序只驱动理想外设。请先切换到目标芯片的实机环境，配置时钟、端口、启动文件和外设，再将课堂参数移入工程。LAB_ 参数仅在本课生效。",
      c51:"在 µVision 安装 C51 工具，选择 AT89S52，按实际晶振设置 Xtal，勾选 Create HEX File。烧录还需兼容 AT89S52 的编程器。",
      sdcc:"选择 MCS-51 端口，使用 sdcc -mmcs51 main.c 生成 IHX。需要 HEX 时可用 packihx 转换，核对器件头文件。",
      cube:"在 STM32CubeIDE 中选择准确的芯片与封装，配置时钟、引脚、调试接口并生成工程。把应用逻辑移入 USER CODE 区后编译。",
      arduino:"在 Arduino IDE 的开发板管理器安装对应核心，再在库管理器搜索下方库名，并接受所需依赖。",
      platformio:"请在 PlatformIO Registry 按库名和作者核实对应软件包，将依赖写入 platformio.ini 的 lib_deps。Arduino 库名可能不同于包标识。",
      micropython:"先确认 MicroPython 端口和固件版本，在 Thonny 中选择对应解释器。用 REPL 测试导入，缺少的驱动需复制到板上。",
      circuitpython:"按板卡选择 CircuitPython 固件，下载同主版本的 Library Bundle，并将依赖放到 CIRCUITPY/lib。",
      linux:"在树莓派上检查系统包，第三方 Python 包可在项目虚拟环境中安装。"
    },code.environment)||"先配置 "+env.build+"，再按 SDK 要求添加组件、头文件路径和链接依赖。";
  }
  function showHardwareGuide(code,refresh={}){
    const current=assistantEditorContext();
    if(!current||!code||code.identity!==current.identity||code.model!==current.model||code.project!==current.project)return;
    const sheet=find(".hardware-sheet"),body=$("hardware-body"),env=environments[code.environment];
    const meta=[code.board,env.name,env.name.includes(env.language)?"":env.language,code.file].filter(Boolean).join(" · ");
    $("hardware-meta").textContent=meta;
    const offset=body.scrollTop;
    body.replaceChildren();
    const report=["实机准备",meta];
    function section(title,rows,style=""){
      if(!rows.length)return;
      const group=node("section","",style);
      group.append(node("h3",title));
      for(const row of rows)group.append(node("p",row));
      body.append(group);
      report.push("",title,...rows);
    }
    const libs=scanLibraries(code),checks=hwChecks(code);
    const format=map=>[...map].map(([name,note])=>name+(note?"　·　"+note:""));
    section("接线与程序提醒 · "+checks.issues.length,checks.issues,"hw-alert");
    const devices=[...parts.values()];
    addProbe(body,code,refresh.kind==="probe"?refresh.message:"");
    addMeasurements(body,code,devices,refresh.kind==="calibration"?refresh.message:"");
    section("开发环境",[hwSetupText(code)]);
    const alternatives=(supportedEnvironments[code.model]||[]).filter(k=>k!==code.environment);
    if(alternatives.length)section("可切换的环境 · 每项单独保留草稿",alternatives.map(k=>{
      const e=environments[k];
      return e.name+"　·　"+e.file+"　·　"+(k==="lesson"?"本课仿真":code.model==="esp"&&["arduino","platformio"].includes(k)?"网页仿真子集":"源码模板");
    }));
    section("需要安装 · "+libs.install.size,libs.install.size?format(libs.install):["当前文件未识别到明确需另装的库。"]);
    section("需核对来源",format(libs.verify),"hw-alert");
    section("小芯补充的依赖 · 待核对",format(libs.suggested));
    section("随核心、固件或工具链提供",format(libs.included));
    section("可选驱动 · 按画布推荐，使用其他驱动时可忽略",moduleHints(code,libs));
    section("当前引脚核对",checks.evidence,"hw-evidence");
    section("I²C 地址核对",checks.busInfo);
    section("实物差异",checks.manual);
    if(Array.isArray(code.checks))section("小芯提示 · 待核对",code.checks.filter(s=>typeof s==="string").slice(0,10));
    section("上电前后",[
      "1　断电核对主控版本、模块丝印、排针方向、供电极性及电流余量。按引脚名接线，勿按图片位置照搬。",
      "2　先在目标环境编译并记录版本。逐个测试模块，用串口确认地址、原始读数和输出方向，再连调。",
      "3　对照相同输入下的网页与实机输出，记录偏差，按实测值调整阈值和时序。"
    ]);
    const itemTitle="器件与实测记录";
    const notes=node("section");
    notes.append(node("h3",itemTitle),node("p","填写实物型号、引脚差异或测量值。记录随项目保存，向小芯提问时会作为画布信息发送。"));
    for(const p of devices){
      const label=node("label",p.label);
      const field=node("input");
      field.type="text";field.maxLength=110;field.placeholder="型号 / 版本 / 实测值";field.value=p.hardwareNote||"";
      field.addEventListener("input",()=>{p.hardwareNote=field.value;markChange();});
      label.append(field);notes.append(label);
    }
    body.append(notes);
    const connections=wires.map(([a,b])=>compactLabel(a)+" → "+compactLabel(b));
    section("画布接线 · "+connections.length,connections);
    section("核对范围",["仅静态分析当前源文件和画布。库索引可能遗漏同名库、条件编译和间接依赖。自动引脚比对覆盖 ESP32 30 针板的部分常用接法。网页未执行实机编译或电气测量。"]);
    $("hardware-export").onclick=()=>download("\ufeff"+[...report,"",itemTitle,...devices.map(p=>p.label+"　"+(p.hardwareNote||"待核对"))].join("\r\n"),"实机核对单.txt");
    $("hardware-source").disabled=!code.content.trim();
    $("hardware-source").onclick=()=>download(code.content,code.file.split("/").pop());
    if(!sheet.open)sheet.showModal();body.scrollTop=refresh.kind?offset:0;
  }
  function setupHardwareGuide(){
    $("language").addEventListener("change",()=>{
      const choices=supportedEnvironments[parts.get(target.value)?.model.key]||[];
      const env=choices.find(id=>environments[id].language===$("language").value);
      if(env&&environments[ide.value]?.language!==$("language").value){
        ide.value=env;
        ide.dispatchEvent(new Event("change",{bubbles:true}));
      }
    });
    $("hardware").onclick=()=>showHardwareGuide(readHardwareCode());
    $("hardware-close").onclick=()=>find(".hardware-sheet").close();
  }


  // The probe is opt-in and only available on an unambiguous, isolated ESP32 test circuit.
  function weatherPins(){
    const board=parts.get(target.value);
    if(board?.model.key!=="esp")return null;
    const modules=[...parts.values()].filter(p=>p!==board&&!p.model.breadboard);
    const oled=modules.find(p=>p.model.key==="oled"),dht=modules.find(p=>p.model.key==="dht11");
    if(!modules.length||modules.length!==Number(!!oled)+Number(!!dht)||localCheck())return null;
    const connected=circuitGraph(),pin=(part,signal)=>{
      const ids=board.model.contacts.map(row=>row[0]).filter(id=>connected(part.id,signal,board.id,id));
      return ids.length===1&&/^D\d+$/.test(ids[0])&&+ids[0].slice(1)<34?Number(ids[0].slice(1)):null;
    };
    for(const p of modules)if(!connected(p.id,p===oled?"VCC":"VDD",board.id,"3V3")||!connected(p.id,"GND",board.id,"GND-R"))return null;
    const results={};
    if(oled){results.sda=pin(oled,"SDA");results.scl=pin(oled,"SCL");}
    if(dht)results.data=pin(dht,"DATA");
    const ids=Object.values(results);
    return ids.includes(null)||new Set(ids).size!==ids.length?null:results;
  }
  function microWeather({sda,scl,data}){
    return [
      "from machine import Pin, SoftI2C","import time, dht, ssd1306","",
      "bus = SoftI2C(sda=Pin("+sda+"), scl=Pin("+scl+"), freq=100000)",
      "found = bus.scan()","addr = 0x3C if 0x3C in found else 0x3D if 0x3D in found else None",
      "if addr is None:","    raise RuntimeError('No OLED at 0x3C or 0x3D')",
      "screen = ssd1306.SSD1306_I2C(128, 64, bus, addr=addr)",
      "sensor = dht.DHT11(Pin("+data+"))","while True:","    time.sleep(2)","    screen.fill(0)",
      "    try:","        sensor.measure()","        t, h = sensor.temperature(), sensor.humidity()",
      '        print("OLED=0x%02X T=%.1f H=%.1f" % (addr, t, h))',
      '        screen.text("Weather station", 0, 0)','        screen.text("Temp %.1f C" % t, 0, 24)',
      '        screen.text("RH %.1f %%" % h, 0, 44)',"    except OSError as err:",
      '        print("DHT error", err)','        screen.text("DHT read error", 0, 24)',"    screen.show()",""
    ].join("\n");
  }
  function probeSource({sda,scl,data},py){
    if(py)return [
      "from machine import Pin, SoftI2C","import time",
      ...(sda==null?[]:["bus = SoftI2C(sda=Pin("+sda+"), scl=Pin("+scl+"), freq=100000)"]),
      ...(data==null?[]:["import dht","sensor = dht.DHT11(Pin("+data+"))"]),
      "while True:","    time.sleep(2)","    values = []",
      ...(sda==null?[]:["    found = bus.scan()",'    addr = "0x3C" if 0x3C in found else "0x3D" if 0x3D in found else "NONE"','    values.append("OLED=" + addr)']),
      ...(data==null?[]:["    try:","        sensor.measure()",'        values.append("T=%.1f H=%.1f" % (sensor.temperature(), sensor.humidity()))',"    except OSError:",'        values.append("T=nan H=nan")']),
      '    print(" ".join(values))',""
    ].join("\n");
    return [
      "#include <Arduino.h>",...(sda==null?[]:["#include <Wire.h>"]),
      ...(data==null?[]:["#include <DHT.h>","DHT sensor("+data+", DHT11);"]),
      "void setup() {","  Serial.begin(115200);",
      ...(sda==null?[]:["  Wire.begin("+sda+", "+scl+");"]),
      ...(data==null?[]:["  sensor.begin();"]),"}",
      "void loop() {","  delay(2000);",
      ...(sda==null?[]:['  Serial.print("OLED=");',"  int found = 0;","  for (int addr = 0x3C; addr <= 0x3D; ++addr) {",
        "    Wire.beginTransmission(addr);","    if (Wire.endTransmission() == 0) { found = addr; break; }","  }",
        '  if (found) { Serial.print("0x"); Serial.print(found, HEX); } else Serial.print("NONE");']),
      ...(data==null?[]:['  Serial.print(" T="); Serial.print(sensor.readTemperature(), 1);','  Serial.print(" H="); Serial.print(sensor.readHumidity(), 1);']),
      "  Serial.println();","}",""
    ].join("\n");
  }
  function addProbe(body,code,notify){
    if(!["arduino","platformio","micropython"].includes(code.environment))return;
    const pins=weatherPins();
    if(!pins)return;
    const hasOLED=pins.sda!=null,hasDHT=pins.data!=null,py=code.environment==="micropython";
    const group=node("details","","hw-probe hw-test");
    group.open=Boolean(notify);
    group.append(node("summary","实机自检与读数对比"),
      node("p","先核对实物供电与引脚。此文件采用画布接线。"+(py?"请在 Thonny 中单独运行，避免覆盖主程序。":"烧录自检程序会覆盖板上原固件，请先备份，完成后重新烧录项目程序。")+(hasDHT&&!py?"需安装 Adafruit 的 DHT sensor library 及其依赖。":"")),
      node("p",(hasOLED?"SDA → GPIO"+pins.sda+"，SCL → GPIO"+pins.scl+"。仅检查 0x3C / 0x3D 应答，无法确认屏幕型号。":"")+(hasDHT?"DATA → GPIO"+pins.data+"。":"")),
      button("下载自检程序",()=>download(probeSource(pins,py),code.environment==="platformio"?"main.cpp":py?"probe.py":"probe.ino")),
      node("p","在实机运行自检，复制"+(py?" Thonny 控制台":" 115200 波特串口")+"的一行读数，粘贴到下方对比。"));
    const field=node("input");
    field.setAttribute("aria-label","自检串口读数");
    field.placeholder=[hasOLED?"OLED=0x3C":"",hasDHT?"T=25.0 H=60.0":""].filter(Boolean).join(" ");
    field.maxLength=130;
    const status=node("p",notify);status.setAttribute("aria-live","polite");
    const apply=button("使用实测值作为仿真输入",()=>{
      const data=measurements();
      if(!data)return;
      if(hasOLED){$("weather-address").value=String(data.address);[...parts.values()].find(p=>p.model.key==="oled").measuredAddress=data.address;}
      if(hasDHT){$("weather-temperature").value=String(data.t);$("weather-humidity").value=String(data.h);}
      markChange();updateDisplays();apply.disabled=true;
      showHardwareGuide(code,{kind:"probe",message:"已更新仿真输入。重新运行天气站示例可查看新读数，原程序保持不变。"});
    });
    const measurements=()=>{
      const line=field.value.trim();
      if(hasOLED&&line.match(/\bOLED=/gi)?.length!==1||hasDHT&&(line.match(/\bT=/gi)?.length!==1||line.match(/\bH=/gi)?.length!==1))return null;
      const address=Number(line.match(/\bOLED=(0x3[CD])(?=\s|$)/i)?.[1]);
      const t=Number(line.match(/\bT=(-?\d+(?:\.\d+)?)(?=\s|$)/i)?.[1]),h=Number(line.match(/\bH=(\d+(?:\.\d+)?)(?=\s|$)/i)?.[1]);
      if(hasOLED&&!Number.isFinite(address)||hasDHT&&!(t>=0&&t<=50&&h>=0&&h<=100))return null;
      return {address,t,h};
    };
    apply.disabled=true;
    field.oninput=()=>{
      const data=measurements();apply.disabled=!data;
      if(!data){status.textContent="请检查读数格式与量程。NONE 表示未检测到目标地址，nan 表示传感器读取失败。";return;}
      const rows=[];
      if(hasOLED)rows.push("OLED 地址"+(data.address===Number(oledSetting())?"一致":"与画布 "+oledSetting()+" 不同"));
      if(hasDHT)rows.push("实测减仿真输入，温差 "+(data.t-Number($("weather-temperature").value)).toFixed(1)+" °C，湿度相差 "+(data.h-Number($("weather-humidity").value)).toFixed(1)+" 个百分点");
      status.textContent=rows.join("。")+"。";
    };
    group.append(field,status,apply);body.append(group);
  }


  function moduleHints(code,libs){
    const esp=code.model==="esp"||/esp.?32|huzzah32/i.test(code.board+" "+code.model);
    const arduino=["arduino","platformio"].includes(code.environment);
    const choices=arduino?{
      oled:"Adafruit SSD1306",dht11:"DHT sensor library",dht22:"DHT sensor library",am2301:"DHT sensor library",
      arducam:"ArduCAM",bme280:"Adafruit BME280 Library",pca9685:"Adafruit PWM Servo Driver Library",
      gps:"TinyGPSPlus",neo7:"TinyGPSPlus",ds18b20:"DallasTemperature",mcp2515:"mcp_can",tm1637:"TM1637",
      max7219:"LedControl",maxseg:"LedControl",pn532:"Adafruit PN532",rc522:"MFRC522",ads1115:"Adafruit ADS1X15",
      ws2812:"Adafruit NeoPixel",ring:"Adafruit NeoPixel",strip:"Adafruit NeoPixel",vl53l0x:"Adafruit_VL53L0X",
      servo:esp?"ESP32Servo":"Servo"
    }:code.environment==="micropython"?{oled:"ssd1306.py",dht11:"dht",dht22:"dht"}:
      code.environment==="circuitpython"?{oled:"adafruit_ssd1306",dht11:"adafruit_dht",dht22:"adafruit_dht"}:{};
    const hints=new Set();
    for(const p of parts.values()){
      const name=hwGet(choices,p.model.key);
      if(p.model.key==="vl53l0x"&&libs.install.has("VL53L0X"))continue;
      if(name&&!libs.install.has(name)&&!libs.included.has(name)&&!libs.suggested.has(name))
        hints.add(p.label+"　·　"+name+(name==="dht"?"（请先检查固件）":""));
    }
    return [...hints];
  }
  function wrongFileType(code){
    const source=code.content;
    const isPython=/^\s*(?:from\s+[\w.]+\s+import|import\s+\w+|def\s+\w+\s*\()/m.test(source);
    const isNative=/^\s*(?:#\s*include\s*[<"]|(?:void|int)\s+\w+\s*\()/m.test(source);
    if(code.file.endsWith(".py"))return isNative&&!isPython;
    return isPython&&!isNative||code.file.endsWith(".c")&&/\b(?:void\s+(?:setup|loop)\s*\(|std::|Serial\.begin\s*\()/.test(source);
  }


  function i2cPins(p){
    if(canProgram(p))return null;
    const suffix=p.model.io==="pca"?"-L":"";
    const names=["SDA"+suffix,"SCL"+suffix];
    return names.every(name=>p.model.contacts.some(c=>c[0]===name))?names:null;
  }
  function i2cAddress(p){
    return p.model.key==="oled"?Number(oledSetting()):ioAddress(p);
  }
  function checkBuses(all,link,issues){
    const buses=[],details=[];
    const duplicate=(a,b)=>link(a.id,a.sda,b.id,b.sda)&&link(a.id,a.scl,b.id,b.scl);
    for(const p of all){
      const pair=i2cPins(p);
      if(!pair)continue;
      const [sda,scl]=pair,addr=i2cAddress(p),physical=p.measuredAddress;
      const row={id:p.id,label:p.label,sda,scl,addr,physical};
      if(link(p.id,sda,p.id,scl))issues.add(p.label+" 的 SDA 与 SCL 短接。");
      if(physical!=null&&addr!=null&&physical!==addr)issues.add(p.label+" 实测 "+ioHex(physical)+"，与画布地址 "+ioHex(addr)+" 不同，请确认地址跳线和代码。");
      for(const peer of buses){
        if(!duplicate(row,peer))continue;
        const same=addr!=null&&peer.addr===addr;
        const actual=(physical??addr)!=null&&(physical??addr)===(peer.physical??peer.addr);
        if(same||actual)issues.add(p.label+" 和 "+peer.label+" 接在同一条 I²C 总线上，"+(same?"画布地址":"记录的地址")+"均为 "+ioHex(same?addr:physical??addr)+"，请调整地址或使用独立总线。");
      }
      buses.push(row);
      details.push(p.label+"　·　"+(addr==null?"画布未指定地址":"画布 "+ioHex(addr))+(physical==null?"，实机待测":"，实测 "+ioHex(physical)));
    }
    return details;
  }
  function adcEligible(model){
    return Boolean(model.signal?.[1])&&model.signal[6]!=="binary"||model.behavior==="analog";
  }
  function validCalibration(value){
    return Array.isArray(value)&&value.length===2&&value[0]!==value[1]&&value.every(n=>Number.isInteger(n)&&n>=0&&n<=4095);
  }
  function calibratedAdc(pair,level){
    return Math.round((pair[0]*(100-level)+pair[1]*level)/100);
  }
  function soilThreshold(percent){
    const soil=[...parts.values()].filter(p=>p.model.key==="soil");
    const range=soil.length===1&&soil[0].calibration||[4095,0];
    return {raw:calibratedAdc(range,percent),operator:range[0]>range[1]?">":"<"};
  }
  function addMeasurements(body,code,devices,notify){
    const analog=code.model==="esp"?devices.filter(p=>adcEligible(p.model)):[];
    const bus=devices.filter(i2cPins);
    if(!analog.length&&!bus.length)return;
    const panel=node("details","","hw-probe hw-calibration");
    const title=[analog.length?"传感器两点标定":"",bus.length?"I²C 实测地址":""].filter(Boolean).join("与");
    panel.append(node("summary",title));
    panel.open=Boolean(notify);
    const save=(msg)=>{
      markChange();updateDisplays();
      showHardwareGuide(code,{kind:"calibration",message:msg});
    };
    if(notify){const message=node("p",notify);message.setAttribute("role","status");panel.append(message);}
    if(analog.length)panel.append(node("p","在相同引脚、供电与 ADC 设置下，分别记录滑块 0% 与 100% 对应的 ESP32 12 位原始读数。应用后按两点线性插值，支持反向。只改变仿真 analogRead，已写代码的阈值需重新核对。"));
    for(const p of analog){
      const row=node("div","","hw-measure");
      const defaults=p.model.signal?.[6]==="reverse"?[4095,0]:[0,4095];
      row.append(node("strong",p.label+" · "+(p.calibration?"已标定":"默认范围")));
      const fields=[0,1].map(i=>{
        const label=node("label",i===0?"0% 读数":"100% 读数");
        const field=node("input");field.type="number";field.min=0;field.max=4095;field.step=1;
        field.placeholder=String(defaults[i]);field.dataset.adcPoint=String(i);field.value=p.calibration?.[i]??"";
        label.append(field);row.append(label);return field;
      });
      const state=node("p","当前 "+p.level+"% 对应 ADC "+calibratedAdc(p.calibration||defaults,p.level));
      state.setAttribute("aria-live","polite");
      row.append(state,button("应用标定",()=>{
        const pair=fields.map(f=>f.valueAsNumber);
        if(!validCalibration(pair)){state.textContent="请输入两个不同的整数，范围为 0 至 4095。";return;}
        p.calibration=pair;save("已更新 "+p.label+" 的标定。请核对原程序的阈值，或让小芯按新范围生成代码。");
      }),button("恢复默认",()=>{delete p.calibration;save("已恢复 "+p.label+" 的默认范围。");}));
      panel.append(row);
    }
    if(bus.length)panel.append(node("p","填写扫描到的 7 位十六进制地址，例如 0x3C。实测记录用于核对画布和生成代码，不会修改芯片配置。"));
    for(const p of bus){
      const row=node("div","","hw-measure"),label=node("label",p.label);
      const field=node("input");field.type="text";field.placeholder="0x08 – 0x77";field.maxLength=4;
      field.value=p.measuredAddress==null?"":ioHex(p.measuredAddress);field.dataset.measuredAddress=p.id;
      label.append(field);
      const status=node("p");status.setAttribute("aria-live","polite");
      row.append(label,status,button("记录地址",()=>{
        const raw=field.value.trim(),address=parseInt(raw,16);
        if(!/^(?:0x)?[\da-f]{1,2}$/i.test(raw)||address<8||address>119){status.textContent="请输入 0x08 至 0x77 之间的地址。";return;}
        p.measuredAddress=address;save("已记录 "+p.label+" 的地址 "+ioHex(address)+"。");
      }),button("清除记录",()=>{delete p.measuredAddress;save("已清除 "+p.label+" 的实测地址。");}));
      panel.append(row);
    }
    body.append(panel);
  }

