import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getStorageMode } from "@/lib/db/store";
import { getAutoSyncStatus } from "@/lib/zoho-sync-service";

export async function GET() {
  const user = await getSessionUser();
  return NextResponse.json({
    user,
    storageMode: getStorageMode(),
    autoSync: getAutoSyncStatus(),
  });
}
