import { NextResponse } from "next/server";
import { fail, isUuid } from "@/lib/masraf/server";
import { withFee, type Fee } from "@/lib/office/cari";
import { followLedgerFees, loadCari } from "@/lib/office/cari-server";
import { isMonth } from "@/lib/office/rules";
import { isFee, officeDb, query, withOwner } from "@/lib/office/server";
import { isoDay } from "@/lib/tax-calendar";

export async function GET(request: Request) {
  return withOwner(request, async (office) =>
    NextResponse.json(await loadCari(office), { headers: { "Cache-Control": "no-store" } }),
  );
}

/** Ücreti yazılı mükelleflerin takibini topluca başlatır; açılmış hesaplara dokunmaz. */
export async function POST(request: Request) {
  return withOwner(request, async (office) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const { clientIds, startMonth } = body ?? {};
    if (!isMonth(startMonth) || !Array.isArray(clientIds) || !clientIds.length || clientIds.length > 500 || !clientIds.every(isUuid)) {
      return fail("Bilgiler eksik.", 400);
    }
    await query`
      insert into office_accounts (client_id, start_month, fees, ledgers)
      select id, ${startMonth}, jsonb_build_array(jsonb_build_object('from', ${startMonth}::text, 'amount', (data->>'fee')::bigint)),
        jsonb_strip_nulls(jsonb_build_object(${isoDay(new Date()).slice(0, 4)}::text, data->'ledgerFee'))
      from office_clients
      where office_id = ${office.id} and id = any(${clientIds}::uuid[]) and data->>'fee' is not null
      on conflict (client_id) do nothing`;
    return NextResponse.json({ ok: true });
  });
}

/** Tek hesabın başlangıcını, devrini, ücretini ve hatırlatma tercihini kaydeder. */
export async function PUT(request: Request) {
  return withOwner(request, async (office) => {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const { clientId, startMonth, opening, fee, feeFrom, remind, ledgerFee } = body ?? {};
    const money = (value: unknown, min: number) => Number.isSafeInteger(value) && Number(value) >= min && Number(value) < 1e12;
    if (!isUuid(clientId) || !isMonth(startMonth) || !isMonth(feeFrom) || !money(opening, 0) || !money(fee, 1) || typeof remind !== "boolean" || !isFee(ledgerFee)) {
      return fail("Bilgiler eksik ya da geçersiz.", 400);
    }
    const sql = await officeDb();
    const [row] = await sql`
      select c.id, a.fees from office_clients c left join office_accounts a on a.client_id = c.id
      where c.id = ${clientId} and c.office_id = ${office.id}`;
    if (!row) {
      return fail("Mükellef bulunamadı.", 404);
    }
    const fees = withFee((row.fees as Fee[] | null) ?? [], feeFrom, fee as number);
    const ledgers = ledgerFee ? { [isoDay(new Date()).slice(0, 4)]: ledgerFee } : {};
    await sql.transaction([
      sql`insert into office_accounts (client_id, start_month, opening, fees, remind, ledgers)
          values (${clientId}, ${startMonth}, ${opening as number}, ${JSON.stringify(fees)}::jsonb, ${remind}, ${JSON.stringify(ledgers)}::jsonb)
          on conflict (client_id) do update set start_month = excluded.start_month, opening = excluded.opening,
            fees = excluded.fees, remind = excluded.remind`,
      followLedgerFees(sql, office.id, { [clientId]: ledgerFee }),
      sql`update office_clients set data = data || ${JSON.stringify({ fee, ledgerFee })}::jsonb where id = ${clientId} and office_id = ${office.id}`,
    ]);
    return NextResponse.json({ ok: true });
  });
}
