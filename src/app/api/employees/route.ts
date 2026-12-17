import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { appendAuditLog, readDb, recomputeAllOpenCutoffs, writeDb } from "@/lib/db/store";
import { computeDailyRateFromMonthly } from "@/lib/payroll-engine";
import type { EemrDivisor, Employee, EmployeeSalaryRate, SalaryType } from "@/lib/types";

export async function GET() {
  try {
    await requireAuth();
    const db = await readDb();
    const shiftMap = new Map(db.shifts.map((s) => [s.id, s]));

    const employees = db.employees.map((e) => {
      const rates = db.salaryRates
        .filter((r) => r.employeeId === e.id)
        .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
      const currentRate = rates[0] ?? null;
      const dailyRate = currentRate
        ? currentRate.salaryType === "M"
          ? computeDailyRateFromMonthly(currentRate.salary, currentRate.eemr)
          : currentRate.salary
        : 0;
      return {
        ...e,
        shift: shiftMap.get(e.shiftId) ?? null,
        currentRate,
        dailyRate,
        rateHistory: rates,
      };
    });

    return NextResponse.json({ employees, shifts: db.shifts });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = (await req.json()) as {
      employeeCode?: string;
      fullName?: string;
      alias?: string;
      email?: string;
      department?: string;
      position?: string;
      shiftId?: string;
      hireDate?: string;
      salaryType?: SalaryType;
      eemr?: EemrDivisor;
      salary?: number;
      cola?: number;
      mwe?: boolean;
      effectiveDate?: string;
    };

    const code = String(body.employeeCode || "").trim().toUpperCase();
    const fullName = String(body.fullName || "").trim();
    if (!code || !fullName) {
      return NextResponse.json({ error: "Employee Code and Full Name are required" }, { status: 400 });
    }

    const db = await readDb();
    if (db.employees.some((e) => e.employeeCode.toUpperCase() === code)) {
      return NextResponse.json({ error: `Employee code ${code} already exists` }, { status: 409 });
    }

    const shiftId = body.shiftId || db.shifts[0]?.id;
    const emp: Employee = {
      id: crypto.randomUUID(),
      employeeCode: code,
      fullName,
      alias: String(body.alias || "").trim(),
      email: String(body.email || "").trim().toLowerCase(),
      department: String(body.department || "Operations").trim(),
      position: String(body.position || "Staff").trim(),
      shiftId,
      active: true,
      hireDate: body.hireDate || new Date().toISOString().slice(0, 10),
      endDate: null,
    };

    const rate: EmployeeSalaryRate = {
      id: crypto.randomUUID(),
      employeeId: emp.id,
      effectiveDate: body.effectiveDate || emp.hireDate,
      salaryType: body.salaryType === "M" ? "M" : "D",
      eemr: ([365, 360, 313, 312, 310, 261, 258].includes(Number(body.eemr))
        ? Number(body.eemr)
        : 313) as EemrDivisor,
      salary: Math.max(0, Number(body.salary || 0)),
      cola: Math.max(0, Number(body.cola || 0)),
      mwe: Boolean(body.mwe),
    };

    db.employees.push(emp);
    db.salaryRates.push(rate);
    recomputeAllOpenCutoffs(db);

    appendAuditLog(db, {
      userId: user.userId,
      userName: user.name,
      action: "CREATE_EMPLOYEE",
      entityType: "EMPLOYEE",
      entityId: emp.id,
      details: { employeeCode: emp.employeeCode, fullName: emp.fullName, salaryType: rate.salaryType, salary: rate.salary },
    });
    await writeDb(db);

    return NextResponse.json({ employee: emp, salaryRate: rate }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
