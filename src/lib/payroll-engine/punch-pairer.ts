import crypto from "crypto";
import type {
  CompanyPolicy,
  CutoffPeriod,
  DailyAttendance,
  Employee,
  ExceptionType,
  Holiday,
  RawPunch,
  Shift,
  SiteMode,
} from "@/lib/types";
import { evaluateShiftHours, parseTimeToMinutes } from "./hours";

export function enumerateDates(startDate: string, endDate: string): string[] {
  const dates: string[] = [];
  const cur = new Date(`${startDate}T00:00:00Z`);
  const end = new Date(`${endDate}T00:00:00Z`);
  while (cur <= end) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setUTCDate(cur.getUTCDate() + 1);
  }
  return dates;
}

export function getDayOfWeek(dateStr: string): number {
  return new Date(`${dateStr}T00:00:00Z`).getUTCDay(); // 0=Sun..6=Sat
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Pairs separate IN / OUT Zoho punch rows into DailyAttendance records for a cutoff period.
 * Preserves HR manual overrides, OT approvals/adjustments, and Paid Leave tags on recompute.
 */
export function buildDailyAttendanceForCutoff(params: {
  cutoff: CutoffPeriod;
  employees: Employee[];
  shifts: Shift[];
  holidays: Holiday[];
  rawPunches: RawPunch[];
  policy: CompanyPolicy;
  existingRecords: DailyAttendance[];
}): DailyAttendance[] {
  const { cutoff, employees, shifts, holidays, rawPunches, policy, existingRecords } = params;

  const shiftMap = new Map(shifts.map((s) => [s.id, s]));
  const holidayMap = new Map(holidays.map((h) => [h.date, h]));
  const existingMap = new Map(
    existingRecords
      .filter((r) => r.cutoffId === cutoff.id)
      .map((r) => [`${r.employeeId}|${r.date}`, r])
  );

  const dates = enumerateDates(cutoff.startDate, cutoff.endDate);
  const results: DailyAttendance[] = [];

  for (const emp of employees) {
    if (!emp.active) continue;
    const shift = shiftMap.get(emp.shiftId) || shifts[0];
    if (!shift) continue;

    // Filter non-rejected punches for this employee
    const empPunches = rawPunches
      .filter((p) => p.employeeId === emp.id && p.status !== "REJECTED")
      .sort((a, b) => a.punchTimestamp.localeCompare(b.punchTimestamp));

    for (const date of dates) {
      // Skip dates outside employment range
      if (emp.hireDate && date < emp.hireDate) continue;
      if (emp.endDate && date > emp.endDate) continue;

      const key = `${emp.id}|${date}`;
      const existing = existingMap.get(key);
      const holiday = holidayMap.get(date) || null;
      const dow = getDayOfWeek(date);
      const isRestDay = !shift.workDays.includes(dow);

      // If HR manually overrode this day, preserve their timeIn/timeOut/leave/OT/resolution while recalculating hours
      if (existing && existing.manualOverride) {
        const isPaidLeave =
          existing.leaveStatus === "PAID_VL" ||
          existing.leaveStatus === "PAID_SL" ||
          existing.leaveStatus === "PAID_OB";
        const evaluated = evaluateShiftHours({
          timeIn: existing.timeIn,
          timeOut: existing.timeOut,
          shift,
          policy,
          isRestDay,
          isPaidLeave,
        });

        let otStatus = existing.otStatus;
        let approvedOtHours = existing.approvedOtHours;
        if (evaluated.detectedOtHours <= 0) {
          otStatus = "NONE";
          approvedOtHours = 0;
        } else if (otStatus === "NONE") {
          otStatus = "PENDING";
          approvedOtHours = 0;
        }

        results.push({
          ...existing,
          shiftId: shift.id,
          isRestDay,
          holidayType: holiday ? holiday.holidayType : null,
          presentHours: evaluated.presentHours,
          absentHours:
            existing.leaveStatus === "UNPAID_ABSENT"
              ? policy.standardWorkHours
              : evaluated.absentHours,
          tardinessMinutes: evaluated.tardinessMinutes,
          tardinessHours: evaluated.tardinessHours,
          undertimeMinutes: evaluated.undertimeMinutes,
          undertimeHours: evaluated.undertimeHours,
          detectedOtHours: evaluated.detectedOtHours,
          approvedOtHours,
          otStatus,
          ndHours: evaluated.ndHours,
          ndotHours: evaluated.ndotHours,
          updatedAt: new Date().toISOString(),
        });
        continue;
      }

      // Collect today's punches
      const dayPunches = empPunches.filter((p) => p.punchDate === date);
      const ins = dayPunches.filter((p) => p.punchType === "IN");
      let outs = dayPunches.filter((p) => p.punchType === "OUT");

      // Overnight shift pairing: if shift is overnight and IN is today but OUT is next morning before noon
      if (shift.isOvernight && ins.length > 0 && outs.length === 0) {
        const nextDay = addDays(date, 1);
        const nextMorningOuts = empPunches.filter(
          (p) => p.punchDate === nextDay && p.punchType === "OUT" && parseTimeToMinutes(p.punchTime) < 720
        );
        if (nextMorningOuts.length > 0) {
          outs = [nextMorningOuts[0]];
        }
      }

      // If this day only has an early-morning OUT that belongs to yesterday's overnight shift, ignore it on today
      if (shift.isOvernight && ins.length === 0 && outs.length > 0) {
        const prevDay = addDays(date, -1);
        const prevHadIn = empPunches.some((p) => p.punchDate === prevDay && p.punchType === "IN");
        if (prevHadIn && outs.every((o) => parseTimeToMinutes(o.punchTime) < 720)) {
          outs = [];
        }
      }

      const timeIn = ins.length > 0 ? ins[0].punchTime : null;
      const timeOut = outs.length > 0 ? outs[outs.length - 1].punchTime : null;

      const hasSitePunch = dayPunches.some((p) => p.siteMode === "OUT_SA_SITE");
      const siteMode: SiteMode = hasSitePunch ? "OUT_SA_SITE" : "OFFICE";

      // Determine exception state
      let exceptionType: ExceptionType = "NONE";
      let exceptionResolved = true;

      if (ins.length > 1 || outs.length > 1) {
        exceptionType = "DUPLICATE_PUNCH";
        exceptionResolved = existing?.exceptionResolved ?? false;
      } else if (timeIn && !timeOut) {
        exceptionType = "MISSING_OUT";
        exceptionResolved = false;
      } else if (!timeIn && timeOut) {
        exceptionType = "MISSING_IN";
        exceptionResolved = false;
      } else if (!timeIn && !timeOut && !isRestDay && !holiday) {
        exceptionType = "UNEXCUSED_ABSENCE";
        exceptionResolved = existing?.leaveStatus && existing.leaveStatus !== "NONE" ? true : false;
      } else if (hasSitePunch && policy.flagOutSaSite) {
        exceptionType = "SITE_FLAG";
        exceptionResolved = existing?.exceptionResolved ?? false;
      }

      const leaveStatus =
        existing?.leaveStatus ??
        (!timeIn && !timeOut && !isRestDay && !holiday ? "NONE" : "NONE");
      const isPaidLeave =
        leaveStatus === "PAID_VL" || leaveStatus === "PAID_SL" || leaveStatus === "PAID_OB";

      const evaluated = evaluateShiftHours({
        timeIn,
        timeOut,
        shift,
        policy,
        isRestDay,
        isPaidLeave,
      });

      // Preserve existing HR OT approval if detected OT still exists
      let otStatus = existing?.otStatus ?? "NONE";
      let approvedOtHours = existing?.approvedOtHours ?? 0;
      if (evaluated.detectedOtHours <= 0) {
        otStatus = "NONE";
        approvedOtHours = 0;
      } else if (otStatus === "NONE") {
        otStatus = "PENDING";
        approvedOtHours = 0;
      }

      results.push({
        id: existing?.id ?? crypto.randomUUID(),
        cutoffId: cutoff.id,
        employeeId: emp.id,
        date,
        shiftId: shift.id,
        timeIn,
        timeOut,
        siteMode,
        isRestDay,
        holidayType: holiday ? holiday.holidayType : null,
        presentHours: evaluated.presentHours,
        absentHours: evaluated.absentHours,
        tardinessMinutes: evaluated.tardinessMinutes,
        tardinessHours: evaluated.tardinessHours,
        undertimeMinutes: evaluated.undertimeMinutes,
        undertimeHours: evaluated.undertimeHours,
        detectedOtHours: evaluated.detectedOtHours,
        approvedOtHours,
        otStatus,
        otNote: existing?.otNote ?? null,
        ndHours: evaluated.ndHours,
        ndotHours: evaluated.ndotHours,
        leaveStatus,
        exceptionType,
        exceptionResolved,
        resolutionNote: existing?.resolutionNote ?? null,
        manualOverride: false,
        updatedAt: new Date().toISOString(),
      });
    }
  }

  return results;
}
