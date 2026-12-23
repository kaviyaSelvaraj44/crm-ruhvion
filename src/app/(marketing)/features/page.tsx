import Link from "next/link";
import { Check } from "lucide-react";

const groups = [
  {
    title: "CRM & Sales Pipeline",
    items: ["New Lead & Existing Client Enquiries", "Unified Follow-ups, Reminders & Callbacks", "Site Inspections & Verification", "Versioned Estimations (Purchase/Labour/Overhead)", "Distinct BOQ & POQ Management", "Quotations with Tax, Revisions & PO Tracking"],
  },
  {
    title: "Projects & Operations",
    items: ["One-Click Quote → Project + Work Order", "Projects, Jobcards & AMC Types", "Schedule Phases & Invoice Milestones", "Drawings & Document Links", "Live Project Costing (BOQ vs Actual)", "Tasks & Team Assignments"],
  },
  {
    title: "Finance & Accounting",
    items: ["Standard, Advance, Milestone & Credit Note Invoices", "Cash, Bank, Card & Credit Settlement Receipts", "Client Credit Limits & Old Balances", "Unified PDC Cheques Register (Issued & Received)", "Direct Project & Overhead Expenses", "Bank & Default Cash/Petty Cash Accounts"],
  },
  {
    title: "Procurement & Inventory",
    items: ["Suppliers & Subcontractors Directory", "Material & Subcontract Purchase Orders", "Optional Retention % Tracking on POs", "Vendor Bills with VAT & Payment Tracking", "Item Master & Reorder Alerts", "Atomic Stock Movements (GRN / Issue / Return)"],
  },
  {
    title: "Workforce Management",
    items: ["UAE-Compliant Employee Profiles", "Supervisor Flag & Allowances Structure", "Daily & Project Labour Attendance Costing", "Leave Requests & Approval Workflow", "Monthly Payroll Generation", "Vehicle Fleet, Mulkiya/Insurance & Driver Log"],
  },
  {
    title: "Reports, Analytics & SaaS Controls",
    items: ["Project Cost Variance & Margin Report", "Sales VAT & Purchase VAT Reports", "Client & Vendor Statement of Account (SOA)", "Daybook Ledger & Audit Trail Log", "CSV/Excel Export & Print Views", "Strict Multi-Tenant Authorization & Isolation"],
  },
];

export default function FeaturesPage() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
      <div className="max-w-2xl">
        <p className="text-xs font-bold uppercase tracking-widest text-brand-600">Platform Features</p>
        <h1 className="mt-2 text-3xl font-extrabold text-slate-900">Everything required to run contracting, trading & service companies.</h1>
        <p className="mt-3 text-sm text-slate-600">Designed for operational clarity — consolidating dozens of disconnected legacy tools into 8 purposeful panels.</p>
      </div>
      <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {groups.map((g) => (
          <div key={g.title} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-bold text-slate-900">{g.title}</h2>
            <ul className="mt-4 space-y-2.5 text-sm text-slate-600">
              {g.items.map((item) => (
                <li key={item} className="flex items-start gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="mt-12 text-center">
        <Link href="/signup" className="inline-flex rounded-xl bg-brand-600 px-6 py-3 text-sm font-bold text-white hover:bg-brand-700">
          Get Started Free
        </Link>
      </div>
    </div>
  );
}
