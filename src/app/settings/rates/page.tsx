"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import type { CompanyPolicy, DayTypeRateSet, Holiday, HolidayType } from "@/lib/types";
import { Plus, Save, Trash2 } from "lucide-react";

export default function RatesAndHolidaysPage() {
  const [policy, setPolicy] = useState<CompanyPolicy | null>(null);
  const [rateSet, setRateSet] = useState<DayTypeRateSet | null>(null);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [msg, setMsg] = useState("");

  const [newHoliday, setNewHoliday] = useState({
    date: "2027-01-01",
    name: "New Year's Day",
    holidayType: "REGULAR" as HolidayType,
  });

  const load = useCallback(async () => {
    const [pRes, rRes, hRes] = await Promise.all([
      fetch("/api/settings/policy"),
      fetch("/api/settings/rates"),
      fetch("/api/settings/holidays"),
    ]);
    if (pRes.ok) {
      const d = (await pRes.json()) as { policy: CompanyPolicy };
      setPolicy(d.policy);
    }
    if (rRes.ok) {
      const d = (await rRes.json()) as { rateSets: DayTypeRateSet[] };
      setRateSet(d.rateSets[0] || null);
    }
    if (hRes.ok) {
      const d = (await hRes.json()) as { holidays: Holiday[] };
      setHolidays(d.holidays);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function savePolicy() {
    if (!policy) return;
    const res = await fetch("/api/settings/policy", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(policy),
    });
    if (res.ok) setMsg("Company policy saved & open cutoffs recomputed.");
  }

  async function saveRates() {
    if (!rateSet) return;
    const res = await fetch("/api/settings/rates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        rateSetId: rateSet.id,
        details: rateSet.details.map((d) => ({
          dayTypeCode: d.dayTypeCode,
          rateValue: d.rateValue,
        })),
      }),
    });
    if (res.ok) setMsg("44-Code HC-Payroll Day-Type Rate matrix saved.");
  }

  async function addHoliday(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/settings/holidays", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newHoliday),
    });
    if (res.ok) {
      setMsg(`Holiday saved: ${newHoliday.date} (${newHoliday.name})`);
      await load();
    }
  }

  async function deleteHoliday(id: string) {
    await fetch(`/api/settings/holidays?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    await load();
  }

  function updateRate(code: number, value: number) {
    if (!rateSet) return;
    setRateSet({
      ...rateSet,
      details: rateSet.details.map((d) =>
        d.dayTypeCode === code ? { ...d, rateValue: value } : d
      ),
    });
  }

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">
          HC-Payroll Policy, 44-Code Rates &amp; Holiday Calendar
        </h1>
        <p className="text-sm text-slate-500">
          Direct equivalents of <span className="font-mono text-xs">frmRFDayTypeRate</span>,{" "}
          <span className="font-mono text-xs">frmRFDefaultAttendance</span>, and company policy flags.
        </p>
      </div>

      {msg && (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-xs font-medium">
          {msg}
        </div>
      )}

      {/* Company Policy */}
      {policy && (
        <div className="bg-white rounded-xl border border-slate-200 p-5 mb-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-bold text-slate-900">Company Policy &amp; Cutoff Rules</h2>
            <button
              onClick={savePolicy}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save Policy
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Standard Hours/Day</label>
              <input
                type="number"
                value={policy.standardWorkHours}
                onChange={(e) => setPolicy({ ...policy, standardWorkHours: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Late Grace (mins)</label>
              <input
                type="number"
                value={policy.lateGraceMinutes}
                onChange={(e) => setPolicy({ ...policy, lateGraceMinutes: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">OT Min Threshold (mins)</label>
              <input
                type="number"
                value={policy.otMinThresholdMinutes}
                onChange={(e) => setPolicy({ ...policy, otMinThresholdMinutes: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Monthly Min Days</label>
              <input
                type="number"
                value={policy.monthlyRateMinimumDays}
                onChange={(e) => setPolicy({ ...policy, monthlyRateMinimumDays: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Default 1st Half Days</label>
              <input
                type="number"
                value={policy.defaultFirstHalfDays}
                onChange={(e) => setPolicy({ ...policy, defaultFirstHalfDays: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Default 2nd Half Days</label>
              <input
                type="number"
                value={policy.defaultSecondHalfDays}
                onChange={(e) => setPolicy({ ...policy, defaultSecondHalfDays: Number(e.target.value) })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 mt-5">
              <input
                type="checkbox"
                checked={policy.flagOutSaSite}
                onChange={(e) => setPolicy({ ...policy, flagOutSaSite: e.target.checked })}
              />
              Flag OUT SA SITE punches
            </label>
            <label className="inline-flex items-center gap-2 font-semibold text-slate-700 mt-5">
              <input
                type="checkbox"
                checked={policy.monthOtEnabled}
                onChange={(e) => setPolicy({ ...policy, monthOtEnabled: e.target.checked })}
              />
              Monthly Staff OT Enabled
            </label>
          </div>
        </div>
      )}

      {/* Holiday Calendar */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 mb-6">
        <h2 className="text-sm font-bold text-slate-900 mb-3">Philippine Holiday Calendar</h2>
        <form onSubmit={addHoliday} className="flex flex-wrap gap-2 mb-4">
          <input
            type="date"
            required
            value={newHoliday.date}
            onChange={(e) => setNewHoliday({ ...newHoliday, date: e.target.value })}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg font-mono"
          />
          <input
            type="text"
            required
            placeholder="Holiday name"
            value={newHoliday.name}
            onChange={(e) => setNewHoliday({ ...newHoliday, name: e.target.value })}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg w-56"
          />
          <select
            value={newHoliday.holidayType}
            onChange={(e) => setNewHoliday({ ...newHoliday, holidayType: e.target.value as HolidayType })}
            className="px-3 py-1.5 text-xs border border-slate-300 rounded-lg"
          >
            <option value="SPECIAL">Special Non-Working</option>
            <option value="REGULAR">Regular Holiday</option>
            <option value="DOUBLE">Double Holiday</option>
            <option value="REGULAR_SPECIAL">Regular + Special</option>
          </select>
          <button
            type="submit"
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 text-white cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Holiday
          </button>
        </form>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {holidays.map((h) => (
            <div
              key={h.id}
              className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-xs"
            >
              <div>
                <div className="font-mono font-bold text-slate-800">{h.date}</div>
                <div className="text-slate-600">
                  {h.name} · <span className="font-semibold text-teal-800">{h.holidayType}</span>
                </div>
              </div>
              <button
                onClick={() => deleteHoliday(h.id)}
                className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 44-Code Day-Type Rate Matrix */}
      {rateSet && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-900">{rateSet.label}</h2>
              <p className="text-xs text-slate-500">
                Effective {rateSet.effectiveDate} · Exact 44 codes matching{" "}
                <span className="font-mono">Day_Type_Rate_Detail</span>
              </p>
            </div>
            <button
              onClick={saveRates}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              Save 44-Code Matrix
            </button>
          </div>
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {rateSet.details.map((d) => (
              <div
                key={d.dayTypeCode}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50/70 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono font-bold text-teal-800 mr-1.5">#{d.dayTypeCode}</span>
                  <span className="text-slate-700 truncate">{d.label}</span>
                </div>
                <input
                  type="number"
                  step="0.001"
                  value={d.rateValue}
                  onChange={(e) => updateRate(d.dayTypeCode, Number(e.target.value))}
                  className="w-20 px-2 py-1 text-right font-mono bg-white border border-slate-300 rounded"
                />
              </div>
            ))}
          </div>
        </div>
      )}
    </AppShell>
  );
}
