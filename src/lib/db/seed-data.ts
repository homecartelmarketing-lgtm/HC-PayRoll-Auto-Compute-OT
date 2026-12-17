import crypto from "crypto";
import { hashPassword } from "@/lib/auth";
import { DEFAULT_44_DAY_TYPE_RATES, buildDailyAttendanceForCutoff } from "@/lib/payroll-engine";
import type {
  AppDatabaseState,
  CompanyPolicy,
  CutoffPeriod,
  Employee,
  EmployeeSalaryRate,
  Holiday,
  RawPunch,
  Shift,
} from "@/lib/types";

export function createInitialSeedState(): AppDatabaseState {
  const now = new Date().toISOString();

  const adminId = "00000000-0000-4000-8000-000000000001";
  const hrId = "00000000-0000-4000-8000-000000000002";

  const shiftDay85: Shift = {
    id: "10000000-0000-4000-8000-000000000001",
    code: "DAY-8-5-MF",
    name: "Office 8:00 AM – 5:00 PM (Mon–Fri)",
    startTime: "08:00",
    endTime: "17:00",
    breakMinutes: 60,
    workDays: [1, 2, 3, 4, 5],
    isOvernight: false,
  };

  const shiftDay96: Shift = {
    id: "10000000-0000-4000-8000-000000000002",
    code: "DAY-9-6-MS",
    name: "Showroom 9:00 AM – 6:00 PM (Mon–Sat)",
    startTime: "09:00",
    endTime: "18:00",
    breakMinutes: 60,
    workDays: [1, 2, 3, 4, 5, 6],
    isOvernight: false,
  };

  const shiftWh85: Shift = {
    id: "10000000-0000-4000-8000-000000000003",
    code: "WH-8-5-MS",
    name: "Warehouse & Site 8:00 AM – 5:00 PM (Mon–Sat)",
    startTime: "08:00",
    endTime: "17:00",
    breakMinutes: 60,
    workDays: [1, 2, 3, 4, 5, 6],
    isOvernight: false,
  };

  const shiftNight: Shift = {
    id: "10000000-0000-4000-8000-000000000004",
    code: "NIGHT-22-07",
    name: "Night Security/Ops 10:00 PM – 7:00 AM (Mon–Fri)",
    startTime: "22:00",
    endTime: "07:00",
    breakMinutes: 60,
    workDays: [1, 2, 3, 4, 5],
    isOvernight: true,
  };

  const shifts: Shift[] = [shiftDay85, shiftDay96, shiftWh85, shiftNight];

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

  const employees: Employee[] = [
    {
      id: "20000000-0000-4000-8000-000000000001",
      employeeCode: "HC-001",
      fullName: "Ramon Villanueva",
      alias: "Mon",
      email: "ramon.villanueva@homecartel.ph",
      department: "Installation & Site",
      position: "Lead Technician",
      shiftId: shiftWh85.id,
      active: true,
      hireDate: "2023-03-15",
      endDate: null,
    },
    {
      id: "20000000-0000-4000-8000-000000000002",
      employeeCode: "HC-002",
      fullName: "Clarissa Mendoza",
      alias: "Cla",
      email: "clarissa.mendoza@homecartel.ph",
      department: "Showroom Sales",
      position: "Senior Sales Consultant",
      shiftId: shiftDay96.id,
      active: true,
      hireDate: "2022-08-01",
      endDate: null,
    },
    {
      id: "20000000-0000-4000-8000-000000000003",
      employeeCode: "HC-003",
      fullName: "Jerome Bautista",
      alias: "Jek",
      email: "jerome.bautista@homecartel.ph",
      department: "Warehouse & Logistics",
      position: "Warehouse Crew",
      shiftId: shiftWh85.id,
      active: true,
      hireDate: "2024-01-10",
      endDate: null,
    },
    {
      id: "20000000-0000-4000-8000-000000000004",
      employeeCode: "HC-004",
      fullName: "Angela Reyes",
      alias: "Gela",
      email: "angela.reyes@homecartel.ph",
      department: "Accounting & Admin",
      position: "Payroll & Admin Officer",
      shiftId: shiftDay85.id,
      active: true,
      hireDate: "2021-11-01",
      endDate: null,
    },
    {
      id: "20000000-0000-4000-8000-000000000005",
      employeeCode: "HC-005",
      fullName: "Mark Anthony Cruz",
      alias: "Mac",
      email: "mark.cruz@homecartel.ph",
      department: "Installation & Site",
      position: "Field Installer",
      shiftId: shiftWh85.id,
      active: true,
      hireDate: "2024-06-01",
      endDate: null,
    },
  ];

  const salaryRates: EmployeeSalaryRate[] = [
    {
      id: "30000000-0000-4000-8000-000000000001",
      employeeId: employees[0].id,
      effectiveDate: "2026-01-01",
      salaryType: "D",
      eemr: 313,
      salary: 850,
      cola: 50,
      mwe: false,
    },
    {
      id: "30000000-0000-4000-8000-000000000002",
      employeeId: employees[1].id,
      effectiveDate: "2026-01-01",
      salaryType: "M",
      eemr: 313,
      salary: 26000,
      cola: 0,
      mwe: false,
    },
    {
      id: "30000000-0000-4000-8000-000000000003",
      employeeId: employees[2].id,
      effectiveDate: "2026-01-01",
      salaryType: "D",
      eemr: 313,
      salary: 645,
      cola: 30,
      mwe: true,
    },
    {
      id: "30000000-0000-4000-8000-000000000004",
      employeeId: employees[3].id,
      effectiveDate: "2026-01-01",
      salaryType: "M",
      eemr: 261,
      salary: 32000,
      cola: 0,
      mwe: false,
    },
    {
      id: "30000000-0000-4000-8000-000000000005",
      employeeId: employees[4].id,
      effectiveDate: "2026-01-01",
      salaryType: "D",
      eemr: 313,
      salary: 720,
      cola: 50,
      mwe: false,
    },
  ];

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

  const cutoff1: CutoffPeriod = {
    id: "50000000-0000-4000-8000-000000000001",
    year: 2026,
    month: 12,
    half: "FIRST_1_15",
    startDate: "2026-12-01",
    endDate: "2026-12-15",
    expectedWorkingDays: 13,
    status: "REVIEW",
    lockedById: null,
    lockedAt: null,
    createdAt: now,
  };

  const cutoff2: CutoffPeriod = {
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
  };

  // Seed realistic Zoho-style separate IN/OUT punches for Dec 1-15, 2026
  const rawPunches: RawPunch[] = [];
  let pSeq = 1;
  const addPunch = (
    emp: Employee,
    date: string,
    time: string,
    type: "IN" | "OUT",
    siteMode: "OFFICE" | "OUT_SA_SITE" = "OFFICE",
    remarks: string | null = null
  ) => {
    const id = `zoho-seed-${String(pSeq++).padStart(4, "0")}`;
    rawPunches.push({
      id: crypto.randomUUID(),
      externalId: id,
      employeeId: emp.id,
      rawEmployeeIdentifier: emp.employeeCode,
      punchDate: date,
      punchTime: time,
      punchTimestamp: `${date}T${time}:00+08:00`,
      punchType: type,
      siteMode,
      source: "SEED",
      status: "OK",
      flagReason: null,
      remarks,
      createdAt: now,
    });
  };

  // Dec 1-15, 2026 dates (Dec 6 & Dec 13 are Sundays)
  const decFirstHalf = [
    "2026-12-01",
    "2026-12-02",
    "2026-12-03",
    "2026-12-04",
    "2026-12-05",
    "2026-12-07",
    "2026-12-08", // Special Holiday
    "2026-12-09",
    "2026-12-10",
    "2026-12-11",
    "2026-12-12",
    "2026-12-14",
    "2026-12-15",
  ];

  for (const date of decFirstHalf) {
    const dow = new Date(`${date}T00:00:00Z`).getUTCDay();

    // HC-001 Ramon (Daily, Mon-Sat 8-5, works site + OT)
    if (date === "2026-12-03") {
      addPunch(employees[0], date, "08:02", "IN", "OUT_SA_SITE", "BGC Condo Chandelier Install");
      addPunch(employees[0], date, "19:30", "OUT", "OUT_SA_SITE", "Finished site testing");
    } else if (date === "2026-12-08") {
      // Worked Special Holiday + 2h OT
      addPunch(employees[0], date, "08:00", "IN", "OFFICE");
      addPunch(employees[0], date, "19:00", "OUT", "OFFICE");
    } else if (date === "2026-12-11") {
      // Missing Time Out -> Exception Queue item
      addPunch(employees[0], date, "07:55", "IN", "OUT_SA_SITE", "Alabang delivery");
    } else {
      addPunch(employees[0], date, "07:58", "IN", "OFFICE");
      addPunch(employees[0], date, date === "2026-12-14" ? "19:00" : "17:05", "OUT", "OFFICE");
    }

    // HC-002 Clarissa (Monthly 26k EEMR 313, Mon-Sat 9-6)
    if (date === "2026-12-04") {
      // Late 20 mins
      addPunch(employees[1], date, "09:20", "IN", "OFFICE");
      addPunch(employees[1], date, "18:05", "OUT", "OFFICE");
    } else if (date === "2026-12-10") {
      // Unexcused absence -> HR can tag Paid VL or Unpaid
    } else if (date === "2026-12-12") {
      // Saturday showroom OT
      addPunch(employees[1], date, "08:55", "IN", "OFFICE");
      addPunch(employees[1], date, "20:00", "OUT", "OFFICE");
    } else {
      addPunch(employees[1], date, "08:57", "IN", "OFFICE");
      addPunch(employees[1], date, "18:02", "OUT", "OFFICE");
    }

    // HC-003 Jerome (Daily MWE, Mon-Sat 8-5)
    if (date === "2026-12-05") {
      addPunch(employees[2], date, "08:00", "IN", "OFFICE");
      addPunch(employees[2], date, "19:00", "OUT", "OFFICE");
    } else if (date === "2026-12-09") {
      // Undertime 1h
      addPunch(employees[2], date, "08:00", "IN", "OFFICE");
      addPunch(employees[2], date, "16:00", "OUT", "OFFICE");
    } else {
      addPunch(employees[2], date, "08:04", "IN", "OFFICE");
      addPunch(employees[2], date, "17:00", "OUT", "OFFICE");
    }

    // HC-004 Angela (Monthly 32k EEMR 261, Mon-Fri 8-5)
    if (dow !== 6) {
      addPunch(employees[3], date, "07:55", "IN", "OFFICE");
      addPunch(employees[3], date, date === "2026-12-15" ? "19:30" : "17:05", "OUT", "OFFICE");
    }

    // HC-005 Mark (Daily, Mon-Sat 8-5, frequent OUT SA SITE)
    if (date === "2026-12-02" || date === "2026-12-07") {
      addPunch(employees[4], date, "08:05", "IN", "OUT_SA_SITE", "Makati showroom fixture install");
      addPunch(employees[4], date, "18:30", "OUT", "OUT_SA_SITE");
    } else {
      addPunch(employees[4], date, "08:00", "IN", "OFFICE");
      addPunch(employees[4], date, "17:00", "OUT", "OFFICE");
    }
  }

  // Also seed Dec 16-17 punches for cutoff 2
  for (const date of ["2026-12-16", "2026-12-17"]) {
    for (const emp of employees) {
      const shift = shifts.find((s) => s.id === emp.shiftId)!;
      addPunch(emp, date, shift.startTime, "IN", "OFFICE");
      if (date === "2026-12-16") {
        addPunch(emp, date, emp.employeeCode === "HC-001" ? "19:00" : shift.endTime, "OUT", "OFFICE");
      }
    }
  }

  const daily1 = buildDailyAttendanceForCutoff({
    cutoff: cutoff1,
    employees,
    shifts,
    holidays,
    rawPunches,
    policy,
    existingRecords: [],
  });

  // Pre-approve one OT entry so the dashboard shows both Approved OT payout and Pending OT queue
  for (const rec of daily1) {
    if (rec.employeeId === employees[0].id && rec.date === "2026-12-03" && rec.detectedOtHours > 0) {
      rec.otStatus = "APPROVED";
      rec.approvedOtHours = rec.detectedOtHours;
      rec.otNote = "Approved site installation overtime";
    }
    if (rec.employeeId === employees[2].id && rec.date === "2026-12-05" && rec.detectedOtHours > 0) {
      rec.otStatus = "APPROVED";
      rec.approvedOtHours = rec.detectedOtHours;
      rec.otNote = "Approved container unloading OT";
    }
  }

  const daily2 = buildDailyAttendanceForCutoff({
    cutoff: cutoff2,
    employees,
    shifts,
    holidays,
    rawPunches,
    policy,
    existingRecords: [],
  });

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
        name: "Angela Reyes (HR)",
        passwordHash: hashPassword("HrReview123!", "hc-hr-salt-02"),
        role: "HR_REVIEWER",
        active: true,
        createdAt: now,
      },
    ],
    policy,
    shifts,
    employees,
    salaryRates,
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
      dc: process.env.ZOHO_DC || "com",
      orgName: process.env.ZOHO_ORG_NAME || "homecartel",
      formLinkName: process.env.ZOHO_FORM_LINK_NAME || "AttendanceForm",
      reportLinkName: process.env.ZOHO_REPORT_LINK_NAME || "AttendanceForm_Report",
      clientId: process.env.ZOHO_CLIENT_ID || "",
      clientSecret: process.env.ZOHO_CLIENT_SECRET || "",
      refreshToken: "",
      accessToken: "",
      accessTokenExpiresAt: null,
      webhookSecret: "hc-zoho-webhook-secret-2026",
      matchKey: "EMPLOYEE_CODE",
      fieldMapping: {
        employeeField: "Employee_ID",
        punchTypeField: "Punch_Type",
        timestampField: "Added_Time",
        dateField: "Date",
        timeField: "Time",
        siteModeField: "Work_Location",
        remarksField: "Remarks",
        inValues: ["IN", "TIME IN", "CLOCK IN", "CHECK IN"],
        outValues: ["OUT", "TIME OUT", "CLOCK OUT", "CHECK OUT"],
        siteValues: ["OUT SA SITE", "SITE", "FIELD", "EXTERNAL SITE", "OUTSIDE"],
      },
      lastSyncAt: now,
      lastSyncStatus: "SEEDED_LOCAL_SAMPLE",
      updatedAt: now,
    },
    syncRuns: [
      {
        id: crypto.randomUUID(),
        source: "SEED",
        startedAt: now,
        finishedAt: now,
        recordsFetched: rawPunches.length,
        recordsInserted: rawPunches.length,
        recordsSkipped: 0,
        status: "SUCCESS",
        errorLog: null,
      },
    ],
    rawPunches,
    cutoffs: [cutoff1, cutoff2],
    dailyAttendance: [...daily1, ...daily2],
    auditLogs: [
      {
        id: crypto.randomUUID(),
        userId: adminId,
        userName: "HC System Admin",
        action: "SEED_INITIALIZED",
        entityType: "SYSTEM",
        entityId: "1",
        details: { employees: employees.length, punches: rawPunches.length },
        createdAt: now,
      },
    ],
  };
}
