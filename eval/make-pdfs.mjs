// Regenerates eval/pdf/*.pdf from the synthetic letters. Run: node eval/make-pdfs.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { load } from "./load.mjs";

const [{ makePdf }] = await load(["/lib/test/pdf.ts"]);
const letter = (id) => readFileSync(new URL(`letters/${id}.txt`, import.meta.url), "utf8");
// A page is 595 pt wide: wrap at 90 characters of 11 pt Helvetica.
const wrap = (line) => line.match(/.{1,90}(\s|$)/g)?.map((l) => l.trimEnd()) ?? [""];
const lines = (id) => letter(id).split("\n").flatMap((l) => wrap(l));
const out = (name, bytes) => writeFileSync(new URL(`pdf/${name}`, import.meta.url), bytes);

out("de-zahlungsbefehl-text.pdf", makePdf([{ kind: "text", lines: lines("de-zahlungsbefehl") }]));
out("fr-amende-text.pdf", makePdf([{ kind: "text", lines: lines("fr-amende") }]));
// The same letter as a scan: a picture of a page, no text layer.
out("de-zahlungsbefehl-scan.pdf", makePdf([{ kind: "image" }]));
