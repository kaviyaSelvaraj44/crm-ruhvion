"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ClipboardCheck,
  DollarSign,
  Landmark,
  Receipt,
  RefreshCw,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import { useTenantApi } from "@/lib/useTenantApi";
import { Badge, Button, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { formatDate, formatMoney } from "@/lib/utils";

interface DashboardData {
  company: { name: string; slug: string; currency: string; country: string; defaultTaxRate: number; onboardingDismissed: boolean };
  kpis: {
    openEnquiries: number;
    totalEnquiries: number;
    pipelineValue: number;
    pendingApprovals: number;
    activeProjects: number;
    totalProjects: number;
    totalRevenueBilled: number;
    pendingReceivables: number;
    overdueReceivables: number;
    totalCollected: number;
    totalExpenses: number;
    totalPayables: number;
    cashAndBankBalance: number;
  };
  pipelineStages: { stage: string; count: number }[];
  projectSummaries: { id: string; projectCode: string; name: string; jobType: string; clientName: string; status: string; progressPct: number; quotedValue: number; boqBudget: number; actualCost: number }[];
  accounts: { id: string; name: string; accountType: string; currentBalance: number; currency: string }[];
  workforce: { totalEmployees: number; presentToday: number; pendingLeaves: number; expiringDocs30d: number };
  pendingTasks: { id: string; title: string; priority: string; status: string; dueDate: string | null; project?: { projectCode: string } | null }[];
  pendingActivities: { id: string; kind: string; title: string; dueDate: string; client?: { name: string } | null }[];
  pendingCheques: { id: string; direction: string; amount: number; chequeDate: string; partyName: string; chequeNo: string }[];
  recentActivity: { id: string; action: string; entity: string; summary: string; createdAt: string; user?: { fullName: string } | null }[];
  onboardingSteps: { key: string; label: string; done: boolean }[];
}

export default function DashboardPage() {
  const { companySlug } = useParams<{ companySlug: string }>();
  const { apiFetch } = useTenantApi(companySlug);
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const json = await apiFetch("/api/v1/dashboard");
      setData(json);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load dashboard");
    } finally {
      setLoading(false);
    }
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  async function toggleTask(id: string) {
    await apiFetch("/api/v1/projects", {
      method: "PATCH",
      body: JSON.stringify({ entity: "task_status", id, status: "DONE" }),
    });
    load();
  }

  async function toggleActivity(id: string) {
    await apiFetch("/api/v1/crm", {
      method: "PATCH",
      body: JSON.stringify({ entity: "activity_toggle", id }),
    });
    load();
  }

  async function dismissOnboarding() {
    await apiFetch("/api/v1/settings", {
      method: "PATCH",
      body: JSON.stringify({ entity: "company", onboardingDismissed: true }),
    });
    load();
  }

  if (loading && !data) {
    return <div className="p-8 text-center text-sm text-slate-500">Loading workspace dashboard...</div>;
  }
  if (error || !data) {
    return <div className="rounded-xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700">{error || "Unable to load dashboard"}</div>;
  }

  const cur = data.company.currency;
  const maxStage = Math.max(1, ...data.pipelineStages.map((s) => s.count));
  const incompleteSteps = data.onboardingSteps.filter((s) => !s.done);
  const base = `/app/${companySlug}`;

  const kpiCards = [
    { label: "Open Enquiries / Pipeline", value: String(data.kpis.openEnquiries), sub: formatMoney(data.kpis.pipelineValue, cur), icon: TrendingUp, href: `${base}/crm`, tone: "text-brand-600 bg-brand-50" },
    { label: "Pending Approvals", value: String(data.kpis.pendingApprovals), sub: "Quotes, estimates & leave", icon: ClipboardCheck, href: `${base}/crm`, tone: "text-amber-600 bg-amber-50" },
    { label: "Active Projects", value: String(data.kpis.activeProjects), sub: `${data.kpis.totalProjects} total jobs`, icon: Briefcase, href: `${base}/projects`, tone: "text-indigo-600 bg-indigo-50" },
    { label: "Revenue Billed", value: formatMoney(data.kpis.totalRevenueBilled, cur), sub: `${formatMoney(data.kpis.totalCollected, cur)} collected`, icon: Receipt, href: `${base}/finance`, tone: "text-emerald-600 bg-emerald-50" },
    { label: "Pending Receivables", value: formatMoney(data.kpis.pendingReceivables, cur), sub: data.kpis.overdueReceivables > 0 ? `${formatMoney(data.kpis.overdueReceivables, cur)} overdue` : "No overdue invoices", icon: DollarSign, href: `${base}/finance`, tone: data.kpis.overdueReceivables > 0 ? "text-rose-600 bg-rose-50" : "text-slate-600 bg-slate-100" },
    { label: "Cash & Bank Balance", value: formatMoney(data.kpis.cashAndBankBalance, cur), sub: `${data.accounts.length} active accounts`, icon: Landmark, href: `${base}/finance`, tone: "text-sky-600 bg-sky-50" },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${data.company.name} — Dashboard`}
        subtitle={`${data.company.country} · ${cur} · Default Tax ${data.company.defaultTaxRate}%`}
        actions={
          <Button variant="secondary" size="sm" onClick={load}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
          </Button>
        }
      />

      {/* Non-blocking Onboarding Banner (replaces Star Fab's 29 bank redirects!) */}
      {!data.company.onboardingDismissed && incompleteSteps.length > 0 && (
        <Card className="border-brand-200 bg-brand-50/60 p-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-brand-700">Workspace Setup Checklist</p>
              <p className="mt-0.5 text-xs text-slate-600">All modules work right now using default Cash/Petty Cash accounts. Finish setup anytime:</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {data.onboardingSteps.map((s) => (
                  <span
                    key={s.key}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${
                      s.done ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    <CheckCircle2 className={`h-3.5 w-3.5 ${s.done ? "text-emerald-600" : "text-slate-300"}`} />
                    {s.label}
                  </span>
                ))}
              </div>
            </div>
            <button type="button" onClick={dismissOnboarding} className="rounded-md p-1 text-slate-400 hover:bg-white hover:text-slate-700">
              <X className="h-4 w-4" />
            </button>
          </div>
        </Card>
      )}

      {/* 6 Focused KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpiCards.map((k) => (
          <Link key={k.label} href={k.href}>
            <Card className="p-5 transition hover:border-brand-300 hover:shadow-md">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-500">{k.label}</p>
                  <p className="mt-1.5 truncate text-2xl font-extrabold tracking-tight text-slate-900">{k.value}</p>
                  <p className="mt-1 truncate text-xs text-slate-500">{k.sub}</p>
                </div>
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${k.tone}`}>
                  <k.icon className="h-5 w-5" />
                </span>
              </div>
            </Card>
          </Link>
        ))}
      </div>

      {/* Pipeline + Financial Snapshot */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Enquiry Pipeline</h2>
            <Link href={`${base}/crm`} className="text-xs font-semibold text-brand-600 hover:underline">Open CRM →</Link>
          </div>
          <div className="space-y-3">
            {data.pipelineStages.map((s) => (
              <div key={s.stage} className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="font-medium text-slate-700">{s.stage.replace(/_/g, " ")}</span>
                  <span className="font-bold text-slate-900">{s.count}</span>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-brand-500 to-indigo-500"
                    style={{ width: `${Math.max(s.count > 0 ? 10 : 0, (s.count / maxStage) * 100)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Accounts & Workforce Overview</h2>
            <Link href={`${base}/finance`} className="text-xs font-semibold text-brand-600 hover:underline">View Finance →</Link>
          </div>
          <div className="space-y-2.5">
            {data.accounts.map((a) => (
              <div key={a.id} className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                <div>
                  <p className="font-semibold text-slate-800">{a.name}</p>
                  <p className="text-[10px] text-slate-500">{a.accountType.replace(/_/g, " ")}</p>
                </div>
                <span className="font-bold text-slate-900">{formatMoney(a.currentBalance, a.currency)}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 sm:grid-cols-4">
            <div className="rounded-lg bg-slate-50 p-2.5 text-center">
              <Users className="mx-auto h-4 w-4 text-brand-600" />
              <p className="mt-1 text-base font-bold text-slate-900">{data.workforce.totalEmployees}</p>
              <p className="text-[10px] text-slate-500">Employees</p>
            </div>
            <div className="rounded-lg bg-emerald-50 p-2.5 text-center">
              <p className="mt-1 text-base font-bold text-emerald-700">{data.workforce.presentToday}</p>
              <p className="text-[10px] text-emerald-700">Present Today</p>
            </div>
            <div className="rounded-lg bg-amber-50 p-2.5 text-center">
              <p className="mt-1 text-base font-bold text-amber-700">{data.workforce.pendingLeaves}</p>
              <p className="text-[10px] text-amber-700">Leave Pending</p>
            </div>
            <div className="rounded-lg bg-rose-50 p-2.5 text-center">
              <AlertTriangle className="mx-auto h-3.5 w-3.5 text-rose-600" />
              <p className="text-base font-bold text-rose-700">{data.workforce.expiringDocs30d}</p>
              <p className="text-[10px] text-rose-700">Docs Expiring</p>
            </div>
          </div>
        </Card>
      </div>

      {/* Active Projects Progress Table */}
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-900">Active Projects & Progress</h2>
          <Link href={`${base}/projects`} className="text-xs font-semibold text-brand-600 hover:underline">Manage Projects →</Link>
        </div>
        {data.projectSummaries.length === 0 ? (
          <EmptyState title="No projects yet" description="Convert an approved quotation or create a project/jobcard." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2 pr-3">Code</th>
                  <th className="py-2 pr-3">Project / Job</th>
                  <th className="py-2 pr-3">Client</th>
                  <th className="py-2 pr-3">Quoted</th>
                  <th className="py-2 pr-3">Actual Cost</th>
                  <th className="py-2 pr-3">Progress</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.projectSummaries.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-mono font-semibold text-brand-700">{p.projectCode}</td>
                    <td className="py-2.5 pr-3 font-medium text-slate-900">{p.name}</td>
                    <td className="py-2.5 pr-3 text-slate-600">{p.clientName}</td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-800">{formatMoney(p.quotedValue, cur)}</td>
                    <td className="py-2.5 pr-3 text-slate-700">{formatMoney(p.actualCost, cur)}</td>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200">
                          <div className="h-full rounded-full bg-brand-600" style={{ width: `${p.progressPct}%` }} />
                        </div>
                        <span className="font-semibold text-slate-700">{p.progressPct}%</span>
                      </div>
                    </td>
                    <td className="py-2.5"><Badge status={p.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Pending Tasks / Follow-ups & Audit Feed */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-900">Pending Tasks & Follow-ups</h2>
          {data.pendingTasks.length === 0 && data.pendingActivities.length === 0 ? (
            <EmptyState title="All caught up!" description="No pending tasks or follow-ups." />
          ) : (
            <div className="space-y-2">
              {data.pendingTasks.map((t) => (
                <div key={t.id} className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-800">{t.title}</p>
                    <p className="text-[10px] text-slate-500">Task · {t.project?.projectCode || "General"} · Due {formatDate(t.dueDate)}</p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => toggleTask(t.id)}>Done</Button>
                </div>
              ))}
              {data.pendingActivities.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-3 rounded-lg border border-blue-100 bg-blue-50/40 px-3 py-2 text-xs">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-800">{a.title}</p>
                    <p className="text-[10px] text-slate-500">{a.kind.replace(/_/g, " ")} · {a.client?.name || "Lead"} · Due {formatDate(a.dueDate)}</p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => toggleActivity(a.id)}>Complete</Button>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h2 className="mb-3 text-sm font-bold text-slate-900">Recent Company Activity</h2>
          {data.recentActivity.length === 0 ? (
            <EmptyState title="No activity yet" />
          ) : (
            <div className="space-y-2.5">
              {data.recentActivity.map((log) => (
                <div key={log.id} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-2 text-xs last:border-0">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-800">{log.summary}</p>
                    <p className="text-[10px] text-slate-500">{log.user?.fullName || "System"} · {log.entity} ({log.action})</p>
                  </div>
                  <span className="shrink-0 text-[10px] text-slate-400">{formatDate(log.createdAt)}</span>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
