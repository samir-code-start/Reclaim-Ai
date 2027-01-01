import { engineSettings } from "@/lib/store";
import { authorizedSnapshot } from "@/lib/workspace-server";
import { computeBuyerCase, todayIstIso } from "@/engine";
import { buildDraftContext } from "@/lib/draft-context";
import { buildBuyerMemory } from "@/engine/memory";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireServerAuth } from "@/lib/firebase/admin";
import { generateStructuredJson, logAiTelemetry } from "@/lib/llm";
import { reserveAiCall } from "@/lib/rate-limit";
import { DRAFTER_PROMPT_VERSION, buildEmailDraftPrompt } from "@/lib/prompts";
import { EmailDraftRequestSchema } from "@/lib/schemas";
import { renderPrincipalDraft } from "@/lib/templates";

export const runtime = "nodejs";
export const maxDuration = 30;

const choice = z.object({ request: z.enum(["date", "schedule", "reconcile", "promise_followup", "dispute_check"]) }).strict();

export async function POST(req: Request) {
  const auth = await requireServerAuth();
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  const parsed = EmailDraftRequestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "INVALID_REQUEST" }, { status: 400 });
  const input = parsed.data;
  const state = await authorizedSnapshot(req, auth.user);
  const buyer = state?.buyers.find((b) => encodeURIComponent(b.id) === req.headers.get("x-reclaim-buyer"));
  if (!state || !buyer) return NextResponse.json({ error: "Workspace unavailable" }, { status: 403 });
  const current = computeBuyerCase(
    buyer,
    state.invoices,
    state.payments,
    state.profile,
    state.settings.asOfOverride ?? todayIstIso(),
    engineSettings(state),
  );
  const memory = buildBuyerMemory(
    current,
    state.historyEvents ?? [],
    state.facts ?? [],
    current.asOf,
  );
  const expected = EmailDraftRequestSchema.safeParse(
    buildDraftContext(
      current,
      state.profile.name,
      input.channel,
      input.customNote,
      input.memorySignals ? memory.draftSignals : undefined,
    ),
  );
  if (!expected.success || JSON.stringify(expected.data) !== JSON.stringify(input)) {
    return NextResponse.json({ error: "Review current buyer records" }, { status: 409 });
  }
  const standard = renderPrincipalDraft(input);
  if (input.channel === "whatsapp") {
    return NextResponse.json({ ...standard, source: "fallback", label: "WhatsApp template" });
  }

  const quota = await reserveAiCall(auth.user.uid);
  if (!quota.allowed) {
    if (quota.reason==="STORE_UNAVAILABLE") return Response.json(
      {source:"fallback",reason:"STORE_UNAVAILABLE",message:"Online reader unavailable. Use local tools."},{status:503});
    logAiTelemetry({ route: "/api/drafts/email", task: "drafter", outcome: "blocked", reason: quota.reason });
    return NextResponse.json(
      {
        ...standard,
        source: "fallback",
        label: "Standard template · daily AI limit reached",
        reason: "RATE_LIMITED",
      },
      { status: 429 },
    );
  }

  // Only a bounded choice crosses the writer boundary. Facts always come from the same renderer.
  const result = await generateStructuredJson({
    task: "drafter",
    systemPrompt: buildEmailDraftPrompt(input),
    userText: JSON.stringify({
      stage: input.stage,
      multiple: input.invoiceCount > 1,
      paid: Boolean(input.partialPaidFormatted),
      missingProof: input.hasMissingAcceptanceProof,
      tone: ["warm", "formal", "concise"].includes(input.customNote) ? input.customNote : "standard",
      memory: input.memorySignals ?? memory.draftSignals,
    }),
    schema: choice,
    timeoutMs: 15000,
    splitDeadline: true,
    maxRetries: 1,
    maxTotalAttempts: 3,
    maxOutputTokens: 512,
    temperature: 0.2,
  }).catch(() => null);

  const selected = choice.safeParse(result?.ok ? result.data : null);
  if (result?.ok && selected.success) {
    const draft = renderPrincipalDraft(input, selected.data.request);
    if (draft.guard.passed) {
      logAiTelemetry({
        route: "/api/drafts/email",
        task: "drafter",
        model: result.model,
        outcome: "ok",
        latencyMs: result.latencyMs,
        fallbackUsed: result.fallbackUsed,
      });
      return NextResponse.json({
        ...draft,
        source: "ai",
        label: "AI-selected request · verified template",
        model: result.model,
        promptVersion: DRAFTER_PROMPT_VERSION,
      });
    }
  }
  logAiTelemetry({
    route: "/api/drafts/email",
    task: "drafter",
    outcome: "fallback",
    reason: result && !result.ok ? result.reason : "GUARD_BLOCKED",
    latencyMs: result?.latencyMs,
    fallbackUsed: result?.fallbackUsed,
  });
  return NextResponse.json({
    ...standard,
    source: "fallback",
    label: "Standard template · AI unavailable or output rejected",
    reason: result && !result.ok ? result.reason : "GUARD_BLOCKED",
  });
}
