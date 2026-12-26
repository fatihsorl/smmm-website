import { NextResponse } from "next/server";
import { extractInvoiceRows } from "@/lib/invoice-extract";
import { fail, receiptType, withUser } from "@/lib/masraf/server";

export const maxDuration = 60;

export async function POST(request: Request) {
  return withUser(request, async () => {
    const file = (await request.formData()).get("file");
    const mimeType = file instanceof File ? receiptType(file) : null;
    if (!(file instanceof File) || !mimeType) {
      return fail("JPG, PNG, WEBP, HEIC veya PDF yükleyin.", 400);
    }
    try {
      const rows = await extractInvoiceRows({
        filename: file.name,
        mimeType,
        bytes: Buffer.from(await file.arrayBuffer()),
      });
      return NextResponse.json({ rows });
    } catch (error) {
      console.error("Masraf extract error:", error);
      return fail("Fiş okunamadı.", 502);
    }
  });
}
