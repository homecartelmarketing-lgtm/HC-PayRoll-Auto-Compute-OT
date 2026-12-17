---
title: HR Cutoff Workflow (1–15 & 16–31)
tags: [homecartel, hr-workflow, cutoff, overtime, exports]
updated: 2026-12-17
---

# HR Cutoff Operating Manual (1–15 & 16–31)

Back to [[00 - How It Works (Index)]] · Prev: [[02 - HC-Payroll Formula Reference]] · Next: [[04 - Deployment & Maintenance]]

Follow this 5-step checklist every semi-monthly payroll cutoff (**1st–15th** and **16th–End of Month**).

```mermaid
flowchart TD
    S1["1. Select or Create Cutoff\n(1–15 or 16–EoM)"] --> S2["2. Pull Latest Attendance\n(Sync Zoho Now or CSV Import)"]
    S2 --> S3["3. Clear Exceptions Queue\nMissing IN/OUT, OUT SA SITE, Paid VL/SL/OB"]
    S3 --> S4["4. Process OT Approval Queue\nApprove, Adjust Hours, or Reject"]
    S4 --> S5["5. Lock Cutoff & Export\nExcel (.xlsx) + Printable PDF DTRs"]
```

---

## Step 1 — Select or Create the Cutoff Period
1. Sign in at `/login` (`ADMIN` or `HR_REVIEWER`).
2. On the **Payroll Cutoff Summary** (`/`), click the active cutoff button (e.g., `2026-12-01 → 2026-12-15`), or click **New Cutoff** to create the next `1–15` or `16–EoM` period (automatically handles 28, 29, 30, or 31-day months).

## Step 2 — Sync Attendance from Zoho Forms
- Click **Sync Zoho Now** on the Dashboard (or wait for the 30-minute automatic sync).
- If using CSV fallback, upload the exported report in **Zoho Sync & CSV** (`/settings/zoho`).
- The system pairs separate `IN` and `OUT` submissions per Employee + Date and recalculates all open cutoffs.

## Step 3 — Clear the Exceptions & Leave Queue
Open **Exceptions & Leave Queue** (`/cutoffs/[id]/exceptions`):
- **Missing IN / Missing OUT:** Enter the verified Time In and Time Out, add an HR audit note, and click **Save Punch**. Daily hours, late/UT, and OT recalculate immediately.
- **Unexcused Absence:** Click **Paid VL**, **Paid SL**, **Official Business (OB)** (no salary deduction), or **Mark Unpaid Absent** (deducted per [[02 - HC-Payroll Formula Reference]]).
- **OUT SA SITE Flag:** Verify the employee's field assignment/remarks and click **Verify Site Punch**.

## Step 4 — Review & Approve Overtime (OT Queue)
Open **OT Approval Queue** (`/cutoffs/[id]/overtime`):
- Every employee whose Time Out exceeded shift end by `≥ otMinThresholdMinutes` (default 30 mins) appears here with their shift end, actual Time Out, day type (`1.25×`, Holiday, or Rest Day), and detected hours.
- Edit **Approved Hrs** if HR approves fewer hours than detected (e.g., detected `2.50h` → approved `2.00h`), add an optional note, and click **Approve** or **Reject**.
- Use **Approve All Pending** when all entries are pre-verified.

## Step 5 — Lock Cutoff & Export Deliverables
1. Return to the **Payroll Cutoff Summary** (`/`). Confirm **Open Exceptions = 0** and **Pending OT = 0**.
2. Click **Lock Cutoff** (prevents accidental edits or sync overwrites; only `ADMIN` can unlock).
3. Click **Export Excel (.xlsx)** to download a multi-tab workbook containing:
   - **`Payroll Summary`** — Master register with all cutoff totals (Days, Regular Hrs, Late/UT, Absences, Paid Leave, Site Days, Approved OT Hrs, Basic Pay, OT Pay, Holiday/ND, COLA, Total Payable).
   - **`HC-Payroll Import`** — Ready-to-import sheet matching `HC-Payroll`'s `Payroll_Attendance` schema (`employee_code`, `date_day`, `salary`, `salary_type`, `eemr`, `cola`, `mwe`, `day_type_code`, `absent`, `present`, `tardiness_minute`, `tardiness`, `undertime`).
   - **Per-Employee DTR Tabs** — Individual day-by-day logs for every active employee.
4. For individual employee sign-off or payslip verification, click **DTR / PDF** next to any employee on the register and click **Print / Save PDF**.
