import { CONTENT_VERSION } from "@/lib/police-contact/content";
import { policeContactEnabled } from "@/lib/police-contact/flag";
import { serviceWorkerSource } from "@/lib/police-contact/offline";
import { releaseCommit } from "@/lib/release";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!policeContactEnabled()) return new Response(null, { status: 404 });
  return new Response(serviceWorkerSource(`${CONTENT_VERSION} ${releaseCommit() ?? ""}`), {
    headers: { "Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-cache" },
  });
}
