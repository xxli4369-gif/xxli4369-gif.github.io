  // Only the selected editor can be shared. Do not persist the old source on a code card.
  const programOrigins=new WeakMap();
  function starterSource(){
    return !editor.value.trim()||editor.value.trim()===environments[ide.value]?.source?.trim();
  }
  function programIntent(question,context){
    if(!context||/(?:不要|不用|先不|无需|别)(?:修改|生成|写|改|提供)?(?:代码|程序|固件)|只(?:问|看|要|讲)接线/.test(question))return;
    const explicit=/源码|代码|程序|固件|草稿|编辑区|sketch|烧录文件|填入|写入|编程/i.test(question);
    if(!explicit&&/怎么接线|烧录环境|烧录软件|检查接线|检查画布|如何烧录|硬件清单|导线|器件库|有哪些|使用什么|介绍|原理|选购|你好/.test(question))return;
    if(!explicit&&/需要哪些|清单|怎么接|如何接|怎么连|接线方式|选型|哪些器件|哪些元件|什么库|开发环境/.test(question))return;
    if(/解释|分析|为什么|看懂|读一下|诊断/.test(question)&&!/修改|修复|改成|生成|帮我改|重写/.test(question))return explicit?"inspect":undefined;
    if(!explicit&&!/改|增加|添加|调整|切换|换成|修复|保留|优化|再加|设为|调到|调成|变成|变为|实现|让|画|出现|绘制|我要|我想|显示|亮起|闪烁|转动|停止|控制|每隔|低于|超过|报警|变快|变慢|输出|反转|启动|关闭|打开|播放|发送|接收|采集|编写|调节|速度|频率|阈值|延时|旋转|动画|报错|报数|读数|点亮|运行|测量|倒计时|加上|再来|write|update|modify|change|blink/i.test(question))return;
    return starterSource()||/从零|从头|重写整个|全新程序|不用原|独立示例/.test(question)?"create":"edit";
  }
  function privateSource(source){
    return /sk-[\w-]{16,}|-----BEGIN [\w ]*PRIVATE KEY|(?:password|passwd|pwd|api[_-]?key|secret|token|密码|密钥)\w*\s*(?:=|:|\s)\s*["'][^"'\r\n]+|WiFi\.(?:begin|softAP)\s*\([^,\n]+,\s*["'][^"']+/i.test(source);
  }
  function tryLocalEdit(question,context){
    if(!context||!editor.value)return;
    // A literal edit is unambiguous only if the selected span occurs exactly once.
    const match=question.trim().match(/^(?:请|帮我|请帮我)?(?:把|将)(?:程序中|代码中|原程序里|代码里)?[“「"]([^”」"\n]+)[”」"]\s*(?:替换为|改成|改为|换成)\s*[“「"]([^”」"\n]*)[”」"][。！!]?$/);
    if(!match)return;
    const [,before,after]=match,source=editor.value;
    if(!source.includes(before)||source.indexOf(before)!==source.lastIndexOf(before))
      return {text:"没有找到唯一匹配的位置。请把要改的那一行也放在引号里，例如「把“delay(500);”改成“delay(200);”」。原程序已保留。"};
    return {text:"已在本机替换一处内容，其他代码保持原样。",code:{label:"修改当前程序",content:source.replace(before,()=>after)}};
  }
  function validateCandidate(code,verified){
    if(wrongFileType(code))return "程序语言与 "+code.file+" 不一致";
    const unsafe=localCheck();
    if(unsafe)return unsafe.text;
    const actual=wireCoach?.firmware().verify(code.content);
    if(actual)return actual;
    if(verified){
      const mismatch=verifiedPinWarning(code.content,verified);
      if(mismatch)return mismatch;
    }
    try{
      const config=parseExample(code.content);
      const mismatch=hwChecks(code).issues.find(s=>/画布接 GPIO.*程序指定 GPIO|画布地址为 .*程序指定|与 .* V 电源直连|仅能输入，不能配置为输出/.test(s));
      if(mismatch)return mismatch;
      if(config.kind==="sketch")startSketch(target.value,config,true);
      return "";
    }catch(e){return e.message||"程序无法加载";}
  }
  function sourceChangeSummary(source,content){
    const a=source.split("\n"),b=content.split("\n");
    let first=0,end=0;
    while(first<a.length&&a[first]===b[first])first++;
    if(first===a.length&&first===b.length)return "与当前程序相同";
    while(end<Math.min(a.length,b.length)-first&&a[a.length-1-end]===b[b.length-1-end])end++;
    return "从第 "+(first+1)+" 行开始修改 · "+b.length+" 行";
  }
  function programChanges(code){
    const source=programOrigins.get(code);
    if(!source?.trim()||source===code.content||privateSource(source))return;
    const left=source.split("\n"),right=code.content.split("\n");
    let start=0,end=0;
    while(start<left.length&&left[start]===right[start])start++;
    while(end<Math.min(left.length,right.length)-start&&left[left.length-end-1]===right[right.length-end-1])end++;
    const details=node("details","","assistant-changes");
    details.append(node("summary","对照原程序 · 第 "+(start+1)+" 行起"));
    for(const [title,lines] of [["修改前",left],["修改后",right]]){
      const excerpt=lines.slice(start,lines.length-end);
      const preview=excerpt.length?excerpt.slice(0,18).join("\n")+(excerpt.length>18?"\n… 共 "+excerpt.length+" 行":""):"（空）";
      details.append(node("small",title),node("pre",preview));
    }
    return details;
  }
  async function requestProgram(payload,context,verified,isCurrent){
    const first=await assistantProvider(payload);
    if(!payload.program?.simulate||!first.code?.content||!isCurrent())return first;
    const reason=validateCandidate({...context,...first.code},verified);
    if(!reason||localCheck()||privateSource(first.code.content))return first;
    assistantStatus("首次试运行未通过，正在根据错误修正一次…");
    try{
      const next=await assistantProvider({...payload,program:{...payload.program,failed:first.code.content,error:reason.slice(0,550)}});
      if(!next.code?.content)return {...first,text:next.text||"未能修正此程序。"};
      return {...next,repaired:true};
    }catch{
      return {...first,text:"在线修正未完成。已保留原程序。"};
    }
  }
