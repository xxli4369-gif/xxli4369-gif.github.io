import {chromium} from 'playwright-core';
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const p=await b.newPage({viewport:{width:1420,height:875}});
p.on("pageerror",e=>console.log(e));p.on("console",m=>{if(m.type()==='error')console.log(m.text())})
try{
for(const [file,path,w,h] of [
["home","/",1420,875],["free","/create?in=pot10k&out=servo",1420,875],["smhome","/",390,844],["smfree","/create?in=pot10k&out=servo",390,844],["empty","/create",1240,760],["car","/car",1360,760],["weather","/weather",1280,720],["hand","/create?in=ldr&out=tt",1024,740],["library","/create",1280,800]]){
if(process.argv.length>2 && !process.argv.slice(2).includes(file)) continue;
await p.setViewportSize({width:w,height:h});
await p.goto("http://127.0.0.1:8765"+path);
if(file==="library") await p.locator("summary").first().click();
if(file==="free"||file==="weather")await p.locator("[data-start]").click({timeout:1600});
await p.waitForTimeout(file==="weather"?2300:150);
console.log(file,await p.locator("[data-log]").textContent(),await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight]));
await p.screenshot({path:"work/review-"+file+".png"});
}
}finally{await b.close()}
