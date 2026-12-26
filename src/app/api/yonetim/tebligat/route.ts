import { NextResponse } from "next/server";
import { db, fail } from "@/lib/masraf/server";
import { readTebligatMails } from "@/lib/office/mailbox";
import { withOwner } from "@/lib/office/server";
import { toNotices } from "@/lib/office/tebligat";
import type { OfficeClient } from "@/lib/office/types";

export const maxDuration = 30;

export async function GET(request: Request) {
  return withOwner(request, async () => {
    const rows = await db()`select id, data from office_clients`;
    const clients = rows.map((row) => ({ ...(row.data as OfficeClient), id: row.id as string }));
    try {
      const notices = toNotices(await readTebligatMails(), clients);
      return NextResponse.json({ notices }, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
      console.error("[tebligat]", error instanceof Error ? error.message : "bilinmeyen");
      return fail("Tebligat e-postaları okunamadı.", 502);
    }
  });
}
