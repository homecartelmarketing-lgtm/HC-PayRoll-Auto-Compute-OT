import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { appendAuditLog, readDb, recomputeAllOpenCutoffs, writeDb } from "@/lib/db/store";
import type { CompanyPolicy } from "@/lib/types";

export async function GET() {
  try {
    await requireAuth();
    const db = await readDb();
    return NextResponse.json({ policy: db.policy });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireAuth(["ADMIN", "HR_REVIEWER"]);
    const body = (await req.json()) as Partial<CompanyPolicy>;
    const db = await readDb();

    db.policy = {
      ...db.policy,
      ...body,
      id: 1,
      standardWorkHours: Number(body.standardWorkHours ?? db.policy.standardWorkHours),
      lateGraceMinutes: Number(body.lateGraceMinutes ?? db.policy.lateGraceMinutes),
      otMinThresholdMinutes: Number(body.otMinThresholdMinutes ?? db.policy.otMinThresholdMinutes),
      monthlyRateMinimumDays: Number(body.monthlyRateMinimumDays ?? db.policy.monthlyRateMinimumDays),
      defaultFirstHalfDays: Number(body.defaultFirstHalfDays ?? db.policy.defaultFirstHalfDays),
      defaultSecondHalfDays: Number(body.defaultSecondHalfDays ?? db.policy.defaultSecondHalfDays),
      updatedAt: new Date().toISOString(),
    };

    recomputeAllOpenCutoffs(db);
    appendAuditLog(db, {
      userId: user.userId,
      userName: user.name,
      action: "UPDATE_POLICY",
      entityType: "COMPANY_POLICY",
      entityId: "1",
      details: {
        lateGraceMinutes: db.policy.lateGraceMinutes,
        otMinThresholdMinutes: db.policy.otMinThresholdMinutes,
        monthlyRateMinimumDays: db.policy.monthlyRateMinimumDays,
      },
    });
    await writeDb(db);
    return NextResponse.json({ policy: db.policy });
  } catch (err) {
    return handleApiError(err);
  }
}
