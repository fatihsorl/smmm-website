import { NextResponse } from "next/server";
import { cleanText, db, fail, isUuid, receiptType, withUser } from "@/lib/masraf/server";

const isDate = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  new Date(`${value}T00:00:00Z`).toJSON()?.slice(0, 10) === value;

export async function POST(request: Request) {
  return withUser(request, async (user) => {
    const form = await request.formData();
    const text = (key: string, max?: number) => cleanText(form.get(key), max);
    const id = text("id");
    const clientId = text("clientId");
    const type = text("type");
    const date = text("date");
    const amount = Number(text("amount"));
    if (
      !isUuid(id) ||
      !isUuid(clientId) ||
      (type !== "masraf" && type !== "odeme") ||
      !isDate(date) ||
      !Number.isSafeInteger(amount) ||
      amount <= 0
    ) {
      return fail("Müvekkil, tutar ve tarihi kontrol edin.", 400);
    }

    const file = form.get("receipt");
    let receipt: string | null = null;
    let mimeType: string | null = null;
    if (file instanceof File) {
      mimeType = receiptType(file);
      if (!mimeType) {
        return fail("Fiş JPG, PNG, WEBP, HEIC veya PDF olmalı.", 400);
      }
      receipt = Buffer.from(await file.arrayBuffer()).toString("base64");
    }

    const sql = db();
    const [client] = await sql`select 1 from clients where id = ${clientId} and user_id = ${user.id}`;
    if (!client) {
      return fail("Müvekkil bulunamadı.", 404);
    }
    await sql`
      insert into entries (id, user_id, client_id, type, date, amount, category, seller,
        receipt_no, note, receipt, receipt_name, receipt_type)
      values (${id}, ${user.id}, ${clientId}, ${type}, ${date}, ${amount}, ${text("category", 60)},
        ${text("seller")}, ${text("receiptNo", 60)}, ${text("note", 1000)},
        decode(${receipt}, 'base64'), ${file instanceof File ? file.name.slice(-150) : null}, ${mimeType})
      on conflict (id) do nothing`;
    return NextResponse.json({ ok: true });
  });
}
