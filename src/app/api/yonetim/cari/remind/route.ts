import { NextResponse } from "next/server";
import { fail, isUuid } from "@/lib/masraf/server";
import { remindNow } from "@/lib/office/cari-server";
import { withOwner } from "@/lib/office/server";

export const maxDuration = 30;

export async function POST(request: Request) {
  return withOwner(request, async () => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!isUuid(body?.clientId)) {
      return fail("Bilgiler eksik.", 400);
    }
    const problem = await remindNow(body.clientId);
    return problem ? fail(problem, 409) : NextResponse.json({ ok: true });
  });
}
