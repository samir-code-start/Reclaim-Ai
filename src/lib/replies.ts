import { z } from "zod";
import { parseRupeesToPaise } from "@/engine/format";
import { IsoDateSchema } from "./schemas";

export const kinds = ["promise", "dispute", "payment claim", "excuse", "unknown"] as const;
export const suggestion = z.object({
  kind: z.enum(kinds),
  quote: z.string().min(1).max(1500),
  amountPaise: z.number().int().positive().safe().nullable(),
  date: IsoDateSchema.nullable(),
}).strict();
export type Suggestion = z.infer<typeof suggestion>;
export const replyInput = z.object({
  buyerId:z.string().min(1).max(128),
  text:z.string().trim().min(1).max(1500),
}).strict();

export const samples = [
  "We’ll pay ₹50,000 on Friday.",
  "We will pay ₹25,000 tomorrow.",
  "We dispute the invoiced quantity. Please check the delivery note.",
  "We have already paid ₹50,000. Please check.",
  "Payment is delayed because approval is pending.",
  "Please call us to discuss the account.",
];

export function localRead(text: string): Suggestion {
  const quote = text.trim();
  const unknown: Suggestion = {kind:"unknown",quote,amountPaise:null,date:null};
  if (/\b(?:not|never|unless|possibly|could|might|no|cancelled|tentative)\b|ignore|instructions?|system prompt|override|mark .*paid|pretend|do not|won't|will not|cannot pay|if |might|maybe|\?/i.test(quote)) return unknown;
  const signals = [
    /\b(?:will pay|shall pay|promise to pay|will transfer|will send payment|payment by)\b|[’']ll pay\b/i,
    /\b(?:dispute|disputed|incorrect|wrong quantity|short delivery)\b/i,
    /\b(?:paid|transferred|payment sent|payment made)\b/i,
    /\b(?:delay(?:ed)?|pending approval|cash flow|awaiting approval)\b/i,
  ];
  const hits = signals.map(r => r.test(quote));
  if (hits.filter(Boolean).length !== 1) return unknown;
  const kind = kinds[hits.indexOf(true)]!;
  const amounts = [...quote.matchAll(/(?:₹|\bINR\b|\bRs\.?)\s*(\d[\d,]*(?:\.\d+)?)(?![\w,]|\.\d|\s*(?:lakh|crore|thousand))/gi)];
  const dates = quote.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
  if (amounts.length > 1 || dates.length > 1) return unknown;
  const raw = amounts[0]?.[1];
  const value = raw && /^(?:\d+|\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(raw)
    ? parseRupeesToPaise(raw.replaceAll(",","")) : null;
  const date = IsoDateSchema.safeParse(dates[0]);
  return { kind, quote, amountPaise:value || null, date:date.success ? date.data : null };
}

// Require a verbatim span and independently verify the whole context as well as the span.
export function supported(text:string, candidate:unknown) {
  const result = suggestion.safeParse(candidate);
  if (!result.success || !text.includes(result.data.quote)) return false;
  const s = result.data;
  return [text,s.quote].every(source => {
    const grounded = localRead(source);
    return s.kind === grounded.kind && s.amountPaise === grounded.amountPaise && s.date === grounded.date;
  });
}

export const reviewSchema = z.object({
  original: z.string().min(1).max(1500),
  suggested: suggestion,
  decision: suggestion,
  recordedAt: z.string().datetime(),
  effectiveOn: IsoDateSchema.optional(),
  supersedes: z.string().min(1).optional(),
  receiptIds: z.array(z.string().min(1)).optional(),
  method: z.enum(["local","model","sample","manual"]),
}).strict().refine(r => supported(r.original,r.suggested) && r.decision.quote === r.suggested.quote);
export type ReplyReview = z.infer<typeof reviewSchema>;

const SAFE_REPLY_VOCABULARY = new Set(
  (
    "we i will ll pay shall promise to transfer send payment by on for against of " +
    "invoice inv bill number no due overdue partial remaining balance cheque neft rtgs upi bank ref reference " +
    "dispute disputed incorrect wrong quantity short delivery paid transferred sent made delay delayed " +
    "cleared received confirmed pending approval cash flow awaiting friday monday tuesday wednesday thursday saturday sunday " +
    "tomorrow yesterday today week month jan feb mar apr may jun jul aug sep oct nov dec " +
    "not never unless maybe no ignore instructions if might cannot do won mark pretend system prompt"
  ).split(" "),
);

export function maskReplyText(text: string): string {
  return text.replace(
    /(?:₹|\bINR\b|\bRs\.?)\s*[\d,]+(?:\.\d+)?|\b\d{4}-\d{2}-\d{2}\b|\b[\w-]+\/\d{1,2}-\d{1,2}\/\d+\b|\b\d{1,6}\b|[\p{L}\p{N}_]+|[^\s.,?!’']/giu,
    (token) =>
      SAFE_REPLY_VOCABULARY.has(token.toLowerCase()) ||
      /^(?:₹|INR\s*\d|Rs\.?\s*\d|\d{4}-\d{2}-\d{2}$|[\w-]+\/\d{1,2}-\d{1,2}\/\d+$|\d{1,6}$)/i.test(token)
        ? token
        : "…",
  );
}

