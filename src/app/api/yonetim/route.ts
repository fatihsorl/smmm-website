import { NextResponse } from "next/server";
import { loadOfficeData } from "@/lib/office/data";
import { withOwner } from "@/lib/office/server";

export async function GET(request: Request) {
  return withOwner(request, async (office) =>
    NextResponse.json(await loadOfficeData(office.id), { headers: { "Cache-Control": "no-store" } }),
  );
}
