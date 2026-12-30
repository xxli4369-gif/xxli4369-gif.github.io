(()=>{
"use strict";
const {mm,inspect,primitive,touches,line}=XCBoard;
const {bodies,drc}=XCDesign;
function zip(files){
  // Uncompressed ZIP so the manufacturing bundle also works offline.
  const encode=s=>new TextEncoder().encode(s);
  const put=(...items)=>new Uint8Array(items.flatMap(([n,size=2])=>Array.from({length:size},(_,i)=>(n>>>(8*i))&255)));
  const chunks=[],directory=[];let size=0,count=0;
  for(const [path,content] of Object.entries(files)){
    const name=encode(path),data=encode(content);
    let crc=-1;
    for(const byte of data){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}
    const fields=[[20],[0x800],[0],[0],[33],[~crc,4],[data.length,4],[data.length,4],[name.length],[0]];
    const h=put([0x04034b50,4],...fields);
    directory.push(put([0x02014b50,4],[20],...fields,[0],[0],[0],[0,4],[size,4]),name);
    chunks.push(h,name,data);size+=h.length+name.length+data.length;count++;
  }
  return new Blob([...chunks,...directory,put([0x06054b50,4],[0],[0],[count],[count],[directory.reduce((s,a)=>s+a.length,0),4],[size,4],[0])],{type:"application/zip"})
}
const csv=rows=>"\ufeff"+rows.map(r=>r.map(v=>'"'+String(v).replace(/^[=+@]/,"'$&").replaceAll('"','""')+'"').join(",")).join("\r\n");
function assembly(b){
  const groups=new Map(),pos=[["Ref","Footprint","Value","X_mm","Y_mm","Rotation_deg","Side"]];
  for(const c of bodies(b)){
    const v=c.f.unit?c.value+" "+c.f.unit:"",footprint=c.f.footprint||c.type;
    const id=JSON.stringify([footprint,c.f.title,v]);
    if(!groups.has(id))groups.set(id,[footprint,c.f.title,v,[]]);
    groups.get(id)[3].push(c.ref);
    pos.push([c.ref,footprint,v,c.x,mm(b.h-c.y),0,"Top"])
  }
  return {"BOM.csv":csv([["Footprint","Description","Value","Qty","Refs"],...[...groups.values()].map(([k,t,v,refs])=>[k,t,v,refs.length,refs.join(" ")])]),"Placement.csv":csv(pos)}
}
function fabrication(b){
  const faults=drc(b).errors;
  if(faults.length)throw Error("请先处理 DRC 错误 · "+faults[0]);
  if(b.notes.length)throw Error("转换的外部设计可能丢失板边和铜层，请回原工程导出生产文件。");
  const f=assembly(b),unit=n=>Math.round(n*1e6);
  const point=(x,y)=>"X"+unit(x)+"Y"+unit(b.h-y);
  function gerber(name,lines,pads,expand=0){
    const data=[],defs=new Map();
    const aperture=s=>{
      if(!defs.has(s))defs.set(s,10+defs.size);
      data.push("D"+defs.get(s)+"*")
    };
    for(const p of pads){
      if(p.angle%90)throw Error("当前生产导出仅支持 90° 倍数的焊盘旋转。");
      let w=mm(p.w+expand),h=mm(p.h+expand);
      if(p.angle%180)[w,h]=[h,w];
      aperture(p.shape==="rect"?"R,"+w+"X"+h:w===h?"C,"+w:"O,"+w+"X"+h);
      data.push(point(p.x,p.y)+"D03*")
    }
    for(const l of lines){
      aperture("C,"+l.width);
      data.push(point(l.x,l.y)+"D02*",point(l.X,l.Y)+"D01*")
    }
    f[name+".gbr"]=["G04 Xinchuang - "+name+"*","%FSLAX46Y46*%","%MOMM*%","%LPD*%",...[...defs].map(([a,n])=>"%ADD"+n+a+"*%"),"G01*",...data,"M02*"].join("\n")
  }
  const outline=[line(0,0,b.w,0,.1),line(b.w,0,b.w,b.h,.1),line(b.w,b.h,0,b.h,.1),line(0,b.h,0,0,.1)];
  gerber("Edge_Cuts",b.outline.length?b.outline:outline,[]);
  for(let side=1;side<=b.layers;side++){
    const name=side===1?"F":side===2?"B":"In"+(side-2),pads=b.pads.filter(p=>!p.side||p.side===side);
    gerber(name+"_Cu",b.traces.filter(l=>l.side===side),pads);
    if(side<=2){
      gerber(name+"_Mask",[],pads,.1);
      gerber(name+"_Paste",[],pads.filter(p=>p.side))
    }
  }
  const holes=b.pads.filter(p=>p.drill>0),sizes=[...new Set(holes.map(p=>p.drill))];
  const tool=i=>"T"+String(i+1).padStart(2,"0");
  if(holes.length)f["Plated.drl"]=["M48","METRIC","G90",...sizes.map((v,i)=>tool(i)+"C"+v.toFixed(4)),"%",...sizes.flatMap((v,i)=>[tool(i),...holes.filter(p=>p.drill===v).map(p=>"X"+p.x.toFixed(5)+"Y"+(b.h-p.y).toFixed(5))]),"M30"].join("\n");
  f["README.txt"]="Engineering preview only. Units mm. Origin bottom left. Inner copper order In1 through In"+(b.layers-2)+". No stencil tuning, silkscreen or vendor rules. Verify all layers, netlist, holes, part orientation and board outline in CAM before manufacture.";
  return f
}
// Horizontal copper stripes are clipped against all foreign copper and isolated
// islands are removed. Traces remain explicit geometry for the solver and CAM.
function pour(b,pin,layer,gap){
  if(b.w*b.h>16000||b.pads.length+b.traces.length>1200)throw Error("请在小板上使用铺铜。");
  const before=inspect(b),k=before.ids[pin],base=b.pads[pin];
  if(!base||base.side&&base.side!==layer)throw Error("请选择本层焊盘。");
  const width=.5,margin=gap+width/2,limit=b.w-.6-width/2;
  const obstacles=b.pads.concat(b.traces).flatMap((p,i)=>before.ids[i]===k||p.side&&p.side!==layer?[]:[primitive(p)]);
  const extra=[];
  for(let y=.85;y<b.h-.84;y=mm(y+.48)){
    const ranges=obstacles.filter(p=>y>=p.t-margin&&y<=p.h+margin).map(p=>[p.l-margin,p.w+margin]).sort((a,c)=>a[0]-c[0]);
    let x=.85;
    for(const [a,z] of ranges.concat([[limit,limit]])){
      if(a-x>.3)extra.push(line(x,y,Math.min(limit,a),y,width,layer,base.net));
      x=Math.max(x,z);if(x>=limit)break
    }
  }
  const all=inspect({...b,traces:b.traces.concat(extra)});
  const add=extra.filter((p,i)=>all.ids[before.ids.length+i]===all.ids[pin]);
  if(!add.length)throw Error("没有可连接的铜区，请更换焊盘或层。");
  b.traces.push(...add);return add.length
}
function pair(b,pads,layer,width,gap){
  const [a,z,c,d]=pads;
  if(new Set(pads).size!==4||pads.some(p=>!p||p.side&&p.side!==layer))throw Error("请指定同一层的四个不同焊盘。");
  const dx=z.x-a.x,dy=z.y-a.y,len=Math.hypot(dx,dy),nx=-dy/len,ny=dx/len;
  const sx=c.x-a.x,sy=c.y-a.y,sep=sx*nx+sy*ny;
  const offset=(Math.sign(sep)*(width+gap)-sep)/2;
  const fan=Math.max(2,Math.abs(offset)+.8);
  if(len<fan*2+1||Math.abs(sep)<.1||Math.abs(sx*dx+sy*dy)>.01||Math.hypot(d.x-z.x-sx,d.y-z.y-sy)>.01)throw Error("需使用等距、平行、两端对齐的焊盘对，且长度足够扇出。");
  const r=inspect(b),lines=[];
  for(const [p,q,n] of [[a,z,offset],[c,d,-offset]]){
    const u={x:p.x+dx*fan/len+nx*n,y:p.y+dy*fan/len+ny*n},v={x:q.x-dx*fan/len+nx*n,y:q.y-dy*fan/len+ny*n};
    for(const [s,t] of [[p,u],[u,v],[v,q]])lines.push(line(s.x,s.y,t.x,t.y,width,layer,p.net||q.net))
  }
  const next={...b,traces:b.traces.concat(lines)},test=inspect(next);
  const id=p=>test.ids[b.pads.indexOf(p)];
  if(id(a)===id(c)||test.issues.length>r.issues.length||drc(next).errors.some(e=>/间距|板边/.test(e)))throw Error("差分线与其他铜箔冲突或间距不足。");
  b.traces.push(...lines);return mm(len-2*fan+2*Math.hypot(fan,offset))
}
window.XCFab={assembly,fabrication,zip,pour,pair};
})();
