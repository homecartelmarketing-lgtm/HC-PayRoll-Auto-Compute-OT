---
title: Deployment & Maintenance
tags: [homecartel, deployment, supabase, vercel, postgres]
updated: 2026-12-17
---

# Deployment, Environment & Maintenance Guide

Back to [[00 - How It Works (Index)]] · Prev: [[03 - HR Cutoff Workflow (1-15 & 16-31)]]

---

## 1. Environment Variables (`.env`)

Copy `.env.example` to `.env` (or configure in Vercel / Railway project settings):

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | Production | Supabase / PostgreSQL connection string (`postgresql://...`). Leave blank locally to run against auto-seeded `data/local-db.json`. |
| `SESSION_SECRET` | Production | 32+ character random secret for signing HTTP-only session cookies. |
| `NEXT_PUBLIC_APP_URL` | Yes | Public URL of the app (e.g., `https://payroll.homecartel.ph`), used for Zoho OAuth Redirect URI. |
| `CRON_SECRET` | Production | Bearer token authorizing `/api/cron/sync`. |
| `ZOHO_CLIENT_ID` | Optional | Default Zoho OAuth Client ID (also editable in `/settings/zoho`). |
| `ZOHO_CLIENT_SECRET` | Optional | Default Zoho OAuth Client Secret (also editable in `/settings/zoho`). |
| `ZOHO_DC` | Optional | Zoho Data Center (`com`, `eu`, `in`, `com.au`). Default: `com`. |

---

## 2. Production Cloud Deployment (Supabase + Vercel)

1. **Create Supabase Project:**
   - Copy the **PostgreSQL Connection String** (Transaction Pooler or Direct URI).
   - Run the schema migration once from your machine or Supabase SQL Editor:
     ```powershell
     # Option A: CLI migration script
     npm run db:migrate

     # Option B: Paste supabase/schema.sql directly into Supabase SQL Editor
     ```
2. **Deploy to Vercel (or Railway):**
   - Push this repository to GitHub and import into Vercel.
   - Add all Environment Variables above (`DATABASE_URL`, `SESSION_SECRET`, `NEXT_PUBLIC_APP_URL`, `CRON_SECRET`).
   - Vercel automatically reads `vercel.json` and activates the 30-minute Zoho sync cron (`/api/cron/sync`).
3. **Connect Zoho Forms OAuth:**
   - Update your Zoho API Console Redirect URI to `https://<your-vercel-domain>/api/zoho/callback`.
   - Sign in as Admin and complete **Connect Zoho OAuth** in `/settings/zoho`.

---

## 3. Verification & Test Commands

```powershell
# Run full HC-Payroll formula unit tests (Vitest)
npm test

# TypeScript strict check
npm run typecheck

# Production Next.js build
npm run build
```

---

## 4. Troubleshooting

> [!warning] Common Issues
> - **"Cannot lock cutoff: X open exception(s) and Y pending OT item(s) remain"** — Resolve all missing punches / absences in Exceptions Queue and approve/reject all pending OT items first.
> - **"Zoho Forms API error (401)"** — Access token expired or refresh token revoked. Click **Reconnect Zoho OAuth** in `/settings/zoho`.
> - **"Unmatched employee identifier"** — Check **Employee Match Key** (`EMPLOYEE_CODE` vs `EMAIL` vs `FULL_NAME`) and verify the employee exists in **Employees & Shifts** (`/employees`).
> - **Reset local sample data** — Stop the dev server, delete `data/local-db.json`, and restart `npm run dev` to re-seed fresh sample data.
