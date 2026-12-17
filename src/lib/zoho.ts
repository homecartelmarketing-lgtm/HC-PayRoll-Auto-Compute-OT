import crypto from "crypto";
import type {
  Employee,
  PunchSource,
  PunchType,
  RawPunch,
  SiteMode,
  ZohoFieldMapping,
  ZohoIntegration,
  ZohoMatchKey,
} from "@/lib/types";

function normalizeStr(v: unknown): string {
  return String(v ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
}

/**
 * Matches an incoming Zoho Forms employee identifier against the Employee Masterlist
 * using the configured matchKey (EMPLOYEE_CODE | EMAIL | FULL_NAME) with smart fallback.
 */
export function matchEmployeeFromZoho(
  employees: Employee[],
  rawIdentifier: string,
  matchKey: ZohoMatchKey
): Employee | null {
  const q = normalizeStr(rawIdentifier);
  if (!q) return null;

  if (matchKey === "EMPLOYEE_CODE") {
    const exact = employees.find((e) => normalizeStr(e.employeeCode) === q);
    if (exact) return exact;
  } else if (matchKey === "EMAIL") {
    const exact = employees.find((e) => normalizeStr(e.email) === q);
    if (exact) return exact;
  } else if (matchKey === "FULL_NAME") {
    const exact = employees.find(
      (e) => normalizeStr(e.fullName) === q || (e.alias && normalizeStr(e.alias) === q)
    );
    if (exact) return exact;
    // Also match "Last, First" vs "First Last" token set
    const qSorted = q.replace(/,/g, " ").split(/\s+/).filter(Boolean).sort().join(" ");
    const tokenHit = employees.find((e) => {
      const nSorted = normalizeStr(e.fullName).replace(/,/g, " ").split(/\s+/).filter(Boolean).sort().join(" ");
      return nSorted === qSorted;
    });
    if (tokenHit) return tokenHit;
  }

  // Fallback across all keys if primary key didn't hit
  return (
    employees.find(
      (e) =>
        normalizeStr(e.employeeCode) === q ||
        (e.email && normalizeStr(e.email) === q) ||
        normalizeStr(e.fullName) === q
    ) ?? null
  );
}

/**
 * Parses flexible date/time formats from Zoho Forms (ISO, "MM/DD/YYYY HH:mm:ss", "DD-MMM-YYYY hh:mm AM", etc.)
 * into Manila (UTC+8) YYYY-MM-DD and HH:mm.
 */
export function parseZohoDateTime(raw: {
  timestamp?: unknown;
  date?: unknown;
  time?: unknown;
}): { punchDate: string; punchTime: string; punchTimestamp: string } | null {
  // Case 1: Explicit date + time fields
  const dStr = String(raw.date ?? "").trim();
  const tStr = String(raw.time ?? "").trim();
  if (dStr && tStr) {
    const dateIso = parseDateOnly(dStr);
    const time24 = parseTimeOnly(tStr);
    if (dateIso && time24) {
      return {
        punchDate: dateIso,
        punchTime: time24,
        punchTimestamp: `${dateIso}T${time24}:00+08:00`,
      };
    }
  }

  // Case 2: Single combined timestamp
  const tsStr = String(raw.timestamp ?? "").trim();
  if (!tsStr) return null;

  // ISO with explicit timezone or Z
  const parsed = new Date(tsStr);
  if (!Number.isNaN(parsed.getTime())) {
    // Convert to Asia/Manila (UTC+8)
    const manilaMs = parsed.getTime() + 8 * 3600 * 1000;
    const m = new Date(manilaMs);
    const punchDate = m.toISOString().slice(0, 10);
    const punchTime = m.toISOString().slice(11, 16);
    return {
      punchDate,
      punchTime,
      punchTimestamp: `${punchDate}T${punchTime}:00+08:00`,
    };
  }

  // Fallback split on space
  const parts = tsStr.split(/\s+/);
  if (parts.length >= 2) {
    const dateIso = parseDateOnly(parts[0]);
    const time24 = parseTimeOnly(parts.slice(1).join(" "));
    if (dateIso && time24) {
      return {
        punchDate: dateIso,
        punchTime: time24,
        punchTimestamp: `${dateIso}T${time24}:00+08:00`,
      };
    }
  }

  return null;
}

function parseDateOnly(s: string): string | null {
  const trimmed = s.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const slash = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slash) {
    const [, m, d, y] = slash;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const dt = new Date(trimmed);
  if (!Number.isNaN(dt.getTime())) {
    return dt.toISOString().slice(0, 10);
  }
  return null;
}

function parseTimeOnly(s: string): string | null {
  const trimmed = s.trim().toUpperCase();
  const m24 = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (m24) {
    return `${m24[1].padStart(2, "0")}:${m24[2]}`;
  }
  const m12 = trimmed.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/);
  if (m12) {
    let h = Number(m12[1]);
    const min = m12[2];
    const ap = m12[3];
    if (ap === "PM" && h < 12) h += 12;
    if (ap === "AM" && h === 12) h = 0;
    return `${String(h).padStart(2, "0")}:${min}`;
  }
  return null;
}

function getFieldInsensitive(record: Record<string, unknown>, fieldName: string): unknown {
  if (!fieldName) return undefined;
  if (fieldName in record) return record[fieldName];
  const target = fieldName.trim().toLowerCase();
  for (const [k, v] of Object.entries(record)) {
    if (k.trim().toLowerCase() === target) return v;
  }
  return undefined;
}

export function normalizeIncomingRecord(params: {
  record: Record<string, unknown>;
  mapping: ZohoFieldMapping;
  matchKey: ZohoMatchKey;
  employees: Employee[];
  source: PunchSource;
}): RawPunch | null {
  const { record, mapping, matchKey, employees, source } = params;

  const rawEmp = String(getFieldInsensitive(record, mapping.employeeField) ?? "").trim();
  if (!rawEmp) return null;

  const rawType = String(getFieldInsensitive(record, mapping.punchTypeField) ?? "")
    .trim()
    .toUpperCase();
  const inSet = new Set(mapping.inValues.map((v) => v.trim().toUpperCase()));
  const outSet = new Set(mapping.outValues.map((v) => v.trim().toUpperCase()));

  let punchType: PunchType | null = null;
  if (inSet.has(rawType) || rawType.includes("IN")) punchType = "IN";
  else if (outSet.has(rawType) || rawType.includes("OUT")) punchType = "OUT";
  if (!punchType) return null;

  const dt = parseZohoDateTime({
    timestamp: getFieldInsensitive(record, mapping.timestampField),
    date: getFieldInsensitive(record, mapping.dateField),
    time: getFieldInsensitive(record, mapping.timeField),
  });
  if (!dt) return null;

  const rawSite = String(getFieldInsensitive(record, mapping.siteModeField) ?? "")
    .trim()
    .toUpperCase();
  const siteSet = new Set(mapping.siteValues.map((v) => v.trim().toUpperCase()));
  const siteMode: SiteMode =
    rawSite && (siteSet.has(rawSite) || rawSite.includes("SITE") || rawSite.includes("FIELD"))
      ? "OUT_SA_SITE"
      : "OFFICE";

  const remarks = String(getFieldInsensitive(record, mapping.remarksField) ?? "").trim() || null;

  const emp = matchEmployeeFromZoho(employees, rawEmp, matchKey);

  // Deduplication key: Zoho record ID if present, otherwise deterministic hash
  const zohoId =
    getFieldInsensitive(record, "ID") ??
    getFieldInsensitive(record, "record_id") ??
    getFieldInsensitive(record, "Submission_ID");
  const externalId = zohoId
    ? `zoho-${String(zohoId).trim()}`
    : `hash-${crypto
        .createHash("sha256")
        .update(`${rawEmp}|${dt.punchDate}|${dt.punchTime}|${punchType}`)
        .digest("hex")
        .slice(0, 20)}`;

  return {
    id: crypto.randomUUID(),
    externalId,
    employeeId: emp ? emp.id : null,
    rawEmployeeIdentifier: rawEmp,
    punchDate: dt.punchDate,
    punchTime: dt.punchTime,
    punchTimestamp: dt.punchTimestamp,
    punchType,
    siteMode,
    source,
    status: emp ? "OK" : "FLAGGED",
    flagReason: emp ? null : `Unmatched employee identifier: ${rawEmp}`,
    remarks,
    rawPayload: record,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Simple RFC-4180 compliant CSV parser (handles quoted commas and escaped quotes).
 */
export function parseCsvText(csvText: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, ""); // Strip UTF-8 BOM
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c !== "")) lines.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n") {
      row.push(cell.trim());
      if (row.some((c) => c !== "")) lines.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c !== "")) lines.push(row);

  if (lines.length === 0) return { headers: [], rows: [] };
  const headers = lines[0];
  const rows = lines.slice(1).map((vals) => {
    const obj: Record<string, string> = {};
    headers.forEach((h, idx) => {
      obj[h] = vals[idx] ?? "";
    });
    return obj;
  });
  return { headers, rows };
}

/**
 * Builds the Zoho OAuth 2.0 authorization URL.
 */
export function buildZohoAuthUrl(zoho: ZohoIntegration, redirectUri: string, state: string): string {
  const dc = zoho.dc || "com";
  const params = new URLSearchParams({
    response_type: "code",
    client_id: zoho.clientId,
    scope: "ZohoForms.forms.READ,ZohoForms.records.READ",
    redirect_uri: redirectUri,
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `https://accounts.zoho.${dc}/oauth/v2/auth?${params.toString()}`;
}

export async function exchangeZohoAuthCode(params: {
  dc: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  code: string;
}): Promise<{ accessToken: string; refreshToken?: string; expiresAt: string }> {
  const url = `https://accounts.zoho.${params.dc || "com"}/oauth/v2/token`;
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: params.clientId,
    client_secret: params.clientSecret,
    redirect_uri: params.redirectUri,
    code: params.code,
  });

  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok || !data.access_token) {
    throw new Error(`Zoho token exchange failed: ${JSON.stringify(data)}`);
  }
  const expiresSec = Number(data.expires_in || 3600);
  return {
    accessToken: String(data.access_token),
    refreshToken: data.refresh_token ? String(data.refresh_token) : undefined,
    expiresAt: new Date(Date.now() + (expiresSec - 60) * 1000).toISOString(),
  };
}

export async function refreshZohoAccessToken(zoho: ZohoIntegration): Promise<{
  accessToken: string;
  expiresAt: string;
}> {
  if (!zoho.refreshToken || !zoho.clientId || !zoho.clientSecret) {
    throw new Error("Zoho OAuth credentials or refresh token not configured.");
  }
  const url = `https://accounts.zoho.${zoho.dc || "com"}/oauth/v2/token`;
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: zoho.clientId,
    client_secret: zoho.clientSecret,
    refresh_token: zoho.refreshToken,
  });
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok || !data.access_token) {
    throw new Error(`Zoho token refresh failed: ${JSON.stringify(data)}`);
  }
  const expiresSec = Number(data.expires_in || 3600);
  return {
    accessToken: String(data.access_token),
    expiresAt: new Date(Date.now() + (expiresSec - 60) * 1000).toISOString(),
  };
}

/**
 * Fetches attendance records from Zoho Forms API using OAuth bearer token.
 * Supports pagination via from/limit parameters.
 */
export async function fetchZohoFormsRecords(params: {
  zoho: ZohoIntegration;
  accessToken: string;
  fromDate?: string;
  toDate?: string;
}): Promise<Record<string, unknown>[]> {
  const { zoho, accessToken } = params;
  const dc = zoho.dc || "com";
  const allRecords: Record<string, unknown>[] = [];

  // Zoho Forms API endpoint for report/form records
  const baseUrl = `https://forms.zoho.${dc}/api/v1/${encodeURIComponent(
    zoho.orgName
  )}/forms/${encodeURIComponent(zoho.formLinkName)}/records`;

  let from = 1;
  const limit = 200;

  for (let page = 0; page < 25; page++) {
    const qs = new URLSearchParams({
      from: String(from),
      limit: String(limit),
    });
    if (zoho.reportLinkName) {
      qs.set("reportLinkName", zoho.reportLinkName);
    }
    const res = await fetch(`${baseUrl}?${qs.toString()}`, {
      headers: {
        Authorization: `Zoho-oauthtoken ${accessToken}`,
        Accept: "application/json",
      },
    });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Zoho Forms API error (${res.status}): ${txt.slice(0, 300)}`);
    }
    const json = (await res.json()) as { data?: Record<string, unknown>[]; records?: Record<string, unknown>[] };
    const batch = Array.isArray(json.data) ? json.data : Array.isArray(json.records) ? json.records : [];
    allRecords.push(...batch);
    if (batch.length < limit) break;
    from += limit;
  }

  return allRecords;
}
