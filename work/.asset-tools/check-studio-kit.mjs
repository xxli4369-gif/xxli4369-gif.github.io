// Exercises the real data channel without a third-party signaling server or API credentials.
import { chromium } from "playwright-core";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createVision } from "../project-results/studio-vision.mjs";

const base = process.env.TEST_BASE || "http://127.0.0.1:8789";
assert.equal(createVision({}).enabled, false);
let requests = 0;
const service = createVision(
  { VISION_API_URL: "https://example.invalid/", VISION_API_KEY: "test", VISION_MODEL: "test" },
  async () => {
    requests++;
    return Response.json({ choices: [{ message: { content: "DHT11" } }] });
  },
);
const payload = { mode: "part", image: "data:image/jpeg;base64,/9j/2Q==" };
await assert.rejects(service.analyze(payload, "demo"), { status: 400 });
assert.equal(requests, 0);
assert.deepEqual(await service.analyze({ ...payload, consent: true }, "demo"), { text: "DHT11" });

const b = await chromium.launch({
  executablePath: process.env.EDGE_PATH || "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  args: ["--disable-gpu"],
});
const errors = [];
function observe(page) {
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url().split("#")[0] + " " + r.status());
  });
}
try {
  async function pairing(p, q, go) {
    const g = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const v = (s) => g.locator(s);
    observe(g);
    p.setDefaultTimeout(13000);
    g.setDefaultTimeout(13000);
    await go("/create?in=pot10k&out=servo");
    await q("[data-start]").click();
    await q(".kit-launch").click();
    await q("[data-manual]").click();
    await q("[data-url]").waitFor();
    let url = await q("[data-url]").inputValue();
    console.log("invitation length", url.length, "qr", await q("[data-qr] svg").count());
    await g.goto(url);
    await v("[data-accept]").click();
    await v("[data-url]").waitFor();
    let answer = await v("[data-url]").inputValue();
    console.log("answer length", answer.length);
    await q("[data-link-join-text]").fill(answer);
    await q("[data-link-join]").click();
    await q("[data-view-only]").waitFor();
    console.log("authorization", await v("[data-session]").textContent(), await v("[data-live]").textContent());
    assert.equal(await v("[data-live]").textContent(), "");
    await q("[data-view-only]").click();
    await v("[data-live] strong").waitFor();
    assert.equal(await v("[data-mirror]").isVisible(), false);
    assert.equal(await v("[data-mirror] pre").textContent(), "");
    console.log("watch", (await v("[data-live]").textContent()).slice(0, 140));
    await q(".kit [data-grant-control]").first().click();
    await v(".kit [data-pad] input").first().waitFor();
    await v(".kit [data-pad] input").first().fill("83");
    await v(".kit [data-pad] input").first().dispatchEvent("change");
    await v("[data-live]").filter({ hasText: "149" }).waitFor();
    assert.equal(await q("[data-level]").first().inputValue(), "83");
    console.log("after", await v("[data-live]").textContent(), await q("[data-level]").first().inputValue());
    p.once("dialog", (d) => d.accept());
    await q("[data-sync]").click();
    await v("[data-mirror]:visible").waitFor();
    console.log("project", await v("[data-doc-info]").textContent());
    await q(".kit [data-grant-control]").first().click();
    await v("[data-pad]").waitFor({ state: "hidden" });
    await q(".kit-close").click();
    await q("[data-start]").click();
    await q("[data-sketch]").fill("void setup(){}\nvoid loop(){delay(555);}");
    await v("[data-mirror] pre").filter({ hasText: "555" }).waitFor({ state: "attached" });
    console.log("synced updated draft");
    g.once("dialog", (d) => d.accept());
    await v("[data-take]").click();
    await v(".device.servo").waitFor();
    console.log("takeover", await v("[data-sketch]").inputValue(), await v(".wires path").count());
    assert.match(await v("[data-sketch]").inputValue(), /555/);
    assert.equal(await v(".wires path").count(), 7);
    await g.close();
  }

  async function ocrtest(p, q, go) {
    await go("/create");
    await q(".kit-launch").click();
    await q('[data-tool="vision"]').click();
    const tmp = await p.evaluate(() => {
      const c = document.createElement("canvas");
      c.width = 920;
      c.height = 290;
      const x = c.getContext("2d");
      x.fillStyle = "white";
      x.fillRect(0, 0, c.width, c.height);
      x.fillStyle = "black";
      x.font = "bold 72px Arial";
      x.fillText("ESP32", 120, 100);
      x.fillText("DHT11", 115, 230);
      return c.toDataURL().split(",")[1];
    });
    await q(".kit-file input")
      .last()
      .setInputFiles({ name: "test.png", mimeType: "image/png", buffer: Buffer.from(tmp, "base64") });
    await p.waitForFunction(
      () =>
        document.querySelector("[data-ocr]").textContent.includes("已提取") ||
        /不可用|超时|手动填写/.test(document.querySelector("[data-ocr]").textContent),
      null,
      { timeout: 24000 },
    );
    console.log(
      await q("[data-ocr]").textContent(),
      await q("[data-view=vision] textarea").inputValue(),
      (await q("[data-candidates]").innerText()).slice(0, 145),
    );
    assert.match(await q("[data-view=vision] textarea").inputValue(), /ESP32/i);
    assert.match(await q("[data-candidates]").innerText(), /ESP32/i);
  }

  async function pentest(p, q, go) {
    await p.setViewportSize({ width: 1000, height: 866 });
    await go("/create?in=clock&out=redled&lab=led&challenge=1");
    await q("[data-back]").click();
    await q(".kit-launch").click();
    await q("[data-tool=pen]").click();
    await q("[data-sketchwire]").click();
    const center = async (sel) => {
      const z = await q(sel).first().boundingBox();
      return [z.x + z.width / 2, z.y + z.height / 2];
    };
    const start = await center('.device.esp [data-pin$=":D18"]'),
      end = await center(".device.resistor220 .pin");
    await p.mouse.move(...start);
    await p.mouse.down();
    await p.mouse.move(...end, { steps: 15 });
    await p.mouse.up();
    console.log("recognized", await q(".kit [data-a]").inputValue(), await q(".kit [data-b]").inputValue());
    await q(".kit [data-attach]").click();
    console.log("nets", await q(".wires path").count());
    await q(".kit-launch").click();
    await q("[data-tool=pen]").click();
    await q("[data-sketchink]").click();
    await p.mouse.move(...end);
    await p.mouse.down();
    await p.mouse.move(end[0] - 125, end[1] + 160, { steps: 20 });
    await p.mouse.up();
    await q(".pen-bar button").last().click();
    console.log("ink", await q(".pen-layer polyline").count());
    await q("[data-files]").click();
    let [dl] = await Promise.all([p.waitForEvent("download"), q("[data-export]").click()]);
    const doc = JSON.parse(readFileSync(await dl.path(), "utf8"));
    console.log("file ink", doc.ink?.length, doc.ink?.[0]?.points.length);
    await go("/create");
    await q("[data-load]").setInputFiles(await dl.path());
    await q(".pen-layer polyline").waitFor({ state: "attached" });
    console.log("reopen", await q(".pen-layer polyline").count());
    assert.ok(doc.ink[0].points.length > 1);
    assert.equal(await q(".pen-layer polyline").count(), 1);
  }

  async function coachtest(p, q, go) {
    await go("/create");
    await q(".kit-launch").click();
    await q('[data-tool="coach"]').click();
    await q("[data-request] input").fill("旋钮控制舵机");
    await q("[data-request] button").click();
    console.log("plan", await q(".kit-pair").count());
    assert.equal(await q(".device").count(), 0);
    await q("[data-build]").click();
    assert.equal(await q(".wires path").count(), 7);
    console.log(
      "built",
      await q(".kit-status").textContent(),
      await q(".device").count(),
      await q(".wires path").count(),
    );
    await q("[data-program]").click();
    console.log("editor", await q(".assistant-source").isVisible());
    await q("[data-file-insert]").click();
    if (await q("[data-assistant-close]").isVisible()) await q("[data-assistant-close]").click();
    await q("[data-start]").click();
    await p.waitForTimeout(250);
    console.log((await q("[data-log]").textContent()).slice(0, 110));
    await q(".kit-launch").click();
    await q("[data-tool=coach]").click();
    for (const sel of ["checkup", "teach", "records", "study"]) {
      await q("[data-" + sel + "]").click();
      assert.ok((await q("[data-answer-box]").innerText()).length > 15);
      if (sel === "records") assert.ok((await q("[data-answer-box] textarea").inputValue()).length > 80);
      console.log(sel, (await q("[data-answer-box]").innerText()).slice(0, 64));
    }
    await q(".kit-close").click();
    await p.setViewportSize({ width: 390, height: 844 });
    await q("[data-assistant-toggle]").click();
  }
  async function wiretest(p, q, go) {
    await go("/create/?collaborate=1");
    await q('[data-tool="vision"]').click();
    await q("[data-mode=diagram]").click();
    const field = q("[data-view=vision] textarea");
    await field.fill("ESP32 OLED\nD18 SDA\nD19 SCL");
    await q(".kit [data-find]").click();
    assert.equal(await q(".kit-pair").count(), 4);
    await q("[data-build]").click();
    assert.equal(await q(".wires path").count(), 4);
    await q("[data-program]").click();
    await q("[data-file-insert]").click();
    const content = await q("[data-sketch]").inputValue();
    console.log("pin override", content.match(/Wire\.begin.+/g));
    assert.match(content, /Wire\.begin\(18,\s*19\)/);
    await go("/create/?collaborate=1");
    await q('[data-tool="vision"]').click();
    await q("[data-mode=diagram]").click();
    await field.fill(
      "ESP32 D18 - OLED SDA\nESP32 D19 - OLED SCL\nESP32 GND - OLED GND\nESP32 3V3 - OLED VCC\nESP32 D4 - DHT11 DATA\nUNKNOWN -- UNKNOWN",
    );
    await q("[data-trace]").click();
    console.log("trace", await q(".kit-pair").count(), (await q("[data-answer-box]").innerText()).slice(0, 130));
    assert.equal(await q(".kit-pair").count(), 5);
    assert.equal(await q(".device").count(), 0);
    await q("[data-build]").click();
    assert.equal(await q(".wires path").count(), 5);
    await q("[data-checkup]").click();
    console.log("check", (await q("[data-answer-box]").innerText()).slice(0, 120));
    assert.match(await q("[data-answer-box]").innerText(), /未识别到有效供电|未检测到与 ESP32 共地/);
  }
  for (const test of [pairing, ocrtest, pentest, coachtest, wiretest]) {
    const p = await b.newPage({ viewport: { width: 1420, height: 888 } });
    p.setDefaultTimeout(14000);
    observe(p);
    await test(
      p,
      (sel) => p.locator(sel),
      (path) => p.goto(new URL(path, base).href),
    );
    assert.deepEqual(errors, []);
    console.log(test.name + " passed");
    await p.close();
  }
} finally {
  await b.close();
}
