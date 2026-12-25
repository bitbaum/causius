import { acceptRoomInvite } from "@/lib/matters/case-space";
import { context, guarded, json } from "@/lib/matters/http";
import { caseSpaceEnabled } from "@/lib/matters/room-policy";

export async function POST(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!caseSpaceEnabled()) return json({ error: "not_found" }, 404);
  const ctx = await context();
  if (ctx instanceof Response) return ctx;
  return guarded(async () => {
    const matterId = await acceptRoomInvite(ctx.db, ctx.master, (await params).id, ctx.sub);
    return matterId ? json({ matterId }) : json({ error: "not_found" }, 404);
  });
}
