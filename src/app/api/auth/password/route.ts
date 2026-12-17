import { NextRequest, NextResponse } from "next/server";
import { requireAuth, verifyPassword } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { appendAuditLog, readDb, writeDb } from "@/lib/db/store";
import { findUserById, updateDbUser } from "@/lib/db/users";

export async function POST(req: NextRequest) {
  try {
    const session = await requireAuth();
    const body = (await req.json()) as {
      currentPassword?: string;
      newPassword?: string;
    };

    const currentPassword = String(body.currentPassword || "");
    const newPassword = String(body.newPassword || "");

    if (!currentPassword || newPassword.length < 8) {
      return NextResponse.json(
        { error: "Current password is required and new password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const existing = await findUserById(session.userId);
    if (!existing || !verifyPassword(currentPassword, existing.passwordHash)) {
      return NextResponse.json({ error: "Current password is incorrect." }, { status: 400 });
    }

    await updateDbUser(existing.id, { password: newPassword });

    const db = await readDb();
    appendAuditLog(db, {
      userId: session.userId,
      userName: session.name,
      action: "CHANGE_OWN_PASSWORD",
      entityType: "USER",
      entityId: existing.id,
      details: { email: existing.email },
    });
    await writeDb(db);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
