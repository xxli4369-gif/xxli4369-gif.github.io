import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import {conflictsWithReading,resolveInput,unsupportedFacts} from "../project-results/study-evidence.js";
globalThis.window=globalThis;
globalThis.document={documentElement:{hasAttribute:()=>false}};
for(const name of ["academy","mcu-tracks","pcb-course","study-bench"])
  await import("../project-results/"+name+".js");
// Load the workbench's actual parser. Student expressions always go through it.
const parse=runInNewContext(readFileSync(new URL("../chip-practice.js",import.meta.url),"utf8")+"\nrunLessonC");
const calculate=(code,x)=>parse(code,{LAB_OUT:0},x).LAB_OUT;
let rows=0,bench=0;
for(const u of Academy.units){
  assert.ok(Academy.hasExercise(u),u.id);
  if(!u.bench)continue;
  bench++;
  const [,lo,hi,step,start]=u.dial;
  const plan=Academy.meterPlan(u,start,calculate);
  assert.throws(()=>plan.compile(plan.starter),/LAB_OUT/);
  assert.equal(plan.measure("int main(void){LAB_OUT="+plan.compile(plan.reference)+";}",start).ok,false,u.id);
  for(let i=0;i<=Math.round((hi-lo)/step);i++){
    const x=Number((lo+i*step).toPrecision(12));
    assert.equal(Academy.exerciseValue(u,x),x,u.id);
    const result=plan.measure(plan.reference,x);
    assert.ok(result.ok,u.id+" "+x+" "+JSON.stringify(result)+" vs "+u.dial[6](x));
    assert.equal(result.reading,String(u.dial[6](x)),u.id);
    rows++;
  }
}
assert.equal(bench,95);
assert.throws(()=>calculate("int main(void){LAB_IN=0;LAB_OUT=1;}",1),/只读/);
assert.throws(()=>calculate("int main(void){LAB_OUT=1/LAB_IN;}",0),/除数/);
assert.throws(()=>calculate("int main(void){LAB_OUT=sqrt(-1);}",0),/无效/);
assert.throws(()=>calculate("int main(void){LAB_OUT=window.alert(3);}",1));
assert.equal(parse("int main(void){P1=3/2;}",{P1:0}).P1,1);
assert.equal(Academy.lookup("pwm").dial[6](50),"128 / 255");
assert.ok(conflictsWithReading("所以读数为 127 / 255。","128 / 255"));
assert.ok(conflictsWithReading("码值为 2047。","2048 / 4095"));
assert.equal(conflictsWithReading("3.3 V / 2 = 1.65 V","1.65 V"),false);
assert.deepEqual(unsupportedFacts("GPIO4 使用 3300 mV。","GPIO 4 额定 3.3 V"),[]);
assert.deepEqual(unsupportedFacts("GPIO40 接 5 V","GPIO4 接 3.3 V"),["GPIO40","5 V"]);
assert.equal(resolveInput(Academy.lookup("led"),"电阻 0.33 千欧姆，电流是多少？").value,330);
assert.equal(resolveInput(Academy.lookup("adc"),"输入 1650 mV，结果多少？").reading,"2048 / 4095");
assert.equal(resolveInput(Academy.lookup("adc"),"输入 3.3 V 或 1 V 结果呢？"),undefined);
assert.ok(conflictsWithReading("3.3 V 分压，预期 1.65 V，所以结果是 2.1 V。","1.65 V"));
assert.deepEqual(unsupportedFacts("I2C2 在 ADC1 使用 100 nF。","I2C1 ADC1 0.1 微法"),["I2C2"]);
assert.deepEqual(unsupportedFacts("10 毫欧，1 GHz，12 微秒。","10 mΩ 1000 MHz 12 us"),[]);
assert.equal(resolveInput(Academy.lookup("pcb-rc"),"电容换成 0.1 uF 会怎样？").reading,"1.00 ms");
console.log({bench,rows,constantAnswersRejected:bench});
