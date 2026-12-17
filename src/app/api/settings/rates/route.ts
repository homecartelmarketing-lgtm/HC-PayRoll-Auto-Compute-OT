import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { appendAuditLog, readDb, writeDb } from "@/lib/db/store";
import type { DayTypeRateDetail } from "@/lib/types";

export async function GET() {
  try {
    await requireAuth();
    const db = await readDb();
    return NextResponse.json({ rateSets: db.rateSets });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = (await req.json()) as {
      rateSetId?: string;
      details?: Pick<DayTypeRateDetail, "dayTypeCode" | "rateValue">[];
    };

    const db = await readDb();
    const target =
      db.rateSets.find((s) => s.id === body.rateSetId) ?? db.rateSets[0];
    if (!target) {
      return NextResponse.json({ error: "Rate set not found" }, { status: 404 });
    }

    if (Array.isArray(body.details)) {
      const updateMap = new Map(body.details.map((d) => [d.dayTypeCode, Number(d.rateValue)]));
      target.details = target.details.map((d) =>
        updateMap.has(d.dayTypeCode)
          ? { ...d, rateValue: Math.max(0, updateMap.get(d.dayTypeCode)!) }
          : d
      );
    }

    appendAuditLog(db, {
      userId: user.userId,
      userName: user.name,
      action: "UPDATE_DAY_TYPE_RATES",
      entityType: "DAY_TYPE_RATE_SET",
      entityId: target.id,
      details: { updatedCount: body.details?.length ?? 0 },
    });
    await writeDb(db);
    return NextResponse.json({ rateSet: target });
  } catch (err) {
    return handleApiError(err);
  }
}
