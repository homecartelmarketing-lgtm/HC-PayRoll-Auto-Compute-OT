import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { appendAuditLog, readDb, writeDb } from "@/lib/db/store";
import { evaluateShiftHours } from "@/lib/payroll-engine";
import type { LeaveStatus, OtStatus, SiteMode } from "@/lib/types";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const body = (await req.json()) as {
      timeIn?: string | null;
      timeOut?: string | null;
      siteMode?: SiteMode;
      otStatus?: OtStatus;
      approvedOtHours?: number;
      otNote?: string;
      leaveStatus?: LeaveStatus;
      exceptionResolved?: boolean;
      resolutionNote?: string;
    };

    const db = await readDb();
    const rec = db.dailyAttendance.find((d) => d.id === id);
    if (!rec) {
      return NextResponse.json({ error: "Attendance record not found" }, { status: 404 });
    }

    const cutoff = db.cutoffs.find((c) => c.id === rec.cutoffId);
    if (cutoff?.status === "LOCKED") {
      return NextResponse.json({ error: "Cutoff is locked; unlock before editing" }, { status: 409 });
    }

    const before = { ...rec };

    // Time or leave override triggers re-evaluation of daily hours
    const timeOrLeaveChanged =
      body.timeIn !== undefined ||
      body.timeOut !== undefined ||
      body.leaveStatus !== undefined;

    if (body.timeIn !== undefined) rec.timeIn = body.timeIn || null;
    if (body.timeOut !== undefined) rec.timeOut = body.timeOut || null;
    if (body.siteMode !== undefined) rec.siteMode = body.siteMode;
    if (body.leaveStatus !== undefined) rec.leaveStatus = body.leaveStatus;

    if (timeOrLeaveChanged) {
      const shift = db.shifts.find((s) => s.id === rec.shiftId) ?? db.shifts[0];
      const isPaidLeave =
        rec.leaveStatus === "PAID_VL" ||
        rec.leaveStatus === "PAID_SL" ||
        rec.leaveStatus === "PAID_OB";
      const evaluated = evaluateShiftHours({
        timeIn: rec.timeIn,
        timeOut: rec.timeOut,
        shift,
        policy: db.policy,
        isRestDay: rec.isRestDay,
        isPaidLeave,
      });

      rec.presentHours = evaluated.presentHours;
      rec.absentHours =
        rec.leaveStatus === "UNPAID_ABSENT"
          ? db.policy.standardWorkHours
          : evaluated.absentHours;
      rec.tardinessMinutes = evaluated.tardinessMinutes;
      rec.tardinessHours = evaluated.tardinessHours;
      rec.undertimeMinutes = evaluated.undertimeMinutes;
      rec.undertimeHours = evaluated.undertimeHours;
      rec.detectedOtHours = evaluated.detectedOtHours;
      rec.ndHours = evaluated.ndHours;
      rec.ndotHours = evaluated.ndotHours;
      rec.manualOverride = true;

      if (rec.detectedOtHours > 0 && rec.otStatus === "NONE") {
        rec.otStatus = "PENDING";
      } else if (rec.detectedOtHours <= 0 && body.otStatus === undefined) {
        rec.otStatus = "NONE";
        rec.approvedOtHours = 0;
      }

      if (rec.timeIn && rec.timeOut && (rec.exceptionType === "MISSING_IN" || rec.exceptionType === "MISSING_OUT")) {
        rec.exceptionResolved = true;
      }
      if (rec.leaveStatus !== "NONE" && rec.exceptionType === "UNEXCUSED_ABSENCE") {
        rec.exceptionResolved = true;
      }
    }

    // OT Approval / Adjustment / Rejection
    if (body.otStatus !== undefined) {
      rec.otStatus = body.otStatus;
      if (body.otStatus === "APPROVED") {
        rec.approvedOtHours =
          body.approvedOtHours !== undefined ? Number(body.approvedOtHours) : rec.detectedOtHours;
      } else if (body.otStatus === "ADJUSTED") {
        rec.approvedOtHours = Math.max(0, Number(body.approvedOtHours ?? rec.detectedOtHours));
      } else if (body.otStatus === "REJECTED" || body.otStatus === "NONE") {
        rec.approvedOtHours = 0;
      }
    } else if (body.approvedOtHours !== undefined) {
      rec.approvedOtHours = Math.max(0, Number(body.approvedOtHours));
    }

    if (body.otNote !== undefined) rec.otNote = body.otNote;
    if (body.exceptionResolved !== undefined) rec.exceptionResolved = body.exceptionResolved;
    if (body.resolutionNote !== undefined) rec.resolutionNote = body.resolutionNote;
    rec.updatedAt = new Date().toISOString();

    appendAuditLog(db, {
      userId: user.userId,
      userName: user.name,
      action: "UPDATE_DAILY_ATTENDANCE",
      entityType: "DAILY_ATTENDANCE",
      entityId: rec.id,
      details: {
        date: rec.date,
        before: {
          timeIn: before.timeIn,
          timeOut: before.timeOut,
          otStatus: before.otStatus,
          approvedOtHours: before.approvedOtHours,
          leaveStatus: before.leaveStatus,
          exceptionResolved: before.exceptionResolved,
        },
        after: {
          timeIn: rec.timeIn,
          timeOut: rec.timeOut,
          otStatus: rec.otStatus,
          approvedOtHours: rec.approvedOtHours,
          leaveStatus: rec.leaveStatus,
          exceptionResolved: rec.exceptionResolved,
        },
      },
    });

    await writeDb(db);
    return NextResponse.json({ record: rec });
  } catch (err) {
    return handleApiError(err);
  }
}
