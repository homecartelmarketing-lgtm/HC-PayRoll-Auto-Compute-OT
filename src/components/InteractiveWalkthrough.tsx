"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Lock,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  SkipBack,
  SkipForward,
} from "lucide-react";

interface SceneDef {
  id: number;
  shortTitle: string;
  tag: string;
  headline: string;
  narration: string;
  actionHref: string;
  actionLabel: string;
  // Guided cursor coordinates in % of the 640x360 logical stage
  cursorStart: { x: number; y: number };
  cursorTarget: { x: number; y: number };
}

const SCENES: SceneDef[] = [
  {
    id: 0,
    shortTitle: "1. Sync Zoho",
    tag: "Step 1 of 5 · Pull Attendance",
    headline: "Click 'Sync Zoho Now' to pull real AttendanceForm records",
    narration:
      "Isang click lang sa Sync Zoho Now — automatic nang hihilahin ang Time In at Time Out mula sa Zoho AttendanceForm at ipapares kada empleyado kada araw.",
    actionHref: "/settings/zoho",
    actionLabel: "Open Zoho Sync",
    cursorStart: { x: 26, y: 70 },
    cursorTarget: { x: 74, y: 15 },
  },
  {
    id: 1,
    shortTitle: "2. Pick Cutoff",
    tag: "Step 2 of 5 · Semi-Monthly Period",
    headline: "Select 1–15 or 16–31 cutoff to view everyone's totals",
    narration:
      "Piliin kung 1–15 o 16–EoM cutoff ang pino-process mo. Automatic nang makikita ang Days Worked, Late/UT, OUT SA SITE days, at estimated Total Payable.",
    actionHref: "/",
    actionLabel: "Open Dashboard",
    cursorStart: { x: 72, y: 18 },
    cursorTarget: { x: 40, y: 29 },
  },
  {
    id: 2,
    shortTitle: "3. Fix Exceptions",
    tag: "Step 3 of 5 · Exceptions & Leaves",
    headline: "Complete missing IN/OUT punches or tag Paid VL / SL / OB",
    narration:
      "Kung may empleyadong isang beses lang nag-submit (Missing IN/OUT) o naka-leave, i-enter lang ang tamang oras o pindutin ang Paid VL / SL sa Exceptions Queue.",
    actionHref: "/",
    actionLabel: "View Exceptions",
    cursorStart: { x: 38, y: 32 },
    cursorTarget: { x: 76, y: 63 },
  },
  {
    id: 3,
    shortTitle: "4. Approve OT",
    tag: "Step 4 of 5 · Overtime Approval",
    headline: "Review detected OT past shift end and click 'Approve'",
    narration:
      "Lahat ng lampas 30 mins after shift end ay pumapasok sa OT Queue. I-edit ang approved hours kung kailangan, tapos click Approve para pumasok ang bayad sa OT Pay (1.25× / Holiday rates).",
    actionHref: "/",
    actionLabel: "View OT Queue",
    cursorStart: { x: 72, y: 60 },
    cursorTarget: { x: 79, y: 66 },
  },
  {
    id: 4,
    shortTitle: "5. Lock & Export",
    tag: "Step 5 of 5 · Final Payroll Output",
    headline: "Lock the cutoff and download Excel (.xlsx) + Printable PDF DTR",
    narration:
      "Pag 0 na ang Exceptions at Pending OT, click Lock Cutoff tapos Export Excel (.xlsx) para makuha ang buong Payroll Summary, HC-Payroll Import sheet, at individual DTRs.",
    actionHref: "/",
    actionLabel: "Export Payroll",
    cursorStart: { x: 64, y: 30 },
    cursorTarget: { x: 86, y: 15 },
  },
];

const SCENE_DURATION_MS = 5200;

export function InteractiveWalkthrough() {
  const [sceneIdx, setSceneIdx] = useState(0);
  // phase: 0 = cursor approaching target, 1 = cursor click press, 2 = post-click result state
  const [phase, setPhase] = useState<0 | 1 | 2>(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [progressKey, setProgressKey] = useState(0);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setReducedMotion(mq.matches);
      if (mq.matches) {
        setIsPlaying(false);
        setPhase(2);
      }
    };
    sync();
    mq.addEventListener?.("change", sync);
    return () => mq.removeEventListener?.("change", sync);
  }, []);

  useEffect(() => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];

    if (reducedMotion) {
      setPhase(2);
      return;
    }

    setPhase(0);
    setProgressKey((k) => k + 1);

    const t1 = window.setTimeout(() => setPhase(1), 1350);
    const t2 = window.setTimeout(() => setPhase(2), 1650);
    timersRef.current.push(t1, t2);

    if (isPlaying) {
      const tNext = window.setTimeout(() => {
        setSceneIdx((prev) => (prev + 1) % SCENES.length);
      }, SCENE_DURATION_MS);
      timersRef.current.push(tNext);
    }

    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, [sceneIdx, isPlaying, reducedMotion]);

  const scene = SCENES[sceneIdx];
  const cursorPos = phase === 0 ? scene.cursorStart : scene.cursorTarget;

  function goToScene(idx: number) {
    setSceneIdx((idx + SCENES.length) % SCENES.length);
  }

  return (
    <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm mb-8">
      {/* Top Player Control Bar */}
      <div className="px-5 py-3.5 bg-slate-950 text-white flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="px-2 py-0.5 rounded bg-teal-600 text-[10px] font-bold uppercase tracking-wider">
            Animated Demo
          </span>
          <span className="text-xs font-semibold text-slate-200">{scene.tag}</span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => goToScene(sceneIdx - 1)}
            aria-label="Previous step"
            className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <SkipBack className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-teal-600 hover:bg-teal-500 text-xs font-semibold text-white cursor-pointer"
          >
            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{isPlaying ? "Pause" : "Play"}</span>
          </button>
          <button
            type="button"
            onClick={() => goToScene(sceneIdx + 1)}
            aria-label="Next step"
            className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <SkipForward className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setSceneIdx(0);
              setIsPlaying(true);
            }}
            aria-label="Restart walkthrough"
            className="p-1.5 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Animated Progress Bar (GPU scaleX only) */}
      <div className="h-1 bg-slate-800 overflow-hidden">
        {isPlaying && !reducedMotion ? (
          <div
            key={progressKey}
            className="h-full bg-teal-400 origin-left walkthrough-progress"
            style={{ animationDuration: `${SCENE_DURATION_MS}ms` }}
          />
        ) : (
          <div
            className="h-full bg-teal-500 origin-left transition-transform duration-300"
            style={{ transform: `scaleX(${(sceneIdx + 1) / SCENES.length})` }}
          />
        )}
      </div>

      {/* Simulated Mini-App Interactive Viewport */}
      <div className="relative bg-slate-100 p-4 sm:p-6 overflow-hidden select-none">
        <div className="relative mx-auto max-w-4xl rounded-xl border border-slate-300 bg-[#f6f7f9] shadow-lg overflow-hidden">
          {/* Fake Browser Chrome */}
          <div className="bg-slate-900 px-3.5 py-2 flex items-center justify-between text-[11px] text-slate-400">
            <div className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" />
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" />
            </div>
            <div className="font-mono text-[10px] text-slate-300 bg-slate-800 px-3 py-0.5 rounded">
              payroll-web.up.railway.app
              {sceneIdx === 2
                ? "/cutoffs/dec-1-15/exceptions"
                : sceneIdx === 3
                ? "/cutoffs/dec-1-15/overtime"
                : "/"}
            </div>
            <span className="text-[10px] text-teal-400 font-semibold">Live Preview</span>
          </div>

          {/* Mini-App Body (Fixed aspect canvas for accurate cursor coordinates) */}
          <div className="relative flex min-h-[340px] sm:min-h-[370px]">
            {/* Mini Sidebar */}
            <div className="hidden sm:flex w-40 shrink-0 bg-slate-950 text-slate-300 flex-col p-3 gap-1.5 text-[11px]">
              <div className="flex items-center gap-2 pb-2.5 mb-1 border-b border-slate-800">
                <div className="w-6 h-6 rounded bg-teal-600 text-white font-bold flex items-center justify-center text-[10px]">
                  HC
                </div>
                <span className="font-semibold text-white text-xs">HC Payroll</span>
              </div>
              <div
                className={`px-2 py-1.5 rounded ${
                  sceneIdx !== 99 ? "bg-teal-600/20 text-teal-300 font-semibold" : "text-slate-400"
                }`}
              >
                Cutoffs &amp; Payroll
              </div>
              <div className="px-2 py-1.5 rounded text-slate-400">Employees &amp; Shifts</div>
              <div className="px-2 py-1.5 rounded text-slate-400">44-Code Rates</div>
              <div className="px-2 py-1.5 rounded text-slate-400">Zoho Sync &amp; CSV</div>
            </div>

            {/* Mini Main Content */}
            <div className="flex-1 p-4 space-y-3.5 relative">
              {/* Top Mini Header */}
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    {sceneIdx === 2
                      ? "Exceptions & Paid Leave Queue"
                      : sceneIdx === 3
                      ? "Overtime Approval Queue"
                      : "Payroll Cutoff Summary"}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    Zoho Forms AttendanceForm → HC-Payroll Engine
                  </div>
                </div>

                {/* Action buttons on Dashboard scenes */}
                {(sceneIdx === 0 || sceneIdx === 1 || sceneIdx === 4) && (
                  <div className="flex items-center gap-1.5">
                    <div
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-teal-700 text-white walkthrough-btn ${
                        sceneIdx === 0 && phase === 1 ? "scale-[0.94] bg-teal-800" : ""
                      }`}
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${
                          sceneIdx === 0 && phase >= 1 && !reducedMotion ? "animate-spin" : ""
                        }`}
                      />
                      <span>Sync Zoho Now</span>
                    </div>
                    <div
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-slate-900 text-white walkthrough-btn ${
                        sceneIdx === 4 && phase === 1 ? "scale-[0.94] bg-slate-800" : ""
                      }`}
                    >
                      <Download className="w-3 h-3" />
                      <span>Export Excel</span>
                    </div>
                  </div>
                )}
              </div>

              {/* SCENE 0 & 1 & 4: Dashboard View */}
              {(sceneIdx === 0 || sceneIdx === 1 || sceneIdx === 4) && (
                <div className="space-y-3 walkthrough-enter">
                  {/* Cutoff Pills */}
                  <div className="bg-white rounded-lg border border-slate-200 p-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`px-2.5 py-1 rounded-md text-[10px] font-semibold border transition-colors ${
                          sceneIdx === 1 && phase < 2
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-slate-50 text-slate-600 border-slate-200"
                        }`}
                      >
                        2026-12-16 → 2026-12-31 (16–EoM)
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-md text-[10px] font-semibold border transition-all duration-200 ${
                          sceneIdx === 1 && phase === 1 ? "scale-[0.95]" : ""
                        } ${
                          sceneIdx !== 1 || phase === 2
                            ? "bg-slate-900 text-white border-slate-900"
                            : "bg-slate-50 text-slate-700 border-slate-200"
                        }`}
                      >
                        2026-12-01 → 2026-12-15 (1–15)
                      </span>
                    </div>

                    {sceneIdx === 4 && (
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-bold transition-colors ${
                          phase === 2
                            ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                            : "bg-emerald-700 text-white"
                        }`}
                      >
                        <Lock className="w-2.5 h-2.5" />
                        {phase === 2 ? "CUTOFF LOCKED ✓" : "Lock Cutoff"}
                      </span>
                    )}
                  </div>

                  {/* Mini KPI Cards */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="bg-white rounded-lg border border-slate-200 p-2.5">
                      <div className="text-[9px] font-semibold uppercase text-slate-500">
                        Total Cutoff Payable
                      </div>
                      <div className="text-base font-bold font-mono text-slate-900 tabular-nums mt-0.5">
                        {sceneIdx === 0 && phase < 2
                          ? "₱0.00"
                          : sceneIdx === 4
                          ? "₱14,685.20"
                          : "₱12,450.00"}
                      </div>
                    </div>
                    <div className="bg-white rounded-lg border border-teal-200 p-2.5">
                      <div className="text-[9px] font-semibold uppercase text-teal-700">
                        Total OT Payout
                      </div>
                      <div className="text-base font-bold font-mono text-teal-800 tabular-nums mt-0.5">
                        {sceneIdx === 4 ? "₱2,235.20" : "₱0.00"}
                      </div>
                    </div>
                    <div
                      className={`bg-white rounded-lg border p-2.5 ${
                        sceneIdx === 4 ? "border-emerald-200" : "border-amber-200"
                      }`}
                    >
                      <div className="text-[9px] font-semibold uppercase text-slate-500">
                        Status / Queues
                      </div>
                      <div className="text-xs font-bold mt-1 flex items-center gap-1">
                        {sceneIdx === 0 && phase < 2 ? (
                          <span className="text-slate-400">Waiting for sync…</span>
                        ) : sceneIdx === 4 ? (
                          <span className="text-emerald-700 inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Ready to release
                          </span>
                        ) : (
                          <span className="text-amber-700">2 Pending OT · 17 Site</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Mini Table / Toast feedback */}
                  <div className="bg-white rounded-lg border border-slate-200 overflow-hidden text-[11px]">
                    <div className="bg-slate-50 px-3 py-1.5 border-b border-slate-200 font-semibold text-slate-600 grid grid-cols-5">
                      <span className="col-span-2">Employee</span>
                      <span className="text-right">Days</span>
                      <span className="text-right">OT Hrs</span>
                      <span className="text-right">Payable</span>
                    </div>
                    {sceneIdx === 0 && phase < 2 ? (
                      <div className="p-5 text-center text-slate-400 text-xs">
                        Click &ldquo;Sync Zoho Now&rdquo; to pull latest submissions…
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 walkthrough-enter">
                        <div className="px-3 py-2 grid grid-cols-5 items-center">
                          <div className="col-span-2">
                            <div className="font-semibold text-slate-900">Petz Dacullo</div>
                            <div className="text-[9px] text-sky-700">OUT SA SITE · Banawe / QC</div>
                          </div>
                          <span className="text-right font-mono">12</span>
                          <span className="text-right font-mono text-teal-700 font-semibold">
                            {sceneIdx === 4 ? "6.50h" : "0.00h"}
                          </span>
                          <span className="text-right font-mono font-bold">
                            {sceneIdx === 4 ? "₱8,962.60" : "₱7,740.00"}
                          </span>
                        </div>
                        <div className="px-3 py-2 grid grid-cols-5 items-center">
                          <div className="col-span-2">
                            <div className="font-semibold text-slate-900">Edmon Andes</div>
                            <div className="text-[9px] text-sky-700">OUT SA SITE · Makati / Cavite</div>
                          </div>
                          <span className="text-right font-mono">10</span>
                          <span className="text-right font-mono text-teal-700 font-semibold">
                            {sceneIdx === 4 ? "4.00h" : "0.00h"}
                          </span>
                          <span className="text-right font-mono font-bold">
                            {sceneIdx === 4 ? "₱5,722.60" : "₱4,710.00"}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Contextual Success Toast on Scene 0 & Scene 4 */}
                  {sceneIdx === 0 && phase === 2 && (
                    <div className="walkthrough-enter flex items-center gap-2 px-3 py-2 rounded-lg bg-teal-900 text-white text-[11px] font-medium shadow-md">
                      <CheckCircle2 className="w-4 h-4 text-teal-300 shrink-0" />
                      <span>Zoho Forms synced: +495 real punches paired into 1–15 &amp; 16–31 cutoffs!</span>
                    </div>
                  )}

                  {sceneIdx === 4 && phase === 2 && (
                    <div className="walkthrough-enter flex items-center gap-2.5 px-3 py-2 rounded-lg bg-emerald-900 text-white text-[11px] font-medium shadow-md">
                      <FileSpreadsheet className="w-4 h-4 text-emerald-300 shrink-0" />
                      <span>
                        Downloaded{" "}
                        <strong className="font-mono">HomeCartel_Payroll_2026-12-01_to_2026-12-15.xlsx</strong>{" "}
                        (Summary + HC-Payroll Import + Per-Employee DTRs)
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* SCENE 2: Exceptions Queue View */}
              {sceneIdx === 2 && (
                <div className="space-y-3 walkthrough-enter">
                  <div className="rounded-lg border border-rose-200 bg-rose-50/70 px-3 py-2 text-[11px] text-rose-900 flex items-center gap-2">
                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                    <span>
                      Missing Time In detected (submitted site Time Out at <strong>18:21</strong> only).
                    </span>
                  </div>

                  <div
                    className={`rounded-xl border p-3.5 transition-colors duration-300 ${
                      phase === 2
                        ? "bg-emerald-50/50 border-emerald-300"
                        : "bg-white border-slate-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-[10px] font-bold text-slate-700">
                            2026-12-16
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${
                              phase === 2
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-rose-100 text-rose-800"
                            }`}
                          >
                            {phase === 2 ? "RESOLVED ✓" : "MISSING IN"}
                          </span>
                        </div>
                        <div className="font-bold text-slate-900 text-sm mt-1">Edmon Andes</div>
                        <div className="text-[10px] text-slate-500">
                          Work Location: Makati, Tandang Sora · Recorded OUT: 18:21
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <span className="px-2 py-1 rounded border border-slate-300 bg-slate-50 font-mono text-[11px]">
                          08:00
                        </span>
                        <span className="text-[10px] text-slate-400">to</span>
                        <span className="px-2 py-1 rounded border border-slate-300 bg-slate-50 font-mono text-[11px]">
                          18:21
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold walkthrough-btn ${
                            phase === 2
                              ? "bg-emerald-700 text-white"
                              : phase === 1
                              ? "bg-teal-800 text-white scale-[0.94]"
                              : "bg-teal-700 text-white"
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          {phase === 2 ? "Saved" : "Save Punch"}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200 bg-white p-3 flex items-center justify-between text-[11px]">
                    <div>
                      <span className="font-mono text-[10px] text-slate-500 mr-2">2026-12-10</span>
                      <span className="font-semibold text-slate-800">Norman San Buenaventura</span>
                      <span className="ml-2 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                        ABSENCE
                      </span>
                    </div>
                    <div className="flex gap-1">
                      <span className="px-2 py-1 rounded bg-emerald-700 text-white text-[10px] font-semibold">
                        Paid VL
                      </span>
                      <span className="px-2 py-1 rounded bg-teal-700 text-white text-[10px] font-semibold">
                        Paid SL
                      </span>
                      <span className="px-2 py-1 rounded bg-rose-700 text-white text-[10px] font-semibold">
                        Unpaid
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* SCENE 3: OT Approval Queue View */}
              {sceneIdx === 3 && (
                <div className="space-y-3 walkthrough-enter">
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-[11px] text-amber-900 flex items-center gap-2">
                    <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>
                      Auto-detected OT ≥ 30 mins past shift end. Click <strong>Approve</strong> to include in
                      OT Pay.
                    </span>
                  </div>

                  <div className="bg-white rounded-xl border border-slate-200 overflow-hidden text-[11px]">
                    <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 font-semibold text-slate-600 grid grid-cols-6">
                      <span>Date</span>
                      <span className="col-span-2">Employee</span>
                      <span>Out / OT</span>
                      <span>Status</span>
                      <span className="text-right">Action</span>
                    </div>
                    <div className="px-3 py-3 grid grid-cols-6 items-center">
                      <span className="font-mono text-[10px]">2026-12-15</span>
                      <div className="col-span-2">
                        <div className="font-bold text-slate-900">Petz Dacullo</div>
                        <div className="text-[9px] text-slate-500">Shift End 17:00 · 1.25×</div>
                      </div>
                      <div className="font-mono">
                        <div className="font-semibold">18:34</div>
                        <div className="text-[10px] text-teal-700 font-bold">+1.57h OT</div>
                      </div>
                      <div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-bold transition-colors ${
                            phase === 2
                              ? "bg-emerald-100 text-emerald-800 border border-emerald-300"
                              : "bg-amber-100 text-amber-800 border border-amber-300"
                          }`}
                        >
                          {phase === 2 ? "APPROVED" : "PENDING"}
                        </span>
                      </div>
                      <div className="text-right">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[10px] font-semibold walkthrough-btn ${
                            phase === 2
                              ? "bg-emerald-700 text-white"
                              : phase === 1
                              ? "bg-teal-800 text-white scale-[0.94]"
                              : "bg-teal-700 text-white"
                          }`}
                        >
                          <Check className="w-3 h-3" />
                          {phase === 2 ? "Done" : "Approve"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {phase === 2 && (
                    <div className="walkthrough-enter px-3 py-2 rounded-lg bg-teal-50 border border-teal-200 text-teal-900 text-[11px] flex items-center justify-between">
                      <span>HC-Payroll OT Pay Formula Applied: Daily × (1.57 / 8) × 1.25</span>
                      <strong className="font-mono text-teal-800">+₱158.23 added</strong>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Animated Guided Pointer Cursor (GPU % translate3d relative to full stage, hidden on reduced motion) */}
            {!reducedMotion && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 overflow-hidden z-20"
              >
                <div
                  className="absolute inset-0 walkthrough-cursor"
                  style={{
                    transform: `translate3d(${cursorPos.x}%, ${cursorPos.y}%, 0)`,
                  }}
                >
                  <div
                    className="relative inline-block transition-transform duration-150"
                    style={{
                      transform: `scale(${phase === 1 ? 0.86 : 1})`,
                    }}
                  >
                    {/* Crisp SVG cursor arrow */}
                    <svg
                      width="24"
                      height="24"
                      viewBox="0 0 24 24"
                      fill="none"
                      className="drop-shadow-md"
                    >
                      <path
                        d="M4 3L19 11.5L12.5 13.2L10.2 19.5L4 3Z"
                        fill="#0f172a"
                        stroke="#ffffff"
                        strokeWidth="1.8"
                        strokeLinejoin="round"
                      />
                    </svg>
                    {/* One-shot click ripple ring ONLY during click phase */}
                    {phase === 1 && (
                      <span className="absolute -top-1.5 -left-1.5 w-7 h-7 rounded-full border-2 border-teal-400 walkthrough-click-ring" />
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Scene Caption & Direct Action Footer */}
      <div className="px-5 py-4 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
        <div className="max-w-2xl">
          <div className="text-sm font-bold text-slate-900">{scene.headline}</div>
          <p className="text-xs text-slate-600 mt-1 leading-relaxed">{scene.narration}</p>
        </div>

        <Link
          href={scene.actionHref}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white shrink-0"
        >
          {scene.actionLabel}
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      {/* Clickable 5-Scene Stepper Tabs */}
      <div className="px-4 py-3 bg-slate-50 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-5 gap-2">
        {SCENES.map((s, idx) => {
          const active = idx === sceneIdx;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => goToScene(idx)}
              className={`px-3 py-2 rounded-lg text-xs font-semibold text-left border transition-colors cursor-pointer ${
                active
                  ? "bg-teal-700 text-white border-teal-700"
                  : "bg-white text-slate-700 border-slate-200 hover:border-teal-300"
              }`}
            >
              {s.shortTitle}
            </button>
          );
        })}
      </div>
    </div>
  );
}
