import "server-only";
import path from "node:path";
import { createWorker, OEM } from "tesseract.js";
import { parseOcr } from "./ocr";

let reading = false;
export async function readInvoiceImage(buffer: Buffer) {
  if (reading) throw new Error("OCR_BUSY");
  reading = true;
  try {
    const worker = await createWorker("eng", OEM.LSTM_ONLY, {
      langPath: path.join(process.cwd(), "node_modules/@tesseract.js-data/eng/4.0.0_best_int"),
      cacheMethod: "none",
      errorHandler: () => console.warn("OCR_WORKER_FAILED"),
    });
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const result = await Promise.race([
        worker.recognize(buffer),
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("OCR timeout")), 25000);
        }),
      ]);
      const fields = parseOcr(result.data.text);
      return Object.keys(fields.fieldQuotes).length ? fields : null;
    } finally {
      clearTimeout(timer);
      await worker.terminate();
    }
  } finally {
    reading = false;
  }
}
