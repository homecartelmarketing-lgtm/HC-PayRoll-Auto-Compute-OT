import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { appendAuditLog, readDb, recomputeAllOpenCutoffs, writeDb } from "@/lib/db/store";
import type { HolidayType } from "@/lib/types";

export async function GET() {
  try {
    await requireAuth();
    const db = await readDb();
    const holidays = db.holidays.slice().sort((a, b) => a.date.localeCompare(b.date));
    return NextResponse.json({ holidays });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireAuth();
    const body = (await req.json()) as {
      date?: string;
      name?: string;
      holidayType?: HolidayType;
    };
    if (!body.date || !body.name || !body.holidayType) {
      return NextResponse.json({ error: "date, name, and holidayType are required" }, { status: 400 });
    }

    const db = await readDb();
    const existing = db.holidays.find((h) => h.date === body.date);
    if (existing) {
      existing.name = body.name.trim();
      existing.holidayType = body.holidayType;
    } else {
      db.holidays.push({
        id: crypto.randomUUID(),
        date: body.date,
        name: body.name.trim(),
        holidayType: body.holidayType,
      });
    }

    recomputeAllOpenCutoffs(db);
    appendAuditLog(db, {
      userId: user.userId,
      userName: user.name,
      action: "UPSERT_HOLIDAY",
      entityType: "HOLIDAY",
      entityId: body.date,
      details: { name: body.name, holidayType: body.holidayType },
    });
    await writeDb(db);
    return NextResponse.json({ holidays: db.holidays.sort((a, b) => a.date.localeCompare(b.date)) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireAuth();
    const id = req.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

    const db = await readDb();
    db.holidays = db.holidays.filter((h) => h.id !== id);
    recomputeAllOpenCutoffs(db);
    appendAuditLog(db, {
      userId: user.userId,
      userName: user.name,
      action: "DELETE_HOLIDAY",
      entityType: "HOLIDAY",
      entityId: id,
      details: {},
    });
    await writeDb(db);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
