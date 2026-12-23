import { Building2, Factory, Wrench, Globe2 } from "lucide-react";

const solutions = [
  { icon: Factory, title: "Steel Fabrication & MEP Contracting", desc: "Manage site inspections, multi-head estimations, BOQ/POQ baselines, drawings, subcontractor POs, and milestone invoicing inside one pipeline." },
  { icon: Wrench, title: "Facility Management & AMC Services", desc: "Track property maintenance clients, short jobcard tickets, recurring AMC reminders, technician assignments, and service catalogs." },
  { icon: Building2, title: "General Contracting & Fit-Out", desc: "Control project budgets, materials issued from store, vendor bills, site labour cost, retention terms, and real-time margin variance." },
  { icon: Globe2, title: "Multi-Company & Multi-Branch Groups", desc: "Run UAE, KSA, India, and international entities with independent workspaces, currencies, tax rates, and strict data isolation." },
];

export default function SolutionsPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Solutions</p>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">Built for real-world operations, not just contact lists.</h1>
      </div>
      <div className="mt-12 grid gap-6 md:grid-cols-2">
        {solutions.map((s) => (
          <div key={s.title} className="rounded-2xl border border-slate-200 bg-white p-7 shadow-sm">
            <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
              <s.icon className="h-6 w-6" />
            </span>
            <h2 className="mt-4 text-lg font-bold text-slate-900">{s.title}</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.desc}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
