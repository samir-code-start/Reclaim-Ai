"use client";

import { useEffect, useState } from "react";
import { Minus, Plus } from "lucide-react";

export function InvoiceSource({file, text}: {file: File; text: string}) {
  const [url, setUrl] = useState("");
  const [zoom, setZoom] = useState(100);
  useEffect(() => {
    const local = URL.createObjectURL(file);
    setUrl(local);
    setZoom(100);
    return () => URL.revokeObjectURL(local);
  }, [file]);
  return <div className="mt-4 space-y-3 text-sm">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <strong>Original document</strong>
      <div className="flex items-center gap-2">
        <button aria-label="Zoom out" disabled={zoom <= 50} onClick={() => setZoom(zoom - 25)}><Minus size={16}/></button>
        <button className="w-14 tabular-nums" aria-label="Reset zoom" onClick={() => setZoom(100)}>{zoom}%</button>
        <button aria-label="Zoom in" disabled={zoom >= 300} onClick={() => setZoom(zoom + 25)}><Plus size={16}/></button>
      </div>
    </div>
    {url && <div className="max-h-[56vh] overflow-auto rounded-lg border border-slate-200 bg-slate-50">
      {file.type === "application/pdf" ?
        <iframe title={"Preview: " + file.name} src={url + "#zoom=" + zoom} className="h-[52vh] w-full bg-white"/> :
        // Local object URLs cannot pass through the Next image optimiser.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={"Preview: " + file.name} className="mx-auto max-w-none" style={{width: zoom + "%"}}/>}
    </div>}
    <p className="text-xs text-slate-600">The file and full OCR text are temporary. Keep your original. Saving retains the filename, fingerprint and available source quotes.</p>
    {text && <details open>
      <summary className="cursor-pointer font-medium">Extracted text · check against the original</summary>
      <pre className="mt-2 max-h-44 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs">{text}</pre>
    </details>}
  </div>;
}
