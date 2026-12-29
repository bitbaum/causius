import { describe, expect, it } from "vitest";
import { INVESTOR_SECTIONS, investorMetrics, METRICS_READ_ON } from "./investors";

const INVESTOR_METRICS = investorMetrics({ totalActs: 12345, authoritiesWithText: 67, featured: [] });

describe("Causius investor data room", () => {
  it("dates its metrics and pairs every metric with a verification pointer", () => {
    expect(METRICS_READ_ON).toMatch(/\d{4}/);
    expect(INVESTOR_METRICS.length).toBeGreaterThanOrEqual(8);
    for (const metric of INVESTOR_METRICS) {
      expect(metric.label.trim().length).toBeGreaterThan(0);
      expect(metric.value.trim().length).toBeGreaterThan(0);
      expect(metric.verify.trim().length).toBeGreaterThan(0);
    }
  });

  it("takes Solon's numbers from Solon, and gives none when it does not answer", () => {
    const row = (metrics: typeof INVESTOR_METRICS) => metrics.find((m) => m.label === "Official statute backbone")!.value;
    expect(row(INVESTOR_METRICS)).toContain("12,345 acts from 67 authorities");
    expect(row(investorMetrics(null))).not.toMatch(/\d/);
  });

  it("never uses forbidden vouching or certification claims", () => {
    const allText = [
      ...INVESTOR_METRICS.flatMap((m) => [m.label, m.value, m.verify]),
      ...INVESTOR_SECTIONS.flatMap((s) => [s.title, ...s.body]),
    ].join("\n");
    expect(allText).not.toMatch(/\b(certified|accredited|approved|compliant|licen[sc]ed)\b/i);
  });

  it("includes live product links from the sections", () => {
    const hrefs = INVESTOR_SECTIONS.flatMap((s) => s.links?.map((l) => l.href) ?? []);
    expect(hrefs).toContain("/settlement");
    expect(hrefs).toContain("/clause");
    expect(hrefs).toContain("/security");
  });
});
