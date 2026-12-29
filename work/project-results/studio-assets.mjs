// Public assets are explicitly allowlisted. Never serve node_modules as a directory.
export const studioAssets = new Map([
  ...[
    "studio-kit.js",
    "studio-link.js",
    "studio-sight.js",
    "studio-coach.js",
    "studio-routing.js",
    "studio-pin-planner.js",
    "studio-firmware.js",
    "studio-pen.js",
    "studio-kit.css",
    "studio-vision-index.json",
  ].map((n) => [n, n]),
  ...Object.entries({
    "qr.js": "qrcode-generator/dist/qrcode.js",
    "read-qr.js": "jsqr/dist/jsQR.js",
    "peer.js": "peerjs/dist/peerjs.min.js",
    "ocr.js": "tesseract.js/dist/tesseract.min.js",
    "ocr-worker.js": "tesseract.js/dist/worker.min.js",
    "ocr-core.js": "tesseract.js-core/tesseract-core-lstm.wasm.js",
    "eng.traineddata.gz": "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
    "peer-license.txt": "peerjs/LICENSE",
    "jsqr-license.txt": "jsqr/LICENSE",
    "ocr-license.txt": "tesseract.js/LICENSE.md",
    "ocr-worker-license.txt": "tesseract.js/dist/worker.min.js.LICENSE.txt",
    "ocr-lib-license.txt": "tesseract.js/dist/tesseract.min.js.LICENSE.txt",
    "ocr-core-license.txt": "tesseract.js-core/LICENSE",
  }).map(([name, file]) => ["studio-assets/" + name, "node_modules/" + file]),
]);
export const assetType = (name) =>
  name.endsWith(".js")
    ? "text/javascript; charset=utf-8"
    : name.endsWith(".css")
      ? "text/css; charset=utf-8"
      : name.endsWith(".json")
        ? "application/json"
        : name.endsWith(".gz")
          ? "application/gzip"
          : "text/plain; charset=utf-8";
