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
 * Matches an incoming Zoho employee identifier against the Employee Masterlist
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
    const qSorted = q.replace(/,/g, " ").split(/\s+/).filter(Boolean).sort().join(" ");
    const tokenHit = employees.find((e) => {
      const nSorted = normalizeStr(e.fullName)
        .replace(/,/g, " ")
        .split(/\s+/)
        .filter(Boolean)
        .sort()
        .join(" ");
      return nSorted === qSorted;
    });
    if (tokenHit) return tokenHit;
  }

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
 * Parses flexible date/time formats from Zoho Forms & Zoho Sheet
 * (ISO, "MM/DD/YYYY HH:mm:ss", "DD-MMM-YYYY hh:mm AM", "10.00 AM", etc.)
 * into Manila (UTC+8) YYYY-MM-DD and HH:mm.
 */
export function parseZohoDateTime(raw: {
  timestamp?: unknown;
  date?: unknown;
  time?: unknown;
}): { punchDate: string; punchTime: string; punchTimestamp: string } | null {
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

  const tsStr = String(raw.timestamp ?? "").trim();
  if (!tsStr) return null;

  // Handle Zoho "DD-MMM-YYYY HH:mm:ss" or ISO timestamps
  const parsed = new Date(tsStr);
  if (!Number.isNaN(parsed.getTime())) {
    const hasExplicitTz = /Z$|[+-]\d{2}:?\d{2}$/.test(tsStr);
    const dObj = hasExplicitTz ? new Date(parsed.getTime() + 8 * 3600 * 1000) : parsed;
    const punchDate = hasExplicitTz
      ? dObj.toISOString().slice(0, 10)
      : `${dObj.getFullYear()}-${String(dObj.getMonth() + 1).padStart(2, "0")}-${String(
          dObj.getDate()
        ).padStart(2, "0")}`;
    const punchTime = hasExplicitTz
      ? dObj.toISOString().slice(11, 16)
      : `${String(dObj.getHours()).padStart(2, "0")}:${String(dObj.getMinutes()).padStart(2, "0")}`;
    return {
      punchDate,
      punchTime,
      punchTimestamp: `${punchDate}T${punchTime}:00+08:00`,
    };
  }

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

export function parseDateOnly(s: string): string | null {
  const trimmed = s.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const slash = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (slash) {
    const [, m, d, y] = slash;
    return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  const dt = new Date(trimmed);
  if (!Number.isNaN(dt.getTime())) {
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(
      dt.getDate()
    ).padStart(2, "0")}`;
  }
  return null;
}

export function parseTimeOnly(s: string): string | null {
  // Normalize Zoho dot-separated time like "10.00 AM" -> "10:00 AM"
  const trimmed = s.trim().toUpperCase().replace(/^(\d{1,2})\.(\d{2})/, "$1:$2");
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

function getFieldInsensitive(record: Record<string, unknown>, fieldName?: string): unknown {
  if (!fieldName) return undefined;
  if (fieldName in record) return record[fieldName];
  const target = fieldName.trim().toLowerCase();
  for (const [k, v] of Object.entries(record)) {
    if (k.trim().toLowerCase() === target) return v;
  }
  return undefined;
}

function buildEmployeeIdentifier(
  record: Record<string, unknown>,
  mapping: ZohoFieldMapping
): string {
  const first = String(getFieldInsensitive(record, mapping.employeeField) ?? "").trim();
  const last = mapping.employeeLastNameField
    ? String(getFieldInsensitive(record, mapping.employeeLastNameField) ?? "").trim()
    : "";
  if (first && last) return `${first} ${last}`;
  return first || last;
}

/**
 * Normalizes a single incoming record from Zoho Sheet, Zoho Forms, CSV, or Webhook into
 * one or two RawPunch items (supports both separate IN/OUT rows AND combined Time In + Time Out columns).
 */
export function normalizeIncomingRecords(params: {
  record: Record<string, unknown>;
  mapping: ZohoFieldMapping;
  matchKey: ZohoMatchKey;
  employees: Employee[];
  source: PunchSource;
}): RawPunch[] {
  const { record, mapping, matchKey, employees, source } = params;

  const rawEmp = buildEmployeeIdentifier(record, mapping);
  if (!rawEmp) return [];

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

  const zohoId =
    getFieldInsensitive(record, "ID") ??
    getFieldInsensitive(record, "record_id") ??
    getFieldInsensitive(record, "Submission_ID") ??
    getFieldInsensitive(record, "row_index");

  const makePunch = (
    punchType: PunchType,
    dt: { punchDate: string; punchTime: string; punchTimestamp: string },
    suffix = ""
  ): RawPunch => {
    const externalId = zohoId
      ? `zoho-${String(zohoId).trim()}${suffix}`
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
  };

  // Mode A: Single-row sheet with separate Time In & Time Out columns configured
  if (mapping.timeInField || mapping.timeOutField) {
    const dateVal =
      getFieldInsensitive(record, mapping.dateField) ??
      getFieldInsensitive(record, mapping.timestampField);
    const inVal = getFieldInsensitive(record, mapping.timeInField);
    const outVal = getFieldInsensitive(record, mapping.timeOutField);
    const out: RawPunch[] = [];

    if (inVal && String(inVal).trim()) {
      const dtIn = parseZohoDateTime({ timestamp: inVal, date: dateVal, time: inVal });
      if (dtIn) out.push(makePunch("IN", dtIn, "-IN"));
    }
    if (outVal && String(outVal).trim()) {
      const dtOut = parseZohoDateTime({ timestamp: outVal, date: dateVal, time: outVal });
      if (dtOut) out.push(makePunch("OUT", dtOut, "-OUT"));
    }
    if (out.length > 0) return out;
  }

  // Mode B: Separate submission per punch (1 row IN, 1 row OUT)
  // Supports explicit Punch_Type OR smart inference from remarks/time when form has no Punch_Type column (e.g. HomeCartel AttendanceForm)
  const dt = parseZohoDateTime({
    timestamp: getFieldInsensitive(record, mapping.timestampField),
    date: getFieldInsensitive(record, mapping.dateField),
    time: getFieldInsensitive(record, mapping.timeField),
  });
  if (!dt) return [];

  const rawType = String(getFieldInsensitive(record, mapping.punchTypeField) ?? "")
    .trim()
    .toUpperCase();
  const inSet = new Set(mapping.inValues.map((v) => v.trim().toUpperCase()));
  const outSet = new Set(mapping.outValues.map((v) => v.trim().toUpperCase()));

  let punchType: PunchType | null = null;
  if (rawType) {
    if (inSet.has(rawType) || rawType.includes("IN")) punchType = "IN";
    else if (outSet.has(rawType) || rawType.includes("OUT")) punchType = "OUT";
  }

  if (!punchType) {
    // Check site/remarks text for explicit "time in" / "time out" hints
    const hintText = `${rawSite} ${remarks || ""}`.toLowerCase();
    if (/\btime\s*out\b/.test(hintText)) {
      punchType = "OUT";
    } else if (/\btime\s*in\b/.test(hintText)) {
      punchType = "IN";
    } else {
      // Infer from Manila clock hour: 05:00-12:59 -> IN, 13:00-23:59 or 00:00-04:59 (late night) -> OUT
      const hour = Number(dt.punchTime.slice(0, 2));
      punchType = hour >= 5 && hour < 13 ? "IN" : "OUT";
    }
  }

  // Refine siteMode for HomeCartel AttendanceForm Work Location (SingleLine):
  // Non-empty field locations that aren't purely "office"/"warehouse"/"time in"/"time out" count as OUT_SA_SITE
  const finalSiteMode: SiteMode = (() => {
    if (siteMode === "OUT_SA_SITE") return "OUT_SA_SITE";
    if (!rawSite) return "OFFICE";
    const lowerLoc = rawSite.toLowerCase();
    if (/\b(office|hq|head\s*office|warehouse)\b/.test(lowerLoc) && !/,/.test(lowerLoc)) {
      return "OFFICE";
    }
    if (/^(time\s*in|time\s*out|in|out)$/.test(lowerLoc)) {
      return "OFFICE";
    }
    return "OUT_SA_SITE";
  })();

  const punch = makePunch(punchType, dt);
  punch.siteMode = finalSiteMode;
  return [punch];
}

/**
 * Backward-compatible single-punch wrapper.
 */
export function normalizeIncomingRecord(params: {
  record: Record<string, unknown>;
  mapping: ZohoFieldMapping;
  matchKey: ZohoMatchKey;
  employees: Employee[];
  source: PunchSource;
}): RawPunch | null {
  return normalizeIncomingRecords(params)[0] ?? null;
}

/**
 * RFC-4180 compliant CSV parser.
 */
export function parseCsvText(csvText: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  const text = csvText.replace(/^\uFEFF/, "");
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
 * Builds Zoho OAuth 2.0 authorization URL for either Zoho Sheet API or Zoho Forms API.
 */
export function buildZohoAuthUrl(zoho: ZohoIntegration, redirectUri: string, state: string): string {
  const dc = zoho.dc || "com";
  const provider = zoho.provider || "ZOHO_SHEET";
  const scope =
    provider === "ZOHO_SHEET"
      ? "ZohoSheet.dataAPI.READ"
      : "ZohoForms.api.forms.READ,ZohoForms.api.records.READ";

  const params = new URLSearchParams({
    response_type: "code",
    client_id: zoho.clientId,
    scope,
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
 * Extracts a Zoho Sheet Resource ID whether the user pastes the raw ID or the full Zoho Sheet URL.
 */
export function extractSheetResourceId(input?: string): string {
  const raw = String(input || "").trim();
  if (!raw) return "";
  const m = raw.match(/\/sheet\/open\/([a-zA-Z0-9_-]+)/);
  if (m) return m[1];
  const m2 = raw.match(/\/api\/v2\/([a-zA-Z0-9_-]+)/);
  if (m2) return m2[1];
  return raw;
}

/**
 * Lists worksheet tab names in a Zoho Sheet workbook via Zoho Sheet Data API v2.
 */
export async function fetchZohoSheetWorksheets(params: {
  zoho: ZohoIntegration;
  accessToken: string;
}): Promise<{ worksheet_name: string; worksheet_id: string }[]> {
  const { zoho, accessToken } = params;
  const dc = zoho.dc || "com";
  const resourceId = extractSheetResourceId(zoho.sheetResourceId);
  if (!resourceId) {
    throw new Error("Zoho Sheet Resource ID (or Sheet URL) is required.");
  }

  const url = `https://sheet.zoho.${dc}/api/v2/${encodeURIComponent(resourceId)}`;
  const body = new URLSearchParams({ method: "worksheet.list" });
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Zoho-oauthtoken ${accessToken}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  const json = (await res.json()) as {
    status?: string;
    error_message?: string;
    worksheet_names?: { worksheet_name: string; worksheet_id: string }[];
  };
  if (!res.ok || json.status === "failure") {
    throw new Error(`Zoho Sheet API error: ${json.error_message || res.statusText}`);
  }
  return Array.isArray(json.worksheet_names) ? json.worksheet_names : [];
}

/**
 * Fetches attendance rows from a Zoho Sheet worksheet via Zoho Sheet Data API v2.
 */
export async function fetchZohoSheetRecords(params: {
  zoho: ZohoIntegration;
  accessToken: string;
}): Promise<Record<string, unknown>[]> {
  const { zoho, accessToken } = params;
  const dc = zoho.dc || "com";
  const resourceId = extractSheetResourceId(zoho.sheetResourceId);
  if (!resourceId) {
    throw new Error("Zoho Sheet Resource ID (or Sheet URL) is required.");
  }

  let worksheetName = (zoho.worksheetName || "").trim();
  if (!worksheetName) {
    const sheets = await fetchZohoSheetWorksheets({ zoho, accessToken });
    worksheetName = sheets[0]?.worksheet_name || "Sheet1";
  }

  const url = `https://sheet.zoho.${dc}/api/v2/${encodeURIComponent(resourceId)}`;
  const body = new URLSearchParams({
    method: "worksheet.records.fetch",
    worksheet_name: worksheetName,
    header_row: "1",
    is_case_sensitive: "false",
  });

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Zoho-oauthtoken ${accessToken}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body,
  });
  const json = (await res.json()) as {
    status?: string;
    error_message?: string;
    records?: Record<string, unknown>[];
  };
  if (!res.ok || json.status === "failure") {
    throw new Error(`Zoho Sheet API error (${res.status}): ${json.error_message || JSON.stringify(json).slice(0, 250)}`);
  }
  return Array.isArray(json.records) ? json.records : [];
}

function flattenZohoRecord(raw: Record<string, unknown>): Record<string, unknown> {
  const flat: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const obj = v as Record<string, unknown>;
      // Zoho Name fields come as { Name_First, Name_Last }, { first_name, last_name }, or { display_value }
      if ("display_value" in obj) {
        flat[k] = obj.display_value;
      } else if ("Name_First" in obj || "Name_Last" in obj) {
        flat[k] = [obj.Name_First, obj.Name_Last].filter(Boolean).join(" ").trim();
      } else if ("first_name" in obj || "last_name" in obj) {
        flat[k] = [obj.first_name, obj.last_name].filter(Boolean).join(" ").trim();
      } else {
        flat[k] = JSON.stringify(obj);
      }
      for (const [subK, subV] of Object.entries(obj)) {
        flat[`${k}.${subK}`] = subV;
      }
    } else if (Array.isArray(v)) {
      flat[k] = v.length > 0 ? `${v.length} file(s)` : "";
    } else {
      flat[k] = v;
    }
  }
  return flat;
}

/**
 * Fetches attendance records from Zoho Forms REST API v1 (https://www.zohoapis.{dc}/forms/v1).
 * Matches exact Zoho Forms v1 envelope: { code: "SUCCESS", data: { forms/records: [...], info: { has_more } } }.
 */
export async function fetchZohoFormsRecords(params: {
  zoho: ZohoIntegration;
  accessToken: string;
  maxPages?: number;
}): Promise<Record<string, unknown>[]> {
  const { zoho, accessToken } = params;
  const maxPages = params.maxPages ?? 15;
  const dc = zoho.dc || "com";
  const apiRoot = `https://www.zohoapis.${dc}/forms/v1`;
  const headers = {
    Authorization: `Zoho-oauthtoken ${accessToken}`,
    Accept: "application/json",
  };

  let formId = (zoho.formLinkName || "").trim();

  // Discover numeric form ID from /forms when link/api_name is provided
  if (!/^\d+$/.test(formId)) {
    const formsRes = await fetch(`${apiRoot}/forms?limit=100&page=1`, { headers });
    if (formsRes.ok) {
      const formsJson = (await formsRes.json()) as {
        data?: { forms?: Record<string, unknown>[] } | Record<string, unknown>[];
        forms?: Record<string, unknown>[];
      };
      const formsList = Array.isArray(formsJson.data)
        ? formsJson.data
        : formsJson.data && Array.isArray(formsJson.data.forms)
        ? formsJson.data.forms
        : Array.isArray(formsJson.forms)
        ? formsJson.forms
        : [];
      const targetNorm = formId.toLowerCase();
      const matched =
        formsList.find((f) => {
          const apiName = String(f.api_name ?? f.link_name ?? "").toLowerCase();
          const title = String(f.display_name ?? f.title ?? f.name ?? "").toLowerCase();
          return (
            apiName === targetNorm ||
            title === targetNorm ||
            apiName.includes(targetNorm) ||
            title.includes("attendance")
          );
        }) ?? formsList[0];
      if (matched?.id) {
        formId = String(matched.id);
      }
    }
  }

  const allRecords: Record<string, unknown>[] = [];
  const endpoint = `${apiRoot}/forms/${encodeURIComponent(formId)}/records`;
  const limit = 100;

  for (let page = 1; page <= maxPages; page++) {
    const qs = new URLSearchParams({
      limit: String(limit),
      page: String(page),
      sort_by: "ADDED_TIME",
      sort_order: "desc",
    });
    const res = await fetch(`${endpoint}?${qs.toString()}`, { headers });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`Zoho Forms API error (${res.status}) at ${endpoint}: ${txt.slice(0, 300)}`);
    }
    const json = (await res.json()) as {
      data?: { records?: Record<string, unknown>[]; info?: { has_more?: boolean } } | Record<string, unknown>[];
      records?: Record<string, unknown>[];
    };
    const batch = Array.isArray(json.data)
      ? json.data
      : json.data && Array.isArray(json.data.records)
      ? json.data.records
      : Array.isArray(json.records)
      ? json.records
      : [];
    const hasMore =
      !Array.isArray(json.data) && json.data?.info ? Boolean(json.data.info.has_more) : batch.length >= limit;

    allRecords.push(...batch.map(flattenZohoRecord));
    if (!hasMore || batch.length === 0) break;
  }

  return allRecords;
}
