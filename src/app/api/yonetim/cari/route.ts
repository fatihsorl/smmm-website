import { NextResponse } from "next/server";
import { db, fail, isUuid } from "@/lib/masraf/server";
import { withFee, type Fee } from "@/lib/office/cari";
import { loadCari } from "@/lib/office/cari-server";
import { isMonth } from "@/lib/office/rules";
import { isFee, withOwner } from "@/lib/office/server";

export async function GET(request: Request) {
  return withOwner(request, async () =>
    NextResponse.json(await loadCari(), { headers: { "Cache-Control": "no-store" } }),
  );
}

/** Ücreti yazılı mükelleflerin takibini topluca başlatır; açılmış hesaplara dokunmaz. */
export async function POST(request: Request) {
  return withOwner(request, async () => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const { clientIds, startMonth } = body ?? {};
    if (!isMonth(startMonth) || !Array.isArray(clientIds) || !clientIds.length || clientIds.length > 500 || !clientIds.every(isUuid)) {
      return fail("Bilgiler eksik.", 400);
    }
    await db()`
      insert into office_accounts (client_id, start_month, fees)
      select id, ${startMonth}, jsonb_build_array(jsonb_build_object('from', ${startMonth}::text, 'amount', (data->>'fee')::bigint))
      from office_clients
      where id = any(${clientIds}::uuid[]) and data->>'fee' is not null
      on conflict (client_id) do nothing`;
    return NextResponse.json({ ok: true });
  });
}

/** Tek hesabın başlangıcını, devrini, ücretini ve hatırlatma tercihini kaydeder. */
export async function PUT(request: Request) {
  return withOwner(request, async () => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const { clientId, startMonth, opening, fee, feeFrom, remind, ledgerFee } = body ?? {};
    const money = (value: unknown, min: number) => Number.isSafeInteger(value) && Number(value) >= min && Number(value) < 1e12;
    if (!isUuid(clientId) || !isMonth(startMonth) || !isMonth(feeFrom) || !money(opening, 0) || !money(fee, 1) || typeof remind !== "boolean" || !isFee(ledgerFee)) {
      return fail("Bilgiler eksik ya da geçersiz.", 400);
    }
    const sql = db();
    const [row] = await sql`
      select c.id, a.fees from office_clients c left join office_accounts a on a.client_id = c.id where c.id = ${clientId}`;
    if (!row) {
      return fail("Mükellef bulunamadı.", 404);
    }
    const fees = withFee((row.fees as Fee[] | null) ?? [], feeFrom, fee as number);
    await sql.transaction([
      sql`insert into office_accounts (client_id, start_month, opening, fees, remind)
          values (${clientId}, ${startMonth}, ${opening as number}, ${JSON.stringify(fees)}::jsonb, ${remind})
          on conflict (client_id) do update set start_month = excluded.start_month, opening = excluded.opening,
            fees = excluded.fees, remind = excluded.remind`,
      sql`update office_clients set data = data || ${JSON.stringify({ fee, ledgerFee })}::jsonb where id = ${clientId}`,
    ]);
    return NextResponse.json({ ok: true });
  });
}
