import { extractText, getDocumentProxy } from "unpdf";
import { MAX_PDF_BYTES, MAX_PDF_PAGES, MAX_TEXT } from "@/lib/analyze-limits";
import { callerKey, limits, tooMany } from "@/lib/limits";

/**
 * POST /api/extract-pdf — a PDF letter becomes the text of the letter.
 *
 * The quick check's third way in, beside pasted text and photos. The file is
 * read here and handed back as text for the browser to put in the letter box,
 * where it is anonymised like anything pasted before it goes to a model. This
 * route never calls a model.
 *
 * Same privacy line as /api/analyze: nothing is stored, and nothing about the
 * file is logged — not its name, not its text, not even a page count. The
 * bytes live for the length of this request.
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(error: string, status: number): Response {
  return Response.json({ error }, { status });
}

export async function POST(request: Request) {
  const allowed = limits.upload.check(callerKey(request, "extract-pdf"));
  if (!allowed.allowed) return tooMany(allowed);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail("bad_request", 400);
  }
  const file = form.get("file");
  if (!(file instanceof File)) return fail("bad_request", 400);
  if (file.size > MAX_PDF_BYTES) return fail("too_large", 413);

  const bytes = new Uint8Array(await file.arrayBuffer());
  // The magic number, not the declared type: browsers guess, and so do scripts.
  const isPdf = bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  if (!isPdf) return fail("not_pdf", 415);

  let text: string;
  try {
    const pdf = await getDocumentProxy(bytes);
    // Counted before any text is read: a long file costs nothing to refuse.
    if (pdf.numPages > MAX_PDF_PAGES) return fail("too_many_pages", 422);
    text = String((await extractText(pdf, { mergePages: true })).text).trim();
  } catch {
    return fail("unreadable", 422);
  }
  // A scan has pages but no text layer: the way on is photographs of the pages.
  if (!text) return fail("scanned_pdf", 422);

  const truncated = text.length > MAX_TEXT;
  return Response.json({ text: truncated ? text.slice(0, MAX_TEXT) : text, truncated });
}
