import { NextRequest, NextResponse } from "next/server";
import { setSessionCookie, toSafeUser, verifyPassword } from "@/lib/auth";
import { appendAuditLog, readDb, writeDb } from "@/lib/db/store";
import { findUserByEmail } from "@/lib/db/users";

const loginAttempts = new Map<string, { count: number; lockedUntil: number }>();

export async function POST(req: NextRequest) {
  try {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
    const tracker = loginAttempts.get(ip);
    if (tracker && tracker.lockedUntil > Date.now()) {
      return NextResponse.json(
        { error: "Too many failed login attempts. Please wait 10 minutes and try again." },
        { status: 429 }
      );
    }

    const body = (await req.json()) as { email?: string; password?: string };
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json({ error: "Email and password are required" }, { status: 400 });
    }

    const user = await findUserByEmail(email);
    if (!user || !user.active || !verifyPassword(password, user.passwordHash)) {
      const nextCount = (tracker?.count || 0) + 1;
      loginAttempts.set(ip, {
        count: nextCount >= 8 ? 0 : nextCount,
        lockedUntil: nextCount >= 8 ? Date.now() + 10 * 60 * 1000 : 0,
      });
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    loginAttempts.delete(ip);
    const safe = toSafeUser(user);
    await setSessionCookie(safe);

    const db = await readDb();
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
