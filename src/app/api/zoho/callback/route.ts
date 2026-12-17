import { NextRequest, NextResponse } from "next/server";
import { appendAuditLog, readDb, writeDb } from "@/lib/db/store";
import { exchangeZohoAuthCode } from "@/lib/zoho";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const error = req.nextUrl.searchParams.get("error");
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";

  if (error || !code) {
    return NextResponse.redirect(
      `${appUrl}/settings/zoho?oauth=error&reason=${encodeURIComponent(error || "missing_code")}`
    );
  }

  try {
    const db = await readDb();
    const redirectUri = `${appUrl}/api/zoho/callback`;
    const tokens = await exchangeZohoAuthCode({
      dc: db.zoho.dc,
      clientId: db.zoho.clientId,
      clientSecret: db.zoho.clientSecret,
      redirectUri,
      code,
    });

    db.zoho.accessToken = tokens.accessToken;
    if (tokens.refreshToken) {
      db.zoho.refreshToken = tokens.refreshToken;
    }
    db.zoho.accessTokenExpiresAt = tokens.expiresAt;
    db.zoho.lastSyncStatus = "OAUTH_CONNECTED";
    db.zoho.updatedAt = new Date().toISOString();

    appendAuditLog(db, {
      userId: null,
      userName: "Zoho OAuth",
      action: "ZOHO_OAUTH_CONNECTED",
      entityType: "ZOHO_INTEGRATION",
      entityId: "1",
      details: { dc: db.zoho.dc, orgName: db.zoho.orgName },
    });
    await writeDb(db);

    return NextResponse.redirect(`${appUrl}/settings/zoho?oauth=success`);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "oauth_failed";
    return NextResponse.redirect(
      `${appUrl}/settings/zoho?oauth=error&reason=${encodeURIComponent(msg.slice(0, 150))}`
    );
  }
}
