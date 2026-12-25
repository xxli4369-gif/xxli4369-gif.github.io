import {chromium} from 'playwright-core';
import assert from "node:assert/strict";
import {createPeripherals} from "../peripheral-catalog.mjs";
const all=createPeripherals(),io=kind=>all.filter(m=>m.io===kind).map(m=>m.key);
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const p=await b.newPage({viewport:{width:1340,height:840}}),errors=[];
p.on("pageerror",e=>errors.push(e.message));
const url=process.env.TEST_BASE||"http://127.0.0.1:8765",q=s=>p.locator(s),txt=s=>q(s).textContent();
p.setDefaultTimeout(3500);
let count=0;
async function load(keys,edges,code){
  const data={version:1,name:"测试",type:"create",drafts:[["part-1:arduino",code]],preferences:[],custom:[],target:"part-1",ide:"arduino",values:{},
    parts:["esp",...keys].map((key,i)=>({key,id:"part-"+(i+1),x:i*330,y:0})),
    wires:edges.map(([id,x,id2,y])=>["part-"+id+":"+x,"part-"+id2+":"+y])};
  await p.goto(url+"/create");
  await q("[data-load]").setInputFiles({name:"test.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
  await p.waitForURL("**/create?project=*");
  assert.equal(await q("[data-sketch]").inputValue(),code);
  await q("[data-start]").click();
  assert.equal(await q("#studio-workbench").getAttribute("data-running"),"true",keys+" "+await txt("[data-log]"));
  count++;
}
const lines=(...pairs)=>pairs.map(([a,b])=>[1,a,2,b]);
const sketch=body=>"void setup(){"+body+"}void loop(){delay(50);}";
const power=lines(["3V3","VCC"],["GND-R","GND"]);
const feedback=(id=2)=>txt('[data-part="part-'+id+'"] .device-output');
const check=async expected=>assert.ok((await txt('[data-log]')).includes(expected),expected+" expected: "+await txt("[data-log]"));
try{
await p.goto(url+"/create?library=demos");
assert.ok(await q("[data-model]").count()>=16);assert.equal(await q("[data-capability]").inputValue(),"demo");
for(const key of io("servo")){
  await load([key],lines(["VIN","VCC"],["GND-R","GND"],["D18","PWM"]),"Servo s;"+sketch("s.attach(18);s.write(135);"));
  assert.equal(await feedback(),key==="fs90r"?"50%":"135°");
}
for(const key of io("gps").slice(1)){
  await load([key],[...power,...lines(["RX2","TX"])],sketch("Serial2.begin(9600); Serial.println(Serial2.readString());"));
  await check("GPGGA");
}
for(const key of io("switch")){
  const m=all.find(x=>x.key===key);
  await load([key],lines(["GND-L",m.contacts[0][0]],["D19",m.contacts[1][0]]),
    "void setup(){pinMode(19,INPUT_PULLUP);}void loop(){Serial.println(digitalRead(19));delay(50);}");
  await check("· 1");await q("[data-io=closed]").check();await p.waitForTimeout(110);await check("· 0");
}
for(const key of io("relay")){
  await load([key],lines(["VIN","VCC"],["GND-L","GND"],["D4","IN1"]),sketch("digitalWrite(4,HIGH);"));
  assert.match(await feedback(),/吸合 1/);
}
for(const [key,decl,read,result] of [
  ["aht10","AHTxx s(AHTXX_ADDRESS_X38, AHT1x_SENSOR);","readHumidity","58"],
  ["aht20","AHTxx s(AHTXX_ADDRESS_X38, AHT2x_SENSOR);","readTemperature","24.5"],
  ["bh1750","BH1750 s;","readLightLevel","320"],
  ["sht31","Adafruit_SHT31 s;","readTemperature","24.5"],
  ["bmp280","Adafruit_BMP280 s;","readPressure","101300"]]){
  await load([key],[...power,...lines(["D21","SDA"],["D22","SCL"])],decl+sketch("Wire.begin();s.begin("+(key==="bmp280"?"0x76":"")+"); Serial.println(s."+read+"());"));
  await check(result);
}
for(const key of io("dht")){
  await load([key],lines(["3V3","VDD"],["GND-R","GND"],["D4","DATA"]),"DHT d(4,"+(key==="am2301"?"DHT21":"DHT22")+");"+sketch("d.begin();Serial.println(d.readTemperature());"));await check("24.5");
}
for(const key of ["ph4502","tds","turbidity","ecprobe","dissolved","orp","windvane"]){
  await load([key],[...power,...lines(["D34","AO"])],sketch("Serial.println(analogRead(34));"));await check("2048");
}
for(const key of io("modem").slice(1)){
  await load([key],[...power,...lines(["RX2","TX"],["TX2","RX"])],sketch('Serial2.begin(115200);Serial2.println("AT+CSQ");Serial.println(Serial2.readString());'));
  await check("+CSQ: 21,99");
}
for(const key of io("rs485")){
  const auto=key==="ttl485",ys=auto?[]:[[1,"3V3",2,"DE"],[1,"GND-R",3,"DE"],[1,"GND-R",3,"RE"]];
  await load([key,key],[...power,[1,"3V3",3,"VCC"],[1,"GND-L",3,"GND"],...ys,[1,"D27",2,auto?"RX":"DI"],[1,"RX2",3,auto?"TX":"RO"],[2,"A",3,"A"],[2,"B",3,"B"]],
    sketch('Serial1.begin(9600,SERIAL_8N1,26,27);Serial2.begin(9600);Serial1.println("hello");Serial.println(Serial2.readString());'));
  await check("hello");
}
for(const key of io("led")){
  await load([key,"resistor"],[[1,"D23",3,"1"],[3,"2",2,"A"],[1,"GND-L",2,"K"]],sketch("digitalWrite(23,HIGH);"));
  assert.match(await feedback(),/100%/);
}
const loads=io("load"),wires=loads.flatMap((key,i)=>{
  const [[v],[g]]=all.find(m=>m.key===key).contacts;
  return [[1,"VIN",i+2,v],[1,"GND-L",i+2,g]];
});
await load(loads,wires,sketch("Serial.println(1);"));
for(let i=0;i<loads.length;i++)assert.match(await feedback(i+2),/已通电/);
assert.deepEqual(errors,[]);console.log("Family tests passed:",count,"projects, including",loads.length,"DC loads.");
}finally{await b.close()}
