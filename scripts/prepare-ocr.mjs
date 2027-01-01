import { copyFileSync, mkdirSync } from "node:fs";
import { basename } from "node:path";

mkdirSync("public/ocr", { recursive: true });
for (const file of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js/dist/worker.min.js.LICENSE.txt",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract.js-core/LICENSE",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
]) copyFileSync("node_modules/" + file, "public/ocr/" + basename(file));
