const source = (id) => ["https://www.adafruit.com/product/" + id, "Adafruit 产品实拍"];
const points = (names, left, right, y) => names.map((name, i) => [name, (left + i * (right-left)/19) / 310 * 100, y/233*100]);
const picoLeft = ["GP0","GP1","GND-3","GP2","GP3","GP4","GP5","GND-8","GP6","GP7","GP8","GP9","GND-13","GP10","GP11","GP12","GP13","GND-18","GP14","GP15"];
const picoRight = ["VBUS","VSYS","GND-38","3V3_EN","3V3","ADC_VREF","GP28","AGND","GP27","GP26","RUN","GP22","GND-28","GP21","GP20","GP19","GP18","GND-23","GP17","GP16"];
const pico = (left,right,top,bottom) => [...points([...picoLeft].reverse(),left,right,top), ...points([...picoRight].reverse(),left,right,bottom)];
const item = (key,name,category,id, pins=[],opts={}) => ({
  key,name, category, photo:"catalog-"+key+".jpg", width:205, ratio:310/233, contacts:pins,
  source:source(id), ...opts,
});
const named = (names) => names.split("|").map(name=>[name,null,null]);
const dipLeft = ["PC6 / RESET","PD0 / RXD","PD1 / TXD","PD2 / INT0","PD3 / INT1","PD4 / T0","VCC","GND-8","PB6 / XTAL1","PB7 / XTAL2","PD5 / OC0B","PD6 / OC0A","PD7 / AIN1","PB0 / ICP1"];
const dipRight = ["PC5 / SCL","PC4 / SDA","PC3 / ADC3","PC2 / ADC2","PC1 / ADC1","PC0 / ADC0","GND-22","AREF","AVCC","PB5 / SCK","PB4 / MISO","PB3 / MOSI","PB2 / SS","PB1 / OC1A"];
const dip28 = [
  ...dipLeft.map((name,i)=>[name,21.3,(149+i*112)/1808*100,i+1]),
  ...dipRight.map((name,i)=>[name,79.2,(149+i*112)/1808*100,28-i]),
];

export const extraParts = [
  item("uno","Arduino Uno Rev3","开发板",null,
    named("D0/RX|D1/TX|D2|D3|D4|D5|D6|D7|D8|D9|D10|D11|D12|D13|GND-D|AREF|SDA|SCL|IOREF|RESET|3V3|5V|GND-1|GND-2|VIN|A0|A1|A2|A3|A4|A5"),
    {ratio:1,source:["https://commons.wikimedia.org/wiki/File:Arduino_Uno_-_R3.jpg","SparkFun Electronics · CC BY 2.0"]}),
  item("mega","Arduino Mega 2560 Rev3","开发板",191, named("VIN|5V|3V3|GND|RESET|D0|D1|D2|D3|D20/SDA|D21/SCL|A0|A1")),
  item("metro","Adafruit METRO 328","开发板",50, named("VIN|5V|3V3|GND|RESET|D0/RX|D1/TX|D2|D3|D13|A0|A4/SDA|A5/SCL")),
  item("pico","Raspberry Pi Pico","开发板",4864, pico(42,266,74,162)),
  item("picow","Raspberry Pi Pico W","开发板",5526, pico(42,266,73,160)),
  item("pico2","Raspberry Pi Pico 2","开发板",6006,
    [...points(picoRight,36,275,70), ...points(picoLeft,36,275,162)]),
  item("rp2040","RP2040","主控芯片",5041, [], {width:156}),
  item("atmega","ATmega328P-PU","主控芯片",123, dip28, {
    width:137, ratio:870/1808, generated:true, generatedPhoto:"generated-ATmega328P-PU.jpg",
    source:["https://www.microchip.com/en-us/product/atmega328p","Microchip · PDIP‑28 引脚资料"],
  }),
  item("dht11","DHT11 温湿度传感器","传感器",386,
    [["VDD",38.3,94.5,1],["DATA",46.2,94.5,2],["NC",53.8,94.5,3],["GND",61.4,94.5,4]],
    {width:190, ratio:1446/1087, generated:true, generatedPhoto:"generated-DHT11.jpg",
      source:["https://www.adafruit.com/product/386","DHT11 实物与资料参考"]}),
  item("pressure","MPL3115A2 气压模块","传感器",1893, named("VIN|3Vo|GND|SCL|SDA|INT1|INT2"), {width:175}),
  item("motorwing","Adafruit DC Motor + Stepper FeatherWing","驱动器",2927, named("VM|GND|M1A|M1B|M2A|M2B|M3A|M3B|M4A|M4B|SDA|SCL")),
  item("tt","TT 直流减速电机 200 RPM","执行器",3777, named("M1|M2"), {width:172}),
  item("white-led","5 mm 白光 LED","显示与照明",754, named("阳极|阴极"), {width:150}),
  item("strip","12 V 模拟 RGB LED 灯带 30 LED/m","显示与照明",285, named("12V|R|G|B"), {width:168}),
  item("thermistor","10 kΩ NTC 热敏电阻 3950","基础元件",372, named("端子 1|端子 2"), {width:163}),
  item("pushbutton","6 mm 轻触开关","基础元件",367, named("A1|A2|B1|B2"), {width:160}),
  item("usb","USB Micro-B 转接板","接口与通信",1833, named("VBUS|D-|D+|ID|GND"), {width:158}),
  item("microsd","4 GB microSD 与 SD 转接套装","存储",102, [], {width:153}),
  item("power","5 V 2 A DC 适配器","供电",276, named("DC 中心端|DC 外壳端"), {width:170}),
  item("breadboard","400 孔面包板","接线与连接",64, [], {width:220}),
  item("wheel","TT 电机车轮","机械零件",3766, [], {width:147}),
  item("zero","Raspberry Pi Zero v1.3","单板计算机",2885, [], {width:190,indexName:"Raspberry Pi Zero"}),
  item("zero-w","Raspberry Pi Zero W","单板计算机",3400, [], {width:190}),
  item("zero2","Raspberry Pi Zero 2 W","单板计算机",5291, [], {width:190}),
  item("pi3","Raspberry Pi 3 Model B","单板计算机",3055, [], {width:210}),
  item("pi4","Raspberry Pi 4 Model B · 2 GB","单板计算机",4292, [], {width:210,indexName:"Raspberry Pi 4 Model B"}),
  item("pi5","Raspberry Pi 5 · 4 GB","单板计算机",5812, [], {width:210,indexName:"Raspberry Pi 5"}),
  item("huzzah32","Adafruit HUZZAH32 ESP32 Feather","开发板",3405, [], {width:190}),
  item("huzzah32-breakout","Adafruit HUZZAH32 ESP32 Breakout","开发板",4172, [], {width:190}),
  item("nrf52832-feather","Adafruit Feather nRF52832","开发板",3406, [], {width:190}),
  item("nrf52840-feather","Adafruit Feather nRF52840 Express","开发板",4062, [], {width:190}),
  item("stm32f405-feather","Adafruit Feather STM32F405 Express","开发板",4382, [], {width:190}),
  item("samd21-qtpy","Adafruit QT Py SAMD21","开发板",4600, [], {width:163}),
  item("servo-shield","Adafruit PCA9685 16 路舵机扩展板","驱动器",1411, named("V+|GND|SDA|SCL")),
];
