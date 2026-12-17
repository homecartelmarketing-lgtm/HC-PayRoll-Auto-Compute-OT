import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";
import { appendAuditLog, readDb, writeDb } from "@/lib/db/store";
import { createDbUser, listSafeUsers } from "@/lib/db/users";
import type { UserRole } from "@/lib/types";

export async function GET() {
  try {
    await requireAuth(["ADMIN"]);
    const users = await listSafeUsers();
    return NextResponse.json({ users });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const admin = await requireAuth(["ADMIN"]);
    const body = (await req.json()) as {
      email?: string;
      name?: string;
      password?: string;
      role?: UserRole;
    };

    const email = String(body.email || "").trim().toLowerCase();
    const name = String(body.name || "").trim();
    const password = String(body.password || "");
    const role: UserRole = body.role === "ADMIN" ? "ADMIN" : "HR_REVIEWER";

    if (!email || !name || password.length < 8) {
      return NextResponse.json(
        { error: "Valid email, full name, and a password of at least 8 characters are required." },
        { status: 400 }
      );
    }

    const created = await createDbUser({ email, name, password, role });

    const db = await readDb();
    appendAuditLog(db, {
      userId: admin.userId,
      userName: admin.name,
      action: "CREATE_USER",
      entityType: "USER",
      entityId: created.id,
      details: { email: created.email, role: created.role },
    });
    await writeDb(db);

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
