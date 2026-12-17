import { NextRequest, NextResponse } from "next/server";
import { runZohoSync } from "@/lib/zoho-sync-service";

export async function GET(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") || "";
  if (cronSecret && auth !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized cron trigger" }, { status: 401 });
  }
  const result = await runZohoSync({ userId: null, userName: "Scheduled Cron" });
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
