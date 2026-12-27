import { NextResponse } from "next/server";
import { cleanText, fail } from "@/lib/masraf/server";
import { readVault, withOwner, writeVault } from "@/lib/office/server";
import type { VaultSection } from "@/lib/office/types";

export async function GET(request: Request) {
  return withOwner(request, async (office) =>
    NextResponse.json(await readVault(office.id), { headers: { "Cache-Control": "no-store" } }));
}

export async function PUT(request: Request) {
  return withOwner(request, async (office) => {
    const body = (await request.json().catch(() => null)) as unknown;
    if (!Array.isArray(body) || body.length > 50) {
      return fail("Bilgiler eksik.", 400);
    }
    const sections: VaultSection[] = body.map((section) => ({
      title: cleanText(section?.title, 80),
      rows: (Array.isArray(section?.rows) ? section.rows.slice(0, 200) : [])
        .map((row: Record<string, unknown> | null) => ({ label: cleanText(row?.label, 120), value: cleanText(row?.value, 300) }))
        .filter((row: { label: string; value: string }) => row.label || row.value),
    }));
    await writeVault(office.id, sections.filter((section) => section.title || section.rows.length));
    return NextResponse.json({ ok: true });
  });
}
