import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { appendAuditLog, readDb, writeDb } from "@/lib/db/store";
import { extractSheetResourceId } from "@/lib/zoho";
import type { ZohoFieldMapping, ZohoMatchKey, ZohoProvider } from "@/lib/types";

export async function GET() {
  try {
    await requireAuth();
    const db = await readDb();
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    return NextResponse.json({
      zoho: {
        ...db.zoho,
        provider: db.zoho.provider || "ZOHO_SHEET",
        sheetResourceId: db.zoho.sheetResourceId || "",
        worksheetName: db.zoho.worksheetName || "Sheet1",
        clientSecret: db.zoho.clientSecret ? "••••••••" : "",
        refreshToken: db.zoho.refreshToken ? "CONNECTED" : "",
        accessToken: db.zoho.accessToken ? "ACTIVE" : "",
        isConnected: Boolean(db.zoho.refreshToken),
      },
      redirectUri: `${appUrl}/api/zoho/callback`,
      webhookUrl: `${appUrl}/api/webhooks/zoho`,
      syncRuns: db.syncRuns.slice(0, 20),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = (await req.json()) as {
      provider?: ZohoProvider;
      dc?: string;
      orgName?: string;
      formLinkName?: string;
      reportLinkName?: string;
      sheetResourceId?: string;
      worksheetName?: string;
      clientId?: string;
      clientSecret?: string;
      refreshToken?: string;
      accessToken?: string;
      accessTokenExpiresAt?: string | null;
      webhookSecret?: string;
      matchKey?: ZohoMatchKey;
      fieldMapping?: Partial<ZohoFieldMapping>;
    };

    const db = await readDb();
    if (body.provider === "ZOHO_SHEET" || body.provider === "ZOHO_FORMS") {
      db.zoho.provider = body.provider;
    }
    if (body.dc !== undefined) db.zoho.dc = body.dc.trim() || "com";
    if (body.orgName !== undefined) db.zoho.orgName = body.orgName.trim();
    if (body.formLinkName !== undefined) db.zoho.formLinkName = body.formLinkName.trim();
    if (body.reportLinkName !== undefined) db.zoho.reportLinkName = body.reportLinkName.trim();
    if (body.sheetResourceId !== undefined) {
      db.zoho.sheetResourceId = extractSheetResourceId(body.sheetResourceId);
    }
    if (body.worksheetName !== undefined) db.zoho.worksheetName = body.worksheetName.trim();
    if (body.clientId !== undefined) db.zoho.clientId = body.clientId.trim();
    if (body.clientSecret !== undefined && body.clientSecret !== "••••••••") {
      db.zoho.clientSecret = body.clientSecret.trim();
    }
    if (body.refreshToken !== undefined && body.refreshToken !== "CONNECTED" && body.refreshToken.trim()) {
      db.zoho.refreshToken = body.refreshToken.trim();
    }
    if (body.accessToken !== undefined && body.accessToken !== "ACTIVE" && body.accessToken.trim()) {
      db.zoho.accessToken = body.accessToken.trim();
    }
    if (body.accessTokenExpiresAt !== undefined) {
      db.zoho.accessTokenExpiresAt = body.accessTokenExpiresAt;
    }
    if (body.webhookSecret !== undefined) db.zoho.webhookSecret = body.webhookSecret.trim();
    if (body.matchKey !== undefined) db.zoho.matchKey = body.matchKey;
    if (body.fieldMapping) {
      db.zoho.fieldMapping = { ...db.zoho.fieldMapping, ...body.fieldMapping };
    }
    db.zoho.updatedAt = new Date().toISOString();

    appendAuditLog(db, {
      userId: user.userId,
      userName: user.name,
      action: "UPDATE_ZOHO_CONFIG",
      entityType: "ZOHO_INTEGRATION",
      entityId: "1",
      details: {
        provider: db.zoho.provider,
        sheetResourceId: db.zoho.sheetResourceId,
        worksheetName: db.zoho.worksheetName,
        matchKey: db.zoho.matchKey,
      },
    });
    await writeDb(db);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
