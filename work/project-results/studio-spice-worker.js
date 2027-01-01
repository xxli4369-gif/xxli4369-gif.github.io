// One process per solve. No user text is executed. Only a generated, restricted
// deck crosses this boundary. The caller also enforces a wall-clock timeout.
import init from "./studio-assets/ngspice-46.js";
function exec(m,args){
  const ptr=m.stackAlloc((args.length+1)*4);
  for(const [i,arg] of args.entries()){
    const address=m.stringToUTF8OnStack(arg);
    m.HEAPU32[ptr/4+i]=address;
  }
  m.HEAPU32[ptr/4+args.length]=0;
  return m._main(args.length,ptr);
}

function readRaw(text){
  const match=pattern=>text.match(pattern)?.[1];
  const size=Number(match(/No\. Variables:\s*(\d+)/)),count=Number(match(/No\. Points:\s*(\d+)/));
  const complex=match(/Flags:\s*(\w+)/)==="complex";
  if(!(size>0&&count>0&&count<=50000&&count*size<=1800000))throw Error("仿真数据过大，请缩短时间或减少器件。");
  const [header,body]=text.split(/\nValues:\s*/);
  const names=[...header.matchAll(/^\s*\d+\s+(\S+)\s+\w+/gm)].map(x=>x[1].toLowerCase());
  if(names.length!==size||!body)throw Error("求解器返回的数据列不完整。");
  const data=names.map(()=>new Float64Array(count)),imag=complex?names.map(()=>new Float64Array(count)):[];
  const nums=body.trim().split(/[\s,]+/);let index=0;
  for(let row=0;row<count;row++){
    if(Number(nums[index++])!==row)throw Error("求解器输出中断。");
    for(let j=0;j<size;j++){
      const x=Number(nums[index++]),y=complex?Number(nums[index++]):0;
      if(!Number.isFinite(x+y))throw Error("求解器返回非有限读数，请核对参数。");
      data[j][row]=x;
      if(complex)imag[j][row]=y;
    }
  }
  return {names,data,imag,count};
}
self.onmessage=async({data:{deck}})=>{
  let log="";
  try{
    if(typeof deck!=="string"||deck.length>100000||!/^\* XC circuit\n/.test(deck)||
      deck.trimEnd().split("\n").some(line=>!/^([*]|[RVCLIQDBMFEX]\w*\s|\+|\.(?:end$|model\s|subckt\s|ends\s|temp |options |tran |op$|ac ))/i.test(line)))throw Error("网表指令格式不受支持。");
    const append=line=>{log=(log+"\n"+line).slice(-16000)};
    const m=await init({noInitialRun:true,print:append,printErr:append});
    // ngspice checks Linux memory availability even in an Emscripten filesystem.
    m.FS.writeFile("/proc/meminfo","MemTotal: 262144 kB\nMemFree: 131072 kB\nMemAvailable: 131072 kB\nBuffers: 0 kB\nCached: 0 kB\nSwapTotal: 0 kB\nSwapFree: 0 kB\n");
    const analysis=deck.match(/^\.(op|tran [^\n]+|ac [^\n]+)$/m)?.[1];
    if(!analysis||!/^(?:op|tran [0-9.e+ -]+(?: uic)?|ac dec [0-9.e+ -]+)$/i.test(analysis))throw Error("缺少分析类型。");
    const input=deck.replace("."+analysis+"\n.end",[".control","set filetype=ascii",analysis,"write /result.raw all",".endc",".end"].join("\n"));
    m.FS.writeFile("/deck.cir",input);
    try{exec(m,["ngspice","-n","-b","/deck.cir"])}catch(e){if(e.status!==0)throw e}
    if(/aborted|timestep too small|simulation interrupted|fatal error|^error[: ]/im.test(log))throw Error("ngspice 未完成分析。");
    const result=readRaw(m.FS.readFile("/result.raw",{encoding:"utf8"}));
    const warnings=log.split("\n").filter(x=>/singular matrix|gmin stepping|source stepping|convergence|warning:/i.test(x)&&!x.includes("spinit"));
    self.postMessage({...result,warnings:[...new Set(warnings)].slice(0,3)},result.data.concat(result.imag).map(arr=>arr.buffer));
  }catch(e){
    const line=log.split("\n").find(x=>/error|singular|timestep too small|aborted|out of range/i.test(x));
    self.postMessage({error:[e.message||"ngspice 未能求解，请检查参考地、悬空支路或参数范围。",line?.slice(0,180)].filter(Boolean).join(" ")});
  }
};
