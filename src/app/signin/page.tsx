"use client";

import { useState } from "react";
import Link from "next/link";
import { RuvianLogo } from "@/components/marketing/MarketingShell";
import { Button, Field, Input } from "@/components/ui/primitives";

export default function SignInPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password, remember: true }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Sign in failed");
      window.location.href = `/app/${json.company.slug}/dashboard`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign in failed");
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-slate-50 via-brand-50/40 to-slate-100 p-4">
      <div className="w-full max-w-md space-y-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-xl">
          <div className="mb-6 flex flex-col items-center text-center">
            <RuvianLogo />
            <h1 className="mt-4 text-2xl font-extrabold text-slate-900">Sign in to Ruvian CRM</h1>
            <p className="mt-1 text-xs text-slate-500">Your email automatically opens your assigned company workspace.</p>
          </div>

          <form onSubmit={submit} className="space-y-4">
            {error && <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</div>}
            <Field label="Work Email" required>
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" />
            </Field>
            <Field label="Password" required>
              <Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
            </Field>
            <Button type="submit" disabled={busy} size="lg" className="w-full">
              {busy ? "Signing In..." : "Sign In"}
            </Button>
          </form>

          <p className="mt-5 text-center text-xs text-slate-600">
            New company?{" "}
            <Link href="/signup" className="font-semibold text-brand-600 hover:underline">
              Create your workspace
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
