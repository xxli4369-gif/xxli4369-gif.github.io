// WebRTC is user initiated. Peers only receive the capabilities the owner grants.
const MAX = 3 * 1024 * 1024,
  CHUNK = 10000;
const base64 = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const token = () => base64(crypto.getRandomValues(new Uint8Array(18)));
async function pack(sdp) {
  const data = new Blob([sdp]).stream().pipeThrough(new CompressionStream("gzip"));
  return base64(new Uint8Array(await new Response(data).arrayBuffer()));
}
async function unpack(text) {
  if (!/^[\w-]{1,7500}$/.test(text)) throw Error("配对码格式无效");
  const bytes = Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (v) => v.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip")).getReader();
  const decoder = new TextDecoder();
  let s = "";
  try {
    while (true) {
      const { done, value } = await stream.read();
      if (done) break;
      s += decoder.decode(value);
      if (s.length > 30000) throw Error("配对信息过长");
    }
  } finally {
    stream.cancel().catch(() => {});
  }
  if (!s.startsWith("v=0") || !s.includes("m=application") || /m=(video|audio)/.test(s))
    throw Error("仅接受数据会话");
  return s;
}
async function local(pc) {
  await pc.setLocalDescription();
  if (pc.iceGatheringState !== "complete")
    await new Promise((resolve) => {
      const tid = setTimeout(resolve, 3500);
      pc.onicegatheringstatechange = () => {
        if (pc.iceGatheringState === "complete") {
          clearTimeout(tid);
          resolve();
        }
      };
    });
  return pack(pc.localDescription.sdp);
}
export function linkDevices(api, ui) {
  const { root, serialize, monitorSnapshot, renderRemoteControls } = api;
  const { view, esc, box, say, library, close } = ui,
    host = view("link"),
    q = (s) => host.querySelector(s);
  host.innerHTML = `<h2>多端协同</h2><p>在电脑建立连接，手机或平板扫码加入。同一可信 Wi-Fi 下效果更好。保持两端页面开启。</p>
    <section data-hosts class="kit-sessions"></section>
    <section data-watch hidden class="kit-card">
      <div class="kit-line"><strong data-session></strong><button data-leave>断开</button></div>
      <p data-peer-note role="status"></p>
      <div data-live></div><div data-pad class="kit-control"></div>
      <div data-mirror hidden><h3>同步项目</h3><p data-doc-info></p>
        <div data-mini></div>
        <details><summary>程序草稿</summary><pre></pre></details>
        <div class="kit-line"><button class="go" data-take>在本机继续实验</button><button data-copy-project>保存副本</button></div></div>
    </section>
    <section data-connect>
      <div class="kit-grid">
        <section><h3>快速配对</h3><p>一个二维码。使用 PeerJS 公共信令与 Google STUN 协商连接，会交换网络地址。项目通过加密数据通道直传。</p><button class="go" data-quick>生成邀请</button></section>
        <section><h3>同网离线配对</h3><p>无需第三方信令。手机扫邀请后，电脑再扫描或粘贴手机的回执。网络需允许设备互访。</p><button data-manual>生成离线邀请</button></section>
      </div>
      <div class="kit-card" data-invite hidden><div class="kit-line"><b data-kind></b><button data-cancel-pair>取消邀请</button></div>
        <div data-qr></div><p data-help></p>
        <div class="kit-line"><input readonly data-url aria-label="邀请或回执"><button data-copy>复制</button></div></div>
      <div class="kit-card"><h3>加入或提交回执</h3><p>只打开可信的邀请。配对后请向对方核对四位确认码。公开场合不要分享二维码。</p>
        <textarea rows="2" maxlength="9000" aria-label="粘贴配对信息" placeholder="粘贴邀请链接或回执" data-link-join-text></textarea>
        <div class="kit-line"><button data-scan>扫码</button><button data-link-join>解析配对信息</button></div>
        <video muted playsinline hidden></video>
        <div data-consent hidden><p></p><button class="go" data-accept>确认加入</button></div>
      </div>
      <button data-existing>实物 BLE 与原有遥控面板 →</button>
    </section><p data-link-msg role="status"></p>`;
  const note = (t) => (q("[data-link-msg]").textContent = t);
  const sessions = new Set();
  let pending = null,
    guest = null,
    invitation = null,
    scanner = null,
    seq = 0,
    timeout;
  let projectVersion = 0;
  const revoke = () => root.dispatchEvent(new Event("simulation-revoke"));
  const mark = () => {
    projectVersion++;
  };
  for (const type of ["studio-edit", "studio-ink"]) root.addEventListener(type, mark);
  function badge() {
    ui.button.classList.toggle("is-live", sessions.size > 0);
    box.querySelector(".kit-badge").textContent = sessions.size ? "已连接 " + sessions.size + " 台" : "";
  }
  function stopScan() {
    if (scanner) {
      scanner.getTracks().forEach((t) => t.stop());
      scanner = null;
    }
    q("video").hidden = true;
    q("[data-scan]").textContent = "扫码";
  }
  function cancel() {
    clearTimeout(timeout);
    stopScan();
    seq++;
    const tmp = pending;
    pending = null;
    tmp?.close();
    q("[data-invite]").hidden = true;
    q("[data-url]").value = "";
    q("[data-qr]").replaceChildren();
    q("[data-consent]").hidden = true;
    invitation = null;
  }
  function guard(fn) {
    return async () => {
      try {
        await fn();
      } catch (e) {
        note(e.message || "连接未成功，请检查浏览器与网络。");
      }
    };
  }
  function disconnect(s, reason = "连接已断开") {
    if (!sessions.delete(s)) return;
    if (s.control) revoke();
    clearTimeout(s.drag);
    clearInterval(s.timer);
    s.row?.remove();
    s.close();
    s.buffer = "";
    s.doc = null;
    if (s === guest) {
      guest = null;
      q("[data-connect]").hidden = false;
      q("[data-watch]").hidden = true;
      q("[data-mirror]").hidden = true;
      q("[data-pad]").replaceChildren();
      q("[data-pad]").layoutKey = null;
      q("[data-live]").replaceChildren();
      q("[data-mini]").replaceChildren();
      q("pre").textContent = "";
    }
    badge();
    note(reason);
  }
  function permit(s) {
    const row = ui.create(
      "section",
      "kit-card",
      `<div class="kit-line"><b>设备 · 确认码 ${s.code}</b><button data-drop>断开</button></div>
      <p>先核对另一台设备上的数字，再授予权限。共享项目包含程序、批注与自定义器件，请先移除密钥和个人资料。</p>
      <div class="kit-line"><button data-view-only>允许查看读数</button><button data-grant-control disabled>允许遥控</button><button data-sync disabled>共享项目</button></div><p data-state>等待你授权</p>`,
    );
    q("[data-hosts]").append(row);
    s.row = row;
    const sub = (k) => row.querySelector(k),
      control = sub("[data-grant-control]"),
      sync = sub("[data-sync]");
    sub("[data-drop]").onclick = () => disconnect(s);
    const update = () => {
      control.textContent = s.control ? "撤销遥控" : "允许遥控";
      sync.textContent = s.sync ? "停止同步" : "共享项目";
      sub("[data-state]").textContent =
        "正在共享读数" + (s.control ? " · 可遥控" : "") + (s.sync ? " · 实时同步项目" : "");
      s.send({ type: "grants", control: s.control, sync: s.sync });
    };
    sub("[data-view-only]").onclick = (e) => {
      s.view = true;
      e.target.hidden = true;
      control.disabled = sync.disabled = false;
      update();
    };
    control.onclick = () => {
      s.control = !s.control;
      if (!s.control) {
        clearTimeout(s.drag);
        revoke();
      }
      update();
    };
    sync.onclick = () => {
      if (!s.sync && !confirm("允许这台设备接收并保存整个项目及后续修改吗？对方已保存的副本无法远程删除。"))
        return;
      s.sync = !s.sync;
      s.version = -1;
      update();
    };
    ui.open("link");
  }
  function tick(s) {
    if (!s.view || !s.host || !sessions.has(s)) return;
    const snap = monitorSnapshot();
    s.send({
      type: "live",
      board: snap.board,
      status: snap.status,
      fields: snap.fields.slice(0, 12).map((f) => f.map((v) => String(v).slice(0, 160))),
      controls: s.control ? snap.controls : [],
    });
    if (!s.sync || s.version === projectVersion) return;
    s.version = projectVersion;
    const doc = JSON.stringify(serialize());
    if (doc.length > MAX || new Blob([doc]).size > MAX) {
      s.row.querySelector("[data-state]").textContent = "项目超过 3 MB，请改用文件交接。";
      s.send({ type: "oversize" });
      return;
    }
    for (let i = 0; i < doc.length; i += CHUNK)
      s.send({ type: "chunk", start: i === 0, body: doc.slice(i, i + CHUNK), end: i + CHUNK >= doc.length });
  }
  function sendControl(id, value) {
    if (!guest?.control) return;
    guest.send({ type: "control", id, value });
  }
  function mirror(doc) {
    q("[data-mirror]").hidden = false;
    q("[data-doc-info]").textContent =
      doc.name +
      " · " +
      doc.parts.length +
      " 个器件 · " +
      doc.wires.length +
      " 条导线 · " +
      (doc.ink?.length || 0) +
      " 笔批注 · " +
      new Date().toLocaleTimeString("zh-CN");
    q("pre").textContent = doc.drafts
      .map(([name, code]) => name + "\n" + code)
      .join("\n\n")
      .slice(0, 30000);
    const area = q("[data-mini]");
    area.replaceChildren();
    const items = doc.parts
      .slice(0, 45)
      .map((p) => ({ ...p, m: api.models.get(p.key) }))
      .filter((p) => p.m);
    if (!items.length) return;
    const image = ui.create("div", "kit-mirror", "");
    area.append(image);
    const x = Math.min(...items.map((p) => p.x)) - 16,
      y = Math.min(...items.map((p) => p.y)) - 16;
    const W = Math.max(...items.map((p) => p.x + (p.m.width || 140))) - x + 16,
      H = Math.max(...items.map((p) => p.y + (p.m.height || 140))) - y + 16;
    const points = new Map();
    for (const p of items) {
      const w = p.m.width || 140,
        h = p.m.height || 140,
        el = document.createElement(p.m.src ? "img" : "small");
      if (p.m.src) {
        el.src = p.m.src;
        el.alt = p.m.name;
      } else el.textContent = p.m.name;
      el.style.cssText =
        "left:" +
        (100 * (p.x - x)) / W +
        "%;top:" +
        (100 * (p.y - y)) / H +
        "%;width:" +
        (100 * w) / W +
        "%;height:" +
        (100 * h) / H +
        "%";
      image.append(el);
      for (const [pin, u, v] of p.m.contacts)
        points.set(p.id + ":" + pin, [p.x + (w * u) / 100, p.y + (h * v) / 100]);
    }
    image.style.aspectRatio = W + "/" + H;
    image.style.width = "min(100%," + Math.round((230 * W) / H) + "px)";
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", [x, y, W, H].join(" "));
    image.append(svg);
    const plot = (pts, color) => {
      const line = document.createElementNS(svg.namespaceURI, "polyline");
      line.setAttribute("points", pts.map((p) => p.join(",")).join(" "));
      line.setAttribute("stroke", color);
      line.setAttribute("fill", "none");
      line.setAttribute("stroke-width", "3");
      svg.append(line);
    };
    for (const [l, r] of doc.wires) {
      const a = points.get(l),
        b = points.get(r);
      if (a && b) plot([a, [a[0], b[1]], b], "#1476dd");
    }
    for (const s of api.readInk(doc.ink)) plot(s.points, s.color);
  }
  function incoming(s, raw) {
    if (typeof raw !== "string" || raw.length > 72000 || !sessions.has(s)) return;
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (!m || typeof m !== "object") return;
    if (s.host) {
      if (m.type === "control" && s.control && typeof m.id === "string" && Number.isInteger(m.value)) {
        // Always deliver the final slider value and stop command after a rapid gesture.
        if (performance.now() - s.last < 38 && m.value !== 0) {
          clearTimeout(s.drag);
          s.drag = setTimeout(() => incoming(s, raw), 45);
          return;
        }
        clearTimeout(s.drag);
        s.last = performance.now();
        const detail = { id: m.id, value: m.value, ok: false };
        root.dispatchEvent(new CustomEvent("simulation-command", { detail }));
        s.send({ type: "ack", ok: detail.ok });
      }
      return;
    }
    const status = q("[data-peer-note]");
    if (m.type === "hello" && /^\d{4}$/.test(m.code)) {
      q("[data-session]").textContent = "确认码 " + m.code;
      status.textContent = "等待对方核对数字并授权。";
    }
    if (m.type === "grants") {
      s.control = m.control === true;
      s.sync = m.sync === true;
      if (!s.control) {
        q("[data-pad]").replaceChildren();
        q("[data-pad]").layoutKey = null;
      }
      if (!s.sync) {
        s.doc = null;
        s.buffer = "";
        q("[data-mirror]").hidden = true;
        q("pre").textContent = "";
        q("[data-mini]").replaceChildren();
      }
      q("[data-pad]").hidden = !s.control;
      status.textContent = (s.control ? "已获遥控授权" : "只读模式") + (s.sync ? " · 接收项目中" : "");
    }
    if (m.type === "ack") status.textContent = m.ok ? "指令已应用" : "指令无效，请检查仿真运行状态。";
    if (m.type === "oversize") {
      s.doc = null;
      q("[data-mirror]").hidden = true;
      status.textContent = "项目过大，暂时只能同步读数。";
    }
    if (m.type === "live" && Array.isArray(m.fields) && Array.isArray(m.controls)) {
      const live = q("[data-live]");
      live.replaceChildren();
      const title = document.createElement("strong");
      title.textContent = String(m.board) + " · " + m.status;
      live.append(title);
      for (const f of m.fields.slice(0, 12))
        if (Array.isArray(f)) {
          const el = document.createElement("p");
          el.textContent = f.slice(0, 2).join("　");
          live.append(el);
        }
      if (s.control)
        renderRemoteControls(
          q("[data-pad]"),
          m.controls
            .slice(0, 32)
            .filter(
              (c) =>
                c &&
                typeof c.id === "string" &&
                typeof c.name === "string" &&
                Number.isFinite(c.value) &&
                Number.isInteger(c.max) &&
                ["drive", "switch", "range", "connect"].includes(c.kind),
            ),
          sendControl,
        );
    }
    if (m.type === "chunk" && s.sync && typeof m.body === "string") {
      if (m.start) s.buffer = "";
      if (s.buffer.length + m.body.length > MAX) {
        disconnect(s, "项目超出接收限制。");
        return;
      }
      s.buffer += m.body;
      if (m.end) {
        try {
          const doc = JSON.parse(s.buffer);
          api.checked(doc);
          s.doc = doc;
          mirror(doc);
        } catch {
          s.doc = null;
          q("[data-mirror]").hidden = true;
          status.textContent = "项目未通过结构检查，已拒绝接收。";
        } finally {
          s.buffer = "";
        }
      }
    }
  }
  function connected(p, channel, hosting) {
    if (p !== pending || sessions.size >= 4) {
      channel.close();
      return;
    }
    clearTimeout(timeout);
    pending = null;
    stopScan();
    const s = {
      host: hosting,
      view: false,
      control: false,
      sync: false,
      version: -1,
      buffer: "",
      last: -100,
      code: String(crypto.getRandomValues(new Uint16Array(1))[0] % 10000).padStart(4, "0"),
      close: () => {
        channel.close();
        p.close();
      },
      send: (data) => {
        try {
          channel.send(JSON.stringify(data));
        } catch {
          disconnect(s);
        }
      },
    };
    sessions.add(s);
    cancel();
    badge();
    note("");
    if (p.pc) {
      channel.onmessage = (e) => incoming(s, e.data);
      channel.onclose = () => disconnect(s);
      p.pc.onconnectionstatechange = () => {
        if (["failed", "closed"].includes(p.pc.connectionState)) disconnect(s);
      };
    } else {
      channel.on("data", (raw) => incoming(s, raw));
      channel.on("close", () => disconnect(s));
      channel.on("error", () => disconnect(s));
      p.peer.disconnect(); // Existing channels keep working, but the invite is single-use.
    }
    if (hosting) {
      permit(s);
      s.send({ type: "hello", code: s.code });
      s.timer = setInterval(() => tick(s), 360);
    } else {
      guest = s;
      q("[data-watch]").hidden = false;
      q("[data-connect]").hidden = true;
      q("[data-session]").textContent = "连接完成";
      q("[data-peer-note]").textContent = "请等待授权";
    }
  }
  function begin(p) {
    pending = p;
    timeout = setTimeout(() => {
      if (pending === p) {
        cancel();
        note("配对已过期，请在同一网络重新生成邀请。");
      }
    }, 180000);
  }
  async function showCode(text, title, desc) {
    q("[data-kind]").textContent = title;
    q("[data-help]").textContent = desc;
    q("[data-invite]").hidden = false;
    q("[data-url]").value = text;
    const area = q("[data-qr]");
    area.replaceChildren();
    try {
      await library("qr");
      if (text !== q("[data-url]").value) return;
      const qr = window.qrcode(0, "M");
      qr.addData(text);
      qr.make();
      area.innerHTML = qr.createSvgTag({ cellSize: 3, margin: 12, scalable: true });
    } catch {
      area.textContent = "二维码生成失败，请复制配对信息。";
    }
    q("[data-invite]").scrollIntoView({ block: "nearest" });
  }
  const inviteURL = (key) => location.origin + "/create#" + key;
  async function quick(id) {
    cancel();
    const step = seq;
    note("正在协商直连，若信令服务不可用，请选择离线配对。");
    await library("peer");
    if (step !== seq) return;
    const name = "xc-" + token();
    const peer = new Peer(name, {
      secure: true,
      config: { iceServers: [{ urls: "stun:stun.l.google.com:19302" }] },
    });
    const p = { peer, close: () => peer.destroy() };
    begin(p);
    const accept = (c) => {
      c.on("open", () => connected(p, c, !id));
      c.on("error", () => {
        if (pending === p) note("无法连接对方，请重新配对。");
      });
    };
    peer.on("connection", (c) => {
      if (id) c.close();
      else accept(c);
    });
    peer.on("error", () => {
      if (pending === p) {
        cancel();
        note("快速配对不可用，请改用同网离线配对。");
      }
    });
    peer.on("open", () => {
      if (pending !== p) return;
      if (id) accept(peer.connect(id, { reliable: true, serialization: "raw" }));
      else
        showCode(
          inviteURL("pair=" + name),
          "扫码加入",
          "单次有效，3 分钟内配对。在另一台设备上打开此链接并确认加入。",
        );
      note(id ? "正在连接对方…" : "等待另一台设备加入。");
    });
  }
  async function manual(offer) {
    cancel();
    note("正在收集同网连接信息…");
    const pc = new RTCPeerConnection({ iceServers: [] }),
      p = { pc, close: () => pc.close() };
    begin(p);
    const listen = (ch) => {
      ch.onopen = () => connected(p, ch, !offer);
    };
    if (offer) {
      pc.ondatachannel = (e) => listen(e.channel);
      await pc.setRemoteDescription({ type: "offer", sdp: await unpack(offer) });
    } else listen(pc.createDataChannel("studio"));
    const sdp = await local(pc);
    if (pending !== p) return;
    note("同网配对中。网络隔离或浏览器限制可能阻止连接。");
    await showCode(
      offer ? "answer=" + sdp : inviteURL("offer=" + sdp),
      offer ? "回执 · 给发起端" : "同网邀请 · 第一步",
      offer
        ? "让发起端扫码读取本回执，或将下方回执粘贴给发起端。"
        : "另一台设备扫码并确认，随后在本机扫描或粘贴对方回执。",
    );
  }
  function receive(text) {
    const [kind, data] = text.trim().split("#").at(-1).split("=");
    if (kind === "answer" && pending?.pc) {
      const p = pending;
      unpack(data)
        .then((sdp) => p.pc.setRemoteDescription({ type: "answer", sdp }))
        .then(() => note("已提交回执，等待直连…"))
        .catch(() => note("回执无效，请重新生成邀请。"));
      return;
    }
    if (!((kind === "pair" && /^xc-[\w-]{24}$/.test(data)) || (kind === "offer" && /^[\w-]{30,7500}$/.test(data))))
      return note("配对信息不完整，或已不是本次邀请。");
    if (sessions.size) return note("当前设备已在共享，请先断开。");
    cancel();
    invitation = { kind, data };
    const c = q("[data-consent]");
    c.hidden = false;
    c.querySelector("p").textContent =
      kind === "pair"
        ? "使用 PeerJS 公共信令与 Google STUN 交换网络地址，仅与可信设备配对。"
        : "同网直连将向对方提供本机网络连接信息。只与可信设备配对。";
    c.scrollIntoView({ block: "nearest" });
  }
  q("[data-manual]").onclick = guard(() => manual());
  q("[data-quick]").onclick = guard(() => quick());
  q("[data-accept]").onclick = guard(() =>
    invitation.kind === "offer" ? manual(invitation.data) : quick(invitation.data),
  );
  q("[data-link-join]").onclick = () => receive(q("[data-link-join-text]").value);
  q("[data-cancel-pair]").onclick = () => {
    cancel();
    note("邀请已取消");
  };
  q("[data-copy]").onclick = async () => {
    const input = q("[data-url]");
    input.select();
    try {
      await navigator.clipboard.writeText(input.value);
      note("已复制，请私下交给另一台设备。");
    } catch {
      note("配对信息已选中，请手动复制。");
    }
  };
  q("[data-leave]").onclick = () => disconnect(guest);
  q("[data-scan]").onclick = guard(async () => {
    if (scanner) {
      stopScan();
      return;
    }
    await library("read-qr");
    const v = q("video"),
      canvas = document.createElement("canvas"),
      ctx = canvas.getContext("2d", { willReadFrequently: true });
    const stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: "environment" } },
      audio: false,
    });
    scanner = stream;
    if (!box.open || host.hidden) {
      stopScan();
      return;
    }
    v.hidden = false;
    v.srcObject = stream;
    q("[data-scan]").textContent = "关闭相机";
    await v.play();
    const check = () => {
      if (scanner !== stream) return;
      canvas.width = v.videoWidth;
      canvas.height = v.videoHeight;
      if (canvas.width && canvas.height) {
        ctx.drawImage(v, 0, 0);
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const match = jsQR(data.data, data.width, data.height);
        if (match) {
          stopScan();
          receive(match.data);
          return;
        }
      }
      setTimeout(check, 220);
    };
    check();
  });
  q("[data-copy-project]").onclick = () => {
    if (guest?.doc) Academy.download(guest.doc.name + ".json", JSON.stringify(guest.doc), "application/json");
  };
  q("[data-take]").onclick = guard(() => {
    if (
      !guest?.doc ||
      !confirm("断开同步并打开当前项目副本？本机未保存的工作会丢失。请先导出原项目，接续后需重新运行。")
    )
      return;
    Academy.handoff(guest.doc);
  });
  q("[data-existing]").onclick = () => {
    close();
    ui.q("[data-monitor-toggle]").click();
  };
  box.addEventListener("switch", (e) => {
    if (e.detail !== "link") stopScan();
  });
  addEventListener("pagehide", () => {
    cancel();
    for (const s of [...sessions]) disconnect(s);
  });
  return { receive };
}
