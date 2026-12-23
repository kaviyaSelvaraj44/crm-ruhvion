import Link from "next/link";
import {
  ArrowRight,
  BarChart3,
  Briefcase,
  Building2,
  CheckCircle2,
  Landmark,
  Package,
  ShieldCheck,
  TrendingUp,
  Users,
  Settings2,
} from "lucide-react";

const modules = [
  { icon: TrendingUp, title: "CRM & Sales", desc: "Enquiries, follow-ups, site inspections, estimations, BOQ/POQ, quotations & client conversion." },
  { icon: Briefcase, title: "Projects & Operations", desc: "Active projects, jobcards, schedules, internal work orders, drawings, tasks & live costing." },
  { icon: Landmark, title: "Finance & Accounting", desc: "Standard & milestone invoices, receipts, credit settlements, PDC cheques, expenses & banking." },
  { icon: Package, title: "Procurement & Inventory", desc: "Suppliers, subcontractors, POs, vendor bills, item catalog, GRN & stock movements." },
  { icon: Users, title: "Workforce Management", desc: "UAE-ready employees, project labour attendance, leave approvals, payroll & vehicle fleet." },
  { icon: BarChart3, title: "Reports & Analytics", desc: "Cost variance, sales & purchase VAT, client/vendor SOA, daybook & audit trails." },
  { icon: Building2, title: "Multi-Company SaaS", desc: "Independent isolated workspaces, custom tax rates, currencies & document numbering per tenant." },
  { icon: Settings2, title: "Roles & Controls", desc: "Configurable users, roles, master catalogs, expense headers & approval visibility." },
];

export default function HomePage() {
  return (
    <div>
      {/* Hero */}
      <section className="relative overflow-hidden bg-gradient-to-b from-slate-950 via-slate-900 to-brand-950 text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-20 sm:px-6 lg:grid-cols-2 lg:px-8 lg:py-24">
          <div className="space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-400/30 bg-brand-500/10 px-3.5 py-1 text-xs font-semibold text-brand-200">
              <ShieldCheck className="h-3.5 w-3.5" /> Multi-Tenant Cloud Business Suite
            </span>
            <h1 className="text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Run your entire company from <span className="text-brand-400">one unified workspace</span>.
            </h1>
            <p className="max-w-xl text-base text-slate-300 sm:text-lg">
              Ruvian CRM brings CRM & Sales, Site Inspections, Estimations, BOQ/POQ, Projects, Finance, Procurement, Inventory, HR, and Analytics together — built for independent multi-company SaaS teams.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/signup"
                className="inline-flex items-center gap-2 rounded-xl bg-brand-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-brand-500/25 transition hover:bg-brand-400"
              >
                Create Company Workspace <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/signin"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/10"
              >
                Sign In to Workspace
              </Link>
            </div>
            <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-400" /> Strict tenant isolation</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-400" /> Multi-currency & VAT ready</span>
              <span className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-emerald-400" /> Zero Day-1 bank lockouts</span>
            </div>
          </div>

          {/* Product Preview Card */}
          <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-5 shadow-2xl backdrop-blur">
            <div className="mb-4 flex items-center justify-between border-b border-white/10 pb-3">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
                <span className="ml-2 text-xs font-medium text-slate-400">ruvian.app / company-workspace</span>
              </div>
              <span className="rounded-md bg-brand-500/20 px-2 py-0.5 text-[10px] font-bold text-brand-300">LIVE SAAS</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              {[
                { label: "Pipeline Value", value: "AED 556,500", tone: "text-brand-300" },
                { label: "Active Projects", value: "2 Live Jobs", tone: "text-emerald-300" },
                { label: "Revenue Billed", value: "AED 99,750", tone: "text-white" },
                { label: "Cash & Bank", value: "AED 273,050", tone: "text-amber-300" },
              ].map((kpi) => (
                <div key={kpi.label} className="rounded-xl border border-white/10 bg-white/5 p-3.5">
                  <p className="text-[11px] font-medium text-slate-400">{kpi.label}</p>
                  <p className={`mt-1 text-lg font-bold ${kpi.tone}`}>{kpi.value}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 space-y-2 rounded-xl border border-white/10 bg-white/5 p-3.5">
              <p className="text-xs font-semibold text-slate-300">End-to-End Business Flow</p>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-slate-300">
                {["Enquiry", "Inspection", "Estimation", "BOQ/POQ", "Quotation", "Project", "Billing", "Reports"].map((step, i, arr) => (
                  <span key={step} className="inline-flex items-center gap-1.5">
                    <span className="rounded-md bg-white/10 px-2 py-0.5">{step}</span>
                    {i < arr.length - 1 && <span className="text-brand-400">→</span>}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 8 Modules Grid */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Complete Operating System</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">8 integrated panels. Zero duplicate clutter.</h2>
          <p className="mt-3 text-sm text-slate-600">
            Every department works inside one shared company database — from first sales enquiry to final tax invoice and payroll.
          </p>
        </div>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {modules.map((m) => (
            <div key={m.title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-brand-300 hover:shadow-md">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                <m.icon className="h-5 w-5" />
              </span>
              <h3 className="mt-4 text-base font-bold text-slate-900">{m.title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{m.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="bg-slate-50 border-t border-slate-200 py-16">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-6 px-4 text-center sm:px-6 md:flex-row md:text-left">
          <div>
            <h3 className="text-2xl font-extrabold text-slate-900">Launch your company workspace in 60 seconds.</h3>
            <p className="mt-1 text-sm text-slate-600">Includes default Cash/Petty Cash accounts, tax codes, document numbering, and isolated data storage.</p>
          </div>
          <Link
            href="/signup"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-brand-600 px-6 py-3 text-sm font-bold text-white shadow-sm hover:bg-brand-700"
          >
            Register Your Company <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
