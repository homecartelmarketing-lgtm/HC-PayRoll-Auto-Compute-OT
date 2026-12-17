import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { appendAuditLog, readDb, writeDb } from "@/lib/db/store";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const body = (await req.json().catch(() => ({}))) as {
      action?: "LOCK" | "UNLOCK";
      force?: boolean;
    };
    const action = body.action || "LOCK";

    const db = await readDb();
    const cutoff = db.cutoffs.find((c) => c.id === id);
    if (!cutoff) {
      return NextResponse.json({ error: "Cutoff not found" }, { status: 404 });
    }

    if (action === "UNLOCK") {
      if (user.role !== "ADMIN") {
        return NextResponse.json({ error: "Only Admins can unlock a locked cutoff" }, { status: 403 });
      }
      cutoff.status = "REVIEW";
      cutoff.lockedById = null;
      cutoff.lockedAt = null;
      appendAuditLog(db, {
        userId: user.userId,
        userName: user.name,
        action: "UNLOCK_CUTOFF",
        entityType: "CUTOFF",
        entityId: id,
        details: {},
      });
      await writeDb(db);
      return NextResponse.json({ cutoff });
    }

    // Check unresolved exceptions and pending OT before locking unless forced
    const rows = db.dailyAttendance.filter((d) => d.cutoffId === id);
    const openExceptions = rows.filter((d) => !d.exceptionResolved && d.exceptionType !== "NONE").length;
    const pendingOt = rows.filter((d) => d.otStatus === "PENDING").length;

    if ((openExceptions > 0 || pendingOt > 0) && !body.force) {
      return NextResponse.json(
        {
          error: `Cannot lock cutoff: ${openExceptions} open exception(s) and ${pendingOt} pending OT item(s) remain.`,
          openExceptions,
          pendingOt,
        },
        { status: 409 }
      );
    }

    cutoff.status = "LOCKED";
    cutoff.lockedById = user.userId;
    cutoff.lockedAt = new Date().toISOString();

    appendAuditLog(db, {
      userId: user.userId,
      userName: user.name,
      action: "LOCK_CUTOFF",
      entityType: "CUTOFF",
      entityId: id,
      details: { forced: !!body.force, openExceptions, pendingOt },
    });
    await writeDb(db);

    return NextResponse.json({ cutoff });
  } catch (err) {
    return handleApiError(err);
  }
}
