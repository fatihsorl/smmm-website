import { db, fail, isUuid, withUser } from "@/lib/masraf/server";

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withUser(request, async (user) => {
    const { id } = await params;
    const [row] = isUuid(id)
      ? await db()`
          select encode(receipt, 'base64') as data, receipt_name as name, receipt_type as type
          from entries where id = ${id} and user_id = ${user.id} and receipt is not null`
      : [];
    if (!row) {
      return fail("Fiş bulunamadı.", 404);
    }
    return new Response(new Uint8Array(Buffer.from(row.data, "base64")), {
      headers: {
        "Content-Type": row.type,
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(row.name)}`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  });
}
