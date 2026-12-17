import type { CompanyPolicy, Shift } from "@/lib/types";

export function parseTimeToMinutes(hhmm: string): number {
  const [hStr, mStr] = hhmm.trim().split(":");
  const h = Number(hStr);
  const m = Number(mStr);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function round4(val: number): number {
  return Math.round((val + Number.EPSILON) * 10000) / 10000;
}

export function round2(val: number): number {
  return Math.round((val + Number.EPSILON) * 100) / 100;
}

/**
 * Computes overlap in minutes between [aStart, aEnd] and [bStart, bEnd] on a linear minute timeline.
 */
export function overlapMinutes(aStart: number, aEnd: number, bStart: number, bEnd: number): number {
  const s = Math.max(aStart, bStart);
  const e = Math.min(aEnd, bEnd);
  return Math.max(0, e - s);
}

/**
 * Computes Night Differential overlap minutes for a work interval [workStart, workEnd]
 * against the configured ND window (default 22:00 - 06:00, which wraps midnight).
 */
export function computeNightDiffMinutes(
  workStart: number,
  workEnd: number,
  ndStartStr = "22:00",
  ndEndStr = "06:00"
): number {
  if (workEnd <= workStart) return 0;
  const ndStart = parseTimeToMinutes(ndStartStr); // 1320 (22:00)
  const ndEnd = parseTimeToMinutes(ndEndStr); // 360 (06:00)

  if (ndEnd <= ndStart) {
    // Overnight ND window: [0, ndEnd], [ndStart, 1440 + ndEnd], [1440 + ndStart, 2880 + ndEnd]
    return (
      overlapMinutes(workStart, workEnd, 0, ndEnd) +
      overlapMinutes(workStart, workEnd, ndStart, 1440 + ndEnd) +
      overlapMinutes(workStart, workEnd, 1440 + ndStart, 2880)
    );
  }
  return (
    overlapMinutes(workStart, workEnd, ndStart, ndEnd) +
    overlapMinutes(workStart, workEnd, 1440 + ndStart, 1440 + ndEnd)
  );
}

export interface EvaluatedDayHours {
  presentHours: number;
  absentHours: number;
  tardinessMinutes: number;
  tardinessHours: number;
  undertimeMinutes: number;
  undertimeHours: number;
  detectedOtHours: number;
  ndHours: number;
  ndotHours: number;
}

/**
 * Evaluates a paired Time In / Time Out against the employee's Shift and CompanyPolicy.
 * Enforces HC-Payroll's daily invariant:
 *   absentHours + presentHours + tardinessHours + undertimeHours <= standardWorkHours (8h)
 */
export function evaluateShiftHours(params: {
  timeIn: string | null;
  timeOut: string | null;
  shift: Shift;
  policy: CompanyPolicy;
  isRestDay: boolean;
  isPaidLeave: boolean;
}): EvaluatedDayHours {
  const { timeIn, timeOut, shift, policy, isRestDay, isPaidLeave } = params;
  const stdHours = policy.standardWorkHours || 8;

  // No complete punch pair
  if (!timeIn || !timeOut) {
    const absentHours = isRestDay || isPaidLeave ? 0 : stdHours;
    return {
      presentHours: 0,
      absentHours,
      tardinessMinutes: 0,
      tardinessHours: 0,
      undertimeMinutes: 0,
      undertimeHours: 0,
      detectedOtHours: 0,
      ndHours: 0,
      ndotHours: 0,
    };
  }

  const shiftStart = parseTimeToMinutes(shift.startTime);
  let shiftEnd = parseTimeToMinutes(shift.endTime);
  if (shift.isOvernight || shiftEnd <= shiftStart) {
    shiftEnd += 1440;
  }

  let actualIn = parseTimeToMinutes(timeIn);
  let actualOut = parseTimeToMinutes(timeOut);

  // Align overnight actuals to the shift timeline
  if (shift.isOvernight && actualIn < shiftStart - 360) {
    actualIn += 1440;
  }
  if (actualOut <= actualIn) {
    actualOut += 1440;
  }

  // Rest-day work: no late/undertime; hours worked up to standardWorkHours count as present, excess as OT
  if (isRestDay) {
    const grossMins = Math.max(0, actualOut - actualIn);
    const breakDeduct = grossMins > 300 ? shift.breakMinutes : 0;
    const netMins = Math.max(0, grossMins - breakDeduct);
    const stdMins = stdHours * 60;

    const regMins = Math.min(netMins, stdMins);
    const rawOtMins = Math.max(0, netMins - stdMins);
    const detectedOtMins = rawOtMins >= policy.otMinThresholdMinutes ? rawOtMins : 0;

    const regularEnd = actualIn + Math.min(grossMins, stdMins + breakDeduct);
    const ndMins = computeNightDiffMinutes(actualIn, regularEnd, policy.ndStartTime, policy.ndEndTime);
    const ndotMins =
      detectedOtMins > 0
        ? computeNightDiffMinutes(regularEnd, actualOut, policy.ndStartTime, policy.ndEndTime)
        : 0;

    return {
      presentHours: round4(regMins / 60),
      absentHours: 0,
      tardinessMinutes: 0,
      tardinessHours: 0,
      undertimeMinutes: 0,
      undertimeHours: 0,
      detectedOtHours: round4(detectedOtMins / 60),
      ndHours: round4(Math.min(ndMins, regMins) / 60),
      ndotHours: round4(Math.min(ndotMins, detectedOtMins) / 60),
    };
  }

  // Regular workday evaluation
  const rawLate = Math.max(0, actualIn - shiftStart);
  const tardinessMinutes = rawLate > policy.lateGraceMinutes ? rawLate : 0;
  const undertimeMinutes = Math.max(0, shiftEnd - actualOut);

  const effectiveIn = Math.max(actualIn, shiftStart);
  const effectiveOut = Math.min(actualOut, shiftEnd);

  let regularWorkedMins = Math.max(0, effectiveOut - effectiveIn);
  // Deduct unpaid break if worked span crosses midday/mid-shift (> 5 hours)
  if (regularWorkedMins > 300 && shift.breakMinutes > 0) {
    regularWorkedMins = Math.max(0, regularWorkedMins - shift.breakMinutes);
  }

  // Also ensure tardiness + undertime deducted from standard hours match HC-Payroll invariant
  const stdMins = stdHours * 60;
  const presentMins = Math.min(
    stdMins,
    Math.max(0, stdMins - tardinessMinutes - undertimeMinutes, Math.min(regularWorkedMins, stdMins))
  );
  // Exact-minute deduction: present = max(0, stdMins - tardiness - undertime)
  const exactPresentMins = Math.max(0, Math.min(stdMins, stdMins - tardinessMinutes - undertimeMinutes));
  const finalPresentMins = actualOut <= shiftStart || actualIn >= shiftEnd ? 0 : Math.min(presentMins, exactPresentMins);

  // OT detection strictly past shiftEnd
  const rawOtMins = Math.max(0, actualOut - shiftEnd);
  const detectedOtMins = rawOtMins >= policy.otMinThresholdMinutes ? rawOtMins : 0;

  // Night Differential split: regular shift window vs OT window
  const regNdMins = computeNightDiffMinutes(effectiveIn, effectiveOut, policy.ndStartTime, policy.ndEndTime);
  const otNdMins =
    detectedOtMins > 0
      ? computeNightDiffMinutes(shiftEnd, actualOut, policy.ndStartTime, policy.ndEndTime)
      : 0;

  return {
    presentHours: round4(finalPresentMins / 60),
    absentHours: 0,
    tardinessMinutes,
    tardinessHours: round4(tardinessMinutes / 60),
    undertimeMinutes,
    undertimeHours: round4(undertimeMinutes / 60),
    detectedOtHours: round4(detectedOtMins / 60),
    ndHours: round4(Math.min(regNdMins, finalPresentMins) / 60),
    ndotHours: round4(Math.min(otNdMins, detectedOtMins) / 60),
  };
}
