import { NextResponse } from "next/server";
import { currentOffice } from "@/lib/office/server";
import type { SessionInfo } from "@/lib/office/types";

export async function GET() {
  const office = await currentOffice().catch((error) => {
    console.error("Yonetim session error:", error instanceof Error ? error.message : "bilinmeyen");
    return null;
  });
  const info: SessionInfo = { office: office && { id: office.id, name: office.name, admin: office.admin, software: office.software } };
  return NextResponse.json(info, { headers: { "Cache-Control": "no-store" } });
}
