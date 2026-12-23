"use client";

import { useState } from "react";
import Link from "next/link";
import { RuvianLogo } from "@/components/marketing/MarketingShell";
import { Button, Field, Input, Select } from "@/components/ui/primitives";
import { ShieldCheck } from "lucide-react";

export default function SignUpPage() {
  const [form, setForm] = useState({
    companyName: "",
    country: "UAE",
    currency: "AED",
    defaultTaxRate: "5",
    trnNumber: "",
    fullName: "",
    email: "",
    phone: "",
    password: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function onCountryChange(country: string) {
    const preset: Record<string, { currency: string; tax: string }> = {
      UAE: { currency: "AED", tax: "5" },
      "Saudi Arabia": { currency: "SAR", tax: "15" },
      India: { currency: "INR", tax: "18" },
      USA: { currency: "USD", tax: "0" },
    };
    const p = preset[country] || { currency: "USD", tax: "0" };
    setForm({ ...form, country, currency: p.currency, defaultTaxRate: p.tax });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Registration failed");
      window.location.href = `/app/${json.company.slug}/dashboard`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not register");
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-brand-50/40 to-slate-100 p-4">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-8 shadow-xl">
        <div className="mb-6 flex flex-col items-center text-center">
          <RuvianLogo />
          <h1 className="mt-4 text-2xl font-extrabold text-slate-900">Register your company workspace</h1>
          <p className="mt-1 text-xs text-slate-500">Creates an isolated tenant with default Cash/Petty Cash accounts, tax codes & numbering.</p>
        </div>

        <form onSubmit={submit} className="space-y-4">
          {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</div>}

          <div className="rounded-xl bg-slate-50 p-4 space-y-3 border border-slate-200/80">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Company Details</p>
            <Field label="Company Name" required>
              <Input required value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} placeholder="e.g. Horizon Contracting LLC" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Country">
                <Select value={form.country} onChange={(e) => onCountryChange(e.target.value)}>
                  <option value="UAE">UAE</option>
                  <option value="Saudi Arabia">Saudi Arabia</option>
                  <option value="India">India</option>
                  <option value="USA">USA</option>
                </Select>
              </Field>
              <Field label="Currency">
                <Input required value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value.toUpperCase() })} />
              </Field>
              <Field label="Tax Rate %">
                <Input type="number" step="0.01" required value={form.defaultTaxRate} onChange={(e) => setForm({ ...form, defaultTaxRate: e.target.value })} />
              </Field>
            </div>
            <Field label="TRN / Tax ID (Optional)">
              <Input value={form.trnNumber} onChange={(e) => setForm({ ...form, trnNumber: e.target.value })} placeholder="100..." />
            </Field>
          </div>

          <div className="rounded-xl bg-slate-50 p-4 space-y-3 border border-slate-200/80">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Company Admin Account</p>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Full Name" required>
                <Input required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} placeholder="Admin Name" />
              </Field>
              <Field label="Phone">
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+971 ..." />
              </Field>
            </div>
            <Field label="Work Email" required>
              <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="admin@company.com" />
            </Field>
            <Field label="Password (min 8 characters)" required>
              <Input type="password" minLength={8} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" />
            </Field>
          </div>

          <Button type="submit" disabled={busy} size="lg" className="w-full">
            {busy ? "Creating Workspace..." : "Create Workspace & Launch Dashboard"}
          </Button>
          <p className="flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Every company gets strict tenant-level isolation.
          </p>
        </form>

        <p className="mt-5 text-center text-xs text-slate-600">
          Already have a workspace?{" "}
          <Link href="/signin" className="font-semibold text-brand-600 hover:underline">
            Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
