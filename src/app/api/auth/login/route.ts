import { NextRequest, NextResponse } from "next/server";
import { setSessionCookie, toSafeUser, verifyPassword } from "@/lib/auth";
import { appendAuditLog, readDb, writeDb } from "@/lib/db/store";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as { email?: string; password?: string };
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
    }

    const db = await readDb();
    const user = db.users.find((u) => u.email.toLowerCase() === email && u.active);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const safe = toSafeUser(user);
    await setSessionCookie(safe);
    appendAuditLog(db, {
      userId: user.id,
      userName: user.name,
      action: "USER_LOGIN",
      entityType: "USER",
      entityId: user.id,
      details: { email: user.email, role: user.role },
    });
    await writeDb(db);

    return NextResponse.json({ user: safe });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Login failed" },
      { status: 500 }
    );
  }
}
