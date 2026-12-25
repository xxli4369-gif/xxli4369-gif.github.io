// Build a read-only GitHub Pages edition of 芯创工坊.
//
// The full site is a Node.js application with accounts and cloud projects.
// GitHub Pages can only serve static files, so this export keeps the portal
// and all browser-side simulations while replacing the account API with a
// guest-mode response. It is meant for the user site at
// https://<account>.github.io/ (root-relative URLs in the app rely on that).
//
// Usage: node work/build-github-pages.mjs [output-directory]
import { copyFile, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const work = path.dirname(fileURLToPath(import.meta.url));
const results = path.join(work, "project-results");
const output = path.resolve(process.argv[2] || path.join(work, ".github-pages-build"));

if (output === work || output === results || output === path.dirname(work)) {
  throw new Error("Refusing to clean an unsafe output directory: " + output);
}

await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });

async function copy(relative, destination = relative) {
  const target = path.join(output, destination);
  await mkdir(path.dirname(target), { recursive: true });
  await copyFile(path.join(results, relative), target);
}

async function write(relative, contents) {
  const target = path.join(output, relative);
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, contents);
}

// Files served directly by work/project-results/server.mjs, excluding the
// private admin console.
const runtimeFiles = [
  "brand.svg", "portal-board.webp", "portal.css", "vault.js", "controllers.js",
  "library-index.js", "catalog.json", "site.css", "stage.css", "world.css",
  "stage.js", "stage-view.js", "stage-model.js", "stage-map.js", "world.js",
  "world-view.js", "world-model.js", "world-physics.js", "rapier.mjs",
  "three.module.min.js", "results-view.js", "results-view.css", "publish.js",
  "viewer.js", "assistant-provider.js", "RAPIER-LICENSE.txt", "THREE-LICENSE.txt",
  "KICAD-LICENSE.txt", "ESP-LICENSE.txt", "ST-LICENSE.txt",
];
await Promise.all(runtimeFiles.map((name) => copy(name)));

// Portal HTML is also used by the GitHub Pages "pages" routes. GitHub redirects
// directory URLs to a trailing slash, so patch the exported JS (not the app
// source) to accept both /explore and /explore/.
const originalPortal = await readFile(path.join(results, "portal.html"), "utf8");
let portal = originalPortal.replace(
  "</head>",
  '  <link rel="stylesheet" href="/static-demo.css">\n</head>',
).replace(
  "<body>",
  '<body>\n<div class="static-demo-banner" role="note"><strong>GitHub Pages 静态预览</strong><span>可体验接线与仿真；登录、云端保存和在线 AI 问答需运行完整 Node 服务。</span></div>',
);
let portalScript = await readFile(path.join(results, "portal.js"), "utf8");
const pageExpression = 'const page=location.pathname.slice(1)||"home";';
if (!portalScript.includes(pageExpression)) throw new Error("portal.js page rule changed; update the Pages adapter.");
portalScript = portalScript.replace(
  pageExpression,
  'const route=location.pathname.replace(/\\/+$/,"").split("/").pop();const page=!route||route==="index.html"?"home":route.replace(/\\.html$/,"");',
);
const activeRule = "if(n.pathname===location.pathname)n.setAttribute";
if (!portalScript.includes(activeRule)) throw new Error("portal.js active-route rule changed; update the Pages adapter.");
portalScript = portalScript.replace(
  activeRule,
  'if(n.pathname.replace(/\\/$/,"")===(location.pathname.replace(/\\/index\\.html$/,"").replace(/\\/$/,"")||"/"))n.setAttribute',
);
await write("portal.js", portalScript);
await write("static-demo.css", ".static-demo-banner{background:#eff6ff;color:#294363;font-size:13px;line-height:1.6;padding:8px 4%;text-align:center;border-bottom:1px solid #d8e9ff}.static-demo-banner strong{color:#065fee;margin-right:9px}@media(max-width:640px){.static-demo-banner{font-size:12px;text-align:left;padding:8px 5%}}\n");
await write("index.html", portal);
for (const route of ["explore", "library", "projects", "login"]) await write(path.join(route, "index.html"), portal);

// Extensionless routes used by the Node server become static directory pages.
// The simulation code itself is unchanged and resolves its assets from the
// user-site root. Keep this site on <account>.github.io rather than a project
// subpath unless the absolute URLs in the app are changed.
for (const [source, route] of [
  ["create-workbench.html", "create"],
  ["workbench.html", "weather"],
  ["car-workbench.html", "car"],
  ["signal-workbench.html", "signals"],
  ["viewer.html", "ble"],
]) await copy(source, path.join(route, "index.html"));

// Device photos are loaded on demand from /parts/<key>.webp.
const renders = path.join(results, "..", "front-renders");
const webps = (await readdir(renders)).filter((name) => name.endsWith(".webp"));
if (webps.length < 500) throw new Error("Expected the optimized WebP device library in work/front-renders.");
await mkdir(path.join(output, "parts"), { recursive: true });
for (const name of webps) await copyFile(path.join(renders, name), path.join(output, "parts", name));

// The server draws pin diagrams from the controller database on demand. Emit
// the same SVG assets ahead of time so every controller works on static Pages.
const { packageSVG } = await import(pathToFileURL(path.join(results, "controller-models.mjs")).href);
const { extendedModels } = await import(pathToFileURL(path.join(results, "deepseek-assistant.mjs")).href);
await mkdir(path.join(output, "diagrams"), { recursive: true });
await mkdir(path.join(output, "overlays"), { recursive: true });
for (const model of extendedModels) {
  if (!/^[a-z0-9_-]+$/i.test(model.key)) throw new Error("Unexpected controller key: " + model.key);
  await writeFile(path.join(output, "diagrams", model.key + ".svg"), packageSVG(model, false));
  if (model.generated) await writeFile(path.join(output, "overlays", model.key + ".svg"), packageSVG(model, true));
}

// Guest-only responses for the read-only demo. GitHub Pages answers POSTs with
// 405, which the app catches: sharing, sign-in and cloud saving stay disabled.
await write("api/account", JSON.stringify({ mode: "disabled", user: null }));
await write("api/assistant/status", JSON.stringify({ enabled: false }));
await write(".nojekyll", "");
console.log(`GitHub Pages build: ${output} (${webps.length} photos, ${extendedModels.length} controller diagrams)`);
