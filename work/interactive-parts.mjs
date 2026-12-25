const row = (names,xs,y,side = "bottom") => names.map((name,i) => [name,xs[i],y,null,side]);
const model = (key,name,category,width,ratio,contacts,tags = [],options = {}) =>
  ({key,name,category,width,ratio,contacts,layout:"front",source:null,tags,generated:true,interactive:true,...options});
const tbPins = [11,22.3,33.4,44.4,55.5,66.6,77.8,88.8];
const drvPins = [21.8,35.8,50,63.9,77.7];
const breadboardRows = [15.8,22.9,30,37,44.1,61,68,75.1,82.2,89.5];
const holes = (columns,x0,pitch,rows) => Array.from("ABCDEFGHIJ",(letter,r) =>
  Array.from({length:columns},(_,i) => [letter + (i + 1), x0 + pitch*i, rows[r],null,"bottom"])).flat();
const breadboard = holes(17,181/15.36,73.55/15.36,breadboardRows);
const breadboard400 = holes(30,93/17.74,54.9/17.74,
  [225,268,311,354,396,498,539,581,622,664].map((y) => y/8.87));
const railHoles = [131,463,795,1127,1459].flatMap((start) =>
  Array.from({length:5},(_,i) => (start + 46.3*i)/17.74));
for (const [label,y] of [["上+",90],["上−",137],["下+",757],["下−",804]]) {
  breadboard400.push(...row(railHoles.map((_,i) => label + (i+1)),railHoles,y/8.87));
}

export const interactiveParts = [
  model("pot10k","10 kΩ 线性电位器","交互输入",151,1,
    row(["GND","SIG","VCC"],[32.2,49.2,66],91.5),["B10K","旋钮","可调电阻","10k","模拟输入"],
    {note:"中间为滑动端，外侧两端按图接地和 3.3 V。"}),
  model("button6","6 mm 轻触按键","交互输入",112,1,[
    ["A1",6,33.8,null,"left"],["A2",94,33.8,null,"right"],
    ["B1",6,66,null,"left"],["B2",94,66,null,"right"],
  ],["开关","按钮","按键","pushbutton","轻触开关"],{indexName:"6 mm 轻触开关",note:"同排引脚相通。按住中央按钮时上下两排导通。"}),
  model("redled","5 mm 红光 LED","显示与照明",121,1,[
    ["A 阳极",45.1,97.8,null,"left"],["K 阴极",55,84.5,null,"right"],
  ],["红色","指示灯","发光二极管","灯泡"],{note:"长脚为正极，串联 220 Ω 限流电阻。"}),
  model("resistor10k","10 kΩ 轴向电阻","基础元件",162,1,[
    ["端子 1",2,50,null,"left"],["端子 2",98,50,null,"right"],
  ],["10k","10千欧","上拉","分压","下拉","棕黑橙金"],{note:"支持与光敏电阻组成分压电路。"}),
  model("usb5v","USB 5 V 供电板","电源",154,1,[
    ["5V",87.9,38.5,null,"right"],["GND",87.9,60.6,null,"right"],
  ],["USB-C","Type-C","5V","外接电源","舵机供电"],{note:"模拟已接入 5 V 电源，不计算电流上限。"}),
  model("l298n","L298N 双路电机驱动模块","驱动",206,1,[
    ["OUT1",11.5,50,null,"left"],["OUT2",11.5,60.5,null,"left"],
    ["OUT3",88.5,50,null,"right"],["OUT4",88.5,60.5,null,"right"],
    ...row(["VM","GND","5V"],[18.4,28.5,38.7],85),
    ...row(["ENA","IN1","IN2","IN3","IN4","ENB"],[54.7,60.3,66.1,71.8,77.6,83.1],97.5),
  ],["H桥","直流","小车","双路","电机"],{note:"按外接 5 V 逻辑供电模式建模。"}),
  model("tb6612","TB6612FNG 双路电机驱动板","驱动",216,1.5,[
    ...row(["VM","VCC","GND-A","AO1","AO2","BO2","BO1","GND-B"],tbPins,17,"top"),
    ...row(["PWMA","AIN2","AIN1","STBY","BIN1","BIN2","PWMB","GND-P"],tbPins,83),
  ],["H桥","直流","小车","双路","电机"],{indexName:"TB6612FNG 双路电机驱动"}),
  model("drv8833","DRV8833 双路电机驱动板","驱动",200,1.5,[
    ...row(["VM","GND","AOUT1","AOUT2","BOUT1"],drvPins,19.7,"top"),
    ...row(["AIN1","AIN2","BIN1","BIN2","BOUT2"],drvPins,80),
  ],["H桥","直流","小车","双路","电机"],{note:"10 针仿真版，nSLEEP 内部保持高电平。"}),
  model("ir-receiver","TSOP38238 红外接收器","传感器",83,2/3,
    row(["OUT","GND","VS"],[35.8,49.8,63.9],97),["IR","接收","38kHz","NEC","遥控"]),
  model("ir-led","5 mm 940 nm 红外发射管","光电",68,1/2,[
    ["A 阳极",40.9,97.8,null,"left"],["K 阴极",59.4,79.5,null,"right"],
  ],["IR","LED","发射","940nm"]),
  model("ir-remote","NEC 红外遥控器","交互输入",83,2/3,[],["无线","方向","遥控","发送"]),
  model("line-sensor","TCRT5000 反射式红外传感器","传感器",84,2/3,
    row(["VCC","GND","DO"],[40,50,59.9],96.8),["寻迹","巡线","反射","小车","LM393"]),
  model("speaker8","8 Ω 小型喇叭","声音",137,1,
    row(["SPK+","SPK−"],[40,59.4],97.9),["扬声器","音频","声音","输出"]),
  model("buzzer-active","5 V 有源蜂鸣器","声音",108,1,[
    ["+ 正极",34.4,96.5,null,"left"],["− 负极",63.8,81.9,null,"right"],
  ],["声音","报警","直流","蜂鸣"]),
  model("mic-max4466","MAX4466 驻极体麦克风模块","传感器",98,2/3,
    row(["VCC","GND","OUT"],[28.6,49.9,71.0],90.5),["麦克风","声音","拾音","模拟","输入"],{indexName:"MAX4466 麦克风模块"}),
  model("generator","低压函数信号发生器","仪表",272,1.5,
    row(["OUT","GND"],[65.1,84],71.3),["波形","音频","正弦","三角","方波","发生器"]),
  model("aa4","4×AA 电池盒 · 6 V","电源",191,1.5,[
    ["+ 正极",95.8,43.2,null,"right"],["− 负极",95.8,59.1,null,"right"],
  ],["电池","干电池","5号","6V","小车"],{volts:6}),
  model("pack2s","2S 18650 锂电池组 · 7.4 V","电源",185,1.5,[
    ["+ 正极",97.3,43.2,null,"right"],["− 负极",97.3,52.7,null,"right"],
  ],["电池","锂电","2S","7.4V"],{volts:7.4}),
  model("lipo1s","1S LiPo 软包锂电池 · 3.7 V","电源",92,2/3,
    row(["+ 正极","− 负极"],[43.5,56],5.7,"top"),["电池","锂电","1S","3.7V"],{volts:3.7}),
  model("battery9v","9 V 方形电池","电源",174,1.5,[
    ["+ 正极",94.5,47.1,null,"right"],["− 负极",94.5,52.8,null,"right"],
  ],["电池","9V","PP3"],{volts:9}),
  model("cr2032","CR2032 纽扣电池座 · 3 V","电源",108,1,
    row(["+ 正极","− 负极"],[31.3,68.1],95.9),["电池","按钮","纽扣","3V"],{volts:3}),
  model("breadboard170","170 孔免焊面包板","无焊连接",345,1.5,breadboard,
    ["SYB-170","面包板","分线","实验板"],{breadboard:true,note:"同列 A–E 导通，F–J 导通，中央槽隔开两组。"}),
  model("breadboard400","400 孔免焊面包板","无焊连接",486,2,breadboard400,
    ["面包板","分线","实验板","电源轨","半板"],{breadboard:true,indexName:"400 孔面包板",note:"同列 A–E、F–J 各自导通；四条电源轨各自贯通。"}),
  model("car-chassis","2WD 小车底盘 · 双 TT 电机","执行器与机械",222,1312/1199,
    row(["L+","L−","R+","R−"],[28.9,31.8,68.3,71.2],60.7),
    ["智能小车","TT","车轮","差速","两轮"],{indexName:"小车底盘"}),
];
