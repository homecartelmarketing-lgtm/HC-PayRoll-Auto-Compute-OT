"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  CalendarClock,
  CloudCog,
  LogOut,
  ShieldCheck,
  SlidersHorizontal,
  Users,
  Database,
} from "lucide-react";

interface SessionInfo {
  userId: string;
  email: string;
  name: string;
  role: "ADMIN" | "HR_REVIEWER";
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SessionInfo | null>(null);
  const [storageMode, setStorageMode] = useState<string>("local-json");
  const [autoSync, setAutoSync] = useState<{ active: boolean; intervalMinutes: number } | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then(
        (d: {
          user: SessionInfo | null;
          storageMode?: string;
          autoSync?: { active: boolean; intervalMinutes: number };
        }) => {
          if (!active) return;
          if (!d.user) {
            router.replace("/login");
            return;
          }
          setUser(d.user);
          setStorageMode(d.storageMode || "local-json");
          setAutoSync(d.autoSync || null);
          setChecking(false);
        }
      )
      .catch(() => {
        if (active) router.replace("/login");
      });
    return () => {
      active = false;
    };
  }, [router]);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#f6f7f9] text-slate-500 text-sm">
        Loading HomeCartel Payroll workspace…
      </div>
    );
  }

  const navItems = [
    { href: "/", label: "Cutoffs & Payroll", icon: CalendarClock, match: (p: string) => p === "/" || p.startsWith("/cutoffs") },
    { href: "/employees", label: "Employees & Shifts", icon: Users, match: (p: string) => p.startsWith("/employees") },
    { href: "/settings/rates", label: "44-Code Rates & Holidays", icon: SlidersHorizontal, match: (p: string) => p.startsWith("/settings/rates") },
    { href: "/settings/zoho", label: "Zoho Sync & CSV", icon: CloudCog, match: (p: string) => p.startsWith("/settings/zoho") },
    { href: "/settings/users", label: "Users & Security", icon: ShieldCheck, match: (p: string) => p.startsWith("/settings/users") },
    { href: "/guide", label: "How to Use (Tutorial)", icon: BookOpen, match: (p: string) => p.startsWith("/guide") },
  ];

  return (
    <div className="min-h-screen flex bg-[#f6f7f9]">
      {/* Sidebar */}
      <aside className="no-print w-64 shrink-0 bg-slate-950 text-slate-200 flex flex-col border-r border-slate-800">
        <div className="px-5 py-5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-600 flex items-center justify-center font-bold text-white text-sm tracking-tight">
              HC
            </div>
            <div>
              <div className="text-sm font-semibold text-white leading-tight">HomeCartel Payroll</div>
              <div className="text-[11px] text-slate-400">Zoho → HC-Payroll Engine</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = item.match(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-teal-600/20 text-teal-300 border border-teal-500/30"
                    : "text-slate-300 hover:bg-slate-900 hover:text-white border border-transparent"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-2.5">
          <div className="flex items-center gap-2 text-[11px] text-slate-400 bg-slate-900/90 px-2.5 py-1.5 rounded-md border border-slate-800">
            <Database className="w-3.5 h-3.5 text-teal-400 shrink-0" />
            <span>
              Storage:{" "}
              <strong className="text-slate-200">
                {storageMode === "postgres" ? "PostgreSQL" : "Local Dev DB"}
              </strong>
            </span>
          </div>
          {autoSync && (
            <div className="flex items-center justify-between text-[11px] text-slate-400 bg-slate-900/90 px-2.5 py-1.5 rounded-md border border-slate-800">
              <span>Zoho Auto-Sync</span>
              <strong className={autoSync.active ? "text-emerald-400" : "text-slate-400"}>
                {autoSync.active ? `Every ${autoSync.intervalMinutes}m` : "Manual"}
              </strong>
            </div>
          )}

          {user && (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-medium text-white truncate">{user.name}</div>
                <div className="text-[11px] text-slate-400 truncate">{user.role}</div>
              </div>
              <button
                onClick={handleLogout}
                title="Sign out"
                className="p-2 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 min-w-0 overflow-x-hidden">
        <div className="max-w-[1440px] mx-auto px-6 py-6">{children}</div>
      </main>
    </div>
  );
}
