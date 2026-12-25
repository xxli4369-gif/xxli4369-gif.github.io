import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {prepare,worldData,createEnergy,advanceScene,sample,bridgeR,servoFit,motorFit,supplies} from "../project-results/world-model.js";
import {createPeripherals} from "../peripheral-catalog.mjs";
import {frontModels} from "../generated-front-models.mjs";
import {controllerModels} from "../project-results/controller-models.mjs";
const window={};
runInNewContext(readFileSync(new URL("../project-results/controllers.js",import.meta.url),"utf8"),{window});
const all=globalThis.deviceSpecs=window.deviceSpecs;
const models=new Map([...frontModels,...createPeripherals(),...controllerModels(window.chipControllers)].map(m=>[m.key,m]));
const near=(a,b,e=.00001)=>assert.ok(Math.abs(a-b)<e,a+" vs "+b);
for(const [key,s] of Object.entries(all)){
 const m=models.get(key);
 assert.ok(m&&s.label&&s.url.startsWith("https://"),key);
 if(s.rails){
   const pins=m.contacts.map(row=>row[0]);
   for(const p of s.rails.flat())assert.ok(pins.includes(p),key+" "+p);
   assert.ok(s.vmin>0&&s.vmax>s.vmin,key);
 }
}
assert.equal(all.stm32f103c8t6.flash,64);assert.equal(all.stm32f103cbt6.flash,128);
assert.equal(all.stm32f103c8t6.vmin,2);assert.equal(all.gd32f103c8t6.vmin,2.6);
assert.equal(all.stm32f103c8t6.clock,72);
for(const id of ["bluepill","n20","tt","cell18650","cr2032"])assert.ok(!all[id],id);
const part=(key,id=key)=>({id,model:models.get(key),label:key});
function scene(items,volts,ports={},outputs=[],objects=[]){
 const A={items,outputs,levels:new Map(),climate:new Map(),net:()=> (id,p)=>ports[id+"."+p]??(id+"."+p),
  sources:()=>[{id:"src",positive:"+",negative:"-",volts}],refreshParts:()=>{}};
 const s=prepare(worldData({items:objects,temp:25}),A);s.energy=createEnergy(s);return s;
}
function verify(key,v,rev=false){
 const [pos,neg]=all[key].rails;
 const ports=Object.fromEntries([...pos.map(p=>[key+"."+p,rev?"src.-":"src.+"]),...neg.map(p=>[key+"."+p,rev?"src.+":"src.-"])]);
 const s=scene([part(key)],v,ports);for(let i=0;i<5;i++)s.energy.step(.01);return s.energy;
}
for(const k of ["stm32f103c8t6","gd32f103c8t6","bme280","tmp102","msp430g2553in20"]){
 assert.equal(verify(k,3.3).checks[0].warn,"",k);
 assert.match(verify(k,5).checks[0].warn,/超过/);
 assert.match(verify(k,1).checks[0].warn,/低于/);
 assert.match(verify(k,3.3,true).checks[0].warn,/反接/);
}
near(verify("msp430g2553in20",2.2).sources[0].current,.000230,1e-7);
near(verify("msp430f5510irgz",3).sources[0].current,.00156,1e-6);
near(verify("mq2",5).sources[0].current,5/30.07);
near(verify("ina219",3.3).sources[0].current,.0007,1e-7);
near(verify("bme280",3.3).sources[0].current,1.8e-6,1e-8);
near(bridgeR(all.drv8833.bridge,5,1),.36);
near(bridgeR(all.drv8833.bridge,2.7,1),.45);
near(bridgeR(all.tb6612.bridge,5,1),.5);
near(bridgeR(all.l298n.bridge,6,1),2.55);
near(bridgeR(all.l298n.bridge,6,2)*2,3.7);
near(servoFit(part("servo"),4.8).speed,500);
near(servoFit(part("mg996"),6).servoNm,11*.0980665);
near(servoFit(part("mg996"),4.8).servoNm,9.4*.0980665);
const bat=scene([part("energizer2032","src")],3);
near(bat.energy.sources[0].cfg.capacity,235);
const motor=part("pololu2381");
near(motorFit(motor).gear,100.37);
function drive(locked,extra={},ticks=1700){
 const t=scene([motor],6,{"pololu2381.M+":"src.+","pololu2381.M-":"src.-"},[{id:"out",type:"wheel",part:motor,read:()=>100}],[{id:"w1",kind:"fan",inputs:["out"],locked,...extra}]);
 for(let i=0;i<ticks;i++)t.energy.step(1/120);return t.energy.motors[0];
}
const free=drive(false),stall=drive(true,{},1),hot=drive(true);
assert.ok(hot.temperature>stall.temperature&&hot.amps<stall.amps);
near(free.rpm,220,.6);near(free.amps,.07,.002);near(stall.amps,.67,.02);near(stall.torque,.94*.0980665,.003);
near(drive(false,{gear:27}).o.gear,27);
const probe=(key,opt={})=>scene([part(key)],3.3,{[key+".VCC"]:"src.+",[key+".GND"]:"src.-"},[],[{kind:"probe",id:"w1",sensor:key,...opt}]);
const a=probe("bme280"),b=probe("bme280");
advanceScene(a,0);advanceScene(b,0);
assert.deepEqual(a.A.climate,b.A.climate);
const start=a.A.climate.get("bme280").rh;a.doc.rh=85;
for(let i=0;i<119;i++)advanceScene(a,1/120);
near(a.A.climate.get("bme280").rh,start);
advanceScene(a,1/120);
near(a.A.climate.get("bme280").rh,85-30/Math.E,.3);
const override=probe("bme280",{manual:["noise","period","lag","quantum"]});
advanceScene(override,0);override.doc.rh=85;advanceScene(override,1/120);near(override.A.climate.get("bme280").rh,85);
const ds=probe("ds18b20");near(sample(ds,ds.states.get("w1"),"temp",25.07),25.0625);
const dis=scene([part("bme280")],3.3,{},[],[{kind:"probe",id:"w1",sensor:"bme280"}]);
advanceScene(dis,1/120);assert.match(dis.energy.checks[0].warn,/未检测/);assert.ok(Number.isNaN(dis.A.climate.get("bme280").temp));
const out=verify("dht11",3.3);assert.equal(out.checks[0].warn,"");
console.log("Validated",Object.keys(all).length,"records. 6V free rpm",free.rpm,"stall amps",stall.amps,"N m",stall.torque);


const meters=Object.keys(all).filter(k=>all[k].meter);
assert.equal(meters.length,9);
for(const key of meters){
 const m=all[key].meter,port="s."+(m.channels?.[0]||m.pins);
 const ports={"s.VCC":"src.+","s.GND":"src.-",[port+"+"]:"src.+",[port+"-"]:"load","r.端子 1":"load","r.端子 2":"src.-"};
 function measure(overrides){
   const e=scene([part(key,"s"),part("resistor220","r")],5,{...ports,...overrides}).energy;
   for(let i=0;i<8;i++)e.step(1/120);
   return e.branches.find(b=>b.meter);
 }
 const b=measure();
 assert.ok(b.reading,key+" "+b.warn);
 near(b.reading.current,5/220,.00005);
 near(b.reading.current*b.r,b.voltage,1e-8);
 near(b.reading.bus,220*b.reading.current);
 near(b.reading.power,b.reading.bus*b.reading.current);
 const reversed=measure({[port+"+"]:"load",[port+"-"]:"src.+"});
 near(reversed.reading.current,-b.reading.current);
 for(const error of [{[port+"-"]:"open"},{[port+"-"]:"src.+"},{"s.GND":"open"},{"s.VCC":"open"},{"s.GND":"src.+","s.VCC":"src.-"}]){
   if(m.hall){
     near(reversed.reading.outV+b.reading.outV,b.supply.volts,.0001);
     assert.ok(b.reading.outV>b.supply.volts/2);
   }
   const invalid=measure(error);
   assert.ok(invalid.warn,key+" "+JSON.stringify(error));assert.equal(invalid.reading,null);
 }
}
console.log("Checked polarity, power, open leads, shorts and supply errors on",meters.length,"current monitors.");

for(const [key,volts,expected] of [["lm35",5,.25],["tmp36",3.3,.75]]){
 const s=scene([part(key)],volts,{[key+".VCC"]:"src.+",[key+".GND"]:"src.-"},[],[{kind:"probe",id:"w1",sensor:key}]);
 advanceScene(s,1/120);
 const c=s.energy.checks[0];near(c.outV,expected);
 s.doc.temp=35;advanceScene(s,1/120);
 near(c.outV,expected+.1);near(s.A.climate.get(key).outV,expected+.1);
 s.doc.temp=-10;advanceScene(s,1/120);
 if(key==="lm35"){assert.match(c.warn,/温度/);assert.equal(c.outV,null);}
 else near(c.outV,.4);
 const floating=scene([part(key)],volts);advanceScene(floating,1/120);
 assert.equal(floating.energy.checks[0].outV,null);
}
assert.match(verify("lm35",3.3).checks[0].warn,/低于/);
assert.equal(verify("tca9548",3.3).checks[0].warn,"");
assert.match(verify("tca9548",6).checks[0].warn,/超过/);
console.log("Temperature transfer functions and TCA9548A VIN passed.");

for(const [id,f] of Object.entries({hc00:(a,b)=>1-(a&b),hc02:(a,b)=>1-(a|b),hc08:(a,b)=>a&b,hc32:(a,b)=>a|b,hc86:(a,b)=>a^b,hc04:a=>1-a,hc14:a=>1-a})){
 for(const x of [0,1])for(const y of [0,1]){
   const ports={"s.VCC":"src.+","s.GND":"src.-","s.1A":x?"src.+":"src.-","s.1B":y?"src.+":"src.-","s.1Y":"out","r.端子 1":"out","r.端子 2":"src.-"};
   const e=scene([part(id,"s"),part("resistor10k","r")],4.5,ports).energy;
   for(let j=0;j<4;j++)e.step(1/120);
   assert.equal(e.checks[0].bits["1Y"],f(x,y),id);
   assert.equal(e.checks[0].bits["2Y"],undefined);
   near(e.branches[0].voltage,4.5*f(x,y),.023);
 }
}
for(const [v,ok] of [[3.3,true],[4,false],[5,true],[6,false]])assert.equal(!verify("max3232",v).checks[0].warn,ok);
for(const id of ["iso1042","txs0108","l293d"]){
 const {secondary:[rail,ground],rails:[positive,negative]}=all[id];
 const v=id==="txs0108"?3.3:5;
 const ports={["s."+positive[0]]:"src.+"};
 for(const g of negative)ports["s."+g]="src.-";
 const measure=()=>{
   const s=scene([part(id,"s")],v,ports);
   for(let j=0;j<3;j++)s.energy.step(.01);
   return s.energy.checks[0];
 };
 assert.ok(measure().warn.includes(rail),id);
 ports["s."+rail]="src.+";ports["s."+ground]="src.-";
 assert.equal(measure().warn,"",id);
}
const temp9700=probe("mcp9700");advanceScene(temp9700,1/120);near(temp9700.energy.checks[0].outV,.75);
console.log("74HC truth tables, load, unconnected inputs, secondary rails, disjoint ranges and MCP9700 passed.");

function settleDc(items,v,ports){
 const e=scene(items,v,ports).energy;
 for(let k=0;k<14;k++)e.step(.01);
 return e.branches;
}
for(const [key,s] of Object.entries(all)){
 const d=s.electronic;
 if(!d)continue;
 const hi=d.sign===1?"src.+":"src.-",lo=d.sign===1?"src.-":"src.+";
 const parts=[part(key,"s"),part("resistor220","r")];
 if(d.type==="linear"){
   const p={"s.IN":hi,"s.GND":lo,"s.OUT":"out","r.端子 1":"out","r.端子 2":lo};
   const [b,r]=settleDc(parts,d.minimum+1,p);
   near(r.voltage,d.sign*d.vout,.004);
   near(b.current,-r.current,.0001);
   assert.ok(b.power>0&&!b.warn,key);
   const [low]=settleDc(parts,d.vout,p);
   assert.ok(low.warn&&Math.abs(low.voltage)<d.vout-.5,key);
   const [unplugged]=settleDc(parts,d.minimum+1,{...p,"s.IN":"open"});
   near(unplugged.current,0);
 }else if(d.type==="mos"){
   const p={"s.G":hi,"s.S":lo,"s.D":"out","r.端子 1":hi,"r.端子 2":"out"};
   const [b,r]=settleDc(parts,12,p);
   assert.ok(b.conducting&&b.power>0&&!b.warn,key);
   near(b.r,d.points.at(-1)[1]);near(b.current,r.current);
   const [off]=settleDc(parts,12,{...p,"s.G":lo});
   assert.ok(!off.conducting);near(off.current,0);
 }else{
   const p={"s.B":"base","s.E":lo,"s.C":"out","r.端子 1":hi,"r.端子 2":"out","rb.端子 1":hi,"rb.端子 2":"base"};
   parts.push(part("resistor220","rb"));
   const [b,r]=settleDc(parts,5,p);
   assert.ok(b.conducting&&b.power>0&&b.ib>0&&!b.warn,key);
   near(b.current,r.current);
   const [off]=settleDc(parts,5,{...p,"rb.端子 1":lo});
   assert.ok(!off.conducting);near(off.current,0);
 }
}
console.log("直流开关与稳压测试通过",Object.values(all).filter(s=>s.electronic).length);


for(const k of ["1n4001","ss34"]){
 const p={"s.A":"src.+","s.K":"out","r.端子 1":"out","r.端子 2":"src.-"};
 const parts=[part(k,"s"),part("resistor220","r")];
 const [b,r]=settleDc(parts,5,p);
 near(b.current,r.current);
 assert.ok(b.current>.015&&b.current<.025&&!b.warn);
 const [reverse]=settleDc(parts,5,{...p,"s.A":"out","s.K":"src.+"});
 near(reverse.current,0);
}
for(const k of ["smbj","tl431"]){
 const pin=k==="tl431"?"REF":"K";
 const [b]=settleDc([part(k,"s")],9,{["s."+pin]:"src.+","s.A":"src.-"});
 near(b.voltage,9);near(b.current,0);
 if(k==="smbj")assert.match(b.warn,/击穿/);
 else near(b.referenceVoltage,2.495);
}
console.log("Diode polarity, clamping warning and reference measurement passed.");


{
 const p={"s.VCC":"src.+","s.GND":"src.-"};
 const items=[part("ina3221","s")];
 for(let j=1;j<=3;j++){
   p["s.IN"+j+"+"]="src.+";
   p["s.IN"+j+"-"]=p["r"+j+".端子 1"]="load"+j;
   p["r"+j+".端子 2"]="src.-";
   items.push(part(j===2?"resistor10k":"resistor220","r"+j));
 }
 const [a,b,c]=settleDc(items,5,p);
 near(a.reading.current,c.reading.current);
 near(a.reading.current/b.reading.current,10000.1/220.1,.002);
 const [first,second,third]=settleDc(items,5,{...p,"s.IN2-":"open"});
 assert.ok(first.reading&&third.reading&&second.warn&&!second.reading);
}
{
 let v=0;
 const parts=[part("ao3400","s"),part("resistor220","r")];
 const ports={"s.G":"gpio","s.D":"out","s.S":"src.-","r.端子 1":"src.+","r.端子 2":"out","board.D4":"gpio","board.GND-R":"src.-"};
 const s=scene(parts,5,ports);
 s.A.gpio=()=>({D4:v});s.A.board="board";
 const e=createEnergy(s),sw=e.branches[0];
 for(const val of [0,1,0,1]){
   v=val;for(let j=0;j<6;j++)e.step(.01);
   assert.equal(sw.conducting,!!v);assert.equal(sw.current>.02,!!v);
 }
}
console.log("Three independent shunts and GPIO-controlled MOSFET passed.");


for(const k of ["pot","trimpot","slider"]){
 const p={"s.A":"src.+","s.B":"src.-","s.W":"tap"};
 const s=scene([part(k,"s")],5,p);
 for(const v of [25,75,10,55]){
   s.A.levels.set("s",v);
   for(let j=0;j<3;j++)s.energy.step(.01);
   const [top,bottom]=s.energy.branches;
   near(bottom.voltage/top.voltage,v/(100-v),.0005);
 }
}
for(const [volts,pass] of [[2.5,true],[2.8,false],[3.3,true],[4,false]])assert.equal(!verify("si5351",volts).checks[0].warn,pass);
console.log("Potentiometer networks and oscillator supply gaps passed.");


{
 const ports={"p.K":"src.+","p.A":"x","r.端子 1":"x","r.端子 2":"src.-"};
 const s=scene([part("bpw34","p"),part("resistor10k","r")],5,ports);
 for(const value of [0,25,50,100,0]){
   s.doc.light=value;
   for(let n=0;n<5;n++)s.energy.step(.01);
   const [sensor,r]=s.energy.branches;
   near(sensor.current,value*75e-8,2e-9);near(r.voltage,value*.0075,.00003);assert.ok(!sensor.warn);
 }
}
console.log("BPW34 reverse bias test passed.");

