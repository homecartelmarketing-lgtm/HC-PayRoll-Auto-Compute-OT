import crypto from "crypto";
import { Pool } from "pg";
import { hashPassword, toSafeUser } from "@/lib/auth";
import { readDb, writeDb } from "@/lib/db/store";
import type { SafeUser, User, UserRole } from "@/lib/types";

let usersPool: Pool | null = null;
let usersInitPromise: Promise<void> | null = null;

function getPool(): Pool | null {
  if (!process.env.DATABASE_URL) return null;
  if (!usersPool) {
    usersPool = new Pool({
      connectionString: process.env.DATABASE_URL,
      ssl: process.env.PGSSL === "off" ? false : { rejectUnauthorized: false },
    });
  }
  return usersPool;
}

interface DbUserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role: UserRole;
  active: boolean;
  created_at: Date | string;
}

function rowToUser(row: DbUserRow): User {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.password_hash,
    role: row.role,
    active: row.active,
    createdAt:
      row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
  };
}

async function ensureUsersTable(pool: Pool): Promise<void> {
  if (!usersInitPromise) {
    usersInitPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id UUID PRIMARY KEY,
          email TEXT NOT NULL UNIQUE,
          name TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('ADMIN', 'HR_REVIEWER')),
          active BOOLEAN NOT NULL DEFAULT TRUE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS idx_users_email_lower ON users (lower(email));
      `);

      // One-time bootstrap if users table is empty: migrate existing snapshot users or env admin
      const countRes = await pool.query<{ count: string }>("SELECT COUNT(*)::text AS count FROM users");
      if (Number(countRes.rows[0]?.count || 0) === 0) {
        const snapshot = await readDb();
        const initialUsers: User[] =
          snapshot.users && snapshot.users.length > 0
            ? snapshot.users
            : [
                {
                  id: crypto.randomUUID(),
                  email: (process.env.ADMIN_EMAIL || "admin@homecartel.ph").trim().toLowerCase(),
                  name: "HC System Admin",
                  passwordHash: hashPassword(process.env.ADMIN_PASSWORD || "Admin123!"),
                  role: "ADMIN",
                  active: true,
                  createdAt: new Date().toISOString(),
                },
              ];

        for (const u of initialUsers) {
          await pool.query(
            `INSERT INTO users (id, email, name, password_hash, role, active, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             ON CONFLICT (email) DO NOTHING`,
            [u.id, u.email.toLowerCase(), u.name, u.passwordHash, u.role, u.active, u.createdAt]
          );
        }
      }
    })();
  }
  await usersInitPromise;
}

export async function findUserByEmail(email: string): Promise<User | null> {
  const normalized = email.trim().toLowerCase();
  const pool = getPool();
  if (pool) {
    await ensureUsersTable(pool);
    const res = await pool.query<DbUserRow>(
      "SELECT id, email, name, password_hash, role, active, created_at FROM users WHERE lower(email) = $1 LIMIT 1",
      [normalized]
    );
    return res.rows[0] ? rowToUser(res.rows[0]) : null;
  }
  const db = await readDb();
  return db.users.find((u) => u.email.toLowerCase() === normalized) ?? null;
}

export async function findUserById(id: string): Promise<User | null> {
  const pool = getPool();
  if (pool) {
    await ensureUsersTable(pool);
    const res = await pool.query<DbUserRow>(
      "SELECT id, email, name, password_hash, role, active, created_at FROM users WHERE id = $1 LIMIT 1",
      [id]
    );
    return res.rows[0] ? rowToUser(res.rows[0]) : null;
  }
  const db = await readDb();
  return db.users.find((u) => u.id === id) ?? null;
}

export async function listSafeUsers(): Promise<SafeUser[]> {
  const pool = getPool();
  if (pool) {
    await ensureUsersTable(pool);
    const res = await pool.query<DbUserRow>(
      "SELECT id, email, name, password_hash, role, active, created_at FROM users ORDER BY created_at ASC"
    );
    return res.rows.map((r) => toSafeUser(rowToUser(r)));
  }
  const db = await readDb();
  return db.users.map(toSafeUser);
}

export async function createDbUser(params: {
  email: string;
  name: string;
  password: string;
  role: UserRole;
}): Promise<SafeUser> {
  const email = params.email.trim().toLowerCase();
  const name = params.name.trim();
  const passwordHash = hashPassword(params.password);
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();

  const pool = getPool();
  if (pool) {
    await ensureUsersTable(pool);
    const existing = await findUserByEmail(email);
    if (existing) throw new Error("A user with this email already exists.");
    const res = await pool.query<DbUserRow>(
      `INSERT INTO users (id, email, name, password_hash, role, active, created_at)
       VALUES ($1, $2, $3, $4, $5, TRUE, $6)
       RETURNING id, email, name, password_hash, role, active, created_at`,
      [id, email, name, passwordHash, params.role, createdAt]
    );
    return toSafeUser(rowToUser(res.rows[0]));
  }

  const db = await readDb();
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    throw new Error("A user with this email already exists.");
  }
  const created: User = {
    id,
    email,
    name,
    passwordHash,
    role: params.role,
    active: true,
    createdAt,
  };
  db.users.push(created);
  await writeDb(db);
  return toSafeUser(created);
}

export async function updateDbUser(
  id: string,
  updates: {
    name?: string;
    role?: UserRole;
    active?: boolean;
    password?: string;
  }
): Promise<SafeUser | null> {
  const pool = getPool();
  if (pool) {
    await ensureUsersTable(pool);
    const current = await findUserById(id);
    if (!current) return null;

    const nextName = updates.name !== undefined ? updates.name.trim() : current.name;
    const nextRole = updates.role !== undefined ? updates.role : current.role;
    const nextActive = updates.active !== undefined ? updates.active : current.active;
    const nextHash = updates.password ? hashPassword(updates.password) : current.passwordHash;

    const res = await pool.query<DbUserRow>(
      `UPDATE users
       SET name = $2, role = $3, active = $4, password_hash = $5
       WHERE id = $1
       RETURNING id, email, name, password_hash, role, active, created_at`,
      [id, nextName, nextRole, nextActive, nextHash]
    );
    return res.rows[0] ? toSafeUser(rowToUser(res.rows[0])) : null;
  }

  const db = await readDb();
  const user = db.users.find((u) => u.id === id);
  if (!user) return null;
  if (updates.name !== undefined) user.name = updates.name.trim();
  if (updates.role !== undefined) user.role = updates.role;
  if (updates.active !== undefined) user.active = updates.active;
  if (updates.password) user.passwordHash = hashPassword(updates.password);
  await writeDb(db);
  return toSafeUser(user);
}
