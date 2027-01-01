import { z } from "zod";
import { parseRupeesToPaise } from "@/engine/format";
import { HISTORY_EVENT_KINDS } from "@/engine/history";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const IsoDateSchema = z
  .string()
  .regex(isoDateRegex, "Expected YYYY-MM-DD UTC date")
  .refine((v) => {
    const [y, m, d] = v.split("-").map(Number);
    if (!y || !m || !d) return false;
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }, "Invalid calendar date");

export const PaiseSchema = z.coerce.number().int().safe().nonnegative();

export const BuyerInputSchema = z.object({
  name: z.string().trim().min(2, "Buyer name is required").max(120),
  email: z.string().trim().email("Valid email required").or(z.literal("")),
  phone: z.string().trim().max(24).optional().default(""),
  gstin: z.string().trim().max(32).optional().default(""),
  unresponsive: z.boolean().optional().default(false),
});

export const InvoiceExtractionSchema = z.object({
  buyerName: z.string().trim().min(1).nullable(),
  invoiceNumber: z.string().trim().min(1).nullable(),
  invoiceDate: IsoDateSchema.nullable(),
  deliveryDate: IsoDateSchema.nullable(),
  acceptanceDate: IsoDateSchema.nullable(),
  principalPaise: z.number().int().safe().nonnegative().nullable(),
  hasWrittenAgreement: z.boolean().nullable(),
  agreedCreditDays: z.number().int().safe().min(0).max(365).nullable(),
  unreadableFields: z.array(z.string()).default([]),
  fieldQuotes: z.record(z.string(), z.string()).default({}),
});

export type InvoiceExtraction = z.infer<typeof InvoiceExtractionSchema>;

// Model output schema: keeps money as raw quoted text so Gemini never does rupee->paise arithmetic.
export const InvoiceExtractionRawSchema = z.object({
  buyerName: z.string().trim().min(1).nullable(),
  invoiceNumber: z.string().trim().min(1).nullable(),
  invoiceDate: IsoDateSchema.nullable(),
  deliveryDate: IsoDateSchema.nullable(),
  acceptanceDate: IsoDateSchema.nullable(),
  principalRaw: z.string().trim().min(1).max(64).nullable().optional().default(null),
  hasWrittenAgreement: z.boolean().nullable(),
  agreedCreditDays: z.number().int().safe().min(0).max(365).nullable(),
  unreadableFields: z.array(z.string()).default([]),
  fieldQuotes: z.record(z.string(), z.string()).default({}),
});

export type InvoiceExtractionRaw = z.infer<typeof InvoiceExtractionRawSchema>;

export function parseRawAmountToPaise(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || /\b(?:lakh|lakhs|lac|lacs|crore|crores|thousand|approx|roughly|k)\b/i.test(trimmed)) {
    return null;
  }
  const stripped = trimmed.replace(/^(?:₹|INR|Rs\.?)\s*/i, "").replace(/\/-$/, "").trim();
  if (!/^(?:\d+|\d{1,3}(?:,\d{2})*,\d{3}|\d{1,3}(?:,\d{3})+)(?:\.\d{1,2})?$/.test(stripped)) {
    return null;
  }
  const parsed = parseRupeesToPaise(stripped.replaceAll(",", ""));
  return parsed !== null && parsed > 0 ? parsed : null;
}

export function normalizeInvoiceExtraction(raw: InvoiceExtractionRaw): InvoiceExtraction {
  const principalPaise = parseRawAmountToPaise(raw.principalRaw);
  const unreadable = [...raw.unreadableFields];
  if (raw.principalRaw && principalPaise === null && !unreadable.includes("principalPaise")) {
    unreadable.push("principalPaise");
  }
  return {
    buyerName: raw.buyerName,
    invoiceNumber: raw.invoiceNumber,
    invoiceDate: raw.invoiceDate,
    deliveryDate: raw.deliveryDate,
    acceptanceDate: raw.acceptanceDate,
    principalPaise,
    hasWrittenAgreement: raw.hasWrittenAgreement,
    agreedCreditDays: raw.agreedCreditDays,
    unreadableFields: unreadable,
    fieldQuotes: raw.fieldQuotes,
  };
}

export const ManualInvoiceSchema = z.object({
  buyerId: z.string().min(1, "Select or create a buyer"),
  invoiceNumber: z.string().trim().min(1, "Invoice number is required").max(60),
  invoiceDate: IsoDateSchema,
  deliveryDate: IsoDateSchema.nullable(),
  acceptanceDate: IsoDateSchema.nullable(),
  principalRupees: z.coerce
    .number()
    .positive("Amount must be greater than 0")
    .max(1_000_000_000, "Amount too large")
    .optional(),
  principalPaise: z.number().int().safe().positive("Amount must be greater than 0").max(100_000_000_000, "Amount too large").optional(),
  hasWrittenAgreement: z.boolean(),
  agreedCreditDays: z.coerce.number().int().safe().min(0).max(365).nullable(),
}).refine((v) => v.principalPaise !== undefined || v.principalRupees !== undefined, {
  message: "Amount must be greater than 0",
});

export const PaymentInputSchema = z.object({
  invoiceId: z.string().min(1),
  buyerId: z.string().min(1),
  amountRupees: z.coerce.number().positive("Payment must be greater than 0").optional(),
  amountPaise: z.number().int().safe().positive("Payment must be greater than 0").optional(),
  paidDate: IsoDateSchema,
  reference: z.string().trim().max(80).optional().default(""),
}).refine((v) => v.amountPaise !== undefined || v.amountRupees !== undefined, {
  message: "Payment must be greater than 0",
});

export const EmailDraftRequestSchema = z.object({
  buyerName: z.string().trim().min(1).max(120),
  supplierName: z.string().trim().min(1).max(120),
  stage: z.coerce.number().int().min(1).max(4),
  channel: z.enum(["email", "whatsapp"]).default("email"),
  totalDueFormatted: z.string().min(1),
  principalFormatted: z.string().min(1),
  interestFormatted: z.string(),
  appointedDueDateDisplay: z.string().min(1),
  daysOverdue: z.coerce.number().int().nonnegative(),
  invoiceNumbers: z.string().min(1),
  invoiceCount: z.coerce.number().int().positive().optional().default(1),
  creditTermsSummary: z.string().max(120).optional().default("MSMED statutory terms"),
  partialPaidFormatted: z.string().optional().default(""),
  lastPaymentDateDisplay: z.string().optional().default(""),
  hasMissingAcceptanceProof: z.boolean().optional().default(false),
  isUnresponsive: z.boolean().optional().default(false),
  customNote: z.string().trim().max(300).optional().default(""),
  hasExposure43Bh: z.boolean(),
  asOfDisplay: z.string().min(1),
  // Strictly non-PII structured counts/booleans from confirmed buyer memory.
  memorySignals: z
    .object({
      overdueCount: z.number().int().nonnegative(),
      missedPromises: z.number().int().nonnegative(),
      keptPromises: z.number().int().nonnegative(),
      hasDispute: z.boolean(),
      priorFollowUps: z.number().int().nonnegative(),
      hasPaymentClaim: z.boolean(),
      recentPayment: z.boolean(),
      recurringLate: z.boolean(),
    })
    .strict()
    .optional(),
});

export type EmailDraftRequest = z.infer<typeof EmailDraftRequestSchema>;

export const LlmDraftOutputSchema = z.object({
  subject: z.string().trim().min(3).max(200),
  templateBody: z.string().trim().min(20).max(4000),
  usedPlaceholders: z.array(z.string()).default([]),
});

export type LlmDraftOutput = z.infer<typeof LlmDraftOutputSchema>;

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024; // 4 MB (fits safely inside Vercel Hobby 4.5 MB body limit)

/**
 * Verifies file header magic bytes match the claimed MIME type for allowed invoice uploads.
 */
export function verifyUploadMagicBytes(bytes: Uint8Array, mimeType: string): boolean {
  if (bytes.length < 4) return false;
  switch (mimeType) {
    case "application/pdf":
      return (
        bytes.length >= 5 &&
        bytes[0] === 0x25 && // %
        bytes[1] === 0x50 && // P
        bytes[2] === 0x44 && // D
        bytes[3] === 0x46 && // F
        bytes[4] === 0x2d // -
      );
    case "image/png":
      return (
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a
      );
    case "image/jpeg":
      return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    case "image/webp":
      return (
        bytes.length >= 12 &&
        bytes[0] === 0x52 && // R
        bytes[1] === 0x49 && // I
        bytes[2] === 0x46 && // F
        bytes[3] === 0x46 && // F
        bytes[8] === 0x57 && // W
        bytes[9] === 0x45 && // E
        bytes[10] === 0x42 && // B
        bytes[11] === 0x50 // P
      );
    default:
      return false;
  }
}

export const HistoryEventSchema = z.object({
  id: z.string().min(1).max(200),
  operationId: z.string().min(1).max(128),
  seq: z.number().int().nonnegative(),
  workspaceRevision: z.number().int().positive().optional(),
  buyerId: z.string().min(1).max(128).nullable(),
  invoiceId: z.string().min(1).max(128).nullable(),
  kind: z.enum(HISTORY_EVENT_KINDS),
  entityId: z.string().min(1).max(200),
  businessDate: IsoDateSchema,
  recordedAt: z.string().datetime({ offset: true }),
  reviewState: z.enum(["pending", "confirmed", "rejected", "archived", "system"]),
  supersedesEventId: z.string().min(1).max(200).nullable(),
  source: z.string().min(1).max(80),
  payload: z.record(z.string(), z.unknown()).refine(
    (obj) => {
      const json = JSON.stringify(obj);
      return Buffer.byteLength(json, "utf8") <= 32768 && !/"data:[^"]+;base64,/i.test(json);
    },
    "History event payload must be <= 32 KB metadata without raw file blobs",
  ),
});

export const HistoryEventArraySchema = z.array(HistoryEventSchema).max(500);

