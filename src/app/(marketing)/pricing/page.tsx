import Link from "next/link";
import { Check } from "lucide-react";

const tiers = [
  {
    name: "Starter",
    price: "$49",
    desc: "For small service teams getting started with structured sales & projects.",
    features: ["Up to 5 users", "CRM & Sales Pipeline", "Quotations & Work Orders", "Basic Invoicing & Expenses", "Default Cash & Petty Cash"],
    featured: false,
  },
  {
    name: "Growth",
    price: "$129",
    desc: "Full quote-to-cash, procurement, inventory & HR suite for growing companies.",
    features: ["Up to 25 users", "All 8 integrated modules", "BOQ/POQ & Cost Variance", "Procurement, POs & Inventory", "Payroll, Attendance & Fleet", "VAT & SOA Reports"],
    featured: true,
  },
  {
    name: "Enterprise",
    price: "Custom",
    desc: "Multi-branch groups with dedicated onboarding & migration support.",
    features: ["Unlimited users & branches", "Multi-company switching", "Custom RBAC & approval tiers", "Legacy data migration", "Priority SLA & API access"],
    featured: false,
  },
];

export default function PricingPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Pricing</p>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">Simple per-company SaaS pricing</h1>
        <p className="mt-2 text-sm text-slate-600">Every workspace starts with isolated PostgreSQL data, tax configuration, and automatic document numbering.</p>
      </div>
      <div className="mt-12 grid gap-6 md:grid-cols-3">
        {tiers.map((t) => (
          <div
            key={t.name}
            className={`rounded-2xl border p-7 ${
              t.featured
                ? "border-brand-500 bg-slate-950 text-white shadow-xl"
                : "border-slate-200 bg-white text-slate-900 shadow-sm"
            }`}
          >
            <h2 className="text-lg font-bold">{t.name}</h2>
            <p className={`mt-1 text-xs ${t.featured ? "text-slate-400" : "text-slate-500"}`}>{t.desc}</p>
            <div className="mt-5 flex items-baseline gap-1">
              <span className="text-4xl font-extrabold">{t.price}</span>
              {t.price !== "Custom" && <span className={`text-sm ${t.featured ? "text-slate-400" : "text-slate-500"}`}>/company/mo</span>}
            </div>
            <ul className="mt-6 space-y-2.5 text-sm">
              {t.features.map((f) => (
                <li key={f} className="flex items-start gap-2">
                  <Check className={`mt-0.5 h-4 w-4 shrink-0 ${t.featured ? "text-brand-400" : "text-emerald-600"}`} />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <Link
              href={t.price === "Custom" ? "/contact" : "/signup"}
              className={`mt-7 block w-full rounded-xl py-2.5 text-center text-sm font-bold transition ${
                t.featured
                  ? "bg-brand-500 text-white hover:bg-brand-400"
                  : "bg-slate-900 text-white hover:bg-slate-800"
              }`}
            >
              {t.price === "Custom" ? "Contact Sales" : "Start Free Trial"}
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
