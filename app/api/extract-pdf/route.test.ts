import { describe, expect, it, vi } from "vitest";
import { MAX_PDF_BYTES, MAX_PDF_PAGES, MAX_TEXT } from "@/lib/analyze-limits";
import { makePdf } from "@/lib/test/pdf";
import { POST } from "./route";

let n = 0;
function send(bytes: Uint8Array | string, ip = `10.9.0.${++n}`) {
  const form = new FormData();
  form.set("file", new File([bytes as BlobPart], "letter.pdf", { type: "application/pdf" }));
  return POST(new Request("http://x/api/extract-pdf", { method: "POST", body: form, headers: { "x-forwarded-for": ip } }));
}
const text = (lines: string[]) => makePdf([{ kind: "text", lines }]);

describe("POST /api/extract-pdf", () => {
  it("returns the text layer of a text PDF", async () => {
    const res = await send(text(["Zahlungsbefehl", "Frist: 30. Dezember 2026"]));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.text).toContain("Zahlungsbefehl");
    expect(body.text).toContain("30. Dezember 2026");
    expect(body.truncated).toBe(false);
  });

  it("says scanned_pdf for a PDF with pages but no text layer", async () => {
    const res = await send(makePdf([{ kind: "image" }]));
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe("scanned_pdf");
  });

  it("says scanned_pdf for a PDF whose pages are empty", async () => {
    const res = await send(text([]));
    expect((await res.json()).error).toBe("scanned_pdf");
  });

  it("refuses a file over the byte limit", async () => {
    const res = await send(new Uint8Array(MAX_PDF_BYTES + 1));
    expect(res.status).toBe(413);
    expect((await res.json()).error).toBe("too_large");
  });

  it("refuses more pages than MAX_PDF_PAGES", async () => {
    const pages = Array.from({ length: MAX_PDF_PAGES + 1 }, () => ({ kind: "text" as const, lines: ["x"] }));
    const res = await send(makePdf(pages));
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe("too_many_pages");
  });

  it("accepts exactly MAX_PDF_PAGES pages", async () => {
    const pages = Array.from({ length: MAX_PDF_PAGES }, () => ({ kind: "text" as const, lines: ["Seite"] }));
    expect((await send(makePdf(pages))).status).toBe(200);
  });

  it("refuses a file that is not a PDF, whatever its declared type", async () => {
    const res = await send("just some text pretending");
    expect(res.status).toBe(415);
    expect((await res.json()).error).toBe("not_pdf");
  });

  it("says unreadable for a broken PDF", async () => {
    const res = await send("%PDF-1.4\nthis is not a pdf body");
    expect(res.status).toBe(422);
    expect((await res.json()).error).toBe("unreadable");
  });

  it("caps the text at MAX_TEXT and says so", async () => {
    const lines = Array.from({ length: 50 }, (_, i) => `Zeile ${i} ${"a".repeat(80)}`);
    const pages = Array.from({ length: MAX_PDF_PAGES }, () => ({ kind: "text" as const, lines }));
    // Page text is ~4.4 kB x 10 = 44 kB: over the 30 000 cap.
    const body = await (await send(makePdf(pages))).json();
    expect(body.text.length).toBeLessThanOrEqual(MAX_TEXT);
    expect(body.truncated).toBe(true);
  });

  it("answers 400 without a file", async () => {
    const res = await POST(
      new Request("http://x/api/extract-pdf", { method: "POST", body: new FormData(), headers: { "x-forwarded-for": "10.8.0.1" } }),
    );
    expect(res.status).toBe(400);
  });

  it("rate-limits per caller like the documents route", async () => {
    const ip = "10.7.7.7";
    const pdf = text(["x"]);
    let last = 200;
    for (let i = 0; i < 61; i++) last = (await send(pdf, ip)).status;
    expect(last).toBe(429);
  });

  it("logs nothing about the file", async () => {
    const spies = (["log", "info", "warn", "error"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    await send(text(["Geheim"]));
    expect(spies.every((s) => s.mock.calls.length === 0)).toBe(true);
    spies.forEach((s) => s.mockRestore());
  });
});
