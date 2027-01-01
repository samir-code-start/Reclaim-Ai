import { z } from "zod";
import type { Buyer } from "@/engine/types";
import type { EmailDraftRequest } from "./schemas";
import { renderPrincipalDraft, requests, type RequestKind } from "./templates";

export function destination(buyer: Buyer, channel: EmailDraftRequest["channel"]) {
  if (channel === "email") {
    const address = buyer.email.trim();
    if (!z.string().email().safeParse(address) || /\.invalid$/i.test(address)) return "";
    if (buyer.provenance !== "sample" && /(?:\.example|@example\.(?:org|com|net))$/i.test(address)) return "";
    return address;
  }
  const digits = buyer.phone.trim().replace(/[ ()-]/g, "");
  return /^\+?[1-9]\d{7,14}$/.test(digits) ? digits.replace(/^\+/, "") : "";
}

export function matchesPrincipalDraft(input: EmailDraftRequest, output: { subject: string; body: string }) {
  const choices: (RequestKind | undefined)[] = input.channel === "email"
    ? Object.keys(requests) as RequestKind[] : [undefined];
  return choices.some(kind => {
    const expected = renderPrincipalDraft(input, kind);
    return expected.guard.passed && expected.subject === output.subject && expected.body === output.body;
  });
}
