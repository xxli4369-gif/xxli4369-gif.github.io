// This self-contained factory is shared by the browser, assistant and inventory export.
// Names are logical terminals of a selected breakout configuration, never a claim about physical order.
import {frontLayouts} from "./front-layouts.mjs";
export function createPeripherals(layouts=frontLayouts) {
  const result=[];
  const seq=(prefix,n,first=0)=>Array.from({length:n},(_,i)=>prefix+(i+first));
  const row=(names,xs,y,edge="bottom")=>names.split(" ").map((n,i)=>[n,xs[i],y,null,edge]);
  const base=(key,name,category,words,options)=>({key,name,category,tags:words.split(" ").filter(Boolean),...options});
  const photo=(key,name,category,width,contacts,words,options={})=>result.push({
    ...base(key,name,category,words,options),width,ratio:options.ratio||1,contacts,generated:true,photoSet:"peripherals",layout:options.layout||"wide"
  });
  photo("mq2","MQ-2 烟雾气体检测模块","气体与空气",182,row("VCC GND DO AO",[37.3,45.8,54.2,62.6],96.7),
    "MQ2 烟雾传感器 烟雾报警 可燃气体 烟感 smoke", {signal:["烟雾","AO","DO","VCC","GND",5],interactive:true,note:"5 V 模拟供电，滑块代表相对浓度。真机输出接 3.3 V 主控前需核对电平。"});
  photo("water","水位传感器 · 电阻式","水质与土壤",212,row("S + -",[44.4,49.9,55.3],2.2,"top"),
    "液位 水深 雨滴 浸水 漏水 水位检测 water level", {signal:["水位","S","","+","-",3.3],interactive:true,note:"S 为模拟信号，+ 接 3V3，- 接 GND。"});
  photo("soil","电容式土壤湿度传感器 v1.2","水质与土壤",265,row("AOUT VCC GND",[46.8,50,53.2],7,"top"),
    "土壤水分 花盆 植物 浇水 灌溉 soil moisture", {signal:["土壤湿度","AOUT","","VCC","GND",3.3,"reverse"],interactive:true,note:"模拟湿度越高，读数越低。插座次序按本模型定义。"});
  photo("ky040","KY-040 旋转编码器","编码器与输入",176,row("CLK DT SW + GND",[30.5,40.2,50,59.7,69.5],95.5),
    "EC11 旋钮 增量式 编码器模块 AB相 正交 encoder",{encoder:true,interactive:true,note:"点击左右方向键逐相改变 CLK、DT，SW 模拟按键。"});
  photo("nema17","NEMA 17 步进电机","电机与执行器",190,row("A+ A- B+ B-",[39.6,46.3,53.1,59.7],92.7),
    "42步进电机 42BYGH 两相四线 步进马达 bipolar stepper",{interactive:true,note:"配合 A4988 或 DRV8825 模拟整步，1.8°/步。相序为模型约定。"});
  photo("gps","NEO-6M GPS 模块","定位与通信",167,row("VCC RX TX GND",[27,42,57.3,72.9],90.1),
    "GPS定位模块 卫星导航 GNSS GY-NEO6MV2 串口 UART NMEA TinyGPSPlus");
  photo("lora","E32-433T20D LoRa 串口模块","无线通信",197,row("M0 M1 RXD TXD AUX VCC GND",[18.4,28.9,39.4,50,60.5,71,81.5],91.7),
    "LoRa模块 433MHz 无线数传 UART 串口透传",{io:"radio",interactive:true,params:[["channel","频道",23,0,31,1]],note:"E32 同频道透明传输。M0、M1 接地，串口 9600 8N1。仅在同一画布内传输。"});
  const servoPorts=[];
  for(const [end,x] of [["L",5.2],["R",94.8]]) {
    ["GND","OE","SCL","SDA","VCC","V+"].forEach((n,i)=>servoPorts.push([n+"-"+end,x,34.6+i*6.38,null,end==="L"?"left":"right"]));
  }
  servoPorts.push(["GND-P",46.6,26,null,"top"],["V+-P",53.5,26,null,"top"]);
  for(let i=0;i<16;i++){
    const x=[114,152,190,229,298,336,375,413,488,526,565,604,674,712,751,789][i]/9;
    for(const [prefix,y] of [["PWM",65.2],["V+-",71.9],["GND-",78.6]]) servoPorts.push([prefix+i,x,y,null,"bottom"]);
  }
  photo("pca9685","PCA9685 16 路 PWM 控制模块","电机驱动",460,servoPorts,
    "多轴驱动器 多路舵机 机械臂 舵机驱动板 多轴控制器 16路舵机扩展板 I2C",{ratio:1.5,indexName:"Adafruit PCA9685 16 路舵机扩展板",layout:"bank",io:"pca",interactive:true,params:[["address","I²C 地址",64,64,111,1]],note:"逻辑 VCC 与舵机 V+ 分开。支持 16 路 PWM、OE 和多板寻址。舵机演示使用 50 Hz、500–2500 µs。",buses:["GND-","V+-","VCC-","SDA-","SCL-","OE-"]});
  let category="",groupTags="";
  function group(cat,tags=""){category=cat;groupTags=tags;}
  function card(key,name,terminals,words="",options={}) {
    const names=Array.isArray(terminals)?terminals:terminals.split(" ").filter(Boolean);
    const cols=names.length>36?4:2,rows=Math.ceil(names.length/cols);
    const width=cols===4?458:238,height=Math.max(84,55+rows*23);
    const contacts=names.map((pin,i)=>{
      const col=Math.floor(i/rows),edge=col%2?"right":"left";
      const x=cols===2 ? (col?98:2) : [1,48.5,51.5,99][col];
      return [pin,x,(56+23*(i%rows))/height*100,null,edge];
    });
    result.push({...base(key,name,category,groupTags+" "+words,options),width,ratio:width/height,contacts,layout:"terminal",card:true});
  }
  const batch=(pins,entries,tags="",options={})=>{
    for(const record of entries.split("|")) {
      const [id,title,extra=""]=record.split("~");
      card(id,title,pins,tags+" "+extra,options);
    }
  };
  const analog=(key,name,label,tags="",pins="VCC GND AO DO",v=3.3,reverse="")=>card(key,name,pins,tags+" 模拟量 ADC 传感器",{signal:[label,pins.includes("AO")?"AO":"",pins.includes("DO")?"DO":"","VCC","GND",v,reverse],interactive:true,
    note:v===5?"5 V 供电。仿真使用相对量，真机信号需匹配主控电平。":"3.3 V 信号演示，数值为相对量。"});
  const binary=(key,name,label,tags="",pins="VCC GND OUT")=>card(key,name,pins,tags+" 数字量 传感器",{signal:[label,"","OUT","VCC","GND",3.3,"binary"],interactive:true,note:"3.3 V 开关量仿真。"});
  const i2c="VCC GND SCL SDA",spi="VCC GND SCK MOSI MISO CS",uart="VCC GND TX RX";
  const power=["+ 正极","− 负极"];
  group("气体与空气","传感器 环境 空气质量");
  for(const [id,gas] of [["3","酒精"],["4","甲烷"],["5","液化气"],["6","丙烷"],["7","一氧化碳"],["8","氢气"],["9","CO 与可燃气体"],["135","空气质量"],["136","硫化氢"],["137","氨气"],["138","有机挥发物"]]) {
    analog("mq"+id,"MQ-"+id+" "+gas+"传感器",gas,"气敏 气体检测 MQ"+id,"VCC GND AO DO",5);
  }
  batch(i2c,"scd40~SCD40 二氧化碳传感器|scd41~SCD41 CO₂ 温湿度传感器|sgp30~SGP30 TVOC 空气质量模块|sgp40~SGP40 VOC 传感器|ens160~ENS160 空气质量模块|ccs811~CCS811 空气质量模块","CO2 I2C");
  batch(uart+" PWM","mhz19~MH-Z19B 二氧化碳模块|sds011~SDS011 激光粉尘传感器","串口");
  batch(uart+" SET RESET","pms5003~PMS5003 颗粒物传感器|pms7003~PMS7003 激光粉尘传感器","PM2.5 PM10 雾霾");
  card("gp2y1010","GP2Y1010AU0F 光学粉尘传感器","V-LED LED-GND LED S-GND VO VCC","灰尘 PM2.5");
  group("水质与土壤","传感器 环境 农业");
  analog("yl69","YL-69 土壤湿度传感器","土壤湿度","FC-28 YL-38 土壤水分 电阻式","VCC GND AO DO",3.3,"reverse");
  analog("rain","FC-37 雨滴传感器","雨量","YL-83 雨水 检测 水浸");
  analog("leak","漏水检测模块","浸水","水浸 漏液");
  analog("levelpressure","模拟液位变送模块","水位","压力 液位传感器","VCC GND AO");
  batch("VCC GND AO","ph4502~pH 酸碱度检测模块~PH-4502C|tds~TDS 水质检测模块|turbidity~浊度传感器模块|ecprobe~EC 电导率模块|dissolved~溶解氧检测模块|orp~ORP 氧化还原电位模块","模拟输出");
  batch("VCC GND PULSE","yfs201~YF-S201 水流量传感器|yfs401~YF-S401 流量计|rainbucket~翻斗式雨量计模块","脉冲");
  batch("V+ GND A B","soilnpk~土壤氮磷钾 NPK 传感器|soil485~土壤温湿度变送器","RS485 Modbus");
  card("float","浮球液位开关","COM NO","水箱 机械水位");
  group("温湿度与气压","传感器 环境 气象");
  batch(i2c,"bme280~BME280 温湿度气压传感器|bmp180~BMP180 气压高度模块|bmp280~BMP280 气压传感器|bmp388~BMP388 气压高度模块|bme680~BME680 温湿度气压气体模块|bme688~BME688 环境传感器|mpl3115~MPL3115A2 气压模块|sht20~SHT20 温湿度模块|sht30~SHT30 温湿度模块|sht31~SHT31-D 温湿度模块|sht35~SHT35 温湿度模块|sht40~SHT40 温湿度模块|aht10~AHT10 温湿度传感器|aht20~AHT20 温湿度传感器|si7021~Si7021 温湿度模块|htu21d~HTU21D 温湿度模块|lm75~LM75A 温度模块|tmp117~TMP117 温度模块|mlx90614~MLX90614 红外测温模块|mlx90640~MLX90640 热成像阵列|amg8833~AMG8833 红外热成像模块","I2C");
  batch("VDD DATA NC GND","dht22~DHT22 温湿度传感器~AM2302|am2301~DHT21 温湿度传感器~AM2301","单总线");
  batch("VCC OUT GND","lm35~LM35 模拟温度计|tmp36~TMP36 温度传感器|mcp9700~MCP9700 温度探头");
  batch("VCC GND SCK CS SO T+ T-","max6675~MAX6675 K 型热电偶模块|thermo31855~MAX31855 热电偶模块","高温 SPI");
  card("max31865","MAX31865 热电阻模块",spi+" F+ RTD+ RTD- F-","PT100 PT1000");
  card("pt100","PT100 铂电阻探头","RTD+ RTD-","温度 二线制");
  analog("ky028","KY-028 热敏电阻模块","温度","NTC 过温");
  group("距离与视觉","传感器 测距 检测");
  batch(i2c+" XSHUT INT","vl53l0x~VL53L0X ToF 测距模块|vl53l1x~VL53L1X 激光测距模块|vl6180~VL6180X 距离与光照模块|vl53l5~VL53L5CX 多区测距模块","I2C 飞行时间");
  batch("VCC TRIG ECHO GND","jsnsr04~JSN-SR04T 防水超声波模块|ussr04~US-100 超声波测距模块|hysrf05~HY-SRF05 超声波测距模块","超声波");
  batch(uart,"tfmini~TFmini Plus 激光雷达|tfluna~TF-Luna 激光雷达|a02yyuw~A02YYUW 防水超声波模块|ld2410~LD2410 毫米波人体存在模块|ld2450~LD2450 人体轨迹模块|huskylens~HuskyLens AI 视觉模块","串口 UART".trim());
  binary("fc51","FC-51 红外避障模块","障碍","避障车 红外对管");
  binary("e18","E18-D80NK 红外接近模块","接近","光电 接近开关");
  analog("sharp","GP2Y0A21YK0F 红外测距传感器","距离","夏普 红外","VCC GND AO");
  card("qtr8a","QTR-8A 八路循迹阵列",["VCC","GND","LEDON",...seq("A",8)],"巡线 黑线 小车 反射");
  card("line5","五路红外循迹模块","VCC GND L2 L1 M R1 R2","巡线 寻迹 小车");
  card("ov7670","OV7670 摄像头模块",["3V3","GND","SIOC","SIOD","VSYNC","HREF","PCLK","XCLK",...seq("D",8),"RESET","PWDN"],"图像 CMOS");
  card("arducam","ArduCAM Mini OV2640 摄像头",spi+" SCL SDA","图像 摄像头 SPI");
  group("光照与颜色","传感器 光学");
  batch(i2c,"bh1750~BH1750 光照传感器~GY-30|tsl2561~TSL2561 光强传感器|tsl2591~TSL2591 光照度模块|veml7700~VEML7700 环境光模块|veml6075~VEML6075 紫外线模块|ltr390~LTR390 UV 光照模块|as7341~AS7341 光谱传感器","I2C 照度 lux");
  batch(i2c+" INT","tcs34725~TCS34725 RGB 颜色传感器|apds9960~APDS9960 手势接近模块","颜色 RGB 识别");
  card("tcs3200","TCS3200 颜色识别模块","VCC GND S0 S1 S2 S3 OUT OE","光电 RGB");
  analog("lightlm","LM393 光敏传感器模块","亮度","光敏电阻 光照 明暗");
  analog("guva","GUVA-S12SD 紫外线模块","紫外线","UV","VCC GND AO");
  analog("flame","红外火焰传感器","红外强度","KY-026 火焰检测");
  group("运动与姿态","传感器 方向 姿态");
  batch(i2c+" INT","mpu9250~MPU-9250 九轴模块|mpu6500~MPU-6500 六轴模块|icm20948~ICM-20948 九轴 IMU|bno055~BNO055 九轴姿态模块|bmi160~BMI160 六轴模块|lsm6ds3~LSM6DS3 六轴模块|adxl345~ADXL345 加速度模块|lis3dh~LIS3DH 加速度模块","陀螺仪 加速度计 IMU I2C");
  batch(i2c,"hmc5883~HMC5883L 三轴罗盘|qmc5883~QMC5883L 磁力计|mmc5603~MMC5603 电子指南针","磁场 地磁");
  card("adxl335","ADXL335 模拟三轴加速度","VCC GND X Y Z ST","倾斜");
  for(const [id,name,label] of [["sw420","SW-420 振动传感器","振动"],["tilt","SW-520D 倾斜开关模块","倾斜"],["hall","A3144 霍尔开关模块","磁场"],["reed","干簧管门磁模块","门磁"],["slot","光电槽型测速模块","遮挡"],["pir501","HC-SR501 人体红外模块","人体"],["rcwl","RCWL-0516 微波感应模块","运动"]])binary(id,name,label,"开关量");
  analog("ss49e","SS49E 线性霍尔模块","磁场","磁力","VCC GND AO");
  group("力与电量","传感器 测量");
  card("hx711","HX711 称重放大模块","VCC GND DT SCK E+ E- A+ A- B+ B-","电子秤 称重传感器 压力");
  card("loadcell","四线应变称重传感器","E+ E- S+ S-","压力 电子秤 悬臂梁");
  card("fsr402","FSR402 薄膜压力传感器","1 2","压敏电阻 柔性触觉");
  analog("fsrmod","薄膜压力采集模块","压力","FSR 模拟量","VCC GND AO");
  card("ina219","INA219 电流电压模块",i2c+" VIN+ VIN- IN+ IN-","电量 电流 电压 功率 I2C",{bridges:[["VIN+","IN+"],["VIN-","IN-"]],note:"上方两个螺钉和下方 VIN+、VIN- 分别连通。将检测端串入负载，勿直接跨接电源两端。"});
  batch(i2c+" VIN+ VIN-","ina226~INA226 功率监测模块|ina260~INA260 电流计","电量 电流 电压 功率 I2C");
  batch("VCC GND OUT IP+ IP-","acs712~ACS712 霍尔电流传感器|acs758~ACS758 电流传感器","电流检测");
  card("volt25","0–25 V 直流电压检测模块","VIN+ VIN- S GND","电压传感器 分压");
  batch(i2c+" INT","max30102~MAX30102 心率血氧模块|max30100~MAX30100 脉搏血氧模块","心跳 穿戴 光电");
  card("ad8232","AD8232 心电信号模块","3V3 GND OUTPUT LO- LO+ SDN RA LA RL","ECG 信号");
  card("wind","风速传感器模块","VCC GND OUT","风杯 气象站");
  card("windvane","风向传感器模块","VCC GND AO","风向标 气象站");

  group("编码器与输入","人机交互 输入");
  card("as5600","AS5600 磁编码器",i2c+" DIR OUT","磁性 角度 绝对值");
  card("as5048","AS5048A 绝对值编码器",spi+" PWM","磁旋转 角度");
  card("ec11","EC11 旋转编码器","A COM B SW1 SW2","增量式 旋钮");
  card("abz","ABZ 光电增量编码器","VCC GND A B Z","测速 旋转 码盘");
  card("ps2","PS2 双轴摇杆","GND VCC VRX VRY SW","游戏手柄 操纵杆 joystick");
  card("key4","4×4 矩阵键盘","R1 R2 R3 R4 C1 C2 C3 C4","4x4 数字密码锁");
  card("key3","4×3 矩阵键盘","R1 R2 R3 R4 C1 C2 C3","4x3 薄膜键盘");
  binary("ttp223","TTP223 电容触摸模块","触摸","轻触按键");
  card("mpr121","MPR121 十二路触摸模块",["VCC","GND","SDA","SCL","IRQ",...seq("E",12)],"电容触摸按键 I2C");
  batch("COM NO NC","limit~微动限位开关~行程开关|toggle~单刀双掷拨动开关~滑动开关|foot~脚踏开关","触点");
  batch("1 2","push~常开按钮开关|rocker~船型电源开关|tiltball~滚珠倾斜开关|reedsw~干簧管","开关");
  card("dip8","八位拨码开关",[...seq("A",8,1),...seq("B",8,1)],"DIP");
  group("电机与执行器","电机 电动 机器人");
  card("plate-xy","双轴位置反馈板（仿真）","3V3 GND X Z HIT","小球 位置传感器 双轴 平衡 载物台",{interactive:true,note:"虚拟位置探头。X、Z 为台面坐标，中心输出 1.65 V。HIT 为高表示目标在台面附近。"});
  card("quad-demo","四旋翼仿真负载","3V3 GND FL FR RL RR VBAT","飞行器 无人机 四轴 PWM 演示接口",{interactive:true,note:"虚拟负载，用四路占空比演示姿态和位移。FL、FR、RL、RR 依次代表左前、右前、左后、右后，仅限软件演示。"});
  card("byj48","28BYJ-48 步进电机","IN1 IN2 IN3 IN4 COM","减速 5线 ULN2003");
  batch("A+ A- B+ B-","nema11~NEMA 11 步进电机~28步进|nema14~NEMA 14 步进电机~35步进|nema23~NEMA 23 步进电机~57步进|nema34~NEMA 34 步进电机~86步进","两相四线 步进马达");
  batch("VCC GND PWM","sg92~SG92R 微型舵机|mg90~MG90S 金属齿舵机|mg996~MG996R 大扭矩舵机|ds3218~DS3218 数字舵机|fs90r~FS90R 连续旋转舵机","伺服 舵机 机械臂");
  card("pololu2381","Pololu #2381 100∶1 MP 6V 减速电机","M+ M-","N20 有刷 马达",{io:"load",interactive:true,note:"自由场景按 6 V 规格拟合转速和扭矩。"});
  card("sts3215","STS3215 总线舵机","V+ GND DATA","串口 舵机 机械臂");
  batch("M+ M-","n20~N20 减速电机|motor130~130 直流电机|motor775~775 直流电机|vibrator~扁平振动马达|pump~微型直流水泵|peristaltic~蠕动泵|airpump~微型气泵|linear~直线电动推杆","有刷 马达");
  batch("M+ M- VCC GND A B","jgb37~JGB37-520 编码器减速电机|ga25~GA25-370 霍尔编码器电机|ttenc~TT 双轴带编码器电机","测速 AB相");
  batch("U V W","bldc~三相无刷电机~BLDC|a2212~A2212 无刷外转子电机","电调 ESC");
  batch("+ -","fan2~两线直流风扇|valve~直流电磁阀|magnet~吸盘电磁铁|solenoid~推拉式电磁铁|heater~薄膜加热片|tec~TEC1-12706 半导体制冷片","负载 执行器");
  card("fan4","四线调速风扇","GND 12V TACH PWM","散热 转速");
  group("电机驱动","驱动器 电机控制");
  card("a4988","A4988 步进电机驱动","DIR STEP MS1 EN RST SLP VDD GND MS2 MS3 1A 1B 2A 2B VMOT GND-M","两相 步进驱动器",{stepper:true,interactive:true,note:"整步演示，逻辑 VDD、VMOT 分开供电。RST、SLP 接高，EN 低有效。"});
  card("drv8825","DRV8825 步进电机驱动","DIR STEP M0 EN RST SLP FAULT GND M1 M2 A1 A2 B1 B2 VMOT GND-M","两相 步进驱动器",{stepper:true,interactive:true,note:"整步演示，RST、SLP 接高，EN 低有效。"});
  batch("EN MS1 MS2 UART STEP DIR VM GND-M B2 B1 A1 A2 VIO GND","tmc2209~TMC2209 步进电机驱动|tmc2208~TMC2208 静音步进驱动板","3D打印 静音步进 UART");
  batch("PUL+ PUL- DIR+ DIR- ENA+ ENA- A+ A- B+ B- V+ GND","tb6600~TB6600 步进驱动器|dm542~DM542 数字步进驱动器","步进电机 工业驱动器");
  card("uln2003","ULN2003 28BYJ-48 驱动板","VCC GND IN1 IN2 IN3 IN4 OUT1 OUT2 OUT3 OUT4 COM","步进电机");
  for(const [id,axes] of [["cnc3","XYZ"],["cnc4","XYZA"],["cnc5","XYZAB"]]){
    card(id,"CNC "+axes.length+" 轴步进驱动器",["VMOT","GND","VDD","EN",...[...axes].flatMap(a=>["STEP","DIR","A+","A-","B+","B-"].map(n=>a+"-"+n))],"多轴驱动器 多轴步进电机控制板 数控 GRBL 三轴 四轴 五轴");
  }
  card("ramps14","RAMPS 1.4 多轴扩展板",["VIN","GND","D8","D9","D10","T0","T1","T2",...["X","Y","Z","E0","E1"].flatMap(a=>["1A","1B","2A","2B"].map(n=>a+"-"+n))],"3D打印 多轴驱动器 步进电机");
  card("feathermotor","Adafruit DC Motor + Stepper FeatherWing",i2c+" VM M1+ M1- M2+ M2- M3+ M3- M4+ M4-","多轴驱动器 直流电机 步进 I2C");
  card("tb713","Pololu #713 TB6612FNG 双路电机驱动","VMOT VCC GND STBY AIN1 AIN2 PWMA AO1 AO2 BIN1 BIN2 PWMB BO1 BO2 GND-A GND-B","直流 H桥 小车",{bridges:[["GND","GND-A"],["GND","GND-B"]],note:"本模型三个 GND 端子内部相通。实物板的端子顺序以所购版本为准。"});
  card("l9110","L9110S 双电机驱动板","B-IA B-IB GND VCC A-IA A-IB A1 A2 B1 B2","双路 H桥 小车");
  card("bts7960","BTS7960 电机驱动板","RPWM LPWM R-EN L-EN R-IS L-IS VCC GND B+ B- M+ M-","IBT-2 H桥");
  batch("VM GND IN1 IN2 OUT1 OUT2","mx1508a~单路 MX1508 驱动模块|drv8871~DRV8871 有刷电机驱动板","直流电机 H桥");
  card("mx1508","MX1508 双路驱动板","VM GND IN1 IN2 IN3 IN4 A+ A- B+ B-","直流电机 小车");
  card("l293d","L293D H 桥驱动芯片","EN12 IN1 OUT1 GND1 GND2 OUT2 IN2 VCC2 EN34 IN3 OUT3 GND3 GND4 OUT4 IN4 VCC1","双路 直流电机");
  card("esc30","30 A 无刷电调","BAT+ BAT- U V W PWM 5V GND","ESC 无刷电机");
  card("simplefoc","SimpleFOC 三相驱动模块","V+ GND PWM-A PWM-B PWM-C EN U V W","FOC 无刷电机");
  for(const n of [1,2,4,8])card("relay"+n,n===1?"5 V 继电器模块":n+" 路继电器模块",["VCC","GND",...seq("IN",n,1),...seq("",n,1).flatMap(i=>["COM"+i,"NO"+i,"NC"+i])],"电磁开关 继电器控制");
  card("ssr","固态继电器 SSR","IN+ IN- OUT1 OUT2","隔离开关");
  group("定位与通信","卫星 串口 UART");
  batch(uart+" PPS","neo7~NEO-7M GPS 模块|neo8~NEO-M8N GNSS 模块|atgm~ATGM336H 北斗定位模块|lc76~LC76G 多星座定位模块","GPS 北斗 GNSS 定位");
  card("f9p","ZED-F9P RTK 定位模块",uart+" PPS TX2 RX2 SDA SCL","GPS GNSS 差分 北斗");
  group("无线通信","无线 数传");
  batch(uart+" EN STATE","hc05~HC-05 蓝牙串口模块|hm10~HM-10 BLE 串口模块~低功耗","蓝牙 Bluetooth");
  batch(uart,"hc06~HC-06 蓝牙模块|bt24~BT24 BLE 5.0 模块~蓝牙|zigbee~Zigbee 串口透传模块~CC2530|jdym~JDY-23 BLE 蓝牙模块","UART");
  card("esp01","ESP-01S Wi‑Fi 模组","3V3 GND RX TX EN RST IO0 IO2","ESP8266 WIFI 无线网络");
  card("nrf24","nRF24L01+ 无线模块","GND VCC CE CSN SCK MOSI MISO IRQ","2.4G SPI");
  batch(spi+" RST DIO0 DIO1 DIO2","sx1278~SX1278 LoRa 模块~Ra-02|sx1276~SX1276 LoRa 模块~RFM95W","扩频 SPI");
  card("sx1262","SX1262 LoRa 模块",spi+" RST BUSY DIO1","LoRaWAN SPI");
  card("cc1101","CC1101 无线收发模块",spi+" GDO0 GDO2","433MHz 射频 SPI");
  card("hc12","HC-12 无线串口模块",uart+" SET","433MHz UART");
  batch("VCC GND DATA ANT","rf433tx~433 MHz ASK 发射模块|rf433rx~433 MHz ASK 接收模块","无线遥控 射频");
  card("dw1000","DW1000 UWB 定位模块",spi+" RST IRQ","超宽带 室内定位 测距");
  batch(uart+" PWRKEY RST","sim7600~SIM7600 4G 模块~LTE Cat4|air780~Air780E 4G 模块~Cat.1|a7670~A7670C 4G 模块~LTE|ec200~EC200U 4G 模块~移远 LTE|sim800~SIM800L GSM 模块~GPRS 2G|sim7000~SIM7000 NB-IoT 模块~LTE-M|bc26~BC26 NB-IoT 模块~移远","蜂窝网络 物联网 UART");
  card("pn532","PN532 NFC 模块",i2c+" IRQ RST","RFID 读卡器 门禁 I2C");
  card("rc522","MFRC522 RFID 读卡模块","3V3 GND SDA/SS SCK MOSI MISO IRQ RST","RC522 NFC SPI 门禁");
  batch(uart,"rdm6300~RDM6300 125 kHz 读卡器|as608~AS608 指纹识别模块|gm65~GM65 二维码扫码模块","门禁 串口");
  group("有线通信","工业 接口");
  card("mcp2515","MCP2515 SPI CAN 模块",spi+" INT CANH CANL","CAN总线 汽车");
  card("mcp2518","MCP2518FD CAN FD 模块",spi+" INT CANH CANL","CAN总线");
  batch("VCC GND TXD RXD CANH CANL","sn65~SN65HVD230 CAN 收发模块|tja1050~TJA1050 CAN 收发模块|mcp2551~MCP2551 CAN 收发模块","CAN总线 CANbus");
  batch("VCC GND RO RE DE DI A B","max485~MAX485 RS-485 模块|max3485~MAX3485 RS485 模块|sp3485~SP3485 RS485 模块","RS485 Modbus 半双工 串口");
  card("ttl485","TTL 转 RS485 自动收发",uart+" A B","RS-485 Modbus");
  card("rs422","TTL 转 RS422 模块",uart+" TX+ TX- RX+ RX-","RS-422 全双工");
  card("max3232","MAX3232 RS232 电平转换模块","VCC GND T1IN T1OUT R1IN R1OUT","RS-232 TTL UART");
  batch(spi+" INT RST","w5500~W5500 以太网模块|w5100~W5100 有线网络模块|enc28~ENC28J60 以太网模块","Ethernet RJ45 网口 SPI");
  card("lan8720","LAN8720 RMII 以太网模块","VCC GND MDC MDIO TX0 TX1 TXEN RX0 RX1 CRS REFCLK","网口 网络");
  batch("5V 3V3 GND TXD RXD DTR RTS","ch340~CH340G USB 串口板|cp2102~CP2102 USB 转 TTL|ft232~FT232RL USB 转串口","UART 下载器 USB转TTL");
  group("显示与触摸","显示屏");
  batch(i2c,"sh1106~SH1106 1.3 英寸 OLED|oled091~SSD1306 0.91 英寸 OLED|oled042~SSD1306 0.42 英寸 OLED|lcd2004~LCD2004 I²C 液晶屏","I2C");
  const tft="VCC GND SCK MOSI RST DC CS";
  batch(tft,"ssd1331~SSD1331 彩色 OLED|ssd1351~SSD1351 彩色 OLED|oledspi~SSD1306 SPI OLED|pcd8544~PCD8544 Nokia 5110 液晶屏","SPI");
  batch(tft+" BL","st7735~ST7735 1.8 英寸 TFT 彩屏|gc9a01~GC9A01 1.28 英寸圆屏|st7796~ST7796 4 英寸 TFT 彩屏|ili9488~ILI9488 3.5 英寸 TFT 彩屏","SPI LCD");
  card("ili9341","ILI9341 2.4 英寸 TFT 彩屏",tft+" LED MISO T-CLK T-CS T-DIN T-DO T-IRQ","SPI XPT2046 电阻触摸屏 触控");
  card("caplcd","ILI9341 + FT6206 电容触摸屏",tft+" BL MISO T-SCL T-SDA T-INT T-RST","SPI I2C 彩屏 触控");
  batch(i2c+" INT RST","gt911~GT911 电容触摸屏控制板|ft6236~FT6236 触摸屏控制板","I2C 多点触控");
  card("xpt2046","XPT2046 电阻触摸屏控制板",spi+" IRQ X+ X- Y+ Y-","SPI");
  batch(uart,"nextion~Nextion 2.8 英寸串口触摸屏|tjc~淘晶驰 4.3 英寸串口屏|dwin~迪文 7 英寸触摸屏","串口屏 HMI UART 人机交互");
  card("st7920","ST7920 LCD12864 模块",["VSS","VDD","VO","RS","RW","E",...seq("D",8),"PSB","NC","RST","VOUT","A","K"],"液晶 汉字 并行");
  card("lcdparallel","LCD1602 并口液晶屏",["VSS","VDD","VO","RS","RW","E",...seq("D",8),"A","K"],"HD44780");
  for(const size of ["1.54","2.13","2.9","4.2","7.5"]) card("epd"+size.replace(".",""),"Waveshare "+size+" 英寸电子纸模块","VCC GND DIN CLK CS DC RST BUSY","电子墨水屏 墨水屏 电子纸 E-ink ePaper SPI");
  group("数码管与灯光","显示 指示灯 LED");
  card("tm1637","TM1637 四位数码管模块","CLK DIO VCC GND","时钟 数字显示");
  card("max7219","MAX7219 8×8 点阵模块","VCC GND DIN CS CLK DOUT","LED点阵 8x8 矩阵屏");
  card("maxseg","MAX7219 八位数码管","VCC GND DIN CS CLK DOUT","七段 LED");
  card("tm1638","TM1638 按键数码管模块","VCC GND CLK DIO STB","八位 LED");
  batch(i2c,"ht16k~HT16K33 LED 点阵模块|htseg~HT16K33 四位数码管模块","I2C");
  for(const pol of ["共阴","共阳"]){
    card("seg1"+(pol==="共阴"?"k":"a"),"一位七段数码管 · "+pol,"A B C D E F G DP COM1 COM2","LED 0.56英寸");
    card("seg4"+(pol==="共阴"?"k":"a"),"四位数码管 · "+pol,"A B C D E F G DP DIG1 DIG2 DIG3 DIG4","LED 7段");
  }
  card("matrix88","8×8 LED 点阵屏",[...seq("R",8,1),...seq("C",8,1)],"8x8 双色 矩阵");
  card("hub75","HUB75 RGB LED 点阵屏","5V GND R1 G1 B1 R2 G2 B2 A B C D E CLK LAT OE","64x64 全彩");
  batch("5V GND DIN DOUT","ws2812~WS2812B RGB 灯珠|strip~WS2812B 幻彩灯带|ring~WS2812B 16 灯圆环|pixel8~WS2812B 8×8 LED 点阵|sk6812~SK6812 RGBW 灯带","彩灯 NeoPixel 可编程");
  card("rgbstrip","12 V 模拟 RGB LED 灯带 30 LED/m","12V R G B","三色 5050");
  batch("R G B COM","rgbk~RGB 共阴三色发光二极管|rgba~RGB 共阳三色发光二极管","LED");
  batch("A K","greenled~绿色 LED|blueled~蓝色 LED|yellowled~黄色 LED|uvled~紫外 LED|orangeled~橙色 LED","发光二极管 灯珠");
  group("音频与信号","声音 音频");
  card("inmp441","INMP441 I²S 麦克风","VDD GND SD WS SCK L/R","I2S 数字咪头 声音传感器");
  card("max9814","MAX9814 自动增益麦克风","VDD GND OUT GAIN AR","话筒 拾音");
  analog("ky038","KY-038 声音传感器","音量","麦克风 声控");
  card("dfplayer","DFPlayer Mini MP3 模块","VCC RX TX DAC-R DAC-L SPK1 GND1 SPK2 IO1 GND2 IO2 ADKEY1 ADKEY2 USB+ USB- BUSY","语音播放器 音乐 串口");
  card("jy901audio","JQ6500 语音播放模块",uart+" SPK+ SPK- BUSY","MP3 串口");
  card("pam8403","PAM8403 功放模块","5V GND L IN-GND R L+ L- R+ R-","立体声 扬声器 喇叭");
  card("max98357","MAX98357A 数字功放","VIN GND SD GAIN DIN BCLK LRC SPK+ SPK-","I2S 喇叭");
  card("pcm5102","PCM5102A 音频解码模块","VIN GND BCK DIN LCK SCK LOUT ROUT AGND","I2S DAC");
  batch("+ -","speaker4~4 Ω 小喇叭|piezo~压电陶瓷片|passivebuzz~无源蜂鸣器","扬声器 声音输出");
  card("ad9833","AD9833 DDS 信号发生器模块","VCC GND SCLK SDATA FSYNC OUT AGND","波形发生器 正弦波 方波 SPI");
  card("si5351","Si5351 可编程时钟模块",i2c+" CLK0 CLK1 CLK2","信号发生器 I2C");
  card("ne555","NE555 定时器","GND TRIG OUT RESET CTRL THR DISCH VCC","振荡器 脉冲发生器");
  group("时钟与存储","存储器 扩展");
  batch(i2c+" SQW BAT","ds3231~DS3231 实时时钟模块|ds1307~DS1307 实时时钟模块","RTC 时钟 I2C");
  card("ds1302","DS1302 时钟模块","VCC GND CLK DAT RST","RTC");
  card("pcf8563","PCF8563 时钟模块",i2c+" INT CLKOUT","RTC I2C");
  card("microsd","MicroSD SPI 读卡模块",spi,"TF卡 SD卡 数据存储");
  card("sd4gb","4 GB microSD 与 SD 转接套装","DAT2 CD/DAT3 CMD VSS1 VDD CLK VSS2 DAT0 DAT1","SD卡 存储卡");
  batch(i2c+" A0 A1 A2 WP","at24c02~AT24C02 EEPROM|at24c32~AT24C32 EEPROM|at24c256~AT24C256 EEPROM|mb85~MB85RC256V FRAM","I2C");
  batch(spi+" WP HOLD","w25q32~W25Q32 Flash|w25q64~W25Q64 Flash|w25q128~W25Q128 Flash","SPI 闪存");
  group("数据转换与扩展","接口 芯片");
  card("tca9548","TCA9548A I²C 多路复用模块",["VIN","GND","SDA","SCL","RST","A0","A1","A2",...seq("",8).flatMap(i=>["SD"+i,"SC"+i])],"I2C 扩展 一分八");
  card("pcf8574","PCF8574 IO 扩展模块",["VCC","GND","SCL","SDA","INT","A0","A1","A2",...seq("P",8)],"I2C GPIO");
  card("mcp23017","MCP23017 16 路 IO 扩展",["VCC","GND","SDA","SCL","INTA","INTB","RST","A0","A1","A2",...seq("GPA",8),...seq("GPB",8)],"I2C GPIO");
  batch(i2c+" ADDR ALRT A0 A1 A2 A3","ads1115~ADS1115 16 位 ADC|ads1015~ADS1015 12 位 ADC","模数转换 采集 I2C");
  card("mcp3008","MCP3008 八路 ADC",["VDD","VREF","AGND","CLK","DOUT","DIN","CS","DGND",...seq("CH",8)],"SPI 模数转换");
  card("pcf8591","PCF8591 ADC DAC 模块",i2c+" AIN0 AIN1 AIN2 AIN3 AOUT","模数 数模 I2C");
  card("mcp4725","MCP4725 12 位 DAC",i2c+" OUT","数模转换 I2C");
  card("cd4051","CD4051 八路模拟开关",["VDD","VSS","VEE","INH","A","B","C","COM",...seq("X",8)],"多路复用器");
  card("4067","CD74HC4067 16 路模拟开关",["VCC","GND","EN","SIG","S0","S1","S2","S3",...seq("C",16)],"多路复用器");
  card("logicshift","逻辑电平转换模块","LV GND-L LV1 LV2 LV3 LV4 HV GND-H HV1 HV2 HV3 HV4","BSS138 双向 3.3V 5V I2C");
  card("txs0108","TXS0108E 电平转换模块",["VCCA","VCCB","OE","GND",...seq("A",8,1),...seq("B",8,1)],"八路 双向 转换器");
  group("逻辑与模拟","集成电路 IC");
  card("hc595","74HC595 移位寄存器","QB QC QD QE QF QG QH GND QH' SRCLR SRCLK RCLK OE SER QA VCC","串入并出");
  card("hc165","74HC165 移位寄存器","LOAD CLK E F G H /QH GND QH SER A B C D INH VCC","并入串出");
  batch("VCC GND 1A 1B 1Y 2A 2B 2Y 3A 3B 3Y 4A 4B 4Y","hc00~74HC00 与非门|hc02~74HC02 或非门|hc08~74HC08 与门|hc32~74HC32 或门|hc86~74HC86 异或门","逻辑门");
  batch("VCC GND 1A 1Y 2A 2Y 3A 3Y 4A 4Y 5A 5Y 6A 6Y","hc04~74HC04 反相器|hc14~74HC14 施密特触发反相器","非门");
  card("hc74","74HC74 双 D 触发器","VCC GND 1D 1CLK 1PRE 1CLR 1Q /1Q 2D 2CLK 2PRE 2CLR 2Q /2Q","逻辑");
  card("cd4017","CD4017 十进制计数器",["VDD","VSS","CLK","INH","RST","CO",...seq("Q",10)],"流水灯");
  batch("OUT1 IN1- IN1+ V- IN2+ IN2- OUT2 V+","lm358~LM358 双运算放大器|tl072~TL072 双运放|ne5532~NE5532 音频运放|mcp6002~MCP6002 双运放|lm393~LM393 双电压比较器","放大器");
  batch("OUT1 IN1- IN1+ V+ IN2+ IN2- OUT2 OUT3 IN3- IN3+ V- IN4+ IN4- OUT4","lm324~LM324 四运放|lm339~LM339 四路比较器","模拟");
  card("ad620","AD620 仪表放大器","RG1 IN- IN+ V- REF OUT V+ RG2","运放");
  card("pc817","PC817 光耦","A K E C","光电耦合器 隔离");
  card("6n137","6N137 高速光耦","NC1 A K NC2 GND OUT EN VCC","隔离");
  group("电阻电容电感","无源元件 基础元件 阻容");
  const values=(series,orders,units)=>Array.from({length:orders},(_,i)=>series.map(v=>+(v*10**(i%3)).toFixed(3)+" "+units[Math.floor(i/3)])).flat();
  const e12=[1,1.2,1.5,1.8,2.2,2.7,3.3,3.9,4.7,5.6,6.8,8.2];
  const resistors=["0 Ω","0.1 Ω","0.22 Ω","0.47 Ω",...values([1,1.1,1.2,1.3,1.5,1.6,1.8,2,2.2,2.4,2.7,3,3.3,3.6,3.9,4.3,4.7,5.1,5.6,6.2,6.8,7.5,8.2,9.1],7,["Ω","kΩ","MΩ"]),"10 MΩ"];
  const caps=values(e12,7,["pF","nF","µF"]);
  const electrolytics=[...values([1,2.2,3.3,4.7,6.8],4,["µF","mF"]).slice(0,15),"1000 µF","2200 µF","3300 µF","4700 µF","6800 µF","10000 µF"];
  batch("1 2","resistor~金属膜轴向电阻~直插 1/4W|carbon~碳膜电阻~色环|r0603~0603 贴片电阻|r0805~0805 贴片电阻|r1206~1206 贴片电阻","电阻器 阻值 E24",{specs:resistors,defaultSpec:"1 kΩ"});
  card("cement","水泥功率电阻","1 2","大功率 线绕",{specs:["0.1 Ω","0.5 Ω","1 Ω","2 Ω","4.7 Ω","5 Ω","10 Ω","22 Ω","47 Ω","100 Ω"]});
  card("network","九脚八路排阻",["COM",...seq("R",8,1)],"电阻网络 上拉",{specs:["1 kΩ","4.7 kΩ","10 kΩ"]});
  batch("A W B","pot~旋转电位器|trimpot~3296W 精密可调电阻|slider~滑动电位器","可变电阻",{specs:["100 Ω","1 kΩ","2 kΩ","5 kΩ","10 kΩ","20 kΩ","50 kΩ","100 kΩ","1 MΩ"]});
  batch("1 2","ntc~10 kΩ NTC 热敏电阻 3950|ptc~PTC 热敏电阻|mov~MOV 压敏电阻|ldr5528~GL5528 光敏电阻");
  card("ceramic","陶瓷电容","1 2","瓷片 104 103 102 独石 无极性",{specs:caps,defaultSpec:"100 nF",indexName:"100 nF 陶瓷电容"});
  batch("1 2","c0603~0603 贴片电容|c0805~0805 贴片电容|c1206~1206 贴片电容","MLCC 陶瓷 无极性",{specs:[...caps,"10 µF","22 µF","47 µF"],defaultSpec:"100 nF"});
  card("film","薄膜电容","1 2","CBB 聚酯",{defaultSpec:"100 nF",specs:caps.slice(36)});
  batch("+ -","cap~铝电解电容|solidcap~固态电容","极性 滤波",{specs:electrolytics,defaultSpec:"100 µF"});
  card("tantalum","钽电容","+ -","极性",{specs:electrolytics.slice(0,13)});
  card("supercap","超级电容","+ -","法拉电容",{defaultSpec:"10 F",specs:["0.1 F","0.47 F","1 F","5 F","10 F","100 F"]});
  batch("1 2","inductor~绕线电感|smdcoil~贴片功率电感","线圈 滤波",{specs:values(e12,4,["µH","mH"]),defaultSpec:"10 µH"});
  card("ferrite","磁珠","1 2","EMI 滤波");
  card("choke","共模电感","A1 A2 B1 B2","扼流圈");
  card("transformer","双绕组变压器","P1 P2 S1 S2","隔离");
  card("crystal","无源石英晶振","X1 X2","晶体 时钟",{specs:["32.768 kHz","4 MHz","8 MHz","12 MHz","16 MHz","20 MHz","24 MHz","25 MHz","26 MHz","40 MHz"]});
  group("晶体管与二极管","基础元件 半导体");
  batch("A K","1n4007~1N4007 整流二极管|1n4001~1N4001 整流二极管|1n4148~1N4148 开关二极管|1n5819~1N5819 肖特基二极管|ss14~SS14 肖特基二极管|ss34~SS34 肖特基二极管|fr107~FR107 快恢复二极管|1n4733~1N4733A 5.1 V 稳压二极管|smbj~SMBJ5.0A TVS 二极管|bpw34~BPW34 光电二极管","二极管");
  batch("A K","1n4001rl~1N4001RL 整流二极管|1n4005~1N4005 整流二极管|1n4148wt~1N4148WT 开关二极管|1n914~1N914 开关二极管|1n5817~1N5817 肖特基二极管|1n5818~1N5818 肖特基二极管|ss16~SS16 肖特基二极管|ss32~SS32 肖特基二极管|ss36~SS36 肖特基二极管","onsemi SPICE 二极管");
  batch("B C E","bc547b~BC547B NPN 三极管|mmbt3904~MMBT3904 NPN 三极管|mmbt3906~MMBT3906 PNP 三极管","onsemi SPICE BJT");
  card("bridge","MB6S 整流桥","AC1 AC2 + -","桥堆");
  batch("B C E","2n3904~2N3904 三极管|2n2222~2N2222A NPN 三极管|s8050~S8050 NPN 三极管|bc547~BC547 NPN 三极管|c1815~2SC1815 NPN 三极管|tip122~TIP122 达林顿管","NPN 双极型晶体管 BJT");
  batch("B C E","2n3906~2N3906 PNP 三极管|s8550~S8550 PNP 三极管|bc557~BC557 PNP 三极管|tip127~TIP127 达林顿管","PNP 双极型晶体管 BJT");
  batch("G D S","2n7000~2N7000 N 沟道 MOSFET|2n7002~2N7002 N 沟道 MOSFET|bss138~BSS138 N 沟道 MOSFET|ao3400~AO3400A N 沟道 MOSFET|irfz44~IRFZ44N 功率 MOSFET|irlz44~IRLZ44N 逻辑级 MOSFET|irf520~IRF520 N 沟道 MOSFET|irf540~IRF540N 功率 MOSFET","NMOS 场效应管 MOS管");
  batch("G D S","ao3401~AO3401A P 沟道 MOSFET|irf9540~IRF9540N P 沟道 MOSFET|si2301~Si2301 P 沟道 MOSFET","PMOS 场效应管 MOS管");
  card("mosboard","MOSFET 开关驱动模块","VCC GND SIG VIN+ VIN- OUT+ OUT-","MOS管 PWM 调速");
  card("scr","单向可控硅","A K G","晶闸管 SCR");
  card("triac","双向可控硅","MT1 MT2 G","晶闸管 TRIAC");
  group("稳压与电源管理","电源 电压转换");
  batch("IN GND OUT","ams33~AMS1117-3.3 稳压模块|ams50~AMS1117-5.0 稳压芯片|lm7805~LM7805 5 V 稳压芯片|lm7809~LM7809 9 V 稳压芯片|lm7812~LM7812 12 V 稳压芯片|lm7905~LM7905 负压稳压芯片|ld1117~LD1117-3.3 稳压芯片|ht7333~HT7333 低功耗稳压芯片","线性稳压器 三端 稳压芯片");
  batch("IN OUT ADJ","lm317~LM317 可调稳压芯片|lm337~LM337 负压稳压芯片","线性稳压器");
  card("me6211","ME6211 LDO 稳压芯片","VIN VOUT GND CE NC","3.3V");
  card("tl431","TL431 精密基准源","REF A K","稳压芯片");
  batch("IN+ IN- OUT+ OUT-","lm2596~LM2596 降压板|mp1584~MP1584EN 降压板|xl4015~XL4015 降压模块|mt3608~MT3608 升压板|xl6009~XL6009 升压模块|buckboost~LTC3780 升降压模块|minidc~Mini360 降压模块","DC-DC DCDC 稳压模块");
  card("mb102","MB102 面包板电源模块","VIN GND 5V 3V3 GND-L V-L GND-R V-R","面包板供电");
  batch("IN+ IN- B+ B- OUT+ OUT-","tp4056~TP4056 充电模块|tp5000~TP5000 充电保护板","电池 充电器 锂电");
  card("cn3065","CN3065 太阳能充电模块","SOL+ SOL- BAT+ BAT- SYS+ SYS-","光伏 锂电");
  card("ip5306","IP5306 充电宝模块","5VIN GND B+ B- 5VOUT KEY","移动电源");
  card("max17048","MAX17048 锂电池电量计",i2c+" BAT+ BAT- ALRT","电池管理 I2C");
  for(const n of [1,2,3,4])card("bms"+n,n+"S 锂电池保护板",["B-",...seq("B",n-1,1),"B+","P+","P-"],"BMS 电池管理");
  batch("1 2","fuse~玻璃管保险丝|polyfuse~自恢复保险丝","保险管 过流保护");
  group("电池与供电","电源 电池 直流供电");
  for(const [key,name,volts] of [["aa1","1×AA 五号电池",1.5],["aa2","2×AA 镍氢电池盒",2.4],["aa2dry","2×AA 碱性电池盒",3],["aa3","3×AA 电池盒",4.5],["aa6","6×AA 电池盒",9],["aaa2","2×AAA 七号电池盒",3],["cell18650","18650 锂离子电池",3.7],["cell21700","21700 锂电池",3.7],["lifepo4","磷酸铁锂电芯",3.2],["lipo3","3S LiPo 航模电池",11.1],["lipo4","4S LiPo 锂电池",14.8],["lead12","12 V 铅酸蓄电池",12],["dc33","3.3 V 直流电源",3.3],["dc5","5 V 2 A DC 适配器",5],["dc9","9 V 直流电源",9],["dc12","12 V 直流电源",12],["dc24","24 V 直流电源",24]])card(key,name,power,volts+"V",{volts,interactive:true,note:"自由场景中可查看端电压和电流。"});
  card("solar","太阳能电池板","+ -","光伏");
  group("连接与布线","连接器 端子 接口");
  card("dupont","杜邦线","A B","跳线 公母线 公对公 母对母",{bridges:[["A","B"]],specs:["公对公","公对母","母对母"],interactive:true});
  card("microusb","USB Micro-B 转接板","VBUS D- D+ ID GND","接口");
  card("typec","USB Type-C 转接板","VBUS GND D+ D- CC1 CC2 SBU1 SBU2","USBC 接口");
  card("usba","USB-A 插座转接板","VBUS D- D+ GND","接口");
  card("jack","DC-005 电源插座","中心 外壳 开关","直流圆孔接口");
  card("trrs","3.5 mm 四段音频插座","T R1 R2 S","耳机 麦克风");
  batch("+ -","xt60~XT60 电池连接器|jstph~JST-PH 2P 插头","供电 接头");
  for(const n of [2,3,4,6,8,10,16,20,40])card("header"+n,"2.54 mm "+n+"P 排针",seq("",n,1),"排母 插针 连接器 PCB");
  for(const n of [2,3,4,6])card("terminal"+n,n+"P 螺丝接线端子",seq("",n,1),"接线柱 端子台");
  const holes=[];
  for(let r=0;r<10;r++)for(let i=1;i<=63;i++)holes.push(["ABCDEFGHIJ"[r]+i,3+(i-1)*94/62,22+5*r+(r>=5?11:0)]);
  for(const [prefix,y] of [["上+",4],["上-",10],["下+",90],["下-",96]])for(let i=0;i<50;i++)holes.push([prefix+(i+1),5+(i+Math.floor(i/5))*90/58,y]);
  result.push({...base("breadboard830","830 孔免焊面包板","连接与布线","全尺寸 面包板 实验板 电源轨",{}),contacts:holes,width:896,ratio:3.2,layout:"rails",card:true,breadboard:true,interactive:true,note:"同列 A–E、F–J 各自导通。上下四条电源轨各自贯通。"});
  group("测试仪器","测量 调试 工具");
  card("scope","示波器","CH1 GND1 CH2 GND2 EXT","信号 波形");
  card("analyzer","8 通道逻辑分析仪",["GND",...seq("D",8)],"协议 数字信号");
  card("dmm","数字万用表","COM VΩ mA 10A","电流 电压 电阻");
  card("stlink","ST-Link V2 调试器","3V3 GND SWCLK SWDIO NRST SWO","STM32 下载器 烧录器");
  card("dap","CMSIS-DAP 调试器","VREF GND SWDIO SWCLK RESET SWO TX RX","ARM SWD 下载器");
  group("机械结构","结构件 小车 机械臂");
  batch([],"gripper~夹爪机构|coupler~车轮与联轴器|ttwheel~TT 电机车轮|mecanum~麦克纳姆轮|caster~万向轮|track~履带轮组|pan~双轴云台支架|arm~六自由度机械臂骨架|belt~同步带与带轮|screw~丝杆滑台|rack~齿轮齿条|bracket~舵机支架|wheelhub~轮毂|chassis4~四驱小车底盘|bearing~滚珠轴承|pcb~PCB 洞洞板底板","仅摆放");
  // Project catalog extension. Terminals describe breakout interfaces, not bare IC pad numbering.
  const firstExpansion=result.length;
  group("无线通信","物联网 无线传输 无线遥控 串口 UART");
  batch(uart,"at09~AT-09 BLE 串口板~蓝牙 CC2541|bt05~BT05 BLE 透传板~蓝牙|jdy08~JDY-08 低功耗蓝牙板~BLE|jdy31~JDY-31 经典蓝牙板~Bluetooth SPP|rn4871~RN4871 BLE 串口转接板~蓝牙|bt12~BT12 蓝牙透传板~BLE");
  batch(uart+" RESET","xbee3~XBee 3 Zigbee 串口底板~802.15.4|xbeepro~XBee-PRO S2C 串口底板~Zigbee|wisun~Wi-SUN 智能表计串口终端~IPv6|threadrcp~Thread RCP 串口转接板~OpenThread Spinel|matteruart~Matter 串口桥接板~智能家居 Thread");
  card("esp12f","ESP-12F Wi-Fi 模组","VCC GND EN RST ADC TX RX IO0 IO2 IO4 IO5 IO12 IO13 IO14 IO15 IO16 CLK SD0 SD1 SD2 SD3 CMD","ESP8266 ESP12F MQTT TCP");
  card("espnowbridge","ESP-NOW 串口桥","VCC GND TX RX SET","WiFi 乐鑫 点对点");
  card("e22","E22-400T22D LoRa 串口模块","M0 M1 RXD TXD AUX VCC GND","SX1268 433MHz");
  card("e220","E220-900T22D LoRa 串口模块","M0 M1 RXD TXD AUX VCC GND","LLCC68 868MHz 915MHz");
  card("rak3172","RAK3172 LoRaWAN AT 转接板",uart+" RESET","LPWAN LoRa");
  batch(spi+" RST DIO0 DIO1 DIO2","rfm69~RFM69HCW 无线电模块~FSK|rfm95~RFM95W LoRa 无线模块~LoRa","SPI");
  card("sx1280","SX1280 2.4 GHz 转接板",spi+" BUSY RESET DIO1","SPI LoRa");
  card("rx480","RX480E 四路遥控接收板","VCC GND VT D0 D1 D2 D3","433MHz 无线开关");
  card("ev1527","EV1527 四键无线遥控板","VCC GND K1 K2 K3 K4","433MHz 发射");
  group("定位与通信","蜂窝网络 远程监测 物联网 LTE UART");
  batch(uart+" PWRKEY RST","sim7020e~SIM7020E NB-IoT 转接板|sim808~SIM808 GSM 定位板~GPS GPRS|sim7080g~SIM7080G 蜂窝定位板~Cat-M NB-IoT|a7680c~A7680C 4G Cat.1 开发板|air724~Air724UG 4G 串口板|bg95~BG95 蜂窝物联网板~Cat-M1|ec20~EC20 4G 串口开发板|sim7670~SIM7670G 4G 开发板|rm500~RM500Q 5G 串口评估板");
  batch(uart+" PPS","neo9~NEO-M9N 多星座定位板|sam10~SAM-M10Q 定位板|um980~UM980 RTK 定位转接板|lc29~LC29H 双频定位板","GPS GNSS 北斗 经纬度 NMEA");
  group("工业通信","工业现场 接口 总线");
  batch(spi+" INT RST","w6100~W6100 双栈以太网模块~IPv6 IPv4 RJ45|w5100s~W5100S 以太网板~LAN TCP IP");
  card("pn5180","PN5180 NFC 读写板",spi+" BUSY RST IRQ","RFID ISO15693 13.56MHz");
  card("st25r3916","ST25R3916 NFC 开发板",spi+" IRQ","RFID");
  card("wiegand","韦根门禁读卡器","VCC GND D0 D1 LED BEEP","Wiegand 26 34 RFID");
  card("uhfreader","UHF RFID 超高频读写板",uart+" EN","仓储 标签 EPC");
  card("iso485","隔离 RS485 串口板","VCC GND DI RO DE RE A B GND2","Modbus RTU ADM2483");
  card("iso1042","ISO1042 隔离 CAN FD 板","VCC1 GND1 TXD RXD VCC2 GND2 CANH CANL","CANFD");
  card("mcp2562","MCP2562FD CAN 收发器","TXD VSS VDD RXD VIO CANL CANH STBY","CAN FD");
  card("tja1020","TJA1020 LIN 总线模块","VCC GND RXD TXD NSLP LIN VBAT","汽车 单线");
  card("iolink","IO-Link 主站单端口转接板",uart+" L+ L- C/Q","工业传感器");
  card("loop420","4–20 mA 电流环接收板","VCC GND I+ I- VO","变送器 电流转电压");
  card("v010","0–10 V 模拟量输出板",i2c+" OUT","调速 变频");
  card("dmx","DMX512 灯光隔离接口","VCC GND TX RX EN D+ D- COM","RS485 舞台");
  card("pzem","PZEM-004T V3 电能计量板","VCC GND TX RX L N CT1 CT2","电表 电量 Modbus");
  card("ch9328","CH9328 串口转键盘板","VCC GND RX TX D+ D-","USB HID");
  group("气体与空气","传感器 环境 CO2 空气质量 污染物 I2C");
  batch(i2c,"scd30~SCD30 二氧化碳模块~NDIR|sgp41~SGP41 气体传感器~VOC NOx|sps30~SPS30 激光颗粒物模块~PM2.5|sen54~SEN54 环境传感器~粉尘 VOC|sen55~SEN55 空气监测模块~颗粒物 NOx|bme690~BME690 气体环境模块~VOC|ens210~ENS210 温湿度模块|ags10~AGS10 TVOC 传感器");
  batch(uart,"ze08~ZE08-CH2O 甲醛模块~HCHO|mhz14~MH-Z14A 二氧化碳板~红外|pmsa003~PMSA003 激光颗粒物板~PM2.5|s8co2~Senseair S8 二氧化碳板~Modbus","UART");
  group("温湿度与气压","传感器 气象站 温度 I2C");
  batch(i2c,"mcp9808~MCP9808 高精度测温板|mlx90632~MLX90632 红外测温板~非接触|tmp102~TMP102 测温板|as6212~AS6212 温度模块|as6221~AS6221 温度模块|ds1624~DS1624 温度模块|dht12~DHT12 温湿度模块|dht20~DHT20 温湿度模块|hdc1000~HDC1000 温湿度模块|hdc3020~HDC3020 数字温湿度板~HDC302X|ms8607~MS8607 温湿度气压板|bmp085~BMP085 气压传感器|bmp384~BMP384 防护型气压模块|bmp390~BMP390 气压高度计|bmp585~BMP585 气压计|lps22hb~LPS22HB 气压模块|lps25hb~LPS25HB 气压模块|lps28dfw~LPS28DFW 液压传感器|lps35hw~LPS35HW 防水气压模块|ms5611~MS5611 气压高度计|ms5837~MS5837 水深传感器~水压 潜水");
  card("max31856","MAX31856 热电偶板",spi+" T+ T- DRDY FAULT","SPI K型");
  card("mcp9600","MCP9600 热电偶板",i2c+" T+ T-","K型");
  card("max31850","MAX31850 热电偶板","VDD GND DQ T+ T-","单总线 1-Wire");
  card("as3935","AS3935 闪电探测板",i2c+" IRQ","雷电 距离");
  group("光学与颜色","传感器 照度 颜色 光谱 I2C");
  batch(i2c,"opt4048~OPT4048 三刺激值颜色板|as7331~AS7331 紫外线传感器~UVA UVB UVC|as7343~AS7343 多光谱传感器|bh1749~BH1749NUC 颜色传感器|ltr329~LTR329 环境光模块~LTR329ALS|ltr308~LTR308 光照板|max44009~MAX44009 照度计|opt3001~OPT3001 环境光板|si1145~SI1145 紫外线指数模块|tcs3430~TCS3430 颜色模块|veml3328~VEML3328 RGB 红外传感器|veml6040~VEML6040 RGBW 传感器|veml6070~VEML6070 紫外光模块|paj7620~PAJ7620 手势模块~手势识别");
  group("运动与姿态","传感器 IMU 运动 姿态 I2C");
  batch(i2c+" INT","bmi270~BMI270 六轴姿态板|bmi323~BMI323 六轴姿态板|bma400~BMA400 三轴加速度计|bno085~BNO085 九轴融合模块~BNO08X|lis331~LIS331 加速度板|lsm303agr~LSM303AGR 电子罗盘~LSM303|mlx90393~MLX90393 三轴磁力计|icm42688~ICM-42688-P 六轴传感器|lsm6dsox~LSM6DSOX 六轴姿态板");
  card("bmi088","BMI088 双片选惯性传感器","VCC GND SCK MISO MOSI CS_ACC CS_GYR INT1 INT2 INT3 INT4","SPI 高振动");
  card("adxl362","ADXL362 三轴加速度模块",spi+" INT1 INT2","SPI");
  card("mt6701","MT6701 磁编码器板",i2c+" OUT","角度 旋转");
  batch(i2c+" XSHUT INT","vl53l4cd~VL53L4CD 激光测距板|vl53l7cx~VL53L7CX 多区测距板|vl53l8cx~VL53L8CX 多区测距板","ToF 距离");
  card("ld2420","LD2420 人体存在雷达",uart+" OUT","毫米波");
  card("rplidar","RPLIDAR A1 激光雷达转接板",uart+" MOTOCTL","SLAM 扫地机器人 导航");
  card("k210cam","视觉识别串口相机",uart+" TRIG","二维码 目标识别 AI 视觉");
  group("电流与电压","电源管理 电量监测 I2C");
  card("ina3221","INA3221 三路电流计",i2c+" IN1+ IN1- IN2+ IN2- IN3+ IN3-","电压");
  batch(i2c+" IN+ IN- ALERT","ina228~INA228 功率监测板|ina238~INA238 电流监测板");
  card("ina229","INA229 功率监测板",spi+" IN+ IN- ALERT","SPI");
  card("max471","MAX471 电流检测板","GND IN+ OUT+ AT VT","模拟电压");
  card("zmpt101b","ZMPT101B 交流电压检测板","VCC GND OUT AC1 AC2","互感器");
  card("bq27441","BQ27441 锂电量计","BAT+ BAT- OUT+ OUT- SCL SDA GPOUT","电池");
  card("bq25896","BQ25896 电源路径充电板","IN+ IN- SYS+ SYS- BAT+ BAT- SDA SCL INT","锂电池");
  card("ip2368","IP2368 双向快充板","VBUS GND CC1 CC2 BAT+ BAT-","USB PD Type-C");
  card("cn3791","CN3791 太阳能充电板","SOL+ SOL- BAT+ BAT-","光伏 MPPT 锂电");
  card("pdtrigger","CH224K PD 诱骗板","VBUS GND CC1 CC2 OUT+ OUT-","USB Type-C 快充 供电");
  card("poesplit","PoE 受电分离板","VIN+ VIN- VOUT+ VOUT-","以太网供电");
  group("显示屏","显示器 屏幕 图形");
  batch(i2c,"sh1107~SH1107 128×128 OLED~1.5寸|ssd1309~SSD1309 128×64 OLED|ssd1327~SSD1327 灰度 OLED|st7032~ST7032 字符液晶模块","I2C");
  card("ssd1322","SSD1322 256×64 OLED","VCC GND SCK MOSI CS DC RST","SPI 灰度");
  card("tft28","ILI9341 2.8 英寸 TFT 电阻触摸屏",spi+" DC RST LED T_CLK T_CS T_DIN T_DO T_IRQ","LCD 彩屏 XPT2046 触控 触摸屏");
  card("ili9486","ILI9486 3.5 英寸 SPI 彩屏",spi+" DC RST LED","LCD TFT");
  card("pal","PAL 复合视频显示器","VIDEO GND AUDIO","AV视频 CVBS TV 电视");
  card("epd58","5.83 英寸电子墨水屏","VCC GND DIN CLK CS DC RST BUSY","SPI 电子纸 ePaper");
  card("epd102","10.2 英寸电子纸","VCC GND DIN CLK CS DC RST BUSY","电子墨水屏 SPI ePaper");
  group("LED 与灯光","指示灯 灯条 灯光");
  card("ledbar10","10 段 LED 光柱",[...seq("A",10,1),...seq("K",10,1)],"条形电平表 LED Bar Graph");
  card("neometer","NeoPixel Meter 灯条","VCC GND DIN DOUT","WS2812 RGB 电平表");
  card("neomatrix","NeoPixel 8×8 全彩点阵","VCC GND DIN DOUT","WS2812B RGB 矩阵");
  card("apa102","APA102 RGB 灯带","VCC GND DI CI DO CO","时钟 灯珠");
  card("nlsf595","NLSF595 LED 驱动板",["VCC","GND","SER","SRCLK","RCLK","OE","SRCLR","QH'",...seq("Q",8)],"移位寄存器");
  card("pca9633","PCA9633 四路 LED 驱动",i2c+" LED0 LED1 LED2 LED3","PWM I2C");
  card("pca9634","PCA9634 八路 LED 驱动",[...i2c.split(" "),"OE",...seq("LED",8)],"PWM I2C");
  batch("A K","amberled~琥珀色 LED|pinkled~粉色 LED|iceled~冰蓝色 LED","二极管 发光管");
  group("电机驱动","运动控制 机器人 电机 执行器");
  card("coaxstep","同轴双轴步进电机","A1+ A1- B1+ B1- A2+ A2- B2+ B2-","双指针 仪表 Biaxial Stepper");
  card("drv2605","DRV2605 触觉驱动板",i2c+" IN EN OUT+ OUT-","振动马达 LRA ERM");
  card("drv8830","DRV8830 直流驱动板",i2c+" OUT1 OUT2 FAULT","直流马达");
  batch("VM GND VIO A1 A2 B1 B2 STEP DIR EN","tmc2225~TMC2225 静音步进板|tmc2226~TMC2226 步进驱动板|tmc2208stand~TMC2208 独立模式底板~无串口","独立脉冲控制 逻辑接口");
  card("tmc5160","TMC5160 大电流驱动板","VM GND VIO A1 A2 B1 B2 STEP DIR EN SCK SDI SDO CS","步进 电机 SPI");
  card("grbl4","GRBL 四轴脉冲转接板",["VCC","GND","EN",...["X","Y","Z","A"].flatMap(a=>[a+"_STEP",a+"_DIR",a+"_LIM"])],"多轴 数控 CNC");
  card("odrive","ODrive 双轴无刷控制板","DC+ DC- U0 V0 W0 U1 V1 W1 TX RX GND CANH CANL A0 B0 Z0 A1 B1 Z1","FOC 伺服");
  card("vesc","VESC 无刷电调","BAT+ BAT- U V W RX TX CANH CANL PPM GND","FOC 滑板");
  card("dpdt","DPDT 双刀双掷继电器","COIL+ COIL- COM1 NO1 NC1 COM2 NO2 NC2","换向");
  batch("PWM VCC GND","sg5010~SG5010 标准舵机|mg995~MG995 金属齿舵机|sg90s~SG90S 微型舵机|ds3225~DS3225 数字舵机","5V 位置 舵机");
  batch("V+ GND","mist~直流雾化器组件~加湿|growlight~直流植物补光灯~种植|exhaust~直流排风扇~通风|diaphragm~隔膜泵~气泵 水泵|lockcoil~电磁锁线圈~柜门|peltfan~直流散热风机|dosing~微量加药泵~灌溉|dcclutch~直流电磁离合器|vacuum~直流真空泵~吸盘|ledlamp~直流照明灯板~台灯","直流负载 通断");
  group("生物与健康","可穿戴 传感器 健康");
  card("max30205","MAX30205 体温模块",i2c+" OS","I2C");
  card("max30001","MAX30001 心电阻抗板",spi+" INT1 INT2 ECG+ ECG- BIOZ+ BIOZ-","ECG 心电");
  card("max30105","MAX30105 光学感测板",i2c+" INT","PPG LED");
  group("模拟传感器","传感器 模拟输出 ADC");
  for(const [id,name,label,alias] of [
    ["emg","肌电包络转接模块","肌电","EMG 义肢"],["gsr","皮肤电导调理板","电导","GSR"],["pulseao","模拟脉搏模块","脉搏信号","PPG 心率"],
    ["benda","弯曲度传感器调理板","弯曲度","Flex Sensor 手套"],["stretch","拉伸传感器转接板","拉伸量","柔性机器人"],["piezofilm","压电薄膜调理板","振动","敲击"],
    ["thinpressure","柔性薄膜压力板","压力","坐垫 FSR"],["rope","拉绳位移变送模块","位移","行程"],["windspeedao","风速电压输出板","风速","气象"],
    ["leafwet","叶面湿度模块","湿度","农田"],["soiltemp","土温模拟转接板","土温","温室"],["salinity","盐度检测调理板","盐度","水族 海水"],
    ["ammoniawater","氨氮变送转接板","氨氮","鱼塘 水质"],["hydrogen","溶解氢调理板","溶解氢","水质"],["co2ao","二氧化碳模拟转接板","CO₂","CO2 温室"],
    ["airpress","气路压力模拟板","气压","气动"],["diffpressure","压差传感器转接板","压差","过滤器 风管"],
    ["soundlevel","噪声强度电压板","音量","声级计"],["solarirr","太阳辐照度转接板","辐照度","光伏"],["fluxtube","管道流量电压板","流量","液体"],["fuel","浮子液位模拟转接板","液位","储水箱"]
  ])analog(id,name,label,alias,"VCC GND AO");
  card("weightao","称重模拟放大板","VCC GND AO E+ E- S+ S-","测力 电子秤 模拟量 ADC 传感器 称重电桥 LOAD",{
    signal:["重量","AO","","VCC","GND",3.3,""],interactive:true,
    note:"E+、E- 接电桥激励，S+、S- 接差分信号。仿真中由重量滑块控制 AO，暂未模拟电桥响应。"
  });
  group("开关与输入","传感器 事件 数字信号");
  for(const [id,name,label,alias] of [
    ["beam","红外对射接收模块","遮挡","计数 光电"],["gate","光栅开关转接板","遮挡","门帘"],
    ["capacitivelevel","非接触液位开关板","到位","水位 容器"],["proximity","电感接近信号板","检出","金属感应"],
    ["pressuresw","气压阈值开关板","超限","气泵"],["glass","玻璃振动开关板","振动","振动检测"],["soundclap","拍手识别开关板","拍手","声控"],
    ["gestureout","挥手开关模块","挥手","手势"],["filament","断料检测模块","有料","3D 打印"],["magnetpos","磁性气缸位置板","到位","气动"],
    ["sump","集水坑溢流检测板","溢流","防漏"],["carpark","停车位占用检测板","占用","停车场"],["wirelessbutton","无线门铃接收信号板","按下","呼叫"]
  ])binary(id,name,label,alias);
  batch("COM NO","pullsw~拉绳开关|footsw~踏垫压力开关|brakecontact~刹车触点开关|doorsw~门窗磁触点|keylock~钥匙开关|thermosw~常开温控开关|membrane~单键薄膜开关|weightlimit~过载干触点","无源触点 通断");
  card("slidespdt","SPDT 滑动开关","COM NO NC","拨动开关 两档");
  group("音频与信号","音乐 合成器 音响");
  card("vs1053","VS1053 音频解码模块",spi+" DCS DREQ RST L R AGND","MP3 MIDI");
  card("es8388","ES8388 音频编解码板",i2c+" MCLK BCLK LRCK DIN DOUT LIN RIN LOUT ROUT","I2S 麦克风");
  card("wm8960","WM8960 音频转接板",i2c+" MCLK BCLK LRCK DACDAT ADCDAT MIC L R","I2S 耳机");
  card("i2smic","SPH0645 数字麦克风","VCC GND SEL BCLK LRCLK DOUT","I2S 语音");
  card("midi","MIDI 光耦串口转接板","VCC GND TX RX IN+ IN- OUT+ OUT-","合成器 键盘");
  card("ad9851","AD9851 DDS 信号源","VCC GND W_CLK FQ_UD DATA RESET SIN SQ","函数发生器");
  card("clkgen","可调时钟发生器","VCC GND CLK","Clock Generator 脉冲");
  group("扩展与转换","IO ADC DAC I2C 接口");
  for(const [key,model,n] of [["mcp23008","MCP23008",8],["pca9536","PCA9536",4],["pca9698","PCA9698",40],["tca9534","TCA9534",8],["tca6416a","TCA6416A",16],["pcf8575","PCF8575",16]]){
    card(key,model+" "+n+" 路 IO 扩展板",[...i2c.split(" "),...seq("P",n)],"GPIO");
  }
  card("mcp23s08","MCP23S08 IO 扩展板",[...spi.split(" "),...seq("GP",8)],"SPI GPIO");
  batch(i2c+" A0 A1 A2 A3 A4 A5 A6 A7","ads7830~ADS7830 八路 ADC 板|ads7828~ADS7828 八路 ADC 板|ads7128~ADS7128 八路 ADC 板","模数转换");
  card("ads1219","ADS1219 四路 ADC 板",i2c+" A0 A1 A2 A3 DRDY","模数转换");
  card("ads1220","ADS1220 四路 ADC 板",spi+" A0 A1 A2 A3 DRDY","SPI 称重");
  card("mcp3421","MCP3421 差分 ADC 板",i2c+" IN+ IN-","模数转换");
  card("mcp3208","MCP3208 八路 ADC 板",spi+" A0 A1 A2 A3 A4 A5 A6 A7 VREF","SPI");
  card("mcp4728","MCP4728 四路 DAC 板",i2c+" OUTA OUTB OUTC OUTD LDAC","数模转换");
  card("ds3502","DS3502 数字电位器板",i2c+" RH RW RL","调阻");
  card("mcp4018","MCP4018 数字电位器板",i2c+" A W B","调阻");
  card("ds2482","DS2482-100 单总线桥接板",i2c+" DQ","1-Wire DS2482");
  card("pcf2129","PCF2129 实时时钟板",i2c+" INT CLKOUT","RTC");
  card("fdlogic","带异步复位的 D 触发器","VCC GND D CLK SET RESET Q /Q","Flip Flop DSR");
  card("mux21","二选一多路选择器","VCC GND A B SEL Y","MUX");
  for(const model of result.slice(firstExpansion)){
    model.expansion=true;
    model.note??="按模块常用接口绘制逻辑端子，暂支持接线规划。实物接线请核对具体板卡版本与电平。";
  }
  // A device is only interactive when it has an implementation in the workbench.
  const temp=["temp","温度 °C",24.5,-40,85,.1],rh=["rh","湿度 %",58,0,100,1];
  group("电源","电池 纽扣电池 3V");
  card("energizer2032","Energizer CR2032 · 3 V",["+ 正极","− 负极"],"锂电",{interactive:true,volts:3});
  const pressure=["pressure","气压 hPa",1013,300,1100,1];
  function assign(keys,io,note,params,props={}){
    for(const key of keys.split(" ")){
      const model=result.find(m=>m.key===key);
      if(!model)throw new Error("Unknown peripheral: "+key);
      Object.assign(model,{io,interactive:true,note,params,...props});
    }
  }
  assign("hm10 hc05 hc06 bt24 jdym at09 bt05 jdy08 jdy31 rn4871 bt12","bluetooth","蓝牙串口透传仿真。9600 8N1，TX、RX 交叉共地，连接后可用虚拟手机发送字节。");
  assign("hc12","radio","HC-12 同频道透传，SET 悬空或高，9600 8N1。",[["channel","频道",1,1,100,1]]);
  assign("zigbee","radio","Zigbee 串口模块同频道透传，假定已组网，9600 8N1。",[["channel","频道",15,11,26,1]]);
  assign("gps neo7 neo8 atgm lc76 f9p","gps","模拟定位与失锁，每秒输出 NMEA RMC / GGA。TX 接主控 RX，9600 8N1。",[
    ["fix","已定位",true],["lat","纬度",31.2304,-90,90,.0001],["lon","经度",121.4737,-180,180,.0001],
    ["sats","卫星数",9,4,32,1],["alt","海拔 m",12,-500,9000,1]]);
  assign("sg92 mg90 mg996 ds3218 fs90r sg5010 mg995 sg90s ds3225","servo","5 V 理想舵机，可接 ESP32 Servo 输出或 PCA9685。连续旋转型号显示相对速度。");
  assign("tm1637","digits","支持 TM1637Display 数字、冒号、亮度、清屏。");
  assign("sim7600 air780 a7670 ec200","modem","开发板串口 115200。可模拟 AT 指令、信号强度与注册状态，未连接运营商。",[["sim","已插入 SIM",true],["network","网络可用",true],["csq","信号强度",21,0,31,1]]);
  assign("max485 max3485 sp3485 ttl485","rs485","同画布半双工串口。A 对 A、B 对 B，收发两端波特率相同。手动版 DE 高发送，RE 低接收。");
  assign("mcp2515","can","MCP_CAN 标准帧，固定 VSPI 引脚。两节点共地，CANH、CANL 同名相连，波特率一致。");
  assign("pn532","nfc","I²C 0x24，模拟 ISO14443A 卡片到场和 4 字节测试 UID。",[["present","卡片在场",true],["tag","测试卡编号",1,1,255,1]],{address:36});
  assign("max7219","matrix","支持 LedControl 的 8×8 单块点阵，含亮度、行、列与单点控制。");
  assign("vl53l0x","i2c","I²C 地址 0x29。支持 Adafruit 和 Pololu 基础测距接口，XSHUT 拉低时关闭。距离为手动输入。",[["distance","目标距离 mm",420,30,2000,1]],{address:41});
  assign("bme280","i2c","Adafruit_BME280 温度、湿度、气压。",[temp,rh,pressure,["address","I²C 地址",118,118,119,1]]);
  assign("bmp280","i2c","Adafruit_BMP280 温度、气压。",[temp,pressure,["address","I²C 地址",118,118,119,1]]);
  assign("bh1750","i2c","BH1750 光照度，默认地址 0x23。",[["lux","照度 lx",320,0,54612,1]],{address:35});
  assign("sht30 sht31 sht35","i2c","Adafruit_SHT31 温湿度。",[temp,rh,["address","I²C 地址",68,68,69,1]]);
  assign("aht10 aht20","i2c","AHTxx 温湿度，地址 0x38。",[temp,rh],{address:56});
  assign("dht22 am2301","dht","支持 DHT 读取温度和湿度。",[temp,rh]);
  assign("float limit toggle foot push rocker tiltball reedsw pullsw footsw brakecontact doorsw keylock thermosw membrane weightlimit slidespdt","switch","点击切换触点通断。", [["closed","开关闭合",false]]);
  assign("relay1 relay2 relay4 relay8","relay","5 V 供电，高电平触发。断电时 COM 与 NC 导通，吸合时 COM 与 NO 导通。");
  assign("n20 motor130 motor775 vibrator pump peristaltic airpump linear fan2 valve magnet solenoid heater tec mist growlight exhaust diaphragm lockcoil peltfan dosing dcclutch vacuum ledlamp","load","按电源通断指示负载状态，未计算额定电流或机械参数。");
  assign("greenled blueled yellowled uvled orangeled amberled pinkled iceled","led","配合串联电阻，指示电源或 GPIO 电平和 PWM 占空比。");
  for(const m of result){
    if(["ph4502","tds","turbidity","ecprobe","dissolved","orp","windvane"].includes(m.key)){
      Object.assign(m,{interactive:true,signal:["相对量","AO","","VCC","GND",3.3],note:"模拟输出 0–3.3 V，按相对量演示，未做实物标定。"});
    }
    if(m.key==="mq2")m.params=[["threshold","DO 阈值 %",50,0,100,1]];
  }
  // Preserve contact IDs and array order so existing diagrams and program pins survive new photos.
  for(const model of result){
    const layout=layouts[model.key];
    if(!layout)continue;
    const {points,ratio,width,face,light,pivot}=layout;
    if(!model.card||Object.keys(points).length!==model.contacts.length)throw Error("Check contact count: "+model.key);
    const contacts=model.contacts.map(([pin])=>{
      const point=points[pin];
      if(!point)throw Error("Unmapped contact: "+model.key+" "+pin);
      const [x,y,side]=point;
      return [pin,x,y,layout.collection==="peripheral482"&&layout.numbered!==false?Object.keys(points).indexOf(pin)+1:null,side];
    });
    Object.assign(model,{card:false,width,ratio,generated:true,photoSet:"fronts",collection:layout.collection,layout:"mapped",contacts,face,light,pivot});
  }
  return result;
}

