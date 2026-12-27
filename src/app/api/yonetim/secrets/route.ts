import { NextResponse } from "next/server";
import { openSecrets, query, withOwner } from "@/lib/office/server";

/** Mükellefler tablosu için bütün giriş bilgileri; anahtar mükellef kimliği. */
export async function GET(request: Request) {
  return withOwner(request, async (office) => {
    const rows = await query`select id, secrets from office_clients where office_id = ${office.id}`;
    return NextResponse.json(
      Object.fromEntries(rows.map((row) => [row.id, openSecrets(row.id, row.secrets)])),
      { headers: { "Cache-Control": "no-store" } },
    );
  });
}
