"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import type { CutoffPeriod, DailyAttendance, EmployeeCutoffSummary } from "@/lib/types";
import { ArrowLeft, Printer } from "lucide-react";

function peso(n: number): string {
  return `₱${n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function IndividualDtrPage() {
  const params = useParams<{ id: string; employeeId: string }>();
  const [cutoff, setCutoff] = useState<CutoffPeriod | null>(null);
  const [summary, setSummary] = useState<EmployeeCutoffSummary | null>(null);
  const [days, setDays] = useState<DailyAttendance[]>([]);

  useEffect(() => {
    fetch(`/api/cutoffs/${params.id}`)
      .then((r) => r.json())
      .then(
        (d: {
          cutoff: CutoffPeriod;
          summaries: EmployeeCutoffSummary[];
          dailyRecords: DailyAttendance[];
        }) => {
          setCutoff(d.cutoff);
          setSummary(d.summaries.find((s) => s.employeeId === params.employeeId) || null);
          setDays(d.dailyRecords.filter((r) => r.employeeId === params.employeeId));
        }
      );
  }, [params.id, params.employeeId]);

  return (
    <AppShell>
      <div className="no-print mb-5 flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Cutoff Dashboard
        </Link>
        <button
          onClick={() => window.print()}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
        >
          <Printer className="w-4 h-4" />
          Print / Save PDF
        </button>
      </div>

      {!summary || !cutoff ? (
        <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-400">
          Loading employee DTR breakdown…
        </div>
      ) : (
        <div className="print-card bg-white rounded-xl border border-slate-200 p-8 space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-start justify-between border-b border-slate-200 pb-5 gap-4">
            <div>
              <div className="text-xs font-bold uppercase tracking-widest text-teal-700">
                HomeCartel · Individual DTR &amp; OT Pay Statement
              </div>
              <h1 className="text-2xl font-bold text-slate-900 mt-1">{summary.fullName}</h1>
              <div className="text-sm text-slate-600 mt-0.5">
                {summary.employeeCode} · {summary.department} · {summary.position}
              </div>
            </div>
            <div className="text-right text-xs text-slate-600 space-y-1">
              <div className="font-bold text-slate-900 text-sm">
                Cutoff: {cutoff.startDate} to {cutoff.endDate}
              </div>
              <div>
                Salary:{" "}
                {summary.salaryType === "M"
                  ? `${peso(summary.salary)}/mo (EEMR ${summary.eemr})`
                  : `${peso(summary.salary)}/day`}
              </div>
              <div>
                Daily Rate: <span className="font-mono font-semibold">{peso(summary.dailyRate)}</span>{" "}
                · Hourly: <span className="font-mono">{peso(summary.hourlyRate)}</span>
              </div>
            </div>
          </div>

          {/* Summary Totals Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Days / Reg Hrs</div>
              <div className="text-base font-bold tabular-nums mt-0.5">
                {summary.daysWorked}d · {summary.regularHours.toFixed(2)}h
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Basic Pay</div>
              <div className="text-base font-bold tabular-nums font-mono mt-0.5">
                {peso(summary.basicPay)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-teal-50 border border-teal-200">
              <div className="text-[10px] font-semibold uppercase text-teal-700">
                OT Pay ({summary.approvedOtHours.toFixed(2)}h)
              </div>
              <div className="text-base font-bold tabular-nums font-mono text-teal-900 mt-0.5">
                {peso(summary.otPay)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[10px] font-semibold uppercase text-slate-500">Hol / ND / Leave / COLA</div>
              <div className="text-base font-bold tabular-nums font-mono mt-0.5">
                {peso(summary.ndAndHolidayPremiumPay + summary.paidLeavePay + summary.colaPay)}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-900 text-white">
              <div className="text-[10px] font-semibold uppercase text-slate-300">Total Payable</div>
              <div className="text-base font-bold tabular-nums font-mono mt-0.5">
                {peso(summary.totalPayable)}
              </div>
            </div>
          </div>

          {/* Daily Time Record Table */}
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              Daily Time Record (Paired Zoho Punches)
            </h2>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-y border-slate-300 text-slate-700">
                  <th className="py-2 px-2.5">Date</th>
                  <th className="py-2 px-2.5">Time In</th>
                  <th className="py-2 px-2.5">Time Out</th>
                  <th className="py-2 px-2.5">Location</th>
                  <th className="py-2 px-2.5">Day Type</th>
                  <th className="py-2 px-2.5 text-right">Reg Hrs</th>
                  <th className="py-2 px-2.5 text-right">Late/UT</th>
                  <th className="py-2 px-2.5 text-right">Appr OT</th>
                  <th className="py-2 px-2.5">Status / Leave</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 tabular-nums">
                {days.map((d) => (
                  <tr key={d.id}>
                    <td className="py-2 px-2.5 font-mono">{d.date}</td>
                    <td className="py-2 px-2.5 font-mono">{d.timeIn || "—"}</td>
                    <td className="py-2 px-2.5 font-mono">{d.timeOut || "—"}</td>
                    <td className="py-2 px-2.5">
                      {d.siteMode === "OUT_SA_SITE" ? "OUT SA SITE" : "OFFICE"}
                    </td>
                    <td className="py-2 px-2.5">
                      {d.holidayType
                        ? `${d.holidayType} HOL${d.isRestDay ? "+RD" : ""}`
                        : d.isRestDay
                        ? "Rest Day"
                        : "Ordinary"}
                    </td>
                    <td className="py-2 px-2.5 text-right">{d.presentHours.toFixed(2)}</td>
                    <td className="py-2 px-2.5 text-right">
                      {d.tardinessMinutes}m / {d.undertimeMinutes}m
                    </td>
                    <td className="py-2 px-2.5 text-right font-semibold text-teal-800">
                      {d.approvedOtHours > 0 ? `${d.approvedOtHours.toFixed(2)}h` : "—"}
                    </td>
                    <td className="py-2 px-2.5">
                      {d.leaveStatus !== "NONE"
                        ? d.leaveStatus
                        : d.exceptionType !== "NONE"
                        ? `${d.exceptionType}${d.exceptionResolved ? " ✓" : " !"}`
                        : "OK"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Itemized HC-Payroll Breakdown */}
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-slate-700 mb-2">
              HC-Payroll Itemized Pay Computation
            </h2>
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-100 border-y border-slate-300 text-slate-700">
                  <th className="py-2 px-2.5">Date</th>
                  <th className="py-2 px-2.5">Code</th>
                  <th className="py-2 px-2.5">Description</th>
                  <th className="py-2 px-2.5 text-right">Hours / Qty</th>
                  <th className="py-2 px-2.5 text-right">Multiplier</th>
                  <th className="py-2 px-2.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 tabular-nums font-mono">
                {summary.lines.map((l, idx) => (
                  <tr key={`${l.date}-${l.dayTypeCode}-${idx}`}>
                    <td className="py-1.5 px-2.5">{l.date}</td>
                    <td className="py-1.5 px-2.5">{l.dayTypeCode || "—"}</td>
                    <td className="py-1.5 px-2.5 font-sans">{l.dayTypeLabel}</td>
                    <td className="py-1.5 px-2.5 text-right">{l.hours.toFixed(2)}</td>
                    <td className="py-1.5 px-2.5 text-right">{l.rateMultiplier}×</td>
                    <td className="py-1.5 px-2.5 text-right font-semibold">
                      {peso(l.taxableAmount + l.mweAmount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Signature Block */}
          <div className="grid grid-cols-2 gap-12 pt-8 text-xs text-slate-600">
            <div className="border-t border-slate-400 pt-2">
              <div className="font-semibold text-slate-900">{summary.fullName}</div>
              <div>Employee Acknowledgment &amp; Signature</div>
            </div>
            <div className="border-t border-slate-400 pt-2">
              <div className="font-semibold text-slate-900">HomeCartel HR &amp; Payroll</div>
              <div>Verified &amp; Approved By</div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
