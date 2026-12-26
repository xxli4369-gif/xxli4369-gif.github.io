// Shared by the teaching portal and the actual circuit editor, including on Pages.
(() => {
  "use strict";
  const units=[];
  // A dial is [label, min, max, step, initial, unit, prediction]. It explores
  // an ideal relation. Actual readings come from the open workbench only.
  function unit(id,group,title,lab,photo,route,minutes,concept,principle,formula,dial,question,options,correct,why,task,watch,hint) {
    const index=units.length;
    units.push({id,index,group,title,lab,photo,route,minutes,concept,principle,formula,dial,question,options,correct,why,task,watch,hint,
      level:index<3?"入门":index<7?"基础":index<12?"进阶":"综合"});
  }
  unit("led","电路基础","电流、极性与限流","点亮第一颗 LED","redled","/create?in=clock&out=redled",8,
    "让 GPIO 控制灯光，先找出电流从哪里来、沿哪条路回去。",
    "D18 输出高电平时，电流经过串联电阻、LED 阳极 A 和阴极 K 回到 GND。二极管有方向性。假设红灯正向压降为 2.0 V，电源为 3.3 V，多出的 1.3 V 落在电阻上。实际设计要查 LED 和主控的电流限制。",
    "I ≈ (3.3 V − 2.0 V) / R",
    ["串联电阻",100,1000,10,220,"Ω",r=>(1300/r).toFixed(2)+" mA"],
    "把串联电阻从 220 Ω 换成 470 Ω，其他条件不变，电流会怎样？",["变大","变小","和之前一样"],1,
    "电流与电阻成反比。按上面的近似，电流从约 5.9 mA 下降至 2.8 mA。",
    "运行定时闪灯程序，观察两次点亮之间的间隔。","把程序中的 1000 改成 500，重新烧录，比较一个完整亮灭周期。","D18 要经过 220 Ω 电阻接到 A，K 回到 GND。亮和灭各占一个定时间隔。");
  unit("button","电路基础","数字输入与内部上拉","按键控制指示灯","button6","/create?in=button6&out=redled",8,
    "给悬空的输入端一个确定的默认状态，理解按下时为什么读到 0。",
    "INPUT_PULLUP 在输入端与电源之间接入弱上拉。松开时输入为高，按下时开关接通地线，电平变低。程序用 !digitalRead(27) 反相，使按下对应逻辑真。真实机械按键还可能抖动，需延时复核或做状态消抖。",
    "点灯命令 = !digitalRead(27)",
    ["按键状态",0,1,1,0,"",v=>v?"按下 · 0 → 亮":"松开 · 1 → 灭"],
    "使用上拉输入时，把按键从 GPIO 与 GND 之间拆下，通常读到什么？",["高电平","低电平","持续翻转"],0,
    "内部上拉仍然连接电源。只有开关闭合才会把输入拉低。",
    "运行后按住轻触按键，再松开。","记录按键松开和按下时的灯光状态，试着去掉程序中的逻辑取反。","检查按键两组触点分别连到 D27 和地，避免接在同一组内部相通的触点上。");
  unit("divider","电路基础","分压与光敏电阻","用光照改变电压","ldr","/create?in=ldr&out=serial",10,
    "把环境光的强弱转换成可读取的电压。",
    "光敏电阻在上、10 kΩ 固定电阻在下。光照增强时上方阻值通常减小，分压点升高。交换上下两只电阻，读数趋势就会反过来。下方计算忽略 ADC 输入负载。",
    "Vout = 3.3 V × 10 / (R光 + 10) 　[R 用 kΩ]",
    ["光敏电阻",1,100,1,10,"kΩ",v=>(33/(v+10)).toFixed(2)+" V"],
    "两只电阻都是 10 kΩ 时，分压点电压是多少？",["0 V","3.3 V","1.65 V"],2,
    "两只等值电阻串联平分电源电压。",
    "调节光照，比较暗处、亮处的串口读数。","记录两个极端读数，选一个适合做夜灯开关的阈值。","D34 应接两只电阻的公共端。光敏电阻另一端接 3V3，固定电阻另一端接地。");
  unit("adc","传感与显示","ADC 采样与量化","旋钮电压采样","pot10k","/create?in=pot10k&out=serial",10,
    "看清连续电压如何变成程序里的整数。",
    "12 位 ADC 有 4096 种编码，从 0 到 4095。滑动端越靠近电源，电压越高。这里用理想线性模型，实际 ESP32 的量程受衰减、参考电压和校准影响，不能直接当成精密电压表。",
    "N ≈ round(Vin / 3.3 × 4095)",
    ["输入电压",0,3.3,0.01,1.65,"V",v=>Math.round(v/3.3*4095)+" / 4095"],
    "最大码为 4095 的理想 ADC 至少需要多少位？",["8 位","12 位","16 位"],1,
    "2 的 12 次方等于 4096，从零开始计数时末码是 4095。",
    "运行后依次调整旋钮到低、中、高三个位置。","读出三个串口数值，比较中点与理想值的差异。","SIG 接 D34，外侧两脚接 3V3 与 GND。不要将 5 V 直接送入 ESP32 输入脚。");
  unit("pwm","电路基础","PWM 与占空比","旋钮无级调光","resistor220","/create?in=pot10k&out=redled",12,
    "数字输出只有开与关，为什么灯光可以连续变化？",
    "固定周期内高电平所占的比例叫占空比。频率足够高时，视觉把快速亮灭感知为不同亮度。这里将 12 位采样值映射到 8 位 PWM 命令，电阻依然负责限制瞬时电流。",
    "D = t高 / T　  ·　  PWM ≈ 255 × D",
    ["占空比",0,100,1,50,"%",v=>Math.round(v*2.55)+" / 255"],
    "周期 2 ms，高电平维持 0.5 ms，占空比是多少？",["25%","50%","75%"],0,
    "0.5 除以 2 得到 0.25。改变占空比并不要求改变周期。",
    "调整电位器，观察红灯亮度与采样数据。","把 map 的输出上限从 255 降至 128，比较相同旋钮位置下的亮度。","旋钮输出 D34 与灯控 D18 各司其职。观察 analogWrite 的参数变化。");
  unit("i2c","传感与显示","I²C 总线与屏幕寻址","在 OLED 上显示读数","oled","/create?in=pot10k&out=oled",14,
    "用两条信号线与一块带地址的屏幕对话。",
    "SCL 提供时钟，SDA 传输地址和数据。主控发起传输后，接收方在第九个时钟应答。本例使用 7 位地址 0x3C。实际模块要确认地址、供电和上拉电平。屏幕缓冲区需要调用 display() 才会刷新。",
    "单字节时间下限 ≈ 9 / fSCL（含应答位）",
    ["时钟频率",100,400,100,100,"kHz",v=>(9000/v).toFixed(1)+" μs"],
    "总线上有两块地址完全相同的屏，怎样分别控制？",["增大时钟频率","反接 SDA 和 SCL","改地址或分到不同总线"],2,
    "主控用地址选择设备。器件地址固定时，可以使用总线多路复用器。",
    "运行后转动旋钮，观察 Value 下方的读数。","比较屏幕与串口读数，修改显示文字并重新烧录。","检查 Wire.begin(21, 22) 对应的 D21 → SDA、D22 → SCL，以及电源和地。");
  unit("weather","传感与显示","传感器采样与时序","桌面气象站","dht11","/weather",15,
    "将温湿度读数送到屏幕，区分屏幕刷新速度与传感器采样间隔。",
    "DHT11 通过单根数据线传输编码后的测量值，OLED 走 I²C。主循环可以快速运行，但传感器需要采样间隔。本实验按约两秒采集一次，读取失败要检查数据脚、上拉和供电，再判断是否是显示故障。",
    "理想每分钟采样次数 = 60 / 采样间隔",
    ["采样间隔",2,10,1,2,"s",v=>(60/v).toFixed(1)+" 次/分"],
    "串口温湿度正确，屏幕一直不亮，优先检查哪里？",["OLED 接线和地址","重写温度换算","缩短采样间隔"],0,
    "正确的串口输出说明传感器路径已能工作，应先沿显示链路排查。",
    "等待启动画面结束，调整温度或湿度，观察 OLED。","记录一次环境变化和屏幕响应，说明为什么读数不一定立即变化。","本例 DHT 数据脚为 D4，屏幕数据与时钟分别为 D21、D22。");
  unit("servo","运动控制","角度映射与舵机供电","旋钮控制舵机","servo","/create?in=pot10k&out=servo",12,
    "把旋钮读数变成目标角度，理解信号线与供电线的分工。",
    "舵机内部利用位置反馈让轴转到目标附近。ESP32 只输出控制脉冲，舵机从独立的 5 V 电源取电。电源负端与主控地连接才能共享信号参考。实物脉宽范围和机械限位需按型号确认。",
    "目标角 ≈ N × 180° / 4095",
    ["ADC 读数",0,4095,1,2048,"",v=>Math.floor(v*180/4095)+"°"],
    "单独给舵机供电后，为什么还要和主控共地？",["提升转矩","建立信号参考","消除所有噪声"],1,
    "控制脚的电压要相对于舵机地来解释。共地不保证供电能力充足。",
    "运行后从低到高调节旋钮，观察舵盘。","改写角度上限为 90，再比较旋钮转到最大时的角度。","橙色信号线接 D18，红线接 5 V，棕线接 GND，确保与 ESP32 共地。");
  unit("motor","运动控制","电机驱动与 H 桥","光控直流风扇","tt","/create?in=ldr&out=tt",15,
    "把传感器的微弱信号变成可带动负载的电机命令。",
    "DRV8833 用桥式开关控制电流路径。AIN2 接地，AIN1 输入 PWM，电机从 VM 取电。理想平均驱动只描述电压趋势，实际转速还取决于负载、反电动势、摩擦和压降。",
    "理想平均驱动电压 ≈ 5 V × D",
    ["驱动占空比",0,100,5,65,"%",v=>(v/20).toFixed(2)+" V"],
    "电机启动电流大时，哪种接法更合理？",["直接接 GPIO","由 ADC 供电","匹配电源并使用驱动器"],2,
    "GPIO 是逻辑输出。选型要核对电机堵转电流、驱动限流、散热和电源余量。",
    "逐步增大光照，观察电机转动。","记录低照度和高照度下的转速趋势，说明为什么不能直接用 GPIO 带电机。","检查驱动器 VM、GND、AIN1 和电机两条输出线。");
  unit("step","运动控制","脉冲计数与步进电机","让步进电机换向","nema17","/create?example=stepper",16,
    "通过 STEP 脉冲决定步数，通过 DIR 电平决定方向。",
    "本例采用 1.8° 整步模型，200 步一圈。程序输出 40 ms 高和 40 ms 低，理论每秒 12.5 步。实际载荷过高或加速过快会丢步，不能只用脉冲数确认真实位置。",
    "角位移 = 脉冲数 × 1.8°",
    ["整步脉冲数",0,200,1,50,"",v=>(1.8*v).toFixed(1)+"°"],
    "保持整步模式，要让轴转半圈，需要多少个有效脉冲？",["100","180","200"],0,
    "180° ÷ 1.8° = 100。细分模式会改变单脉冲角位移。",
    "运行至少八秒，观察转轴标记的换向时刻。","估算四秒内转过的角度，再修改两处 delay 观察速度。","D18 接 STEP，D19 接 DIR。检查 EN、RST、SLP 和两组线圈接线。");
  unit("ble","无线通信","蓝牙串口与字节编码","蓝牙控制显示屏","hm10","/create?in=ble&out=oled",15,
    "把无线输入变成可读取的串口字节，再显示为数字。",
    "虚拟 HM-10 把收到的字节交给串口。TX 与另一端的 RX 交叉连接。8N1 每字节通常含起始位、8 个数据位和停止位。字符数字与同值的二进制数编码不同。这里使用模拟输入，无需连接真实蓝牙。",
    "8N1 理想吞吐量 ≈ 波特率 / 10",
    ["波特率",4800,38400,4800,9600,"Bd",v=>v/10+" 字节/秒"],
    "串口收到 ASCII 字符 5，按无符号整数显示是多少？",["5","53","55"],1,
    "字符 0 的编码是 48，字符 5 的编码是 53。协议要约定文本或原始字节。",
    "烧录后使用工作台中的虚拟蓝牙输入，改变发送的数值。","比较两次发送与 OLED 显示，记录所用的数值范围。","发送端 TX 连到接收端 RX，程序使用 Serial2 和 9600 波特。");
  unit("wifi","无线通信","Wi-Fi 与 UDP 数据报","无线调光灯","esp","/create?in=wifi&out=redled",15,
    "用一个字节携带亮度命令，理解报文丢失的影响。",
    "示例在虚拟热点上监听 UDP 4210 端口。收到数据报后读入一个字节，作为亮度命令。UDP 不保证送达和顺序，关键控制应考虑序号、超时和失联保护。这里的仿真输入不建立实体热点。",
    "目标占空比 = 命令字节 / 255",
    ["命令字节",0,255,1,128,"",v=>(100*v/255).toFixed(1)+"%"],
    "控制端停止发送数据，本例会怎样？",["必定关灯","协议自动重发","保留上一次的命令"],2,
    "代码只在收到报文时更新变量。若需要失联熄灯，要主动记录最后接收时间并判断超时。",
    "在虚拟 Wi-Fi 控制里发送不同亮度命令。","比较 0、128、255 三种命令的灯光，停止发送后观察状态。","主控内置 Wi-Fi，输出为 D18。虚拟遥控输入与真实跨设备联网是两种功能。");
  unit("rover","运动控制","双轮差速与路径控制","智能小车转向","car-chassis","/car",20,
    "从左右轮速度推断行驶轨迹，再用遥控指令验证。",
    "左右轮同速同向时直行，速度不等时转弯。理想无滑移模型中，角速度等于右轮与左轮线速度之差除以轮距。下方按轮距 0.16 m 估算，地面打滑和电池压降会造成偏差。",
    "ω = (v右 − v左) / 0.16 m",
    ["轮速差",-0.4,0.4,0.02,0.16,"m/s",v=>(v/0.16).toFixed(2)+" rad/s"],
    "两侧车轮线速度大小相等、方向相反，理想车身怎样运动？",["原地转向","直行","完全静止"],0,
    "平均平移速度为零，轮速差非零，所以车身绕两轮中点转动。",
    "运行后用虚拟红外遥控器切换前进、停止和转向。","比较两个电机的状态，再打开演示空间观察车辆轨迹。","左右通道分别驱动两侧车轮。核对电池、驱动器、电机和红外接收器的连接。");
  unit("pump","传感与显示","阈值与反馈控制","水位检测与水泵","pump","/create?example=relay",18,
    "从连续水位信号得到开关决策，识别临界点附近的反复启停。",
    "控制器将传感器读数与阈值比较，通过继电器开关水泵回路。单阈值在有噪声时可能反复切换。可在低水位开始补水、高水位停止，两者之间保持上次状态，形成滞回。下方是改进方案的阈值演算。",
    "滞回区间宽度 = 停止阈值 − 启动阈值",
    ["停止阈值（启动为 30%）",35,95,5,65,"%",v=>(v-30)+" 个百分点"],
    "读数在一个阈值附近反复波动，怎样减少继电器频繁动作？",["无限加快采样","设置分开的启停阈值","直接短接触点"],1,
    "有了滞回，必须跨过另一个阈值才能反向切换。实机还应考虑缺水和最长运行时间保护。",
    "运行后调节水位，观察继电器和水泵。","找出程序使用的阈值，分别在两侧采样，解释何时需要滞回。","找出控制端 IN 和负载端 COM、NO。控制信号与负载电源分别检查。");

  const pages=document.documentElement.hasAttribute("data-pages");
  const lookup=id=>units.find(u=>u.id===id);
  const launch=(u,challenge=false)=>u.route+(u.route.includes("?")?"&":"?")+"lab="+u.id+(challenge?"&challenge=1":"");
  const course=u=>"/learn?lesson="+u.id;
  const esc=text=>String(text??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
  const ownerKey=user=>"xinchuang.learn.v1."+(user?.id||"visitor")+".";
  function read(user,u){
    try{return JSON.parse(localStorage.getItem(ownerKey(user)+u.id))||{}}catch{return {}}
  }
  function write(user,u,patch){
    try{
      const data={...read(user,u),...patch,updated:Date.now()};
      localStorage.setItem(ownerKey(user)+u.id,JSON.stringify(data));return true;
    }catch{return false}
  }
  function download(name,text,mime="text/plain"){
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([text],{type:mime+";charset=utf-8"}));
    a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);
  }
  const review=data=>{
    if(!Array.isArray(data))return [];
    return data.slice(-50).filter(t=>typeof t?.text==="string"&&typeof t?.author==="string").map(t=>({
      author:t.author.slice(0,30),text:t.text.slice(0,600),done:t.done===true
    }));
  };
  const validDoc=d=>d?.version===1&&typeof d.name==="string"&&[d.parts,d.wires,d.drafts,d.custom].every(Array.isArray)&&d.parts.length<=250&&d.wires.length<=3000;
  // One explicit handoff in this tab. The editor revalidates every part and pin before restoring.
  const transfer="xinchuang.transfer.v1";
  function handoff(doc){
    if(!validDoc(doc))throw Error("请选择工作台导出的项目 JSON 文件。");
    try{sessionStorage.setItem(transfer,JSON.stringify(doc))}
    catch{throw Error("文件超出浏览器中转容量，请在工作台的「项目」菜单直接导入。")}
    location.assign("/create?handoff=1");
  }
  function receive(){
    const text=sessionStorage.getItem(transfer);sessionStorage.removeItem(transfer);
    if(!text)throw Error("没有待打开的文件，请重新导入。");
    return JSON.parse(text);
  }
  window.Academy={units,lookup,course,launch,pages,read,write,esc,download,review,validDoc,handoff,receive};
})();
