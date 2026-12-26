import { NextResponse } from "next/server";
import { endSession, withUser } from "@/lib/masraf/server";

export async function POST(request: Request) {
  return withUser(request, async () => {
    const response = NextResponse.json({ ok: true });
    await endSession(response);
    return response;
  });
}
