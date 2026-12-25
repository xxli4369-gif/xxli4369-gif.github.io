import {chromium} from "playwright-core";
import sharp from "sharp";
import assert from "node:assert/strict";
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
try {
for(const width of [1410,390]){
 const p=await b.newPage({viewport:{width,height:880}}), q=s=>p.locator(s),errors=[];
 p.setDefaultTimeout(5000);p.on("pageerror",e=>errors.push(e.message));
 await p.goto("http://127.0.0.1:8765/create?library=fronts");
 await q("[data-part-search]").fill("A4988");
 await q(".front-inspect-button").first().click();
 assert.equal(await q("[data-front-keys] button").count(),16);
 await q("[data-front-keys] button").filter({hasText:"STEP"}).click();
 await q(".front-stage img").evaluate(im=>im.decode());
 const rect=await q(".front-stage img").boundingBox();
 console.log({width,rect});assert.ok(rect.width>90&&rect.height>110);
 await sharp(await p.screenshot()).resize(Math.min(width,850)).toFile("work/qa-view"+width+".png");
 await q("[data-front-add]").click();await q(".device.a4988").waitFor({state:"attached"});
 assert.equal(await q(".device.a4988 .pin").count(),16);assert.deepEqual(errors,[]);
 await p.close();
}
}finally{await b.close()}
