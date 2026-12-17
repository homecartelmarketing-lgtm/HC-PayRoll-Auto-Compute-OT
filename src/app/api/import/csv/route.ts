import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import {
  appendAuditLog,
  readDb,
  recomputeAllOpenCutoffs,
  writeDb,
} from "@/lib/db/store";
import { normalizeIncomingRecords, parseCsvText } from "@/lib/zoho";
import type { SyncRun, ZohoFieldMapping } from "@/lib/types";

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = (await req.json()) as {
      csvText?: string;
      mappingOverride?: Partial<ZohoFieldMapping>;
    };

    if (!body.csvText || !body.csvText.trim()) {
      return NextResponse.json({ error: "CSV content is required" }, { status: 400 });
    }

    const db = await readDb();
    const { headers, rows } = parseCsvText(body.csvText);
    const mapping: ZohoFieldMapping = {
      ...db.zoho.fieldMapping,
      ...(body.mappingOverride || {}),
    };

    const run: SyncRun = {
      id: crypto.randomUUID(),
      source: "CSV",
      startedAt: new Date().toISOString(),
      finishedAt: null,
      recordsFetched: rows.length,
      recordsInserted: 0,
      recordsSkipped: 0,
      status: "RUNNING",
      errorLog: null,
    };

    const existingExternal = new Set(db.rawPunches.map((p) => p.externalId));
    let unmatchedCount = 0;

    for (const row of rows) {
      const normalizedList = normalizeIncomingRecords({
        record: row,
        mapping,
        matchKey: db.zoho.matchKey,
        employees: db.employees,
        source: "CSV",
      });
      if (normalizedList.length === 0) {
        run.recordsSkipped++;
        continue;
      }
      for (const normalized of normalizedList) {
        if (existingExternal.has(normalized.externalId)) {
          run.recordsSkipped++;
          continue;
        }
        if (!normalized.employeeId) unmatchedCount++;
        db.rawPunches.push(normalized);
        existingExternal.add(normalized.externalId);
        run.recordsInserted++;
      }
    }

    recomputeAllOpenCutoffs(db);
    run.status = "SUCCESS";
    run.finishedAt = new Date().toISOString();
    db.zoho.lastSyncAt = run.finishedAt;
    db.zoho.lastSyncStatus = `CSV IMPORT (+${run.recordsInserted} new)`;
    db.syncRuns.unshift(run);

    appendAuditLog(db, {
      userId: user.userId,
      userName: user.name,
      action: "CSV_IMPORT",
      entityType: "SYNC_RUN",
      entityId: run.id,
      details: {
        headers,
        fetched: run.recordsFetched,
        inserted: run.recordsInserted,
        skipped: run.recordsSkipped,
        unmatchedCount,
      },
    });
    await writeDb(db);

    return NextResponse.json({ ok: true, run, headers, unmatchedCount });
  } catch (err) {
    return handleApiError(err);
  }
}
