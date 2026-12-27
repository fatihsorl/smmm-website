import { NextResponse } from "next/server";
import { fail, isUuid } from "@/lib/masraf/server";
import { openSecrets, readSecrets, sealSecrets, query, withOwner } from "@/lib/office/server";

type Context = { params: Promise<{ id: string }> };

/** Şifreler listeyle birlikte gönderilmez; yalnızca istenen mükellef için ayrıca okunur. */
export async function GET(request: Request, { params }: Context) {
  return withOwner(request, async (office) => {
    const { id } = await params;
    const [row] = isUuid(id) ? await query`select secrets from office_clients where id = ${id} and office_id = ${office.id}` : [];
    return row
      ? NextResponse.json(openSecrets(id, row.secrets), { headers: { "Cache-Control": "no-store" } })
      : fail("Mükellef bulunamadı.", 404);
  });
}

export async function PUT(request: Request, { params }: Context) {
  return withOwner(request, async (office) => {
    const { id } = await params;
    const secrets = readSecrets(await request.json().catch(() => null));
    const rows = isUuid(id)
      ? await query`update office_clients set secrets = ${sealSecrets(id, secrets)} where id = ${id} and office_id = ${office.id} returning 1`
      : [];
    return rows.length ? NextResponse.json({ ok: true }) : fail("Mükellef bulunamadı.", 404);
  });
}
