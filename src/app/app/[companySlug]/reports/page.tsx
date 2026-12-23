"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Download, Printer } from "lucide-react";
import { useTenantApi } from "@/lib/useTenantApi";
import { Badge, Button, Card, EmptyState, PageHeader, Tabs } from "@/components/ui/primitives";
import { downloadCsv, formatDate, formatMoney } from "@/lib/utils";

type TabId = "variance" | "sales_vat" | "purchase_vat" | "client_soa" | "vendor_soa" | "daybook" | "labour" | "audit";

export default function ReportsPage() {
  const { companySlug } = useParams<{ companySlug: string }>();
  const { apiFetch } = useTenantApi(companySlug);
  const [tab, setTab] = useState<TabId>("variance");
  const [data, setData] = useState<any>(null);

  const load = useCallback(async () => {
    const json = await apiFetch("/api/v1/reports");
    setData(json);
  }, [apiFetch]);

  useEffect(() => {
    load();
  }, [load]);

  if (!data) return <div className="p-8 text-center text-sm text-slate-500">Generating reports...</div>;

  function exportCurrent() {
    if (tab === "variance") {
      downloadCsv("cost-variance.csv", ["Project", "Client", "Quoted", "Budget", "Actual", "Variance", "Margin %"], data.costVariance.map((r: any) => [r.projectCode, r.clientName, r.quoted, r.budget, r.actual, r.variance, r.marginPct]));
    } else if (tab === "sales_vat") {
      downloadCsv("sales-vat.csv", ["Invoice", "Date", "Client", "Subtotal", "Tax Rate", "Tax", "Total"], data.salesVatRows.map((r: any) => [r.invoiceNo, formatDate(r.date), r.client, r.subtotal, r.taxRate, r.taxAmount, r.grandTotal]));
    } else if (tab === "client_soa") {
      downloadCsv("client-soa.csv", ["Client", "Credit Limit", "Old Balance", "Billed", "Paid", "Balance"], data.clientSoa.map((r: any) => [r.name, r.creditLimit, r.oldBalance, r.billed, r.paid, r.balance]));
    } else if (tab === "daybook") {
      downloadCsv("daybook.csv", ["Voucher", "Date", "Type", "Method", "Party", "Account", "Amount"], data.daybookRows.map((r: any) => [r.voucherNo, formatDate(r.date), r.type, r.method, r.party, r.account, r.amount]));
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports & Analytics"
        subtitle="Real-time project variance, VAT compliance, statements of account, daybook & audit log"
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" /> Print</Button>
            <Button variant="secondary" size="sm" onClick={exportCurrent}><Download className="h-3.5 w-3.5" /> Export CSV</Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-4">
        <Card className="p-4"><p className="text-xs text-slate-500">Enquiries / Converted</p><p className="mt-1 text-xl font-extrabold">{data.summary.enquiriesCount} / {data.summary.convertedCount}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Output VAT (Sales)</p><p className="mt-1 text-xl font-extrabold">{formatMoney(data.summary.salesVatTotal, "")}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Input VAT (Purchases)</p><p className="mt-1 text-xl font-extrabold">{formatMoney(data.summary.purchaseVatTotal, "")}</p></Card>
        <Card className="p-4"><p className="text-xs text-slate-500">Net VAT Payable</p><p className="mt-1 text-xl font-extrabold text-brand-700">{formatMoney(data.summary.netVatPayable, "")}</p></Card>
      </div>

      <Tabs
        active={tab}
        onChange={(id) => setTab(id as TabId)}
        tabs={[
          { id: "variance", label: "Cost Variance" },
          { id: "sales_vat", label: "Sales VAT" },
          { id: "purchase_vat", label: "Purchase VAT" },
          { id: "client_soa", label: "Client SOA" },
          { id: "vendor_soa", label: "Vendor SOA" },
          { id: "daybook", label: "Daybook" },
          { id: "labour", label: "Labour Cost" },
          { id: "audit", label: "Audit Trail" },
        ]}
      />

      <Card className="p-4 overflow-x-auto">
        {tab === "variance" && (
          <table className="w-full text-left text-xs">
            <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Project</th><th className="py-2 pr-3">Client</th><th className="py-2 pr-3">Quoted</th><th className="py-2 pr-3">Budget</th><th className="py-2 pr-3">Actual</th><th className="py-2 pr-3">Variance</th><th className="py-2">Margin %</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.costVariance.map((r: any) => (
                <tr key={r.projectCode}><td className="py-2 pr-3 font-mono font-bold text-brand-700">{r.projectCode}</td><td className="py-2 pr-3 font-semibold">{r.clientName}</td><td className="py-2 pr-3">{formatMoney(r.quoted, "")}</td><td className="py-2 pr-3">{formatMoney(r.budget, "")}</td><td className="py-2 pr-3">{formatMoney(r.actual, "")}</td><td className={`py-2 pr-3 font-bold ${r.variance >= 0 ? "text-emerald-700" : "text-rose-600"}`}>{formatMoney(r.variance, "")}</td><td className="py-2 font-bold">{r.marginPct}%</td></tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === "sales_vat" && (
          <table className="w-full text-left text-xs">
            <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Invoice</th><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Client</th><th className="py-2 pr-3">Subtotal</th><th className="py-2 pr-3">VAT</th><th className="py-2">Total</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.salesVatRows.map((r: any) => (
                <tr key={r.invoiceNo}><td className="py-2 pr-3 font-mono font-bold">{r.invoiceNo}</td><td className="py-2 pr-3">{formatDate(r.date)}</td><td className="py-2 pr-3 font-semibold">{r.client}</td><td className="py-2 pr-3">{formatMoney(r.subtotal, "")}</td><td className="py-2 pr-3">{formatMoney(r.taxAmount, "")} ({r.taxRate}%)</td><td className="py-2 font-bold">{formatMoney(r.grandTotal, "")}</td></tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === "purchase_vat" && (
          <table className="w-full text-left text-xs">
            <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Bill</th><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Vendor</th><th className="py-2 pr-3">Source</th><th className="py-2 pr-3">Base</th><th className="py-2 pr-3">VAT</th><th className="py-2">Total</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.purchaseVatRows.map((r: any) => (
                <tr key={r.billNo}><td className="py-2 pr-3 font-mono font-bold">{r.billNo}</td><td className="py-2 pr-3">{formatDate(r.date)}</td><td className="py-2 pr-3 font-semibold">{r.vendor}</td><td className="py-2 pr-3"><Badge label={r.sourceType} /></td><td className="py-2 pr-3">{formatMoney(r.baseAmount, "")}</td><td className="py-2 pr-3">{formatMoney(r.taxAmount, "")}</td><td className="py-2 font-bold">{formatMoney(r.totalAmount, "")}</td></tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === "client_soa" && (
          <table className="w-full text-left text-xs">
            <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Client</th><th className="py-2 pr-3">Credit Limit</th><th className="py-2 pr-3">Old Bal</th><th className="py-2 pr-3">Billed</th><th className="py-2 pr-3">Paid</th><th className="py-2">Outstanding</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.clientSoa.map((r: any) => (
                <tr key={r.name}><td className="py-2 pr-3 font-semibold">{r.name}</td><td className="py-2 pr-3">{formatMoney(r.creditLimit, "")}</td><td className="py-2 pr-3">{formatMoney(r.oldBalance, "")}</td><td className="py-2 pr-3">{formatMoney(r.billed, "")}</td><td className="py-2 pr-3 text-emerald-700">{formatMoney(r.paid, "")}</td><td className="py-2 font-bold">{formatMoney(r.balance, "")}</td></tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === "vendor_soa" && (
          <table className="w-full text-left text-xs">
            <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Vendor</th><th className="py-2 pr-3">Type</th><th className="py-2 pr-3">Old Bal</th><th className="py-2 pr-3">Billed</th><th className="py-2 pr-3">Paid</th><th className="py-2">Payable</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.vendorSoa.map((r: any) => (
                <tr key={r.name}><td className="py-2 pr-3 font-semibold">{r.name}</td><td className="py-2 pr-3"><Badge label={r.type} /></td><td className="py-2 pr-3">{formatMoney(r.oldBalance, "")}</td><td className="py-2 pr-3">{formatMoney(r.billed, "")}</td><td className="py-2 pr-3 text-emerald-700">{formatMoney(r.paid, "")}</td><td className="py-2 font-bold">{formatMoney(r.balance, "")}</td></tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === "daybook" && (
          data.daybookRows.length === 0 ? <EmptyState title="No daybook transactions" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Voucher</th><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Type</th><th className="py-2 pr-3">Method</th><th className="py-2 pr-3">Party</th><th className="py-2 pr-3">Account</th><th className="py-2">Amount</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.daybookRows.map((r: any) => (
                  <tr key={r.voucherNo}><td className="py-2 pr-3 font-mono font-bold">{r.voucherNo}</td><td className="py-2 pr-3">{formatDate(r.date)}</td><td className="py-2 pr-3">{r.type}</td><td className="py-2 pr-3">{r.method}</td><td className="py-2 pr-3">{r.party}</td><td className="py-2 pr-3">{r.account}</td><td className="py-2 font-bold">{formatMoney(r.amount, "")}</td></tr>
                ))}
              </tbody>
            </table>
          )
        )}

        {tab === "labour" && (
          <table className="w-full text-left text-xs">
            <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Employee</th><th className="py-2 pr-3">Project</th><th className="py-2 pr-3">Hrs / OT</th><th className="py-2 pr-3">Rate</th><th className="py-2">Cost</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.labourRows.map((r: any, idx: number) => (
                <tr key={idx}><td className="py-2 pr-3">{formatDate(r.date)}</td><td className="py-2 pr-3 font-semibold">{r.employee}</td><td className="py-2 pr-3 font-mono text-[11px]">{r.project}</td><td className="py-2 pr-3">{r.hours}h / {r.overtime}h</td><td className="py-2 pr-3">{formatMoney(r.rate, "")}</td><td className="py-2 font-bold">{formatMoney(r.cost, "")}</td></tr>
              ))}
            </tbody>
          </table>
        )}

        {tab === "audit" && (
          <table className="w-full text-left text-xs">
            <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Date</th><th className="py-2 pr-3">User</th><th className="py-2 pr-3">Action</th><th className="py-2 pr-3">Entity</th><th className="py-2">Summary</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.auditLogs.map((l: any) => (
                <tr key={l.id}><td className="py-2 pr-3">{formatDate(l.createdAt)}</td><td className="py-2 pr-3 font-semibold">{l.user?.fullName || "System"}</td><td className="py-2 pr-3"><Badge label={l.action} /></td><td className="py-2 pr-3">{l.entity}</td><td className="py-2">{l.summary}</td></tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
