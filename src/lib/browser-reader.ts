import { parseOcr } from "./ocr";

export async function readImage(file: File, signal: AbortSignal) {
  const { createWorker, OEM } = await import("tesseract.js");
  signal.throwIfAborted();
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: "/ocr/worker.min.js",
    corePath: "/ocr/tesseract-core-lstm.wasm.js",
    langPath: "/ocr",
    workerBlobURL: false,
    errorHandler: () => console.warn("OCR_WORKER_FAILED"),
  });
  const stop = () => { void worker.terminate(); };
  signal.addEventListener("abort", stop, {once:true});
  try {
    signal.throwIfAborted();
    const result = await worker.recognize(file);
    return { fields: parseOcr(result.data.text), text: result.data.text };
  } finally {
    signal.removeEventListener("abort",stop);
    await worker.terminate();
  }
}
