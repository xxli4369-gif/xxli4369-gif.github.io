// Rebuild after adding front photos. 10 x 10 RGB descriptors for coarse, local matching.
import sharp from "sharp";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
const root = join(import.meta.dirname, "..");
const entries = JSON.parse(await readFile(join(root, "project-results/catalog.json"), "utf8")).filter(
  (r) => r[3] === 1,
);
const index = {};
for (const [key] of entries) {
  const img = sharp(join(root, "front-renders", key + ".webp"))
    .flatten({ background: "white" })
    .toColourspace("srgb");
  const {
    data,
    info: { width: w, height: h },
  } = await img.resize(180, 180, { fit: "inside" }).raw().toBuffer({ resolveWithObject: true });
  let x0 = w,
    x1 = 0,
    y0 = h,
    y1 = 0;
  for (let i = 0; i < w * h; i++) {
    if (Math.min(...data.subarray(i * 3, i * 3 + 3)) > 196) continue;
    const x = i % w,
      y = Math.floor(i / w);
    x0 = Math.min(x, x0);
    y0 = Math.min(y, y0);
    x1 = Math.max(x, x1);
    y1 = Math.max(y, y1);
  }
  if (x1 <= x0 || y1 <= y0) continue;
  const rgb = await sharp(data, { raw: { width: w, height: h, channels: 3 } })
    .extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 })
    .resize(10, 10, { fit: "fill" })
    .raw()
    .toBuffer();
  index[key] = [+((x1 - x0 + 1) / (y1 - y0 + 1)).toFixed(3), rgb.toString("base64")];
}
await writeFile(join(root, "project-results/studio-vision-index.json"), JSON.stringify(index) + "\n");
console.log("Indexed", Object.keys(index).length);
