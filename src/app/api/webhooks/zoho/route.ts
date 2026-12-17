import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  appendAuditLog,
  readDb,
  recomputeAllOpenCutoffs,
  writeDb,
} from "@/lib/db/store";
import { normalizeIncomingRecords } from "@/lib/zoho";

export async function POST(req: NextRequest) {
  try {
    const db = await readDb();
    const headerSecret =
      req.headers.get("x-webhook-secret") ||
      req.nextUrl.searchParams.get("secret") ||
      "";

    if (db.zoho.webhookSecret && headerSecret !== db.zoho.webhookSecret) {
      return NextResponse.json({ error: "Invalid webhook secret" }, { status: 401 });
    }

    const contentType = req.headers.get("content-type") || "";
    let payload: Record<string, unknown> = {};

    if (contentType.includes("application/json")) {
      const json = (await req.json()) as Record<string, unknown>;
      payload = json;
    } else if (contentType.includes("application/x-www-form-urlencoded")) {
      const form = await req.formData();
      form.forEach((v, k) => {
        payload[k] = String(v);
      });
    } else {
      const text = await req.text();
      payload = JSON.parse(text) as Record<string, unknown>;
    }

    const records = Array.isArray(payload.records)
      ? (payload.records as Record<string, unknown>[])
      : [payload];

    const existingExternal = new Set(db.rawPunches.map((p) => p.externalId));
    let inserted = 0;
    let skipped = 0;

    for (const rec of records) {
      const normalizedList = normalizeIncomingRecords({
        record: rec,
        mapping: db.zoho.fieldMapping,
        matchKey: db.zoho.matchKey,
        employees: db.employees,
        source: "WEBHOOK",
      });
      if (normalizedList.length === 0) {
        skipped++;
        continue;
      }
      for (const normalized of normalizedList) {
        if (existingExternal.has(normalized.externalId)) {
          skipped++;
          continue;
        }
        db.rawPunches.push(normalized);
        existingExternal.add(normalized.externalId);
        inserted++;
      }
    }

    if (inserted > 0) {
      recomputeAllOpenCutoffs(db);
    }

    const now = new Date().toISOString();
    db.syncRuns.unshift({
      id: crypto.randomUUID(),
      source: "WEBHOOK",
      startedAt: now,
      finishedAt: now,
      recordsFetched: records.length,
      recordsInserted: inserted,
      recordsSkipped: skipped,
      status: "SUCCESS",
      errorLog: null,
    });
    db.zoho.lastSyncAt = now;
    db.zoho.lastSyncStatus = `WEBHOOK (+${inserted} new)`;

    appendAuditLog(db, {
      userId: null,
      userName: "Zoho Webhook",
      action: "ZOHO_WEBHOOK_RECEIVED",
      entityType: "RAW_PUNCH",
      entityId: "batch",
      details: { inserted, skipped },
    });
    await writeDb(db);

    return NextResponse.json({ ok: true, inserted, skipped });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Webhook processing failed" },
      { status: 400 }
    );
  }
}
