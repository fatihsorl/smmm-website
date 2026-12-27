import { NextResponse } from "next/server";
import { fail } from "@/lib/masraf/server";
import { followFee, followLedgerFees } from "@/lib/office/cari-server";
import { readClient, officeDb, query, withOwner } from "@/lib/office/server";

export async function POST(request: Request) {
  return withOwner(request, async (office) => {
    const client = readClient(await request.json().catch(() => null));
    if (typeof client === "string") {
      return fail(client, 400);
    }
    const { id, ...data } = client;
    // Eski ücret mükellef kaydından okunduğu için önce cari hesap güncellenir.
    await followFee(office.id, id, client.fee);
    if (client.ledgerFee !== null) {
      await followLedgerFees(await officeDb(), office.id, { [id]: client.ledgerFee });
    }
    // Boş gelen e-Defter ücreti silme sayılmaz: başka cihazda açık kalmış eski sayfa yazılmış borcu silmesin. Silme cari hesaptan yapılır.
    const saved = await query`
      insert into office_clients (id, office_id, data) values (${id}, ${office.id}, ${JSON.stringify(data)}::jsonb)
      on conflict (id) do update set data = case
        when excluded.data->'ledgerFee' = 'null'::jsonb then excluded.data || jsonb_build_object('ledgerFee', office_clients.data->'ledgerFee')
        else excluded.data end
      where office_clients.office_id = excluded.office_id
      returning 1`;
    return saved.length ? NextResponse.json({ ok: true }) : fail("Mükellef bulunamadı.", 404);
  });
}
