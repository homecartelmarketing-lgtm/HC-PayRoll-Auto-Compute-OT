import { NextResponse } from "next/server";
import { getStorageMode } from "@/lib/db/store";
import { getAutoSyncStatus } from "@/lib/zoho-sync-service";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "homecartel-payroll-automation",
    storageMode: getStorageMode(),
    autoSync: getAutoSyncStatus(),
    timestamp: new Date().toISOString(),
  });
}
