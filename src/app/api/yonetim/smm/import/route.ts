import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { fail } from "@/lib/masraf/server";
import { ImportError, readReceiptSheet, type ReceiptRow } from "@/lib/office/import";
import { monthLabel } from "@/lib/office/rules";
import { officeDb, withOwner } from "@/lib/office/server";

export const maxDuration = 60;

type Known = { id: string; name: string; tax_no: string | null; tckn: string | null };
const fold = (value: string) => value.toLocaleUpperCase("tr").replace(/[\s.]+/g, "");

/** Excel'in SMM sayfasındaki makbuzları ekler. Panelde yazılı bir tutarın üstüne yazmaz. */
export async function POST(request: Request) {
  return withOwner(request, async (office) => {
    const file = (await request.formData().catch(() => null))?.get("file");
    if (!(file instanceof File)) {
      return fail("Excel dosyasını seçin.", 400);
    }
    let rows: ReceiptRow[];
    try {
      rows = await readReceiptSheet(await file.arrayBuffer());
    } catch (error) {
      if (error instanceof ImportError) {
        return fail(error.message, 400);
      }
      throw error;
    }
    const sql = await officeDb();
    const [known, saved] = await Promise.all([
      sql`select id, data->>'name' as name, data->>'taxNo' as tax_no, data->>'tckn' as tckn from office_clients where office_id = ${office.id}
          union all select id, data->>'name', data->>'taxNo', data->>'tckn' from office_people where office_id = ${office.id}`,
      sql`select owner_id, month, amount from office_receipts where owner_id in (
        select id from office_clients where office_id = ${office.id} union all select id from office_people where office_id = ${office.id})`,
    ]);
    const amounts = new Map(saved.map((row) => [`${row.owner_id}|${row.month}`, Number(row.amount)]));
    const owners = known as Known[];
    const people: Array<{ id: string; data: string }> = [];
    const receipts: Array<{ owner: string; month: string; amount: number }> = [];
    const different: string[] = [];
    for (const row of rows) {
      // Önce ad, sonra vergi ya da kimlik numarası; Excel'de aynı mükellefin adı iki sayfada farklı olabiliyor.
      let owner =
        owners.find((item) => fold(item.name) === fold(row.name))?.id ??
        owners.find((item) => (row.taxNo && item.tax_no === row.taxNo) || (row.tckn && item.tckn === row.tckn))?.id;
      if (!owner) {
        owner = randomUUID();
        const { name, taxNo, tckn, note } = row;
        people.push({ id: owner, data: JSON.stringify({ name, taxNo, tckn, note }) });
        owners.push({ id: owner, name, tax_no: taxNo, tckn });
      }
      for (const { month, amount } of row.amounts) {
        const key = `${owner}|${month}`;
        const current = amounts.get(key);
        if (current === undefined) {
          amounts.set(key, amount);
          receipts.push({ owner, month, amount });
        } else if (current !== amount) {
          different.push(`${row.name}, ${monthLabel(month)}`);
        }
      }
    }
    if (people.length || receipts.length) {
      await sql.transaction([
        ...people.map((item) => sql`insert into office_people (id, office_id, data) values (${item.id}, ${office.id}, ${item.data}::jsonb)`),
        ...receipts.map((item) => sql`insert into office_receipts (owner_id, month, amount)
          values (${item.owner}, ${item.month}, ${item.amount}) on conflict do nothing`),
      ]);
    }
    return NextResponse.json({ people: people.length, receipts: receipts.length, different });
  });
}
