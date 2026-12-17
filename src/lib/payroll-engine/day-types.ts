import type { DayRateCategory, DayTypeRateDetail, HolidayType, SalaryType } from "@/lib/types";

/**
 * Exact 44-code Day-Type Rate Matrix matching hcsystems2/HC-Payroll (frmRFDayTypeRate.cs).
 * Codes 1-8:   Ordinary hours (O)
 * Codes 9-16:  Overtime hours (OT)
 * Codes 17-24: Night Differential premium (ND)
 * Codes 25-32: Night Differential Overtime (NDOT)
 * Codes 33-40: Regular + Special Holiday (O, OT, ND, NDOT)
 * Codes 41-44: Monthly Rate Rest Day (O, OT, ND, NDOT)
 */
export const DEFAULT_44_DAY_TYPE_RATES: DayTypeRateDetail[] = [
  // O (1-8)
  { dayTypeCode: 1, label: "Ordinary [O]", category: "O", rateValue: 1.0 },
  { dayTypeCode: 2, label: "Rest Day [O]", category: "O", rateValue: 1.3 },
  { dayTypeCode: 3, label: "Special Holiday [O]", category: "O", rateValue: 1.3 },
  { dayTypeCode: 4, label: "Regular Holiday [O]", category: "O", rateValue: 2.0 },
  { dayTypeCode: 5, label: "Special Holiday Rest Day [O]", category: "O", rateValue: 1.5 },
  { dayTypeCode: 6, label: "Regular Holiday Rest Day [O]", category: "O", rateValue: 2.6 },
  { dayTypeCode: 7, label: "Double Holiday [O]", category: "O", rateValue: 3.0 },
  { dayTypeCode: 8, label: "Double Holiday Rest Day [O]", category: "O", rateValue: 3.9 },

  // OT (9-16)
  { dayTypeCode: 9, label: "Ordinary [OT]", category: "OT", rateValue: 1.25 },
  { dayTypeCode: 10, label: "Rest Day [OT]", category: "OT", rateValue: 1.69 },
  { dayTypeCode: 11, label: "Special Holiday [OT]", category: "OT", rateValue: 1.69 },
  { dayTypeCode: 12, label: "Regular Holiday [OT]", category: "OT", rateValue: 2.6 },
  { dayTypeCode: 13, label: "Special Holiday Rest Day [OT]", category: "OT", rateValue: 1.95 },
  { dayTypeCode: 14, label: "Regular Holiday Rest Day [OT]", category: "OT", rateValue: 3.38 },
  { dayTypeCode: 15, label: "Double Holiday [OT]", category: "OT", rateValue: 3.9 },
  { dayTypeCode: 16, label: "Double Holiday Rest Day [OT]", category: "OT", rateValue: 5.07 },

  // ND (17-24) — incremental 10% night shift differential on base rate
  { dayTypeCode: 17, label: "Ordinary [ND]", category: "ND", rateValue: 0.1 },
  { dayTypeCode: 18, label: "Rest Day [ND]", category: "ND", rateValue: 0.13 },
  { dayTypeCode: 19, label: "Special Holiday [ND]", category: "ND", rateValue: 0.13 },
  { dayTypeCode: 20, label: "Regular Holiday [ND]", category: "ND", rateValue: 0.2 },
  { dayTypeCode: 21, label: "Special Holiday Rest Day [ND]", category: "ND", rateValue: 0.15 },
  { dayTypeCode: 22, label: "Regular Holiday Rest Day [ND]", category: "ND", rateValue: 0.26 },
  { dayTypeCode: 23, label: "Double Holiday [ND]", category: "ND", rateValue: 0.3 },
  { dayTypeCode: 24, label: "Double Holiday Rest Day [ND]", category: "ND", rateValue: 0.39 },

  // NDOT (25-32) — full OT × 1.10 multiplier
  { dayTypeCode: 25, label: "Ordinary [NDOT]", category: "NDOT", rateValue: 1.375 },
  { dayTypeCode: 26, label: "Rest Day [NDOT]", category: "NDOT", rateValue: 1.859 },
  { dayTypeCode: 27, label: "Special Holiday [NDOT]", category: "NDOT", rateValue: 1.859 },
  { dayTypeCode: 28, label: "Regular Holiday [NDOT]", category: "NDOT", rateValue: 2.86 },
  { dayTypeCode: 29, label: "Special Holiday Rest Day [NDOT]", category: "NDOT", rateValue: 2.145 },
  { dayTypeCode: 30, label: "Regular Holiday Rest Day [NDOT]", category: "NDOT", rateValue: 3.718 },
  { dayTypeCode: 31, label: "Double Holiday [NDOT]", category: "NDOT", rateValue: 4.29 },
  { dayTypeCode: 32, label: "Double Holiday Rest Day [NDOT]", category: "NDOT", rateValue: 5.577 },

  // Regular + Special Holiday (33-40)
  { dayTypeCode: 33, label: "Regular & Special Holiday [O]", category: "O", rateValue: 2.3 },
  { dayTypeCode: 34, label: "Regular & Special Holiday Rest Day [O]", category: "O", rateValue: 2.99 },
  { dayTypeCode: 35, label: "Regular & Special Holiday [OT]", category: "OT", rateValue: 2.99 },
  { dayTypeCode: 36, label: "Regular & Special Holiday Rest Day [OT]", category: "OT", rateValue: 3.887 },
  { dayTypeCode: 37, label: "Regular & Special Holiday [ND]", category: "ND", rateValue: 0.23 },
  { dayTypeCode: 38, label: "Regular & Special Holiday Rest Day [ND]", category: "ND", rateValue: 0.299 },
  { dayTypeCode: 39, label: "Regular & Special Holiday [NDOT]", category: "NDOT", rateValue: 3.289 },
  { dayTypeCode: 40, label: "Regular & Special Holiday Rest Day [NDOT]", category: "NDOT", rateValue: 4.2757 },

  // Monthly Rate Rest Day (41-44)
  { dayTypeCode: 41, label: "Monthly Rate Rest Day [O]", category: "O", rateValue: 1.3 },
  { dayTypeCode: 42, label: "Monthly Rate Rest Day [OT]", category: "OT", rateValue: 1.69 },
  { dayTypeCode: 43, label: "Monthly Rate Rest Day [ND]", category: "ND", rateValue: 0.13 },
  { dayTypeCode: 44, label: "Monthly Rate Rest Day [NDOT]", category: "NDOT", rateValue: 1.859 },
];

const CATEGORY_INDEX: Record<DayRateCategory, 0 | 1 | 2 | 3> = {
  O: 0,
  OT: 1,
  ND: 2,
  NDOT: 3,
};

const CODE_GROUPS = {
  ordinary: [1, 9, 17, 25],
  restDay: [2, 10, 18, 26],
  monthlyRestDay: [41, 42, 43, 44],
  specialHoliday: [3, 11, 19, 27],
  regularHoliday: [4, 12, 20, 28],
  specialHolidayRestDay: [5, 13, 21, 29],
  regularHolidayRestDay: [6, 14, 22, 30],
  doubleHoliday: [7, 15, 23, 31],
  doubleHolidayRestDay: [8, 16, 24, 32],
  regSpecialHoliday: [33, 35, 37, 39],
  regSpecialHolidayRestDay: [34, 36, 38, 40],
} as const;

/**
 * Resolves the exact HC-Payroll day_type_code (1..44) for a given day condition and category.
 * Mirrors array2..array11 dispatch in frmTSDTRDownload.cs.
 */
export function resolveDayTypeCode(params: {
  holidayType: HolidayType | null;
  isRestDay: boolean;
  category: DayRateCategory;
  salaryType: SalaryType;
  holidayEligible?: boolean;
}): number {
  const idx = CATEGORY_INDEX[params.category];
  const { holidayType, isRestDay, salaryType } = params;
  const eligible = params.holidayEligible ?? true;

  if (!holidayType) {
    if (!isRestDay) return CODE_GROUPS.ordinary[idx];
    return salaryType === "M" ? CODE_GROUPS.monthlyRestDay[idx] : CODE_GROUPS.restDay[idx];
  }

  if (holidayType === "SPECIAL") {
    return isRestDay ? CODE_GROUPS.specialHolidayRestDay[idx] : CODE_GROUPS.specialHoliday[idx];
  }

  // Regular / Double / Regular+Special holidays require CheckPassHoliday eligibility
  if (!eligible) {
    if (!isRestDay) return CODE_GROUPS.ordinary[idx];
    return salaryType === "M" ? CODE_GROUPS.monthlyRestDay[idx] : CODE_GROUPS.restDay[idx];
  }

  if (holidayType === "REGULAR") {
    return isRestDay ? CODE_GROUPS.regularHolidayRestDay[idx] : CODE_GROUPS.regularHoliday[idx];
  }

  if (holidayType === "DOUBLE") {
    return isRestDay ? CODE_GROUPS.doubleHolidayRestDay[idx] : CODE_GROUPS.doubleHoliday[idx];
  }

  // REGULAR_SPECIAL
  return isRestDay ? CODE_GROUPS.regSpecialHolidayRestDay[idx] : CODE_GROUPS.regSpecialHoliday[idx];
}

/**
 * COLA holiday multiplier groups mirroring frmTSPayslip.cs lines 13074-13075:
 *   Group 1 (1x): 4, 20, 33, 37 (plus ordinary/non-excluded days)
 *   Group 2 (2x): 7, 23, 6, 22, 34, 38
 *   Group 3 (3x): 8, 24
 */
export function getColaMultiplierForDayType(dayTypeCode: number): number {
  if ([8, 24].includes(dayTypeCode)) return 3;
  if ([7, 23, 6, 22, 34, 38].includes(dayTypeCode)) return 2;
  return 1;
}
