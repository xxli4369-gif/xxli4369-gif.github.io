import {chromium} from "playwright-core";
import sharp from "sharp";
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const p=await b.newPage({viewport:{width:1440,height:900}});
p.on("pageerror",e=>console.log(e.message,e.stack?.slice(0,200)));
p.setDefaultTimeout(1500);
try{
for(const ex of process.argv.slice(2).length?process.argv.slice(2):["gps","lora","pca9685","mq2","ky040","bme280","tm1637","max7219","relay"]){
 await p.goto("http://localhost:8765/create?example="+ex);
 await p.locator("[data-start]").click();await p.waitForTimeout(310);
 console.log(ex,await p.locator("[data-log],.pixels,.device-output").allTextContents());
 await sharp(await p.screenshot()).resize(885).toFile("work/review-"+ex+".png");
}
}finally{await b.close()}
