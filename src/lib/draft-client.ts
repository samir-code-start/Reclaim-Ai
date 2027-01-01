import type { EmailDraftRequest } from "./schemas";
import { matchesPrincipalDraft } from "./handoff";
import { renderPrincipalDraft } from "./templates";

export interface DraftClientResponse {
  source: "ai" | "fallback";
  label: string;
  subject: string;
  body: string;
  guard: {
    passed: boolean;
    checkedTokens: string[];
    unverifiedTokens: string[];
  };
  model?: string;
}

export type DraftClientOutcome =
  | { ok: true; draft: DraftClientResponse }
  | { ok: false; reason: "WORKSPACE_STALE" | "ACCESS_DENIED" | "INVALID_DRAFT" | "ABORTED"; message: string };

export async function requestEmailDraft(params: {
  request: EmailDraftRequest;
  buyerId: string;
  demo: boolean;
  hasCloud: boolean;
  getHeaders?: () => Promise<Record<string, string>>;
  ensureCurrent: () => Promise<boolean>;
  signal: AbortSignal;
}): Promise<DraftClientOutcome> {
  const { request, buyerId, demo, hasCloud, getHeaders, ensureCurrent, signal } = params;

  if (!await ensureCurrent() || signal.aborted) {
    return signal.aborted
      ? { ok: false, reason: "ABORTED", message: "Request cancelled." }
      : { ok: false, reason: "WORKSPACE_STALE", message: "Refresh your workspace before preparing a draft." };
  }

  // Try Demo, local mode, and WhatsApp stay strictly local with zero AI network calls.
  if (demo || !hasCloud || !getHeaders || request.channel === "whatsapp") {
    const local: DraftClientResponse = {
      ...renderPrincipalDraft(request),
      source: "fallback",
      label: demo ? "Sample preview" : request.channel === "whatsapp" ? "WhatsApp template" : "Local template",
    };
    if (!matchesPrincipalDraft(request, local)) {
      return { ok: false, reason: "INVALID_DRAFT", message: "Could not generate follow-up draft." };
    }
    return { ok: true, draft: local };
  }

  try {
    const headers = await getHeaders();
    if (signal.aborted) return { ok: false, reason: "ABORTED", message: "Request cancelled." };

    const response = await fetch("/api/drafts/email", {
      method: "POST",
      headers: {
        ...headers,
        "Content-Type": "application/json",
        "x-reclaim-buyer": encodeURIComponent(buyerId),
      },
      body: JSON.stringify(request),
      signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
    });

    if (signal.aborted) return { ok: false, reason: "ABORTED", message: "Request cancelled." };

    // Never render a fallback financial draft when the workspace is stale, unauthorized, or denied.
    if (response.status === 401 || response.status === 403) {
      return {
        ok: false,
        reason: "ACCESS_DENIED",
        message: "Access denied or session expired. Sign in and refresh your workspace.",
      };
    }
    if (response.status === 409) {
      return {
        ok: false,
        reason: "WORKSPACE_STALE",
        message: "Buyer records changed. Refresh before generating a follow-up draft.",
      };
    }

    if (response.ok) {
      const candidate = (await response.json()) as DraftClientResponse;
      if (signal.aborted) return { ok: false, reason: "ABORTED", message: "Request cancelled." };
      if (!await ensureCurrent() || signal.aborted) {
        return { ok: false, reason: "WORKSPACE_STALE", message: "Workspace changed while drafting. Refresh and retry." };
      }
      if (candidate?.guard?.passed && matchesPrincipalDraft(request, candidate)) {
        return { ok: true, draft: candidate };
      }
    }
  } catch {
    if (signal.aborted) return { ok: false, reason: "ABORTED", message: "Request cancelled." };
  }

  // Only allow verified local template fallback when workspace freshness is still confirmed.
  if (!await ensureCurrent() || signal.aborted) {
    return { ok: false, reason: "WORKSPACE_STALE", message: "Refresh your workspace before preparing a draft." };
  }
  const fallback: DraftClientResponse = {
    ...renderPrincipalDraft(request),
    source: "fallback",
    label: "Standard template · AI unavailable",
  };
  if (!matchesPrincipalDraft(request, fallback)) {
    return { ok: false, reason: "INVALID_DRAFT", message: "Could not generate follow-up draft." };
  }
  return { ok: true, draft: fallback };
}
