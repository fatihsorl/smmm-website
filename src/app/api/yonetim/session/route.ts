import { NextResponse } from "next/server";
import { isOwnerRequest } from "@/lib/office/server";

export async function GET() {
  return NextResponse.json({ authenticated: await isOwnerRequest().catch(() => false) });
}
