import {chromium} from "playwright-core";
import sharp from "sharp";
import assert from "node:assert/strict";
import {createPeripherals} from "../peripheral-catalog.mjs";
import {frontLayouts} from "../front-layouts.mjs";
const models=createPeripherals(), original=createPeripherals({});
const mapped=models.filter(m=>m.photoSet==="fronts"),url=process.env.TEST_BASE||"http://127.0.0.1:8765";
assert.equal(mapped.length,Object.keys(frontLayouts).length);
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const p=await b.newPage({viewport:{width:1490,height:956}}),errors=[];
p.on("pageerror",e=>errors.push(e.message));p.on("response",r=>{if(r.status()>=400)errors.push(r.url())});
p.setDefaultTimeout(6500);
const q=s=>p.locator(s), goto=path=>p.goto(url+path);
try{
  const group482=mapped.filter(m=>m.collection==="peripheral482");
  await goto("/create?library=peripheral482");
  assert.equal(parseInt(await q("[data-catalog-count]").textContent()),group482.length);
  await q("[data-part-search]").fill("2N3904");
  await q(".front-inspect-button").first().click();
  assert.equal(await q("[data-front-keys] button").count(),3);
  await q("[data-front-add]").click();await q('.device[class~="2n3904"]').waitFor({state:"attached"});
  console.log("482 batch",group482.length,group482.reduce((n,m)=>n+m.contacts.length,0),"pins");
  const batch=mapped.filter(m=>m.collection==="specFront");
  assert.equal(batch.length,23);assert.equal(batch.reduce((sum,m)=>sum+m.contacts.length,0),191);
  await goto("/create?library=specFront");
  assert.equal(parseInt(await q("[data-catalog-count]").textContent()),batch.length);
  await q("[data-part-search]").fill("INA219");
  const link=q('a[href*="example=ina219"]');
  await link.waitFor();
  assert.match(await link.getAttribute("href"),/stage=world/);
  await q(".front-inspect-button").first().click();
  assert.equal(await q("[data-front-keys] button").count(),8);
  await q("[data-front-add]").click();await q(".device.ina219").waitFor({state:"attached"});
  await goto("/create?library=fronts");
  assert.equal(parseInt(await q("[data-catalog-count]").textContent()),mapped.length);
  const ids=[];
  while(true){
    const rows=await q("[data-catalog] [data-model]").evaluateAll(rows=>Promise.all(rows.map(async row=>{
      const img=row.querySelector("img");await img.decode();return row.dataset.model;
    })));
    ids.push(...rows);
    if(await q("[data-next]").isDisabled())break;
    await q("[data-next]").click();
  }
  assert.deepEqual(ids.sort(),mapped.map(m=>m.key).sort());
  for(let i=0;i<mapped.length;i+=45){
    const group=mapped.slice(i,i+45);
    const data={version:1,name:"接点测试",type:"create",custom:[],wires:[],drafts:[],preferences:[],values:{},target:"",ide:"",
      parts:group.map((m,j)=>({id:"part-"+(j+1),key:m.key,x:j%7*440,y:Math.floor(j/7)*530}))};
    await goto("/create");
    await q("[data-load]").setInputFiles({name:"load.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(data))});
    // Guests import directly into the current workbench. No account or navigation is required.
    await p.waitForFunction(n=>document.querySelectorAll('.device[data-layout="mapped"]').length===n,group.length);
    const snapshots=await q('.device[data-layout="mapped"]').evaluateAll(ds=>Promise.all(ds.map(async d=>{
      const im=d.querySelector('img');await im.decode();
      let overlaps=[];
      if(d.dataset.front==="482"){
        d.classList.add("show-labels");
        const labels=[...d.querySelectorAll(".pin-label")],rects=labels.map(l=>l.getBoundingClientRect());
        for(const [i,a] of rects.entries()){
          if(!a.width)throw Error("Invisible "+d.className);
          for(const [j,b] of rects.entries())if(i>j&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>.4&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>.4)overlaps.push([labels[i].textContent,labels[j].textContent]);
        }
        d.classList.remove("show-labels");
      }
      const rect=im.getBoundingClientRect(),rel=(x,y)=>[(x-rect.left)/rect.width,(y-rect.top)/rect.height];
      return {overlaps,ratio:im.naturalWidth/im.naturalHeight,pins:[...d.querySelectorAll(".pin")].map(b=>{
        const r=b.getBoundingClientRect();
        return [b.dataset.pin.split(":")[1],b.querySelector(".pin-label").textContent,b.hidden,...rel(r.x+r.width/2,r.y+r.height/2)];
      })};
    })));
    assert.equal(snapshots.length,group.length);
    for(const [j,m] of group.entries()){
      const snapshot=snapshots[j];assert.deepEqual(snapshot.overlaps,[],m.key+" labels "+JSON.stringify(snapshot.overlaps));
      assert.ok(Math.abs(snapshot.ratio/m.ratio-1)<.012,m.key);
      assert.deepEqual(snapshot.pins.map(c=>c[0]),original.find(x=>x.key===m.key).contacts.map(c=>c[0]));
      for(const [pin,label,hidden,x,y] of snapshot.pins){
        const number=m.contacts.find(c=>c[0]===pin)[3];assert.equal(label,number?number+" · "+pin:pin,m.key);assert.ok(!hidden);
        const [px,py]=frontLayouts[m.key].points[pin];
        assert.ok(Math.abs(px-x*100)<.12&&Math.abs(py-y*100)<.12,m.key+" "+pin);
      }
    }
  }
  console.log("Matched",mapped.length,"new full photos and",mapped.reduce((n,m)=>n+m.contacts.length,0),"pin labels + click centers.");
  for(const name of ["stepper","ble","relay","max7219","tm1637","mcp2515","bme280","pn532","sim7600","rs485","hc12","zigbee"]){
    await goto("/create?example="+name);
    await q("[data-start]").click();
    await p.waitForTimeout(220);
    assert.equal(await q("#studio-workbench").getAttribute("data-running"),"true",await q("[data-log]").textContent());
    assert.equal(await q(".terminal-face").count(),0,name);
    const overlaps=await p.evaluate(()=>{
      const boxes=[...document.querySelectorAll(".device .photo")].map(e=>e.getBoundingClientRect());
      return boxes.flatMap((a,i)=>boxes.map((b,j)=>i>j&&Math.min(a.right,b.right)-Math.max(a.left,b.left)>2&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>2?[i,j]:null).filter(Boolean));
    });
    if(overlaps.length)console.log("overlap",name,overlaps);
    await q('.scene').screenshot({path:"work/qa-front-"+name+".png"}).then(img=>sharp(img).resize(570).toFile("work/qa-small-"+name+".png"));
  }
  assert.deepEqual(errors,[]);console.log("12 live examples without missing images.");
}finally{await b.close();}
