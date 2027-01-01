// Only normalize explicit quantities. In particular, mA and MA, mΩ and MΩ
// are not interchangeable. Text from a course is not evidence about a real board.
const units={
  V:["V",1],mV:["V",.001],A:["A",1],mA:["A",.001],"μA":["A",1e-6],
  Ω:["Ω",1],kΩ:["Ω",1000],MΩ:["Ω",1e6],mΩ:["Ω",.001],
  s:["s",1],ms:["s",.001],"μs":["s",1e-6],ns:["s",1e-9],
  Hz:["Hz",1],kHz:["Hz",1000],MHz:["Hz",1e6],
  F:["F",1],"μF":["F",1e-6],nF:["F",1e-9],pF:["F",1e-12],
  kW:["W",1000],"μW":["W",1e-6],GHz:["Hz",1e9],nA:["A",1e-9],"μV":["V",1e-6],mF:["F",.001],
  mm:["mm",1],"μm":["mm",.001],"%":["%",1],W:["W",1],mW:["W",.001]
};
const canon=s=>s.replaceAll("µ","μ").replace(/(\d\s*)u(?=[AVFsWm]\b)/g,"$1μ")
  .replaceAll("微安","μA").replaceAll("微法","μF").replaceAll("纳法","nF").replaceAll("微秒","μs").replaceAll("纳秒","ns")
  .replaceAll("兆欧姆","MΩ").replaceAll("兆欧","MΩ").replaceAll("毫欧姆","mΩ").replaceAll("毫欧","mΩ")
  .replaceAll("千赫兹","kHz").replaceAll("兆赫兹","MHz").replaceAll("兆赫","MHz").replaceAll("欧姆","Ω").replace(/千欧|千Ω|[kK]欧|KΩ/g,"kΩ")
  .replaceAll("欧","Ω").replaceAll("毫安","mA").replaceAll("毫伏","mV").replaceAll("毫秒","ms")
  .replaceAll("伏","V").replaceAll("千赫","kHz").replaceAll("赫兹","Hz").replaceAll("％","%");
const pattern=new RegExp("(?<![A-Za-z0-9_.])([+-]?(?:[0-9]+[.])?[0-9]+)\\s*("+Object.keys(units).join("|")+")(?![A-Za-z0-9/])","g");
function quantities(text){
  return [...canon(text).matchAll(pattern)].map(([raw,n,key])=>({raw,unit:units[key][0],number:+n*units[key][1]}));
}
export function unsupportedFacts(answer,source){
  const markers=s=>[...s.matchAll(/\b(?:GPIO[ _]*\d+|P\d+\.\d+|P[A-K]\d+|D\d+|A\d+|(?:TX|RX|ADC|TIM|UART|USART|SPI|I2C)\d+|0x[0-9a-f]+)\b/gi)].map(m=>m[0].toUpperCase().replace(/[ _]/g,""));
  const known=new Set(markers(source)),values=quantities(source);
  return [...new Set([...markers(answer).filter(m=>!known.has(m)),...quantities(answer).filter(q=>
    !values.some(v=>v.unit===q.unit&&+v.number.toPrecision(10)===+q.number.toPrecision(10))).map(q=>q.raw)])];
}
// Keep a concrete parameter supplied by the learner separate from the slider
// and the last prediction. Only resolve an unambiguous, single-input question.
export function resolveInput(u,q){
  if(!u||!/多少|读数|怎么算|如何计算|算一下|求出|结果|会怎样|是多少|变成|呢[？?]?$/.test(q))return;
  const [label,min,max,step,,unit]=u.dial;
  const all=quantities(q),target=units[canon(unit)];
  let value;
  if(target&&all.length===1&&target[0]===all[0].unit){
    value=+(all[0].number/target[1]).toPrecision(12);
  }else if(label==="输出位"&&!all.length){
    const match=q.match(/(?:输出位|输出|写入|置为|写)\s*(?:改为|为|设为|=|是)?\s*([01])(?![.\d])/);
    if(match)value=+match[1];
  }
  if(value==null)return;
  const setting=[label,value,unit].filter(x=>x!=="").join(" ");
  if(!Number.isFinite(value)||value<min||value>max||Math.abs((value-min)/step-Math.round((value-min)/step))>1e-7)
    return {error:setting+" 不在本课可验证的输入点上。范围为 "+min+" 至 "+max+" "+unit+"，步长 "+step+" "+unit+"。请在此范围内选择输入，超出时需单独核实条件。"};
  return {value,setting,reading:String(u.dial[6](value))};
}
export function conflictsWithReading(text,reading){
  const ratio=reading.match(/^(\d+)\s*\/\s*(255|4095)$/);
  if(ratio){
    const reported=[...text.matchAll(/(\d+)\s*\/\s*(255|4095)\b/g)].filter(m=>m[2]===ratio[2]);
    if(reported.length)return reported.at(-1)[1]!==ratio[1];
    const conclusion=text.match(/(?:码值|命令值|读数|输出值|结果)\s*(?:是|应为|为|=|≈)\s*(\d+)(?=\s*(?:码|[，。；！\n]|$))/);
    return !!conclusion&&conclusion[1]!==ratio[1];
  }
  const expected=quantities(reading)[0];
  if(!expected)return false;
  // A correct value in the premise must not hide an incorrect conclusion.
  const claims=[...text.matchAll(/(?:最终|因此|所以|结果|输出值|读数|测得|答案)[^。！？\n]{0,65}/g)]
    .map(m=>quantities(m[0]).filter(x=>x.unit===expected.unit).at(-1)).filter(Boolean);
  const relevant=claims.length?[claims.at(-1)]:quantities(text).filter(x=>x.unit===expected.unit);
  if(!relevant.length)return false;
  return !relevant.some(x=>Math.abs(x.number-expected.number)<=Math.max(Math.abs(expected.number)*.005,1e-12));
}
export function misstatesOriginal(text,original){
  const before=quantities(original).at(-1);
  if(!before)return false;
  return [...text.matchAll(/(?:原来|原先|原本|原值|原电阻|原参数|之前|从)([^。，；！？\n]{0,40})/g)].some(([,clause])=>{
    const [stated]=quantities(clause);
    return stated?.unit===before.unit&&+stated.number.toPrecision(10)!==+before.number.toPrecision(10);
  });
}
