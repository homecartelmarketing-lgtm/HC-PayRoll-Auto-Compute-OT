# HomeCartel Attendance & OT Payroll Automation — Implementation Plan

## 1. Goal & Scope
Build a standalone, cloud-hosted web application (**Next.js + Postgres/Supabase**) that connects to HomeCartel's Zoho Forms report (`https://forms.zoho.com/homecartel/report/AttendanceForm_Report/records/web`), pairs separate `IN` / `OUT` attendance submissions per employee per day, runs the exact calculation formulas from `hcsystems2/HC-Payroll`, manages HR approvals and exceptions for **1–15** and **16–EoM** cutoffs, and exports cutoff payroll registers (`.xlsx`) and individual DTR/OT breakdowns (printable/PDF).

Once the application is built and verified, generate an **Obsidian "How It Works" documentation vault** at `C:\Users\User\Desktop\Payroll Automation\docs\` (matching the project-local `docs/` Obsidian vault convention used across the other automation projects).

---

## 2. Tech Stack & Architecture
- **Framework:** Next.js (App Router, TypeScript) + Tailwind CSS + shadcn/ui components
- **Database & ORM:** PostgreSQL (Supabase-ready) with Prisma ORM (local Postgres or Supabase `DATABASE_URL`)
- **Authentication & RBAC:** Email/password session auth with `ADMIN` and `HR_REVIEWER` roles
- **Zoho Integration:** Zoho Forms OAuth 2.0 (`accounts.zoho.com` + `forms.zoho.com` US DC) + scheduled sync endpoint (Vercel Cron / webhook trigger) + CSV upload & Webhook ingestion fallbacks
- **Exports:** `exceljs` for multi-tab `.xlsx` Payroll Summary & HC-Payroll-compatible sheets; React print-styled / PDF-ready individual DTR & OT breakdown view
- **Testing:** `vitest` unit test suite covering the full `HC-Payroll` formula engine and punch-pairing edge cases

---

## 3. Database Schema (PostgreSQL / Prisma)
1. **Auth & Policy**
   - `users` (`id`, `email`, `name`, `passwordHash`, `role`: `ADMIN | HR_REVIEWER`, `active`)
   - `company_policy` (`id`, `companyName`, `standardWorkHours` default `8`, `lateGraceMinutes` default `10`, `otMinThresholdMinutes` default `30`, `monthlyRateMinimumDays`, `dailyOtEnabled`, `dailyNdEnabled`, `dailyNdotEnabled`, `monthOtEnabled`, `monthNdEnabled`, `monthNdotEnabled`, `specialHolidayPolicy`, `defaultFirstHalfDays`, `defaultSecondHalfDays`, `ndStartTime` default `22:00`, `ndEndTime` default `06:00`)
2. **Employees, Shifts & Rates**
   - `shifts` (`id`, `code`, `name`, `startTime`, `endTime`, `breakMinutes` default `60`, `workDays` JSON e.g. `[1,2,3,4,5]` or `[1,2,3,4,5,6]`, `isOvernight`)
   - `employees` (`id`, `employeeCode`, `fullName`, `alias`, `email`, `department`, `position`, `shiftId`, `active`, `hireDate`, `endDate`)
   - `employee_salary_rates` (effective-dated history matching `Employee_Salary_Rate`: `id`, `employeeId`, `effectiveDate`, `salaryType`: `D | M`, `eemr` in `365|360|313|312|310|261|258`, `salary`, `cola`, `mwe`: `boolean`)
   - `employee_schedule_overrides` (`employeeId`, `date`, `shiftId`, `isRestDay`)
3. **Holidays & 44-Code Day-Type Rate Matrix**
   - `holidays` (`id`, `date`, `name`, `holidayType`: `SPECIAL | REGULAR | DOUBLE | REGULAR_SPECIAL`)
   - `day_type_rate_sets` (`id`, `effectiveDate`, `label`)
   - `day_type_rate_details` (`rateSetId`, `dayTypeCode` `1..44`, `label`, `category`: `O|OT|ND|NDOT`, `rateValue` decimal)
4. **Zoho Forms Sync & Raw Punches**
   - `zoho_integrations` (`id`, `clientId`, `clientSecretEncrypted`, `refreshTokenEncrypted`, `accessTokenEncrypted`, `accessTokenExpiresAt`, `formLinkName`, `reportLinkName`, `webhookSecret`, `lastSyncAt`, `lastSyncStatus`)
   - `zoho_field_mappings` (`integrationId`, `matchKey`: `EMPLOYEE_CODE | EMAIL | FULL_NAME`, `employeeField`, `punchTypeField`, `timestampField`, `dateField`, `timeField`, `siteModeField`, `remarksField`, `inValues`, `outValues`, `siteValues`)
   - `sync_runs` (`id`, `source`: `ZOHO_API | CSV | WEBHOOK`, `startedAt`, `finishedAt`, `recordsFetched`, `recordsInserted`, `recordsSkipped`, `status`, `errorLog`)
   - `raw_punches` (`id`, `externalId`, `employeeId`, `rawEmployeeIdentifier`, `punchDate`, `punchTime`, `punchTimestamp`, `punchType`: `IN | OUT`, `siteMode`: `OFFICE | OUT_SA_SITE`, `source`, `status`: `OK | FLAGGED | DUPLICATE | REJECTED`, `flagReason`, `rawPayload` JSON)
5. **Cutoffs, Daily Attendance, OT Approvals & Audit**
   - `cutoff_periods` (`id`, `year`, `month`, `half`: `FIRST_1_15 | SECOND_16_EOM`, `startDate`, `endDate`, `expectedWorkingDays`, `status`: `DRAFT | REVIEW | LOCKED`, `lockedById`, `lockedAt`)
   - `daily_attendance` (`id`, `cutoffId`, `employeeId`, `date`, `shiftId`, `timeIn`, `timeOut`, `siteMode`, `dayCategory`, `presentHours`, `absentHours`, `tardinessMinutes`, `tardinessHours`, `undertimeMinutes`, `undertimeHours`, `detectedOtHours`, `approvedOtHours`, `otStatus`: `NONE | PENDING | APPROVED | ADJUSTED | REJECTED`, `ndHours`, `ndotHours`, `leaveStatus`: `NONE | PAID_VL | PAID_SL | PAID_OB | UNPAID_ABSENT`, `exceptionType`: `NONE | MISSING_IN | MISSING_OUT | DUPLICATE_PUNCH | UNMATCHED_EMPLOYEE | SITE_FLAG | UNEXCUSED_ABSENCE`, `exceptionResolved`, `resolutionNote`)
   - `cutoff_payroll_lines` (immutable snapshot on cutoff compute/lock: `cutoffId`, `employeeId`, `dayTypeCode`, `hours`, `absentHours`, `tardinessHours`, `undertimeHours`, `dailyRateUsed`, `rateMultiplier`, `taxableAmount`, `mweAmount`, `colaAmount`, `mweColaAmount`)
   - `audit_logs` (`id`, `userId`, `action`, `entityType`, `entityId`, `beforeJson`, `afterJson`, `createdAt`)

---

## 4. Exact `HC-Payroll` Calculation Engine Specification
Implemented as a pure, deterministic TypeScript package (`src/lib/payroll-engine/`) mirroring `hcsystems2/HC-Payroll`:

### 4.1 Punch Pairing & Daily Hours
- Pair separate `IN` and `OUT` rows per `employeeId + date` (with overnight shift handling for shifts where `endTime <= startTime`).
- Flag exceptions automatically:
  - Missing `IN` or missing `OUT` → `MISSING_IN` / `MISSING_OUT`
  - Repeated same-type punch on same shift → `DUPLICATE_PUNCH`
  - Unrecognized employee name/ID/email → `UNMATCHED_EMPLOYEE`
  - `OUT SA SITE` punch → tagged and optionally flagged for HR review
  - Scheduled workday with zero punches → `UNEXCUSED_ABSENCE` (HR can tag as Paid Leave `VL`/`SL`/`OB` or Unpaid Absence)
- **Tardiness & Undertime:**
  - If `timeIn - shiftStart > lateGraceMinutes`: `tardinessMinutes = timeIn - shiftStart` (exact minutes).
  - If `timeOut < shiftEnd`: `undertimeMinutes = shiftEnd - timeOut` (exact minutes).
  - Deduct unpaid break (`breakMinutes`, default 60m) when shift spans break window.
  - Enforce `HC-Payroll` invariant: `absentHours + presentHours + tardinessHours + undertimeHours <= standardWorkHours` (8h).
- **OT & Night Differential Detection:**
  - `detectedOtMinutes = max(0, timeOut - shiftEnd)`. If `>= otMinThresholdMinutes`, creates a `PENDING` OT item for HR approval/adjustment; approved/adjusted hours feed payroll computation.
  - Night Differential (`22:00–06:00` overlap) split into regular `ND` hours and `NDOT` hours.

### 4.2 Exact Pay Formulas (from `frmTSPayslip.cs` & `frmTSDTRDownload.cs`)
- **Monthly → Daily Rate (`EEMR`):**
  - `dailyRate = round((monthlySalary * 12) / eemr, 2)` (EEMR in `365, 360, 313, 312, 310, 261, 258`).
- **Daily-Rate (`D`) Employees — All Day Types (`1..44`):**
  - `amount = dailyRate * (hours / 8) * dayTypeRate`
- **Monthly-Rate (`M`) Employees — Ordinary Day (`dayTypeCode = 1`):**
  - If `(presentHours / 8) < monthlyRateMinimumDays`:
    - `basicPay = dailyRate * (presentHours / 8) * rate_1`
  - Else:
    - If `(absentHours / 8) < expectedHalfWorkingDays`:
      - `basicPay = (monthlySalary / 2) - (dailyRate * (absentHours / 8) * rate_1)`
    - Else: `basicPay = 0`
- **Monthly-Rate (`M`) Employees — Non-Ordinary Day Types (`dayTypeCode != 1`):**
  - `amount = dailyRate * (hours / 8) * dayTypeRate`
- **Paid Leave (`VL`/`SL`/`OB`):**
  - `leavePay = dailyRate * (leaveHours / 8)`
- **COLA (`PAE`):**
  - Paid per present workday (`presentHours > 0`), with `1×`, `2×`, or `3×` holiday scaling matching `frmTSPayslip.cs` (`day_type_code` groups).
- **MWE Separation:**
  - Routes computed amounts to `mweAmount` / `mweColaAmount` when `mwe = true`, else `taxableAmount` / `colaAmount`.
- **Holiday Eligibility (`CheckPassHoliday`):**
  - Regular/Double Holiday pay checks employee status on adjacent workdays (present or scheduled rest day) before/after the holiday.
- **44-Code Day-Type Rate Matrix (`frmRFDayTypeRate.cs`):**
  - Codes `1–8` (`O`), `9–16` (`OT`), `17–24` (`ND`), `25–32` (`NDOT`) across Ordinary, Rest Day, Special Holiday, Regular Holiday, SH-RD, RH-RD, Double Holiday, DH-RD; codes `33–40` for Regular+Special Holiday & Rest Day; codes `41–44` for Monthly Rate Rest Day (`O, OT, ND, NDOT`). Seeded with standard DOLE PH multipliers and editable per effective date.

---

## 5. Zoho Forms Integration (`AttendanceForm_Report`)
- **OAuth 2.0 Setup:** Settings page stores Zoho Client ID, Client Secret, and Redirect URI (`/api/zoho/callback`), exchanges auth code for refresh/access tokens, and auto-refreshes tokens on sync.
- **Sync Pipeline (`/api/zoho/sync` + `/api/cron/sync`):**
  - Fetches records from Zoho Forms API by date range, maps columns using `zoho_field_mappings`, deduplicates by Zoho record ID (or composite `employee + timestamp + type`), writes to `raw_punches`, and recomputes open (`DRAFT`/`REVIEW`) cutoffs.
- **Fallbacks:**
  - **CSV Upload (`/api/import/csv`):** Drag-and-drop Zoho Forms CSV/XLSX export with live column preview and saved mapper reuse.
  - **Webhook (`/api/webhooks/zoho`):** Secret-protected POST endpoint for real-time Zoho Forms webhook delivery.

---

## 6. UI Screens & Deliverables
1. **Login & Role Guard** — Admin & HR Reviewer sessions.
2. **Cutoff Dashboard (`/cutoffs/[id]`)** — Switch between `1–15` and `16–EoM` cutoffs; KPI cards (Total Employees, Open Exceptions, Pending OT Hours, Total OT Payout, Total Attendance-Adjusted Pay); employee summary table; Sync Now button; Lock Cutoff workflow (blocked until critical exceptions/pending OT are resolved or acknowledged).
3. **OT Approval Queue (`/cutoffs/[id]/overtime`)** — Lists auto-detected OT entries with shift end, actual Time Out, detected hours, editable approved hours, one-click Approve / Adjust / Reject, and audit trail.
4. **Exceptions Queue (`/cutoffs/[id]/exceptions`)** — Filterable queue for Missing `IN`/`OUT`, Duplicate Punches, Unmatched Employees, `OUT SA SITE` entries, and Absences (inline punch correction + Paid Leave `VL/SL/OB` vs. Unpaid Absence tagging).
5. **Employee & Shift Masterlist (`/employees`, `/shifts`)** — CRUD for employees, shift assignments, effective-dated salary/EEMR/COLA/MWE history, and CSV bulk employee import.
6. **Rates & Holiday Calendar (`/settings/rates`, `/settings/holidays`)** — Editable 44-code Day-Type Rate matrix (with effective dates), PH holiday calendar, and company policy settings (grace period, OT threshold, minimum days, working days per cutoff half).
7. **Zoho Sync & Import (`/settings/zoho`)** — Zoho OAuth connect button, Field Mapper UI, sync history log, webhook URL generator, and CSV fallback uploader.
8. **Exports:**
   - **Excel (`.xlsx`) Cutoff Register:** Master summary tab (1–15 or 16–EoM totals for days worked, hours, absences, late/UT, approved OT hours, OT pay, basic pay, leave pay, COLA, total payable) + per-employee DTR detail tabs + HC-Payroll-compatible export tab.
   - **Printable / PDF Individual DTR & OT Breakdown (`/cutoffs/[id]/dtr/[employeeId]`)**: Clean print/PDF layout per employee with daily IN/OUT, site mode, late/UT, approved OT, day type, and itemized pay summary.

---

## 7. Execution Phases
- **Phase 1 — Scaffold & Database:** Initialize Next.js + TypeScript + Tailwind + Prisma schema, Postgres config, seed script (default company policy, shifts, 44-code DOLE rate matrix, PH holidays, realistic sample HomeCartel employees & punches).
- **Phase 2 — `HC-Payroll` Formula Engine & Unit Tests:** Build `src/lib/payroll-engine/` (punch pairing, schedule evaluation, 44-code day-type resolver, Monthly/Daily/EEMR/OT/ND/Leave/COLA calculators) and write comprehensive Vitest unit tests verifying every formula against `hcsystems2/HC-Payroll`.
- **Phase 3 — Zoho OAuth, Field Mapper, CSV & Webhook APIs:** Implement OAuth routes, Zoho Forms API fetcher, CSV parser, webhook receiver, sync logs, and cutoff recompute service.
- **Phase 4 — Core HR UI:** Build Auth, Cutoff Dashboard, OT Approval Queue, Exceptions Queue, Employee/Shift Masterlist, 44-Code Rates & Holiday Calendar, and Zoho Integration Settings.
- **Phase 5 — Exports:** Implement ExcelJS multi-tab `.xlsx` workbook generator and Printable/PDF Individual DTR & OT Breakdown view.
- **Phase 6 — Verification:** Run full Vitest suite, TypeScript typecheck, Next.js production build, and live UI smoke test on seeded 1–15 and 16–31 cutoffs.
- **Phase 7 — Post-Build Obsidian "How It Works" Vault:** Create an interlinked Obsidian documentation vault at `C:\Users\User\Desktop\Payroll Automation\docs\` containing:
  - `00 - How It Works (Index).md` (overview, Mermaid end-to-end architecture & dataflow diagram, quickstart)
  - `01 - Zoho Forms Integration & Sync.md` (OAuth setup, Field Mapper, scheduled sync, CSV & Webhook fallback)
  - `02 - HC-Payroll Formula Reference.md` (exact EEMR, Daily/Monthly minimum-day rule, 44-code Day-Type matrix, OT/ND/Holiday/Leave/COLA equations with worked peso examples)
  - `03 - HR Cutoff Workflow (1-15 & 16-31).md` (step-by-step guide: Sync → Exceptions Queue → OT Approval → Lock Cutoff → Excel & PDF Exports)
  - `04 - Deployment & Maintenance.md` (Supabase/Postgres + Vercel/Railway env vars, cron setup, troubleshooting)
