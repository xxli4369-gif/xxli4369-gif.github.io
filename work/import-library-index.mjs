// Rebuild the public Arduino Library Manager lookup from a local registry snapshot.
// Keep only dependency metadata. No library code or archives are sent to a browser.
import { readFile,writeFile } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
const snapshot = new URL(".asset-tools/cache/library_index.json.gz",import.meta.url);
const {libraries} = JSON.parse(gunzipSync(await readFile(snapshot)));
const latest = new Map(), sort=new Intl.Collator("en",{numeric:true});
for(const lib of libraries){
  const old=latest.get(lib.name);
  if(!/^\d+(?:\.\d+)*$/.test(lib.version)||old&&sort.compare(old.version,lib.version)>=0)continue;
  latest.set(lib.name,lib);
}
const headers=Object.create(null),packages=Object.create(null);
for(const [name,lib] of latest){
  for(const h of lib.providesIncludes||[])if(typeof h==="string"&&h.length>0)(headers[h]??=[]).push(name);
  packages[name]=[(lib.dependencies||[]).map(d=>d.name).filter(Boolean),(lib.architectures||[]).join(",")];
}
const output=JSON.stringify({headers,packages}).replaceAll("<","\\u003c");
await writeFile(new URL("project-results/library-index.js",import.meta.url),"window.chipLibraryIndex=JSON.parse("+JSON.stringify(output)+");\n");
console.log(latest.size,"packages",Object.keys(headers).length,"headers",output.length,"characters");
