"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import type { CutoffPeriod, DailyAttendance } from "@/lib/types";
import { ArrowLeft, Check, CheckCheck, X } from "lucide-react";

interface EnrichedDaily extends DailyAttendance {
  employeeCode: string;
  employeeName: string;
  department: string;
  shiftCode: string;
  shiftStart: string;
  shiftEnd: string;
}

export default function OvertimeQueuePage() {
  const params = useParams<{ id: string }>();
  const cutoffId = params.id;
  const [cutoff, setCutoff] = useState<CutoffPeriod | null>(null);
  const [rows, setRows] = useState<EnrichedDaily[]>([]);
  const [edits, setEdits] = useState<Record<string, { hours: string; note: string }>>({});
  const [savingId, setSavingId] = useState<string>("");
  const [filter, setFilter] = useState<"ALL" | "PENDING" | "APPROVED">("ALL");

  const load = useCallback(async () => {
    const res = await fetch(`/api/cutoffs/${cutoffId}`);
    if (!res.ok) return;
    const data = (await res.json()) as { cutoff: CutoffPeriod; dailyRecords: EnrichedDaily[] };
    setCutoff(data.cutoff);
    const otRows = data.dailyRecords.filter(
      (r) => r.detectedOtHours > 0 || r.otStatus !== "NONE"
    );
    setRows(otRows);
    const nextEdits: Record<string, { hours: string; note: string }> = {};
    otRows.forEach((r) => {
      nextEdits[r.id] = {
        hours: String(r.approvedOtHours > 0 ? r.approvedOtHours : r.detectedOtHours),
        note: r.otNote || "",
      };
    });
    setEdits(nextEdits);
  }, [cutoffId]);

  useEffect(() => {
    load();
  }, [load]);

  async function decide(row: EnrichedDaily, status: "APPROVED" | "ADJUSTED" | "REJECTED") {
    setSavingId(row.id);
    const edit = edits[row.id];
    const hrs = status === "REJECTED" ? 0 : Number(edit?.hours ?? row.detectedOtHours);
    await fetch(`/api/attendance/${row.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        otStatus: status,
        approvedOtHours: hrs,
        otNote: edit?.note || "",
      }),
    });
    setSavingId("");
    await load();
  }

  async function approveAllPending() {
    const pending = rows.filter((r) => r.otStatus === "PENDING");
    for (const r of pending) {
      await decide(r, "APPROVED");
    }
  }

  const visible = rows.filter((r) => {
    if (filter === "PENDING") return r.otStatus === "PENDING";
    if (filter === "APPROVED") return r.otStatus === "APPROVED" || r.otStatus === "ADJUSTED";
    return true;
  });

  const pendingCount = rows.filter((r) => r.otStatus === "PENDING").length;

  return (
    <AppShell>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 hover:underline mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Cutoff Dashboard
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">Overtime Approval Queue</h1>
          <p className="text-sm text-slate-500">
            {cutoff ? `Cutoff ${cutoff.startDate} to ${cutoff.endDate}` : "Loading…"} · Auto-detected OT
            past shift end routed for HR approval before payroll payout.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {pendingCount > 0 && cutoff?.status !== "LOCKED" && (
            <button
              onClick={approveAllPending}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
            >
              <CheckCheck className="w-4 h-4" />
              Approve All Pending ({pendingCount})
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 mb-4">
        {(["ALL", "PENDING", "APPROVED"] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilter(tab)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
              filter === tab
                ? "bg-slate-900 text-white border-slate-900"
                : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-3">Shift End</th>
                <th className="py-3 px-3">Actual Out</th>
                <th className="py-3 px-3">Day Type</th>
                <th className="py-3 px-3 text-right">Detected OT</th>
                <th className="py-3 px-3">Approved Hrs</th>
                <th className="py-3 px-3">HR Note</th>
                <th className="py-3 px-3">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-slate-400">
                    No overtime entries match this filter.
                  </td>
                </tr>
              ) : (
                visible.map((r) => {
                  const edit = edits[r.id] || { hours: String(r.detectedOtHours), note: "" };
                  const isLocked = cutoff?.status === "LOCKED";
                  return (
                    <tr key={r.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-xs">{r.date}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{r.employeeName}</div>
                        <div className="text-xs text-slate-500 font-mono">{r.employeeCode}</div>
                      </td>
                      <td className="py-3 px-3 font-mono text-xs text-slate-600">{r.shiftEnd}</td>
                      <td className="py-3 px-3 font-mono text-xs font-semibold text-slate-900">
                        {r.timeOut || "—"}
                      </td>
                      <td className="py-3 px-3 text-xs">
                        {r.holidayType ? (
                          <span className="px-2 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-200 font-semibold">
                            {r.holidayType} HOL
                          </span>
                        ) : r.isRestDay ? (
                          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 font-semibold">
                            REST DAY
                          </span>
                        ) : (
                          <span className="text-slate-600">Ordinary (1.25×)</span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono text-xs font-semibold">
                        {r.detectedOtHours.toFixed(2)}h
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="number"
                          step="0.25"
                          min={0}
                          disabled={isLocked}
                          value={edit.hours}
                          onChange={(e) =>
                            setEdits((prev) => ({
                              ...prev,
                              [r.id]: { ...edit, hours: e.target.value },
                            }))
                          }
                          className="w-20 px-2 py-1 text-xs font-mono border border-slate-300 rounded-md"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <input
                          type="text"
                          disabled={isLocked}
                          placeholder="Reason / ticket..."
                          value={edit.note}
                          onChange={(e) =>
                            setEdits((prev) => ({
                              ...prev,
                              [r.id]: { ...edit, note: e.target.value },
                            }))
                          }
                          className="w-40 px-2 py-1 text-xs border border-slate-300 rounded-md"
                        />
                      </td>
                      <td className="py-3 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            r.otStatus === "APPROVED" || r.otStatus === "ADJUSTED"
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : r.otStatus === "REJECTED"
                              ? "bg-slate-100 text-slate-600 border border-slate-200"
                              : "bg-amber-50 text-amber-800 border border-amber-200"
                          }`}
                        >
                          {r.otStatus}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                        <button
                          disabled={isLocked || savingId === r.id}
                          onClick={() =>
                            decide(
                              r,
                              Number(edit.hours) !== r.detectedOtHours ? "ADJUSTED" : "APPROVED"
                            )
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white cursor-pointer"
                        >
                          <Check className="w-3 h-3" />
                          Approve
                        </button>
                        <button
                          disabled={isLocked || savingId === r.id}
                          onClick={() => decide(r, "REJECTED")}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-semibold bg-rose-50 hover:bg-rose-100 disabled:opacity-40 text-rose-700 border border-rose-200 cursor-pointer"
                        >
                          <X className="w-3 h-3" />
                          Reject
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
