import { NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { getValidZohoAccessToken } from "@/lib/zoho-sync-service";
import {
  fetchZohoFormsRecords,
  fetchZohoSheetRecords,
  fetchZohoSheetWorksheets,
} from "@/lib/zoho";

export async function GET() {
  try {
    await requireAuth();
    const { db, accessToken } = await getValidZohoAccessToken();
    const provider = db.zoho.provider || "ZOHO_SHEET";

    let worksheets: { worksheet_name: string; worksheet_id: string }[] = [];
    let records: Record<string, unknown>[] = [];

    if (provider === "ZOHO_SHEET") {
      worksheets = await fetchZohoSheetWorksheets({ zoho: db.zoho, accessToken });
      records = await fetchZohoSheetRecords({ zoho: db.zoho, accessToken });
    } else {
      records = await fetchZohoFormsRecords({ zoho: db.zoho, accessToken, maxPages: 1 });
    }

    const headers = records.length > 0 ? Object.keys(records[0]).filter((k) => k !== "row_index") : [];
    return NextResponse.json({
      provider,
      worksheets,
      headers,
      totalRows: records.length,
      sampleRows: records.slice(0, 5),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
