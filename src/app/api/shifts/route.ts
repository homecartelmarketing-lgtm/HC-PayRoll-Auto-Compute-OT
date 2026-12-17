import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { appendAuditLog, readDb, recomputeAllOpenCutoffs, writeDb } from "@/lib/db/store";
import type { Shift } from "@/lib/types";

export async function GET() {
  try {
    await requireAuth();
    const db = await readDb();
    return NextResponse.json({ shifts: db.shifts });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = (await req.json()) as Partial<Shift>;
    const code = String(body.code || "").trim().toUpperCase();
    const name = String(body.name || "").trim();
    if (!code || !name || !body.startTime || !body.endTime) {
      return NextResponse.json({ error: "code, name, startTime, and endTime are required" }, { status: 400 });
    }

    const db = await readDb();
    if (db.shifts.some((s) => s.code.toUpperCase() === code)) {
      return NextResponse.json({ error: `Shift code ${code} already exists` }, { status: 409 });
    }

    const shift: Shift = {
      id: crypto.randomUUID(),
      code,
      name,
      startTime: body.startTime,
      endTime: body.endTime,
      breakMinutes: Number(body.breakMinutes ?? 60),
      workDays: Array.isArray(body.workDays) && body.workDays.length > 0 ? body.workDays : [1, 2, 3, 4, 5],
      isOvernight: Boolean(body.isOvernight),
    };

    db.shifts.push(shift);
    recomputeAllOpenCutoffs(db);
    appendAuditLog(db, {
      userId: user.userId,
      userName: user.name,
      action: "CREATE_SHIFT",
      entityType: "SHIFT",
      entityId: shift.id,
      details: { code: shift.code, startTime: shift.startTime, endTime: shift.endTime },
    });
    await writeDb(db);
    return NextResponse.json({ shift }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
