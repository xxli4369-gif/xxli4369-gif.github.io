import {drawMap} from "./stage-map.js";
import {modes} from "./stage-model.js";
const root = document.getElementById("project-viewer");
const find = (selector) => root.querySelector(selector);
const source = find("[data-view-source]");
const status = find("[data-view-link]");
let lastStage;
const canvas=find("[data-stage-map]");
new ResizeObserver(()=>{if(lastStage)drawMap(canvas,lastStage);}).observe(canvas);
function display(snapshot){
  renderProjectResults(root,snapshot);
  const s=lastStage=snapshot.stage;
  find("[data-stage-live]").hidden=!s;
  if(!s)return;
  find("[data-stage-label]").textContent=s.mode==="world"?"自由场景"+(s.live?" · 联动":" · 搭建"):modes[s.mode]+(s.paused?" · 暂停":s.live?" · 联动":" · 试演");
  find("[data-stage-speed]").textContent=s.mode==="tank"?s.level.toFixed(1)+"%":s.mode==="arm"||s.mode==="flight"?"高度 "+s.h.toFixed(2)+" m":s.mode==="rover"?s.speed.toFixed(2)+" m/s":"实时输出";
  drawMap(canvas,s);
}

async function openStream(id) {
  source.textContent = "Wi‑Fi · 只读查看";
  addEventListener("hashchange",()=>location.reload());
  let permit = new URLSearchParams(location.hash.slice(1)).get("control");
  const controls=find("[data-remote-controls]");
  const feedback=find("[data-command-status]");
  const message=text=>{feedback.hidden=false;feedback.textContent=text;};
  function endPermission(){
    if(!permit)return;
    permit=null;
    controls.hidden=true;
    source.textContent="Wi‑Fi · 只读查看";
    message("遥控权限已失效。需要时请让创建者重新授权。");
  }
  async function command(control,value){
    if(!permit)return;
    message("等待仿真工作台确认…");
    try{
      const response=await fetch("/api/projects/"+id+"/command",{method:"POST",headers:{
        "Content-Type":"application/json",Authorization:"Bearer "+permit
      },body:JSON.stringify({id:control,value}),signal:AbortSignal.timeout(4500)});
      if(!permit)return;
      if(response.status===403||response.status===404){endPermission();return;}
      if(!response.ok)throw new Error();
      message("工作台已接收 · "+new Date().toLocaleTimeString());
    }catch{if(permit)message("未收到确认，请检查工作台是否在线及程序是否运行。");}
  }
  if(permit) {
    try {
      const response=await fetch("/api/projects/"+id+"/verify",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+permit},body:"{}",signal:AbortSignal.timeout(4000)});
      if(!response.ok)endPermission();
    }catch{endPermission();}
  }
  const stream = new EventSource("/api/projects/" + id + "/events");
  stream.addEventListener("revoked",endPermission);
  stream.addEventListener("results",({data}) => {
    const snapshot = JSON.parse(data);
    source.textContent = snapshot.source === "device" ? "Wi‑Fi · 实物上报" : "Wi‑Fi · 仿真联动";
    status.textContent = "已连接 · 实时更新";
    if(permit&&snapshot.source==="simulation"){
      source.textContent="局域网 · 远程仿真";
      renderRemoteControls(controls,snapshot.controls||[],command);
    }else if(snapshot.source==="simulation")source.textContent="Wi-Fi · 只读查看";
    display(snapshot);
  });
  stream.addEventListener("closed",() => {
    stream.close();endPermission();feedback.hidden=true;
    status.textContent = "分享已结束";
    find("[data-monitor-state]").textContent = "已结束";
  });
  stream.addEventListener("error",() => {
    controls.hidden=true;
    status.textContent = stream.readyState === EventSource.CLOSED ? "链接已失效" : "连接中断，正在重连";
    find("[data-monitor-state]").textContent = "连接中断";
  });
  addEventListener("pagehide",() => stream.close(),{once:true});
}

function openBluetooth() {
  source.textContent = "BLE · 附近设备";
  find("[data-ble-controls]").hidden = false;
  const connect = find("[data-ble-connect]");
  const disconnect = find("[data-ble-disconnect]");
  const ids = new Map([
    ["00002a6e-0000-1000-8000-00805f9b34fb",{name:"温度",unit:"°C",decode:(data) => data.getInt16(0,true) / 100, min:-273.15, max:327.67}],
    ["00002a6f-0000-1000-8000-00805f9b34fb",{name:"相对湿度",unit:"%",decode:(data) => data.getUint16(0,true) / 100, min:0, max:100}],
  ]);
  let active;
  let poll;
  let update;
  let events;
  if (!globalThis.isSecureContext || !navigator.bluetooth) {
    connect.disabled = true;
    status.textContent = !isSecureContext ? "BLE 连接需要 HTTPS 或本机 localhost。" :
      "此浏览器无法使用 Web Bluetooth。可用兼容的 Chrome / Edge，或打开 Wi‑Fi 查看链接。";
    return;
  }
  status.textContent = "靠近已开启 BLE 的设备，再开始连接。";

  function release(message) {
    events?.abort();
    clearInterval(poll);
    clearTimeout(update);
    const device = active;
    active = null;
    if (device?.gatt.connected) device.gatt.disconnect();
    connect.disabled = false;
    disconnect.hidden = true;
    find("[data-monitor-state]").textContent = "未连接";
    status.textContent = message;
  }
  disconnect.addEventListener("click",() => release("已断开 BLE 连接。"));
  addEventListener("pagehide",() => release("已断开 BLE 连接。"),{once:true});

  connect.addEventListener("click",async () => {
    connect.disabled = true;
    status.textContent = "正在查找附近设备";
    try {
      const device = await navigator.bluetooth.requestDevice({ filters:[{services:["environmental_sensing"]}] });
      active = device;
      events = new AbortController();
      const options = {signal:events.signal};
      device.addEventListener("gattserverdisconnected",() => release("BLE 已断开，可重新连接。"),options);
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService("environmental_sensing");
      const characteristics = (await service.getCharacteristics()).filter(({uuid}) => ids.has(uuid));
      if (!characteristics.length) throw new Error("No supported readings");
      const values = new Map();
      const history = [];
      const board = device.name || "BLE 环境传感器";
      const polling = [];
      function consume(characteristic,data) {
        if (!data || data.byteLength < 2 || active !== device) return;
        const {name,unit,decode,min,max} = ids.get(characteristic.uuid);
        const value = decode(data);
        if (value < min || value > max) return;
        values.set(name,{name,unit,value});
        clearTimeout(update);
        update = setTimeout(() => {
          const metrics = [...values.values()];
          history.push({at:Date.now(),metrics});
          if (history.length > 60) history.shift();
          display({board,status:"已连接",history,fields:metrics.map(({name,unit,value}) => [name,value+" "+unit])});
        },100);
      }
      for (const characteristic of characteristics) {
        const {notify,indicate,read} = characteristic.properties;
        if (notify || indicate) {
          characteristic.addEventListener("characteristicvaluechanged",({target}) => consume(characteristic,target.value),options);
          await characteristic.startNotifications();
        } else if (read) polling.push(characteristic);
        if (read) consume(characteristic,await characteristic.readValue());
      }
      if (active !== device) return;
      if (polling.length) {
        let reading = false;
        poll = setInterval(async () => {
          if (reading) return;
          reading = true;
          try {
            for (const characteristic of polling) consume(characteristic,await characteristic.readValue());
          } catch {
            if (active === device) release("BLE 读取中断，可重新连接。");
          } finally {
            reading = false;
          }
        },2000);
      }
      status.textContent = "BLE 已连接 · 正在接收温湿度";
      disconnect.hidden = false;
    } catch (error) {
      console.debug("BLE connection",error);
      release(error.name === "NotFoundError" ? "未选择设备，可重新搜索。" : "连接或读取失败，请检查设备的 BLE 服务后重试。");
    }
  });
}

const id = location.pathname.match(/^\/view\/([A-Za-z0-9_-]{24})$/)?.[1];
if (id) openStream(id);
else openBluetooth();
