// Export through the public workbench controls and validate imports in a fresh browser context.
import {chromium} from 'playwright-core';
import assert from 'node:assert/strict';
import {mkdir,readFile} from 'node:fs/promises';
import {join} from 'node:path';
const dir=join(import.meta.dirname,'..','..','outputs','器件示例项目');
await mkdir(dir,{recursive:true});
const b=await chromium.launch({executablePath:"C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",args:["--disable-gpu"]});
const p=await b.newPage({viewport:{width:1400,height:900}}),r=await b.newPage({viewport:{width:1400,height:900}});
const url=process.env.TEST_BASE||"http://127.0.0.1:8765",errors=[];
for(const page of [p,r]){page.setDefaultTimeout(4600);page.on("pageerror",e=>errors.push(e.message));}
try{
  await p.goto(url+"/create?library=demos");
  const links=await p.evaluate(()=>{
    const urls=new Set();
    while(true){
      for(const a of document.querySelectorAll("[data-catalog] a.source-link"))urls.add(a.href);
      if(document.querySelector("[data-next]").disabled)break;
      document.querySelector("[data-next]").click();
    }
    const added=["wifi","ble","hc12","zigbee"].map(n=>location.origin+"/create?example="+n);
    return [...urls].filter(url=>!added.includes(url)).concat(added.filter(url=>urls.has(url)));
  });
  assert.equal(links.length,20);
  for(const [index,link] of links.entries()){
    assert.equal(new URL(link).origin,url);
    await p.goto(link);
    const code=await p.locator("[data-sketch]").inputValue();
    const name=await p.locator("[data-project-name]").textContent();
    assert.ok(!/[\\/?*:<>|]/.test(name));
    const path=join(dir,String(index+1).padStart(2,"0")+"-"+name+".json");
    await p.locator("[data-project-name]").click();
    const download=p.waitForEvent("download");await p.locator("[data-export]").click();await (await download).saveAs(path);
    const file=JSON.parse(await readFile(path,'utf8'));
    assert.ok(file.parts.length>1&&file.wires.length>=2&&file.drafts[0][1]===code);
    await r.goto(url+"/create");await r.locator("[data-load]").setInputFiles(path);
    await r.waitForURL("**/create?project=*");
    assert.equal(await r.locator("[data-sketch]").inputValue(),code);
    assert.equal(await r.locator("[data-wire-list] button").count(),file.wires.length);
    await r.locator("[data-start]").click();await r.waitForTimeout(260);
    assert.equal(await r.locator("#studio-workbench").getAttribute("data-running"),"true",name+" "+await r.locator("[data-log]").textContent());
    await r.locator("[data-check]").click();
    assert.match(await r.locator("[data-check-message]").textContent(),/共检查/);
    console.log(name,file.parts.length,file.wires.length);
  }
  assert.deepEqual(errors,[]);
}finally{await b.close()}
