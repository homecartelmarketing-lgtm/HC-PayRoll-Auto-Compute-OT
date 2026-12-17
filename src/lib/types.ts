export type UserRole = "ADMIN" | "HR_REVIEWER";

export interface User {
  id: string;
  email: string;
  name: string;
  passwordHash: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
}

export type SafeUser = Omit<User, "passwordHash">;

export type SalaryType = "D" | "M";
export type EemrDivisor = 365 | 360 | 313 | 312 | 310 | 261 | 258;
export type HolidayType = "SPECIAL" | "REGULAR" | "DOUBLE" | "REGULAR_SPECIAL";
export type DayRateCategory = "O" | "OT" | "ND" | "NDOT";
export type SiteMode = "OFFICE" | "OUT_SA_SITE";
export type PunchType = "IN" | "OUT";
export type PunchSource = "ZOHO_API" | "CSV" | "WEBHOOK" | "MANUAL" | "SEED";
export type PunchStatus = "OK" | "FLAGGED" | "DUPLICATE" | "REJECTED";
export type CutoffHalf = "FIRST_1_15" | "SECOND_16_EOM";
export type CutoffStatus = "DRAFT" | "REVIEW" | "LOCKED";
export type OtStatus = "NONE" | "PENDING" | "APPROVED" | "ADJUSTED" | "REJECTED";
export type LeaveStatus = "NONE" | "PAID_VL" | "PAID_SL" | "PAID_OB" | "UNPAID_ABSENT";
export type ExceptionType =
  | "NONE"
  | "MISSING_IN"
  | "MISSING_OUT"
  | "DUPLICATE_PUNCH"
  | "SITE_FLAG"
  | "UNEXCUSED_ABSENCE";
export type ZohoMatchKey = "EMPLOYEE_CODE" | "EMAIL" | "FULL_NAME";
export type ZohoProvider = "ZOHO_SHEET" | "ZOHO_FORMS";

export interface CompanyPolicy {
  id: number;
  companyName: string;
  standardWorkHours: number;
  lateGraceMinutes: number;
  otMinThresholdMinutes: number;
  monthlyRateMinimumDays: number;
  dailyOtEnabled: boolean;
  dailyNdEnabled: boolean;
  dailyNdotEnabled: boolean;
  monthOtEnabled: boolean;
  monthNdEnabled: boolean;
  monthNdotEnabled: boolean;
  specialHolidayPolicy: "O" | "N"; // Mirrors strCompanySpecialHoliday ("O" = add base + premium)
  defaultFirstHalfDays: number;
  defaultSecondHalfDays: number;
  ndStartTime: string; // "22:00"
  ndEndTime: string; // "06:00"
  flagOutSaSite: boolean;
  updatedAt: string;
}

export interface Shift {
  id: string;
  code: string;
  name: string;
  startTime: string; // "08:00"
  endTime: string; // "17:00"
  breakMinutes: number;
  workDays: number[]; // 0=Sun..6=Sat, e.g. [1,2,3,4,5]
  isOvernight: boolean;
}

export interface EmployeeSalaryRate {
  id: string;
  employeeId: string;
  effectiveDate: string; // YYYY-MM-DD
  salaryType: SalaryType;
  eemr: EemrDivisor;
  salary: number;
  cola: number;
  mwe: boolean;
}

export interface Employee {
  id: string;
  employeeCode: string;
  fullName: string;
  alias: string;
  email: string;
  department: string;
  position: string;
  shiftId: string;
  active: boolean;
  hireDate: string; // YYYY-MM-DD
  endDate: string | null;
}

export interface Holiday {
  id: string;
  date: string; // YYYY-MM-DD
  name: string;
  holidayType: HolidayType;
}

export interface DayTypeRateDetail {
  dayTypeCode: number; // 1..44
  label: string;
  category: DayRateCategory;
  rateValue: number;
}

export interface DayTypeRateSet {
  id: string;
  effectiveDate: string; // YYYY-MM-DD
  label: string;
  details: DayTypeRateDetail[];
}

export interface ZohoFieldMapping {
  employeeField: string;
  employeeLastNameField?: string;
  punchTypeField: string;
  timestampField: string;
  dateField: string;
  timeField: string;
  timeInField?: string;
  timeOutField?: string;
  siteModeField: string;
  remarksField: string;
  inValues: string[];
  outValues: string[];
  siteValues: string[];
}

export interface ZohoIntegration {
  id: number;
  provider?: ZohoProvider;
  dc: string; // com, eu, in, com.au
  orgName: string;
  formLinkName: string;
  reportLinkName: string;
  sheetResourceId?: string;
  worksheetName?: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
  accessToken: string;
  accessTokenExpiresAt: string | null;
  webhookSecret: string;
  matchKey: ZohoMatchKey;
  fieldMapping: ZohoFieldMapping;
  lastSyncAt: string | null;
  lastSyncStatus: string;
  updatedAt: string;
}

export interface SyncRun {
  id: string;
  source: "ZOHO_API" | "CSV" | "WEBHOOK" | "SEED";
  startedAt: string;
  finishedAt: string | null;
  recordsFetched: number;
  recordsInserted: number;
  recordsSkipped: number;
  status: "RUNNING" | "SUCCESS" | "FAILED";
  errorLog: string | null;
}

export interface RawPunch {
  id: string;
  externalId: string;
  employeeId: string | null;
  rawEmployeeIdentifier: string;
  punchDate: string; // YYYY-MM-DD
  punchTime: string; // HH:mm
  punchTimestamp: string; // ISO
  punchType: PunchType;
  siteMode: SiteMode;
  source: PunchSource;
  status: PunchStatus;
  flagReason: string | null;
  remarks: string | null;
  rawPayload?: Record<string, unknown>;
  createdAt: string;
}

export interface CutoffPeriod {
  id: string;
  year: number;
  month: number; // 1..12
  half: CutoffHalf;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  expectedWorkingDays: number;
  status: CutoffStatus;
  lockedById: string | null;
  lockedAt: string | null;
  createdAt: string;
}

export interface DailyAttendance {
  id: string;
  cutoffId: string;
  employeeId: string;
  date: string; // YYYY-MM-DD
  shiftId: string;
  timeIn: string | null; // HH:mm
  timeOut: string | null; // HH:mm
  siteMode: SiteMode;
  isRestDay: boolean;
  holidayType: HolidayType | null;
  presentHours: number;
  absentHours: number;
  tardinessMinutes: number;
  tardinessHours: number;
  undertimeMinutes: number;
  undertimeHours: number;
  detectedOtHours: number;
  approvedOtHours: number;
  otStatus: OtStatus;
  otNote: string | null;
  ndHours: number;
  ndotHours: number;
  leaveStatus: LeaveStatus;
  exceptionType: ExceptionType;
  exceptionResolved: boolean;
  resolutionNote: string | null;
  manualOverride: boolean;
  updatedAt: string;
}

export interface PayrollBreakdownLine {
  date: string;
  dayTypeCode: number;
  dayTypeLabel: string;
  category: DayRateCategory | "LEAVE" | "COLA";
  hours: number;
  rateMultiplier: number;
  dailyRate: number;
  taxableAmount: number;
  mweAmount: number;
}

export interface EmployeeCutoffSummary {
  employeeId: string;
  employeeCode: string;
  fullName: string;
  department: string;
  position: string;
  salaryType: SalaryType;
  salary: number;
  eemr: EemrDivisor;
  dailyRate: number;
  hourlyRate: number;
  mwe: boolean;
  daysWorked: number;
  regularHours: number;
  absentDays: number;
  absentHours: number;
  paidLeaveDays: number;
  paidLeaveHours: number;
  tardinessMinutes: number;
  undertimeMinutes: number;
  siteDaysCount: number;
  detectedOtHours: number;
  approvedOtHours: number;
  pendingOtCount: number;
  ndHours: number;
  ndotHours: number;
  openExceptionsCount: number;
  basicPay: number;
  otPay: number;
  ndAndHolidayPremiumPay: number;
  paidLeavePay: number;
  colaPay: number;
  taxableTotal: number;
  mweTotal: number;
  totalPayable: number;
  usedMonthlyMinimumFallback: boolean;
  lines: PayrollBreakdownLine[];
}

export interface AuditLog {
  id: string;
  userId: string | null;
  userName: string;
  action: string;
  entityType: string;
  entityId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface AppDatabaseState {
  users: User[];
  policy: CompanyPolicy;
  shifts: Shift[];
  employees: Employee[];
  salaryRates: EmployeeSalaryRate[];
  holidays: Holiday[];
  rateSets: DayTypeRateSet[];
  zoho: ZohoIntegration;
  syncRuns: SyncRun[];
  rawPunches: RawPunch[];
  cutoffs: CutoffPeriod[];
  dailyAttendance: DailyAttendance[];
  auditLogs: AuditLog[];
}
