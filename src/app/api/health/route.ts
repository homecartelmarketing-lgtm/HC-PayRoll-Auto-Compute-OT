import { NextResponse } from "next/server";
import { getStorageMode } from "@/lib/db/store";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "homecartel-payroll-automation",
    storageMode: getStorageMode(),
    timestamp: new Date().toISOString(),
  });
}
