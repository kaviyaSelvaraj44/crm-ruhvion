"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  Bell,
  Briefcase,
  Building2,
  ChevronDown,
  KeyRound,
  Landmark,
  Layers,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Settings,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button, Field, Input, Modal } from "@/components/ui/primitives";
import { RoleProvider } from "@/components/app/PermissionsContext";

interface ShellProps {
  company: { id: string; name: string; slug: string; currency: string; country: string; defaultTaxRate: number };
  user: { id: string; fullName: string; email: string; role: string };
  companies: { id: string; name: string; slug: string; role: string }[];
  children: React.ReactNode;
}

export function WorkspaceShell({ company, user, companies, children }: ShellProps) {
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);
  const [pwdForm, setPwdForm] = useState({ currentPassword: "", newPassword: "" });
  const [pwdMsg, setPwdMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const base = `/app/${company.slug}`;
  const nav = [
    { href: `${base}/dashboard`, label: "Dashboard", icon: LayoutDashboard },
    { href: `${base}/crm`, label: "CRM & Sales", icon: TrendingUp },
    { href: `${base}/projects`, label: "Projects & Operations", icon: Briefcase },
    { href: `${base}/finance`, label: "Finance & Accounting", icon: Landmark },
    { href: `${base}/procurement`, label: "Procurement & Inventory", icon: Package },
    { href: `${base}/workforce`, label: "Workforce Management", icon: Users },
    { href: `${base}/reports`, label: "Reports & Analytics", icon: BarChart3 },
    { href: `${base}/settings`, label: "Settings", icon: Settings },
  ];

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/signin";
  }

  async function switchCompany(slug: string) {
    if (slug === company.slug) return;
    const res = await fetch("/api/auth/switch-company", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companySlug: slug }),
    });
    if (res.ok) {
      window.location.href = `/app/${slug}/dashboard`;
    }
  }

  async function changePassword(e: React.FormEvent) {
    e.preventDefault();
    setPwdMsg(null);
    const res = await fetch("/api/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-company-slug": company.slug },
      body: JSON.stringify(pwdForm),
    });
    const json = await res.json();
    if (!res.ok) {
      setPwdMsg({ type: "err", text: json.error || "Failed to update password" });
      return;
    }
    setPwdMsg({ type: "ok", text: "Password updated successfully!" });
    setPwdForm({ currentPassword: "", newPassword: "" });
  }

  return (
    <RoleProvider role={user.role}>
    <div className="flex min-h-screen bg-slate-50">
      {/* Mobile backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "no-print fixed inset-y-0 left-0 z-40 flex w-64 flex-col bg-slate-950 text-slate-300 transition-transform duration-200 lg:static lg:translate-x-0",
          sidebarOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex h-16 items-center justify-between border-b border-slate-800 px-4">
          <Link href={`${base}/dashboard`} className="flex items-center gap-2.5 overflow-hidden">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-indigo-600 text-white">
              <Layers className="h-4 w-4" />
            </span>
            <div className="truncate">
              <p className="truncate text-sm font-extrabold tracking-tight text-white">RUVIAN CRM</p>
              <p className="truncate text-[10px] font-medium text-brand-300">{company.name}</p>
            </div>
          </Link>
          <button
            type="button"
            className="rounded-md p-1 text-slate-400 hover:text-white lg:hidden"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {nav.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition",
                  active
                    ? "bg-brand-600 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-900 hover:text-white",
                )}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-slate-800 p-3 text-[11px] text-slate-500">
          <div className="flex items-center justify-between">
            <span>{company.country} · {company.currency}</span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-300">
              Tax {company.defaultTaxRate}%
            </span>
          </div>
          <p className="mt-1 truncate text-[10px] text-slate-600">Tenant: {company.slug}</p>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-20 flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5">
              <Building2 className="h-4 w-4 text-brand-600" />
              {companies.length > 1 ? (
                <select
                  value={company.slug}
                  onChange={(e) => switchCompany(e.target.value)}
                  className="bg-transparent text-xs font-bold text-slate-800 focus:outline-none"
                >
                  {companies.map((c) => (
                    <option key={c.id} value={c.slug}>{c.name}</option>
                  ))}
                </select>
              ) : (
                <span className="text-xs font-bold text-slate-800">{company.name}</span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  setProfileOpen(false);
                }}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-xl border border-slate-200 bg-white p-3 shadow-xl">
                  <p className="text-xs font-bold text-slate-900">Notifications</p>
                  <p className="mt-1 text-xs text-slate-500">Check your Dashboard & Settings for live operational alerts and approvals.</p>
                  <Link
                    href={`${base}/dashboard`}
                    onClick={() => setNotifOpen(false)}
                    className="mt-2 inline-block text-xs font-semibold text-brand-600 hover:underline"
                  >
                    View Dashboard →
                  </Link>
                </div>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setProfileOpen((o) => !o);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-left hover:bg-slate-50"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-600 text-xs font-bold text-white">
                  {user.fullName.slice(0, 1).toUpperCase()}
                </span>
                <div className="hidden sm:block">
                  <p className="text-xs font-bold leading-tight text-slate-900">{user.fullName}</p>
                  <p className="text-[10px] font-medium text-slate-500">{user.role}</p>
                </div>
                <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="truncate text-xs font-semibold text-slate-900">{user.fullName}</p>
                    <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProfileOpen(false);
                      setPwdMsg(null);
                      setPwdOpen(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <KeyRound className="h-3.5 w-3.5" /> Change Password
                  </button>
                  <Link
                    href={`${base}/settings`}
                    onClick={() => setProfileOpen(false)}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    <Settings className="h-3.5 w-3.5" /> Company Settings
                  </Link>
                  <button
                    type="button"
                    onClick={logout}
                    className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50"
                  >
                    <LogOut className="h-3.5 w-3.5" /> Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>

      <Modal open={pwdOpen} onClose={() => setPwdOpen(false)} title="Change Password">
        <form onSubmit={changePassword} className="space-y-4">
          {pwdMsg && (
            <div className={`rounded-lg px-3 py-2 text-xs font-medium ${pwdMsg.type === "ok" ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>
              {pwdMsg.text}
            </div>
          )}
          <Field label="Current Password" required>
            <Input type="password" required value={pwdForm.currentPassword} onChange={(e) => setPwdForm({ ...pwdForm, currentPassword: e.target.value })} />
          </Field>
          <Field label="New Password (min 8 chars)" required>
            <Input type="password" minLength={8} required value={pwdForm.newPassword} onChange={(e) => setPwdForm({ ...pwdForm, newPassword: e.target.value })} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setPwdOpen(false)}>Cancel</Button>
            <Button type="submit">Update Password</Button>
          </div>
        </form>
      </Modal>
    </div>
    </RoleProvider>
  );
}
