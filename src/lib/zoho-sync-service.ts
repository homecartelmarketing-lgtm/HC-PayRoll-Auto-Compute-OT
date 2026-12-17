import crypto from "crypto";
import {
  appendAuditLog,
  readDb,
  recomputeAllOpenCutoffs,
  writeDb,
} from "@/lib/db/store";
import {
  fetchZohoFormsRecords,
  fetchZohoSheetRecords,
  normalizeIncomingRecords,
  refreshZohoAccessToken,
} from "@/lib/zoho";
import type { SyncRun } from "@/lib/types";

declare global {
  // eslint-disable-next-line no-var
  var __hcZohoSyncInFlight: boolean | undefined;
  // eslint-disable-next-line no-var
  var __hcZohoAutoSyncActive: boolean | undefined;
  // eslint-disable-next-line no-var
  var __hcZohoAutoSyncIntervalMin: number | undefined;
  // eslint-disable-next-line no-var
  var __hcZohoAutoSyncNextRunAt: string | undefined;
}

export function getAutoSyncStatus() {
  return {
    active: Boolean(globalThis.__hcZohoAutoSyncActive),
    intervalMinutes: globalThis.__hcZohoAutoSyncIntervalMin ?? 15,
    inFlight: Boolean(globalThis.__hcZohoSyncInFlight),
    nextRunAt: globalThis.__hcZohoAutoSyncNextRunAt ?? null,
  };
}

export async function getValidZohoAccessToken() {
  const db = await readDb();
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
    await writeDb(db);
  }
  return { db, accessToken };
}

export async function runZohoSync(actor: { userId: string | null; userName: string }) {
  if (globalThis.__hcZohoSyncInFlight) {
    return {
      ok: false as const,
      error: "A Zoho sync is already in progress. Try again in a few seconds.",
      run: null,
    };
  }

  globalThis.__hcZohoSyncInFlight = true;
  try {
    const db = await readDb();
    const provider = db.zoho.provider || "ZOHO_SHEET";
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

      const records =
        provider === "ZOHO_SHEET"
          ? await fetchZohoSheetRecords({ zoho: db.zoho, accessToken })
          : await fetchZohoFormsRecords({ zoho: db.zoho, accessToken });

      run.recordsFetched = records.length;

      const existingExternal = new Set(db.rawPunches.map((p) => p.externalId));
      for (const record of records) {
        const normalizedList = normalizeIncomingRecords({
          record,
          mapping: db.zoho.fieldMapping,
          matchKey: db.zoho.matchKey,
          employees: db.employees,
          source: "ZOHO_API",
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
          db.rawPunches.push(normalized);
          existingExternal.add(normalized.externalId);
          run.recordsInserted++;
        }
      }

      recomputeAllOpenCutoffs(db);
      run.status = "SUCCESS";
      run.finishedAt = new Date().toISOString();
      db.zoho.lastSyncAt = run.finishedAt;
      db.zoho.lastSyncStatus = `${provider} SUCCESS (+${run.recordsInserted} new)`;
      db.syncRuns.unshift(run);
      if (db.syncRuns.length > 50) {
        db.syncRuns = db.syncRuns.slice(0, 50);
      }

      appendAuditLog(db, {
        userId: actor.userId,
        userName: actor.userName,
        action: "ZOHO_SYNC_SUCCESS",
        entityType: "SYNC_RUN",
        entityId: run.id,
        details: {
          provider,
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
      if (db.syncRuns.length > 50) {
        db.syncRuns = db.syncRuns.slice(0, 50);
      }
      await writeDb(db);
      return { ok: false as const, run, error: run.errorLog };
    }
  } finally {
    globalThis.__hcZohoSyncInFlight = false;
  }
}
