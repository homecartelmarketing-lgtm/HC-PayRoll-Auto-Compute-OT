---
title: HC-Payroll Formula Reference
tags: [homecartel, payroll, formulas, dole-ph, hc-payroll]
updated: 2026-12-17
---

# HC-Payroll Exact Formula Reference

Back to [[00 - How It Works (Index)]] · Prev: [[01 - Zoho Forms Integration & Sync]] · Next: [[03 - HR Cutoff Workflow (1-15 & 16-31)]]

Every calculation in `src/lib/payroll-engine/` is ported directly from HomeCartel's reference repository (`hcsystems2/HC-Payroll`: `frmTSPayslip.cs`, `frmTSPayroll.cs`, `frmTSDTRDownload.cs`, `frmRFDayTypeRate.cs`, `frmRFEmployeeSalaryRate.cs`, and `frmRFDefaultAttendance.cs`).

---

## 1. Monthly → Daily Rate Conversion (EEMR)

Source: `frmTSPayslip.cs:12470`, `frmRFEmployeeSalaryRate.cs:1396`

Supported **EEMR** (Estimated Equivalent Monthly Rate) divisors: `365`, `360`, `313`, `312`, `310`, `261`, `258`.

$$\text{Daily Rate} = \text{round}\!\left(\frac{\text{Monthly Salary} \times 12}{\text{EEMR}},\, 2\right)$$

$$\text{Hourly Rate} = \frac{\text{Daily Rate}}{8}$$

> [!example] Worked Example
> - Clarissa Mendoza (`HC-002`): Monthly = `₱26,000`, EEMR = `313` (Mon–Sat)
> - $\text{Daily Rate} = \text{round}((26{,}000 \times 12) / 313,\, 2) = \text{₱996.81}$
> - $\text{Hourly Rate} = 996.81 / 8 = \text{₱124.6013/hr}$

---

## 2. Daily-Rate (`D`) Employees — All Day Types

Source: `frmTSPayslip.cs:12359`

$$\text{Pay} = \text{Daily Rate} \times \left(\frac{\text{Hours}}{8}\right) \times \text{DayTypeRate}$$

> [!example] Worked OT Example
> - Ramon Villanueva (`HC-001`): Daily Rate = `₱850`, Approved Ordinary OT (`code 9`, multiplier `1.25×`) = `2.50 hrs`
> - $\text{OT Pay} = 850 \times (2.50 / 8) \times 1.25 = \text{₱332.03}$

---

## 3. Monthly-Rate (`M`) Employees — Exact Minimum-Day Rule

Source: `frmTSPayslip.cs:12475-12480`

### A. Ordinary Workdays (`day_type_code = 1`)
Let:
- $P = \text{Present Days} = (\text{Present Hours} + \text{Paid Leave Hours}) / 8$
- $U = \text{Unpaid Days} = (\text{Absent Hours} + \text{Tardiness Hours} + \text{Undertime Hours}) / 8$
- $M_{\min} = \text{CompanyMonthlyRateMinimumDay}$ (configurable in Policy)
- $H_{\text{days}} = \text{Expected Working Days in Cutoff Half}$ (1st–15th or 16th–EoM)

1. **If $P < M_{\min}$ (did not meet minimum attendance threshold):**
   $$\text{Basic Pay} = \text{Daily Rate} \times P \times \text{Rate}_1$$
2. **Else (met minimum days — deduct unpaid absences/late/UT from half-month salary):**
   - If $U < H_{\text{days}}$:
     $$\text{Basic Pay} = \frac{\text{Monthly Salary}}{2} - \left(\text{Daily Rate} \times U \times \text{Rate}_1\right)$$
   - Else: $\text{Basic Pay} = 0$

### B. Non-Ordinary Day Types (`day_type_code ≠ 1`: OT, ND, NDOT, Rest Day, Holidays)
$$\text{Pay} = \text{Daily Rate} \times \left(\frac{\text{Hours}}{8}\right) \times \text{DayTypeRate}$$
*(For non-rest-day holidays worked by Monthly staff, 1.0× is already included in Half-Month Base, so only the incremental premium $\text{Rate} - 1.0$ is added.)*

---

## 4. Late, Undertime, OT Detection & Night Differential

1. **Late Grace Period:** If `Time In - Shift Start <= lateGraceMinutes` (default `10 mins`), tardiness = `0`. If exceeded, **exact minutes** from shift start are deducted.
2. **Undertime:** If `Time Out < Shift End`, **exact minutes** (`Shift End - Time Out`) are deducted.
3. **HC-Payroll 8-Hour Invariant:** `Absent + Present + Tardiness + Undertime <= StandardWorkHours (8h)`.
4. **Overtime Detection:** `Detected OT = Time Out - Shift End`. Only queued if `>= otMinThresholdMinutes` (default `30 mins`). **Unapproved / Pending OT pays ₱0 until HR approves or adjusts it** in the OT Queue.
5. **Night Differential (`ND` / `NDOT`):** Any overlap with `22:00 – 06:00` is split into regular-shift `ND` and overtime `NDOT`.

---

## 5. Full 44-Code Day-Type Rate Matrix (`frmRFDayTypeRate.cs`)

All 44 rates are editable in **44-Code Rates & Holidays** (`/settings/rates`).

| Day Condition | O (Regular 8h) | OT | ND (+10% diff) | NDOT |
|---|---|---|---|---|
| **Ordinary** | `#1` (1.00×) | `#9` (1.25×) | `#17` (0.10×) | `#25` (1.375×) |
| **Rest Day (Daily)** | `#2` (1.30×) | `#10` (1.69×) | `#18` (0.13×) | `#26` (1.859×) |
| **Special Holiday** | `#3` (1.30×) | `#11` (1.69×) | `#19` (0.13×) | `#27` (1.859×) |
| **Regular Holiday** | `#4` (2.00×) | `#12` (2.60×) | `#20` (0.20×) | `#28` (2.860×) |
| **Special Holiday + RD** | `#5` (1.50×) | `#13` (1.95×) | `#21` (0.15×) | `#29` (2.145×) |
| **Regular Holiday + RD** | `#6` (2.60×) | `#14` (3.38×) | `#22` (0.26×) | `#30` (3.718×) |
| **Double Holiday** | `#7` (3.00×) | `#15` (3.90×) | `#23` (0.30×) | `#31` (4.290×) |
| **Double Holiday + RD** | `#8` (3.90×) | `#16` (5.07×) | `#24` (0.39×) | `#32` (5.577×) |
| **Regular & Special Hol** | `#33` (2.30×) | `#35` (2.99×) | `#37` (0.23×) | `#39` (3.289×) |
| **Regular & Special + RD** | `#34` (2.99×) | `#36` (3.887×) | `#38` (0.299×) | `#40` (4.2757×) |
| **Monthly Rate Rest Day** | `#41` (1.30×) | `#42` (1.69×) | `#43` (0.13×) | `#44` (1.859×) |

---

## 6. Holiday Eligibility, Paid Leave, COLA & MWE

- **Regular/Double Holiday Eligibility (`CheckPassHoliday`):** Checks the day immediately before and after the holiday. Employee must have worked (`> 0h`), been on scheduled rest day, or been on Paid Leave (`VL/SL/OB`) to qualify for holiday pay.
- **Paid Leave (`VL / SL / OB`):** Daily-rate staff receive `Daily Rate × (Leave Hours / 8)`. Monthly-rate staff avoid absence deduction on that day.
- **COLA (`PAE`):** Paid per present workday (`presentHours > 0`), scaled `1×`, `2×` (codes `6, 7, 22, 23, 34, 38`), or `3×` (codes `8, 24`).
- **MWE Flag:** Minimum Wage Earner earnings are separated into `mweTotal` vs `taxableTotal` for BIR reporting readiness.
