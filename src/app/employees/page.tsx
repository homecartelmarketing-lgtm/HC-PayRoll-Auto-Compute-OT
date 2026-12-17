"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import type { EemrDivisor, Employee, EmployeeSalaryRate, SalaryType, Shift } from "@/lib/types";
import { Plus, UserPlus } from "lucide-react";

interface EnrichedEmployee extends Employee {
  shift: Shift | null;
  currentRate: EmployeeSalaryRate | null;
  dailyRate: number;
}

const EEMR_OPTIONS: EemrDivisor[] = [365, 360, 313, 312, 310, 261, 258];

export default function EmployeesPage() {
  const [employees, setEmployees] = useState<EnrichedEmployee[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [msg, setMsg] = useState("");
  const [showAddEmp, setShowAddEmp] = useState(false);
  const [showAddShift, setShowAddShift] = useState(false);

  // Add employee form
  const [empForm, setEmpForm] = useState({
    employeeCode: "",
    fullName: "",
    email: "",
    department: "Operations",
    position: "Staff",
    shiftId: "",
    salaryType: "D" as SalaryType,
    eemr: 313 as EemrDivisor,
    salary: 750,
    cola: 0,
    mwe: false,
  });

  // Add shift form
  const [shiftForm, setShiftForm] = useState({
    code: "",
    name: "",
    startTime: "08:00",
    endTime: "17:00",
    breakMinutes: 60,
    workDays: [1, 2, 3, 4, 5],
    isOvernight: false,
  });

  const load = useCallback(async () => {
    const res = await fetch("/api/employees");
    if (!res.ok) return;
    const data = (await res.json()) as { employees: EnrichedEmployee[]; shifts: Shift[] };
    setEmployees(data.employees);
    setShifts(data.shifts);
    setEmpForm((prev) => ({ ...prev, shiftId: prev.shiftId || data.shifts[0]?.id || "" }));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function submitEmployee(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const res = await fetch("/api/employees", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(empForm),
    });
    const d = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMsg(d.error || "Failed to add employee");
      return;
    }
    setShowAddEmp(false);
    setEmpForm({
      employeeCode: "",
      fullName: "",
      email: "",
      department: "Operations",
      position: "Staff",
      shiftId: shifts[0]?.id || "",
      salaryType: "D",
      eemr: 313,
      salary: 750,
      cola: 0,
      mwe: false,
    });
    setMsg("Employee added and open cutoffs recomputed.");
    await load();
  }

  async function submitShift(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    const res = await fetch("/api/shifts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(shiftForm),
    });
    const d = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMsg(d.error || "Failed to add shift");
      return;
    }
    setShowAddShift(false);
    setMsg("Shift schedule created.");
    await load();
  }

  function toggleWorkDay(day: number) {
    setShiftForm((prev) => ({
      ...prev,
      workDays: prev.workDays.includes(day)
        ? prev.workDays.filter((d) => d !== day)
        : [...prev.workDays, day].sort(),
    }));
  }

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Employees &amp; Shift Masterlist</h1>
          <p className="text-sm text-slate-500">
            Configure per-employee schedules, Daily vs. Monthly salary rates, EEMR divisors, COLA, and MWE flags.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowAddShift(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Shift
          </button>
          <button
            onClick={() => setShowAddEmp(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            Add Employee
          </button>
        </div>
      </div>

      {msg && (
        <div className="mb-4 px-4 py-2.5 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-xs font-medium">
          {msg}
        </div>
      )}

      {/* Employees Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden mb-6">
        <div className="px-5 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
          Active Staff ({employees.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase text-slate-600">
                <th className="py-3 px-4">Code / Name</th>
                <th className="py-3 px-3">Department / Position</th>
                <th className="py-3 px-3">Shift Schedule</th>
                <th className="py-3 px-3">Salary Type</th>
                <th className="py-3 px-3 text-right">Base Rate</th>
                <th className="py-3 px-3 text-right">EEMR</th>
                <th className="py-3 px-3 text-right">Daily Equiv</th>
                <th className="py-3 px-3 text-right">COLA</th>
                <th className="py-3 px-4">MWE</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {employees.map((e) => (
                <tr key={e.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{e.fullName}</div>
                    <div className="text-xs text-slate-500 font-mono">
                      {e.employeeCode} {e.email ? `· ${e.email}` : ""}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-xs">
                    <div className="font-medium text-slate-800">{e.department}</div>
                    <div className="text-slate-500">{e.position}</div>
                  </td>
                  <td className="py-3 px-3 text-xs">
                    <div className="font-mono font-semibold text-slate-800">{e.shift?.code}</div>
                    <div className="text-slate-500">
                      {e.shift?.startTime}–{e.shift?.endTime} ({e.shift?.breakMinutes}m break)
                    </div>
                  </td>
                  <td className="py-3 px-3 text-xs font-semibold">
                    {e.currentRate?.salaryType === "M" ? "Monthly (M)" : "Daily (D)"}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs tabular-nums">
                    ₱{(e.currentRate?.salary ?? 0).toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs">{e.currentRate?.eemr ?? 313}</td>
                  <td className="py-3 px-3 text-right font-mono text-xs font-semibold text-teal-800">
                    ₱{e.dailyRate.toLocaleString("en-PH", { minimumFractionDigits: 2 })}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-xs">
                    ₱{(e.currentRate?.cola ?? 0).toFixed(2)}
                  </td>
                  <td className="py-3 px-4 text-xs">
                    {e.currentRate?.mwe ? (
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 font-semibold">
                        MWE
                      </span>
                    ) : (
                      <span className="text-slate-400">Taxable</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Shifts Cards */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h2 className="text-sm font-bold text-slate-900 mb-3">Configured Shift Schedules</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {shifts.map((s) => (
            <div key={s.id} className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
              <div className="font-mono text-xs font-bold text-teal-800">{s.code}</div>
              <div className="text-sm font-semibold text-slate-900 mt-0.5">{s.name}</div>
              <div className="text-xs text-slate-600 mt-1 font-mono">
                {s.startTime} – {s.endTime} · {s.breakMinutes}m break
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Workdays: {s.workDays.map((d) => ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d]).join(", ")}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Add Employee Modal */}
      {showAddEmp && (
        <div className="fixed inset-0 bg-slate-950/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={submitEmployee}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg p-6 space-y-3"
          >
            <h3 className="text-base font-bold text-slate-900">Add Employee</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Employee Code</label>
                <input
                  required
                  placeholder="HC-006"
                  value={empForm.employeeCode}
                  onChange={(e) => setEmpForm({ ...empForm, employeeCode: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  required
                  placeholder="Juan Dela Cruz"
                  value={empForm.fullName}
                  onChange={(e) => setEmpForm({ ...empForm, fullName: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  value={empForm.email}
                  onChange={(e) => setEmpForm({ ...empForm, email: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Shift</label>
                <select
                  value={empForm.shiftId}
                  onChange={(e) => setEmpForm({ ...empForm, shiftId: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  {shifts.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} ({s.startTime}–{s.endTime})
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Salary Type</label>
                <select
                  value={empForm.salaryType}
                  onChange={(e) => setEmpForm({ ...empForm, salaryType: e.target.value as SalaryType })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  <option value="D">Daily (D)</option>
                  <option value="M">Monthly (M)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Salary (₱)</label>
                <input
                  type="number"
                  required
                  value={empForm.salary}
                  onChange={(e) => setEmpForm({ ...empForm, salary: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">EEMR Divisor</label>
                <select
                  value={empForm.eemr}
                  onChange={(e) => setEmpForm({ ...empForm, eemr: Number(e.target.value) as EemrDivisor })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                >
                  {EEMR_OPTIONS.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Daily COLA (₱)</label>
                <input
                  type="number"
                  value={empForm.cola}
                  onChange={(e) => setEmpForm({ ...empForm, cola: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 mt-4">
                <input
                  type="checkbox"
                  checked={empForm.mwe}
                  onChange={(e) => setEmpForm({ ...empForm, mwe: e.target.checked })}
                />
                Minimum Wage Earner (MWE)
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setShowAddEmp(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white cursor-pointer"
              >
                Save Employee
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Shift Modal */}
      {showAddShift && (
        <div className="fixed inset-0 bg-slate-950/50 flex items-center justify-center p-4 z-50">
          <form
            onSubmit={submitShift}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md p-6 space-y-3"
          >
            <h3 className="text-base font-bold text-slate-900">Create Shift Schedule</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Code</label>
                <input
                  required
                  placeholder="MID-10-7"
                  value={shiftForm.code}
                  onChange={(e) => setShiftForm({ ...shiftForm, code: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Break (mins)</label>
                <input
                  type="number"
                  value={shiftForm.breakMinutes}
                  onChange={(e) => setShiftForm({ ...shiftForm, breakMinutes: Number(e.target.value) })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Name</label>
              <input
                required
                placeholder="Mid Shift 10AM-7PM"
                value={shiftForm.name}
                onChange={(e) => setShiftForm({ ...shiftForm, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Start Time</label>
                <input
                  type="time"
                  value={shiftForm.startTime}
                  onChange={(e) => setShiftForm({ ...shiftForm, startTime: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">End Time</label>
                <input
                  type="time"
                  value={shiftForm.endTime}
                  onChange={(e) => setShiftForm({ ...shiftForm, endTime: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Workdays</label>
              <div className="flex flex-wrap gap-1.5">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((lbl, idx) => (
                  <button
                    type="button"
                    key={lbl}
                    onClick={() => toggleWorkDay(idx)}
                    className={`px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer ${
                      shiftForm.workDays.includes(idx)
                        ? "bg-teal-700 text-white border-teal-700"
                        : "bg-slate-50 text-slate-600 border-slate-200"
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={shiftForm.isOvernight}
                onChange={(e) => setShiftForm({ ...shiftForm, isOvernight: e.target.checked })}
              />
              Overnight shift (crosses midnight)
            </label>
            <div className="flex justify-end gap-2 pt-3">
              <button
                type="button"
                onClick={() => setShowAddShift(false)}
                className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 text-white cursor-pointer"
              >
                Create Shift
              </button>
            </div>
          </form>
        </div>
      )}
    </AppShell>
  );
}
