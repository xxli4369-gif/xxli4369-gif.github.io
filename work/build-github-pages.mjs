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
import { studioAssets } from "./project-results/studio-assets.mjs";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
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
  "brand.svg", "portal-board.svg", "portal.css", "academy.css", "academy.js","mcu-tracks.js","pcb-course.js","study-pages.js","study-coach.js","study-coach.css","bench-guide.js","pcb-engine.js","pcb-design.js","pcb-fab.js","pcb-tools.js","pcb-editor.js","pcb-editor.css", "portal.js", "vault.js", "controllers.js",
  "library-index.js", "catalog.json", "site.css", "stage.css", "world.css",
  "stage.js", "stage-view.js", "stage-model.js", "stage-map.js", "world.js",
  "world-view.js", "world-model.js", "assembly.js","modeling.js","mesh-tools.js","solid-csg.js","cad-review.js","mates.js","world-physics.js", "rapier.mjs",
  "three.module.min.js", "results-view.js", "results-view.css", "publish.js",
  "viewer.js", "assistant-provider.js", "RAPIER-LICENSE.txt", "THREE-LICENSE.txt",
  "KICAD-LICENSE.txt", "ESP-LICENSE.txt", "ST-LICENSE.txt",
];
await Promise.all(runtimeFiles.map((name) => copy(name)));
// The Pages action checks out a clean repository. Install only locked production dependencies.
if([...studioAssets.values()].some(file=>file.startsWith("node_modules/")&&!existsSync(path.join(results,file)))){
  const flags=["ci","--ignore-scripts","--no-audit","--no-fund","--omit=dev"];
  const options={cwd:results,stdio:"inherit"};
  if(process.platform==="win32")execFileSync(process.execPath,[path.join(path.dirname(process.execPath),"node_modules/npm/bin/npm-cli.js"),...flags],options);
  else execFileSync("npm",flags,options);
}
await Promise.all([...studioAssets].map(([url,file])=>copy(file,url)));

// The static edition uses file-based projects and a public assistant endpoint.
// A separate network failure for this tiny module used to leave visitors in offline mode.
const assistantSource=await readFile(path.join(results,"assistant-provider.js"),"utf8");
if(/<\/script/i.test(assistantSource))throw Error("Unexpected script terminator in assistant module.");
const assistantTag='<script type="module" src="/assistant-provider.js"></script>';
async function page(name){
  const html=await readFile(path.join(results,name),"utf8");
  if(name.endsWith("-workbench.html")&&!html.includes(assistantTag))throw Error("Assistant entry missing in "+name);
  return html.replace('<html lang="zh-CN">','<html lang="zh-CN" data-pages>')
    .replace(assistantTag,()=>'<script type="module" async data-public-assistant>'+assistantSource+'</script>')
    .replace('src="/study-pages.js"','src="/study-pages.js?v=pcb1"');
}
const portal=await page("portal.html");
await write("index.html",portal);
for(const route of ["explore","library","projects","login","learn","lab","team","profile"])
  await write(path.join(route,"index.html"),portal);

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
]) await write(path.join(route,"index.html"),await page(source));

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
// Public Q&A uses the HTTPS Worker directly. No pretend chat API on Pages.
await write(".nojekyll", "");
console.log(`GitHub Pages build: ${output} (${webps.length} photos, ${extendedModels.length} controller diagrams)`);
