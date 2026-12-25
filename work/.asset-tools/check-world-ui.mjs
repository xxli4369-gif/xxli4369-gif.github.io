import {chromium} from "playwright-core";
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--enable-unsafe-swiftshader"]});
try{
const p=await b.newPage({viewport:{width:1360,height:820}});p.setDefaultTimeout(5500);
p.on("pageerror",e=>console.log("error",e.message,e.stack?.slice(0,250)));
p.on("console",m=>m.type()==="error"&&console.log(m.text().slice(0,100)));
const click=s=>p.locator(s).first().click();
for(const [url,name] of [["/car?stage=world","car"],["/create?example=relay&stage=world","tank"],["/weather?stage=world","weather"],["/create?stage=world","empty"]]){
 await p.goto("http://127.0.0.1:8771"+url);
 await p.locator(".we-canvas canvas").waitFor();
 await p.waitForTimeout(640);
 console.log(name,await p.locator(".we-tree").innerText(),await p.locator(".we-canvas canvas").getAttribute("aria-label"));
 if(name==="empty"){await click("[data-begin]");await click('[data-kind=box]');await click("[data-add]");}
 if(name==="car"){await click("[data-add]");await click('[data-kind=wall]');await p.locator('[data-key=x]').fill("2.6");await p.locator('[data-key=x]').blur();await click("[data-add]");await click('[data-kind=lamp]');}
 if(["tank","weather"].includes(name)){await click("[data-play]");await p.waitForTimeout(800);console.log((await p.locator(".we-side").innerText()).slice(0,210));}
 await p.screenshot({path:"work/world-"+name+".png"});
 if(name==="car"){await click("[data-play]");await p.waitForTimeout(300);await p.screenshot({path:"work/world-running.png"});}
}
}finally{await b.close();}
