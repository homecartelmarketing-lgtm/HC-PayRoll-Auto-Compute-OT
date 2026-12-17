import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { readDb } from "@/lib/db/store";
import { buildZohoAuthUrl } from "@/lib/zoho";

export async function GET() {
  try {
    await requireAuth();
    const db = await readDb();
    if (!db.zoho.clientId || !db.zoho.clientSecret) {
      return NextResponse.json(
        { error: "Save Zoho Client ID and Client Secret in Settings first." },
        { status: 400 }
      );
    }
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const redirectUri = `${appUrl}/api/zoho/callback`;
    const state = crypto.randomBytes(16).toString("hex");
    const authUrl = buildZohoAuthUrl(db.zoho, redirectUri, state);
    return NextResponse.json({ authUrl, redirectUri });
  } catch (err) {
    return handleApiError(err);
  }
}
