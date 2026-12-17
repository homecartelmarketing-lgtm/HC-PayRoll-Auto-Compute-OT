import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { appendAuditLog, readDb, writeDb } from "@/lib/db/store";
import { updateDbUser } from "@/lib/db/users";
import type { UserRole } from "@/lib/types";

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireAuth(["ADMIN"]);
    const { id } = await context.params;
    const body = (await req.json()) as {
      name?: string;
      role?: UserRole;
      active?: boolean;
      password?: string;
    };

    if (body.password !== undefined && body.password.length < 8) {
      return NextResponse.json(
        { error: "New password must be at least 8 characters." },
        { status: 400 }
      );
    }
    if (id === admin.userId && body.active === false) {
      return NextResponse.json(
        { error: "You cannot deactivate your own admin account." },
        { status: 400 }
      );
    }

    const updated = await updateDbUser(id, body);
    if (!updated) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    const db = await readDb();
    appendAuditLog(db, {
      userId: admin.userId,
      userName: admin.name,
      action: "UPDATE_USER",
      entityType: "USER",
      entityId: updated.id,
      details: {
        email: updated.email,
        role: updated.role,
        active: updated.active,
        passwordReset: Boolean(body.password),
      },
    });
    await writeDb(db);

    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
