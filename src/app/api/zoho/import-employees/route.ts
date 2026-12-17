import crypto from "crypto";
import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import {
  appendAuditLog,
  readDb,
  recomputeAllOpenCutoffs,
  writeDb,
} from "@/lib/db/store";
import { matchEmployeeFromZoho } from "@/lib/zoho";
import type { Employee, EmployeeSalaryRate } from "@/lib/types";

function titleCase(str: string): string {
  return str
    .trim()
    .replace(/\s+/g, " ")
    .split(" ")
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ""))
    .join(" ");
}

/**
 * Scans unmatched raw_punches from Zoho Forms and creates Employee Masterlist entries
 * with a default shift and daily rate (which HR can edit in /employees), then links
 * all matching raw_punches and recomputes open cutoffs.
 */
export async function POST() {
  try {
    const user = await requireAuth();
    const db = await readDb();

    const defaultShiftId = db.shifts.find((s) => s.code === "WH-8-5-MS")?.id ?? db.shifts[0]?.id;
    if (!defaultShiftId) {
      return NextResponse.json({ error: "No shift templates configured" }, { status: 400 });
    }

    const unmatchedNames = new Map<string, string>();
    for (const p of db.rawPunches) {
      if (!p.employeeId && p.rawEmployeeIdentifier) {
        const key = p.rawEmployeeIdentifier.trim().toLowerCase().replace(/\s+/g, " ");
        if (!unmatchedNames.has(key)) {
          unmatchedNames.set(key, titleCase(p.rawEmployeeIdentifier));
        }
      }
    }

    let nextSeq = db.employees.length + 1;
    const created: Employee[] = [];

    for (const [, displayName] of unmatchedNames) {
      const existing = matchEmployeeFromZoho(db.employees, displayName, "FULL_NAME");
      if (existing) continue;

      const code = `HC-${String(nextSeq++).padStart(3, "0")}`;
      const emp: Employee = {
        id: crypto.randomUUID(),
        employeeCode: code,
        fullName: displayName,
        alias: displayName.split(" ")[0] || "",
        email: "",
        department: "Operations & Site",
        position: "Field Staff",
        shiftId: defaultShiftId,
        active: true,
        hireDate: "2025-01-01",
        endDate: null,
      };
      const rate: EmployeeSalaryRate = {
        id: crypto.randomUUID(),
        employeeId: emp.id,
        effectiveDate: "2025-01-01",
        salaryType: "D",
        eemr: 313,
        salary: 645, // Default NCR minimum daily rate — HR edits per employee in /employees
        cola: 0,
        mwe: true,
      };

      db.employees.push(emp);
      db.salaryRates.push(rate);
      created.push(emp);
    }

    // Relink all raw_punches against the updated Employee Masterlist
    let linkedCount = 0;
    for (const p of db.rawPunches) {
      if (!p.employeeId && p.rawEmployeeIdentifier) {
        const hit = matchEmployeeFromZoho(db.employees, p.rawEmployeeIdentifier, db.zoho.matchKey);
        if (hit) {
          p.employeeId = hit.id;
          p.status = "OK";
          p.flagReason = null;
          linkedCount++;
        }
      }
    }

    recomputeAllOpenCutoffs(db);
    appendAuditLog(db, {
      userId: user.userId,
      userName: user.name,
      action: "IMPORT_EMPLOYEES_FROM_ZOHO_PUNCHES",
      entityType: "EMPLOYEE",
      entityId: "batch",
      details: { createdCount: created.length, linkedPunches: linkedCount },
    });
    await writeDb(db);

    return NextResponse.json({
      ok: true,
      createdCount: created.length,
      linkedPunches: linkedCount,
      employees: created.map((e) => ({ employeeCode: e.employeeCode, fullName: e.fullName })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
