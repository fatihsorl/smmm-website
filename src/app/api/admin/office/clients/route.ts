import { NextResponse } from "next/server";
import { db, fail } from "@/lib/masraf/server";
import { readClient, withOwner } from "@/lib/office/server";

export async function POST(request: Request) {
  return withOwner(request, async () => {
    const client = readClient(await request.json().catch(() => null));
    if (typeof client === "string") {
      return fail(client, 400);
    }
    const { id, ...data } = client;
    await db()`
      insert into office_clients (id, data) values (${id}, ${JSON.stringify(data)}::jsonb)
      on conflict (id) do update set data = excluded.data`;
    return NextResponse.json({ ok: true });
  });
}
