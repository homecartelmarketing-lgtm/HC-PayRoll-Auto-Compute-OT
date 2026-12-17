import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { appendAuditLog, readDb, recomputeCutoffAttendance, writeDb } from "@/lib/db/store";

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const db = await readDb();

    const cutoff = db.cutoffs.find((c) => c.id === id);
    if (!cutoff) {
      return NextResponse.json({ error: "Cutoff not found" }, { status: 404 });
    }
    if (cutoff.status === "LOCKED") {
      return NextResponse.json({ error: "Cutoff is locked and cannot be recomputed" }, { status: 409 });
    }

    recomputeCutoffAttendance(db, id);
    appendAuditLog(db, {
      userId: user.userId,
      userName: user.name,
      action: "RECOMPUTE_CUTOFF",
      entityType: "CUTOFF",
      entityId: id,
      details: { startDate: cutoff.startDate, endDate: cutoff.endDate },
    });
    await writeDb(db);

    return NextResponse.json({ ok: true, cutoff });
  } catch (err) {
    return handleApiError(err);
  }
}
