import { describe, expect, it } from "vitest";
import { createInitialSeedState } from "@/lib/db/seed-data";
import { buildDailyAttendanceForCutoff, computeCutoffPayroll } from "@/lib/payroll-engine";
import { generateCutoffExcelBuffer } from "@/lib/export-excel";
import { normalizeIncomingRecord, parseCsvText } from "@/lib/zoho";
import type { Employee, EmployeeSalaryRate, RawPunch } from "@/lib/types";

function makeTestFixture() {
  const base = createInitialSeedState();
  const employees: Employee[] = [
    {
      id: "emp-test-1",
      employeeCode: "HC-001",
      fullName: "Test Installer",
      alias: "Test1",
      email: "installer@homecartel.ph",
      department: "Installation",
      position: "Technician",
      shiftId: base.shifts[2].id,
      active: true,
      hireDate: "2026-01-01",
      endDate: null,
    },
    {
      id: "emp-test-2",
      employeeCode: "HC-002",
      fullName: "Test Sales",
      alias: "Test2",
      email: "clarissa.mendoza@homecartel.ph",
      department: "Sales",
      position: "Consultant",
      shiftId: base.shifts[1].id,
      active: true,
      hireDate: "2026-01-01",
      endDate: null,
    },
  ];
  const salaryRates: EmployeeSalaryRate[] = [
    {
      id: "sr-test-1",
      employeeId: employees[0].id,
      effectiveDate: "2026-01-01",
      salaryType: "D",
      eemr: 313,
      salary: 850,
      cola: 50,
      mwe: false,
    },
    {
      id: "sr-test-2",
      employeeId: employees[1].id,
      effectiveDate: "2026-01-01",
      salaryType: "M",
      eemr: 313,
      salary: 26000,
      cola: 0,
      mwe: false,
    },
  ];
  const rawPunches: RawPunch[] = [
    {
      id: "p-1",
      externalId: "z-1",
      employeeId: employees[0].id,
      rawEmployeeIdentifier: "HC-001",
      punchDate: "2026-12-01",
      punchTime: "08:00",
      punchTimestamp: "2026-12-01T08:00:00+08:00",
      punchType: "IN",
      siteMode: "OFFICE",
      source: "CSV",
      status: "OK",
      flagReason: null,
      remarks: null,
      createdAt: "2026-12-01T08:00:00Z",
    },
    {
      id: "p-2",
      externalId: "z-2",
      employeeId: employees[0].id,
      rawEmployeeIdentifier: "HC-001",
      punchDate: "2026-12-01",
      punchTime: "19:00",
      punchTimestamp: "2026-12-01T19:00:00+08:00",
      punchType: "OUT",
      siteMode: "OFFICE",
      source: "CSV",
      status: "OK",
      flagReason: null,
      remarks: null,
      createdAt: "2026-12-01T19:00:00Z",
    },
  ];
  return { base, employees, salaryRates, rawPunches };
}

describe("Zoho Field Mapper, CSV Parser & ExcelJS Exporter", () => {
  it("starts with zero dummy employees and zero dummy punches on fresh bootstrap", () => {
    const clean = createInitialSeedState();
    expect(clean.employees).toHaveLength(0);
    expect(clean.rawPunches).toHaveLength(0);
    expect(clean.dailyAttendance).toHaveLength(0);
  });

  it("parses Zoho Forms CSV export and normalizes separate IN/OUT & OUT SA SITE punches", () => {
    const { base, employees } = makeTestFixture();
    const csv = [
      "ID,Employee_ID,Punch_Type,Date,Time,Work_Location,Remarks",
      '9001,HC-001,TIME IN,2026-12-18,08:05 AM,OUT SA SITE,"BGC client install, Phase 2"',
      "9002,HC-001,TIME OUT,2026-12-18,07:30 PM,OUT SA SITE,Done",
      "9003,clarissa.mendoza@homecartel.ph,IN,2026-12-18,09:00,OFFICE,",
    ].join("\n");

    const { headers, rows } = parseCsvText(csv);
    expect(headers).toContain("Employee_ID");
    expect(rows).toHaveLength(3);

    const p1 = normalizeIncomingRecord({
      record: rows[0],
      mapping: base.zoho.fieldMapping,
      matchKey: base.zoho.matchKey,
      employees,
      source: "CSV",
    });
    expect(p1?.employeeId).toBe(employees[0].id);
    expect(p1?.punchType).toBe("IN");
    expect(p1?.punchTime).toBe("08:05");
    expect(p1?.siteMode).toBe("OUT_SA_SITE");
    expect(p1?.remarks).toBe("BGC client install, Phase 2");

    const p2 = normalizeIncomingRecord({
      record: rows[1],
      mapping: base.zoho.fieldMapping,
      matchKey: base.zoho.matchKey,
      employees,
      source: "CSV",
    });
    expect(p2?.punchType).toBe("OUT");
    expect(p2?.punchTime).toBe("19:30");

    const p3 = normalizeIncomingRecord({
      record: rows[2],
      mapping: base.zoho.fieldMapping,
      matchKey: base.zoho.matchKey,
      employees,
      source: "CSV",
    });
    expect(p3?.employeeId).toBe(employees[1].id);
  });

  it("generates a valid multi-tab Excel (.xlsx) workbook for cutoff 1-15", async () => {
    const { base, employees, salaryRates, rawPunches } = makeTestFixture();
    const cutoff = base.cutoffs[0];
    const daily = buildDailyAttendanceForCutoff({
      cutoff,
      employees,
      shifts: base.shifts,
      holidays: base.holidays,
      rawPunches,
      policy: base.policy,
      existingRecords: [],
    });

    const summaries = computeCutoffPayroll({
      cutoff,
      employees,
      salaryRates,
      rateSets: base.rateSets,
      dailyAttendance: daily,
      policy: base.policy,
    });

    const buf = await generateCutoffExcelBuffer({
      cutoff,
      summaries,
      dailyAttendance: daily,
      employees,
      salaryRates,
    });

    expect(buf.byteLength).toBeGreaterThan(5000);
    expect(buf[0]).toBe(0x50);
    expect(buf[1]).toBe(0x4b);
  });
});
