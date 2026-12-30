// Only infer from contacts actually present on this instance. Never invent a
// pinout, or turn a bare MCU's supply inputs into rails for other components.
export function namedIO(id){
  return id.split(/\s*[/|]\s*/).some(s=>/^(?:GPI?O?\d+|P[A-K]\d+(?:-\w+)?|P\d+[._]\d+|D\d+|A\d+|SDA\d*|SCL\d*|MOSI|MISO|SCK|[RT]XD?\d*)$/i.test(s))
}
export function inferController(p){
  if(!p)return null;
  const ids=p.model.contacts.map(([id])=>id);
  const aliases=new Map();
  for(const id of ids)for(const a of id.toUpperCase().split(/\s*[/|]\s*/)){
    if(!aliases.has(a))aliases.set(a,id);
    else if(aliases.get(a)!==id)aliases.set(a,null)
  }
  const pin=(...names)=>names.map(s=>aliases.get(s)).find(Boolean);
  const signals=ids.filter(namedIO).filter(id=>!/(BOOT|XTAL|RESET|SWD|JTAG|OSC|USB|FLASH|VDD|VSS|GND|NRST)/i.test(id));
  const digital=signals.filter(id=>id.split(/\s*[/|]\s*/).some(name=>/^(GPIO\d+|D\d+|GP\d+|P[A-K]\d+|P\d+[._]\d+)$/i.test(name)));
  const i2c=[pin("SDA","SDA0","I2C_SDA","I2C1_SDA"),pin("SCL","SCL0","I2C_SCL","I2C1_SCL")];
  const spi=[pin("SCK","SCLK","SPI1_SCK"),pin("MOSI","SPI1_MOSI"),pin("MISO","SPI1_MISO")];
  const uart=[pin("TX","TXD","TX1","USART1_TX"),pin("RX","RXD","RX1","USART1_RX")];
  const analog=signals.filter(id=>/^(A\d+|ADC\d+)$/.test(id)||/\bADC\d+\b/.test(id));
  // These families have well-defined logical port names. Use signal pads only.
  if(/^STM32F103/i.test(p.model.name)){
    for(const [bus,defs] of [[i2c,["PB7","PB6"]],[spi,["PA5","PA7","PA6"]],[uart,["PA9","PA10"]]])
      defs.forEach((key,i)=>bus[i]??=pin(key));
    for(const key of ["PA1","PA2","PA3","PA4"])if(pin(key))analog.push(pin(key))
  }
  const gnd=ids.find(id=>/^(?:GND|VSS)(?:-\d+)?$/i.test(id));
  const rail=ids.find(id=>/^(?:3V3|3\.3V)$/i.test(id));
  if(!signals.length&&!i2c.every(Boolean)&&!uart.every(Boolean)&&!spi.some(Boolean))return null;
  const group=list=>list.every(Boolean)?list:[];
  return {v:rail?[rail]:[],g:gnd?[gnd]:[],digital,analog,i2c:group(i2c),spi:group(spi),uart:group(uart)}
}

// Software buses are proposals, never evidence of a silicon alternate
// function. Reserve debug, oscillator, USB and boot pins.
export function softPorts(board,pins){
  if(!/^(?:STM32(?!MP)|MSP430|GD32|RA[02468]|nRF5)/i.test(board.model.name))return [];
  const preference=["PB7","PB6","PB9","PB8","PA7","PA6","PA5"];
  const score=t=>preference.includes(t.id)?preference.indexOf(t.id):100;
  return pins.filter(t=>!/(?:PA1[1-5]|PB[234]|PC1[345]|PH[01])\b|TEST|RST|XTAL|NMI|SWD|USB|TRACE|BOOT|JTAG|OSC/i.test(t.id))
    .sort((a,b)=>score(a)-score(b))
}

export function inputPad(p,goal){
  const [,analog,digital]=p.model.signal;
  const binary=!!digital&&(!analog||/数字量|开关量|数字输出|高低电平|\bDO(?:UT)?\b/i.test(goal));
  return {name:binary?digital:analog,kind:binary?"digital":"analog"}
}
export function deviceAddress(p,api){
  const n=p.measuredAddress??p.params?.address??p.model.address??(p.model.key==="oled"?api.oledSetting():undefined);
  return n!=null&&Number.isInteger(Number(n))?Number(n):undefined
}

export function noContacts(p){
  return p.model.kind==="pending"?"缺少封装引脚，按手册补齐后才能接线":"无电气端子，按机械或无线方式配合使用"
}

// Additional roles shared by the component library, user-defined terminals and PCB headers.
export function routeByRole(p,ctx){
  const {signal,rail,v,g,usb,ground5,has,get,note,routeBus,map,five,goal}=ctx;
  const ids=p.model.contacts.map(([id])=>id);
  const hasAll=(...names)=>names.every(s=>has(p,s));
  const logic=()=>{
    rail(p,"GND",g);
    const spec=globalThis.deviceSpecs?.[p.model.key];
    if(has(p,"3V3"))rail(p,"3V3",five?null:v);
    else if(!five&&!(spec?.vmin>3.3||spec?.vmax<3.3))rail(p,has(p,"VCC")?"VCC":"VDD",v);
    else note(p,"请核对电源和高低电平，按需加转换模块")
  };
  if(p.model.behavior&&ids.length>=3){
    if(five){note(p,"自定义输入输出请先确认 5 V 耐压");return true}
    rail(p,ids[0],v);rail(p,ids[1],g);signal(p,ids[2],null,p.model.behavior==="analog"?"analog":"digital");
    return true
  }
  if(p.model.io==="switch"){
    const closed=has(p,"NC")&&/常闭|\bNC\b/i.test(goal);
    rail(p,ids[0],g);signal(p,closed?"NC":ids[1]);
    note(p,(closed?"常闭":"常开")+"触点使用 INPUT_PULLUP，导通读低电平");return true
  }
  if(p.model.io==="servo"){
    signal(p,"PWM");
    if(usb){ground5();rail(p,"VCC",get(usb,"5V"));rail(p,"GND",get(usb,"GND"))}
    else note(p,"需单独的舵机电源并与主控共地。先核对额定电压和堵转电流");
    return true
  }
  if(hasAll("CS","CLK","DIN")&&has(p,"DC")&&!five){
    logic();routeBus(p,"CLK",map.spi[0],"SCK");routeBus(p,"DIN",map.spi[1],"MOSI");
    for(const s of ["CS","DC","RST","BUSY"])signal(p,s);
    note(p,"按 4 线 SPI 模块规划。核对屏幕版本、驱动电压与刷新方式");return true
  }
  if(hasAll("DT","SCK","E+","E-","A+","A-")){
    logic();signal(p,"DT");signal(p,"SCK");note(p,"称重桥还需核对激励端与差分输出极性");return true
  }
  if(hasAll("SCK","SO","CS")&&!five){
    logic();routeBus(p,"SCK",map.spi[0]);routeBus(p,"SO",map.spi[2],"MISO");signal(p,"CS");
    note(p,"请确认热电偶极性与传感器类型");return true
  }
  if(hasAll("STEP","DIR","VM")||hasAll("STEP","DIR","VMOT")){
    rail(p,"GND",g);if(has(p,"VIO")&&!five)rail(p,"VIO",v);
    for(const s of ["STEP","DIR","EN"])signal(p,s);
    note(p,"已规划控制侧，电机电源、限流和两组绕组须根据驱动板版本核对");return true
  }
  if(hasAll("VCC","GND","TRIG","ECHO")){
    signal(p,"TRIG");
    if(usb){ground5();rail(p,"VCC",get(usb,"5V"));rail(p,"GND",get(usb,"GND"))}
    else note(p,"核对模块额定电压，5 V 版请添加 USB 5 V 供电板");
    if(five)signal(p,"ECHO");
    else note(p,"ECHO 若为 5 V，必须分压或电平转换后再接 3.3 V 输入");return true
  }
  if(hasAll("VCC","GND","PULSE")){
    rail(p,"GND",g);note(p,"请核对脉冲输出类型、上拉和供电电压");return true
  }
  if(hasAll("GND","VCC")&&ids.length<=6&&ids.some(s=>/^(AO|AOUT|DOUT|DO|ADC|SIG|PWM)$/.test(s))){
    logic();
    const analog=ids.find(s=>/^(AO|AOUT|ADC)$/.test(s));
    const digital=ids.find(s=>/^(DOUT|DO|SIG|PWM)$/.test(s));
    if(analog&&(!digital||!/数字|开关量/.test(goal)))signal(p,analog,null,"analog");else signal(p,digital);
    note(p,"按端子名称识别，需确认输入输出方向和电平");return true
  }
  return false
}

// Read only literal pin declarations. A comment, string or a computed expression
// must not reroute a user's project. Do not evaluate any C++ here.
export function sourcePins(source){
  // Preserve offsets for a local, user-reviewed pin edit.
  const clean=source.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g,s=>s.replace(/[^\r\n]/g," "));
  const defs=new Map();
  const literal=s=>/^(?:\d+|0x[\da-f]+)$/i.test(s)?Number(s):/^GPIO_NUM_\d+$/.test(s)?Number(s.slice(9)):undefined;
  for(const m of clean.matchAll(/(?:^[ \t]*#[ \t]*define[ \t]+(\w+)[ \t]+(\w+)[ \t]*$|\b(?:int|byte|uint8_t|uint16_t|uint32_t|auto|gpio_num_t)\s+(\w+)\s*=\s*(\w+)\s*;)/gm)){
    const key=m[1]||m[3],value=literal(m[2]||m[4]);
    defs.set(key,defs.has(key)&&defs.get(key)!==value?undefined:value)
  }
  const val=s=>defs.has(s)?defs.get(s):literal(s);
  const reads=new Set([...clean.matchAll(/\banalogRead\s*\(\s*(\w+)\s*\)/g)].map(m=>val(m[1])));
  return {clean,val,adc:reads.size===1?[...reads][0]:undefined};
}

// A local edit is offered only for one known analog source and a single,
// unambiguous read pin. Leave shared identifiers and general C++ to the editor.
export function adcPinEdit(source,to){
  const {clean,val,adc:from}=sourcePins(source);
  if(from==null||from===to||!Number.isInteger(to)||/^\s*#\s*(?:if|elif|else|undef)/m.test(clean))return;
  const calls=[...clean.matchAll(/\banalogRead\s*\(\s*(\w+)\s*\)/g)];
  if(!calls.length||calls.length!==(clean.match(/\banalogRead\s*\(/g)||[]).length)return;
  const token=calls[0][1];
  if(!calls.every(m=>m[1]===token))return;
  const modes=[...clean.matchAll(/\bpinMode\s*\(\s*(\w+)\s*,\s*(\w+)\s*\)/g)].filter(m=>val(m[1])===from);
  if(modes.some(m=>m[1]!==token||m[2]!=="INPUT"))return;
  const changes=[];
  if(/^\d+$/.test(token)){
    for(const m of [...calls,...modes])changes.push([m.index+m[0].indexOf(token),token.length]);
  }else{
    if(!/^[a-zA-Z_]\w*$/.test(token))return;
    const words=clean.match(new RegExp("\\b"+token+"\\b","g"))||[];
    if(words.length!==calls.length+modes.length+1)return;
    const declaration=[...clean.matchAll(/(?:^[ \t]*#[ \t]*define[ \t]+|(?:\bconst|\bconstexpr)\s+(?:int|byte|uint8_t|uint16_t|uint32_t|auto)\s+)(\w+)(?:\s*=\s*|[ \t]+)(\d+)(?=[ \t]*(?:$|;))/gm)].filter(m=>m[1]===token);
    if(declaration.length!==1||Number(declaration[0][2])!==from)return;
    const [m]=declaration;
    changes.push([m.index+m[0].length-m[2].length,m[2].length]);
  }
  let content=source;
  for(const [i,n] of changes.sort((a,b)=>b[0]-a[0]))content=content.slice(0,i)+to+content.slice(i+n);
  if(sourcePins(content).adc!==to)return;
  return {from,to,content};
}
