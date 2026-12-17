import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import {
  appendAuditLog,
  computeCutoffDateBounds,
  readDb,
  recomputeCutoffAttendance,
  writeDb,
} from "@/lib/db/store";
import { computeCutoffPayroll } from "@/lib/payroll-engine";
import type { CutoffHalf, CutoffPeriod } from "@/lib/types";

export async function GET() {
  try {
    await requireAuth();
    const db = await readDb();

    const cutoffs = db.cutoffs
      .slice()
      .sort((a, b) => b.startDate.localeCompare(a.startDate))
      .map((cutoff) => {
        const summaries = computeCutoffPayroll({
          cutoff,
          employees: db.employees,
          salaryRates: db.salaryRates,
          rateSets: db.rateSets,
          dailyAttendance: db.dailyAttendance,
          policy: db.policy,
        });
        const totals = summaries.reduce(
          (acc, s) => ({
            employees: acc.employees + 1,
            totalPayable: acc.totalPayable + s.totalPayable,
            totalOtPay: acc.totalOtPay + s.otPay,
            approvedOtHours: acc.approvedOtHours + s.approvedOtHours,
            pendingOtCount: acc.pendingOtCount + s.pendingOtCount,
            openExceptionsCount: acc.openExceptionsCount + s.openExceptionsCount,
            siteDaysCount: acc.siteDaysCount + s.siteDaysCount,
          }),
          {
            employees: 0,
            totalPayable: 0,
            totalOtPay: 0,
            approvedOtHours: 0,
            pendingOtCount: 0,
            openExceptionsCount: 0,
            siteDaysCount: 0,
          }
        );
        return { ...cutoff, totals };
      });

    return NextResponse.json({ cutoffs, policy: db.policy });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = (await req.json()) as {
      year?: number;
      month?: number;
      half?: CutoffHalf;
      expectedWorkingDays?: number;
    };

    const year = Number(body.year);
    const month = Number(body.month);
    const half = body.half;

    if (!year || !month || month < 1 || month > 12 || (half !== "FIRST_1_15" && half !== "SECOND_16_EOM")) {
      return NextResponse.json({ error: "Invalid year, month, or half (FIRST_1_15 | SECOND_16_EOM)" }, { status: 400 });
    }

    const db = await readDb();
    const exists = db.cutoffs.find((c) => c.year === year && c.month === month && c.half === half);
    if (exists) {
      return NextResponse.json({ error: "Cutoff period already exists", cutoff: exists }, { status: 409 });
    }

    const { startDate, endDate } = computeCutoffDateBounds(year, month, half);
    const expectedWorkingDays =
      Number(body.expectedWorkingDays) ||
      (half === "FIRST_1_15" ? db.policy.defaultFirstHalfDays : db.policy.defaultSecondHalfDays);

    const created: CutoffPeriod = {
      id: crypto.randomUUID(),
      year,
      month,
      half,
      startDate,
      endDate,
      expectedWorkingDays,
      status: "DRAFT",
      lockedById: null,
      lockedAt: null,
      createdAt: new Date().toISOString(),
    };

    db.cutoffs.push(created);
    recomputeCutoffAttendance(db, created.id);
    appendAuditLog(db, {
      userId: user.userId,
      userName: user.name,
      action: "CREATE_CUTOFF",
      entityType: "CUTOFF",
      entityId: created.id,
      details: { startDate, endDate, half, expectedWorkingDays },
    });
    await writeDb(db);

    return NextResponse.json({ cutoff: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
