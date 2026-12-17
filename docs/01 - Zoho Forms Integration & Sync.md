---
title: Zoho Forms Integration & Sync
tags: [homecartel, zoho-forms, oauth, csv, webhook]
updated: 2026-12-17
---

# Zoho Forms Integration & Sync

Back to [[00 - How It Works (Index)]] · Next: [[02 - HC-Payroll Formula Reference]]

The application supports **three ways** to ingest separate `IN` / `OUT` punches from `https://forms.zoho.com/homecartel/report/AttendanceForm_Report/records/web`, all feeding into the same deduplicated `raw_punches` table and Field Mapper.

---

## 1. Primary: Zoho Forms OAuth 2.0 API (On-Demand + Scheduled)

### One-Time Zoho API Console Setup
1. Open **Zoho API Console** (`https://api-console.zoho.com/`) signed in as HomeCartel's Zoho admin.
2. Create a **Server-based Application**:
   - **Client Name:** `HomeCartel Payroll Automation`
   - **Homepage URL:** `https://<your-domain>` (or `http://localhost:3000` for local testing)
   - **Authorized Redirect URI:** `https://<your-domain>/api/zoho/callback`
3. Copy **Client ID** and **Client Secret**.
4. In the Payroll app, navigate to **Zoho Sync & CSV** (`/settings/zoho`):
   - Set **Data Center** = `zoho.com (US)`
   - Set **Org Link Name** = `homecartel`
   - Set **Form Link Name** = `AttendanceForm`
   - Set **Report Link Name** = `AttendanceForm_Report`
   - Paste **Client ID** and **Client Secret**, then click **Save Settings**.
5. Click **Connect Zoho OAuth** and approve scopes:
   - `ZohoForms.forms.READ`
   - `ZohoForms.records.READ`
6. Once redirected back with `OAuth Connected`, click **Run API Sync** (or **Sync Zoho Now** on the Dashboard).

### Scheduled Background Sync
- `vercel.json` schedules `/api/cron/sync` every **30 minutes** (`*/30 * * * *`).
- Protected by `Authorization: Bearer <CRON_SECRET>`.
- Tokens automatically refresh using the stored `refresh_token` whenever expired.

---

## 2. Configurable Field Mapper

Because Zoho Form field names can vary or change over time, `/settings/zoho` lets HR configure column names without touching code:

| Setting | Default Value | Purpose |
|---|---|---|
| **Employee Match Key** | `EMPLOYEE_CODE` | Primary lookup against Employee Masterlist (`EMPLOYEE_CODE`, `EMAIL`, or `FULL_NAME`) |
| **Employee Column** | `Employee_ID` | Zoho column identifying who punched |
| **Punch Type Column** | `Punch_Type` | Values matched against `IN` (`IN`, `TIME IN`, `CLOCK IN`) or `OUT` (`OUT`, `TIME OUT`, `CLOCK OUT`) |
| **Timestamp Column** | `Added_Time` | Combined timestamp (converted to `Asia/Manila` UTC+8) |
| **Date / Time Columns** | `Date` / `Time` | Used when Date and Time are separate columns |
| **Site Mode Column** | `Work_Location` | Values containing `OUT SA SITE`, `SITE`, or `FIELD` are tagged as `OUT_SA_SITE` |
| **Remarks Column** | `Remarks` | Optional employee note (client site, delivery, reason) |

> [!tip] Smart Fallback Matching
> Even if **Employee Match Key** is set to `EMPLOYEE_CODE`, if a record sends an email or full name instead (including `"Last, First"` vs `"First Last"` order), the matcher automatically falls back across email and full name before flagging the punch as unmatched.

---

## 3. Fallback A: Zoho CSV Export Upload
If Zoho Forms plan limits restrict API access or HR wants a quick cutoff batch load:
1. Export CSV directly from `AttendanceForm_Report` in Zoho Forms.
2. Open **Zoho Sync & CSV** (`/settings/zoho`) → **CSV Export Fallback Importer**.
3. Upload the `.csv` file (or paste CSV rows) and click **Import CSV & Recompute Cutoffs**.
4. Duplicates are automatically skipped via Zoho Record ID or deterministic SHA-256 hash (`employee|date|time|type`).

---

## 4. Fallback B: Real-Time Zoho Webhook
For instant submission push from Zoho Forms without polling:
- **Endpoint:** `POST https://<your-domain>/api/webhooks/zoho`
- **Security Header:** `x-webhook-secret: <your webhookSecret from Settings>` (or `?secret=...`)
- Accepts `application/json` or `application/x-www-form-urlencoded` directly from Zoho Forms Webhooks.

---

## Deduplication & Recompute Behavior
```mermaid
sequenceDiagram
    participant Z as Zoho / CSV / Webhook
    participant API as /api/zoho/sync
    participant DB as raw_punches
    participant ENG as Punch Pairer & Engine

    Z->>API: Incoming punch rows
    API->>API: Normalize via Field Mapper (Manila UTC+8)
    API->>DB: Insert only new external_id (skip duplicates)
    API->>ENG: Recompute all DRAFT / REVIEW cutoffs
    Note over ENG: LOCKED cutoffs are never overwritten!
    Note over ENG: HR manual overrides & OT approvals are preserved!
```
