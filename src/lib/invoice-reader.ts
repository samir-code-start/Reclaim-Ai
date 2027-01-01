export const invoiceReaders = {
  auto: "Automatic · Gemini with model fallback",
  "gemini-3.5-flash-lite": "Gemini 3.5 Flash Lite",
  "gemini-3.1-flash-lite": "Gemini 3.1 Flash Lite",
  local: "Local OCR only · images",
} as const;

export type InvoiceReader = keyof typeof invoiceReaders;
export function isInvoiceReader(value: unknown): value is InvoiceReader {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(invoiceReaders, value);
}
