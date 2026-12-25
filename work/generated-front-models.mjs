import { interactiveParts } from "./interactive-parts.mjs";

const rows = (names,x,ys,numbers,side) => names.map((name,i)=>[name,x,ys[i],numbers?.[i] ?? null,side]);
const measured = (names,xs,y,numbers,side) => names.map((name,i)=>[name,xs[i],y,numbers?.[i] ?? null,side]);
const countUp = (start,count) => Array.from({length:count},(_,i)=>start+i);
const range = (start,end,count) => Array.from({length:count},(_,i)=>start+(end-start)*i/(count-1));
const espLeft = ["EN","VP","VN","D34","D35","D32","D33","D25","D26","D27","D14","D12","D13","GND-L","VIN"];
const espRight = ["D23","D22","TX0","RX0","D21","D19","D18","D5","TX2","RX2","D4","D2","D15","GND-R","3V3"];
const espY = [286,359,430,499,570,636,703,765,828,890,953,1018,1084,1152,1217].map(y=>y/1536*100);
const dipLeft = ["PC6 / RESET","PD0 / RXD","PD1 / TXD","PD2 / INT0","PD3 / INT1","PD4 / T0","VCC","GND-8","PB6 / XTAL1","PB7 / XTAL2","PD5 / OC0B","PD6 / OC0A","PD7 / AIN1","PB0 / ICP1"];
const dipRight = ["PC5 / SCL","PC4 / SDA","PC3 / ADC3","PC2 / ADC2","PC1 / ADC1","PC0 / ADC0","GND-22","AREF","AVCC","PB5 / SCK","PB4 / MISO","PB3 / MOSI","PB2 / SS","PB1 / OC1A"];
const dipY = countUp(0,14).map(i=>(149+i*112)/1808*100);
const picoGP = ["GP0","GP1","GND-3","GP2","GP3","GP4","GP5","GND-8","GP6","GP7","GP8","GP9","GND-13","GP10","GP11","GP12","GP13","GND-18","GP14","GP15"];
const picoPower = ["VBUS","VSYS","GND-38","3V3_EN","3V3","ADC_VREF","GP28","AGND","GP27","GP26","RUN","GP22","GND-28","GP21","GP20","GP19","GP18","GND-23","GP17","GP16"];
const picoX = range(181/1774*100,1589/1774*100,20);
const model = (key,name,category,width,ratio,contacts,layout,source,tags=[]) =>
  ({key,name,category,width,ratio,contacts,layout,source,tags,generated:true});
const pct = (coordinates,size) => coordinates.map(value=>value/size*100);
const lcdNames = ["VSS","VDD","VO","RS","R/W","E","D0","D1","D2","D3","D4","D5","D6","D7","A","K"];
const tftNames = ["BL","RST","DC","CS","CLK","DIN","GND","VCC"];
const ulnY = pct([222,365,511,655,799,944,1088,1232,1376],1536);

export const frontModels = [
  model("esp","ESP32 30 针开发板","开发板 · OLED 示例",282,1024/1536,[
    ...rows(espLeft,239/1024*100,espY,null,"left"),
    ...rows(espRight,785/1024*100,espY,null,"right"),
  ],"sides",null,["Wi‑Fi","BLE","蓝牙","无线","ESP32-WROOM"]),
  model("oled","0.96 英寸 I²C OLED","显示 · OLED 示例",168,1,
    measured(["GND","VCC","SCL","SDA"],[35.4,45,54.25,63.36],6.85,countUp(1,4),"top"),
    "top",["https://joy-it.net/en/products/SBC-OLED01","JOY-iT · 器件规格"]),
  model("pico","Raspberry Pi Pico","开发板",296,1774/887,[
    ...measured([...picoGP].reverse(),picoX,189/887*100,countUp(1,20).reverse(),"top"),
    ...measured([...picoPower].reverse(),picoX,697/887*100,countUp(21,20),"bottom"),
    ...rows(["SWCLK","GND-SWD","SWDIO"],183/1774*100,[366,439,511].map(v=>v/887*100),null,"left"),
  ],"wide",["https://datasheets.raspberrypi.com/pico/Pico-R3-A4-Pinout.pdf","树莓派官方引脚图"]),
  model("atmega","ATmega328P-PU","主控芯片",137,870/1808,[
    ...rows(dipLeft,21.3,dipY,countUp(1,14),"left"),
    ...rows(dipRight,79.2,dipY,countUp(15,14).reverse(),"right"),
  ],"sides",["https://www.microchip.com/en-us/product/atmega328p","Microchip · PDIP-28 规格"]),
  model("dht11","DHT11 温湿度传感器","传感器",190,1446/1087,
    measured(["VDD","DATA","NC","GND"],[38.3,46.2,53.8,61.4],94.5,countUp(1,4),"bottom"),
    "bottom",["https://www.adafruit.com/product/386","DHT11 · 引脚资料"]),
  model("sonar","HC-SR04 超声波模块","传感器",213,1.5,
    measured(["VCC","TRIG","ECHO","GND"],[42.55,47.25,51.98,56.75],92,countUp(1,4),"bottom"),
    "bottom",["https://www.sparkfun.com/ultrasonic-distance-sensor-hc-sr04.html","HC-SR04 · 引脚资料"]),
  model("servo","SG90 微型舵机","执行器",216,1.5,
    measured(["PWM 橙线","VCC 红线","GND 棕线"],[87.44,90.91,94.4],73.65,null,"bottom"),
    "bottom",["https://www.towerpro.com.tw/product/sg90-7/","TowerPro · SG90"]),
  model("tt","TT 直流减速电机","执行器",234,2172/724,
    rows(["M1 红线","M2 黑线"],81,[81,93.4],null,"right"),
    "right",["https://www.adafruit.com/product/3777","TT 电机 · 规格"]),
  model("white-led","5 mm 白光 LED","显示与照明",110,1024/1536,
    [["A 阳极",44.1,98.1,null,"left"],["K 阴极",56.1,80,null,"right"]],
    "sides",["https://www.adafruit.com/product/754","白光 LED · 规格"]),
  model("lcd1602","LCD1602 16×2 字符液晶屏","显示",306,1774/887,
    measured(lcdNames,pct([244,293,342,390,438,487,536,584,634,682,731,780,828,877,926,975],1774),
      154/887*100,countUp(1,16),"top"),
    "wide",["https://learn.adafruit.com/character-lcds/wiring-a-character-lcd","Adafruit · 1602 接口"],
    ["HD44780","并口","字符显示","液晶"]),
  model("st7789","Waveshare 1.3 英寸 ST7789 彩屏","显示",175,1086/1448,
    measured(tftNames,pct([297,367,437,508,578,648,719,788],1086),
      197/1448*100,countUp(1,8).reverse(),"top"),
    "top",["https://www.waveshare.com/wiki/1.3inch_LCD_Module","Waveshare · SPI 接口"],
    ["TFT","LCD","SPI","240×240","彩色屏幕"]),
  model("ds18b20","DS18B20 数字温度传感器","传感器",112,1024/1536,
    measured(["GND","DQ","VDD"],pct([409,510,609],1024),1439/1536*100,countUp(1,3),"bottom"),
    "bottom",["https://www.analog.com/en/products/ds18b20.html","Analog Devices · TO-92 引脚"],
    ["温度","单总线","1-Wire","温度探头"]),
  model("ldr","CdS 光敏电阻","传感器",102,1024/1535,
    measured(["端子 1","端子 2"],pct([429,584],1024),1468/1535*100,null,"bottom"),
    "bottom",["https://www.adafruit.com/product/161","Adafruit · CdS 光敏电阻"],
    ["光照","亮度","模拟","LDR"]),
  model("d24v50f5","Pololu D24V50F5 降压稳压板","电源",200,1402/1122,
    measured(["EN","VIN","GND-3","GND-4","OUT"],pct([518,659,801,942,1082],1402),
      1047/1122*100,countUp(1,5),"bottom"),
    "bottom",["https://www.pololu.com/product/2851","Pololu · 稳压板接口"],
    ["电源转换","降压","DC-DC","5V","5A","Buck"]),
  model("uln2803a","ULN2803A 八通道达林顿驱动","驱动",124,1024/1536,[
    ...rows(["IN1","IN2","IN3","IN4","IN5","IN6","IN7","IN8","GND"],248/1024*100,ulnY,countUp(1,9),"left"),
    ...rows(["OUT1","OUT2","OUT3","OUT4","OUT5","OUT6","OUT7","OUT8","COM"],775/1024*100,ulnY,countUp(10,9).reverse(),"right"),
  ],"sides",["https://www.adafruit.com/product/970","Adafruit · ULN2803APG"],
    ["步进电机","继电器","感性负载","DIP18"]),
  model("pir","Adafruit #4871 微型 PIR 人体感应","传感器",127,1106/1422,
    measured(["GND","OUT","VCC"],pct([426,548,672],1106),1350/1422*100,countUp(1,3),"bottom"),
    "bottom",["https://www.adafruit.com/product/4871","Adafruit · 3 针 PIR 接口"],
    ["人体","人体活动","热释电","红外","运动检测"]),
  model("ps1240","PS1240 无源压电蜂鸣器","执行器",164,1446/1087,
    measured(["端子 1","端子 2"],pct([555,889],1446),970/1087*100,null,"bottom"),
    "bottom",["https://www.adafruit.com/product/160","Adafruit · PS1240 规格"],
    ["声音","压电","蜂鸣","音频","PWM"]),
  model("gy521","GY-521 MPU-6050 六轴姿态模块","传感器",168,1199/1312,
    rows(["VCC","GND","SCL","SDA","XDA","XCL","AD0","INT"],244/1199*100,
      pct([183,314,445,577,707,837,968,1101],1312),countUp(1,8),"left"),
    "sides",["https://components101.com/sensors/mpu6050-module","GY-521 · 引脚资料"],
    ["IMU","I2C","I²C","加速度","陀螺仪","姿态","运动"]),
  model("resistor220","220 Ω 四环碳膜电阻","基础元件",196,2172/724,
    [["端子 1",1.55,49.7,null,"left"],["端子 2",98.55,49.7,null,"right"]],
    "flat-sides",["https://www.digikey.com/en/resources/conversion-calculators/conversion-calculator-resistor-color-code","DigiKey · 色环编码"],
    ["220R","220欧","电阻","限流","无极性","红红棕金"]),
  ...interactiveParts,
];

export const displayPin = (name) => name.startsWith("GND-") ? "GND" : name;
for (const model of frontModels) {
  if (["esp","oled","dht11","servo","ldr","pir","tt","white-led","ps1240","resistor220"].includes(model.key)) model.interactive = true;
}
