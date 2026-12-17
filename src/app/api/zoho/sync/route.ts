import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { runZohoSync } from "@/lib/zoho-sync-service";

export async function POST() {
  try {
    const user = await requireAuth();
    const result = await runZohoSync({ userId: user.userId, userName: user.name });
    if (!result.ok) {
      return NextResponse.json({ error: result.error, run: result.run }, { status: 400 });
    }
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
