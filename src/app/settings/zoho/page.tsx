"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import type { SyncRun, ZohoFieldMapping, ZohoMatchKey } from "@/lib/types";
import { CloudCog, Link2, RefreshCw, Save, Upload } from "lucide-react";

interface ZohoConfigResponse {
  zoho: {
    dc: string;
    orgName: string;
    formLinkName: string;
    reportLinkName: string;
    clientId: string;
    clientSecret: string;
    webhookSecret: string;
    matchKey: ZohoMatchKey;
    fieldMapping: ZohoFieldMapping;
    lastSyncAt: string | null;
    lastSyncStatus: string;
    isConnected: boolean;
  };
  redirectUri: string;
  webhookUrl: string;
  syncRuns: SyncRun[];
}

export default function ZohoSettingsPage() {
  const [data, setData] = useState<ZohoConfigResponse | null>(null);
  const [csvText, setCsvText] = useState("");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/zoho/config");
    if (!res.ok) return;
    const json = (await res.json()) as ZohoConfigResponse;
    setData(json);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function saveConfig() {
    if (!data) return;
    setBusy("save");
    setMsg(null);
    const res = await fetch("/api/zoho/config", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data.zoho),
    });
    setBusy("");
    if (res.ok) {
      setMsg({ type: "ok", text: "Zoho OAuth settings and Field Mapper saved." });
      await load();
    } else {
      setMsg({ type: "err", text: "Failed to save Zoho configuration." });
    }
  }

  async function connectOAuth() {
    setBusy("oauth");
    const res = await fetch("/api/zoho/connect");
    const d = (await res.json()) as { authUrl?: string; error?: string };
    setBusy("");
    if (!res.ok || !d.authUrl) {
      setMsg({ type: "err", text: d.error || "Enter Client ID & Secret and save first." });
      return;
    }
    window.location.href = d.authUrl;
  }

  async function syncNow() {
    setBusy("sync");
    setMsg(null);
    const res = await fetch("/api/zoho/sync", { method: "POST" });
    const d = (await res.json()) as { error?: string; run?: { recordsInserted: number } };
    setBusy("");
    if (!res.ok) {
      setMsg({ type: "err", text: d.error || "Sync failed" });
    } else {
      setMsg({ type: "ok", text: `Zoho API Sync succeeded (+${d.run?.recordsInserted ?? 0} punches).` });
    }
    await load();
  }

  async function importCsv() {
    if (!csvText.trim()) return;
    setBusy("csv");
    setMsg(null);
    const res = await fetch("/api/import/csv", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ csvText }),
    });
    const d = (await res.json()) as {
      error?: string;
      run?: { recordsInserted: number; recordsSkipped: number };
      unmatchedCount?: number;
    };
    setBusy("");
    if (!res.ok) {
      setMsg({ type: "err", text: d.error || "CSV import failed" });
    } else {
      setMsg({
        type: "ok",
        text: `CSV imported: +${d.run?.recordsInserted ?? 0} punches inserted, ${d.run?.recordsSkipped ?? 0} skipped (${d.unmatchedCount ?? 0} unmatched). Open cutoffs recomputed.`,
      });
      setCsvText("");
    }
    await load();
  }

  function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => setCsvText(String(reader.result || ""));
    reader.readAsText(file);
  }

  if (!data) {
    return (
      <AppShell>
        <div className="p-10 text-center text-slate-400 text-sm">Loading Zoho configuration…</div>
      </AppShell>
    );
  }

  const z = data.zoho;
  const fm = z.fieldMapping;

  return (
    <AppShell>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Zoho Forms Integration, Field Mapper &amp; CSV Fallback
          </h1>
          <p className="text-sm text-slate-500">
            Target report:{" "}
            <span className="font-mono text-xs bg-slate-200/70 px-1.5 py-0.5 rounded">
              forms.zoho.{z.dc}/{z.orgName}/report/{z.reportLinkName}
            </span>
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={saveConfig}
            disabled={busy !== ""}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            Save Settings
          </button>
          <button
            onClick={connectOAuth}
            disabled={busy !== ""}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-slate-900 hover:bg-slate-800 text-white cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            {z.isConnected ? "Reconnect Zoho OAuth" : "Connect Zoho OAuth"}
          </button>
          <button
            onClick={syncNow}
            disabled={busy !== ""}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 text-white cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy === "sync" ? "animate-spin" : ""}`} />
            Run API Sync
          </button>
        </div>
      </div>

      {msg && (
        <div
          className={`mb-5 px-4 py-3 rounded-xl text-xs font-medium border ${
            msg.type === "ok"
              ? "bg-teal-50 border-teal-200 text-teal-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          {msg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Zoho OAuth Credentials */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <CloudCog className="w-4 h-4 text-teal-700" />
              Zoho Forms OAuth 2.0 Credentials
            </h2>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                z.isConnected
                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                  : "bg-amber-50 text-amber-800 border border-amber-200"
              }`}
            >
              {z.isConnected ? "OAuth Connected" : "Not Connected"}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Data Center</label>
              <select
                value={z.dc}
                onChange={(e) => setData({ ...data, zoho: { ...z, dc: e.target.value } })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              >
                <option value="com">zoho.com (US)</option>
                <option value="eu">zoho.eu (EU)</option>
                <option value="in">zoho.in (IN)</option>
                <option value="com.au">zoho.com.au (AU)</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Org Link Name</label>
              <input
                value={z.orgName}
                onChange={(e) => setData({ ...data, zoho: { ...z, orgName: e.target.value } })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Form Link Name</label>
              <input
                value={z.formLinkName}
                onChange={(e) => setData({ ...data, zoho: { ...z, formLinkName: e.target.value } })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Report Link Name</label>
              <input
                value={z.reportLinkName}
                onChange={(e) => setData({ ...data, zoho: { ...z, reportLinkName: e.target.value } })}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Zoho Client ID</label>
              <input
                value={z.clientId}
                onChange={(e) => setData({ ...data, zoho: { ...z, clientId: e.target.value } })}
                placeholder="1000.XXXX..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Zoho Client Secret</label>
              <input
                type="password"
                value={z.clientSecret}
                onChange={(e) => setData({ ...data, zoho: { ...z, clientSecret: e.target.value } })}
                placeholder="Enter Zoho Client Secret"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>

          <div className="pt-2 space-y-1.5 text-[11px] bg-slate-50 p-3 rounded-lg border border-slate-200 font-mono">
            <div>
              <span className="text-slate-500">Redirect URI:</span> {data.redirectUri}
            </div>
            <div>
              <span className="text-slate-500">Webhook URL:</span> {data.webhookUrl}
            </div>
            <div>
              <span className="text-slate-500">Header x-webhook-secret:</span> {z.webhookSecret}
            </div>
          </div>
        </div>

        {/* Configurable Field Mapper */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">Zoho Column &amp; Field Mapper</h2>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Employee Match Key</label>
              <select
                value={z.matchKey}
                onChange={(e) =>
                  setData({ ...data, zoho: { ...z, matchKey: e.target.value as ZohoMatchKey } })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              >
                <option value="EMPLOYEE_CODE">Employee Code (e.g. HC-001)</option>
                <option value="EMAIL">Work Email</option>
                <option value="FULL_NAME">Full Name / Alias</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Employee Column</label>
              <input
                value={fm.employeeField}
                onChange={(e) =>
                  setData({
                    ...data,
                    zoho: { ...z, fieldMapping: { ...fm, employeeField: e.target.value } },
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Punch Type Column</label>
              <input
                value={fm.punchTypeField}
                onChange={(e) =>
                  setData({
                    ...data,
                    zoho: { ...z, fieldMapping: { ...fm, punchTypeField: e.target.value } },
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Timestamp Column</label>
              <input
                value={fm.timestampField}
                onChange={(e) =>
                  setData({
                    ...data,
                    zoho: { ...z, fieldMapping: { ...fm, timestampField: e.target.value } },
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Date Column (optional)</label>
              <input
                value={fm.dateField}
                onChange={(e) =>
                  setData({
                    ...data,
                    zoho: { ...z, fieldMapping: { ...fm, dateField: e.target.value } },
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Time Column (optional)</label>
              <input
                value={fm.timeField}
                onChange={(e) =>
                  setData({
                    ...data,
                    zoho: { ...z, fieldMapping: { ...fm, timeField: e.target.value } },
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Site Mode Column</label>
              <input
                value={fm.siteModeField}
                onChange={(e) =>
                  setData({
                    ...data,
                    zoho: { ...z, fieldMapping: { ...fm, siteModeField: e.target.value } },
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Remarks Column</label>
              <input
                value={fm.remarksField}
                onChange={(e) =>
                  setData({
                    ...data,
                    zoho: { ...z, fieldMapping: { ...fm, remarksField: e.target.value } },
                  })
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg font-mono"
              />
            </div>
          </div>
        </div>
      </div>

      {/* CSV Fallback Uploader */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 mb-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-slate-900">CSV Export Fallback Importer</h2>
            <p className="text-xs text-slate-500">
              Export CSV from Zoho Forms <span className="font-mono">AttendanceForm_Report</span> and upload or paste below. Uses the Field Mapper above.
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            Choose CSV File
            <input type="file" accept=".csv,text/csv" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        <textarea
          rows={5}
          value={csvText}
          onChange={(e) => setCsvText(e.target.value)}
          placeholder={`Employee_ID,Punch_Type,Date,Time,Work_Location,Remarks\nHC-001,IN,2026-12-16,08:00,OFFICE,\nHC-001,OUT,2026-12-16,19:00,OUT SA SITE,Client install`}
          className="w-full p-3 font-mono text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-600"
        />

        <div className="flex justify-end">
          <button
            onClick={importCsv}
            disabled={!csvText.trim() || busy === "csv"}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 disabled:opacity-40 text-white cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            Import CSV &amp; Recompute Cutoffs
          </button>
        </div>
      </div>

      {/* Sync Runs Log */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
          Recent Sync &amp; Import Runs
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                <th className="py-2.5 px-4">Timestamp</th>
                <th className="py-2.5 px-3">Source</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3 text-right">Fetched</th>
                <th className="py-2.5 px-3 text-right">Inserted</th>
                <th className="py-2.5 px-3 text-right">Skipped</th>
                <th className="py-2.5 px-4">Notes / Error</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono">
              {data.syncRuns.map((r) => (
                <tr key={r.id}>
                  <td className="py-2.5 px-4">{new Date(r.startedAt).toLocaleString()}</td>
                  <td className="py-2.5 px-3">{r.source}</td>
                  <td className="py-2.5 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                        r.status === "SUCCESS"
                          ? "bg-emerald-50 text-emerald-800"
                          : "bg-rose-50 text-rose-800"
                      }`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right">{r.recordsFetched}</td>
                  <td className="py-2.5 px-3 text-right font-bold text-teal-800">{r.recordsInserted}</td>
                  <td className="py-2.5 px-3 text-right">{r.recordsSkipped}</td>
                  <td className="py-2.5 px-4 font-sans text-rose-700">{r.errorLog || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
