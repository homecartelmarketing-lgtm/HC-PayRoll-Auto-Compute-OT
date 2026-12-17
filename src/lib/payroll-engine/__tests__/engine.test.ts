import { describe, expect, it } from "vitest";
import {
  DEFAULT_44_DAY_TYPE_RATES,
  buildDailyAttendanceForCutoff,
  checkHolidayEligibility,
  computeCutoffPayroll,
  computeDailyRateFromMonthly,
  computeMonthlyOrdinaryBasicPay,
  evaluateShiftHours,
  getColaMultiplierForDayType,
  resolveDayTypeCode,
} from "../index";
import type {
  CompanyPolicy,
  CutoffPeriod,
  DayTypeRateSet,
  Employee,
  EmployeeSalaryRate,
  Holiday,
  RawPunch,
  Shift,
} from "@/lib/types";

const BASE_POLICY: CompanyPolicy = {
  id: 1,
  companyName: "HomeCartel",
  standardWorkHours: 8,
  lateGraceMinutes: 10,
  otMinThresholdMinutes: 30,
  monthlyRateMinimumDays: 3,
  dailyOtEnabled: true,
  dailyNdEnabled: true,
  dailyNdotEnabled: true,
  monthOtEnabled: true,
  monthNdEnabled: true,
  monthNdotEnabled: true,
  specialHolidayPolicy: "N",
  defaultFirstHalfDays: 13,
  defaultSecondHalfDays: 13,
  ndStartTime: "22:00",
  ndEndTime: "06:00",
  flagOutSaSite: true,
  updatedAt: "2026-12-01T00:00:00Z",
};

const DAY_SHIFT: Shift = {
  id: "shift-day",
  code: "DAY-8-5",
  name: "Day Shift 8AM-5PM (Mon-Fri)",
  startTime: "08:00",
  endTime: "17:00",
  breakMinutes: 60,
  workDays: [1, 2, 3, 4, 5],
  isOvernight: false,
};

const NIGHT_SHIFT: Shift = {
  id: "shift-night",
  code: "NIGHT-22-07",
  name: "Night Shift 10PM-7AM (Mon-Fri)",
  startTime: "22:00",
  endTime: "07:00",
  breakMinutes: 60,
  workDays: [1, 2, 3, 4, 5],
  isOvernight: true,
};

const RATE_SET: DayTypeRateSet = {
  id: "rates-2026",
  effectiveDate: "2026-01-01",
  label: "DOLE PH Standard 44-Code Matrix",
  details: DEFAULT_44_DAY_TYPE_RATES,
};

describe("HC-Payroll Exact Formula Engine", () => {
  it("converts Monthly salary to Daily rate using exact EEMR formula round((salary * 12) / eemr, 2)", () => {
    // 26,000 * 12 / 313 = 996.8051 -> 996.81
    expect(computeDailyRateFromMonthly(26000, 313)).toBe(996.81);
    // 20,000 * 12 / 261 = 919.5402 -> 919.54
    expect(computeDailyRateFromMonthly(20000, 261)).toBe(919.54);
    // 30,000 * 12 / 360 = 1000.00
    expect(computeDailyRateFromMonthly(30000, 360)).toBe(1000);
  });

  it("resolves all 44 HC-Payroll day_type_code values accurately", () => {
    expect(DEFAULT_44_DAY_TYPE_RATES).toHaveLength(44);
    expect(resolveDayTypeCode({ holidayType: null, isRestDay: false, category: "O", salaryType: "D" })).toBe(1);
    expect(resolveDayTypeCode({ holidayType: null, isRestDay: false, category: "OT", salaryType: "D" })).toBe(9);
    expect(resolveDayTypeCode({ holidayType: null, isRestDay: false, category: "ND", salaryType: "D" })).toBe(17);
    expect(resolveDayTypeCode({ holidayType: null, isRestDay: false, category: "NDOT", salaryType: "D" })).toBe(25);
    expect(resolveDayTypeCode({ holidayType: null, isRestDay: true, category: "O", salaryType: "D" })).toBe(2);
    expect(resolveDayTypeCode({ holidayType: null, isRestDay: true, category: "O", salaryType: "M" })).toBe(41);
    expect(resolveDayTypeCode({ holidayType: null, isRestDay: true, category: "OT", salaryType: "M" })).toBe(42);
    expect(resolveDayTypeCode({ holidayType: "REGULAR", isRestDay: false, category: "OT", salaryType: "D" })).toBe(12);
    expect(resolveDayTypeCode({ holidayType: "DOUBLE", isRestDay: true, category: "NDOT", salaryType: "D" })).toBe(32);
    expect(resolveDayTypeCode({ holidayType: "REGULAR_SPECIAL", isRestDay: false, category: "O", salaryType: "D" })).toBe(33);
    // Ineligible for regular holiday falls back to ordinary day
    expect(
      resolveDayTypeCode({
        holidayType: "REGULAR",
        isRestDay: false,
        category: "O",
        salaryType: "D",
        holidayEligible: false,
      })
    ).toBe(1);
  });

  it("applies exact Monthly-Rate minimum-day fallback vs half-month minus absences (frmTSPayslip.cs:12475)", () => {
    // Case A: Below minimum days (2 days present < 3 minimum) -> Daily proration
    const belowMin = computeMonthlyOrdinaryBasicPay({
      monthlySalary: 26000,
      dailyRate: 996.81,
      presentHours: 16,
      absentHours: 80,
      tardinessHours: 0,
      undertimeHours: 0,
      monthlyRateMinimumDays: 3,
      expectedHalfWorkingDays: 13,
      rate1: 1,
    });
    expect(belowMin.usedMinimumFallback).toBe(true);
    expect(belowMin.amount).toBe(1993.62); // 996.81 * 2

    // Case B: Met minimum days (10 days present >= 3), 1 day absent -> (26000/2) - (996.81 * 1)
    const aboveMin = computeMonthlyOrdinaryBasicPay({
      monthlySalary: 26000,
      dailyRate: 996.81,
      presentHours: 80,
      absentHours: 8,
      tardinessHours: 0,
      undertimeHours: 0,
      monthlyRateMinimumDays: 3,
      expectedHalfWorkingDays: 13,
      rate1: 1,
    });
    expect(aboveMin.usedMinimumFallback).toBe(false);
    expect(aboveMin.amount).toBe(12003.19); // 13000 - 996.81
  });

  it("evaluates grace period, exact-minute late/undertime, OT threshold, and Night Diff", () => {
    // 08:09 is within 10-min grace -> 0 tardiness; 19:00 is 2h OT (>= 30m threshold)
    const withinGrace = evaluateShiftHours({
      timeIn: "08:09",
      timeOut: "19:00",
      shift: DAY_SHIFT,
      policy: BASE_POLICY,
      isRestDay: false,
      isPaidLeave: false,
    });
    expect(withinGrace.tardinessMinutes).toBe(0);
    expect(withinGrace.presentHours).toBe(8);
    expect(withinGrace.detectedOtHours).toBe(2);

    // 08:15 exceeds 10-min grace -> 15m late deducted; 16:30 -> 30m undertime deducted
    const lateAndUt = evaluateShiftHours({
      timeIn: "08:15",
      timeOut: "16:30",
      shift: DAY_SHIFT,
      policy: BASE_POLICY,
      isRestDay: false,
      isPaidLeave: false,
    });
    expect(lateAndUt.tardinessMinutes).toBe(15);
    expect(lateAndUt.undertimeMinutes).toBe(30);
    expect(lateAndUt.presentHours).toBe(7.25); // 8 - 0.25 - 0.50
    expect(lateAndUt.detectedOtHours).toBe(0);

    // 17:20 is only 20m past shift end (< 30m OT threshold) -> 0 detected OT
    const belowOt = evaluateShiftHours({
      timeIn: "08:00",
      timeOut: "17:20",
      shift: DAY_SHIFT,
      policy: BASE_POLICY,
      isRestDay: false,
      isPaidLeave: false,
    });
    expect(belowOt.detectedOtHours).toBe(0);

    // Night shift 22:00-07:00 gets 8h ND
    const night = evaluateShiftHours({
      timeIn: "22:00",
      timeOut: "07:00",
      shift: NIGHT_SHIFT,
      policy: BASE_POLICY,
      isRestDay: false,
      isPaidLeave: false,
    });
    expect(night.presentHours).toBe(8);
    expect(night.ndHours).toBe(8);
  });

  it("pairs separate IN/OUT Zoho punches, flags missing OUT and OUT SA SITE, and computes exact OT payout", () => {
    const cutoff: CutoffPeriod = {
      id: "cut-1",
      year: 2026,
      month: 12,
      half: "FIRST_1_15",
      startDate: "2026-12-01",
      endDate: "2026-12-03",
      expectedWorkingDays: 3,
      status: "REVIEW",
      lockedById: null,
      lockedAt: null,
      createdAt: "2026-12-01T00:00:00Z",
    };

    const emp: Employee = {
      id: "emp-1",
      employeeCode: "HC-001",
      fullName: "Juan Dela Cruz",
      alias: "Juan",
      email: "juan@homecartel.ph",
      department: "Warehouse",
      position: "Coordinator",
      shiftId: DAY_SHIFT.id,
      active: true,
      hireDate: "2025-01-01",
      endDate: null,
    };

    const salaryRate: EmployeeSalaryRate = {
      id: "sr-1",
      employeeId: emp.id,
      effectiveDate: "2026-01-01",
      salaryType: "D",
      eemr: 313,
      salary: 800, // PHP 100/hr -> Regular OT = PHP 125/hr
      cola: 50,
      mwe: false,
    };

    const punches: RawPunch[] = [
      // Dec 1 (Tue): 08:00 IN, 19:00 OUT (2h OT, OFFICE)
      {
        id: "p1",
        externalId: "z1",
        employeeId: emp.id,
        rawEmployeeIdentifier: "HC-001",
        punchDate: "2026-12-01",
        punchTime: "08:00",
        punchTimestamp: "2026-12-01T08:00:00+08:00",
        punchType: "IN",
        siteMode: "OFFICE",
        source: "ZOHO_API",
        status: "OK",
        flagReason: null,
        remarks: null,
        createdAt: "2026-12-01T08:00:00Z",
      },
      {
        id: "p2",
        externalId: "z2",
        employeeId: emp.id,
        rawEmployeeIdentifier: "HC-001",
        punchDate: "2026-12-01",
        punchTime: "19:00",
        punchTimestamp: "2026-12-01T19:00:00+08:00",
        punchType: "OUT",
        siteMode: "OFFICE",
        source: "ZOHO_API",
        status: "OK",
        flagReason: null,
        remarks: null,
        createdAt: "2026-12-01T19:00:00Z",
      },
      // Dec 2 (Wed): 08:00 IN, 17:00 OUT (OUT_SA_SITE flagged)
      {
        id: "p3",
        externalId: "z3",
        employeeId: emp.id,
        rawEmployeeIdentifier: "HC-001",
        punchDate: "2026-12-02",
        punchTime: "08:00",
        punchTimestamp: "2026-12-02T08:00:00+08:00",
        punchType: "IN",
        siteMode: "OUT_SA_SITE",
        source: "ZOHO_API",
        status: "OK",
        flagReason: null,
        remarks: "Client delivery",
        createdAt: "2026-12-02T08:00:00Z",
      },
      {
        id: "p4",
        externalId: "z4",
        employeeId: emp.id,
        rawEmployeeIdentifier: "HC-001",
        punchDate: "2026-12-02",
        punchTime: "17:00",
        punchTimestamp: "2026-12-02T17:00:00+08:00",
        punchType: "OUT",
        siteMode: "OUT_SA_SITE",
        source: "ZOHO_API",
        status: "OK",
        flagReason: null,
        remarks: null,
        createdAt: "2026-12-02T17:00:00Z",
      },
      // Dec 3 (Thu): 08:00 IN only -> MISSING_OUT exception
      {
        id: "p5",
        externalId: "z5",
        employeeId: emp.id,
        rawEmployeeIdentifier: "HC-001",
        punchDate: "2026-12-03",
        punchTime: "08:00",
        punchTimestamp: "2026-12-03T08:00:00+08:00",
        punchType: "IN",
        siteMode: "OFFICE",
        source: "ZOHO_API",
        status: "OK",
        flagReason: null,
        remarks: null,
        createdAt: "2026-12-03T08:00:00Z",
      },
    ];

    const daily = buildDailyAttendanceForCutoff({
      cutoff,
      employees: [emp],
      shifts: [DAY_SHIFT],
      holidays: [],
      rawPunches: punches,
      policy: BASE_POLICY,
      existingRecords: [],
    });

    expect(daily).toHaveLength(3);
    expect(daily[0].detectedOtHours).toBe(2);
    expect(daily[0].otStatus).toBe("PENDING");
    expect(daily[1].siteMode).toBe("OUT_SA_SITE");
    expect(daily[1].exceptionType).toBe("SITE_FLAG");
    expect(daily[2].exceptionType).toBe("MISSING_OUT");

    // Approve the 2h OT on Dec 1
    daily[0].otStatus = "APPROVED";
    daily[0].approvedOtHours = 2;

    const summaries = computeCutoffPayroll({
      cutoff,
      employees: [emp],
      salaryRates: [salaryRate],
      rateSets: [RATE_SET],
      dailyAttendance: daily,
      policy: BASE_POLICY,
    });

    expect(summaries).toHaveLength(1);
    const s = summaries[0];
    expect(s.daysWorked).toBe(2);
    expect(s.siteDaysCount).toBe(1);
    expect(s.approvedOtHours).toBe(2);
    expect(s.basicPay).toBe(1600); // 2 days * 800
    expect(s.otPay).toBe(250); // 800 * (2/8) * 1.25 = 250
    expect(s.colaPay).toBe(100); // 2 present days * 50
    expect(s.totalPayable).toBe(1950);
  });

  it("checks Regular Holiday adjacent-day eligibility (CheckPassHoliday) and COLA 1x/2x/3x scaling", () => {
    expect(getColaMultiplierForDayType(1)).toBe(1);
    expect(getColaMultiplierForDayType(4)).toBe(1);
    expect(getColaMultiplierForDayType(6)).toBe(2);
    expect(getColaMultiplierForDayType(7)).toBe(2);
    expect(getColaMultiplierForDayType(8)).toBe(3);

    const holidays: Holiday[] = [
      { id: "h1", date: "2026-12-08", name: "Regular Holiday Test", holidayType: "REGULAR" },
    ];
    const cutoff: CutoffPeriod = {
      id: "cut-h",
      year: 2026,
      month: 12,
      half: "FIRST_1_15",
      startDate: "2026-12-07",
      endDate: "2026-12-09",
      expectedWorkingDays: 3,
      status: "REVIEW",
      lockedById: null,
      lockedAt: null,
      createdAt: "2026-12-01T00:00:00Z",
    };
    const emp: Employee = {
      id: "emp-h",
      employeeCode: "HC-002",
      fullName: "Maria Santos",
      alias: "Maria",
      email: "maria@homecartel.ph",
      department: "Sales",
      position: "Associate",
      shiftId: DAY_SHIFT.id,
      active: true,
      hireDate: "2025-01-01",
      endDate: null,
    };

    // Absent on Dec 7 (day before holiday) -> fails CheckPassHoliday
    const daily = buildDailyAttendanceForCutoff({
      cutoff,
      employees: [emp],
      shifts: [DAY_SHIFT],
      holidays,
      rawPunches: [],
      policy: BASE_POLICY,
      existingRecords: [],
    });

    expect(checkHolidayEligibility(daily, "2026-12-08")).toBe(false);

    // Mark Dec 7 as PAID_VL and Dec 9 as present -> passes CheckPassHoliday
    daily[0].leaveStatus = "PAID_VL";
    daily[2].presentHours = 8;
    expect(checkHolidayEligibility(daily, "2026-12-08")).toBe(true);
  });
});
