import crypto from "crypto";
import {
  appendAuditLog,
  readDb,
  recomputeAllOpenCutoffs,
  writeDb,
} from "@/lib/db/store";
import {
  fetchZohoFormsRecords,
  normalizeIncomingRecord,
  refreshZohoAccessToken,
} from "@/lib/zoho";
import type { SyncRun } from "@/lib/types";

export async function runZohoSync(actor: { userId: string | null; userName: string }) {
  const db = await readDb();
  const run: SyncRun = {
    id: crypto.randomUUID(),
    source: "ZOHO_API",
    startedAt: new Date().toISOString(),
    finishedAt: null,
    recordsFetched: 0,
    recordsInserted: 0,
    recordsSkipped: 0,
    status: "RUNNING",
    errorLog: null,
  };

  try {
    let accessToken = db.zoho.accessToken;
    const isExpired =
      !accessToken ||
      !db.zoho.accessTokenExpiresAt ||
      new Date(db.zoho.accessTokenExpiresAt).getTime() <= Date.now();

    if (isExpired) {
      const refreshed = await refreshZohoAccessToken(db.zoho);
      accessToken = refreshed.accessToken;
      db.zoho.accessToken = refreshed.accessToken;
      db.zoho.accessTokenExpiresAt = refreshed.expiresAt;
    }

    const records = await fetchZohoFormsRecords({ zoho: db.zoho, accessToken });
    run.recordsFetched = records.length;

    const existingExternal = new Set(db.rawPunches.map((p) => p.externalId));
    for (const record of records) {
      const normalized = normalizeIncomingRecord({
        record,
        mapping: db.zoho.fieldMapping,
        matchKey: db.zoho.matchKey,
        employees: db.employees,
        source: "ZOHO_API",
      });
      if (!normalized || existingExternal.has(normalized.externalId)) {
        run.recordsSkipped++;
        continue;
      }
      db.rawPunches.push(normalized);
      existingExternal.add(normalized.externalId);
      run.recordsInserted++;
    }

    recomputeAllOpenCutoffs(db);
    run.status = "SUCCESS";
    run.finishedAt = new Date().toISOString();
    db.zoho.lastSyncAt = run.finishedAt;
    db.zoho.lastSyncStatus = `SUCCESS (+${run.recordsInserted} new)`;
    db.syncRuns.unshift(run);

    appendAuditLog(db, {
      userId: actor.userId,
      userName: actor.userName,
      action: "ZOHO_SYNC_SUCCESS",
      entityType: "SYNC_RUN",
      entityId: run.id,
      details: {
        fetched: run.recordsFetched,
        inserted: run.recordsInserted,
        skipped: run.recordsSkipped,
      },
    });
    await writeDb(db);
    return { ok: true as const, run };
  } catch (err) {
    run.status = "FAILED";
    run.finishedAt = new Date().toISOString();
    run.errorLog = err instanceof Error ? err.message : "Unknown Zoho sync error";
    db.zoho.lastSyncStatus = `FAILED: ${run.errorLog.slice(0, 80)}`;
    db.syncRuns.unshift(run);
    await writeDb(db);
    return { ok: false as const, run, error: run.errorLog };
  }
}
