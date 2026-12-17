---
title: HomeCartel Payroll Automation — How It Works
tags: [homecartel, payroll, zoho-forms, hc-payroll, index]
updated: 2026-12-17
---

# HomeCartel Attendance & OT Payroll Automation — How It Works

> [!abstract] System Summary
> This application automatically ingests employee Time In / Time Out records from HomeCartel's Zoho Forms report (`forms.zoho.com/homecartel/report/AttendanceForm_Report/records/web`), pairs separate punches per employee per day, applies the **exact calculation formulas from `hcsystems2/HC-Payroll`**, routes Overtime and Exceptions to HR for review, and exports semi-monthly **1–15** and **16–EoM** payroll registers (`.xlsx`) and printable individual DTR statements (PDF).

---

## Documentation Map (Obsidian Vault)
- [[05 - New User Tutorial (Beginner Guide)]] — **Start here if you are a new HR/Payroll user!** Plain-language step-by-step tutorial + FAQ
- [[01 - Zoho Forms Integration & Sync]] — OAuth 2.0 setup, Field Mapper, 30-min scheduled sync, CSV & Webhook fallbacks
- [[02 - HC-Payroll Formula Reference]] — Exact EEMR, Daily/Monthly minimum-day rule, 44-code Day-Type matrix, OT/ND/Holiday/Leave/COLA math with worked ₱ examples
- [[03 - HR Cutoff Workflow (1-15 & 16-31)]] — Step-by-step HR operating manual: Sync → Exceptions → OT Approval → Lock Cutoff → Excel & PDF Exports
- [[04 - Deployment & Maintenance]] — Running locally vs. Supabase PostgreSQL + Vercel deployment, environment variables, and troubleshooting

---

## End-to-End Architecture

```mermaid
flowchart LR
    Z["Zoho Forms\nAttendanceForm_Report"] -->|"OAuth API (Primary)\nCron every 30m / Sync Now"| ING["Ingestion & Normalizer\nsrc/lib/zoho.ts"]
    CSV["Zoho CSV Export\n(Fallback)"] --> ING
    WH["Zoho Webhook\n/api/webhooks/zoho"] --> ING

    ING -->|"Deduplicated IN/OUT"| DB[("PostgreSQL / Supabase\n(or local-db.json)")]
    DB --> PAIR["Punch Pairer\nsrc/lib/payroll-engine/punch-pairer.ts"]
    PAIR -->|"Flags Missing IN/OUT,\nOUT SA SITE, Absences"| EXC["HR Exceptions Queue\n& Paid Leave Tagging"]
    PAIR -->|"Detects OT >= Threshold"| OTQ["HR OT Approval Queue"]

    EXC --> CALC["HC-Payroll Formula Engine\nsrc/lib/payroll-engine/calculator.ts"]
    OTQ --> CALC
    MAT["44-Code Day-Type Matrix\n& PH Holiday Calendar"] --> CALC

    CALC --> DASH["Cutoff Dashboard\n(1–15 & 16–EoM Totals)"]
    CALC --> XLS["Excel Export (.xlsx)\nSummary + HC-Payroll Import + Per-Emp Tabs"]
    CALC --> PDF["Printable / PDF\nIndividual DTR & OT Statement"]
```

---

## Key Modules in the Codebase

| Layer | Location | Responsibility |
|---|---|---|
| **Formula Engine** | `src/lib/payroll-engine/` | Pure TypeScript implementation of `hcsystems2/HC-Payroll` formulas (`day-types.ts`, `hours.ts`, `punch-pairer.ts`, `calculator.ts`) |
| **Unit Tests** | `src/lib/payroll-engine/__tests__/engine.test.ts` | Automated Vitest verification of EEMR, 44-code dispatch, monthly minimum-day threshold, late/UT/OT, holiday eligibility, and COLA |
| **Zoho Sync & Fallbacks** | `src/lib/zoho.ts` + `src/app/api/zoho/*` | OAuth 2.0 token lifecycle, configurable Field Mapper, CSV importer (`/api/import/csv`), Webhook receiver (`/api/webhooks/zoho`), Cron (`/api/cron/sync`) |
| **Database Layer** | `src/lib/db/store.ts` + `supabase/schema.sql` | PostgreSQL / Supabase persistence when `DATABASE_URL` is set; instant local dev JSON store (`data/local-db.json`) with realistic HomeCartel seed data when unset |
| **Excel Exporter** | `src/lib/export-excel.ts` | Multi-tab `.xlsx` workbook: `Payroll Summary`, `HC-Payroll Import` (`Payroll_Attendance`-compatible), and per-employee DTR sheets |
| **HR Web Console** | `src/app/` | Cutoff Dashboard (`/`), OT Queue, Exceptions Queue, Printable DTR, Employees & Shifts, 44-Code Rates & Holidays, Zoho Settings |

---

## Quickstart (Local Machine)

1. Open terminal in `C:\Users\User\Desktop\Payroll Automation`.
2. Start the server:
   ```powershell
   npm run dev
   ```
3. Open `http://localhost:3000/login` and sign in with a seeded account:
   - **Admin:** `admin@homecartel.ph` / `Admin123!`
   - **HR Reviewer:** `hr@homecartel.ph` / `HrReview123!`
4. Explore the pre-seeded **December 1–15, 2026** and **December 16–31, 2026** cutoffs immediately, then proceed to [[01 - Zoho Forms Integration & Sync]] when ready to connect live HomeCartel Zoho credentials.
