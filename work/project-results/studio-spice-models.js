// File identities only. Manufacturer files are fetched directly by the browser.
// No unverified model statements or project-supplied netlists are executed.
const manifest={
  "1n4001rl":["2535302d2890d238056a114fde8caa7eda70509299dc01b4826022b60418559d","D1n4001rl","D"],
  "1n4005":["44037b2485d7aa5aba6c6990b0b9f74ddf3a07dd098af11ce4838a976d43761e","1N4005","D"],
  "1n4148wt":["f96cb71a2bb9de8848f4069cd9f14754b5182ffb39a5c4f05a25d5113784e68c","1N4148WT","X"],
  "1n5817":["384c2fd38e40acb2f094f6b2221cc5e582c26580d31b91001d7867e055645dc7","D1n5817","D"],
  "1n5818":["7fe589002298e196302452d362cb79c315dd744261e4a573b5f0d5f0718433f9","D1n5818","D"],
  "1n5819":["493ee34f39d98e370f3177c030f11da55e9b86da644d53a79cc1bd2a49735f13","D1n5819","D"],
  "1n914":["558f99082a6a9197abf646fd9e54ac12836dcb2f580747c07f16434fc70670c5","D1N914","D"],
  "2n3904":["5608c109b8d68d57798557991cee506661d031916f589325fad5ed10d82ccbf7","Q2n3904","Q"],
  "2n3906":["8d53e9c478e2f6c8c19fadcea97a01d0ed3e3ea7af3299160d1f550ba3080b5b","q2n3906","Q"],
  "2n7002":["5f13b258ad003db135287fcc477a996b736237aff8e690bda443c950ad3a1820","F2N7002","X"],
  "bc547b":["b3a5fca5c9592cf6d3a5cd4530b2066d8909fa87089190b5352c8a10e8c3d23f","Qbc547b","Q"],
  "bss138":["3430c14c9103823af088aeb7682aa4d618816213bab7dbfcf5f2680fa8eb23c7","BSS138/FAI","X"],
  "mmbt3904":["b9e1ef9492f37fd7ad3afeb01b8d101dfe9899db20c1f32ebcf9f18f026f862f","MMBT3904","Q"],
  "mmbt3906":["f365f07ae7a2d4cc5631e871b3011a31ad519fca764b0f2eb9ecc7888e25f17f","MMBT3906","Q"],
  "ss16":["ff38b3f2e16c89381bfd702b4f6f71ccb92af423d60ec119a5df2de404518e96","Dss16","D"],
  "ss32":["4cf77264929727e397a52eced7cafca9164d4b2d6d013ebf5cb0c4ff042f2a02","SS32","D"],
  "ss34":["67e7ae2b231baa4e7e2bb1d0d6d9bb90451c8132f379b9f956f8a3011f754434","SS34","D"],
  "ss36":["4308851c0d840ed0f99f023996079971023a2eb4d0fffe5ab7ad852cefffce0e","SS36","D"],
  "tip122":["8a2e299a08854cc9d78d36589130f95f9481cb3f47219a92b3d088e563fa32fc","TIP122","X"],
  "tip127":["5fd969eaeffc488f38726138cb32fb27e262ec7fa29eecb8c774b9ca05583255","tip127","X"]
};
export const official=key=>Object.hasOwn(manifest,key)?{
  name:key.toUpperCase(),hash:manifest[key][0],card:manifest[key][1],element:manifest[key][2],
  url:"https://www.onsemi.com/download/models/lib/"+key.toUpperCase()+".LIB"
}:null;
export const supported=Object.keys(manifest);
const memory=new Map(),pending=new Map();
export async function verify(key,bytes){
  const spec=official(key);
  if(!spec||bytes.byteLength>65536||!globalThis.crypto?.subtle)throw Error("模型校验需要 HTTPS 或本机安全环境。");
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  if(Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,"0")).join("")!==spec.hash)
    throw Error(spec.name+" 文件与已核验版本不符，已拒绝加载。");
  const content=new TextDecoder().decode(bytes);
  memory.set(key,content);return content;
}
async function obtain(key,local){
  const spec=official(key);
  const cacheKey="xc.spice."+spec.hash;
  if(!local){
    if(memory.has(key))return memory.get(key);
    try{
      const encoded=localStorage.getItem(cacheKey);
      if(encoded)return await verify(key,Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)));
    }catch{}
  }
  let bytes;
  if(local)bytes=await local.arrayBuffer();
  else{
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),9000);
    try{
      const response=await fetch(spec.url,{credentials:"omit",referrerPolicy:"no-referrer",signal:controller.signal});
      if(!response.ok)throw Error("HTTP "+response.status);
      bytes=await response.arrayBuffer();
    }catch{throw Error("无法从 onsemi 下载 "+spec.name+"，可从官网另存 .LIB 文件后导入。")}
    finally{clearTimeout(timeout)}
  }
  const text=await verify(key,bytes);
  try{localStorage.setItem(cacheKey,btoa(String.fromCharCode(...new Uint8Array(bytes))))}catch{}
  return text;
}
export function loadModel(key,file){
  if(file)return obtain(key,file);
  if(!pending.has(key))pending.set(key,obtain(key).finally(()=>pending.delete(key)));
  return pending.get(key);
}
export function modelCard(key,temp){
  const spec=official(key),name="xc"+key;
  const lines=memory.get(key).split(/\r?\n/).map(l=>l.trim()).filter(l=>l&&!l.startsWith("*"));
  if(spec.element!=="X"){
    if(key==="mmbt3904")lines.unshift(".MODEL MMBT3904 NPN");
    const text=lines.join(" ").replace(/\s+\+\s*/g," ").replace(/\s*=\s*/g,"=");
    const head=text.match(/^\.model\s+(\S+)\s+(d|npn|pnp)\b/i);
    if(!head||head[1]!==spec.card)throw Error("模型声明不匹配 "+key);
    return {name,element:spec.element,definition:".model "+name+text.slice(head[0].length-head[2].length-1)};
  }
  // Select the electrical subcircuit, excluding separate thermal networks.
  const ix=lines.findIndex(l=>l.split(/\s+/)[1]===spec.card&&/^\.subckt /i.test(l));
  const end=lines.findIndex((l,i)=>i>ix&&/^\.ends\b/i.test(l));
  if(ix<0||end<0)throw Error("找不到已核验的子电路 "+spec.name);
  let body=lines.slice(ix+1,end).join("\n");
  if(key==="2n7002"||key==="bss138"){
    // Evaluate the manufacturer's TEMP expressions at the requested ambient.
    const mos=key==="2n7002";
    const kp=mos?1.022-.0319*temp:.685-.0014*temp;
    if(kp<=0)throw Error(spec.name+" 的原厂温度表达式在当前温度下得到非正 KP，拒绝外推。请改用 25 °C。");
    const vto=mos?2.10*(1.016-.00064*temp):1.3*(1.05-.002*temp);
    const bv=mos?60*(.980625+.000775*temp):50*(.979+.00084*temp);
    body=body.replace(/VTO=\{.*?\}\s+KP=\{.*?\}\s*$/m,"VTO="+vto+" KP="+kp)
      .replace(/BV=\{.*?\}\}/,"BV="+bv);
  }
  if(key==="1n4148wt")body=body.replace(/\.model (MDR\w*) RES /ig,".model $1 R ").replace(/^(R\w* \d+ \d+) (MDR\w*) (\S+)$/gm,"$1 $3 $2");
  if(/[{}]/.test(body))throw Error("不支持的原厂模型表达式 "+key);
  return {name,element:"X",definition:[".subckt "+name+" "+lines[ix].split(/\s+/).slice(2).join(" "),body,".ends "+name].join("\n")};
}
export async function prepare(parts,policy="auto"){
  const needed=[...new Set(parts.filter(p=>p.wired.length&&!p.custom&&official(p.key)).map(p=>p.key))];
  const loaded=new Set(),errors=new Map();
  if(policy!=="generic")await Promise.all(needed.map(async key=>{
    try{await loadModel(key);loaded.add(key)}
    catch(e){if(policy==="required")throw e;errors.set(key,e.message)}
  }));
  return {loaded,errors};
}
