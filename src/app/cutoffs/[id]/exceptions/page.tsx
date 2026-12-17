"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import type { CutoffPeriod, DailyAttendance, LeaveStatus } from "@/lib/types";
import { ArrowLeft, CheckCircle2, MapPin, Save } from "lucide-react";

interface EnrichedDaily extends DailyAttendance {
  employeeCode: string;
  employeeName: string;
  department: string;
  shiftStart: string;
  shiftEnd: string;
}

export default function ExceptionsQueuePage() {
  const params = useParams<{ id: string }>();
  const cutoffId = params.id;
  const [cutoff, setCutoff] = useState<CutoffPeriod | null>(null);
  const [rows, setRows] = useState<EnrichedDaily[]>([]);
  const [edits, setEdits] = useState<
    Record<string, { timeIn: string; timeOut: string; leaveStatus: LeaveStatus; note: string }>
  >({});
  const [savingId, setSavingId] = useState<string>("");
  const [showResolved, setShowResolved] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch(`/api/cutoffs/${cutoffId}`);
    if (!res.ok) return;
    const data = (await res.json()) as { cutoff: CutoffPeriod; dailyRecords: EnrichedDaily[] };
    setCutoff(data.cutoff);
    const excRows = data.dailyRecords.filter((r) => r.exceptionType !== "NONE");
    setRows(excRows);
    const next: Record<
      string,
      { timeIn: string; timeOut: string; leaveStatus: LeaveStatus; note: string }
    > = {};
    excRows.forEach((r) => {
      next[r.id] = {
        timeIn: r.timeIn || r.shiftStart || "08:00",
        timeOut: r.timeOut || r.shiftEnd || "17:00",
        leaveStatus: r.leaveStatus,
        note: r.resolutionNote || "",
      };
    });
    setEdits(next);
  }, [cutoffId]);

  useEffect(() => {
    load();
  }, [load]);

  async function resolvePunch(r: EnrichedDaily) {
    setSavingId(r.id);
    const e = edits[r.id];
    await fetch(`/api/attendance/${r.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timeIn: e.timeIn,
        timeOut: e.timeOut,
        exceptionResolved: true,
        resolutionNote: e.note || "Manual HR punch completion",
      }),
    });
    setSavingId("");
    await load();
  }

  async function tagLeave(r: EnrichedDaily, leaveStatus: LeaveStatus) {
    setSavingId(r.id);
    const e = edits[r.id];
    await fetch(`/api/attendance/${r.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        timeIn: null,
        timeOut: null,
        leaveStatus,
        exceptionResolved: true,
        resolutionNote: e?.note || `Tagged as ${leaveStatus}`,
      }),
    });
    setSavingId("");
    await load();
  }

  async function acknowledgeSite(r: EnrichedDaily) {
    setSavingId(r.id);
    const e = edits[r.id];
    await fetch(`/api/attendance/${r.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        exceptionResolved: true,
        resolutionNote: e?.note || "Verified OUT SA SITE attendance",
      }),
    });
    setSavingId("");
    await load();
  }

  const visible = rows.filter((r) => (showResolved ? true : !r.exceptionResolved));
  const isLocked = cutoff?.status === "LOCKED";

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
          <h1 className="text-2xl font-bold text-slate-900">Exceptions &amp; Paid Leave Queue</h1>
          <p className="text-sm text-slate-500">
            Resolve missing IN/OUT punches, verify <span className="font-semibold">OUT SA SITE</span>{" "}
            field logs, and tag absences as Paid Leave (VL / SL / OB) or Unpaid before locking the cutoff.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 px-3 py-2 rounded-lg cursor-pointer">
          <input
            type="checkbox"
            checked={showResolved}
            onChange={(e) => setShowResolved(e.target.checked)}
          />
          Show resolved exceptions ({rows.filter((r) => r.exceptionResolved).length})
        </label>
      </div>

      <div className="space-y-3">
        {visible.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-slate-500 text-sm">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" />
            All exceptions for this cutoff are resolved!
          </div>
        ) : (
          visible.map((r) => {
            const e = edits[r.id] || {
              timeIn: r.timeIn || r.shiftStart,
              timeOut: r.timeOut || r.shiftEnd,
              leaveStatus: r.leaveStatus,
              note: r.resolutionNote || "",
            };
            return (
              <div
                key={r.id}
                className={`bg-white rounded-xl border p-4 flex flex-wrap items-center justify-between gap-4 ${
                  r.exceptionResolved ? "border-emerald-200 bg-emerald-50/20" : "border-slate-200"
                }`}
              >
                <div className="min-w-[220px]">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-700">{r.date}</span>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        r.exceptionType === "SITE_FLAG"
                          ? "bg-sky-50 text-sky-800 border border-sky-200"
                          : r.exceptionType === "UNEXCUSED_ABSENCE"
                          ? "bg-amber-50 text-amber-800 border border-amber-200"
                          : "bg-rose-50 text-rose-800 border border-rose-200"
                      }`}
                    >
                      {r.exceptionType.replace(/_/g, " ")}
                    </span>
                    {r.exceptionResolved && (
                      <span className="text-[11px] font-semibold text-emerald-700">Resolved</span>
                    )}
                  </div>
                  <div className="font-bold text-slate-900 mt-1">{r.employeeName}</div>
                  <div className="text-xs text-slate-500">
                    {r.employeeCode} · Shift {r.shiftStart}–{r.shiftEnd} · Recorded IN:{" "}
                    <span className="font-mono">{r.timeIn || "MISSING"}</span> / OUT:{" "}
                    <span className="font-mono">{r.timeOut || "MISSING"}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {(r.exceptionType === "MISSING_IN" ||
                    r.exceptionType === "MISSING_OUT" ||
                    r.exceptionType === "DUPLICATE_PUNCH") && (
                    <>
                      <input
                        type="time"
                        disabled={isLocked}
                        value={e.timeIn}
                        onChange={(ev) =>
                          setEdits((p) => ({ ...p, [r.id]: { ...e, timeIn: ev.target.value } }))
                        }
                        className="px-2 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                      <span className="text-xs text-slate-400">to</span>
                      <input
                        type="time"
                        disabled={isLocked}
                        value={e.timeOut}
                        onChange={(ev) =>
                          setEdits((p) => ({ ...p, [r.id]: { ...e, timeOut: ev.target.value } }))
                        }
                        className="px-2 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                      />
                      <input
                        type="text"
                        disabled={isLocked}
                        placeholder="HR note..."
                        value={e.note}
                        onChange={(ev) =>
                          setEdits((p) => ({ ...p, [r.id]: { ...e, note: ev.target.value } }))
                        }
                        className="w-40 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                      <button
                        disabled={isLocked || savingId === r.id}
                        onClick={() => resolvePunch(r)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
                      >
                        <Save className="w-3.5 h-3.5" />
                        Save Punch
                      </button>
                    </>
                  )}

                  {r.exceptionType === "UNEXCUSED_ABSENCE" && (
                    <>
                      <button
                        disabled={isLocked || savingId === r.id}
                        onClick={() => tagLeave(r, "PAID_VL")}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
                      >
                        Paid VL
                      </button>
                      <button
                        disabled={isLocked || savingId === r.id}
                        onClick={() => tagLeave(r, "PAID_SL")}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
                      >
                        Paid SL
                      </button>
                      <button
                        disabled={isLocked || savingId === r.id}
                        onClick={() => tagLeave(r, "PAID_OB")}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-700 hover:bg-sky-800 text-white cursor-pointer"
                      >
                        Official Business (OB)
                      </button>
                      <button
                        disabled={isLocked || savingId === r.id}
                        onClick={() => tagLeave(r, "UNPAID_ABSENT")}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-700 hover:bg-rose-800 text-white cursor-pointer"
                      >
                        Mark Unpaid Absent
                      </button>
                    </>
                  )}

                  {r.exceptionType === "SITE_FLAG" && (
                    <>
                      <input
                        type="text"
                        disabled={isLocked}
                        placeholder="Site verification note..."
                        value={e.note}
                        onChange={(ev) =>
                          setEdits((p) => ({ ...p, [r.id]: { ...e, note: ev.target.value } }))
                        }
                        className="w-48 px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg"
                      />
                      <button
                        disabled={isLocked || savingId === r.id}
                        onClick={() => acknowledgeSite(r)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-700 hover:bg-sky-800 text-white cursor-pointer"
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        Verify Site Punch
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </AppShell>
  );
}
