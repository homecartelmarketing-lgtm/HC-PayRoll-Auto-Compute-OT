import crypto from "crypto";
import { hashPassword } from "@/lib/auth";
import { DEFAULT_44_DAY_TYPE_RATES } from "@/lib/payroll-engine";
import type {
  AppDatabaseState,
  CompanyPolicy,
  CutoffPeriod,
  Holiday,
  Shift,
} from "@/lib/types";

export function createInitialSeedState(): AppDatabaseState {
  const now = new Date().toISOString();

  const adminId = "00000000-0000-4000-8000-000000000001";
  const hrId = "00000000-0000-4000-8000-000000000002";

  const shifts: Shift[] = [
    {
      id: "10000000-0000-4000-8000-000000000001",
      code: "DAY-8-5-MF",
      name: "Office 8:00 AM – 5:00 PM (Mon–Fri)",
      startTime: "08:00",
      endTime: "17:00",
      breakMinutes: 60,
      workDays: [1, 2, 3, 4, 5],
      isOvernight: false,
    },
    {
      id: "10000000-0000-4000-8000-000000000002",
      code: "DAY-9-6-MS",
      name: "Showroom 9:00 AM – 6:00 PM (Mon–Sat)",
      startTime: "09:00",
      endTime: "18:00",
      breakMinutes: 60,
      workDays: [1, 2, 3, 4, 5, 6],
      isOvernight: false,
    },
    {
      id: "10000000-0000-4000-8000-000000000003",
      code: "WH-8-5-MS",
      name: "Warehouse & Site 8:00 AM – 5:00 PM (Mon–Sat)",
      startTime: "08:00",
      endTime: "17:00",
      breakMinutes: 60,
      workDays: [1, 2, 3, 4, 5, 6],
      isOvernight: false,
    },
    {
      id: "10000000-0000-4000-8000-000000000004",
      code: "NIGHT-22-07",
      name: "Night Ops 10:00 PM – 7:00 AM (Mon–Fri)",
      startTime: "22:00",
      endTime: "07:00",
      breakMinutes: 60,
      workDays: [1, 2, 3, 4, 5],
      isOvernight: true,
    },
  ];

  const policy: CompanyPolicy = {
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
    updatedAt: now,
  };

  const holidays: Holiday[] = [
    {
      id: "40000000-0000-4000-8000-000000000001",
      date: "2026-12-08",
      name: "Feast of the Immaculate Conception",
      holidayType: "SPECIAL",
    },
    {
      id: "40000000-0000-4000-8000-000000000002",
      date: "2026-12-24",
      name: "Christmas Eve",
      holidayType: "SPECIAL",
    },
    {
      id: "40000000-0000-4000-8000-000000000003",
      date: "2026-12-25",
      name: "Christmas Day",
      holidayType: "REGULAR",
    },
    {
      id: "40000000-0000-4000-8000-000000000004",
      date: "2026-12-30",
      name: "Rizal Day",
      holidayType: "REGULAR",
    },
    {
      id: "40000000-0000-4000-8000-000000000005",
      date: "2026-12-31",
      name: "Last Day of the Year",
      holidayType: "SPECIAL",
    },
  ];

  const cutoffs: CutoffPeriod[] = [
    {
      id: "50000000-0000-4000-8000-000000000001",
      year: 2026,
      month: 12,
      half: "FIRST_1_15",
      startDate: "2026-12-01",
      endDate: "2026-12-15",
      expectedWorkingDays: 13,
      status: "DRAFT",
      lockedById: null,
      lockedAt: null,
      createdAt: now,
    },
    {
      id: "50000000-0000-4000-8000-000000000002",
      year: 2026,
      month: 12,
      half: "SECOND_16_EOM",
      startDate: "2026-12-16",
      endDate: "2026-12-31",
      expectedWorkingDays: 13,
      status: "DRAFT",
      lockedById: null,
      lockedAt: null,
      createdAt: now,
    },
  ];

  return {
    users: [
      {
        id: adminId,
        email: "admin@homecartel.ph",
        name: "HC System Admin",
        passwordHash: hashPassword("Admin123!", "hc-admin-salt-01"),
        role: "ADMIN",
        active: true,
        createdAt: now,
      },
      {
        id: hrId,
        email: "hr@homecartel.ph",
        name: "HC HR Reviewer",
        passwordHash: hashPassword("HrReview123!", "hc-hr-salt-02"),
        role: "HR_REVIEWER",
        active: true,
        createdAt: now,
      },
    ],
    policy,
    shifts,
    employees: [],
    salaryRates: [],
    holidays,
    rateSets: [
      {
        id: "60000000-0000-4000-8000-000000000001",
        effectiveDate: "2026-01-01",
        label: "DOLE PH Standard 44-Code Matrix (2026)",
        details: DEFAULT_44_DAY_TYPE_RATES,
      },
    ],
    zoho: {
      id: 1,
      provider: "ZOHO_SHEET",
      dc: process.env.ZOHO_DC || "com",
      orgName: process.env.ZOHO_ORG_NAME || "homecartel",
      formLinkName: process.env.ZOHO_FORM_LINK_NAME || "AttendanceForm",
      reportLinkName: process.env.ZOHO_REPORT_LINK_NAME || "AttendanceForm_Report",
      sheetResourceId: process.env.ZOHO_SHEET_RESOURCE_ID || "",
      worksheetName: process.env.ZOHO_WORKSHEET_NAME || "Sheet1",
      clientId: process.env.ZOHO_CLIENT_ID || "",
      clientSecret: process.env.ZOHO_CLIENT_SECRET || "",
      refreshToken: "",
      accessToken: "",
      accessTokenExpiresAt: null,
      webhookSecret: "hc-zoho-webhook-secret-2026",
      matchKey: "FULL_NAME",
      fieldMapping: {
        employeeField: "Employee_ID",
        employeeLastNameField: "",
        punchTypeField: "Punch_Type",
        timestampField: "Added_Time",
        dateField: "Date",
        timeField: "Time",
        timeInField: "",
        timeOutField: "",
        siteModeField: "Work_Location",
        remarksField: "Remarks",
        inValues: ["IN", "TIME IN", "CLOCK IN", "CHECK IN"],
        outValues: ["OUT", "TIME OUT", "CLOCK OUT", "CHECK OUT"],
        siteValues: ["OUT SA SITE", "SITE", "FIELD", "EXTERNAL SITE", "OUTSIDE"],
      },
      lastSyncAt: null,
      lastSyncStatus: "NOT_SYNCED_YET",
      updatedAt: now,
    },
    syncRuns: [],
    rawPunches: [],
    cutoffs,
    dailyAttendance: [],
    auditLogs: [
      {
        id: crypto.randomUUID(),
        userId: adminId,
        userName: "HC System Admin",
        action: "SYSTEM_INITIALIZED",
        entityType: "SYSTEM",
        entityId: "1",
        details: { cleanProductionBootstrap: true },
        createdAt: now,
      },
    ],
  };
}
