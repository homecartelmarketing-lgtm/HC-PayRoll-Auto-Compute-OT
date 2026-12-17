import { describe, expect, it } from "vitest";
import { createInitialSeedState } from "@/lib/db/seed-data";
import { computeCutoffPayroll } from "@/lib/payroll-engine";
import { generateCutoffExcelBuffer } from "@/lib/export-excel";
import { normalizeIncomingRecord, parseCsvText } from "@/lib/zoho";

describe("Zoho Field Mapper, CSV Parser & ExcelJS Exporter", () => {
  it("parses Zoho Forms CSV export and normalizes separate IN/OUT & OUT SA SITE punches", () => {
    const seed = createInitialSeedState();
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
      mapping: seed.zoho.fieldMapping,
      matchKey: seed.zoho.matchKey,
      employees: seed.employees,
      source: "CSV",
    });
    expect(p1?.employeeId).toBe(seed.employees[0].id);
    expect(p1?.punchType).toBe("IN");
    expect(p1?.punchTime).toBe("08:05");
    expect(p1?.siteMode).toBe("OUT_SA_SITE");
    expect(p1?.remarks).toBe("BGC client install, Phase 2");

    const p2 = normalizeIncomingRecord({
      record: rows[1],
      mapping: seed.zoho.fieldMapping,
      matchKey: seed.zoho.matchKey,
      employees: seed.employees,
      source: "CSV",
    });
    expect(p2?.punchType).toBe("OUT");
    expect(p2?.punchTime).toBe("19:30");

    // Fallback email matching works even when matchKey is EMPLOYEE_CODE
    const p3 = normalizeIncomingRecord({
      record: rows[2],
      mapping: seed.zoho.fieldMapping,
      matchKey: seed.zoho.matchKey,
      employees: seed.employees,
      source: "CSV",
    });
    expect(p3?.employeeId).toBe(seed.employees[1].id);
  });

  it("generates a valid multi-tab Excel (.xlsx) workbook for cutoff 1-15", async () => {
    const seed = createInitialSeedState();
    const cutoff = seed.cutoffs[0];
    const summaries = computeCutoffPayroll({
      cutoff,
      employees: seed.employees,
      salaryRates: seed.salaryRates,
      rateSets: seed.rateSets,
      dailyAttendance: seed.dailyAttendance,
      policy: seed.policy,
    });

    const buf = await generateCutoffExcelBuffer({
      cutoff,
      summaries,
      dailyAttendance: seed.dailyAttendance,
      employees: seed.employees,
      salaryRates: seed.salaryRates,
    });

    // XLSX files are ZIP archives starting with PK\x03\x04
    expect(buf.byteLength).toBeGreaterThan(5000);
    expect(buf[0]).toBe(0x50); // 'P'
    expect(buf[1]).toBe(0x4b); // 'K'
  });
});
