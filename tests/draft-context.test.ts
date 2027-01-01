import { expect, it } from "vitest";
import { computeBuyerCase, formatInrPaise } from "../src/engine";
import { buildSampleSeed } from "../src/lib/sample-seed";
import { buildDraftContext } from "../src/lib/draft-context";
import { buildFallbackTemplate } from "../src/lib/templates";
import { buildPlaceholderMap, fillPlaceholders } from "../src/lib/guards";

const date = "2026-12-22";
const seed = buildSampleSeed(date);
const buyer = seed.buyers.find(b => b.id === "demo-b03")!;
function crestline() {
  return computeBuyerCase(buyer, seed.invoices, seed.payments, seed.profile, date);
}

it.each(["email", "whatsapp"] as const)("limits %s requests and fallback text to 006", channel => {
  const c = crestline();
  expect(c.outstandingPrincipalPaise).toBe(8260000);
  const request = buildDraftContext(c, seed.profile.name, channel, "")!;
  expect(request.invoiceNumbers).toBe("RCL/26-27/006");
  expect(request.invoiceCount).toBe(1);
  expect(request.principalFormatted).toBe(formatInrPaise(6136000));
  expect(request.creditTermsSummary).toContain("15-day");
  const tpl = buildFallbackTemplate(request);
  const text = fillPlaceholders(tpl.subject + "\n" + tpl.templateBody, buildPlaceholderMap(request));
  expect(text).toContain("RCL/26-27/006");
  expect(text).toContain(request.principalFormatted);
  expect(text).not.toMatch(/\/012|21,240|82,600|30-day/);
});

it("excludes blocked, held, settled and due-today invoices and their receipts", () => {
  const c = crestline();
  const late = c.invoices.find(i => i.clock.value.daysOverdue > 0)!;
  const blocked = structuredClone(late);
  const held = structuredClone(late);
  const settled = structuredClone(late);
  const today = structuredClone(late);
  blocked.clock.value.blocked = true;
  held.invoice.status = "unconfirmed";
  settled.interest.value.principalRemainingPaise = 0;
  today.clock.value.daysOverdue = 0;
  c.invoices = [blocked, held, settled, today];
  expect(buildDraftContext(c, "Supplier", "email", "")).toBeNull();
  c.invoices.push(late);
  blocked.payments = seed.payments;
  expect(buildDraftContext(c, "Supplier", "email", "")?.partialPaidFormatted).toBe("");
});
