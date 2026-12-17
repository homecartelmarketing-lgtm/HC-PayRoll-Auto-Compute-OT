"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/AppShell";
import type { SafeUser, UserRole } from "@/lib/types";
import { KeyRound, ShieldCheck, UserPlus } from "lucide-react";

export default function UsersSecurityPage() {
  const [me, setMe] = useState<{ userId: string; email: string; name: string; role: UserRole } | null>(
    null
  );
  const [users, setUsers] = useState<SafeUser[]>([]);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Change own password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  // Create user (Admin)
  const [newUser, setNewUser] = useState({
    name: "",
    email: "",
    password: "",
    role: "HR_REVIEWER" as UserRole,
  });

  // Reset another user's password (Admin)
  const [resetMap, setResetMap] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const meRes = await fetch("/api/auth/me");
    if (meRes.ok) {
      const d = (await meRes.json()) as {
        user: { userId: string; email: string; name: string; role: UserRole } | null;
      };
      setMe(d.user);
      if (d.user?.role === "ADMIN") {
        const uRes = await fetch("/api/users");
        if (uRes.ok) {
          const ud = (await uRes.json()) as { users: SafeUser[] };
          setUsers(ud.users);
        }
      }
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleChangeOwnPassword(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/auth/password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    const d = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMsg({ type: "err", text: d.error || "Could not update password" });
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setMsg({ type: "ok", text: "Your password was updated in PostgreSQL." });
  }

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newUser),
    });
    const d = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMsg({ type: "err", text: d.error || "Failed to create user" });
      return;
    }
    setNewUser({ name: "", email: "", password: "", role: "HR_REVIEWER" });
    setMsg({ type: "ok", text: "New user account saved to PostgreSQL users table." });
    await load();
  }

  async function toggleActive(u: SafeUser) {
    setMsg(null);
    const res = await fetch(`/api/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ active: !u.active }),
    });
    const d = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMsg({ type: "err", text: d.error || "Failed to update user" });
      return;
    }
    setMsg({ type: "ok", text: `${u.email} is now ${!u.active ? "Active" : "Deactivated"}.` });
    await load();
  }

  async function resetUserPassword(u: SafeUser) {
    const pw = resetMap[u.id] || "";
    if (pw.length < 8) {
      setMsg({ type: "err", text: "Reset password must be at least 8 characters." });
      return;
    }
    const res = await fetch(`/api/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: pw }),
    });
    const d = (await res.json()) as { error?: string };
    if (!res.ok) {
      setMsg({ type: "err", text: d.error || "Password reset failed" });
      return;
    }
    setResetMap((p) => ({ ...p, [u.id]: "" }));
    setMsg({ type: "ok", text: `Password updated in PostgreSQL for ${u.email}.` });
  }

  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-teal-700" />
          Users &amp; Account Security
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          All accounts and scrypt-hashed passwords are stored in the PostgreSQL{" "}
          <span className="font-mono text-xs bg-slate-200/70 px-1.5 py-0.5 rounded">users</span>{" "}
          table.
        </p>
      </div>

      {msg && (
        <div
          className={`mb-5 px-4 py-3 rounded-xl text-xs font-medium border ${
            msg.type === "ok"
              ? "bg-teal-50 border-teal-200 text-teal-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
          }`}
        >
          {msg.text}
        </div>
      )}

      {/* Change Own Password */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 mb-6 max-w-xl">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
          <KeyRound className="w-4 h-4 text-teal-700" />
          Change Your Password ({me?.email})
        </h2>
        <form onSubmit={handleChangeOwnPassword} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">Current Password</label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              New Password (min 8 characters)
            </label>
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white font-semibold cursor-pointer"
          >
            Update Password
          </button>
        </form>
      </div>

      {/* Admin User Management */}
      {me?.role === "ADMIN" && (
        <>
          <div className="bg-white rounded-xl border border-slate-200 p-5 mb-6">
            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2 mb-3">
              <UserPlus className="w-4 h-4 text-teal-700" />
              Add HR / Admin User
            </h2>
            <form onSubmit={handleCreateUser} className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
              <input
                required
                placeholder="Full Name"
                value={newUser.name}
                onChange={(e) => setNewUser({ ...newUser, name: e.target.value })}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="email"
                required
                placeholder="email@homecartel.ph"
                value={newUser.email}
                onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <input
                type="password"
                required
                minLength={8}
                placeholder="Initial password (8+ chars)"
                value={newUser.password}
                onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              />
              <select
                value={newUser.role}
                onChange={(e) => setNewUser({ ...newUser, role: e.target.value as UserRole })}
                className="px-3 py-2 border border-slate-300 rounded-lg"
              >
                <option value="HR_REVIEWER">HR_REVIEWER</option>
                <option value="ADMIN">ADMIN</option>
              </select>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-semibold cursor-pointer"
              >
                Create User
              </button>
            </form>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
              Database User Accounts ({users.length})
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                    <th className="py-3 px-4">Name / Email</th>
                    <th className="py-3 px-3">Role</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3">Reset Password</th>
                    <th className="py-3 px-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{u.name}</div>
                        <div className="font-mono text-slate-500">{u.email}</div>
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold">{u.role}</td>
                      <td className="py-3 px-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            u.active
                              ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                              : "bg-slate-100 text-slate-500 border border-slate-200"
                          }`}
                        >
                          {u.active ? "ACTIVE" : "DISABLED"}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="password"
                            placeholder="New password (8+)"
                            value={resetMap[u.id] || ""}
                            onChange={(e) =>
                              setResetMap((p) => ({ ...p, [u.id]: e.target.value }))
                            }
                            className="w-36 px-2 py-1 border border-slate-300 rounded text-xs"
                          />
                          <button
                            type="button"
                            onClick={() => resetUserPassword(u)}
                            className="px-2.5 py-1 rounded bg-teal-700 hover:bg-teal-800 text-white font-semibold cursor-pointer"
                          >
                            Set
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {u.id !== me.userId && (
                          <button
                            type="button"
                            onClick={() => toggleActive(u)}
                            className={`px-2.5 py-1 rounded font-semibold border cursor-pointer ${
                              u.active
                                ? "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                                : "bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                            }`}
                          >
                            {u.active ? "Deactivate" : "Reactivate"}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </AppShell>
  );
}
