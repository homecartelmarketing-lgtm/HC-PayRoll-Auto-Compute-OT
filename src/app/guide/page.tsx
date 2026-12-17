"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import { InteractiveWalkthrough } from "@/components/InteractiveWalkthrough";
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock,
  CloudCog,
  Download,
  HelpCircle,
  Lock,
  RefreshCw,
  Users,
} from "lucide-react";

const CHECKLIST_ITEMS = [
  { id: "c1", label: "Step 1: Choose or create the cutoff period (1–15 or 16–EoM)" },
  { id: "c2", label: "Step 2: Click 'Sync Zoho Now' to pull latest AttendanceForm submissions" },
  { id: "c3", label: "Step 3: Check Employees & Shifts — verify every staff has their real Daily/Monthly rate" },
  { id: "c4", label: "Step 4: Open Exceptions Queue — fix missing IN/OUT, verify OUT SA SITE, tag Paid VL/SL/OB" },
  { id: "c5", label: "Step 5: Open OT Approval Queue — approve, adjust, or reject detected Overtime hours" },
  { id: "c6", label: "Step 6: Click 'Lock Cutoff', download Excel (.xlsx), and print individual DTR / PDFs" },
];

const FAQS = [
  {
    q: "Paano nalalaman ng system kung Time In o Time Out ang pinasa sa Zoho Form?",
    a: "Dahil walang IN/OUT dropdown sa AttendanceForm ng HomeCartel, automatic na tinitingnan ng app ang Work Location notes (kapag may nakasulat na 'time in' o 'time out') at ang oras ng submission: 5:00 AM–12:59 PM = Time In, habang 1:00 PM–4:59 AM = Time Out. Kapag may dalawang entry sa isang araw, automatic silang pinagpapares.",
  },
  {
    q: "Bakit may 'Missing IN' o 'Missing OUT' sa Exceptions Queue?",
    a: "Nangyayari ito kapag isang beses lang nag-submit ang empleyado sa Zoho Form sa araw na iyon (halimbawa, sa office biometric siya nag-Time In pero sa site na siya nag-Time Out gamit ang Zoho Form). I-type lang ang tamang oras sa Exceptions Queue at i-click ang 'Save Punch' para mabilang nang tama ang oras at OT niya.",
  },
  {
    q: "Bakit ₱0.00 pa ang OT Pay kahit nag-overtime ang tao?",
    a: "Para walang maling bayad, lahat ng OT na lumampas ng 30 mins pagkatapos ng shift end ay pumupunta muna sa 'Pending OT Queue'. Hindi ito mababayaran hangga't hindi mo i-click ang 'Approve' (o i-edit ang approved hours) sa OT Approval Queue.",
  },
  {
    q: "Ano ang ibig sabihin ng 'OUT SA SITE'?",
    a: "Kapag may client/field address sa Work Location (halimbawa: Makati, BGC, Cavite, Pasig install), tina-tag ito ng system bilang OUT SA SITE para makita ng HR kung ilang araw nag-field work ang empleyado sa cutoff na iyon.",
  },
  {
    q: "Paano kung may paid leave (VL / SL / Official Business) ang empleyado?",
    a: "Pumunta sa Exceptions Queue → hanapin yung araw na 'UNEXCUSED ABSENCE' → i-click ang Paid VL, Paid SL, o Official Business (OB). Hindi ito ikakaltas sa sahod niya.",
  },
  {
    q: "Paano kino-compute ang sahod at OT? Tugma ba sa HC-Payroll?",
    a: "Oo — eksaktong formula mula sa HC-Payroll ang ginagamit: Daily Rate = round((Monthly × 12) / EEMR, 2), at Pay = Daily Rate × (Hours / 8) × DayTypeRate (hal. 1.25× Regular OT, 1.30× Rest Day/Special Holiday, 2.00× Regular Holiday). Pwede mong makita o i-edit lahat ng 44 multipliers sa '44-Code Rates & Holidays'.",
  },
  {
    q: "Paano kung may bagong empleyado na nag-submit sa Zoho Form?",
    a: "Pumunta sa 'Zoho Sync & CSV' → i-click ang 'Auto-Add Employees from Zoho' para automatic silang idagdag sa Employee Masterlist, tapos pumunta sa 'Employees & Shifts' para ilagay ang tamang sweldo at shift nila.",
  },
];

export default function GuidePage() {
  const [done, setDone] = useState<Record<string, boolean>>({});
  const completedCount = Object.values(done).filter(Boolean).length;

  return (
    <AppShell>
      {/* Header */}
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-teal-700 mb-1">
            <BookOpen className="w-3.5 h-3.5" />
            New User Training Guide
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            How to Use HomeCartel Payroll Automation
          </h1>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            Step-by-step beginner guide para sa HR at Payroll staff — mula sa pag-pull ng attendance sa Zoho
            Forms hanggang sa pag-approve ng OT at pag-download ng Excel payroll summary (1–15 at 16–31).
          </p>
        </div>

        <Link
          href="/"
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white"
        >
          Go to Cutoff Dashboard
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Animated Interactive Walkthrough Player */}
      <InteractiveWalkthrough />

      {/* Big Picture Visual Flow */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 mb-6">
        <h2 className="text-sm font-bold text-slate-900 mb-3">
          How the System Works (Big Picture)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs">
          {[
            {
              step: "1",
              title: "Zoho Attendance Form",
              desc: "Staff submit Time In / Time Out with work location & photo on Zoho Forms.",
              color: "bg-slate-900 text-white",
            },
            {
              step: "2",
              title: "Sync to Payroll App",
              desc: "Click 'Sync Zoho Now' — app pulls all records and pairs IN & OUT per employee per day.",
              color: "bg-teal-700 text-white",
            },
            {
              step: "3",
              title: "Fix Exceptions & Leaves",
              desc: "HR completes missing IN/OUT, verifies OUT SA SITE logs, and tags Paid VL / SL / OB.",
              color: "bg-rose-700 text-white",
            },
            {
              step: "4",
              title: "Approve Overtime (OT)",
              desc: "HR reviews auto-detected OT past shift end, adjusts hours if needed, and clicks Approve.",
              color: "bg-amber-600 text-white",
            },
            {
              step: "5",
              title: "Lock & Export Payroll",
              desc: "Lock the 1–15 or 16–31 cutoff, download Excel (.xlsx), and print individual DTR / PDFs.",
              color: "bg-emerald-700 text-white",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col"
            >
              <div
                className={`w-6 h-6 rounded-full ${item.color} text-[11px] font-bold flex items-center justify-center mb-2`}
              >
                {item.step}
              </div>
              <div className="font-bold text-slate-900 text-sm">{item.title}</div>
              <p className="text-slate-600 mt-1 leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Cutoff Checklist */}
      <div className="bg-teal-50/60 rounded-xl border border-teal-200 p-5 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-bold text-teal-950">
              Interactive Cutoff Checklist (Every 15th &amp; End of Month)
            </h2>
            <p className="text-xs text-teal-800">
              I-check ang bawat hakbang habang ginagawa mo ang payroll para siguradong walang nakaligtaan.
            </p>
          </div>
          <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-teal-700 text-white tabular-nums">
            {completedCount} / {CHECKLIST_ITEMS.length} Done
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
          {CHECKLIST_ITEMS.map((item) => {
            const checked = Boolean(done[item.id]);
            return (
              <label
                key={item.id}
                className={`flex items-start gap-2.5 p-3 rounded-lg border text-xs cursor-pointer transition-colors ${
                  checked
                    ? "bg-white border-teal-400 text-slate-500 line-through"
                    : "bg-white border-slate-200 text-slate-800 hover:border-teal-300"
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => setDone((p) => ({ ...p, [item.id]: !p[item.id] }))}
                  className="mt-0.5 accent-teal-700"
                />
                <span className="font-medium leading-snug">{item.label}</span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Detailed Step-by-Step Guide */}
      <div className="space-y-4 mb-8">
        <h2 className="text-base font-bold text-slate-900">Step-by-Step Instructions</h2>

        {/* Step 1 */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-teal-700" />
              Step 1 — One-Time Setup: Employees, Shifts &amp; Salary Rates
            </h3>
            <Link href="/employees" className="text-xs font-semibold text-teal-700 hover:underline">
              Open Employees &amp; Shifts →
            </Link>
          </div>
          <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
            <li>
              Pumunta sa <strong>Employees &amp; Shifts</strong> sa left sidebar.
            </li>
            <li>
              Siguraduhing ang <strong>Full Name</strong> ng empleyado ay tugma sa pangalang tinatype nila sa Zoho
              Attendance Form (hal. <code>Petz Dacullo</code>, <code>Edmon Andes</code>). Hindi case-sensitive ang
              matching.
            </li>
            <li>
              Piliin ang tamang <strong>Shift Schedule</strong> (hal. <code>WH-8-5-MS</code> para sa 8AM–5PM Mon–Sat, o{" "}
              <code>DAY-8-5-MF</code> para sa 8AM–5PM Mon–Fri).
            </li>
            <li>
              Ilagay ang totoong <strong>Salary Type</strong>:
              <span className="font-semibold"> Daily (D)</span> o <span className="font-semibold">Monthly (M)</span>,
              tamang <strong>EEMR divisor</strong> (<code>313</code> para sa Mon–Sat, <code>261</code> para sa
              Mon–Fri), at <strong>COLA</strong> kung meron.
            </li>
          </ul>
        </div>

        {/* Step 2 */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <RefreshCw className="w-4 h-4 text-teal-700" />
              Step 2 — Pull Latest Attendance from Zoho Forms
            </h3>
            <Link href="/settings/zoho" className="text-xs font-semibold text-teal-700 hover:underline">
              Open Zoho Sync &amp; CSV →
            </Link>
          </div>
          <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
            <li>
              <strong>Automatic every 15 minutes</strong> na humihila ng bagong attendance records ang server mula sa
              Zoho <code>AttendanceForm</code> — pero pwede mo ring i-click ang green button na{" "}
              <strong>Sync Zoho Now</strong> sa kanang itaas anumang oras para sa instant refresh.
            </li>
            <li>
              Hihilahin nito ang pinakabagong records mula sa Zoho <code>AttendanceForm</code> — hindi nagdo-doble ang
              records dahil may automatic deduplication.
            </li>
            <li>
              Kung may bagong staff na nag-submit sa Zoho Form pero wala pa sa listahan mo, pumunta sa{" "}
              <strong>Zoho Sync &amp; CSV</strong> at i-click ang <strong>Auto-Add Employees from Zoho</strong>.
            </li>
          </ul>
        </div>

        {/* Step 3 */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-teal-700" />
              Step 3 — Select the Cutoff Period (1–15 or 16–EoM)
            </h3>
            <Link href="/" className="text-xs font-semibold text-teal-700 hover:underline">
              Open Dashboard →
            </Link>
          </div>
          <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
            <li>
              Sa itaas ng dashboard, piliin ang cutoff na pino-process mo (hal.{" "}
              <code>2026-12-01 → 2026-12-15</code> o <code>2026-12-16 → 2026-12-31</code>).
            </li>
            <li>
              Para sa susunod na buwan, i-click ang <strong>+ New Cutoff</strong>, piliin ang Year, Month, at Half
              (<code>1st – 15th</code> o <code>16th – End of Month</code>), at automatic na nito kukuhanin ang 28/29/30/31
              days.
            </li>
          </ul>
        </div>

        {/* Step 4 */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600" />
              Step 4 — Clear Exceptions &amp; Tag Paid Leaves
            </h3>
          </div>
          <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
            <li>
              Sa dashboard, i-click ang red card na <strong>Open Exceptions</strong> (o button na{" "}
              <strong>Exceptions &amp; Leave Queue</strong>).
            </li>
            <li>
              <strong>Missing IN / Missing OUT:</strong> I-enter ang totoong Time In at Time Out ng empleyado, maglagay
              ng maikling note (hal. <em>&ldquo;Biometric IN 08:00&rdquo;</em>), at click <strong>Save Punch</strong>.
            </li>
            <li>
              <strong>Unexcused Absence:</strong> Kung naka-leave naman siya, i-click ang <strong>Paid VL</strong>,{" "}
              <strong>Paid SL</strong>, o <strong>Official Business (OB)</strong>. Kung absent talaga na walang bayad,
              i-click ang <strong>Mark Unpaid Absent</strong>.
            </li>
            <li>
              <strong>OUT SA SITE Flag:</strong> I-review kung valid ang field location, tapos click{" "}
              <strong>Verify Site Punch</strong>.
            </li>
          </ul>
        </div>

        {/* Step 5 */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600" />
              Step 5 — Approve or Adjust Overtime (OT)
            </h3>
          </div>
          <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
            <li>
              I-click ang yellow card na <strong>Pending OT Queue</strong> sa dashboard.
            </li>
            <li>
              Makikita mo rito ang <strong>Shift End</strong> vs <strong>Actual Time Out</strong> at kung ilang oras ang
              detected OT (lahat ng lagpas 30 mins after shift end).
            </li>
            <li>
              Pwede mong i-edit ang <strong>Approved Hrs</strong> kung mas konti lang ang aprubado (hal. 2.50h detected →
              2.00h approved), maglagay ng HR Note, at i-click ang <strong>Approve</strong> (o <strong>Reject</strong>{" "}
              kung hindi valid OT).
            </li>
            <li>
              Automatic nang madadagdag sa <strong>Total OT Payout</strong> ang eksaktong bayad gamit ang HC-Payroll
              multiplier (<code>1.25×</code> Ordinary OT, <code>1.69×</code> Rest Day/Special Holiday OT,{" "}
              <code>2.60×</code> Regular Holiday OT).
            </li>
          </ul>
        </div>

        {/* Step 6 */}
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="flex items-center justify-between gap-2 mb-2">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Lock className="w-4 h-4 text-emerald-700" />
              Step 6 — Lock Cutoff &amp; Export Excel / Printable PDF
            </h3>
          </div>
          <ul className="list-disc pl-5 text-xs text-slate-700 space-y-1.5 leading-relaxed">
            <li>
              Kapag <strong>0</strong> na ang Open Exceptions at <strong>0</strong> na ang Pending OT, i-click ang{" "}
              <strong>Lock Cutoff</strong> sa dashboard para hindi na mabago kahit mag-sync ulit.
            </li>
            <li>
              I-click ang <strong className="inline-flex items-center gap-1"><Download className="w-3 h-3" /> Export Excel (.xlsx)</strong> para
              ma-download ang 3-part workbook:
              <span className="font-semibold"> Payroll Summary</span> (total per tao),{" "}
              <span className="font-semibold">HC-Payroll Import</span> (ready i-import sa HC-Payroll desktop), at{" "}
              <span className="font-semibold">Per-Employee DTR tabs</span>.
            </li>
            <li>
              Para sa individual employee breakdown o pirmahan, i-click ang <strong>DTR / PDF</strong> sa tabi ng
              pangalan ng empleyado → <strong>Print / Save PDF</strong>.
            </li>
          </ul>
        </div>
      </div>

      {/* Menu Quick Reference */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 mb-8">
        <h2 className="text-sm font-bold text-slate-900 mb-3">Sidebar Menu Quick Reference</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <CalendarClock className="w-3.5 h-3.5 text-teal-700" /> Cutoffs &amp; Payroll
            </div>
            <p className="text-slate-600 mt-1">
              Main screen: cutoff 1–15 / 16–31 totals, OT pay summary, Sync button, Lock Cutoff, Excel export.
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-teal-700" /> Employees &amp; Shifts
            </div>
            <p className="text-slate-600 mt-1">
              Add/manage staff, Daily vs. Monthly rates, EEMR divisors, COLA, MWE flag, and shift schedules.
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" /> 44-Code Rates &amp; Holidays
            </div>
            <p className="text-slate-600 mt-1">
              Edit late grace period, OT threshold (30 mins), PH Holiday calendar, and all 44 HC-Payroll multipliers.
            </p>
          </div>
          <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
            <div className="font-bold text-slate-900 flex items-center gap-1.5">
              <CloudCog className="w-3.5 h-3.5 text-teal-700" /> Zoho Sync &amp; CSV
            </div>
            <p className="text-slate-600 mt-1">
              Zoho Forms OAuth connection, Inspect Columns tool, CSV upload fallback, Auto-Add Employees, sync history.
            </p>
          </div>
        </div>
      </div>

      {/* FAQ Section */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-4">
          <HelpCircle className="w-4 h-4 text-teal-700" />
          Frequently Asked Questions (FAQ para sa Bagong Gumagamit)
        </h2>
        <div className="divide-y divide-slate-100">
          {FAQS.map((f) => (
            <div key={f.q} className="py-3.5 first:pt-0 last:pb-0">
              <div className="text-sm font-semibold text-slate-900">{f.q}</div>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">{f.a}</p>
            </div>
          ))}
        </div>
      </div>
    </AppShell>
  );
}
