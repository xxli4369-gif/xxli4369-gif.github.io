import {chromium} from "playwright-core";
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--enable-unsafe-swiftshader"]});
const p=await b.newPage({viewport:{width:1360,height:820}});
p.on("pageerror",e=>console.log('error',e.stack.slice(0,330)));p.on("console",m=>{if(m.type()==="error")console.log(m.text().slice(0,220))});p.on("response",r=>{if(r.status()>=400)console.log("HTTP",r.status(),r.url().slice(0,75))});
p.setDefaultTimeout(4500);
try{
 for(const [mode,url] of Object.entries({rover:"car?stage=rover",flight:"create?example=quad&stage=flight",tank:"create?example=relay&stage=tank",arm:"create?example=pca9685&stage=arm",bench:"weather?stage=bench"})){
 await p.goto("http://127.0.0.1:8771/"+url);await p.waitForSelector(".stage-canvas canvas");
 await p.waitForTimeout(950);
 if(mode==="rover"&&await p.isEnabled("[data-cruise]"))await p.click("[data-cruise]");
 if(mode==="flight"&&await p.locator(".stage-inputs input").count())await p.locator(".stage-inputs input").first().evaluate(el=>{el.value="60";el.dispatchEvent(new Event("change"));});
 await p.waitForTimeout(1100);
 console.log(mode,await p.locator(".sim-stage").innerText().then(v=>v.replace(/\n/g," ").slice(0,320)));
 await p.screenshot({path:"work/sim-"+mode+".png"});
 await p.click("[data-stage-exit]");
 }
}finally{await b.close()}
