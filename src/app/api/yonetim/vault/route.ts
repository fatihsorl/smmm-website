import { NextResponse } from "next/server";
import { cleanText, fail } from "@/lib/masraf/server";
import { readVault, withOwner, writeVault } from "@/lib/office/server";
import type { VaultSection } from "@/lib/office/types";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

/** Şifreler yalnızca "goster=1" ile gelir; aksi halde sadece başlık ve adlar döner. */
export async function GET(request: Request) {
  return withOwner(request, async () => {
    const sections = await readVault();
    const show = new URL(request.url).searchParams.get("goster") === "1";
    return NextResponse.json(
      show ? sections : sections.map((section) => ({
        ...section,
        rows: section.rows.map((row) => ({ label: row.label, value: "" })),
      })),
      NO_STORE,
    );
  });
}

export async function PUT(request: Request) {
  return withOwner(request, async () => {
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
    await writeVault(sections.filter((section) => section.title || section.rows.length));
    return NextResponse.json({ ok: true });
  });
}
