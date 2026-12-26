import { NextResponse } from "next/server";
import { hasVisionProvider, isAdminConfigured, isAdminRequest } from "@/lib/admin-auth";
import { isOwnerRequest } from "@/lib/office/server";

export async function GET() {
  const [authenticated, owner] = await Promise.all([
    isAdminRequest(),
    isOwnerRequest().catch(() => false),
  ]);
  return NextResponse.json({
    authenticated: authenticated || owner,
    /** Beyanname takibi yalnızca müşavirin kendi şifresiyle açılır. */
    owner,
    configured: isAdminConfigured(),
    visionReady: hasVisionProvider(),
  });
}
