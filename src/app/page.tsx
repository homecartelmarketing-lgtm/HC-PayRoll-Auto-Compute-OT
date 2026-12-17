"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AppShell } from "@/components/AppShell";
import type { CutoffHalf, CutoffPeriod, EmployeeCutoffSummary } from "@/lib/types";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Lock,
  Plus,
  RefreshCw,
  Unlock,
} from "lucide-react";

interface CutoffListItem extends CutoffPeriod {
  totals: {
    employees: number;
    totalPayable: number;
    totalOtPay: number;
    approvedOtHours: number;
    pendingOtCount: number;
    openExceptionsCount: number;
    siteDaysCount: number;
  };
}

interface CutoffDetailResponse {
  cutoff: CutoffPeriod;
  summaries: EmployeeCutoffSummary[];
  unmatchedPunches: { id: string; rawEmployeeIdentifier: string; punchDate: string }[];
  lastSyncAt: string | null;
  lastSyncStatus: string;
}

function peso(n: number): string {
  return `₱${n.toLocaleString("en-PH", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function DashboardPage() {
  const [cutoffs, setCutoffs] = useState<CutoffListItem[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [detail, setDetail] = useState<CutoffDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string>("");
  const [banner, setBanner] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Create Cutoff Modal state
  const [showCreate, setShowCreate] = useState(false);
  const [newYear, setNewYear] = useState(2027);
  const [newMonth, setNewMonth] = useState(1);
  const [newHalf, setNewHalf] = useState<CutoffHalf>("FIRST_1_15");
  const [newExpectedDays, setNewExpectedDays] = useState(13);

  const loadList = useCallback(async (preferredId?: string) => {
    const res = await fetch("/api/cutoffs");
    if (!res.ok) return;
    const data = (await res.json()) as { cutoffs: CutoffListItem[] };
    setCutoffs(data.cutoffs);
    const nextId = preferredId || selectedId || data.cutoffs[0]?.id || "";
    if (nextId) {
      setSelectedId(nextId);
    }
    setLoading(false);
  }, [selectedId]);

  const loadDetail = useCallback(async (id: string) => {
    if (!id) return;
    const res = await fetch(`/api/cutoffs/${id}`);
    if (!res.ok) return;
    const data = (await res.json()) as CutoffDetailResponse;
    setDetail(data);
  }, []);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    if (selectedId) {
      loadDetail(selectedId);
    }
  }, [selectedId, loadDetail]);

  async function handleRecompute() {
    if (!selectedId) return;
    setBusyAction("recompute");
    setBanner(null);
    const res = await fetch(`/api/cutoffs/${selectedId}/recompute`, { method: "POST" });
    const data = (await res.json()) as { error?: string };
    setBusyAction("");
    if (!res.ok) {
      setBanner({ type: "err", text: data.error || "Recompute failed" });
      return;
    }
    setBanner({ type: "ok", text: "Cutoff recomputed using latest punches, shifts, and HC-Payroll rules." });
    await Promise.all([loadList(selectedId), loadDetail(selectedId)]);
  }

  async function handleZohoSync() {
    setBusyAction("sync");
    setBanner(null);
    const res = await fetch("/api/zoho/sync", { method: "POST" });
    const data = (await res.json()) as { error?: string; run?: { recordsInserted: number } };
    setBusyAction("");
    if (!res.ok) {
      setBanner({
        type: "err",
        text: `${data.error || "Zoho sync failed"} — Configure OAuth or upload CSV in Zoho Sync & CSV.`,
      });
      return;
    }
    setBanner({
      type: "ok",
      text: `Zoho Forms synced successfully (+${data.run?.recordsInserted ?? 0} new punches).`,
    });
    await Promise.all([loadList(selectedId), loadDetail(selectedId)]);
  }

  async function handleLockToggle(action: "LOCK" | "UNLOCK", force = false) {
    if (!selectedId) return;
    setBusyAction("lock");
    setBanner(null);
    const res = await fetch(`/api/cutoffs/${selectedId}/lock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, force }),
    });
    const data = (await res.json()) as {
      error?: string;
      openExceptions?: number;
      pendingOt?: number;
    };
    setBusyAction("");
    if (!res.ok) {
      setBanner({ type: "err", text: data.error || "Failed to update cutoff status" });
      return;
    }
    setBanner({
      type: "ok",
      text: action === "LOCK" ? "Cutoff locked and ready for payroll release." : "Cutoff unlocked for review.",
    });
    await Promise.all([loadList(selectedId), loadDetail(selectedId)]);
  }

  async function handleCreateCutoff(e: React.FormEvent) {
    e.preventDefault();
    setBusyAction("create");
    const res = await fetch("/api/cutoffs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        year: newYear,
        month: newMonth,
        half: newHalf,
        expectedWorkingDays: newExpectedDays,
      }),
    });
    const data = (await res.json()) as { cutoff?: CutoffPeriod; error?: string };
    setBusyAction("");
    if (!res.ok) {
      setBanner({ type: "err", text: data.error || "Could not create cutoff" });
      return;
    }
    setShowCreate(false);
    setBanner({ type: "ok", text: `Created cutoff ${data.cutoff?.startDate} to ${data.cutoff?.endDate}.` });
    await loadList(data.cutoff?.id);
    if (data.cutoff?.id) await loadDetail(data.cutoff.id);
  }

  const summaries = detail?.summaries ?? [];
  const kpi = summaries.reduce(
    (acc, s) => ({
      totalPayable: acc.totalPayable + s.totalPayable,
      totalBasic: acc.totalBasic + s.basicPay,
      totalOtPay: acc.totalOtPay + s.otPay,
      approvedOtHours: acc.approvedOtHours + s.approvedOtHours,
      pendingOtCount: acc.pendingOtCount + s.pendingOtCount,
      openExceptions: acc.openExceptions + s.openExceptionsCount,
      siteDays: acc.siteDays + s.siteDaysCount,
    }),
    {
      totalPayable: 0,
      totalBasic: 0,
      totalOtPay: 0,
      approvedOtHours: 0,
      pendingOtCount: 0,
      openExceptions: 0,
      siteDays: 0,
    }
  );

  return (
    <AppShell>
      {/* Top Bar */}
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Payroll Cutoff Summary
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Semi-monthly 1–15 &amp; 16–EoM attendance pairing, OT approval, and exact{" "}
            <span className="font-mono text-xs bg-slate-200/70 px-1.5 py-0.5 rounded text-slate-700">
              HC-Payroll
            </span>{" "}
            computation
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Cutoff
          </button>

          <button
            onClick={handleZohoSync}
            disabled={busyAction !== ""}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-teal-700 bg-teal-700 hover:bg-teal-800 disabled:opacity-50 text-white cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busyAction === "sync" ? "animate-spin" : ""}`} />
            Sync Zoho Now
          </button>

          {selectedId && (
            <a
              href={`/api/cutoffs/${selectedId}/export`}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-slate-900 bg-slate-900 hover:bg-slate-800 text-white"
            >
              <Download className="w-3.5 h-3.5" />
              Export Excel (.xlsx)
            </a>
          )}
        </div>
      </div>

      {/* Banner */}
      {banner && (
        <div
          className={`mb-5 px-4 py-3 rounded-xl text-sm flex items-center justify-between border ${
            banner.type === "ok"
              ? "bg-teal-50 border-teal-200 text-teal-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          <span>{banner.text}</span>
          <button
            onClick={() => setBanner(null)}
            className="text-xs font-semibold underline ml-4 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Cutoff Selector Strip */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-6 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {cutoffs.map((c) => {
            const active = c.id === selectedId;
            return (
              <button
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                  active
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <span>
                  {c.startDate} → {c.endDate}
                </span>
                <span
                  className={`ml-2 px-1.5 py-0.5 rounded text-[10px] ${
                    c.status === "LOCKED"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : active
                      ? "bg-white/15 text-slate-200"
                      : "bg-slate-200 text-slate-600"
                  }`}
                >
                  {c.half === "FIRST_1_15" ? "1–15" : "16–EoM"} · {c.status}
                </span>
              </button>
            );
          })}
        </div>

        {detail && (
          <div className="flex flex-wrap items-center gap-2">
            {detail.cutoff.status !== "LOCKED" ? (
              <>
                <button
                  onClick={handleRecompute}
                  disabled={busyAction !== ""}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${busyAction === "recompute" ? "animate-spin" : ""}`} />
                  Recompute
                </button>
                <button
                  onClick={() => handleLockToggle("LOCK", false)}
                  disabled={busyAction !== ""}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" />
                  Lock Cutoff
                </button>
              </>
            ) : (
              <button
                onClick={() => handleLockToggle("UNLOCK")}
                disabled={busyAction !== ""}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-600 hover:bg-amber-700 text-white cursor-pointer"
              >
                <Unlock className="w-3.5 h-3.5" />
                Unlock (Admin)
              </button>
            )}
          </div>
        )}
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            Total Cutoff Payable
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {peso(kpi.totalPayable)}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Basic: {peso(kpi.totalBasic)} · {summaries.length} staff
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">
            Total OT Payout
          </div>
          <div className="text-2xl font-bold text-teal-800 tabular-nums mt-1">
            {peso(kpi.totalOtPay)}
          </div>
          <div className="text-xs text-slate-500 mt-1 tabular-nums">
            {kpi.approvedOtHours.toFixed(2)} approved OT hrs
          </div>
        </div>

        <Link
          href={selectedId ? `/cutoffs/${selectedId}/overtime` : "#"}
          className="bg-white rounded-xl border border-amber-200 hover:border-amber-400 p-4 transition-colors block"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-700">
              Pending OT Queue
            </span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-amber-800 tabular-nums mt-1">
            {kpi.pendingOtCount}
          </div>
          <div className="text-xs text-amber-700 font-medium mt-1">Review &amp; approve OT →</div>
        </Link>

        <Link
          href={selectedId ? `/cutoffs/${selectedId}/exceptions` : "#"}
          className="bg-white rounded-xl border border-rose-200 hover:border-rose-400 p-4 transition-colors block"
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-rose-700">
              Open Exceptions
            </span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-rose-800 tabular-nums mt-1">
            {kpi.openExceptions}
          </div>
          <div className="text-xs text-rose-700 font-medium mt-1">Fix missing punches / leaves →</div>
        </Link>

        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            OUT SA SITE Days
          </div>
          <div className="text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {kpi.siteDays}
          </div>
          <div className="text-xs text-slate-500 mt-1 truncate">
            Sync: {detail?.lastSyncStatus || "—"}
          </div>
        </div>
      </div>

      {/* Action Links Bar */}
      {selectedId && (
        <div className="flex flex-wrap items-center gap-2 mb-4">
          <Link
            href={`/cutoffs/${selectedId}/overtime`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100"
          >
            <Clock className="w-3.5 h-3.5" />
            OT Approval Queue ({kpi.pendingOtCount})
          </Link>
          <Link
            href={`/cutoffs/${selectedId}/exceptions`}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-rose-50 text-rose-900 border border-rose-200 hover:bg-rose-100"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            Exceptions &amp; Leave Queue ({kpi.openExceptions})
          </Link>
        </div>
      )}

      {/* Main Employee Summary Ledger */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900">Employee Cutoff Payroll Register</h2>
            <p className="text-xs text-slate-500">
              Click any employee&apos;s DTR button to open their printable/PDF daily attendance &amp; OT breakdown.
            </p>
          </div>
          {detail?.cutoff.status === "LOCKED" && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Cutoff Locked
            </span>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-600">
                <th className="py-3 px-4">Employee</th>
                <th className="py-3 px-3">Rate / EEMR</th>
                <th className="py-3 px-3 text-right">Days</th>
                <th className="py-3 px-3 text-right">Reg Hrs</th>
                <th className="py-3 px-3 text-right">Late / UT</th>
                <th className="py-3 px-3 text-right">Absent / VL</th>
                <th className="py-3 px-3 text-right">Appr OT Hrs</th>
                <th className="py-3 px-3 text-right">Basic Pay</th>
                <th className="py-3 px-3 text-right">OT Pay</th>
                <th className="py-3 px-3 text-right">Hol / ND / COLA</th>
                <th className="py-3 px-4 text-right">Total Payable</th>
                <th className="py-3 px-4 text-right">DTR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-slate-400">
                    Loading payroll register…
                  </td>
                </tr>
              ) : summaries.length === 0 ? (
                <tr>
                  <td colSpan={12} className="py-10 text-center text-slate-400">
                    No active employees found for this cutoff.
                  </td>
                </tr>
              ) : (
                summaries.map((s) => (
                  <tr key={s.employeeId} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-900">{s.fullName}</div>
                      <div className="text-xs text-slate-500 flex items-center gap-1.5">
                        <span className="font-mono">{s.employeeCode}</span>
                        <span>·</span>
                        <span>{s.department}</span>
                        {s.siteDaysCount > 0 && (
                          <span className="px-1.5 py-0.2 rounded bg-sky-50 text-sky-700 border border-sky-200 text-[10px] font-semibold">
                            {s.siteDaysCount} site
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs tabular-nums">
                      <div className="font-medium text-slate-800">
                        {s.salaryType === "M" ? `${peso(s.salary)}/mo` : `${peso(s.salary)}/day`}
                      </div>
                      <div className="text-slate-500">
                        Daily {peso(s.dailyRate)} {s.salaryType === "M" ? `· EEMR ${s.eemr}` : ""}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-medium">{s.daysWorked}</td>
                    <td className="py-3 px-3 text-right tabular-nums">{s.regularHours.toFixed(2)}</td>
                    <td className="py-3 px-3 text-right tabular-nums text-xs">
                      <span className={s.tardinessMinutes + s.undertimeMinutes > 0 ? "text-rose-700 font-semibold" : "text-slate-400"}>
                        {s.tardinessMinutes}m / {s.undertimeMinutes}m
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-xs">
                      <span className={s.absentDays > 0 ? "text-rose-700 font-semibold" : "text-slate-500"}>
                        {s.absentDays.toFixed(1)}d
                      </span>
                      <span className="text-slate-400"> / {s.paidLeaveDays.toFixed(1)}d</span>
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      <div className="font-semibold text-teal-800">{s.approvedOtHours.toFixed(2)}h</div>
                      {s.pendingOtCount > 0 && (
                        <div className="text-[10px] text-amber-700 font-medium">
                          +{s.pendingOtCount} pending
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-mono text-xs">
                      {peso(s.basicPay)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-mono text-xs font-semibold text-teal-800">
                      {peso(s.otPay)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums font-mono text-xs text-slate-700">
                      {peso(s.ndAndHolidayPremiumPay + s.paidLeavePay + s.colaPay)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-mono text-sm font-bold text-slate-900">
                      {peso(s.totalPayable)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <Link
                        href={`/cutoffs/${selectedId}/dtr/${s.employeeId}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        DTR / PDF
                      </Link>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Cutoff Modal */}
      {showCreate && (
        <div className="fixed inset-0 bg-slate-950/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={handleCreateCutoff}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900">Create Semi-Monthly Cutoff</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Year</label>
                <input
                  type="number"
                  value={newYear}
                  onChange={(e) => setNewYear(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Month (1–12)</label>
                <input
                  type="number"
                  min={1}
                  max={12}
                  value={newMonth}
                  onChange={(e) => setNewMonth(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Cutoff Half</label>
              <select
                value={newHalf}
                onChange={(e) => setNewHalf(e.target.value as CutoffHalf)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              >
                <option value="FIRST_1_15">1st – 15th</option>
                <option value="SECOND_16_EOM">16th – End of Month (28/29/30/31)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Expected Working Days (HC-Payroll Half Factor)
              </label>
              <input
                type="number"
                step="0.5"
                value={newExpectedDays}
                onChange={(e) => setNewExpectedDays(Number(e.target.value))}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyAction === "create"}
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
              >
                Create Cutoff
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
