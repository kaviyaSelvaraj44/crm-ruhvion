"use client";

import { useState } from "react";
import { Button, Field, Input, Textarea } from "@/components/ui/primitives";
import { CheckCircle2 } from "lucide-react";

export default function ContactPage() {
  const [form, setForm] = useState({ name: "", email: "", companyName: "", phone: "", message: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/public/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not submit message");
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
      <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Contact Sales</p>
      <h1 className="mt-2 text-3xl font-extrabold text-slate-900">Let&apos;s onboard your company</h1>
      <p className="mt-2 text-sm text-slate-600">Questions about multi-branch rollout, data migration, or enterprise plans? Send us a message.</p>

      {done ? (
        <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
          <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
          <h2 className="mt-3 text-lg font-bold text-emerald-900">Message received!</h2>
          <p className="mt-1 text-sm text-emerald-700">Your inquiry has been saved to our database. Our team will reach out shortly.</p>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-8 space-y-4 rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
          {error && <div className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{error}</div>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Your Name" required>
              <Input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Full name" />
            </Field>
            <Field label="Work Email" required>
              <Input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@company.com" />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Company Name">
              <Input value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} placeholder="Company LLC" />
            </Field>
            <Field label="Phone">
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+971 ..." />
            </Field>
          </div>
          <Field label="Message" required>
            <Textarea rows={4} required value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder="Tell us about your team size and workflows..." />
          </Field>
          <Button type="submit" disabled={busy} className="w-full" size="lg">
            {busy ? "Sending..." : "Send Inquiry"}
          </Button>
        </form>
      )}
    </div>
  );
}
