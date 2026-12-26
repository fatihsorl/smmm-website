import { NextResponse } from "next/server";
import { db, fail } from "@/lib/masraf/server";
import { followFee, followLedgerFees } from "@/lib/office/cari-server";
import { readClient, withOwner } from "@/lib/office/server";

export async function POST(request: Request) {
  return withOwner(request, async () => {
    const client = readClient(await request.json().catch(() => null));
    if (typeof client === "string") {
      return fail(client, 400);
    }
    const { id, ...data } = client;
    // Eski ücret mükellef kaydından okunduğu için önce cari hesap güncellenir.
    await followFee(id, client.fee);
    if (client.ledgerFee !== null) {
      await followLedgerFees({ [id]: client.ledgerFee });
    }
    // Boş gelen e-Defter ücreti silme sayılmaz: başka cihazda açık kalmış eski sayfa yazılmış borcu silmesin. Silme cari hesaptan yapılır.
    await db()`
      insert into office_clients (id, data) values (${id}, ${JSON.stringify(data)}::jsonb)
      on conflict (id) do update set data = case
        when excluded.data->'ledgerFee' = 'null'::jsonb then excluded.data || jsonb_build_object('ledgerFee', office_clients.data->'ledgerFee')
        else excluded.data end`;
    return NextResponse.json({ ok: true });
  });
}
