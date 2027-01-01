import type { EmailDraftRequest, LlmDraftOutput } from "./schemas";
import { buildPlaceholderMap, checkRenderedDraft, fillPlaceholders } from "./guards";

export const requests = {
  date: "Could you share the expected payment date?",
  schedule: "Please confirm a payment schedule for the remaining principal.",
  reconcile: "Please confirm the payment date or share the remittance reference if already paid.",
  promise_followup: "Following up after our previous reminder and payment commitments — please confirm a firm payment date or share remittance details.",
  dispute_check: "Please share the specific dispute details or supporting documents for the overdue invoice(s) so we can reconcile promptly.",
} as const;

export type RequestKind = keyof typeof requests;

export function chooseDefaultRequestKind(req: EmailDraftRequest): RequestKind {
  const m = req.memorySignals;
  if (m?.hasDispute) return "dispute_check";
  if (m?.hasPaymentClaim) return "reconcile";
  if (m && (m.missedPromises > 0 || m.priorFollowUps > 0)) return "promise_followup";
  if (req.partialPaidFormatted) return "schedule";
  return req.stage === 1 ? "date" : "reconcile";
}

export function buildFallbackTemplate(req: EmailDraftRequest, kind?: RequestKind): LlmDraftOutput {
  const email = req.channel === "email";
  const formal = req.customNote === "formal" || req.stage >= 3;
  const greeting = formal ? "Dear" : "Hello";
  const thanks = req.partialPaidFormatted
    ? req.lastPaymentDateDisplay
      ? "Thank you for the payment of {{partial_paid}} on {{last_payment_date}}."
      : "Thank you for payments totalling {{partial_paid}} against these invoices."
    : "";
  const due = req.invoiceCount === 1 ? " Due date: {{appointed_due}}." : "";
  // Apply the same stage rule to local defaults and model-selected wording.
  const selected = kind ?? chooseDefaultRequestKind(req);
  const resolvedKind = req.stage >= 3 && selected === "reconcile" && !req.memorySignals?.hasPaymentClaim
    ? "schedule" : selected;
  const lines = [
    greeting + " {{buyer_name}} accounts team,",
    thanks,
    "As of {{as_of}}, overdue principal for {{invoice_numbers}} is {{principal}}." + due,
    requests[resolvedKind],
    (email ? (req.customNote === "warm" ? "Warm regards," : "Regards,") + "\n" : "— ") + "{{supplier_name}}",
  ];
  const subject =
    resolvedKind === "dispute_check"
      ? "Reconciliation needed for {{invoice_numbers}}"
      : resolvedKind === "promise_followup"
        ? "Follow-up on overdue principal for {{invoice_numbers}}"
        : "Payment update requested for {{invoice_numbers}}";
  const templateBody = lines.filter(Boolean).join(email && req.customNote !== "concise" ? "\n\n" : " ");
  return { subject, templateBody, usedPlaceholders: templateBody.match(/{{\w+}}/g) ?? [] };
}

export function renderPrincipalDraft(req: EmailDraftRequest, kind?: RequestKind) {
  const template = buildFallbackTemplate(req, kind);
  const map = buildPlaceholderMap(req);
  const subject = fillPlaceholders(template.subject, map);
  const body = fillPlaceholders(template.templateBody, map);
  const guard = checkRenderedDraft(subject + "\n" + body, map, template.subject + "\n" + template.templateBody);
  return { subject, body, guard };
}
