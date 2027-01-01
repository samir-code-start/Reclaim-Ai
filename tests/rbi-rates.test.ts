import { describe, expect, it } from "vitest";
import { canForceRefreshRbi, parseRbiRatesHtml } from "../src/lib/rbi-rates";

describe("RBI live Bank Rate parser", () => {
  it("parses official RBI Current Rates HTML rows accurately", () => {
    const sampleHtml = `
      <table>
        <tr><th style="width:50%"> Policy Repo Rate </th><td> : 6.00% </td></tr>
        <tr><th style="width:50%"> Standing Deposit Facility Rate </th><td> : 5.75% </td></tr>
        <tr><th style="width:50%"> Marginal Standing Facility Rate </th><td> : 6.25% </td></tr>
        <tr><th style="width:50%"> Bank Rate </th><td style="width:50%"> : 6.25% </td></tr>
      </table>
    `;
    const parsed = parseRbiRatesHtml(sampleHtml, "2026-12-22T09:15:00.000Z");
    expect(parsed).not.toBeNull();
    expect(parsed?.source).toBe("live");
    expect(parsed?.bankRateBps).toBe(625);
    expect(parsed?.bankRatePercent).toBe("6.25");
    expect(parsed?.sec16AnnualPercent).toBe("18.75");
    expect(parsed?.repoRatePercent).toBe("6.00");
    expect(parsed?.sdfRatePercent).toBe("5.75");
    expect(parsed?.msfRatePercent).toBe("6.25");
  });

  it("rejects out-of-range garbage rates so engine math stays safe", () => {
    const garbage = `<tr><th>Bank Rate</th><td> : 99.00% </td></tr>`;
    expect(parseRbiRatesHtml(garbage)).toBeNull();
  });

  it("returns null when Bank Rate row is missing", () => {
    expect(parseRbiRatesHtml("<html><body>No rates here</body></html>")).toBeNull();
  });

  it("enforces cooldown before allowing ?force=1 upstream scrapes (F-24)", () => {
    expect(canForceRefreshRbi(0, 100_000)).toBe(true);
    expect(canForceRefreshRbi(100_000, 130_000)).toBe(false);
    expect(canForceRefreshRbi(100_000, 160_001)).toBe(true);
  });
});

