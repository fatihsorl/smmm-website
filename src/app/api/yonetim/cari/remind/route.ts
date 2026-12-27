import { NextResponse } from "next/server";
import { cleanText, fail, isUuid } from "@/lib/masraf/server";
import { remindNow } from "@/lib/office/cari-server";
import { query, withOwner } from "@/lib/office/server";

export const maxDuration = 30;

/** Mükellefe otomatik hatırlatma gidip gitmeyeceğini kaydeder. */
export async function PUT(request: Request) {
  return withOwner(request, async (office) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!isUuid(body?.clientId) || typeof body.remind !== "boolean") {
      return fail("Bilgiler eksik.", 400);
    }
    await query`update office_accounts set remind = ${body.remind} where client_id = ${body.clientId}
      and client_id in (select id from office_clients where office_id = ${office.id})`;
    return NextResponse.json({ ok: true });
  });
}

/** Müşavirin elle gönderdiği hatırlatma. */
export async function POST(request: Request) {
  return withOwner(request, async (office) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!isUuid(body?.clientId)) {
      return fail("Bilgiler eksik.", 400);
    }
    // Panelde görülen metin gider; elle değiştirilmişse o hali.
    const mail = { subject: cleanText(body.subject, 150).replace(/\s+/g, " "), body: cleanText(body.body, 8000), payment: body.payment === true };
    if (!mail.subject || !mail.body) {
      return fail("Konu ve mail metni boş kalamaz. Sayfa eskiyse yenileyin.", 400);
    }
    const problem = await remindNow(office, body.clientId, mail);
    return problem ? fail(problem, 409) : NextResponse.json({ ok: true });
  });
}
