// Per-family lessons and ideal peripheral models. No source or register names
// supplied by URL are evaluated. The same functions drive predictions and probes.
(() => {
  "use strict";
  const {units,core,ordered,lookup}=window.Academy;
  const tracks=[{id:"esp32",name:"ESP32",model:"ESP32 · Arduino",lessons:core}];
  const hex=n=>"0x"+n.toString(16).toUpperCase().padStart(2,"0");
  const pct=d=>(100*d).toFixed(1)+" %";
  const hz=f=>Number(f.toFixed(3))+" Hz";

  const pulse=(duty,period,reading,detail)=>({duty,period,reading,detail});
  const byte=n=>Array.from({length:8},(_,i)=>(n>>i)&1);
  const frame=n=>[0,...byte(n),1];
  function family(id,name,model,volts,pin,output,input,clock,platform,tip,photo="redled"){
    const f={id,name,model,volts,pin,output,input,clock,platform,tip,photo,lessons:[]};
    tracks.push(f);
    return f;
  }
  function add(f,key,title,levelName,concept,principle,terms,wiring,task,dial,formula,source,simulate,quiz,extra={}){
    const [label,min,max,,start,unit]=dial;
    const run=(v,x=extra.stimulus?.[4])=>simulate(v,x);
    const prediction=v=>run(v).reading;
    const compare=start===min?max:min;
    const input=extra.stimulus;
    const condition=input?"课程曲线固定"+input[0]+"为 "+input[4]+" "+input[5]+"。工作台允许改变这个条件。":"先核对"+terms[0][0]+" 的用途。实验只观察这一项功能，迁移到实物时还要确认供电和外设初始化。";
    const [question,options,correct,why]=quiz;
    const u={id:f.id+"-"+key,experiment:false,group:"系列课程",level:levelName,minutes:levelName==="入门"?8:15,
      photo:extra.photo||f.photo,title,concept,principle,terms,lab:extra.lab||title,task,hint:wiring,
      objectives:[terms[0][0]+" 的用途","读懂 "+label+" 与输出的关系",task],
      deep:[["在 "+f.model+" 上定位信号",wiring+" "+condition],["动手做一次对照实验",task+" 保持接线不变，先记录默认值，再试两个端点。若结果不符，先检查单位、有效电平和信号通路。"]],
      example:{title:label+"取 "+start+" "+unit,steps:["确认条件。"+formula,"代入 "+start+" "+unit+"，预测 "+prediction(start)+"。","改为 "+compare+" "+unit+"，与 "+prediction(compare)+" 对照。"],result:why},
      pitfalls:[f.tip,extra.pitfall||"探头显示的是理想信号。实物接线前应断电并核对板上引脚和允许电压。"],
      formula,question,options,correct,why,quiz:[extra.quiz||{question:"保持其他设置不变，将"+label+"调至 "+max+" "+unit+"，预测读数是多少？",options:[prediction(start),prediction(max),prediction(min)],correct:1,why:"代入本课的关系式验证。"+formula+"，结果为 "+prediction(max)+"。"}],
      dial:[...dial,prediction],trainer:{run,source,stimulus:extra.stimulus,signal:extra.signal||terms[0][0]}};
    units.push(u);ordered.push(u);f.lessons.push(u);
    return u;
  }
  // Retain existing lesson IDs, notes and quizzes when upgrading the four seminars.
  function upgrade(f,signal,source,run,task,hint){
    const u=lookup("chip-"+f.id);
    if(f.id==="8051")u.level="基础";
    Object.assign(u,{group:"系列课程",trainer:{signal,source,run},photo:f.photo,task,hint});
    delete u.related;f.lessons.push(u);
  }


  const edges=["输入边沿数",0,20,1,5,"次"];
  const stm=family("stm32","STM32","STM32F103C8T6",3.3,"PA5","GPIOA→BSRR","PA1",72,
    "先在 RCC_APB2ENR 打开 IOPAEN。PA5 在 GPIOA_CRL 的第 20 至 23 位，配置 2 MHz 通用推挽输出时该字段为 0x2。",
    "F1 的 CRL/CRH 与 F4 的 MODER 不通用，移植前先选对参考手册。","stm32f103c8t6");
  const c51=family("8051","51 单片机","AT89S52",5,"P1.0","P1","P3.2",12,
    "采用经典 12T 内核。EA/VPP 拉高以使用片内程序存储器，接好晶振和高电平复位电路。P1、P2、P3 是带内部上拉的准双向口。",
    "不要把 STC 的 1T 定时参数直接套在 AT89S52 上。");
  function gpio(f,low=false,code){
    const {pin,volts,output}=f;
    const wiring=low?volts+" V → 2.2 kΩ → 红灯阳极，阴极接 "+pin+"。":pin+" → 1 kΩ → 红灯阳极，阴极接 GND。";
    add(f,"gpio","点亮第一盏灯 · "+pin,"入门","从 "+f.model+" 的输出脚出发，追踪 LED 的电流回路。",
      f.platform+" "+(low?"引脚拉低后，电流从电源经过灯流入引脚，称为灌电流。":"引脚拉高后，电流从引脚流经电阻与灯回到地，称为拉电流。")+" 本例用 2 V 近似红灯正向压降。",
      [[pin,"本课使用的数字输出脚"],[output,"目标端口或输出接口"],["限流","用串联电阻控制灯的电流"]],wiring,
      "切换输出位，比较引脚电平和灯的亮灭。",["输出位",0,1,1,0,""],
      "亮灯电流 ≈ ("+volts+" − 2) V ÷ "+(low?2.2:1)+" kΩ",
      code|| (v=>output+"  ·  "+pin+" ← "+v),
      v=>({duty:v,light:low?1-v:v,reading:((low?1-v:v)*(volts-2)/(low?2.2:1)).toFixed(2)+" mA",detail:pin+" = "+v+" · "+(v!==+low?"亮":"灭")}),
      ["按图接线，怎样让灯亮？",["输出 0","输出 1","断开导线"],low?0:1,low?"让阴极电位低于阳极，电流才能流过电阻和 LED。":"阳极侧需要高电平，同时必须有通向地的回路。"],
      {signal:pin,quiz:{question:"要把亮灯电流减小，其他条件不变如何操作？",options:["减小串联电阻","增大串联电阻","短接电阻"],correct:1,why:"压差近似不变时，电阻增大会使电流减小。"}});
  }
  function button(f,code){
    const p=f.input;
    add(f,"key","按键输入与消抖 · "+p,"基础","按一次却计了好几次，怎样区分机械抖动和第二次按下？",
      "上拉输入在松开时为 1，按下接地变为 0。每隔 2 ms 采一次样，连续 N 次相同才确认新状态。从第一次采样到确认跨越 N−1 个间隔。",
      [[p,"读取按键所在引脚"],["上拉","松开时提供确定的高电平"],["稳定窗口","首末两次有效采样的间隔"]],
      p+" 经 10 kΩ 上拉至 "+f.volts+" V，按键另一端接地。"+(f===c51?"先给 P3.2 写 1 释放端口。":"配置为数字输入。"),
      "改变按键低电平持续时间，比较 6 ms 与 20 ms 的稳定时间能否通过消抖。",
      ["连续采样次数",2,16,1,6,"次"],"确认窗口 = (N − 1) × 2 ms",code|| (v=>p+" · 每 2 ms 连续读低 "+v+" 次"),
      (n,t)=>({reading:(n-1)*2+" ms",duty:t>=(n-1)*2?1:0,detail:t>=(n-1)*2?"按下已确认":"稳定时间不足，忽略"}),
      ["连续 6 次相同，首末样本相隔多久？",["6 ms","10 ms","12 ms"],1,"6 次采样之间只有 5 段间隔，合计 10 ms。"],
      {signal:"确认信号",photo:"button6",stimulus:["低电平持续时间",0,40,2,20,"ms"],pitfall:"这里假定在下降沿立即采到第一个低电平，实际轮询可能再等一个采样周期。"});
  }
  function irq(f,source,config){
    add(f,"irq","外部中断 · "+source,"基础","用 "+f.input+" 接入转速脉冲，区分边沿和持续电平。",
      config+" 每个下降沿只增加一次计数。主循环在固定时间窗结束时读取并清零，避免在中断内等待串口。",
      [[source,"目标中断源"],["下降沿","从高电平切换为低电平的瞬间"],["快照","在短临界区读取并重置共享计数"]],
      f.input+" 接同电压域的脉冲源，信号源与开发板共地。","改变每转脉冲数，再输入 10 个下降沿，核对转速。",
      ["每转脉冲数",1,20,1,5,"个"],"转速 = 1 秒内下降沿数 × 60 ÷ 每转脉冲数",
      v=>config+"\n每转 "+v+" 个下降沿，采集 1 s",
      (v,x)=>pulse(x ? .5 : 1,x?1000/x:0,Number((60*x/v).toFixed(2))+" rpm","1 s 内 "+x+" 个下降沿"),
      ["保持低电平 100 ms 会产生多少个新的下降沿？",["100","10","0"],2,"只有从高到低的变化才会产生下降沿，持续低电平不会重复触发。"],
      {signal:source,stimulus:edges,pitfall:"按键弹跳会产生多个边沿，编码器信号也可能需要整形。"});
  }
  function adc(f,pin,bits,note){
    const top=2**bits-1;
    add(f,"adc","旋钮电压与 "+bits+" 位采样","基础","如何把 "+pin+" 上的电压换成程序能比较的整数？",
      note+" 这里按理想端点线性映射，舍入到最近的整数。实际转换受参考电压、采样时间与输入阻抗影响。",
      [[pin,"模拟输入"],["参考电压","本实验取 "+f.volts+" V"],["满量程码","全 1 时为 "+top]],
      "10 kΩ 电位器两端接 "+f.volts+" V 与 GND，滑动端接 "+pin+"。","分别测量 0%、50%、100% 三个位置，算出半量程的读数。",
      ["旋钮位置",0,100,1,50,"%"],"理想码 = round("+top+" × 位置 ÷ 100)",
      v=>pin+" · "+bits+" bit · Vin = "+(f.volts*v/100).toFixed(3)+" V",
      v=>({reading:Math.round(top*v/100)+" 码",duty:v/100,analog:true,detail:(v*f.volts/100).toFixed(3)+" V · 满量程 "+top}),
      ["输入达到参考电压时，理想读数是多少？",["0",String(top+1),String(top)],2,bits+" 位有 "+(top+1)+" 种编码，从 0 开始，最大码是 "+top+"。"],
      {signal:pin,photo:"pot10k"});
  }
  function uart(f,tx,setup,baud){
    add(f,"uart","串口发送 · 读懂一帧数据","进阶","在 "+tx+" 发送一个字节，为什么波形有十个位？",
      setup+" 约定 8N1，空闲为高。起始位为低，随后先发最低有效位，最后以一个高电平停止位结束。",
      [[tx,"串行发送端"],["8N1","8 个数据位、无校验、1 个停止位"],["LSB","权重最小的数据位"]],
      tx+" 接电平兼容的 USB 串口 RX 并共地，接收端设为 "+baud+" baud。","发送 65 和 85，按时间从左到右读出数据位，找出交替变化的那一帧。",
      ["发送字节",0,255,1,65,"十进制"],"帧时间 = 10 ÷ "+baud+" s，数据位按低位在前发送",
      v=>setup+"\nTX ← "+hex(v),
      v=>({reading:v+" · "+hex(v),bits:frame(v),detail:"0 | "+byte(v).join(" ")+" | 1　"+(1e6*10/baud).toFixed(1)+" µs"}),
      ["发送 0x01，起始位之后的第一位是什么？",["1","0","停止位"],0,"0x01 的最低位为 1，数据从最低位开始发送。"],
      {signal:tx,quiz:{question:"8N1 连续发送 3 个字节至少占多少位时间？",options:["24","27","30"],correct:2,why:"每帧还有起始位和停止位，所以共 30 位时间。"}});
  }
  function alarm(f,source,setup){
    add(f,"alarm","综合项目 · 超速报警器","综合","把事件计数、定时采样和 "+f.pin+" 指示灯组合成一台转速报警器。",
      setup+" 每秒取一次计数，每圈 2 个脉冲。达到设定转速就报警，下降到阈值以下熄灭。真实项目可以另设较低的解除阈值避免反复切换。",
      [[source,"每转形成两个有效事件"],["采集窗","本例固定为一秒"],["阈值","达到该转速时报警"]],
      f.input+" 接传感器数字输出，"+f.pin+" 接第一课的限流指示灯，共地。","设阈值 300 rpm，依次送入 9、10、11 个脉冲，找出刚好触发报警的一次。",
      ["报警阈值",60,600,30,300,"rpm"],"最少脉冲数 = 阈值 × 2 ÷ 60",
      v=>source+" · 1 s 快照\n报警 ← count × 30 ≥ "+v+"\n指示 → "+f.pin,
      (v,x)=>({reading:v/30+" 个起报",duty:+(x*30>=v),detail:x*30+" rpm · "+(x*30>=v?"超速报警":"正常")}),
      ["阈值 300 rpm，采到 10 个脉冲时状态如何？",["正常","触发报警","数据无效"],1,"10 个脉冲对应每秒 5 转，恰好达到 300 rpm，比较条件包含等号。"],
      {signal:"报警状态",stimulus:["每秒脉冲数",0,24,1,10,"个"]});
  }

  // AT89S52, 12T. The serial lesson explicitly changes the crystal.
  gpio(c51,true,v=>"sbit LED = P1^0;\nLED = "+v+";");
  add(c51,"mask","流水灯 · 保留高四位","入门","P1 的高四位另有用途，如何只改低四位？",
    "用变量保存输出影子值。高四位与 0xF0 相与，清空低四位，再把灯号对应的单个 0 合并进去。写整口前先核对是否还有其他代码在改这个变量。",
    [["P1","八位端口"],["掩码","选择需要保留的位"],["影子值","软件保存的最近一次输出"]],
    "P1.0 至 P1.3 分别通过红灯及 2.2 kΩ 电阻接 5 V，低电平亮。","把灯号从 0 调到 3。位图从左到右为 P1.0 至 P1.7，观察哪一位变低。",
    ["灯号",0,3,1,1,""],"高四位预置 0xF，输出 = 255 − 2 的灯号次方",
    v=>"shadow = (shadow & 0xF0) | (0x0F ^ (1 << "+v+"));\nP1 = shadow;",
    v=>({reading:(255-2**v)+" · "+hex(255-2**v),bits:byte(255-2**v),detail:"P1."+v+" 亮 · 按位号 0 → 7 排列"}),
    ["点亮 P1.0，其余位为 1，写什么？",["0x01","0xFE","0xFF"],1,"只清最低位，二进制为 11111110，即 0xFE。"],{signal:"P1 位图"});
  button(c51,v=>"P3_2 = 1;  // 释放输入\n// 每 2 ms 采样，连续 "+v+" 次低有效");
  upgrade(c51,"T0 溢出",v=>"TMOD = (TMOD & 0xF0) | 1;\nTH0 = "+hex((65536-1000*v)>>8)+"; TL0 = "+hex((65536-1000*v)&255)+";\nTR0 = 1;",
    v=>pulse(.5,2*v,65536-v*1000+" 计数","每次溢出重装并翻转 P1.0 · "+hz(500/v)),
    "改变溢出间隔，读回 TH0、TL0 与翻转后的方波频率。","P1.0 接第一课的低有效灯，假设每次溢出立即重装并翻转引脚。");
  irq(c51,"INT0","IT0=1，EX0=1，EA=1，P3.2 释放为输入。");
  add(c51,"reload","定时器模式 2 · 自动重装","基础","怎样让硬件在每次溢出后自动恢复初值？",
    "12 MHz 的 12T 内核每微秒计一次。模式 2 的 TL0 向上数到溢出，硬件把 TH0 复制回 TL0，TH0 自己保持不变。",
    [["TH0","保存重装值"],["TL0","实际计数器"],["TF0","溢出标志"]],
    "观察 T0 内部事件，不需要外接时钟。若每次翻转 P1.0，可观察二分频方波。","比较 TH0 为 6 与 156 时的溢出周期，验证首周期也要初始化 TL0。",
    ["TH0",0,240,1,156,""],"溢出间隔 = (256 − TH0) µs",
    v=>"TMOD = (TMOD & 0xF0) | 2;\nTH0 = TL0 = "+hex(v)+"; TR0 = 1;",
    v=>pulse(.5,2*(256-v)/1000,256-v+" µs","翻转后 "+hz(500000/(256-v))),
    ["如何保证首周期也正确？",["只写 TH0","只写 TL0","同时初始化 TH0 和 TL0"],2,"第一次计数从 TL0 开始，后续溢出才从 TH0 重装。"],{signal:"翻转输出"});
  add(c51,"pwm","软件 PWM · 调光与中断预算","进阶","AT89S52 没有通用硬件 PWM，如何用定时节拍调光？",
    "每 100 µs 进入一次定时中断，软件相位从 0 数到 99。相位小于亮灯份额时把 P1.0 拉低，剩余时间释放，周期 10 ms。注意给主循环留时间。",
    [["相位","当前周期内的节拍编号"],["低有效","电平为零时亮灯"],["抖动","中断延迟引起的边沿偏移"]],
    "沿用 P1.0 灌电流接法，使用上一课模式 2 的 100 µs 节拍。","设置亮灯 25%，观察引脚高电平占比为何是 75%。",
    ["亮灯份额",0,100,1,25,"%"],"高电平占比 = 100% − 亮灯份额",
    v=>"// 每 100 µs 调用\nLED = phase < "+v+" ? 0 : 1;\nif (++phase == 100) phase = 0;",
    v=>({...pulse(1-v/100,10,100-v+" %","100 Hz · 亮灯 "+v+"%"),light:v/100,inverted:true}),
    ["每周期 100 拍，每拍 100 µs，频率是？",["100 Hz","1 kHz","10 kHz"],0,"一周期 10 ms，取倒数得到 100 Hz。"],{signal:"P1.0"});
  uart(c51,"P3.1","本课换用 11.0592 MHz 晶振，SMOD=0，串口模式 1，T1 模式 2，TH1=TL1=0xFD，启动 T1。",9600);
  alarm(c51,"INT0","恢复 12 MHz，T0 每 10 ms 溢出，累计 100 次取 INT0 快照。P1.0 输出 0 表示报警。");
  // STM32F103. Separate the bus clock, timer clock and peripheral events.
  gpio(stm,false,v=>"RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;\nGPIOA->CRL = (GPIOA->CRL & ~(15u<<20)) | (2u<<20);\nGPIOA->BSRR = 1u << "+(v?5:21)+";");
  button(stm,v=>"// PA1 输入上拉，2 ms 一次\npressed = !(GPIOA->IDR & (1u<<1));\n// 连续 "+v+" 次才确认");
  add(stm,"clock","时钟树 · 从 HSE 到 TIM2","基础","为什么 PCLK1 只有 36 MHz，TIM2 却能以 72 MHz 工作？",
    "假定外部 8 MHz 晶振直接送入 PLL，AHB 不分频，APB1 二分频。F103 的 APB 预分频不为 1 时，对应定时器时钟等于总线频率的两倍。",
    [["HSE","外部高速时钟"],["PLL","锁相环倍频"],["PCLK1","APB1 外设时钟"]],
    "内部时钟树实验。实物须核实晶振、Flash 等待周期和系统时钟切换状态。","选择 9 倍频，对比 APB1 与 TIM2 时钟，再将倍率改为 6。",
    ["PLL 倍率",3,9,1,6,"倍"],"TIM2CLK = 8 MHz × 倍率 ÷ 2 × 2",
    v=>"HSE 8 MHz → PLL ×"+v+" → AHB /1\nAPB1 /2 → TIM2 ×2",
    v=>pulse(.5,.001/(8*v),8*v+" MHz","PCLK1 = "+4*v+" MHz"),
    ["9 倍频时 APB1 频率是多少？",["72 MHz","36 MHz","8 MHz"],1,"8 乘 9 为 72 MHz，再经 APB1 二分频得到 36 MHz。"],{signal:"TIM2CLK"});
  irq(stm,"EXTI1","AFIO 选择 PA1，EXTI1 使能下降沿，在 NVIC 开中断，向 PR 对应位写 1 清挂起。");
  add(stm,"timer","定时器 · PSC 与 ARR","基础","怎样得到一个精确的毫秒节拍？",
    "TIM2 时钟假定为 72 MHz，PSC 为 71 时计数频率 1 MHz。向上计数包含零和 ARR。更新事件将预装载值送入工作寄存器，启用中断前注意清除初始化产生的更新标志。",
    [["PSC","预分频寄存器"],["ARR","计数上限"],["UG","软件产生更新事件"]],
    "观察 TIM2 内部更新事件，另设每次更新翻转 PA5，不需要把计数器接到引脚。","设置 ARR 为 999，比较更新频率与每次翻转输出的频率。",
    ["ARR",99,9999,100,999,""],"更新频率 = 72 MHz ÷ 72 ÷ (ARR + 1)",
    v=>"TIM2->PSC = 71; TIM2->ARR = "+v+";\nTIM2->EGR = TIM_EGR_UG;\nTIM2->SR = 0; TIM2->CR1 |= TIM_CR1_CEN;",
    v=>pulse(.5,2*(v+1)/1000,hz(1e6/(v+1)),"PA5 翻转后 "+hz(5e5/(v+1))),
    ["1 MHz 计数，1 ms 更新一次，ARR 应为？",["1000","999","1001"],1,"计数器从 0 数到 999 已经经历了 1000 个计数。"],{signal:"PA5 翻转"});
  upgrade(stm,"PA0 · TIM2_CH1",v=>"TIM2->PSC = 71; TIM2->ARR = 19999;\nTIM2->CCR1 = "+v+";  // PWM1",
    v=>pulse(v/20000,20,(v/200).toFixed(2)+" %","高电平 "+v+" µs · 周期 20 ms"),
    "把比较值从 1000 调到 2000，在波形上核对脉宽和周期。","PA0 复用推挽接舵机信号，独立匹配电源，与主控共地。模型只验证控制脉冲。");
  adc(stm,"PA0 · ADC1_IN0",12,"将 PA0 切回模拟输入，配置 ADC 时钟并校准。若 PCLK2 是 72 MHz，六分频可得 12 MHz。");
  uart(stm,"PA9","USART1 默认映射，PCLK2 取 72 MHz，16 倍过采样，BRR=0x1D4C。",9600);
  add(stm,"dma","DMA · 连续采样的双半区","进阶","传感器一直在写，CPU 什么时候能安全地处理一段数据？",
    "用 DMA1 通道 1 把 ADC1 的半字写入循环缓冲，存储器地址递增。半传输中断交出前半区，传输完成中断交出后半区。CPU 需要在写指针回绕前处理完。",
    [["CNDTR","传输项数，按配置宽度计数"],["HT","半传输标志"],["TC","传输完成标志"]],
    "PA0 接上一课的电位器。假定外部触发 ADC 每秒采样 10000 次，DMA 每项 16 位。","先把处理耗时调到 10 ms，再增加缓冲区，找出避免覆盖的容量。",
    ["缓冲区项数",40,400,20,160,"项"],"一半缓冲区的填充时间 = 项数 ÷ 2 ÷ 10000 s",
    v=>"DMA1_Channel1->CNDTR = "+v+";\n// 循环模式，半字传输，HT + TC",
    (v,t)=>pulse(.5,v/10,v/20+" ms",v*2+" B · "+(t<v/20?"处理及时":"有覆盖风险")),
    ["160 个半字需要多少内存？",["80 B","160 B","320 B"],2,"每个半字 2 字节，160 个半字需要 320 字节。"],
    {signal:"当前写入半区",stimulus:["处理耗时",1,25,1,10,"ms"]});
  alarm(stm,"EXTI1","PA1 下降沿触发 EXTI1。TIM2 每 1 ms 更新一次，累计 1000 次后取出计数，PA5 高电平报警。");
  const avr=family("avr","AVR / Arduino","Uno R3 · ATmega328P",5,"D9","PORTB1","D2",16,
    "Arduino Uno R3 使用 16 MHz 的 ATmega328P。D9 对应 PB1，先把 DDRB 的第 1 位置 1，再通过 PORTB 改电平。机械按键 D2 可作为 INT0 输入。",
    "Uno R4 的处理器不同，不能照搬 AVR 的寄存器定义。","atmega");
  gpio(avr,false,v=>"pinMode(9, OUTPUT);\ndigitalWrite(9, "+v+");");
  button(avr);irq(avr,"INT0","在 D2 上用 attachInterrupt 配置 FALLING，处理函数只做计数。");
  adc(avr,"A0 · ADC0",10,"使用默认 AVCC 参考并假定为 5 V，analogRead(A0) 返回整数。");
  upgrade(avr,"D9 · OC1A",v=>"analogWrite(9, "+v+");",v=>pulse(v/255,2.04,(5*v/255).toFixed(2)+" V","占空比 "+pct(v/255)),
    "比较命令 64 与 128 的平均电压，观察相同的峰值。","D9 经 1 kΩ 接 LED 后接地，默认 Timer1 输出约 490 Hz。");
  uart(avr,"D1","Serial.begin(9600)，UART0 与板载 USB 串口共用。",9600);
  alarm(avr,"INT0","用 millis() 定时读取计数快照，读取多字节变量时临时保护临界区。");
  const pico=family("rp2040","RP2040 / Pico","Raspberry Pi Pico",3.3,"GP15","Pin.value","GP14",125,
    "初代 Pico 使用 RP2040，本课选择 MicroPython。用 machine.Pin 指定 GPIO 编号，设置 OUT 后调用 value 写电平。GP15 是物理排针 20。",
    "GP 编号不同于排针顺序，Pico W 的板载灯也不能照搬初代 Pico。","pico");
  gpio(pico,false,v=>"from machine import Pin\nPin(15, Pin.OUT).value("+v+")");
  button(pico);irq(pico,"Pin.irq","为 GP14 配置 Pin.IRQ_FALLING；在硬中断中避免动态分配。");
  upgrade(pico,"GP26 · ADC0",v=>"adc = machine.ADC(26)\n# 假定 adc.read_u16() 返回 "+v,
    v=>({reading:(3.3*v/65535).toFixed(3)+" V",analog:true,duty:v/65535,detail:"API 理想比例 "+pct(v/65535)}),
    "改变 read_u16 返回码，核对电压与满量程比例。","GP26 接电位器中点，两端接 3V3 与 GND。这里反推码值对应的电压。");
  uart(pico,"GP0","UART(0, baudrate=9600, tx=Pin(0), rx=Pin(1))，与 USB REPL 区分。",9600);
  alarm(pico,"Pin.irq","用 ticks_diff 处理毫秒计数回绕，每秒把快照交给主循环，GP15 驱动外接指示灯。");

  // Shared exercises use the selected part's pad names, event routing and
  // peripheral budget. The cycle benchmark is a stated assumption, not a spec.
  function budget(f,peripheral,note){
    add(f,"budget",peripheral+" · 实时处理预算","进阶","在 "+f.model+" 上，处理一次事件能用多少个 CPU 周期？",
      note+" 假设内核按 "+f.clock+" MHz 运行，按固定速率接收事件。单次处理周期数含入口和退出开销。用每秒所需周期除以可用周期，估算单核负载。",
      [[peripheral,"本实验考虑的事件来源"],["周期预算","两次事件之间可用的内核周期"],["余量","可用于后台任务和突发延迟的时间"]],
      "无需外接负载。假设事件等间隔到达，观察 CPU 忙信号。","增加每次处理的周期数，找到负载达到 100% 的边界，再考虑怎样批量处理。",
      ["事件频率",1,100,1,10,"kHz"],"单次周期预算 = "+f.clock+" × 1000 ÷ 事件频率（kHz）",
      v=>peripheral+" → "+v+" kHz\nCPU = "+f.clock+" MHz",
      (v,x)=>pulse(Math.min(1,x*v/f.clock/1000),1/v,Math.floor(f.clock*1000/v)+" 周期","负载 "+pct(x*v/f.clock/1000)+(x*v>=f.clock*1000?" · 无余量":" · 有余量")),
      ["处理开销不变，事件速率加倍后负载怎样变化？",["减半","不变","加倍"],2,"每秒处理次数加倍，所需的内核周期数也加倍。"],
      {signal:"CPU 忙",stimulus:["单次开销",100,50000,100,1000,"周期"],pitfall:"时钟为课堂假设。平均利用率低于 100% 也不能排除瞬时延迟和缓冲溢出。"});
  }
  function route(args,interrupt,setup,peripheral,note,analog){
    const f=family(...args);
    gpio(f);button(f);irq(f,interrupt,setup);
    if(analog)adc(f,...analog);
    budget(f,peripheral,note);
    alarm(f,interrupt,note+" 用独立的一秒时间窗采集 "+interrupt+" 事件，避免等待外设时阻塞计数。");
  }
  route(["gd32","GD32","GD32F103C8T6",3.3,"PA5","GPIO_BOP","PA1",108,
    "在 GD32 标准外设库中先开 RCU_GPIOA，再用 gpio_init 配置推挽输出。GPIO_CTL0 管低八位，BOP 和 BC 可以按位改变输出。",
    "GD32 库中 TIMER1 与其他厂商命名不同，要核对器件手册。"],
    "EXTI1","开启 RCU_AF，将 PA1 连接到 EXTI_1，配置下降沿并清除中断标志。",
    "TIMER1","区分 RCU 的总线时钟和定时器输入时钟，更新中断可驱动周期任务。",
    ["PA0 · ADC0",12,"先开启 ADC0 时钟，再设置模拟输入及通道采样时间，完成校准后读取规则组。"]);
  route(["nrf52","Nordic nRF","nRF52840",3.3,"P0.13","OUTSET / OUTCLR","P0.11",64,
    "假设使用裸芯片外接灯，配置 PIN_CNF 的 DIR 后通过 OUTSET 或 OUTCLR 写单个位。输入时需要接通输入缓冲，注意低功耗设置。",
    "本课为外接高有效 LED。nRF52840 DK 的板载灯为低有效，需反转逻辑。"],
    "GPIOTE","将 GPIOTE 输入事件极性设为 HiToLo，检查对应 EVENTS_IN 并清除。",
    "PPI","可把 GPIOTE 事件通过 PPI 路由到 TIMER 的计数任务，比较逐次进入 CPU 与硬件累计的开销。");
  route(["ra","Renesas RA","RA4M1",3.3,"P105","R_IOPORT_PinWrite","P104",48,
    "使用 FSP 的 Pins 配置选择普通端口功能，再由 IOPORT 初始化 P105 的输出方向和电平。PmnPFS 同时管理方向、上下拉和复用。",
    "本例假设 3.3 V 供电。使用 Uno R4 时应按实际板级电源和引脚图重新核对。"],
    "端口轮询","用 GPT 定时采样 P104，仅当上一拍高且当前低时累计一次，输入脉冲须足够宽。",
    "GPT","GPT 周期回调可以负责采样和记录边沿，耗时的日志留到主循环。",
    ["P000 · AN000",14,"在 FSP 中选择 ADC14 的 14 位模式和单次扫描，假定参考电压为 3.3 V。"]);
  route(["imxrt","NXP i.MX RT","i.MX RT1062",3.3,"GPIO_AD_B0_03","GPIO1_DR_SET","GPIO_AD_B0_02",600,
    "先在 IOMUXC 选择 ALT5 普通 GPIO 功能，使用低速 GPIO1 路由。GPIO_AD_B0_03 对应 GPIO1_IO03，GDIR 设置方向后再写数据。",
    "高速 GPIO6 与 GPIO1 共享部分焊盘，先核对实际路由。"],
    "GPIO1_IO02","设置 GPIO1 的边沿触发，打开对应 IMR 位，向 ISR 标志写 1 确认。",
    "eDMA","可通过 eDMA 批量搬运缓冲区。若 Cortex-M7 打开数据缓存，需要检查缓存一致性和 DMA 可访问的内存。");
  route(["msp430","TI MSP430","MSP430G2553",3.3,"P1.0","P1OUT","P1.3",16,
    "在 MSP430G2553 上先选 GPIO 功能，P1DIR 的 BIT0 置位后用 P1OUT 控制灯。若使用内部上拉，需要同时配置 P1REN 和 P1OUT。",
    "看门狗复位后可能已运行，启动代码应明确配置。"],
    "PORT1","P1IES 选高到低，清 P1IFG 后开启 P1IE 与全局中断。",
    "Timer_A","可让 ACLK 驱动 Timer_A，在两个事件间进入低功耗模式。唤醒耗时也要纳入处理预算。",
    ["P1.4 · A4",10,"启用 ADC10AE0 对应模拟通道，本课选用电源作为参考。"]);
  route(["pic32","Microchip PIC32","PIC32MX250F128B",3.3,"RB7","LATBSET / LATBCLR","RB8",40,
    "确认引脚处于数字模式，清 TRISB 的目标位作为输出，再写 LATB。输入读 PORTB，输出通过锁存器的 SET 和 CLR 别名按位改变。",
    "TRIS 位为 1 时是输入，别和其他平台的方向位混用。"],
    "Change Notice","启用端口变化通知并读 PORTB 消除不匹配，只累计由高到低的事件。",
    "Timer2","Timer2 计时依赖 PBCLK 和预分频，不能直接套用 CPU 频率。");
  route(["esp8266","ESP8266","ESP8266EX",3.3,"GPIO5","digitalWrite","GPIO4",80,
    "在 ESP8266 Arduino Core 使用原始 GPIO 编号，GPIO5 和 GPIO4 常用于外接数字器件。先设置 pinMode，再写输出电平。",
    "启动绑带脚会影响上电模式，开发板标的 D 编号也不同于 GPIO 号。"],
    "GPIO 中断","为 GPIO4 注册 FALLING，回调应位于 IRAM，避免在中断中等待网络。",
    "Wi-Fi 收包","给网络栈预留执行时间，接收回调只复制必要数据，解析和显示放在主循环。");
  route(["fe310","SiFive RISC-V","FE310-G002",3.3,"GPIO19","output_val","GPIO18",16,
    "清除对应 iof_en 位以选择软件 GPIO，设置 output_en，确认 out_xor 不反相后写 output_val。使用芯片编号，板上排针另查原理图。",
    "FE310 的时钟源可变，这里用 16 MHz 作预算练习。"],
    "PLIC","在 GPIO 开启 fall_ie，通过 PLIC 认领中断、清 fall_ip，最后完成中断。",
    "机器计时器","比较 mtime 和 mtimecmp 触发定时中断，计时器的时基与内核时钟要分开处理。");
  route(["k210","Kendryte","K210",3.3,"IO12","GPIOHS0","IO13",400,
    "假定 IO 所在电源组为 3.3 V。先通过 FPIOA 把内部 GPIOHS0 映射到 IO12，再设置输出方向。物理焊盘号与 GPIOHS 通道号相互独立。",
    "实物应先确认 IO 电源组以及摄像头、存储器占用情况。"],
    "GPIOHS1","IO13 映射到 GPIOHS1，打开下降沿事件并由 PLIC 分发。",
    "KPU 完成事件","推理结束后用事件交接缓冲区，不在回调中绘制整帧。本课只看一个 CPU 核处理事件的预算。");
  route(["bl702","Bouffalo Lab","BL702",3.3,"GPIO11","GLB GPIO","GPIO12",144,
    "通过 GLB 选择 GPIO 功能并设置驱动能力与输出方向。确认封装和板级连接允许使用 GPIO11、GPIO12，外接负载先限流。",
    "休眠前后要核对引脚保持状态和时钟恢复顺序。"],
    "GPIO 下降沿","为 GPIO12 设置下降沿触发，检查并清除对应中断标志。",
    "BLE 收包","将无线接收与应用层处理分开，统计一批数据的事件数与回调耗时，评估是否需要队列。");
  // Application labs combine the earlier measurements with a design constraint.
  function project(id,title,problem,method,signal,limit,wiring,task,dial,formula,stimulus,solve,quiz){
    const f=tracks.find(t=>t.id===id);
    add(f,"project","综合项目 · "+title,"综合",problem,method,
      [[signal,"需要测量或估算的量"],[dial[0],"设计时可以调整的参数"],[stimulus[0],"工作台注入的测试条件"]],
      wiring,task,dial,formula,v=>f.model+" · "+title+"\n"+dial[0]+" = "+v+" "+dial[5]+"\n"+limit,
      solve,quiz,{signal,stimulus,pitfall:limit});
  }
  project("avr","光控夜灯","环境越暗，怎样让 D9 上的灯越亮？",
    "把光敏电阻接电源侧，固定电阻接地。光越强，分压越高。把 A0 的 10 位码与阈值比较，在低于阈值时按差值比例调节 Timer1 的 OC1A 输出。",
    "D9 占空比","光敏电阻的分压不与照度成正比，实物需要标定阈值。",
    "分压中点接 A0，D9 通过 1 kΩ 和 LED 接地。","把 ADC 读数设为 256，改变关灯阈值，找出半亮时的设置。",
    ["关灯阈值",128,1024,128,512,"码"],"亮度 = max(0, 1 − 读数 ÷ 阈值)",["ADC 读数",0,1023,1,256,"码"],
    (v,x)=>{const d=Math.max(0,1-x/v);return pulse(d,2.04,pct(d),"analogWrite 命令 "+Math.round(255*d))},
    ["阈值 512，读数 768 时怎样？",["全亮","半亮","熄灭"],2,"读数已经超过阈值，负的亮度命令被限制为零。"]);
  project("rp2040","PIO 生成方波","怎样让 CPU 忙于采样时，另一个引脚仍稳定输出时钟？",
    "将 GP15 交给 PIO。状态机以 1 MHz 执行两条交替置位、清零的 SET 指令，用硬件 wrap 循环，每条指令再加入同样多的延迟周期。",
    "GP15","假定无 side-set 占用延迟字段，不计 FIFO 等待。","配置 set_base 为 GP15，接逻辑分析仪与共地。",
    "先得到 50 kHz 方波，再只改变状态机频率，观察脉宽。",
    ["额外延迟",0,31,1,9,"周期"],"方波频率 = 状态机频率 ÷ [2 × (1 + 延迟)]",["状态机频率",100,2000,100,1000,"kHz"],
    (v,x)=>pulse(.5,2*(1+v)/x,hz(x*500/(1+v)),"高电平 "+(1000*(1+v)/x).toFixed(2)+" µs"),
    ["每条指令延迟 9 拍，完整周期占几拍？",["9","18","20"],2,"置位和清零各占 1 加 9 拍，总计 20 拍。"]);
  project("gd32","风扇转速反馈","为何低速时转速读数经常跳动？",
    "用 TIMER1 划分采集窗，EXTI1 统计风扇反馈的下降沿。假定一圈两脉冲，少计或多计一次都会使转速变化一个最小刻度。拉长时间窗可以提高分辨率。",
    "转速刻度","风扇供电另接，开漏测速端要上拉到主控允许的电压。","测速输出接 PA1，风扇地与开发板共地。","比较 100 ms 和 1000 ms 时，少计一个脉冲产生的偏差。",
    ["采集窗",100,2000,100,500,"ms"],"最小刻度 = 30000 ÷ 采集窗毫秒数",["窗内脉冲数",0,80,1,10,"个"],
    (v,x)=>({reading:Number((30000/v).toFixed(2))+" rpm/脉冲",analog:true,duty:x/80,detail:"转速 "+(x*30000/v).toFixed(1)+" rpm · 曲线表示计数占量程比例"}),
    ["延长采集窗的代价是什么？",["更新变慢","脉冲变宽","电源升压"],0,"需要等到时间窗结束才能计算一次新转速。"]);
  project("nrf52","低功耗蓝牙信标","调整广播间隔会怎样影响平均电流？",
    "把一次广播活动近似成 3 ms 的恒流脉冲，其余时间按 5 µA 睡眠。对两个状态的电流按持续时间加权，再与电流分析仪测得的平均值对比。",
    "广播电流","电流是练习假设，未计随机广播延迟和电源损耗。","观察供电支路，板上调试器和指示灯电流应独立扣除。","保持 6 mA 峰值，对比 100 ms 与 1000 ms 间隔的平均电流。",
    ["广播间隔",100,2000,100,500,"ms"],"平均电流 = 5 + (峰值 µA − 5) × 3 ÷ 间隔 ms",["峰值电流",2,15,1,6,"mA"],
    (v,x)=>pulse(3/v,v,(5+(1000*x-5)*3/v).toFixed(2)+" µA","活动时间 3 ms · 睡眠 "+(v-3)+" ms"),
    ["延长广播间隔通常会怎样？",["发现更快","平均功耗下降","睡眠时间缩短"],1,"单位时间内广播活动减少，但扫描端可能等得更久。"]);
  project("ra","ADC14 电压报警","怎样在模拟量超过阈值时点亮报警灯？",
    "使用 FSP 配置 ADC14 单次扫描，以 3300 mV 为参考。先把阈值向上取整到整数码，再比较采样值，避免浮点数的单位混淆。",
    "报警电平","比较器只使用量化后的读数，边界处需要考虑误差。","P000 接电位器中点，P105 接限流灯。","设为 1650 mV，分别输入 8191 和 8192，观察分界。",
    ["阈值电压",100,3200,50,1650,"mV"],"阈值码 = ceil(16383 × 阈值 ÷ 3300)",["采样值",0,16383,1,8192,"码"],
    (v,x)=>{const n=Math.ceil(16383*v/3300);return {reading:n+" 码",duty:+(x>=n),detail:x>=n?"报警":"正常"}},
    ["14 位半量程阈值码向上取整为？",["8192","8191","4096"],0,"16383 的一半是 8191.5，向上取整为 8192。"]);
  project("imxrt","音频双缓冲","如何让音频处理赶在下一块数据到达前完成？",
    "SAI 以 48 kHz 采集双声道音频，eDMA 交替写入两个缓冲。每帧含两个 16 位样本。CPU 处理上一块的时限就是下一块的填充时间。",
    "CPU 忙","没有分析缓存和总线竞争，应留出安全余量。","使用兼容的 SAI 音频编解码器，核对位时钟、帧同步和数据方向。","设处理耗时 4 ms，比较每块 192 与 240 帧的余量。",
    ["每块帧数",48,960,48,240,"帧"],"时限 = 每块帧数 ÷ 48 ms",["处理时间",1,20,1,4,"ms"],
    (v,x)=>pulse(Math.min(1,x*48/v),v/48,v/48+" ms","双缓冲 "+8*v+" B · "+(x*48<v?"及时":"无余量")),
    ["两块各 240 帧共占多少字节？",["480","960","1920"],2,"每帧四字节，两块一共 480 帧，需要 1920 字节。"]);
  project("msp430","低功耗定时唤醒","怎样每隔一秒从 LPM3 唤醒一次？",
    "给 Timer_A 选择由 32768 Hz 晶振提供的 ACLK，向上计数到 CCR0。比较中断唤醒 CPU，处理采样后重新睡眠。这里将一次唤醒折算成固定的活动时间。",
    "活动窗口","前提是 ACLK 在所选低功耗模式仍运行且晶振已稳定。","核对 XIN、XOUT 和晶体负载。用 P1.0 标记活动时间。","设 CCR0 为 32767，比较不同任务耗时的活动占比。",
    ["CCR0",4095,65535,4096,32767,""],"周期 = (CCR0 + 1) ÷ 32768 s",["活动时长",1,100,1,10,"ms"],
    (v,x)=>{const ms=(v+1)*1000/32768;return pulse(x/ms,ms,ms+" ms","活动占比 "+pct(x/ms))},
    ["CCR0 为 16383，多久唤醒？",["0.5 s","1 s","2 s"],0,"计数 16384 次，正好是 32768 Hz 时钟的半秒。"]);
  project("pic32","Timer2 蜂鸣提示","怎样选择 PR2，让输出比较模块产生不同音高？",
    "假设 40 MHz 外设总线，Timer2 八分频后为 5 MHz。让 OC1 工作于 PWM 模式，周期由 PR2 决定。更改占空比可以保持音高同时改变高电平宽度。",
    "OC1","本课观察逻辑电平，不模拟扬声器的声压和频响。","通过 PPS 把 OC1 映射到允许的引脚，蜂鸣器经驱动级供电。","设 PR2 为 4999，再把占空比从 50% 调到 20%，观察频率。",
    ["PR2",999,9999,500,4999,""],"频率 = 5000000 ÷ (PR2 + 1)",["占空比",10,90,10,50,"%"],
    (v,x)=>pulse(x/100,(v+1)/5000,hz(5e6/(v+1)),"比较值 "+Math.round((v+1)*x/100)),
    ["只改 OC1 占空比会怎样？",["周期翻倍","频率不变","总线分频改变"],1,"计数时钟和 PR2 都不变，周期也保持不变。"]);
  project("esp8266","离线数据队列","Wi-Fi 暂时中断，多少秒后会开始丢样？",
    "每个样本为 16 字节，自建 4096 字节环形缓冲，用独立计数区分空和满。断线期间只写入，不上传。重连后必须让平均上传速率高于采样速率。",
    "缓冲占用","假设断线时缓冲为空，未计重传和协议开销。","模拟网络断开，不建立真实连接。GPIO4 可接入事件传感器。","每秒 16 个样本时，比较断开 16 秒和 17 秒的丢样量。",
    ["采样速率",1,64,1,16,"次/s"],"可缓存时间 = 256 ÷ 每秒样本数",["断线时间",0,60,1,17,"s"],
    (v,x)=>({analog:true,duty:Math.min(1,v*x/256),reading:Number((256/v).toFixed(3))+" s",detail:"占用 "+Math.min(256,v*x)+" / 256 · 溢出 "+Math.max(0,v*x-256)+" 个"}),
    ["缓冲恰好装满后如何追上进度？",["停止上传","上传和采样等速","平均上传更快"],2,"只有消耗速度高于产生速度，积压才会减少。"]);
  project("fe310","机器定时器节拍","用 32768 Hz 的时间基准生成周期任务时，为什么会累积误差？",
    "RISC-V 的 mtime 单调递增。把 mtimecmp 设置为上一次截止值加步长，避免把处理延迟累加进周期。若步长不能整除时基，可交替选择相邻步长。",
    "节拍输出","RV32 中写 64 位比较值需按手册顺序处理，避免中间值误触发。","假定 RTC 时基为 32768 Hz。GPIO19 每次到期翻转。","令步长为 33，比较 100 次截止间隔与 100 ms 的差异。",
    ["步长",1,128,1,33,"tick"],"间隔 = 步长 ÷ 32768 s",["累计间隔数",1,1000,1,100,"次"],
    (v,x)=>pulse(.5,v*2000/32768,(v*1000/32768).toFixed(4)+" ms","累计 "+(v*x*1000/32768).toFixed(3)+" ms · 翻转输出"),
    ["如何避免累加固定处理延迟？",["从处理结束再计时","从上次截止值递推","减半时钟频率"],1,"从上次截止值递推可以保留计划时间轴。"]);
  project("k210","摄像头帧处理","连续图像送入处理任务时，哪一步限制了可用帧率？",
    "DVP 交替写两块 RGB565 帧缓冲，每帧 320 × 240 像素。把预处理、推理和显示看成串行处理，估算能否在下一帧就绪之前完成。",
    "处理占用","模型不调用摄像头和 KPU，不含同步等待及其他内存分配。","视为 DVP 已从传感器接收稳定帧流，FPIOA 引脚按模块核对。","输入 30 帧每秒，比较单帧处理 30 ms 和 35 ms。",
    ["输入帧率",5,60,5,30,"fps"],"帧间隔 = 1000 ÷ 帧率 ms",["单帧处理",5,100,5,35,"ms"],
    (v,x)=>pulse(Math.min(1,v*x/1000),1000/v,(1000/v).toFixed(2)+" ms","双缓冲 300 KiB · "+(v*x<1000?"可跟上":"有丢帧风险")),
    ["RGB565 每像素需要多少字节？",["1","2","3"],1,"红绿蓝分别占 5、6、5 位，合计 16 位即 2 字节。"]);
  project("bl702","BLE 数据分包","怎样把一段传感器记录装进多条通知？",
    "ATT 通知占用一个操作码和两个字节的属性句柄。用协商后的 ATT_MTU 减 3 得到单条通知最大值长度，再为应用序号保留两个字节。",
    "末包占用","每条通知可能继续分片，不用通知数量推断真实空口延迟。","假定已建立 BLE 连接并启用通知，模拟分包，不发射无线信号。","设置 MTU 为 23，比较 36 与 37 字节需要的通知数。",
    ["ATT_MTU",23,243,5,103,"B"],"每条有效负载 = MTU − 3 − 2 B",["数据长度",1,512,1,37,"B"],
    (v,x)=>({reading:(v-5)+" B",analog:true,duty:((x-1)%(v-5)+1)/(v-5),detail:"共 "+Math.ceil(x/(v-5))+" 条 · 末包数据 "+((x-1)%(v-5)+1)+" B"}),
    ["MTU 为 23，每条带两字节序号，可装多少数据？",["18 B","20 B","23 B"],0,"先减 ATT 的 3 字节，再减去序号的 2 字节。"]);
  for(const track of tracks){
    for(const [i,u] of track.lessons.entries()){
      if(track.id!=="esp32")u.track=track.id;
      if(u.trainer){
        u.order=i+1;
        const [,min,max,step,start,,predict]=u.dial;
        const target=min+step*Math.round((max-min)*.72/step);
        u.trainer.goal=predict(target)===predict(start)?predict(start===max?min:max):predict(target);
      }
    }
  }
  const electives=ordered.filter(u=>!u.track&&!core.includes(u));
  ordered.splice(0,ordered.length,...tracks.flatMap(t=>t.lessons),...electives);
  Object.assign(window.Academy,{tracks,trackFor:u=>tracks.find(f=>f.lessons.includes(u))});
})();
