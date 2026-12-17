import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { appendAuditLog, readDb, recomputeAllOpenCutoffs, writeDb } from "@/lib/db/store";
import type { EemrDivisor, SalaryType } from "@/lib/types";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireAuth();
    const { id } = await context.params;
    const body = (await req.json()) as {
      fullName?: string;
      alias?: string;
      email?: string;
      department?: string;
      position?: string;
      shiftId?: string;
      active?: boolean;
      newRate?: {
        effectiveDate: string;
        salaryType: SalaryType;
        eemr: EemrDivisor;
        salary: number;
        cola: number;
        mwe: boolean;
      };
    };

    const db = await readDb();
    const emp = db.employees.find((e) => e.id === id);
    if (!emp) {
      return NextResponse.json({ error: "Employee not found" }, { status: 404 });
    }

    if (body.fullName !== undefined) emp.fullName = body.fullName.trim();
    if (body.alias !== undefined) emp.alias = body.alias.trim();
    if (body.email !== undefined) emp.email = body.email.trim().toLowerCase();
    if (body.department !== undefined) emp.department = body.department.trim();
    if (body.position !== undefined) emp.position = body.position.trim();
    if (body.shiftId !== undefined) emp.shiftId = body.shiftId;
    if (body.active !== undefined) emp.active = Boolean(body.active);

    if (body.newRate) {
      const existingIdx = db.salaryRates.findIndex(
        (r) => r.employeeId === emp.id && r.effectiveDate === body.newRate!.effectiveDate
      );
      const nextRate = {
        id: existingIdx >= 0 ? db.salaryRates[existingIdx].id : crypto.randomUUID(),
        employeeId: emp.id,
        effectiveDate: body.newRate.effectiveDate,
        salaryType: body.newRate.salaryType,
        eemr: body.newRate.eemr,
        salary: Math.max(0, Number(body.newRate.salary)),
        cola: Math.max(0, Number(body.newRate.cola || 0)),
        mwe: Boolean(body.newRate.mwe),
      };
      if (existingIdx >= 0) {
        db.salaryRates[existingIdx] = nextRate;
      } else {
        db.salaryRates.push(nextRate);
      }
    }

    recomputeAllOpenCutoffs(db);
    appendAuditLog(db, {
      userId: user.userId,
      userName: user.name,
      action: "UPDATE_EMPLOYEE",
      entityType: "EMPLOYEE",
      entityId: emp.id,
      details: { fullName: emp.fullName, newRate: body.newRate ?? null },
    });
    await writeDb(db);

    return NextResponse.json({ employee: emp });
  } catch (err) {
    return handleApiError(err);
  }
}
