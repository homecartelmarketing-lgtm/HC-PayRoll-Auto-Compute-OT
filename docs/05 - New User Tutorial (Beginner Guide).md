---
title: New User Tutorial — Beginner Guide (Taglish / English)
tags: [homecartel, tutorial, onboarding, hr-guide, payroll]
updated: 2026-12-17
---

# New User Tutorial — Paano Gamitin ang HomeCartel Payroll Automation

Back to [[00 - How It Works (Index)]] · Also see: [[03 - HR Cutoff Workflow (1-15 & 16-31)]]

> [!tip] Built-in Tutorial Inside the App
> Pwede ring basahin ng kahit sinong bagong HR/Payroll staff ang interactive tutorial na ito nang direkta sa loob ng web app sa **How to Use (Tutorial)** (`/guide`) sa left sidebar!

---

## 1. Paano Gumagana ang Buong System (Sa Simpleng Salita)

1. **Nagsu-submit ang empleyado sa Zoho Attendance Form** — nilalagay nila ang Date, Time, Pangalan, Work Location, at Photo.
2. **Hihilahin ng Payroll App ang data** — isang click lang sa **Sync Zoho Now**, automatic nang pumapasok ang lahat ng records at pinagpapares ang **Time In** (`5:00 AM–12:59 PM`) at **Time Out** (`1:00 PM–4:59 AM`).
3. **Aayusin ni HR ang Exceptions & Leaves** — kung may nakalimutan mag-Time Out, may `OUT SA SITE`, o may naka-VL/SL, inaayos dito.
4. **Ia-approve ni HR ang Overtime (OT)** — lahat ng lumampas ng 30 mins after shift end ay naka-queue para i-Approve, i-Adjust, o i-Reject.
5. **Ila-lock ang Cutoff (1–15 o 16–31) at Mag-e-export** — isang click para sa **Excel (`.xlsx`)** payroll summary at **Printable PDF DTR** ng bawat tao.

---

## 2. Login at Access
- **Live URL:** `https://payroll-web-production-9afd2019.up.railway.app/login`
- **Admin Role:** Full access (kasama ang pag-unlock ng locked cutoff at pag-edit ng Zoho settings).
- **HR Reviewer Role:** Pwede mag-sync, mag-manage ng employees, mag-resolve ng exceptions, mag-approve ng OT, mag-lock ng cutoff, at mag-export ng Excel/PDF.

---

## 3. Step-by-Step Routine Tuwing Cutoff (1–15 at 16–31)

### Step A — I-check ang Employees & Shifts (One-Time / Kapag May Bagong Hire)
1. Click **Employees & Shifts** sa left sidebar.
2. Siguraduhing tugma ang **Full Name** ng tao sa tinatype nila sa Zoho Form (hindi case-sensitive).
3. Ilagay ang tamang **Shift**, **Daily (D)** o **Monthly (M)** rate, **EEMR** (`313` Mon–Sat / `261` Mon–Fri), at **COLA**.
4. Kung may bagong staff na nag-submit sa Zoho Form pero wala pa sa listahan: pumunta sa **Zoho Sync & CSV** → click **Auto-Add Employees from Zoho**, tapos i-update ang totoong sahod nila sa **Employees & Shifts**.

### Step B — Pull Latest Records Mula sa Zoho Forms
1. Pumunta sa **Cutoffs & Payroll** (main dashboard).
2. Click **Sync Zoho Now** sa kanang itaas.
3. Piliin ang cutoff na pino-process mo (`1–15` o `16–EoM`). Kung bagong buwan, click **+ New Cutoff**.

### Step C — Linisin ang Exceptions & Leave Queue
1. I-click ang **Open Exceptions** card (pula).
2. Gawin ang mga sumusunod depende sa flag:
   - **Missing IN / Missing OUT:** I-enter ang totoong oras, lagyan ng HR note (hal. *"Biometric IN 08:00"*), at click **Save Punch**.
   - **Unexcused Absence:** Click **Paid VL**, **Paid SL**, o **Official Business (OB)** kung may bayad; o **Mark Unpaid Absent** kung kaltas.
   - **OUT SA SITE Flag:** I-check ang location note at click **Verify Site Punch**.

### Step D — I-approve ang Overtime (OT Approval Queue)
1. I-click ang **Pending OT Queue** card (dilaw).
2. Tingnan ang **Shift End** vs **Actual Out** at ang **Detected OT**.
3. I-edit ang **Approved Hrs** kung kailangan bawasan, lagyan ng note, at click **Approve** (o **Reject** kung hindi valid OT).
4. Automatic nang nag-a-update ang **Total OT Payout** gamit ang eksaktong `HC-Payroll` formula (`1.25×` Ordinary OT, `1.69×` Rest Day/Special Holiday OT, `2.60×` Regular Holiday OT).

### Step E — Lock Cutoff & Download Exports
1. Bumalik sa **Cutoffs & Payroll** dashboard. Siguraduhing **0** na ang Open Exceptions at Pending OT.
2. Click **Lock Cutoff** (para hindi na mabago ang figures kahit mag-sync ulit).
3. Click **Export Excel (.xlsx)** — may 3 bahagi ang file:
   - `Payroll Summary` (buong cutoff register per empleyado)
   - `HC-Payroll Import` (tugma sa format ng `HC-Payroll` app)
   - Individual DTR tabs per employee
4. Para sa indibidwal na DTR / payslip breakdown, click **DTR / PDF** sa row ng empleyado → **Print / Save PDF**.

---

## 4. Common Beginner Questions (FAQ)

> [!question] Bakit ₱0.00 pa ang OT Pay ng empleyado kahit 7:00 PM na siya nag-out?
> Naka-hold muna lahat ng OT sa **Pending OT Queue** hangga't hindi mo i-click ang **Approve**. Proteksyon ito para walang maling bayad sa OT.

> [!question] Paano kung mali ang spelling ng pangalan ng empleyado sa Zoho Form (hal. "Batang" imbes na "Bantang")?
> Pwede mong i-check ang unmatched/duplicate entries sa **Employees & Shifts** o itama ang punch sa **Exceptions Queue** para pumasok sa tamang empleyado.

> [!question] Paano kung may bagong holiday na dineklara ang gobyerno?
> Pumunta sa **44-Code Rates & Holidays** → sa **Philippine Holiday Calendar**, ilagay ang Date, Holiday Name, at Type (`SPECIAL` o `REGULAR`) → click **Add Holiday**. Automatic na magre-recompute ang lahat ng bukas na cutoff!
