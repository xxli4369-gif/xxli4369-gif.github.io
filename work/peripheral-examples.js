  const demoLinks={
    esp:["无线调光","example=wifi"],hm10:["蓝牙舵机","example=ble"],hc12:["无线串口","example=hc12"],zigbee:["双节点透传","example=zigbee"],
    sim7600:["4G 状态","example=sim7600"],pn532:["NFC 读卡","example=pn532"],mcp2515:["CAN 总线","example=mcp2515"],
    max3485:["RS485 总线","example=rs485"],
    vl53l0x:["测距曲线","example=ranging"],nema17:["步进电机","example=stepper"],water:["水位显示","in=water&out=oled"],soil:["湿度显示","in=soil&out=oled"],
    gps:["定位显示","example=gps"],lora:["无线收发","example=lora"],pca9685:["双舵机","example=pca9685"],
    mq2:["烟雾指示","example=mq2"],ky040:["旋转计数","example=ky040"],
    tm1637:["数码管","example=tm1637"],max7219:["点阵","example=max7219"],bme280:["环境采集","example=bme280"],
    relay1:["继电器水泵","example=relay"],pump:["继电器水泵","example=relay"]
  };
  function ioExample(example,name,note,devices,wires,headers,setup,body){
    const source=[...headers,"","void setup() {","  Serial.begin(115200);",...setup.map(s=>"  "+s),"}","","void loop() {",
      ...body.map(s=>"  "+s),"}",""].join("\n");
    return {example,name,note,devices,wires,source,brand:"ESP32 · "+name};
  }
  const espWires=(slot,list)=>list.map(([a,b])=>["esp",a,slot,b]);
  const displayWires=espWires("oled",[["D21","SDA"],["D22","SCL"],["3V3","VCC"],["GND-R","GND"]]);
  const displayHeaders=["#include <Wire.h>","#include <Adafruit_GFX.h>","#include <Adafruit_SSD1306.h>","Adafruit_SSD1306 screen(128, 64, &Wire, -1);"];
  const displayInit=["Wire.begin(21, 22);","screen.begin(SSD1306_SWITCHCAPVCC, 0x3C);","screen.setTextColor(SSD1306_WHITE);","screen.setTextSize(1);"];
  const displayReset=["screen.clearDisplay();","screen.setCursor(0, 0);"];
  function wirelessPair(key,title){
    return ioExample(key,title+" 双节点","两块模块的频道必须相同。试着修改任一频道，观察串口是否收到消息。",
      [["esp",294,27],[key,-42,92,"tx"],[key,670,92,"rx"]],
      [...espWires("tx",[["D27","RX"],["3V3","VCC"],["GND-L","GND"]]),...espWires("rx",[["RX2","TX"],["3V3","VCC"],["GND-R","GND"]])],
      ["int packet = 0;"],["Serial1.begin(9600, SERIAL_8N1, 26, 27);","Serial2.begin(9600, SERIAL_8N1, 16, 17);"],
      ['Serial1.println("'+title+' #" + String(packet));',"packet = packet + 1;","delay(200);","if (Serial2.available()) {",
       "  Serial.println(Serial2.readString());","} else {",'  Serial.println("No packet");',"}","delay(800);"]);
  }
  // Emit ordinary Adafruit GFX calls so the on-screen image also works on the board.
  function faceCommands(display,expression,cy=31){
    const lines=[],draw=(method,...args)=>lines.push(display+"."+method+"("+args.join(", ")+", SSD1306_WHITE);");
    draw("drawCircle",64,cy,25);
    draw("drawCircle",64,cy,24);
    for(const x of [55,73])draw("fillRoundRect",x-2,cy-9,5,8,2);
    const mouth=[[-13,4],[-10,8],[-6,11],[0,12],[6,11],[10,8],[13,4]];
    const y=v=>cy+(expression==="哭脸"?16-v:expression==="平静脸"?8:v);
    for(let i=1;i<mouth.length;i++){
      const [a,b]=mouth[i-1],[x,v]=mouth[i];
      for(const off of [0,1])draw("drawLine",64+a,y(b)+off,64+x,y(v)+off);
    }
    return lines;
  }
  function oledFaceExample(sda=21,scl=22,expression="笑脸"){
    return ioExample("smile","OLED "+expression,"点击「烧录并运行」，观察 OLED 屏上的表情。修改绘图坐标后可重新烧录。",
      [["esp",0,0],["oled",462,147]],
      espWires("oled",[[getGpio(sda),"SDA"],[getGpio(scl),"SCL"],["3V3","VCC"],["GND-R","GND"]]),
      displayHeaders,["Wire.begin("+sda+", "+scl+");",...displayInit.slice(1),"screen.clearDisplay();",
        ...faceCommands("screen",expression),"screen.display();"],["delay(100);"]);
  }
  const peripheralExamples={
    smile:()=>oledFaceExample(),
    dyno:()=>ioExample("dyno","电机与齿轮试验台","转动旋钮改变电机转速。可在自由场景试验负载与堵转。",
      [["esp",225,68],["pot10k",-110,50],["drv8833",575,90],["aa4",567,405],["tt",844,42],["resistor220",871,425]],
      [...espWires("pot10k",[["3V3","VCC"],["GND-L","GND"],["D34","SIG"]]),...espWires("drv8833",[["D25","AIN1"],["GND-R","AIN2"],["GND-R","GND"]]),
      ["aa4","+ 正极","drv8833","VM"],["aa4","− 负极","drv8833","GND"],["drv8833","AOUT1","tt","M1 红线"],["drv8833","AOUT2","tt","M2 黑线"],
      ["aa4","+ 正极","resistor220","端子 1"],["aa4","− 负极","resistor220","端子 2"]],[],["pinMode(25, OUTPUT);"],
      ["int pwm = analogRead(34) / 16;","analogWrite(25, pwm);","Serial.println(pwm);","delay(30);"]),
    balance:()=>ioExample("balance","双轴平衡载物台","运行后，底座沿导轨移动，双舵机根据台面坐标调节倾角。",
      [["esp",225,68],["plate-xy",-140,63],["servo",620,10,"a"],["servo",620,238,"b"],["drv8833",-110,380],["usb5v",669,481],["tt",0,610]],
      [...espWires("plate-xy",[["3V3","3V3"],["GND-L","GND"],["D34","X"],["D35","Z"],["D27","HIT"]]),
       ...["a","b"].flatMap((s,i)=>[["esp",i?"D19":"D18",s,"PWM 橙线"],["usb5v","5V",s,"VCC 红线"],["usb5v","GND",s,"GND 棕线"]]),
       ...espWires("drv8833",[["D25","AIN1"],["GND-R","AIN2"],["GND-R","GND"]]),["usb5v","GND","drv8833","GND"],["usb5v","5V","drv8833","VM"],
       ["drv8833","AOUT1","tt","M1 红线"],["drv8833","AOUT2","tt","M2 黑线"]],
      ["#include <ESP32Servo.h>","Servo sx;","Servo sz;","int px = 0, pz = 0;"],
      ["sx.attach(18);","sz.attach(19);","pinMode(25, OUTPUT);","pinMode(27, INPUT);"],
      ["int t = millis();","analogWrite(25, t >= 800 && t < 3800 ? 220 : 0);","int ok = digitalRead(27);",
       "int x = ok ? analogRead(34) - 2048 : 0;","int z = ok ? analogRead(35) - 2048 : 0;",
       "if (t == 0) {","  px = x;","  pz = z;","}","sx.write(constrain(90 + x / 9 + (x - px) * 2, 0, 180));","sz.write(constrain(90 + z / 11 + (z - pz) * 3 / 2, 0, 180));",
       "px = x;","pz = z;","delay(25);"]),
    room:()=>{
      const spec=combineCircuits([
        {input:"pir",output:"white-led",condition:"follow",threshold:0},
        {input:"dht11",output:"tt",condition:"above",threshold:27},
        {input:"dht11",output:"oled",condition:"follow",threshold:0},
        {input:"pir",output:"servo",condition:"follow",threshold:0}
      ]);
      const source=spec.source.replace("map(value4, 0, 1, 0, 180)","map(value4, 0, 1, 0, 90)")
        .replace("delay(50);","delay(2000);").replace('"Value"','"Room / C"');
      return {...spec,rules:undefined,source,name:"智能工作间",example:"room",
        note:"进入自由场景运行，拖动人物靠近门，观察灯和舵机。气温达到 27 °C 时风扇启动，约每 2 秒更新一次。"};
    },
    quad:()=>ioExample("quad","四旋翼 · 虚拟试飞","打开演示空间，通过三个旋钮改变升力、前后和左右输入。",
      [["esp",250,80],["quad-demo",622,178],["lipo3",645,426],["pot10k",-112,-26,"lift"],["pot10k",-112,244,"pitch"],["pot10k",-112,512,"roll"]],
      [["lipo3","+ 正极","quad-demo","VBAT"],["lipo3","− 负极","quad-demo","GND"],...espWires("quad-demo",[["3V3","3V3"],["GND-R","GND"],["D25","FL"],["D26","FR"],["D27","RL"],["D14","RR"]]),
       ...["lift","pitch","roll"].flatMap((slot,i)=>espWires(slot,[["3V3","VCC"],["GND-L","GND"],[["D34","D35","D32"][i],"SIG"]]))],
      ["// 仅用于工作台的四路虚拟负载，不能控制真实飞行器。"],[],
      ["int power = map(analogRead(34), 0, 4095, 0, 255);","int pitch = map(analogRead(35), 0, 4095, -40, 40);","int roll = map(analogRead(32), 0, 4095, -40, 40);",
       "analogWrite(25, constrain(power - pitch + roll, 0, 255));","analogWrite(26, constrain(power - pitch - roll, 0, 255));",
       "analogWrite(27, constrain(power + pitch + roll, 0, 255));","analogWrite(14, constrain(power + pitch - roll, 0, 255));",
       "Serial.println(power);","delay(40);"]),
    hc12:()=>wirelessPair("hc12","HC-12"),zigbee:()=>wirelessPair("zigbee","Zigbee"),
    wifi:()=>ioExample("wifi","Wi-Fi 调光灯","运行后连接虚拟热点，拖动亮度条。可在「连接与遥控」中授权同一局域网的手机控制。",
      [["esp",42,0],["resistor220",465,62],["redled",542,223]],
      [["esp","D18","resistor220","端子 1"],["resistor220","端子 2","redled","A 阳极"],["esp","GND-R","redled","K 阴极"]],
      ["#include <WiFi.h>","#include <WiFiUdp.h>","WiFiUDP udp;"],
      ['WiFi.softAP("Studio-Light");',"udp.begin(4210);","pinMode(18, OUTPUT);","analogWrite(18, 0);",'Serial.println("Wi-Fi ready");'],
      ["if (udp.parsePacket()) {","  int light = udp.read();","  analogWrite(18, light);","  Serial.println(light);","}","delay(30);"]),
    ble:()=>ioExample("ble","蓝牙舵机","运行后连接虚拟 HM-10，发送一个字节设定角度。舵机动作后，串口回传目标角度。",
      [["esp",176,0],["hm10",-120,75],["servo",591,60],["usb5v",602,300]],
      [...espWires("hm10",[["3V3","VCC"],["GND-L","GND"],["TX2","RX"],["RX2","TX"]]),
       ...espWires("servo",[["D18","PWM 橙线"]]),["esp","GND-R","usb5v","GND"],["usb5v","5V","servo","VCC 红线"],["usb5v","GND","servo","GND 棕线"]],
      ["#include <ESP32Servo.h>","Servo arm;"],["Serial2.begin(9600, SERIAL_8N1, 16, 17);","arm.attach(18);","arm.write(0);",'Serial.println("HM-10 ready");'],
      ["if (Serial2.available()) {","  int angle = Serial2.read();","  if (angle <= 180) {","    arm.write(angle);","    Serial2.println(angle);","    Serial.println(angle);","  }","}","delay(30);"]),
    sim7600:()=>ioExample("sim7600","4G 模拟注册","打开右侧模拟 SIM 和网络开关，观察 AT 应答。仅模拟串口，不访问真实网络。",
      [["esp",0,0],["sim7600",452,109],["dc5",453,354]],
      [...espWires("sim7600",[["TX2","RX"],["RX2","TX"],["GND-R","GND"]]),["dc5","+ 正极","sim7600","VCC"],["dc5","− 负极","sim7600","GND"]],
      ["// 已上电的开发板模拟，支持 AT、AT+CSQ、AT+CEREG?、AT+CPIN?"],["Serial2.begin(115200, SERIAL_8N1, 16, 17);"],
      ['Serial2.println("AT+CEREG?");',"delay(100);","if (Serial2.available()) {","  Serial.println(Serial2.readString());","}","delay(900);"]),
    pn532:()=>ioExample("pn532","NFC 卡片识别","模拟测试卡进出感应区，观察 UID 的四个字节。",
      [["esp",0,0],["pn532",489,101]],
      espWires("pn532",[["D22","SCL"],["D21","SDA"],["D4","IRQ"],["D5","RST"],["GND-R","GND"],["3V3","VCC"]]),
      ["#include <Wire.h>","#include <Adafruit_PN532.h>","Adafruit_PN532 nfc(4, 5);","uint8_t uid[7];","uint8_t size = 0;"],
      ["Wire.begin(21, 22);","nfc.begin();","nfc.SAMConfig();"],
      ["if (nfc.readPassiveTargetID(PN532_MIFARE_ISO14443A, uid, &size, 100)) {",
        '  Serial.print("Card #");',"  Serial.println(uid[3]);","} else {",'  Serial.println("No card");',"}","delay(180);"]),
    rs485:()=>ioExample("rs485","RS485 双端通信","MAX3485 模块以 9600 波特率传输，A/B 同名相连。",
      [["esp",0,100],["max3485",440,0,"sender"],["max3485",440,371,"receiver"]],
      [...espWires("sender",[["D23","DI"],["3V3","DE"],["3V3","RE"],["3V3","VCC"],["GND-R","GND"]]),
       ...espWires("receiver",[["RX2","RO"],["GND-R","DE"],["GND-R","RE"],["3V3","VCC"],["GND-R","GND"]]),
       ["sender","A","receiver","A"],["sender","B","receiver","B"]],
      ["int n = 0;"],["Serial1.begin(9600, SERIAL_8N1, 26, 23);","Serial2.begin(9600, SERIAL_8N1, 16, 17);"],
      ['Serial1.println("RS485 #" + String(n));',"n = n + 1;","delay(100);","if (Serial2.available()) {",
       "  Serial.println(Serial2.readStringUntil('\\n'));","} else {",'  Serial.println("No data");',"}","delay(700);"]),
    mcp2515:()=>ioExample("mcp2515","CAN 双节点收发","两个控制器共用 VSPI，通过独立片选区分，使用 500 kbps 标准数据帧。",
      [["esp",0,76],["mcp2515",483,0,"tx"],["mcp2515",483,352,"rx"]],
      [...["tx","rx"].flatMap((slot,i)=>espWires(slot,[["D18","SCK"],["D23","MOSI"],["D19","MISO"],[i?"D4":"D5","CS"],["3V3","VCC"],["GND-R","GND"]])),
       ["tx","CANH","rx","CANH"],["tx","CANL","rx","CANL"]],
      ["#include <SPI.h>","#include <mcp_can.h>","MCP_CAN tx(5);","MCP_CAN rx(4);","uint8_t data[2] = {0, 42};","uint8_t buf[8];","uint8_t len;","unsigned long id;"],
      ["SPI.begin();","tx.begin(MCP_ANY, CAN_500KBPS, MCP_8MHZ);","rx.begin(MCP_ANY, CAN_500KBPS, MCP_8MHZ);","tx.setMode(MCP_NORMAL);","rx.setMode(MCP_NORMAL);"],
      ["tx.sendMsgBuf(0x123, 0, 2, data);","delay(50);","if (rx.checkReceive() == CAN_MSGAVAIL) {","  rx.readMsgBuf(&id, &len, buf);",
        '  Serial.print("ID ");',"  Serial.print(id);",'  Serial.print(" / Data ");',"  Serial.println(buf[0]);","} else {",'  Serial.println("No frame");',"}","data[0] = data[0] + 1;","delay(700);"]),
    stepper:stepperCircuit,
    ranging:()=>{
      const preset=stepperCircuit();
      return {...preset,example:"ranging",name:"测距曲线与步进电机",brand:"ESP32 · VL53L0X · OLED · A4988",
        note:"烧录运行后，在器件参数中更改目标距离。小于 200 mm 时停止发送步进脉冲。仿真距离为手动输入，不用于实物安全保护。",
        devices:[...preset.devices.map(([k,x,y])=>[k,x+328,y]),["oled",0,0],["vl53l0x",0,330]],
        wires:[...preset.wires,...displayWires,...espWires("vl53l0x",[["3V3","VCC"],["GND-L","GND"],["D21","SDA"],["D22","SCL"]])],
        source:`#include <Wire.h>
#include <Adafruit_VL53L0X.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>

#define SCREEN_WIDTH 128
#define SCREEN_HEIGHT 64
#define OLED_RESET -1
#define HISTORY_SIZE 128
const int STEP_PIN = 18;
const int DIR_PIN = 19;
Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, OLED_RESET);
Adafruit_VL53L0X sensor;
int historyMM[HISTORY_SIZE] = {0};
int head = 0;
void setup() {
  pinMode(STEP_PIN, OUTPUT);
  pinMode(DIR_PIN, OUTPUT);
  digitalWrite(STEP_PIN, LOW);
  digitalWrite(DIR_PIN, HIGH);
  Serial.begin(115200);
  Wire.begin(21, 22);
  if (!sensor.begin() || !display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {
    Serial.println("Check I2C");
    while (true) delay(500);
  }
  display.setTextSize(1);
  display.setTextColor(SSD1306_WHITE);
}
void loop() {
  VL53L0X_RangingMeasurementData_t measure;
  sensor.rangingTest(&measure, false);
  if (measure.RangeStatus != 0) {
    Serial.println("Invalid range");
    delay(100);
    return;
  }
  int mm = measure.RangeMilliMeter;
  Serial.println(mm);
  historyMM[head] = mm;
  head = (head + 1) % HISTORY_SIZE;
  drawDistance(mm);
  if (mm >= 200) {
    digitalWrite(STEP_PIN, HIGH);
    delayMicroseconds(10);
    digitalWrite(STEP_PIN, LOW);
  }
  delay(100);
}
void drawDistance(int distance) {
  display.clearDisplay();
  int lastY = 55;
  for (int x = 0; x < HISTORY_SIZE; x++) {
    int sample = historyMM[(head + x) % HISTORY_SIZE];
    int y = map(constrain(sample, 0, 2000), 0, 2000, 55, 0);
    if (x > 0) display.drawLine(x - 1, lastY, x, y, SSD1306_WHITE);
    lastY = y;
  }
  display.setCursor(0, 56);
  display.print(distance);
  display.print(" mm");
  display.display();
}`};
    },
    gps:()=>ioExample("gps","GPS 定位显示","运行后调整右侧模拟坐标，取消「已定位」可测试失锁。",
      [["esp",22,50],["gps",512,9],["oled",512,306]],
      [...espWires("gps",[["RX2","TX"],["TX2","RX"],["GND-R","GND"],["3V3","VCC"]]),...displayWires],
      ["#include <TinyGPSPlus.h>",...displayHeaders,"TinyGPSPlus gps;","long lastFix = -5000;"],
      ["// 模块 TX → GPIO16，RX → GPIO17","Serial2.begin(9600, SERIAL_8N1, 16, 17);",...displayInit],
      ["while (Serial2.available() > 0) {","  if (gps.encode(Serial2.read())) {","    lastFix = millis();","  }","}",...displayReset,
        "if (millis() - lastFix > 2500) {",'  screen.println("No GPS data");','  Serial.println("No GPS data");',"} else {",
        "  if (gps.location.isValid()) {",'    screen.println("GPS FIX");',"    screen.println(gps.location.lat(), 5);","    screen.println(gps.location.lng(), 5);",
        "    Serial.print(gps.location.lat(), 5);",'    Serial.print(", ");',"    Serial.println(gps.location.lng(), 5);",
        "  } else {",'    screen.println("No fix");','    Serial.println("No fix");',"  }","}","screen.display();","delay(200);"]),
    lora:()=>ioExample("lora","LoRa 无线收发","同一块 ESP32 分别连接两块 E32。两块模块设为同一频道后收发数据。",
      [["esp",286,31],["lora",0,95,"tx"],["lora",653,95,"rx"]],
      [...espWires("tx",[["D27","RXD"],["GND-L","M0"],["GND-L","M1"],["GND-L","GND"],["VIN","VCC"]]),
       ...espWires("rx",[["RX2","TXD"],["GND-R","M0"],["GND-R","M1"],["GND-R","GND"],["3V3","VCC"]])],
      ["int packet = 0;"],["// UART1 发送，UART2 接收","Serial1.begin(9600, SERIAL_8N1, 26, 27);","Serial2.begin(9600, SERIAL_8N1, 16, 17);"],
      ['Serial1.println("Hello LoRa #" + String(packet));',"packet = packet + 1;","delay(200);","if (Serial2.available()) {",
        "  String message = Serial2.readStringUntil('\\n');","  Serial.println(message);","} else {",'  Serial.println("No packet");',"}","delay(800);"]),
    pca9685:()=>ioExample("pca9685","双舵机联动","拖动旋钮，两个舵机会反向转动。PWM0 和 PWM8 使用 50 Hz。",
      [["esp",155,0],["pot10k",-36,75],["pca9685",503,85],["usb5v",786,-88],["servo",374,465,"a"],["servo",645,465,"b"]],
      [...espWires("pot10k",[["D34","SIG"],["3V3","VCC"],["GND-L","GND"]]),
       ...espWires("pca9685",[["D22","SCL-L"],["D21","SDA-L"],["3V3","VCC-L"],["GND-R","GND-L"]]),
       ["usb5v","5V","pca9685","V+-P"],["usb5v","GND","pca9685","GND-P"],
       ...[["a",0],["b",8]].flatMap(([slot,ch])=>[["pca9685","PWM"+ch,slot,"PWM 橙线"],["pca9685","V+-"+ch,slot,"VCC 红线"],["pca9685","GND-"+ch,slot,"GND 棕线"]])],
      ["#include <Wire.h>","#include <Adafruit_PWMServoDriver.h>","Adafruit_PWMServoDriver pwm(0x40);"],
      ["Wire.begin(21, 22);","pwm.begin();","pwm.setPWMFreq(50);"],
      ["int us = map(analogRead(34), 0, 4095, 500, 2500);","pwm.writeMicroseconds(0, us);","pwm.writeMicroseconds(8, 3000 - us);",
        'Serial.print("PWM0 / PWM8 (us)  ");',"Serial.print(us);",'Serial.print(" / ");',"Serial.println(3000 - us);","delay(50);"]),
    mq2:()=>ioExample("mq2","烟雾阈值指示","滑块表示相对浓度。仿真采用归一化电平，实物 5 V 输出须先降至安全电平。",
      [["esp",232,0],["mq2",-35,39],["resistor220",597,59],["redled",669,204]],
      [...espWires("mq2",[["VIN","VCC"],["GND-L","GND"],["D34","AO"],["D27","DO"]]),
       ["esp","D18","resistor220","端子 1"],["resistor220","端子 2","redled","A 阳极"],["esp","GND-R","redled","K 阴极"]],
      ["// 相对量演示，真实 5 V 信号须做电平转换"],["pinMode(27, INPUT);","pinMode(18, OUTPUT);"],
      ["int smoke = analogRead(34);","int alarm = digitalRead(27);","digitalWrite(18, alarm);",'Serial.print("ADC = ");',"Serial.println(smoke);","delay(50);"]),
    ky040:()=>ioExample("ky040","旋钮计数器","点右侧箭头改变编码器相位，每 4 相计一格，按下 SW 清零。",
      [["esp",241,0],["ky040",-30,71],["oled",621,89]],
      [...espWires("ky040",[["D26","CLK"],["D27","DT"],["D25","SW"],["GND-L","GND"],["3V3","+"]]),...displayWires],
      [...displayHeaders,"int position = 0;","int previous = 0;"],
      ["pinMode(26, INPUT);","pinMode(27, INPUT);","pinMode(25, INPUT_PULLUP);",...displayInit],
      ["int clk = digitalRead(26);","int dt = digitalRead(27);","if (clk && !previous) {","  position = position + (dt ? 1 : -1);","}",
        "previous = clk;","if (!digitalRead(25)) position = 0;",...displayReset,'screen.println("COUNT");',"screen.println(position);","screen.display();","Serial.println(position);","delay(20);"]),
    tm1637:()=>ioExample("tm1637","旋钮数码管","拖动旋钮，在数码管查看 ADC 读数。",
      [["esp",220,0],["pot10k",0,32],["tm1637",573,117]],
      [...espWires("pot10k",[["3V3","VCC"],["GND-L","GND"],["D34","SIG"]]),...espWires("tm1637",[["D18","CLK"],["D19","DIO"],["3V3","VCC"],["GND-R","GND"]])],
      ["#include <TM1637Display.h>","TM1637Display digits(18, 19);"],["digits.setBrightness(6);"],
      ["int value = analogRead(34);","digits.showNumberDec(value, true);","Serial.println(value);","delay(70);"]),
    max7219:()=>ioExample("max7219","点阵光标","单点逐行移动。可修改行列及延时。",
      [["esp",75,0],["max7219",500,144],["usb5v",336,449]],
      [...espWires("max7219",[["D23","DIN"],["D18","CLK"],["D5","CS"],["GND-R","GND"]]),
       ["usb5v","5V","max7219","VCC"],["usb5v","GND","max7219","GND"]],
      ["#include <LedControl.h>","LedControl matrix(23, 18, 5, 1);","int i = 0;"],["matrix.shutdown(0, false);","matrix.setIntensity(0, 9);"],
      ["matrix.clearDisplay(0);","matrix.setLed(0, i / 8, i % 8, true);","Serial.println(i);","i = (i + 1) % 64;","delay(180);"]),
    bme280:()=>ioExample("bme280","环境数据采集","调节温湿度、气压，在 OLED 查看读数。",
      [["esp",0,25],["bme280",518,57],["oled",551,296]],
      [...espWires("bme280",[["3V3","VCC"],["GND-R","GND"],["D22","SCL"],["D21","SDA"]]),...displayWires],
      [...displayHeaders,"#include <Adafruit_BME280.h>","Adafruit_BME280 bme;"],
      [...displayInit,"bme.begin(0x76);"],[...displayReset,"screen.print(bme.readTemperature(), 1);",'screen.println(" C");',
        "screen.print(bme.readHumidity(), 0);",'screen.println(" %");',"screen.print(bme.readPressure() / 100);",'screen.println(" hPa");',
        "screen.display();","Serial.println(bme.readTemperature(), 1);","delay(250);"]),
    relay:()=>ioExample("relay","水位控制水泵","水位低于一半时吸合继电器，水泵通电。",
      [["esp",218,0],["water",-67,77],["relay1",608,123],["pump",988,103],["dc5",807,355]],
      [...espWires("water",[["3V3","+"],["GND-L","-"],["D34","S"]]),...espWires("relay1",[["D18","IN1"],["GND-R","GND"]]),
       ["dc5","+ 正极","relay1","VCC"],["dc5","− 负极","relay1","GND"],["dc5","+ 正极","relay1","COM1"],["relay1","NO1","pump","M+"],["dc5","− 负极","pump","M-"]],
      [],["pinMode(18, OUTPUT);"],["int level = analogRead(34);","digitalWrite(18, level < 2048);","Serial.println(level);","delay(80);"])
  };


  // Passive load tests can run in the circuit solver without a controller or a sketch.
  for(const [key,{meter}] of Object.entries(globalThis.deviceSpecs||{})){
    if(!meter)continue;
    const pin=key==="ina219"?"IN":meter.pins;
    if(meter.channels){
      demoLinks[key]=["三路测流","example="+key+"&stage=world"];
      peripheralExamples[key]=()=>({example:key,name:"INA3221 三路测流",brand:"5 V · 三路负载",source:"",
        note:"三个通道各自串联一个电阻，查看每路电流和功率。默认分流电阻为 R100。",
        devices:[["usb5v",25,140],[key,358,135],...meter.channels.map((pin,i)=>[i===1?"resistor10k":"resistor220",836,i*205,pin])],
        wires:[["usb5v","5V",key,"VCC"],["usb5v","GND",key,"GND"],...meter.channels.flatMap(pin=>[
          ["usb5v","5V",key,pin+"+"],[key,pin+"-",pin,"端子 1"],[pin,"端子 2","usb5v","GND"]])]});
      continue;
    }
    demoLinks[key]=["串联测流","example="+key+"&stage=world"];
    peripheralExamples[key]=()=>({
      example:key,name:key.toUpperCase()+" 串联测流",brand:"5 V · 220 Ω",source:"",
      note:meter.hall?"启动后观察电流与 OUT 电压。交换 IP+ 和 IP−，比较读数。":"打开自由场景并运行，查看电流、负载电压和功率。交换两个测量端，观察电流方向。",
      devices:[["usb5v",30,55],[key,382,52],["resistor220",796,88]],
      wires:[["usb5v","5V",key,"VCC"],["usb5v","GND",key,"GND"],["usb5v","5V",key,pin+"+"],
        [key,pin+"-","resistor220","端子 1"],["resistor220","端子 2","usb5v","GND"]]
    });
  }

  for(const key of ["lm35","tmp36","mcp9700"]){
    const supply=key==="lm35"?"VIN":"3V3";
    demoLinks[key]=["模拟测温","example="+key+"&stage=world"];
    peripheralExamples[key]=()=>ioExample(key,key.toUpperCase()+" 模拟测温",
      "OUT 接 GPIO34。工作台默认 24 °C，可在自由场景的「场地与环境」中改变气温。串口输出为理想 12 位 ADC 原始值。",
      [["esp",60,36],[key,594,87]],espWires(key,[[supply,"VCC"],["GND-R","GND"],["D34","OUT"]]),
      [],[],["int raw = analogRead(34);","Serial.println(raw);","delay(200);"]);
  }

  for(const key of ["hc00","hc02","hc04","hc08","hc14","hc32","hc86","1n4001","ss34","ld1117","ao3400","2n3904"]){
    const chip=globalThis.deviceSpecs?.[key];
    if(!chip)continue;
    const gate=chip.logic,dc=chip.electronic,load=gate?"resistor10k":"resistor220";
    const title=gate?"逻辑门测试":chip.diode?"正向压降":dc.type==="linear"?"稳压测试":"开关测试";
    const devices=[["usb5v",10,70],[key,364,50],[load,728,103]];
    const wires=[[load,"端子 2","usb5v","GND"]];
    const feed=(pin,v="5V")=>wires.push(["usb5v",v,key,pin]);
    const out=pin=>wires.push([key,pin,load,"端子 1"]);
    let note;
    if(gate){
      feed("VCC");feed("GND","GND");out("1Y");
      const unary=["hc04","hc14"].includes(key);
      for(let i=1;i<=(unary?6:4);i++){
        feed(i+"A",i===1?"5V":"GND");
        if(!unary)feed(i+"B","GND");
      }
      note="第 1 路输出接 10 kΩ 负载。把 1A 的供电端改接 GND，比较输出电压。";
    }else if(chip.diode){
      feed("A");out("K");
      note="色环端为阴极 K。交换二极管两端，观察负载电流。";
    }else if(dc.type==="linear"){
      feed("IN");feed("GND","GND");out("OUT");
      note="在 220 Ω 负载下查看 3.3 V 输出与热损耗。实物应按手册接入输入、输出电容。";
    }else{
      wires[0]=[load,"端子 2","usb5v","5V"];
      if(dc.type==="mos"){feed("S","GND");feed("G");out("D");}
      else{
        feed("E","GND");out("C");devices.push(["resistor220",54,350,"base"]);
        wires.push(["usb5v","5V","base","端子 1"],["base","端子 2",key,"B"]);
      }
      note="将控制端改接 GND，比较负载电流。三极管基极需要串联电阻。";
    }
    demoLinks[key]=[title,"example="+key+"&stage=world"];
    peripheralExamples[key]=()=>({example:key,name:key.toUpperCase()+" "+title,brand:"5 V · 直流",source:"",note,devices,wires});
  }


  demoLinks.bpw34=["反向光电流","example=bpw34&stage=world"];
  peripheralExamples.bpw34=()=>({
    example:"bpw34",name:"BPW34 光照检测",brand:"5 V · 10 kΩ",source:"",
    note:"K 接正电源，A 经 10 kΩ 接地。在场地与环境中改变光照，比较反向光电流和电阻电压。",
    devices:[["usb5v",30,55],["bpw34",380,55],["resistor10k",740,75]],
    wires:[["usb5v","5V","bpw34","K"],["bpw34","A","resistor10k","端子 1"],["resistor10k","端子 2","usb5v","GND"]]
  });

