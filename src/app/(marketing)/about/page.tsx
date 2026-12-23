import Link from "next/link";

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8 space-y-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-brand-600">About Ruvian CRM</p>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">Modern business software built from real operational workflows.</h1>
      </div>
      <div className="space-y-4 text-sm leading-relaxed text-slate-600">
        <p>
          Too many growing companies are forced to juggle spreadsheets, disconnected invoicing apps, outdated legacy ERPs, and chat threads just to track one project from enquiry to payment.
        </p>
        <p>
          Ruvian CRM was engineered to replace fragmented portals with a clean, multi-tenant cloud suite covering CRM & Sales, Site Inspections, Estimations, BOQ/POQ, Projects, Finance, Procurement, Inventory, Workforce, and Analytics — with strict company-level data isolation from day one.
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { k: "8", v: "Unified navigation panels" },
          { k: "100%", v: "Tenant-isolated APIs & DB" },
          { k: "0", v: "Day-1 bank setup blockers" },
        ].map((stat) => (
          <div key={stat.v} className="rounded-xl border border-slate-200 bg-slate-50 p-5">
            <p className="text-3xl font-extrabold text-brand-600">{stat.k}</p>
            <p className="mt-1 text-xs font-medium text-slate-600">{stat.v}</p>
          </div>
        ))}
      </div>
      <Link href="/signup" className="inline-flex rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-bold text-white hover:bg-brand-700">
        Create Your Workspace
      </Link>
    </div>
  );
}
