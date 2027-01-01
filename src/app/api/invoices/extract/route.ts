import { authorizedSnapshot } from "@/lib/workspace-server";
import { NextResponse } from "next/server";
import { requireServerAuth } from "@/lib/firebase/admin";
import { generateStructuredJson, hasGeminiKey, logAiTelemetry } from "@/lib/llm";
import { reserveAiCall } from "@/lib/rate-limit";
import { isInvoiceReader } from "@/lib/invoice-reader";
import { readInvoiceImage } from "@/lib/local-reader";
import {
  EXTRACTOR_PROMPT_VERSION,
  INVOICE_EXTRACTOR_SYSTEM_PROMPT,
  sanitizeUntrustedFileName,
  wrapUntrustedText,
} from "@/lib/prompts";
import {
  InvoiceExtractionRawSchema,
  MAX_UPLOAD_BYTES,
  normalizeInvoiceExtraction,
  verifyUploadMagicBytes,
  type InvoiceExtraction,
} from "@/lib/schemas";

export const runtime = "nodejs";
export const maxDuration = 60;

const ALLOWED_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export async function GET() {
  const auth = await requireServerAuth();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return NextResponse.json({ configured: hasGeminiKey() }, { headers: { "Cache-Control": "private, no-store" } });
}

function suggestion(source: "ai" | "ocr", model: string, extraction: InvoiceExtraction) {
  const quotes = extraction.fieldQuotes;
  const principalQuote = quotes.principalPaise?.trim() || quotes.principalRaw?.trim();
  if (
    !(extraction.invoiceNumber && quotes.invoiceNumber?.trim()) &&
    !(extraction.invoiceDate && quotes.invoiceDate?.trim() && extraction.principalPaise != null && principalQuote)
  ) {
    return NextResponse.json(
      {
        source: "fallback",
        reason: "INSUFFICIENT_EVIDENCE",
        message: "Could not identify an invoice. Check the file or enter the details manually.",
      },
      { status: 422 },
    );
  }
  return NextResponse.json({
    source,
    model,
    extraction,
    promptVersion: source === "ai" ? EXTRACTOR_PROMPT_VERSION : undefined,
  });
}

export async function POST(req: Request) {
  try {
    const authCheck = await requireServerAuth();
    if (!authCheck.ok) {
      return NextResponse.json(
        { source: "fallback", reason: authCheck.error, message: authCheck.message },
        { status: authCheck.status },
      );
    }

    if (!(await authorizedSnapshot(req, authCheck.user))) {
      return NextResponse.json({ message: "Refresh the workspace before reading this invoice." }, { status: 403 });
    }
    const formData = await req.formData();
    const reader = formData.get("reader") ?? "auto";
    if (!isInvoiceReader(reader)) {
      return NextResponse.json(
        { source: "fallback", message: "Choose an available invoice reader in Settings." },
        { status: 400 },
      );
    }
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { source: "fallback", reason: "MISSING_FILE", message: "No invoice file uploaded." },
        { status: 400 },
      );
    }

    if (!ALLOWED_TYPES.has(file.type)) {
      return NextResponse.json(
        {
          source: "fallback",
          reason: "INVALID_TYPE",
          message: "Supported formats: PDF, PNG, JPEG, WebP.",
        },
        { status: 400 },
      );
    }

    if (file.size === 0 || file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        {
          source: "fallback",
          reason: "FILE_TOO_LARGE",
          message: "File must be non-empty and under 4 MB.",
        },
        { status: 400 },
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (!verifyUploadMagicBytes(buffer, file.type)) {
      return NextResponse.json(
        {
          source: "fallback",
          reason: "INVALID_SIGNATURE",
          message: "File content does not match the declared PDF/image format.",
        },
        { status: 400 },
      );
    }
    const local = async () => {
      const extraction = await readInvoiceImage(buffer);
      return extraction ? suggestion("ocr", "local OCR", extraction) : null;
    };
    if (reader === "local") {
      if (file.type === "application/pdf") {
        return NextResponse.json(
          {
            source: "fallback",
            reason: "LOCAL_PDF",
            message: "Local OCR reads images only. Upload an image, enter details manually or enable Gemini in Settings.",
          },
          { status: 422 },
        );
      }
      return (
        (await local()) ??
        NextResponse.json(
          {
            source: "fallback",
            reason: "UNREADABLE",
            message: "Local OCR could not read this image. Enter invoice details manually.",
          },
          { status: 422 },
        )
      );
    }

    const quota = await reserveAiCall(authCheck.user.uid);
    if (!quota.allowed) {
    if (quota.reason==="STORE_UNAVAILABLE") return Response.json(
      {source:"fallback",reason:"STORE_UNAVAILABLE",message:"Online reader unavailable. Use local tools."},{status:503});
      logAiTelemetry({ route: "/api/invoices/extract", task: "extractor", outcome: "blocked", reason: quota.reason });
      return NextResponse.json(
        {
          source: "fallback",
          reason: "RATE_LIMITED",
          message: "Daily AI extraction limit reached. Read images locally or enter details manually.",
        },
        { status: 429 },
      );
    }

    const dataBase64 = buffer.toString("base64");
    const safeName = sanitizeUntrustedFileName(file.name);
    // Reserve time for the local reader if the model cannot read an image.
    const timeoutMs = Math.min(
      file.type === "application/pdf" ? 55000 : 28000,
      Number(process.env.LLM_REQUEST_TIMEOUT_MS_EXTRACTOR) || 55000,
    );
    const result = await generateStructuredJson({
      task: "extractor",
      systemPrompt: INVOICE_EXTRACTOR_SYSTEM_PROMPT,
      userText: `Extract invoice fields from the attached file. Return null for any missing or unreadable field.\n${wrapUntrustedText("file_name", safeName)}`,
      inlineData: {
        mimeType: file.type,
        dataBase64,
      },
      schema: InvoiceExtractionRawSchema,
      timeoutMs,
      models: reader === "auto" ? undefined : [reader],
      splitDeadline: true,
      maxRetries: 0,
      maxTotalAttempts: 3,
      maxOutputTokens: Number(process.env.LLM_MAX_TOKENS_EXTRACTOR ?? 2048),
      temperature: 0,
    });

    if (!result.ok) {
      logAiTelemetry({
        route: "/api/invoices/extract",
        task: "extractor",
        outcome: "fallback",
        reason: result.reason,
        latencyMs: result.latencyMs,
        fallbackUsed: result.fallbackUsed,
      });
      if (file.type !== "application/pdf") {
        const response = await local();
        if (response) return response;
      }
      return NextResponse.json(
        {
          source: "fallback",
          reason: result.reason,
          message:
            (result.reason === "NO_API_KEY"
              ? "Gemini is not configured."
              : result.reason === "TIMEOUT"
                ? "Gemini timed out."
                : "Gemini could not read this invoice.") + " Try an image or enter details manually.",
        },
        { status: result.reason === "RATE_LIMIT" ? 429 : 503 },
      );
    }

    logAiTelemetry({
      route: "/api/invoices/extract",
      task: "extractor",
      model: result.model,
      outcome: "ok",
      latencyMs: result.latencyMs,
      fallbackUsed: result.fallbackUsed,
    });
    const normalized = normalizeInvoiceExtraction(result.data);
    return suggestion("ai", result.model, normalized);
  } catch (error) {
    if (error instanceof Error && error.message==="OCR_BUSY") {
      return NextResponse.json({source:"fallback",reason:"OCR_BUSY",message:"Image reader busy. Retry shortly."},
        {status:503,headers:{"Retry-After":"3"}});
    }
    return NextResponse.json(
      {
        source: "fallback",
        reason: "SERVER_ERROR",
        message: "AI unavailable — please enter details manually.",
      },
      { status: 500 },
    );
  }
}
