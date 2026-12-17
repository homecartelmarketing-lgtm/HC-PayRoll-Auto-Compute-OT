import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { readDb } from "@/lib/db/store";
import { computeCutoffPayroll } from "@/lib/payroll-engine";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth();
    const { id } = await context.params;
    const db = await readDb();

    const cutoff = db.cutoffs.find((c) => c.id === id);
    if (!cutoff) {
      return NextResponse.json({ error: "Cutoff not found" }, { status: 404 });
    }

    const summaries = computeCutoffPayroll({
      cutoff,
      employees: db.employees,
      salaryRates: db.salaryRates,
      rateSets: db.rateSets,
      dailyAttendance: db.dailyAttendance,
      policy: db.policy,
    });

    const empMap = new Map(db.employees.map((e) => [e.id, e]));
    const shiftMap = new Map(db.shifts.map((s) => [s.id, s]));

    const dailyRecords = db.dailyAttendance
      .filter((d) => d.cutoffId === cutoff.id)
      .sort((a, b) => a.date.localeCompare(b.date) || a.employeeId.localeCompare(b.employeeId))
      .map((d) => {
        const emp = empMap.get(d.employeeId);
        const shift = shiftMap.get(d.shiftId);
        return {
          ...d,
          employeeCode: emp?.employeeCode ?? "",
          employeeName: emp?.fullName ?? "",
          department: emp?.department ?? "",
          shiftCode: shift?.code ?? "",
          shiftStart: shift?.startTime ?? "",
          shiftEnd: shift?.endTime ?? "",
        };
      });

    const unmatchedPunches = db.rawPunches.filter(
      (p) => !p.employeeId && p.punchDate >= cutoff.startDate && p.punchDate <= cutoff.endDate
    );

    return NextResponse.json({
      cutoff,
      summaries,
      dailyRecords,
      unmatchedPunches,
      policy: db.policy,
      lastSyncAt: db.zoho.lastSyncAt,
      lastSyncStatus: db.zoho.lastSyncStatus,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
