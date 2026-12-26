import { NextResponse } from "next/server";
import { db } from "@/lib/masraf/server";
import { openSecrets, withOwner } from "@/lib/office/server";

/** Mükellefler tablosu için bütün giriş bilgileri; anahtar mükellef kimliği. */
export async function GET(request: Request) {
  return withOwner(request, async () => {
    const rows = await db()`select id, secrets from office_clients`;
    return NextResponse.json(
      Object.fromEntries(rows.map((row) => [row.id, openSecrets(row.id, row.secrets)])),
      { headers: { "Cache-Control": "no-store" } },
    );
  });
}
