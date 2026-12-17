import type {
  CompanyPolicy,
  CutoffPeriod,
  DailyAttendance,
  DayTypeRateDetail,
  DayTypeRateSet,
  EemrDivisor,
  Employee,
  EmployeeCutoffSummary,
  EmployeeSalaryRate,
  PayrollBreakdownLine,
} from "@/lib/types";
import { DEFAULT_44_DAY_TYPE_RATES, getColaMultiplierForDayType, resolveDayTypeCode } from "./day-types";
import { round2, round4 } from "./hours";

/**
 * Exact HC-Payroll Monthly -> Daily rate conversion (frmTSPayslip.cs:12470):
 *   d2 = round((salary * 12) / eemr, 2)
 */
export function computeDailyRateFromMonthly(monthlySalary: number, eemr: EemrDivisor): number {
  return round2((monthlySalary * 12) / eemr);
}

/**
 * Finds the effective salary rate for an employee on or before targetDate.
 * Mirrors Employee_Salary_Rate ORDER BY date DESC TOP 1.
 */
export function getEffectiveSalaryRate(
  rates: EmployeeSalaryRate[],
  employeeId: string,
  targetDate: string
): EmployeeSalaryRate | null {
  const matching = rates
    .filter((r) => r.employeeId === employeeId && r.effectiveDate <= targetDate)
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
  return matching[0] ?? null;
}

/**
 * Finds the effective 44-code Day-Type Rate matrix on or before targetDate.
 * Mirrors Day_Type_Rate ORDER BY date DESC TOP 1.
 */
export function getEffectiveRateMap(
  rateSets: DayTypeRateSet[],
  targetDate: string
): Map<number, DayTypeRateDetail> {
  const matching = rateSets
    .filter((s) => s.effectiveDate <= targetDate)
    .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
  const details = matching[0]?.details ?? DEFAULT_44_DAY_TYPE_RATES;
  return new Map(details.map((d) => [d.dayTypeCode, d]));
}

/**
 * Mirrors CheckPassHoliday in frmTSDTRDownload.cs:596-647.
 * An employee is eligible for Regular/Double holiday pay if on the adjacent day before
 * and after the holiday, they were either on rest day, paid leave, worked (> 0h), or had no record.
 */
export function checkHolidayEligibility(
  allRecordsForEmployee: DailyAttendance[],
  holidayDate: string
): boolean {
  const byDate = new Map(allRecordsForEmployee.map((r) => [r.date, r]));

  const prevDateObj = new Date(`${holidayDate}T00:00:00Z`);
  prevDateObj.setUTCDate(prevDateObj.getUTCDate() - 1);
  const prevDate = prevDateObj.toISOString().slice(0, 10);

  const nextDateObj = new Date(`${holidayDate}T00:00:00Z`);
  nextDateObj.setUTCDate(nextDateObj.getUTCDate() + 1);
  const nextDate = nextDateObj.toISOString().slice(0, 10);

  const checkDay = (rec?: DailyAttendance): boolean => {
    if (!rec) return true; // No DTR row -> HC-Payroll defaults to true
    if (rec.isRestDay) return true;
    if (rec.leaveStatus === "PAID_VL" || rec.leaveStatus === "PAID_SL" || rec.leaveStatus === "PAID_OB") {
      return true;
    }
    return rec.presentHours > 0 || rec.approvedOtHours > 0 || rec.ndHours > 0 || rec.ndotHours > 0;
  };

  return checkDay(byDate.get(prevDate)) && checkDay(byDate.get(nextDate));
}

/**
 * Exact HC-Payroll Monthly-Rate Ordinary Day (day_type_code = 1) basic pay formula
 * from frmTSPayslip.cs lines 12475-12480:
 *   If (presentHours / 8) < monthlyRateMinimumDays:
 *     basicPay = dailyRate * (presentHours / 8) * rate1
 *   Else:
 *     If (absentHours / 8) < expectedHalfWorkingDays:
 *       basicPay = (monthlySalary / 2) - (dailyRate * (absentHours / 8) * rate1)
 *     Else:
 *       basicPay = 0
 */
export function computeMonthlyOrdinaryBasicPay(params: {
  monthlySalary: number;
  dailyRate: number;
  presentHours: number;
  absentHours: number;
  tardinessHours: number;
  undertimeHours: number;
  monthlyRateMinimumDays: number;
  expectedHalfWorkingDays: number;
  rate1: number;
}): { amount: number; usedMinimumFallback: boolean } {
  const {
    monthlySalary,
    dailyRate,
    presentHours,
    absentHours,
    tardinessHours,
    undertimeHours,
    monthlyRateMinimumDays,
    expectedHalfWorkingDays,
    rate1,
  } = params;

  const presentDays = presentHours / 8;
  // Total unpaid hours (full-day absences + exact-minute tardiness + undertime)
  const totalUnpaidHours = absentHours + tardinessHours + undertimeHours;
  const totalUnpaidDays = totalUnpaidHours / 8;

  if (presentDays < monthlyRateMinimumDays) {
    return {
      amount: round2(dailyRate * presentDays * rate1),
      usedMinimumFallback: true,
    };
  }

  const halfMonth = monthlySalary / 2;
  if (totalUnpaidDays < expectedHalfWorkingDays) {
    const deduction = dailyRate * totalUnpaidDays * rate1;
    return {
      amount: round2(Math.max(0, halfMonth - deduction)),
      usedMinimumFallback: false,
    };
  }

  return {
    amount: 0,
    usedMinimumFallback: false,
  };
}

/**
 * Computes full cutoff payroll summaries for every active employee using exact HC-Payroll rules.
 */
export function computeCutoffPayroll(params: {
  cutoff: CutoffPeriod;
  employees: Employee[];
  salaryRates: EmployeeSalaryRate[];
  rateSets: DayTypeRateSet[];
  dailyAttendance: DailyAttendance[];
  policy: CompanyPolicy;
}): EmployeeCutoffSummary[] {
  const { cutoff, employees, salaryRates, rateSets, dailyAttendance, policy } = params;
  const summaries: EmployeeCutoffSummary[] = [];

  for (const emp of employees) {
    if (!emp.active) continue;

    const empDays = dailyAttendance
      .filter((d) => d.cutoffId === cutoff.id && d.employeeId === emp.id)
      .sort((a, b) => a.date.localeCompare(b.date));

    const latestRate = getEffectiveSalaryRate(salaryRates, emp.id, cutoff.endDate);
    if (!latestRate) continue;

    const latestDailyRate =
      latestRate.salaryType === "M"
        ? computeDailyRateFromMonthly(latestRate.salary, latestRate.eemr)
        : latestRate.salary;

    const lines: PayrollBreakdownLine[] = [];

    let regularHours = 0;
    let ordinaryPresentHours = 0;
    let ordinaryAbsentHours = 0;
    let ordinaryTardinessHours = 0;
    let ordinaryUndertimeHours = 0;
    let totalAbsentHours = 0;
    let totalTardinessMinutes = 0;
    let totalUndertimeMinutes = 0;
    let daysWorked = 0;
    let paidLeaveHours = 0;
    let siteDaysCount = 0;
    let detectedOtHours = 0;
    let approvedOtHours = 0;
    let pendingOtCount = 0;
    let ndHours = 0;
    let ndotHours = 0;
    let openExceptionsCount = 0;

    let basicPay = 0;
    let otPay = 0;
    let ndAndHolidayPremiumPay = 0;
    let paidLeavePay = 0;
    let colaPay = 0;
    let taxableTotal = 0;
    let mweTotal = 0;

    const pushLine = (
      date: string,
      dayTypeCode: number,
      dayTypeLabel: string,
      category: PayrollBreakdownLine["category"],
      hours: number,
      rateMultiplier: number,
      dailyRate: number,
      amount: number,
      isMwe: boolean
    ) => {
      const rounded = round2(amount);
      if (rounded === 0 && hours === 0) return;
      const taxableAmount = isMwe ? 0 : rounded;
      const mweAmount = isMwe ? rounded : 0;
      taxableTotal = round2(taxableTotal + taxableAmount);
      mweTotal = round2(mweTotal + mweAmount);
      lines.push({
        date,
        dayTypeCode,
        dayTypeLabel,
        category,
        hours: round4(hours),
        rateMultiplier,
        dailyRate,
        taxableAmount,
        mweAmount,
      });
    };

    for (const day of empDays) {
      const rateRec = getEffectiveSalaryRate(salaryRates, emp.id, day.date) ?? latestRate;
      const dailyRate =
        rateRec.salaryType === "M"
          ? computeDailyRateFromMonthly(rateRec.salary, rateRec.eemr)
          : rateRec.salary;
      const rateMap = getEffectiveRateMap(rateSets, day.date);

      const isPaidLeave =
        day.leaveStatus === "PAID_VL" ||
        day.leaveStatus === "PAID_SL" ||
        day.leaveStatus === "PAID_OB";

      if (day.presentHours > 0) daysWorked += 1;
      if (day.siteMode === "OUT_SA_SITE") siteDaysCount += 1;
      if (!day.exceptionResolved && day.exceptionType !== "NONE") openExceptionsCount += 1;
      if (day.otStatus === "PENDING") pendingOtCount += 1;

      regularHours = round4(regularHours + day.presentHours);
      totalAbsentHours = round4(totalAbsentHours + day.absentHours);
      totalTardinessMinutes += day.tardinessMinutes;
      totalUndertimeMinutes += day.undertimeMinutes;
      detectedOtHours = round4(detectedOtHours + day.detectedOtHours);

      const eligibleForHoliday = day.holidayType
        ? checkHolidayEligibility(empDays, day.date)
        : true;

      // 1. Paid Leave (PL)
      if (isPaidLeave) {
        const leaveHrs = policy.standardWorkHours || 8;
        paidLeaveHours = round4(paidLeaveHours + leaveHrs);
        // For Daily employees, Paid Leave adds DailyRate * (leaveHrs / 8).
        // For Monthly employees, Paid Leave prevents absence deduction (so paid via half-month salary).
        if (rateRec.salaryType === "D") {
          const amt = dailyRate * (leaveHrs / 8);
          paidLeavePay = round2(paidLeavePay + amt);
          pushLine(day.date, 0, `Paid Leave (${day.leaveStatus})`, "LEAVE", leaveHrs, 1, dailyRate, amt, rateRec.mwe);
        }
      }

      // 2. Ordinary & Holiday/Rest-Day Base Hours (Category O)
      const baseCode = resolveDayTypeCode({
        holidayType: day.holidayType,
        isRestDay: day.isRestDay,
        category: "O",
        salaryType: rateRec.salaryType,
        holidayEligible: eligibleForHoliday,
      });
      const baseRateDetail = rateMap.get(baseCode) ?? DEFAULT_44_DAY_TYPE_RATES[0];

      if (rateRec.salaryType === "M" && baseCode === 1) {
        // Monthly ordinary day accumulates into the HC-Payroll half-month basic pay formula below
        ordinaryPresentHours = round4(ordinaryPresentHours + day.presentHours);
        ordinaryAbsentHours = round4(ordinaryAbsentHours + day.absentHours);
        ordinaryTardinessHours = round4(ordinaryTardinessHours + day.tardinessHours);
        ordinaryUndertimeHours = round4(ordinaryUndertimeHours + day.undertimeHours);
      } else if (day.presentHours > 0) {
        // Daily employees get full multiplier; Monthly employees working a non-rest-day holiday
        // already receive 1.0x in half-month base so they receive the incremental holiday premium (rate - 1.0).
        // Monthly employees working a Rest Day receive full rest-day rate (code 41).
        const effectiveMult =
          rateRec.salaryType === "M" && !day.isRestDay && day.holidayType
            ? Math.max(0, round4(baseRateDetail.rateValue - 1))
            : baseRateDetail.rateValue;
        const amt = dailyRate * (day.presentHours / 8) * effectiveMult;
        if (baseCode === 1) {
          basicPay = round2(basicPay + amt);
        } else {
          ndAndHolidayPremiumPay = round2(ndAndHolidayPremiumPay + amt);
          if (rateRec.salaryType === "M" && !day.isRestDay && day.holidayType) {
            // Also counts as present towards monthly minimum days threshold
            ordinaryPresentHours = round4(ordinaryPresentHours + day.presentHours);
          }
        }
        pushLine(day.date, baseCode, baseRateDetail.label, "O", day.presentHours, effectiveMult, dailyRate, amt, rateRec.mwe);
      } else if (
        rateRec.salaryType === "D" &&
        !day.isRestDay &&
        (day.holidayType === "REGULAR" || day.holidayType === "DOUBLE" || day.holidayType === "REGULAR_SPECIAL") &&
        eligibleForHoliday
      ) {
        // Unworked Regular/Double Holiday for eligible Daily-rate employee = 100% (or 200% for double holiday)
        const unworkedMult = day.holidayType === "DOUBLE" ? 2.0 : 1.0;
        const hrs = policy.standardWorkHours || 8;
        const amt = dailyRate * (hrs / 8) * unworkedMult;
        ndAndHolidayPremiumPay = round2(ndAndHolidayPremiumPay + amt);
        pushLine(
          day.date,
          baseCode,
          `Unworked ${day.holidayType} Holiday`,
          "O",
          hrs,
          unworkedMult,
          dailyRate,
          amt,
          rateRec.mwe
        );
      }

      // 3. Approved Overtime (OT & NDOT)
      const otEnabled = rateRec.salaryType === "M" ? policy.monthOtEnabled : policy.dailyOtEnabled;
      const ndotEnabled = rateRec.salaryType === "M" ? policy.monthNdotEnabled : policy.dailyNdotEnabled;
      const effectiveApprovedOt =
        day.otStatus === "APPROVED" || day.otStatus === "ADJUSTED" ? day.approvedOtHours : 0;

      if (effectiveApprovedOt > 0 && otEnabled) {
        approvedOtHours = round4(approvedOtHours + effectiveApprovedOt);
        const effectiveNdot = ndotEnabled ? Math.min(day.ndotHours, effectiveApprovedOt) : 0;
        const plainOt = round4(Math.max(0, effectiveApprovedOt - effectiveNdot));

        if (plainOt > 0) {
          const otCode = resolveDayTypeCode({
            holidayType: day.holidayType,
            isRestDay: day.isRestDay,
            category: "OT",
            salaryType: rateRec.salaryType,
            holidayEligible: eligibleForHoliday,
          });
          const otRateDetail = rateMap.get(otCode) ?? DEFAULT_44_DAY_TYPE_RATES[8];
          const amt = dailyRate * (plainOt / 8) * otRateDetail.rateValue;
          otPay = round2(otPay + amt);
          pushLine(day.date, otCode, otRateDetail.label, "OT", plainOt, otRateDetail.rateValue, dailyRate, amt, rateRec.mwe);
        }

        if (effectiveNdot > 0) {
          ndotHours = round4(ndotHours + effectiveNdot);
          const ndotCode = resolveDayTypeCode({
            holidayType: day.holidayType,
            isRestDay: day.isRestDay,
            category: "NDOT",
            salaryType: rateRec.salaryType,
            holidayEligible: eligibleForHoliday,
          });
          const ndotRateDetail = rateMap.get(ndotCode) ?? DEFAULT_44_DAY_TYPE_RATES[24];
          const amt = dailyRate * (effectiveNdot / 8) * ndotRateDetail.rateValue;
          otPay = round2(otPay + amt);
          pushLine(
            day.date,
            ndotCode,
            ndotRateDetail.label,
            "NDOT",
            effectiveNdot,
            ndotRateDetail.rateValue,
            dailyRate,
            amt,
            rateRec.mwe
          );
        }
      }

      // 4. Night Differential on regular hours (ND)
      const ndEnabled = rateRec.salaryType === "M" ? policy.monthNdEnabled : policy.dailyNdEnabled;
      if (day.ndHours > 0 && ndEnabled) {
        ndHours = round4(ndHours + day.ndHours);
        const ndCode = resolveDayTypeCode({
          holidayType: day.holidayType,
          isRestDay: day.isRestDay,
          category: "ND",
          salaryType: rateRec.salaryType,
          holidayEligible: eligibleForHoliday,
        });
        const ndRateDetail = rateMap.get(ndCode) ?? DEFAULT_44_DAY_TYPE_RATES[16];
        const amt = dailyRate * (day.ndHours / 8) * ndRateDetail.rateValue;
        ndAndHolidayPremiumPay = round2(ndAndHolidayPremiumPay + amt);
        pushLine(day.date, ndCode, ndRateDetail.label, "ND", day.ndHours, ndRateDetail.rateValue, dailyRate, amt, rateRec.mwe);
      }

      // 5. COLA (PAE) — paid per present day with HC-Payroll holiday scaling (1x / 2x / 3x)
      if (rateRec.cola > 0 && day.presentHours > 0) {
        const colaMult = getColaMultiplierForDayType(baseCode);
        const amt = rateRec.cola * colaMult;
        colaPay = round2(colaPay + amt);
        pushLine(day.date, baseCode, `COLA (${colaMult}x)`, "COLA", 1, colaMult, rateRec.cola, amt, rateRec.mwe);
      }
    }

    // Monthly-rate Ordinary Basic Pay (exact HC-Payroll formula from frmTSPayslip.cs:12475)
    let usedMonthlyMinimumFallback = false;
    if (latestRate.salaryType === "M") {
      const rateMap = getEffectiveRateMap(rateSets, cutoff.endDate);
      const rate1 = rateMap.get(1)?.rateValue ?? 1.0;
      const monthlyBasic = computeMonthlyOrdinaryBasicPay({
        monthlySalary: latestRate.salary,
        dailyRate: latestDailyRate,
        presentHours: ordinaryPresentHours + paidLeaveHours,
        absentHours: ordinaryAbsentHours,
        tardinessHours: ordinaryTardinessHours,
        undertimeHours: ordinaryUndertimeHours,
        monthlyRateMinimumDays: policy.monthlyRateMinimumDays,
        expectedHalfWorkingDays: cutoff.expectedWorkingDays,
        rate1,
      });
      basicPay = round2(basicPay + monthlyBasic.amount);
      usedMonthlyMinimumFallback = monthlyBasic.usedMinimumFallback;
      pushLine(
        cutoff.endDate,
        1,
        monthlyBasic.usedMinimumFallback
          ? "Monthly Basic (Below Min Days -> Daily Proration)"
          : "Monthly Half-Period Basic (Less Unpaid Absences/Late/UT)",
        "O",
        ordinaryPresentHours,
        rate1,
        latestDailyRate,
        monthlyBasic.amount,
        latestRate.mwe
      );
    }

    const totalPayable = round2(basicPay + otPay + ndAndHolidayPremiumPay + paidLeavePay + colaPay);

    summaries.push({
      employeeId: emp.id,
      employeeCode: emp.employeeCode,
      fullName: emp.fullName,
      department: emp.department,
      position: emp.position,
      salaryType: latestRate.salaryType,
      salary: latestRate.salary,
      eemr: latestRate.eemr,
      dailyRate: latestDailyRate,
      hourlyRate: round4(latestDailyRate / 8),
      mwe: latestRate.mwe,
      daysWorked,
      regularHours,
      absentDays: round4(totalAbsentHours / 8),
      absentHours: totalAbsentHours,
      paidLeaveDays: round4(paidLeaveHours / 8),
      paidLeaveHours,
      tardinessMinutes: totalTardinessMinutes,
      undertimeMinutes: totalUndertimeMinutes,
      siteDaysCount,
      detectedOtHours,
      approvedOtHours,
      pendingOtCount,
      ndHours,
      ndotHours,
      openExceptionsCount,
      basicPay,
      otPay,
      ndAndHolidayPremiumPay,
      paidLeavePay,
      colaPay,
      taxableTotal,
      mweTotal,
      totalPayable,
      usedMonthlyMinimumFallback,
      lines,
    });
  }

  return summaries;
}
