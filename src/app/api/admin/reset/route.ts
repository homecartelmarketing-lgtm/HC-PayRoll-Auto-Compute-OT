import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { appendAuditLog, readDb, writeDb } from "@/lib/db/store";

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth(["ADMIN"]);
    const body = (await req.json().catch(() => ({}))) as { confirm?: string };
    if (body.confirm !== "CLEAR_DUMMY_DATA") {
      return NextResponse.json(
        { error: 'Send {"confirm":"CLEAR_DUMMY_DATA"} to clear employee and punch records.' },
        { status: 400 }
      );
    }

    const db = await readDb();
    const prevCounts = {
      employees: db.employees.length,
      rawPunches: db.rawPunches.length,
      dailyAttendance: db.dailyAttendance.length,
    };

    db.employees = [];
    db.salaryRates = [];
    db.rawPunches = [];
    db.dailyAttendance = [];
    db.syncRuns = [];
    db.cutoffs = db.cutoffs.map((c) => ({
      ...c,
      status: "DRAFT",
      lockedById: null,
      lockedAt: null,
    }));
    db.zoho.lastSyncAt = null;
    db.zoho.lastSyncStatus = "NOT_SYNCED_YET";

    appendAuditLog(db, {
      userId: user.userId,
      userName: user.name,
      action: "CLEAR_DUMMY_DATA",
      entityType: "SYSTEM",
      entityId: "1",
      details: prevCounts,
    });
    await writeDb(db);

    return NextResponse.json({ ok: true, cleared: prevCounts });
  } catch (err) {
    return handleApiError(err);
  }
}
