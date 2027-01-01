// Public assets are explicitly allowlisted. Never serve node_modules as a directory.
export const studioAssets = new Map([
  ...[
    "studio-kit.js",
    "studio-spice.js",
    "studio-spice-core.js",
    "studio-spice-models.js",
    "studio-spice-results.js",
    "studio-spice-worker.js",
    "studio-spice.css",
    "ngspice-notice.txt",
    "studio-link.js",
    "studio-sight.js",
    "studio-coach.js",
    "studio-tutor.js",
    "studio-diagnosis.js",
    "study-room.js",
    "study-bench.js",
    "study-evidence.js",
    "study-trial.js",
    "study-data.js",
    "study-library.js",
    "study-import.js",
    "study-room.css",
    "studio-routing.js",
    "studio-pin-planner.js",
    "studio-firmware.js",
    "studio-pen.js",
    "studio-kit.css",
    "studio-vision-index.json",
  ].map((n) => [n, n]),
  ...Object.entries({
    "ngspice-46.js":"@o.z/ngspice-wasm/ngspice.js",
    "ngspice-license.txt":"@o.z/ngspice-wasm/LICENSE",
    "ngspice-copying.txt":"@o.z/ngspice-wasm/COPYING",
    "qr.js": "qrcode-generator/dist/qrcode.js",
    "pdf.js":"pdfjs-dist/legacy/build/pdf.min.mjs",
    "pdf.worker.js":"pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    "zip.js":"fflate/esm/browser.js",
    "cfb.js":"cfb/dist/cfb.min.js",
    "pdf-license.txt":"pdfjs-dist/LICENSE",
    "zip-license.txt":"fflate/LICENSE",
    "cfb-license.txt":"cfb/dist/LICENSE",
    "chi_sim.traineddata.gz":"@tesseract.js-data/chi_sim/4.0.0_best_int/chi_sim.traineddata.gz",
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
