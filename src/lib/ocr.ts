import { parseRupeesToPaise } from "@/engine/format";
import { IsoDateSchema, InvoiceExtractionSchema } from "./schemas";

export function parseOcr(text: string) {
  const fieldQuotes: Record<string,string> = {};
  function read(field: string, pattern: RegExp) {
    const m = text.match(pattern);
    if (!m?.[1]) return null;
    fieldQuotes[field] = m[0].trim();
    return m[1].trim();
  }
  function date(field: string, label: string) {
    const raw = read(field, new RegExp(label + "\\s*Date\\s*[:.]?\\s*(\\d{4}-\\d{2}-\\d{2}|\\d{1,2}[- /](?:[a-z]{3}|\\d{1,2})[- /]\\d{4})", "i"));
    if (!raw) return null;
    const [d,m,y] = raw.split(/[- /]/);
    const month = y?.length===4 && /^\d+$/.test(m ?? "") ? Number(m) : "jan feb mar apr may jun jul aug sep oct nov dec".split(" ").indexOf(m?.toLowerCase() ?? "") + 1;
    const value = month ? [y,String(month).padStart(2,"0"),d?.padStart(2,"0")].join("-") : raw;
    const result = IsoDateSchema.safeParse(value);
    return result.success ? result.data : null;
  }
  const total = read("principalPaise", /\b(?:grand total|invoice total|total payable)\s*:?\s*(?:rs\.?|inr|₹)?\s*([\d,]+(?:\.\d{1,2})?)(?=\s|$)/i)
    ?? read("principalPaise", /\b(?:net total|total amount)\s*:?\s*(?:rs\.?|inr|₹)?\s*([\d,]+(?:\.\d{1,2})?)(?=\s|$)/i);
  const days = read("agreedCreditDays", /(?:payment terms\s*:?\s*)?net\s+(\d{1,3})\s*days?/i);
  const noAgreement = read("hasWrittenAgreement", /(no written agreement)/i);
  const written = !noAgreement && read("hasWrittenAgreement", /(written agreement|\(written\)|\(PO [^)]+\))/i);
  const fields = {
    buyerName: read("buyerName", /(?:bill\s*to|buyer)\s*:?\s*([^\r\n]+)/i),
    invoiceNumber: read("invoiceNumber", /invoice\s*(?:no\.?|number|#)\s*:?\s*([a-z0-9/-]+)/i),
    invoiceDate: date("invoiceDate","invoice"),
    deliveryDate: date("deliveryDate","delivery"),
    acceptanceDate: date("acceptanceDate","acceptance"),
    principalPaise: total ? parseRupeesToPaise(total.replaceAll(",","")) : null,
    hasWrittenAgreement: noAgreement ? false : written ? true : null,
    agreedCreditDays: days && !noAgreement && Number(days)<=365 ? Number(days) : null,
  };
  return InvoiceExtractionSchema.parse({...fields, fieldQuotes,
    unreadableFields: Object.entries(fields).filter(([k,v]) => v === null &&
      !(k === "agreedCreditDays" && noAgreement)).map(([k]) => k)});
}
