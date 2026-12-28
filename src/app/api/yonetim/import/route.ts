import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { fail } from "@/lib/masraf/server";
import { ImportError, readWorkbook } from "@/lib/office/import";
import { KIND_LABELS } from "@/lib/office/rules";
import { sealSecrets, officeDb, withOwner } from "@/lib/office/server";
import type { ImportPreview } from "@/lib/office/types";
import { isoDay } from "@/lib/tax-calendar";

export const maxDuration = 60;

const fold = (value: string) => value.toLocaleUpperCase("tr").replace(/\s+/g, "");

/** Önce ön izleme döner; "commit" gelirse yalnızca panelde olmayan mükellefleri ekler. */
export async function POST(request: Request) {
  return withOwner(request, async (office) => {
    const form = await request.formData().catch(() => null);
    const file = form?.get("file");
    if (!(file instanceof File)) {
      return fail("Excel dosyasını seçin.", 400);
    }
    let book: Awaited<ReturnType<typeof readWorkbook>>;
    try {
      book = await readWorkbook(await file.arrayBuffer(), isoDay(new Date()).slice(0, 7));
    } catch (error) {
      if (error instanceof ImportError) {
        return fail(error.message, 400);
      }
      throw error;
    }

    const sql = await officeDb();
    const saved = await sql`select data->>'name' as name, data->>'taxNo' as tax_no from office_clients where office_id = ${office.id}`;
    const names = new Set(saved.map((row) => fold(row.name)));
    const taxNos = new Set(saved.map((row) => row.tax_no).filter(Boolean));
    const seen = new Set<string>();
    const rows = book.clients.map((item) => {
      const key = fold(item.client.name);
      const exists =
        names.has(key) || seen.has(key) || (item.client.taxNo !== "" && taxNos.has(item.client.taxNo));
      seen.add(key);
      return { ...item, exists };
    });
    const fresh = rows.filter((row) => !row.exists);
    const commit = form?.get("commit") === "1";

    if (commit && fresh.length) {
      await sql.transaction(
        fresh.flatMap(({ client, secrets, approved }) => {
          const id = randomUUID();
          return [
            sql`insert into office_clients (id, office_id, data, secrets)
                values (${id}, ${office.id}, ${JSON.stringify(client)}::jsonb, ${sealSecrets(id, secrets)})`,
            ...approved.map(
              (kind) => sql`insert into office_marks (client_id, month, kind, status)
                            values (${id}, ${book.month}, ${kind}, 'onay')`,
            ),
          ];
        }),
      );
    }

    const preview: ImportPreview = {
      month: book.month,
      added: commit ? fresh.length : 0,
      rows: rows.map(({ client, secrets, approved, warnings, exists }) => {
        const duties = client.duties[0];
        return {
          name: client.name,
          type: client.type,
          duties: [
            duties.kdv ? KIND_LABELS.kdv : "",
            duties.kdv2 ? KIND_LABELS.kdv2 : "",
            duties.muhtasar === "yok" ? "" : duties.muhtasar === "uc" ? "Muhtasar (3 aylık)" : "Muhtasar",
            duties.sgk ? KIND_LABELS.sgk : "",
            duties.defter ? (duties.defterAylik ? "e-Defter (aylık)" : "e-Defter (3 aylık)") : "",
          ].filter(Boolean),
          approved: approved.length,
          hasGib: Boolean(secrets.gibUser && secrets.gibPassword),
          hasSgk: Boolean(secrets.sgkUser && secrets.sgkSystem),
          exists,
          warnings,
        };
      }),
    };
    return NextResponse.json(preview, { headers: { "Cache-Control": "no-store" } });
  });
}
