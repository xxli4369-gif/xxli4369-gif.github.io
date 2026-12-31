// Parse user-selected documents in this browser. Never embed user HTML or run macros.
const xml=new TextDecoder(), max=32*1024*1024;
const part=(loc,text)=>({loc,text:text.trim().slice(0,50000)});
const lib=async(name,ready)=>{
  if(ready())return;
  await new Promise((resolve,reject)=>{
    const s=document.createElement("script");
    s.src="/studio-assets/"+name+".js";s.onload=resolve;s.onerror=()=>reject(Error("解析工具加载失败，请重试。"));
    document.head.append(s);
  });
};
async function pdf(bytes,scanIndex){
  const parser=await import("/studio-assets/pdf.js");
  parser.GlobalWorkerOptions.workerSrc="/studio-assets/pdf.worker.js";
  const job=parser.getDocument({data:bytes,isEvalSupported:false,disableFontFace:true,useSystemFonts:true});
  job.onPassword=()=>job.destroy();
  try{
    const file=await job.promise,rows=[];
    if(file.numPages>800)throw Error("请拆分为 800 页以内的文档。");
    if(Number.isInteger(scanIndex)){
      const page=await file.getPage(scanIndex+1);
      const {width,height}=page.getViewport({scale:1});
      const viewport=page.getViewport({scale:Math.min(3,2400/Math.max(width,height))});
      const canvas=document.createElement("canvas");
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      await page.render({canvasContext:canvas.getContext("2d"),viewport}).promise;
      const image=await new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
      if(!image)throw Error("未能读取扫描页。");
      return image;
    }
    for(let i=1;i<=file.numPages;i++){
      const page=await file.getPage(i),text=await page.getTextContent();
      rows.push(part("第 "+i+" 页",text.items.map(s=>(s.str||"")+(s.hasEOL?"\n":" ")).join("")));
      page.cleanup();
    }
    return rows;
  }finally{await job.destroy()}
}
async function slides(bytes){
  const {unzipSync}=await import("/studio-assets/zip.js");
  let left=max,count=0;
  const select=/^ppt\/slides\/slide(\d+)\.xml$/;
  const files=unzipSync(bytes,{filter:f=>{
    if(!select.test(f.name)&&f.name!=="ppt/presentation.xml"&&f.name!=="ppt/_rels/presentation.xml.rels")return false;
    if(++count>802||(left-=f.originalSize)<0||f.originalSize>5000000)throw Error("幻灯片文本过大，请分拆文件。");
    return true;
  }});
  const nodes=(name,tag)=>[...new DOMParser().parseFromString(xml.decode(files[name]),"application/xml").getElementsByTagNameNS("*",tag)];
  let order=Object.keys(files).filter(k=>select.test(k)).sort((a,b)=>+select.exec(a)[1]-select.exec(b)[1]);
  // PowerPoint keeps the original file numbers after a slide is moved.
  if(files["ppt/presentation.xml"]&&files["ppt/_rels/presentation.xml.rels"]){
    const rels=new Map(nodes("ppt/_rels/presentation.xml.rels","Relationship").map(r=>[
      r.getAttribute("Id"),"ppt/"+(r.getAttribute("Target")||"").replace(/^\/ppt\//,"")
    ]));
    const sorted=nodes("ppt/presentation.xml","sldId").map(r=>rels.get(r.getAttribute("r:id")));
    if(sorted.length&&sorted.every(n=>files[n]&&select.test(n))&&new Set(sorted).size===sorted.length)order=sorted;
  }
  if(order.length>800)throw Error("请将课件拆分为 800 张以内。");
  return order.map((name,i)=>{
    return part("幻灯片 "+(i+1),nodes(name,"t").map(n=>n.textContent).join(" "));
  });
}
async function classic(bytes){
  await lib("cfb",()=>window.CFB);
  const archive=CFB.read(bytes,{type:"array"});
  const file=CFB.find(archive,"PowerPoint Document");
  if(!file)throw Error("未找到幻灯片正文，请另存为 PPTX。");
  const raw=new Uint8Array(file.content),view=new DataView(raw.buffer),rows=[];
  function parse(start,end,depth){
    if(depth>24)return;
    for(let pos=start;pos+8<=end;){
      const kind=view.getUint16(pos+2,true),size=view.getUint32(pos+4,true),next=pos+8+size;
      if(next>end||next<=pos)break;
      if((view.getUint16(pos,true)&15)===15)parse(pos+8,next,depth+1);
      else if(kind===4000||kind===4008){
        const text=new TextDecoder(kind===4000?"utf-16le":"windows-1252").decode(raw.subarray(pos+8,next));
        if(text.trim())rows.push(text);
      }
      pos=next;
    }
  }
  parse(0,raw.length,0);
  return chunk(rows.join("\n"),"PPT 文本段");
}
function chunk(text,title){
  return (text.match(/[\s\S]{1,8000}/g)||[""]).map((t,i)=>part(title+" "+(i+1),t));
}
export async function ocr(blob,scanIndex){
  if(Number.isInteger(scanIndex))blob=await pdf(new Uint8Array(await blob.arrayBuffer()),scanIndex);
  await lib("ocr",()=>window.Tesseract);
  const worker=await Tesseract.createWorker(["chi_sim","eng"],1,{
    workerPath:"/studio-assets/ocr-worker.js",corePath:"/studio-assets/ocr-core.js",langPath:"/studio-assets"
  });
  try{return (await worker.recognize(blob)).data.text.slice(0,50000)}
  finally{await worker.terminate()}
}
export async function extract(file){
  if(!file.size||file.size>max)throw Error("请选择非空、32 MB 以内的文件。");
  const ext=file.name.toLowerCase().split(".").pop();
  let pages,type;
  if(["png","jpg","jpeg","webp"].includes(ext)){
    type="照片";pages=[part("图片 1","")];
  }else if(ext==="pdf"){
    type="PDF";pages=await pdf(new Uint8Array(await file.arrayBuffer()));
  }else if(ext==="ppt"||ext==="pptx"){
    type="课件";pages=await (ext==="ppt"?classic:slides)(new Uint8Array(await file.arrayBuffer()));
  }else{
    if(!/^(txt|md|log|csv|ino|c|cc|cpp|s|h|hpp|py|js|rs|ts|v|sv|vhd|java|asm|json|kicad_pcb|kicad_sch|kicad_mod|epro|pcb|sch|brd|ger|gbr|svg|dxf)$/.test(ext))
      throw Error("请导入 PDF、PPT、PPTX、照片、文本、代码或 PCB/项目文件。");
    type=/^(txt|md|log|csv)$/.test(ext)?"笔记与报告":/pcb|sch|brd|kicad|gbr|epro|ger|dxf/.test(ext)?"PCB":"程序";
    let text=await file.text();
    if(ext==="json"){
      let data;
      try{data=JSON.parse(text)}catch{}
      if(Academy.validDoc(data)){
        type="工作台项目";
        text=[data.name,...data.parts.slice(0,250).map(p=>p.id+" "+p.key),
          ...data.wires.map(w=>w.join(" ↔ ")),...data.drafts.map(a=>a.join("\n")),data.experiment?.reflection].join("\n");
      }else type="PCB / JSON";
    }
    if(text.includes("\0"))text="二进制文件仅保存原件，请手动补充型号、接口和用途。";
    pages=chunk(text,"文本段");
  }
  if(!pages.length)throw Error("正文无法读取，请转换为 PDF 或手动添加笔记。");
  if(pages.reduce((n,p)=>n+p.text.length,0)>5000000)throw Error("正文超过 500 万字符，请拆分后导入。");
  return {name:file.name.slice(0,180),type,pages,file};
}
