// Shared by the site builder, the assistant and the workspace. No DOM dependencies.
export function controllerModels({rows,tables},env={}){
 const compatible={stm:["cube","keil","iar","arm","cubeclt"],pi:["linux","linuxC","linuxCpp"],pico:["pico","micropython","arduino","arm"],
   esp:["arduino","platformio","espidf","pioEspidf","micropython"],esp8266:["arduino","platformio","micropython"],
   arduino:["arduino","platformio"],nrf:["nrf","zephyr","arm"],arm:["arm","keil","iar"]};
 const layouts=new Map();
 function makeLayout(index,pkg,key){
  const cacheKey=index+":"+pkg+(key==="stm32f103c8t6"?"photo":"");
  if(layouts.has(cacheKey))return layouts.get(cacheKey);
  const pairs=index<0?[]:tables[index].split("|").map(str=>[str.slice(0,str.indexOf("=")),str.slice(str.indexOf("=")+1)]);
  const count=pairs.length,seen=new Set(),contacts=[];
  let width=220,height=128,kind="pending";
  function pin(i,x,y,side){
   const [pos,name]=pairs[i];
   const id=seen.has(name)?name+"-"+pos:name;seen.add(id);
   contacts.push([id,Number(x.toFixed(3)),Number(y.toFixed(3)),pkg==="logical"?null:pos,side]);
  }
  if(/^gpio/.test(pkg)){
    width=444;height=296;kind="pi";
    for(let i=0;i<count;i++)pin(i,13.35+Math.floor(i/2)*2.70,i%2?10.4:14.4,i%2?"top":"bottom");
  }else if(pkg==="cm"){
    width=904;height=240;kind="cm";
    for(let i=0;i<count;i++)pin(i,4+92*Math.floor(i%100/2)/49,(i<100?15:75)+(i%2)*10,i%2?"bottom":"top");
  }else if(pkg==="pico"){
    kind="pico";width=362;height=162;
    for(let i=0;i<count;i++)pin(i,5+90*(i<20?19-i:i-20)/19,i<20?7:93,i<20?"top":"bottom");
  }else if(pkg==="logical"||pkg==="esp-header"){
    const n=Math.ceil(count/2);
    width=298;height=Math.max(130,70+22*n);kind="logical";
    for(let i=0;i<count;i++)pin(i,i<n?3:97,(61+22*(i%n))/height*100,i<n?"left":"right");
  }else if(count&&/^([TU]?F?|V|U|L)*QF|^LQFP/.test(pkg)&&count%4<=1&&pairs.every(([pos])=>/^\d+$/.test(pos))){
    kind="quad";const n=Math.floor(count/4);width=height=Math.max(218,n*17+66);
    pairs.sort((a,b)=>Number(a[0])-Number(b[0]));
    for(let i=0;i<count;i++){
      const side=Math.floor(i/n);
      const advance=key==="stm32f103c8t6"?18.5+(i%n)*63/(n-1):10+(i%n)*80/(n-1);
      const [x,y,edge]=[[4,advance,"left"],[advance,96,"bottom"],[96,100-advance,"right"],[100-advance,4,"top"],[50,50,"right"]][side];
      pin(i,x,y,edge);
    }
  }else if(count&&/^(TSSOP|SO|DIP)/.test(pkg)){
    kind="dip";width=168;height=Math.max(134,20*count/2+20);
    pairs.sort((a,b)=>Number(a[0])-Number(b[0]));
    for(let i=0;i<count;i++)pin(i,i<count/2?5:95,9+82*(i<count/2?i:count-i-1)/(count/2-1),i<count/2?"left":"right");
  }else if(count){
    const matrix=pairs.map(([pos])=>pos.match(/^([A-Z]+)(\d+)$/));
    if(matrix.every(Boolean)){
      const rows=[...new Set(matrix.map(m=>m[1]))].sort((a,b)=>a.length-b.length||a.localeCompare(b));
      const n=Math.max(...matrix.map(m=>Number(m[2])));
      kind="balls";width=Math.max(240,n*22+60);height=Math.max(212,rows.length*22+60);
      for(const [i,m] of matrix.entries())pin(i,9+82*(Number(m[2])-1)/Math.max(1,n-1),10+80*rows.indexOf(m[1])/Math.max(1,rows.length-1),m[2]*2<=n?"left":"right");
    }else{
      // Multiple banks or nonstandard lead positions: logical grid, preserve every pad ID.
      kind="matrix";const n=Math.ceil(Math.sqrt(count));width=height=Math.max(226,n*24+45);
      for(let i=0;i<count;i++)pin(i,8+84*(i%n)/(n-1),9+82*Math.floor(i/n)/(n-1),i%n<n/2?"left":"right");
    }
  }
  const layout={width,height,ratio:width/height,contacts,kind};
  layouts.set(cacheKey,layout);return layout;
 }
 const all=rows.map(([key,name,category,pkg,index,alias,tool,photo,controller,source,variants])=>{
  if(!env[key]){
    if(/^MSP430/i.test(name))env[key]=["ccs","ew430"];
    else if(/^PIC32M/i.test(name))env[key]=["xc32"];
    else if(/^FE310/i.test(name))env[key]=["rv"];
    else if(/^(RK35|T153|i\.MX (8M Nano|93)|STM32MP)/i.test(name))env[key]=["bsp"];
    else if(controller&&category.startsWith("RP2040")&&!tool)env[key]=["pico","arm"];
    else if(/^gd32vf103/i.test(name))env[key]=["nuclei","rv"];
    else if(/^mimxrt1/.test(key)||/^i\.MX RT1/i.test(name))env[key]=["mcux",...compatible.arm];
    else if(category.startsWith("Renesas RA")||/^ra[02468]/.test(key)||/^R7FA/i.test(key))env[key]=["fsp",...compatible.arm];
    else if(key==="stm32f103c8t6")env[key]=[...compatible.stm,"stmduino","platformio"];
    else if(tool)env[key]=compatible[tool];
  }
  const layout=makeLayout(index,pkg,key),kind=layout.kind;
  const note=key==="at89s52"?"Microchip · 40 引脚 PDIP 顶视图":kind==="cm"?"双连接器逻辑图 · 以官方脚号 1–200 接线":variants?.length?"选择具体封装可直接接线，也可以添加系列卡片":category.startsWith("Renesas RA · ")&&index>=0?"瑞萨数据手册 · 按脚号接线":category.startsWith("GD32 · ")&&index>=0?"兆易创新数据手册 · 按脚号接线":category.includes("KiCad · ")?
    (kind==="matrix"||kind==="balls"?"KiCad 端子表 · 按位号接线，布局为示意":"KiCad 封装引脚图"):category.includes("引脚参照")?"参考引脚 · 存储占用与保留脚请核对具体版本":pkg==="QFN"?"乐鑫 QFN 引脚图":kind==="pending"?"引脚待核对 · 可自定义端子":kind==="logical"?"逻辑接线图 · 不表示实物顺序":kind==="matrix"?"逻辑焊盘图 · 依位号接线":kind==="balls"?"焊球坐标图 · 按位号接线":kind==="pi"?"GPIO 排针 · 按物理编号接线":kind==="pico"?"40 针排针图":"ST 封装引脚图";
  return {key,name,category,tags:alias?alias.split(" "):[],...layout,controller:!!controller,extended:true,source,variants,
    diagram:!photo,generated:!!photo,photoSet:photo?"controllers":"",layout:"wide",note,
    src:photo?"/parts/"+key+".webp":"/diagrams/"+key+".svg"};
 });
 return all;
}

export function packageSVG(m,overlay=false){
 const esc=s=>String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;");
 const {width:w,height:h,contacts,kind}=m;
 const shapes=[];
 const rect=(x,y,width,height,fill,rx=0)=>shapes.push('<rect x="'+x+'" y="'+y+'" width="'+width+'" height="'+height+'" rx="'+rx+'" fill="'+fill+'"/>');
 const circle=(x,y,r,fill)=>shapes.push('<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+fill+'"/>');
 const text=(x,y,str,size,fill="#f6f9ff",anchor="middle")=>shapes.push('<text x="'+x+'" y="'+y+'" text-anchor="'+anchor+'" fill="'+fill+'" font-family="Arial,Microsoft YaHei,sans-serif" font-size="'+size+'">'+esc(str)+'</text>');
 const pitch=w/100;
 if(kind==="pi"){
  if(!overlay){
   rect(6,5,w-12,h-10,"#167456",17);rect(18,70,74,66,"#bbc8ce",4);rect(149,104,107,94,"#b1c0c8",9);
   rect(157,112,91,78,"#dce4ea",7);rect(350,40,93,65,"#c4d1de",3);rect(350,112,93,65,"#c4d1de",3);rect(335,206,108,69,"#a9bfd1",4);
   for(const [x,y] of [[27,29],[308,29],[27,265],[308,265]]){circle(x,y,11,"#dbbd60");circle(x,y,7,"white")}
   text(w*.43,h*.80,m.name,14);
  }
  rect(w*.116,h*.084,contacts.length/2*w*.027+w*.009,m.key==="pi4"?h*.091:h*.087,"#18222c",3);
 }else if(kind==="cm"){
  rect(3,3,w-6,h-6,"#126f52",14);
  for(const y of [22,166])rect(23,y,w-46,52,"#263639",6);
  text(w/2,125,m.name+"  ·  2 × 100",22);
  for(const [x,y,str] of [[46,96,"1 / 2"],[w-55,96,"99 / 100"],[58,152,"101 / 102"],[w-58,152,"199 / 200"]])text(x,y,str,14);
 }else if(kind==="pico"){
  rect(1,1,w-2,h-2,"#107c5c",6);rect(7,50,54,59,"#cbd5df",3);rect(125,49,66,66,"#243442",4);text(w*.72,85,"Pico",15);
 }else if(kind==="pending"||kind==="logical"){
  rect(1,1,w-2,h-2,"#c8d9ef",13);rect(2,2,w-4,h-4,"#f7fbff",12);
  text(w/2,kind==="pending"?54:28,m.name,Math.min(14,Math.max(8,(w-26)/(m.name.length*.75))),"#16385c");
  if(!contacts.length)text(w/2,h*.67,m.variants?.length?m.variants.length+" 种具体封装":"引脚待核对",13,"#617690");
 }else if(kind==="balls"||kind==="matrix"){
  rect(0,0,w,h,"#243548",10);circle(12,12,5,"#ecf4ff");text(w/2,17,m.name,12);
 }else{
  if(!overlay){
   rect(w*.105,h*.105,w*.79,h*.79,"#14212c",7);rect(w*.125,h*.125,w*.75,h*.75,"#344456",6);
   circle(w*.18,h*.18,5,"#16202e");text(w/2,h*(contacts.length%4===1?.34:.48),m.name,Math.min(17,w*.9/m.name.length));text(w/2,h*(contacts.length%4===1?.66:.61),m.category.split(" · ").at(-1),12,"#b2c2d3");
  }else{
   for(const [x,y,ww,hh] of [[0,0,14.8,100],[85.2,0,14.8,100],[0,0,100,13.6],[0,82.4,100,17.6]])rect(x*pitch,y*pitch,ww*pitch,hh*pitch,"white");
  }
 }
 contacts.forEach(([name,xx,yy,pos,side])=>{
   const x=xx*w/100,y=yy*h/100;
   if(kind==="quad"&&xx===50&&yy===50)rect(x-13,y-13,26,26,"url(#metal)",3);
   else if(kind==="quad"||kind==="dip"){
    const lead=kind==="quad"?(overlay?14:8):18;
    if(side==="left"||side==="right")rect(side==="left"?x-4:x-w*lead/100,y-4,w*lead/100+4,8,"url(#metal)",1.6);
    else rect(x-4,side==="top"?y-4:y-h*lead/100,8,h*lead/100+4,"url(#metal)",1.6);
    if(!overlay&&pos==="1")circle(x+9,y,3,"#1d9aff");
   }else if(kind==="logical")text(side==="left"?x+10:x-10,y+4,(pos?pos+" ":"")+name,Math.min(11,177/(name.length+3)),"#183653",side==="left"?"start":"end");
   else if(kind==="pi")rect(x-3.1,y-3.1,6.2,6.2,"#eec775",.7);
   else {circle(x,y,6,"#c09b54");circle(x,y,3.4,"#faebbd")}
 });
 return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'"><defs><linearGradient id="metal" x2="1" y2="1"><stop stop-color="#65707e"/><stop offset=".52" stop-color="#f3f8fa"/><stop offset="1" stop-color="#8795a3"/></linearGradient></defs>'+shapes.join("")+'</svg>';
}
