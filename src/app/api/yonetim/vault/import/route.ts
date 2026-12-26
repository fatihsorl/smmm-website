import { NextResponse } from "next/server";
import { fail } from "@/lib/masraf/server";
import { ImportError, readVaultSheet } from "@/lib/office/import";
import { readVault, withOwner, writeVault } from "@/lib/office/server";

export const maxDuration = 60;

/** Excel'in ŞİFRELER sayfasını yalnızca defter boşken alır; yazılı şifrelerin üstüne yazmaz. */
export async function POST(request: Request) {
  return withOwner(request, async () => {
    const file = (await request.formData().catch(() => null))?.get("file");
    if (!(file instanceof File)) {
      return fail("Excel dosyasını seçin.", 400);
    }
    if ((await readVault()).length) {
      return fail("Şifreler zaten kayıtlı. Değiştirmek için Düzenle’ye basın.", 400);
    }
    try {
      const sections = await readVaultSheet(await file.arrayBuffer());
      await writeVault(sections);
      return NextResponse.json({ added: sections.reduce((total, section) => total + section.rows.length, 0) });
    } catch (error) {
      if (error instanceof ImportError) {
        return fail(error.message, 400);
      }
      throw error;
    }
  });
}
