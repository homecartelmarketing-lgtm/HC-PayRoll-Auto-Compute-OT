import ExcelJS from "exceljs";
import type {
  CutoffPeriod,
  DailyAttendance,
  Employee,
  EmployeeCutoffSummary,
  EmployeeSalaryRate,
} from "@/lib/types";
import { getEffectiveSalaryRate, resolveDayTypeCode } from "@/lib/payroll-engine";

export async function generateCutoffExcelBuffer(params: {
  cutoff: CutoffPeriod;
  summaries: EmployeeCutoffSummary[];
  dailyAttendance: DailyAttendance[];
  employees: Employee[];
  salaryRates: EmployeeSalaryRate[];
}): Promise<Buffer> {
  const { cutoff, summaries, dailyAttendance, employees, salaryRates } = params;
  const wb = new ExcelJS.Workbook();
  wb.creator = "HomeCartel Payroll Automation";
  wb.created = new Date();

  const halfLabel = cutoff.half === "FIRST_1_15" ? "1st–15th" : "16th–EoM";
  const periodTitle = `HomeCartel Payroll Cutoff Summary — ${cutoff.startDate} to ${cutoff.endDate} (${halfLabel})`;

  // =========================================================================
  // SHEET 1: Payroll Summary
  // =========================================================================
  const wsSummary = wb.addWorksheet("Payroll Summary", {
    views: [{ state: "frozen", ySplit: 4 }],
  });

  wsSummary.mergeCells("A1:S1");
  wsSummary.getCell("A1").value = periodTitle;
  wsSummary.getCell("A1").font = { name: "Calibri", size: 14, bold: true, color: { argb: "FF0F172A" } };
  wsSummary.getCell("A2").value = `Status: ${cutoff.status} | Expected Working Days: ${cutoff.expectedWorkingDays} | Generated: ${new Date().toLocaleString("en-PH", { timeZone: "Asia/Manila" })}`;
  wsSummary.getCell("A2").font = { name: "Calibri", size: 10, italic: true, color: { argb: "FF475569" } };

  const headers = [
    "Emp Code",
    "Employee Name",
    "Department",
    "Rate Type",
    "EEMR",
    "Daily Rate (₱)",
    "Days Worked",
    "Regular Hrs",
    "Absent Days",
    "Paid Leave Days",
    "Late (mins)",
    "Undertime (mins)",
    "Site Days",
    "Approved OT Hrs",
    "Basic Pay (₱)",
    "OT Pay (₱)",
    "ND & Holiday (₱)",
    "Leave + COLA (₱)",
    "Total Payable (₱)",
  ];

  const headerRow = wsSummary.getRow(4);
  headerRow.values = headers;
  headerRow.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FFFFFFFF" } };
  headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
  headerRow.alignment = { vertical: "middle", horizontal: "center", wrapText: true };
  headerRow.height = 28;

  let totalBasic = 0;
  let totalOt = 0;
  let totalPrem = 0;
  let totalLeaveCola = 0;
  let totalGrand = 0;
  let totalOtHrs = 0;

  summaries.forEach((s) => {
    const leaveCola = Math.round((s.paidLeavePay + s.colaPay) * 100) / 100;
    totalBasic += s.basicPay;
    totalOt += s.otPay;
    totalPrem += s.ndAndHolidayPremiumPay;
    totalLeaveCola += leaveCola;
    totalGrand += s.totalPayable;
    totalOtHrs += s.approvedOtHours;

    const r = wsSummary.addRow([
      s.employeeCode,
      s.fullName,
      s.department,
      s.salaryType === "M" ? "Monthly" : "Daily",
      s.eemr,
      s.dailyRate,
      s.daysWorked,
      s.regularHours,
      s.absentDays,
      s.paidLeaveDays,
      s.tardinessMinutes,
      s.undertimeMinutes,
      s.siteDaysCount,
      s.approvedOtHours,
      s.basicPay,
      s.otPay,
      s.ndAndHolidayPremiumPay,
      leaveCola,
      s.totalPayable,
    ]);
    [6, 15, 16, 17, 18, 19].forEach((colIdx) => {
      r.getCell(colIdx).numFmt = "#,##0.00";
    });
    [8, 9, 10, 14].forEach((colIdx) => {
      r.getCell(colIdx).numFmt = "0.00";
    });
  });

  const totalRow = wsSummary.addRow([
    "TOTAL",
    `${summaries.length} Employees`,
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    "",
    Math.round(totalOtHrs * 100) / 100,
    Math.round(totalBasic * 100) / 100,
    Math.round(totalOt * 100) / 100,
    Math.round(totalPrem * 100) / 100,
    Math.round(totalLeaveCola * 100) / 100,
    Math.round(totalGrand * 100) / 100,
  ]);
  totalRow.font = { name: "Calibri", size: 11, bold: true };
  totalRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
  [15, 16, 17, 18, 19].forEach((colIdx) => {
    totalRow.getCell(colIdx).numFmt = "#,##0.00";
  });

  wsSummary.columns.forEach((col, i) => {
    col.width = i === 1 ? 26 : i === 2 ? 22 : i >= 14 ? 16 : 13;
  });

  // =========================================================================
  // SHEET 2: HC-Payroll Compatible Export (mirrors Payroll_Attendance table)
  // =========================================================================
  const wsHc = wb.addWorksheet("HC-Payroll Import", {
    views: [{ state: "frozen", ySplit: 1 }],
  });
  wsHc.addRow([
    "employee_code",
    "employee_name",
    "date_day",
    "salary",
    "salary_type",
    "eemr",
    "cola",
    "mwe",
    "day_type_code",
    "absent",
    "present",
    "tardiness_minute",
    "tardiness",
    "undertime",
  ]);
  wsHc.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  wsHc.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F766E" } };

  const empMap = new Map(employees.map((e) => [e.id, e]));
  const cutoffDaily = dailyAttendance
    .filter((d) => d.cutoffId === cutoff.id)
    .sort((a, b) => a.employeeId.localeCompare(b.employeeId) || a.date.localeCompare(b.date));

  for (const d of cutoffDaily) {
    const emp = empMap.get(d.employeeId);
    if (!emp) continue;
    const rate = getEffectiveSalaryRate(salaryRates, emp.id, d.date);
    if (!rate) continue;

    // Ordinary / Base row
    const baseCode = resolveDayTypeCode({
      holidayType: d.holidayType,
      isRestDay: d.isRestDay,
      category: "O",
      salaryType: rate.salaryType,
    });
    if (d.presentHours > 0 || d.absentHours > 0) {
      wsHc.addRow([
        emp.employeeCode,
        emp.fullName,
        d.date,
        rate.salary,
        rate.salaryType,
        rate.eemr,
        rate.cola,
        rate.mwe ? "Y" : "N",
        baseCode,
        d.absentHours,
        d.presentHours,
        d.tardinessMinutes,
        d.tardinessHours,
        d.undertimeHours,
      ]);
    }
    // Approved OT row
    if ((d.otStatus === "APPROVED" || d.otStatus === "ADJUSTED") && d.approvedOtHours > 0) {
      const otCode = resolveDayTypeCode({
        holidayType: d.holidayType,
        isRestDay: d.isRestDay,
        category: "OT",
        salaryType: rate.salaryType,
      });
      wsHc.addRow([
        emp.employeeCode,
        emp.fullName,
        d.date,
        rate.salary,
        rate.salaryType,
        rate.eemr,
        rate.cola,
        rate.mwe ? "Y" : "N",
        otCode,
        0,
        d.approvedOtHours,
        0,
        0,
        0,
      ]);
    }
  }
  wsHc.columns.forEach((col, i) => {
    col.width = i === 1 ? 24 : 15;
  });

  // =========================================================================
  // SHEETS 3+: Per-Employee DTR Detail Tabs
  // =========================================================================
  for (const s of summaries) {
    const safeTab = `${s.employeeCode} ${s.fullName}`.replace(/[\\/?*[\]:]/g, "").slice(0, 31);
    const ws = wb.addWorksheet(safeTab, { views: [{ state: "frozen", ySplit: 4 }] });

    ws.getCell("A1").value = `${s.employeeCode} — ${s.fullName} (${s.department} / ${s.position})`;
    ws.getCell("A1").font = { bold: true, size: 12 };
    ws.getCell("A2").value = `Cutoff: ${cutoff.startDate} to ${cutoff.endDate} | Rate: ${s.salaryType === "M" ? `₱${s.salary.toLocaleString()}/mo (EEMR ${s.eemr})` : `₱${s.salary}/day`} | Daily: ₱${s.dailyRate.toFixed(2)} | Total Payable: ₱${s.totalPayable.toFixed(2)}`;
    ws.getCell("A2").font = { italic: true, size: 10, color: { argb: "FF475569" } };

    const hdr = ws.getRow(4);
    hdr.values = [
      "Date",
      "Time In",
      "Time Out",
      "Location",
      "Day Status",
      "Present Hrs",
      "Absent Hrs",
      "Late (m)",
      "UT (m)",
      "Detected OT",
      "Approved OT",
      "OT Status",
      "Leave",
      "Exception",
    ];
    hdr.font = { bold: true, color: { argb: "FFFFFFFF" } };
    hdr.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF334155" } };

    const empDays = cutoffDaily.filter((d) => d.employeeId === s.employeeId);
    for (const d of empDays) {
      const dayLabel = d.holidayType
        ? `${d.holidayType} HOLIDAY${d.isRestDay ? " + RD" : ""}`
        : d.isRestDay
        ? "REST DAY"
        : "ORDINARY";
      ws.addRow([
        d.date,
        d.timeIn ?? "—",
        d.timeOut ?? "—",
        d.siteMode === "OUT_SA_SITE" ? "OUT SA SITE" : "OFFICE",
        dayLabel,
        d.presentHours,
        d.absentHours,
        d.tardinessMinutes,
        d.undertimeMinutes,
        d.detectedOtHours,
        d.approvedOtHours,
        d.otStatus,
        d.leaveStatus,
        d.exceptionType === "NONE" ? "OK" : `${d.exceptionType}${d.exceptionResolved ? " (Resolved)" : ""}`,
      ]);
    }
    ws.columns.forEach((col, i) => {
      col.width = i === 4 || i === 13 ? 22 : 13;
    });
  }

  const arrayBuffer = await wb.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}
