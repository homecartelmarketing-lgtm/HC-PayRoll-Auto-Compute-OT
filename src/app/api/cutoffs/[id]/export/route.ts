import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { readDb } from "@/lib/db/store";
import { computeCutoffPayroll } from "@/lib/payroll-engine";
import { generateCutoffExcelBuffer } from "@/lib/export-excel";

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

    const buffer = await generateCutoffExcelBuffer({
      cutoff,
      summaries,
      dailyAttendance: db.dailyAttendance,
      employees: db.employees,
      salaryRates: db.salaryRates,
    });

    const filename = `HomeCartel_Payroll_${cutoff.startDate}_to_${cutoff.endDate}.xlsx`;
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
