import crypto from "crypto";
import fs from "fs";
import path from "path";
import { Pool } from "pg";
import { buildDailyAttendanceForCutoff } from "@/lib/payroll-engine";
import type { AppDatabaseState, AuditLog, CutoffHalf, CutoffPeriod } from "@/lib/types";
import { createInitialSeedState } from "./seed-data";

const LOCAL_DB_PATH = path.join(process.cwd(), "data", "local-db.json");

let pgPool: Pool | null = null;
let pgInitPromise: Promise<void> | null = null;

function getPgPool(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  if (!pgPool) {
    pgPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.PGSSL === "off" ? false : { rejectUnauthorized: false },
    });
  }
  return pgPool;
}

async function ensurePgBootstrap(pool: Pool): Promise<void> {
  if (!pgInitPromise) {
    pgInitPromise = (async () => {
      // Lightweight state snapshot table alongside relational schema for seamless atomic persistence
      await pool.query(`
        CREATE TABLE IF NOT EXISTS payroll_app_snapshot (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          state JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
      `);
    })();
  }
  await pgInitPromise;
}

function readLocalFile(): AppDatabaseState {
  try {
    if (fs.existsSync(LOCAL_DB_PATH)) {
      const raw = fs.readFileSync(LOCAL_DB_PATH, "utf8");
      return JSON.parse(raw) as AppDatabaseState;
    }
  } catch (err) {
    console.error("Failed to read local DB, re-seeding:", err);
  }
  const seeded = createInitialSeedState();
  writeLocalFile(seeded);
  return seeded;
}

function writeLocalFile(state: AppDatabaseState): void {
  const dir = path.dirname(LOCAL_DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(LOCAL_DB_PATH, JSON.stringify(state, null, 2), "utf8");
}

export async function readDb(): Promise<AppDatabaseState> {
  const pool = getPgPool();
  if (pool) {
    await ensurePgBootstrap(pool);
    const res = await pool.query<{ state: AppDatabaseState }>(
      "SELECT state FROM payroll_app_snapshot WHERE id = 1"
    );
    if (res.rows[0]?.state) {
      return res.rows[0].state;
    }
    const seeded = createInitialSeedState();
    await pool.query(
      `INSERT INTO payroll_app_snapshot (id, state, updated_at)
       VALUES (1, $1::jsonb, now())
       ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, updated_at = now()`,
      [JSON.stringify(seeded)]
    );
    return seeded;
  }
  return readLocalFile();
}

export async function writeDb(state: AppDatabaseState): Promise<void> {
  const pool = getPgPool();
  if (pool) {
    await ensurePgBootstrap(pool);
    await pool.query(
      `INSERT INTO payroll_app_snapshot (id, state, updated_at)
       VALUES (1, $1::jsonb, now())
       ON CONFLICT (id) DO UPDATE SET state = EXCLUDED.state, updated_at = now()`,
      [JSON.stringify(state)]
    );
    return;
  }
  writeLocalFile(state);
}

export function getStorageMode(): "postgres" | "local-json" {
  return process.env.DATABASE_URL ? "postgres" : "local-json";
}

export function appendAuditLog(
  db: AppDatabaseState,
  entry: Omit<AuditLog, "id" | "createdAt">
): void {
  db.auditLogs.unshift({
    ...entry,
    id: crypto.randomUUID(),
    createdAt: new Date().toISOString(),
  });
  if (db.auditLogs.length > 500) {
    db.auditLogs = db.auditLogs.slice(0, 500);
  }
}

export function computeCutoffDateBounds(year: number, month: number, half: CutoffHalf): {
  startDate: string;
  endDate: string;
} {
  const mm = String(month).padStart(2, "0");
  if (half === "FIRST_1_15") {
    return {
      startDate: `${year}-${mm}-01`,
      endDate: `${year}-${mm}-15`,
    };
  }
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    startDate: `${year}-${mm}-16`,
    endDate: `${year}-${mm}-${String(lastDay).padStart(2, "0")}`,
  };
}

export function recomputeCutoffAttendance(db: AppDatabaseState, cutoffId: string): CutoffPeriod | null {
  const cutoff = db.cutoffs.find((c) => c.id === cutoffId);
  if (!cutoff || cutoff.status === "LOCKED") return cutoff ?? null;

  const rebuilt = buildDailyAttendanceForCutoff({
    cutoff,
    employees: db.employees,
    shifts: db.shifts,
    holidays: db.holidays,
    rawPunches: db.rawPunches,
    policy: db.policy,
    existingRecords: db.dailyAttendance,
  });

  db.dailyAttendance = [
    ...db.dailyAttendance.filter((d) => d.cutoffId !== cutoffId),
    ...rebuilt,
  ];
  return cutoff;
}

export function recomputeAllOpenCutoffs(db: AppDatabaseState): void {
  for (const cutoff of db.cutoffs) {
    if (cutoff.status !== "LOCKED") {
      recomputeCutoffAttendance(db, cutoff.id);
    }
  }
}
