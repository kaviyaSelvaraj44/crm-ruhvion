"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowRightCircle, Check, Download, Pencil, Plus, Printer, Trash2 } from "lucide-react";
import { useTenantApi } from "@/lib/useTenantApi";
import { usePermissions } from "@/components/app/PermissionsContext";
import { AlertBanner, Badge, Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, Select, Tabs, Textarea } from "@/components/ui/primitives";
import { downloadCsv, formatDate, formatMoney } from "@/lib/utils";

type TabId = "enquiries" | "inspections" | "estimations" | "boq" | "quotations" | "clients" | "activities";

const tabLabels: Record<TabId, string> = {
  enquiries: "Enquiry",
  inspections: "Inspection",
  estimations: "Estimation",
  boq: "BOQ / POQ",
  quotations: "Quotation",
  clients: "Client",
  activities: "Follow-up",
};

export default function CrmPage() {
  const { companySlug } = useParams<{ companySlug: string }>();
  const { apiFetch } = useTenantApi(companySlug);
  const { can } = usePermissions();
  const [tab, setTab] = useState<TabId>("enquiries");
  const [data, setData] = useState<any>(null);
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [confirm, setConfirm] = useState<{ entity: string; id: string; label: string; isArchive?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);

  const canCreate = can("crm", "create");
  const canEdit = can("crm", "edit");
  const canApprove = can("crm", "approve");
  const canDelete = can("crm", "delete");

  const load = useCallback(async () => {
    const json = await apiFetch("/api/v1/crm");
    setData(json);
  }, [apiFetch]);

  useEffect(() => {
    load().catch((e) => setFeedback({ type: "error", text: e.message }));
  }, [load]);

  function openCreate() {
    setEditingId(null);
    setForm({ clientType: "NEW_LEAD", docType: "BOQ", kind: "FOLLOW_UP" });
    setModal(tab === "clients" ? "client" : tab === "inspections" ? "inspection" : tab === "estimations" ? "estimation" : tab === "boq" ? "boq" : tab === "quotations" ? "quotation" : tab === "activities" ? "activity" : "enquiry");
  }

  function openEdit(kind: string, row: Record<string, any>) {
    setEditingId(row.id);
    setForm({
      ...row,
      dueDate: row.dueDate ? formatDate(row.dueDate) : "",
      scheduledAt: row.scheduledAt ? new Date(row.scheduledAt).toISOString().slice(0, 16) : "",
    });
    setModal(kind);
  }

  async function submitForm(entity: string, payload: Record<string, any>) {
    setFeedback(null);
    try {
      if (editingId) {
        await apiFetch("/api/v1/crm", { method: "PATCH", body: JSON.stringify({ entity, id: editingId, ...payload }) });
        setFeedback({ type: "success", text: "Record updated successfully." });
      } else {
        await apiFetch("/api/v1/crm", { method: "POST", body: JSON.stringify({ entity, ...payload }) });
        setFeedback({ type: "success", text: "Record created successfully." });
      }
      setModal(null);
      setEditingId(null);
      setForm({});
      await load();
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof Error ? e.message : "Failed to save" });
    }
  }

  async function patch(payload: Record<string, any>, successMsg?: string) {
    setFeedback(null);
    try {
      await apiFetch("/api/v1/crm", { method: "PATCH", body: JSON.stringify(payload) });
      await load();
      if (successMsg) setFeedback({ type: "success", text: successMsg });
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof Error ? e.message : "Action failed" });
    }
  }

  async function convertQuote(quotationId: string) {
    setFeedback(null);
    try {
      await apiFetch("/api/v1/crm", { method: "POST", body: JSON.stringify({ entity: "convert_quote_to_project", quotationId }) });
      await load();
      setFeedback({ type: "success", text: "Quotation converted into Project & Work Order!" });
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof Error ? e.message : "Conversion failed" });
    }
  }

  async function confirmDelete() {
    if (!confirm) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/v1/crm?entity=${encodeURIComponent(confirm.entity)}&id=${encodeURIComponent(confirm.id)}`, { method: "DELETE" });
      setConfirm(null);
      await load();
      setFeedback({ type: "success", text: confirm.isArchive ? "Record archived successfully." : "Record deleted successfully." });
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof Error ? e.message : "Delete failed" });
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <div className="p-8 text-center text-sm text-slate-500">Loading CRM & Sales...</div>;

  const q = search.toLowerCase();
  const enquiries = data.enquiries.filter((e: any) => !q || e.companyName.toLowerCase().includes(q) || e.inquiryNo.toLowerCase().includes(q));
  const clients = data.clients.filter((c: any) => !q || c.name.toLowerCase().includes(q) || (c.phone || "").toLowerCase().includes(q));
  const quotations = data.quotations.filter((x: any) => !q || x.quoteNo.toLowerCase().includes(q) || x.companyName.toLowerCase().includes(q));

  return (
    <div className="space-y-5">
      <PageHeader
        title="CRM & Sales"
        subtitle="Enquiries, follow-ups, site inspections, estimations, BOQ/POQ, quotations & clients"
        actions={
          <>
            <Button variant="secondary" size="sm" onClick={() => window.print()}><Printer className="h-3.5 w-3.5" /> Print</Button>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                downloadCsv(
                  "enquiries.csv",
                  ["Inquiry No", "Date", "Company", "POC", "Mobile", "Status"],
                  data.enquiries.map((e: any) => [e.inquiryNo, formatDate(e.enquiryDate), e.companyName, e.pocName, e.pocMobile, e.status]),
                )
              }
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
            {canCreate && (
              <Button size="sm" onClick={openCreate}>
                <Plus className="h-3.5 w-3.5" /> New {tabLabels[tab]}
              </Button>
            )}
          </>
        }
      />

      <AlertBanner feedback={feedback} onClose={() => setFeedback(null)} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <Tabs
          active={tab}
          onChange={(id) => setTab(id as TabId)}
          tabs={[
            { id: "enquiries", label: "Enquiries", count: data.enquiries.length },
            { id: "inspections", label: "Site Inspections", count: data.inspections.length },
            { id: "estimations", label: "Estimations", count: data.estimations.length },
            { id: "boq", label: "BOQ / POQ", count: data.boqs.length },
            { id: "quotations", label: "Quotations", count: data.quotations.length },
            { id: "clients", label: "Clients", count: data.clients.length },
            { id: "activities", label: "Follow-ups", count: data.activities.filter((a: any) => a.status === "OPEN").length },
          ]}
        />
        <Input className="max-w-xs" placeholder="Search company, ref no..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      {/* ENQUIRIES */}
      {tab === "enquiries" && (
        <Card className="p-4 overflow-x-auto">
          {enquiries.length === 0 ? <EmptyState title="No enquiries yet" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3 whitespace-nowrap">Inquiry No</th><th className="py-2 pr-3 whitespace-nowrap">Date</th><th className="py-2 pr-3">Company</th><th className="py-2 pr-3 whitespace-nowrap">POC / Mobile</th><th className="py-2 pr-3">Scope</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {enquiries.map((e: any) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono font-bold text-brand-700">{e.inquiryNo}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatDate(e.enquiryDate)}</td>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{e.companyName}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-slate-600">{e.pocName}<div className="text-[10px]">{e.pocMobile}</div></td>
                    <td className="py-2.5 pr-3 max-w-[180px] truncate text-slate-600">{e.scopeOfWorks}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      {canEdit ? (
                        <select className="rounded border border-slate-200 bg-white pl-2 pr-6 py-1 text-[11px]" value={e.status} onChange={(ev) => patch({ entity: "enquiry_status", id: e.id, status: ev.target.value }, "Status updated")}>
                          {["RECEIVED", "INSPECTION_SCHEDULED", "INSPECTION_COMPLETED", "ESTIMATED", "QUOTED", "APPROVED", "CONVERTED", "REJECTED", "CLOSED"].map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
                        </select>
                      ) : <Badge status={e.status} />}
                    </td>
                    <td className="py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {canEdit && <Button size="sm" variant="ghost" aria-label="Edit enquiry" onClick={() => openEdit("enquiry", e)}><Pencil className="h-3.5 w-3.5" /></Button>}
                        {canDelete && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" aria-label="Delete enquiry" onClick={() => setConfirm({ entity: "enquiry", id: e.id, label: `${e.inquiryNo} (${e.companyName})` })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {/* INSPECTIONS */}
      {tab === "inspections" && (
        <Card className="p-4 overflow-x-auto">
          {data.inspections.length === 0 ? <EmptyState title="No site inspections scheduled" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Enquiry</th><th className="py-2 pr-3">Company</th><th className="py-2 pr-3">Inspector</th><th className="py-2 pr-3">Scheduled</th><th className="py-2 pr-3">Findings</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.inspections.map((i: any) => (
                  <tr key={i.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono font-semibold text-brand-700">{i.enquiry?.inquiryNo}</td>
                    <td className="py-2.5 pr-3 font-semibold">{i.enquiry?.companyName}</td>
                    <td className="py-2.5 pr-3">{i.inspectorName}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatDate(i.scheduledAt)}</td>
                    <td className="py-2.5 pr-3 max-w-xs truncate text-slate-600">{i.findings || i.notes || "—"}</td>
                    <td className="py-2.5 pr-3"><Badge status={i.status} /></td>
                    <td className="py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {canApprove && i.status !== "VERIFIED" && (
                          <Button size="sm" variant="secondary" onClick={() => patch({ entity: "inspection_update", id: i.id, status: "VERIFIED" }, "Inspection verified")}><Check className="h-3 w-3" /> Verify</Button>
                        )}
                        {canEdit && <Button size="sm" variant="ghost" aria-label="Edit inspection" onClick={() => openEdit("inspection", i)}><Pencil className="h-3.5 w-3.5" /></Button>}
                        {canDelete && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" aria-label="Delete inspection" onClick={() => setConfirm({ entity: "inspection", id: i.id, label: `Inspection for ${i.enquiry?.inquiryNo}` })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {/* ESTIMATIONS */}
      {tab === "estimations" && (
        <Card className="p-4 overflow-x-auto">
          {data.estimations.length === 0 ? <EmptyState title="No estimations yet" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3 whitespace-nowrap">Est No</th><th className="py-2 pr-3">Company</th><th className="py-2 pr-3">Purchase</th><th className="py-2 pr-3">Labour</th><th className="py-2 pr-3">Overhead</th><th className="py-2 pr-3">Total</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.estimations.map((e: any) => (
                  <tr key={e.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono font-bold text-brand-700">{e.estNo}</td>
                    <td className="py-2.5 pr-3 font-semibold">{e.companyName}</td>
                    <td className="py-2.5 pr-3">{formatMoney(e.purchaseTotal, "")}</td>
                    <td className="py-2.5 pr-3">{formatMoney(e.labourTotal, "")}</td>
                    <td className="py-2.5 pr-3">{formatMoney(e.overheadTotal, "")}</td>
                    <td className="py-2.5 pr-3 font-bold text-slate-900">{formatMoney(e.grandTotal, "")}</td>
                    <td className="py-2.5 pr-3"><Badge status={e.status} /></td>
                    <td className="py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {canApprove && e.status !== "APPROVED" && <Button size="sm" variant="secondary" onClick={() => patch({ entity: "estimation_approve", id: e.id }, "Estimation approved")}>Approve</Button>}
                        {canEdit && <Button size="sm" variant="ghost" aria-label="Edit estimation" onClick={() => openEdit("estimation", e)}><Pencil className="h-3.5 w-3.5" /></Button>}
                        {canDelete && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" aria-label="Delete estimation" onClick={() => setConfirm({ entity: "estimation", id: e.id, label: e.estNo })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {/* BOQ / POQ */}
      {tab === "boq" && (
        <div className="space-y-3">
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <strong>BOQ vs POQ Distinction Preserved:</strong> Both BOQ (Bill of Quantities) and POQ sheets can be created and tracked distinctly until business confirmation finalizes the exact workflow rule.
          </div>
          <Card className="p-4 overflow-x-auto">
            {data.boqs.length === 0 ? <EmptyState title="No BOQ / POQ records yet" /> : (
              <table className="w-full text-left text-xs">
                <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3 whitespace-nowrap">No</th><th className="py-2 pr-3">Type</th><th className="py-2 pr-3">Company</th><th className="py-2 pr-3">Purchase</th><th className="py-2 pr-3">Labour</th><th className="py-2 pr-3">Grand Total</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead>
                <tbody className="divide-y divide-slate-100">
                  {data.boqs.map((b: any) => (
                    <tr key={b.id}>
                      <td className="py-2.5 pr-3 whitespace-nowrap font-mono font-bold text-brand-700">{b.boqNo}</td>
                      <td className="py-2.5 pr-3"><Badge label={b.docType} className={b.docType === "POQ" ? "bg-purple-50 text-purple-700 border-purple-200" : "bg-sky-50 text-sky-700 border-sky-200"} /></td>
                      <td className="py-2.5 pr-3 font-semibold">{b.companyName}</td>
                      <td className="py-2.5 pr-3">{formatMoney(b.purchaseAmt, "")}</td>
                      <td className="py-2.5 pr-3">{formatMoney(b.labourAmt, "")}</td>
                      <td className="py-2.5 pr-3 font-bold">{formatMoney(b.grandTotal, "")}</td>
                      <td className="py-2.5 pr-3"><Badge status={b.status} /></td>
                      <td className="py-2.5 whitespace-nowrap">
                        <div className="flex items-center gap-1">
                          {canEdit && b.status !== "LOCKED" && <Button size="sm" variant="secondary" onClick={() => patch({ entity: "boq_status", id: b.id, status: "LOCKED" }, `${b.boqNo} locked`)}>Lock</Button>}
                          {canEdit && <Button size="sm" variant="ghost" aria-label="Edit BOQ" onClick={() => openEdit("boq", b)}><Pencil className="h-3.5 w-3.5" /></Button>}
                          {canDelete && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" aria-label="Delete BOQ" onClick={() => setConfirm({ entity: "boq", id: b.id, label: b.boqNo })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </div>
      )}

      {/* QUOTATIONS */}
      {tab === "quotations" && (
        <Card className="p-4 overflow-x-auto">
          {quotations.length === 0 ? <EmptyState title="No quotations yet" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3 whitespace-nowrap">Quote No</th><th className="py-2 pr-3">Company</th><th className="py-2 pr-3">Subtotal</th><th className="py-2 pr-3">Tax</th><th className="py-2 pr-3">Grand Total</th><th className="py-2 pr-3">Internal</th><th className="py-2 pr-3">Client</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {quotations.map((qt: any) => (
                  <tr key={qt.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono font-bold text-brand-700">{qt.quoteNo}</td>
                    <td className="py-2.5 pr-3 font-semibold">{qt.companyName}<div className="text-[10px] text-slate-500">{qt.clientPoNumber ? `PO: ${qt.clientPoNumber}` : ""}</div></td>
                    <td className="py-2.5 pr-3">{formatMoney(qt.subtotal, "")}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatMoney(qt.taxAmount, "")} ({Number(qt.taxRate)}%)</td>
                    <td className="py-2.5 pr-3 font-bold text-slate-900">{formatMoney(qt.grandTotal, "")}</td>
                    <td className="py-2.5 pr-3"><Badge status={qt.approvalStatus} /></td>
                    <td className="py-2.5 pr-3"><Badge status={qt.clientStage} /></td>
                    <td className="py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {canApprove && qt.approvalStatus !== "APPROVED" && <Button size="sm" variant="secondary" onClick={() => patch({ entity: "quotation_status", id: qt.id, approvalStatus: "APPROVED" }, "Quotation approved")}>Approve</Button>}
                        {canApprove && qt.clientStage !== "CONFIRMED" && <Button size="sm" onClick={() => convertQuote(qt.id)}><ArrowRightCircle className="h-3 w-3" /> Convert</Button>}
                        {canEdit && <Button size="sm" variant="ghost" aria-label="Edit quotation" onClick={() => openEdit("quotation", qt)}><Pencil className="h-3.5 w-3.5" /></Button>}
                        {canDelete && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" aria-label="Delete quotation" onClick={() => setConfirm({ entity: "quotation", id: qt.id, label: qt.quoteNo })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {/* CLIENTS */}
      {tab === "clients" && (
        <Card className="p-4 overflow-x-auto">
          {clients.length === 0 ? <EmptyState title="No clients yet" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Client Name</th><th className="py-2 pr-3">TRN</th><th className="py-2 pr-3">Phone / Email</th><th className="py-2 pr-3">Credit Limit</th><th className="py-2 pr-3">Old Balance</th><th className="py-2 pr-3">Exposure</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {clients.map((c: any) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{c.name}<div className="text-[10px] text-slate-500">{c.location || c.gradeCategory?.name || ""}</div></td>
                    <td className="py-2.5 pr-3 font-mono text-[11px] whitespace-nowrap">{c.trnNumber || "—"}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{c.phone}<div className="text-[10px] text-slate-500">{c.email || ""}</div></td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatMoney(c.creditLimit, "")} ({c.creditDays}d)</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatMoney(c.oldBalance, "")}</td>
                    <td className="py-2.5 pr-3 font-bold text-slate-900 whitespace-nowrap">{formatMoney(c.currentExposure, "")}</td>
                    <td className="py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {canEdit && <Button size="sm" variant="ghost" aria-label="Edit client" onClick={() => openEdit("client", c)}><Pencil className="h-3.5 w-3.5" /></Button>}
                        {canDelete && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" aria-label="Archive client" onClick={() => setConfirm({ entity: "client", id: c.id, label: c.name, isArchive: true })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {/* ACTIVITIES / FOLLOW-UPS */}
      {tab === "activities" && (
        <Card className="p-4 overflow-x-auto">
          {data.activities.length === 0 ? <EmptyState title="No follow-ups or reminders" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Type</th><th className="py-2 pr-3">Title</th><th className="py-2 pr-3">Client / Enquiry</th><th className="py-2 pr-3 whitespace-nowrap">Due</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.activities.map((a: any) => (
                  <tr key={a.id}>
                    <td className="py-2.5 pr-3"><Badge label={a.kind.replace(/_/g, " ")} /></td>
                    <td className="py-2.5 pr-3 font-semibold">{a.title}</td>
                    <td className="py-2.5 pr-3">{a.client?.name || a.enquiry?.inquiryNo || "—"}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatDate(a.dueDate)}</td>
                    <td className="py-2.5 pr-3"><Badge status={a.status} /></td>
                    <td className="py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {canEdit && <Button size="sm" variant="secondary" onClick={() => patch({ entity: "activity_toggle", id: a.id }, "Follow-up updated")}>{a.status === "DONE" ? "Reopen" : "Done"}</Button>}
                        {canEdit && <Button size="sm" variant="ghost" aria-label="Edit follow-up" onClick={() => openEdit("activity", a)}><Pencil className="h-3.5 w-3.5" /></Button>}
                        {canDelete && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" aria-label="Delete follow-up" onClick={() => setConfirm({ entity: "activity", id: a.id, label: a.title })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {/* CREATE / EDIT MODALS */}
      <Modal open={modal === "enquiry"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Enquiry" : "New Enquiry"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submitForm("enquiry", form); }}>
          <Field label="Client Type"><Select value={form.clientType || "NEW_LEAD"} onChange={(e) => setForm({ ...form, clientType: e.target.value })}><option value="NEW_LEAD">New Lead</option><option value="EXISTING_CLIENT">Existing Client</option></Select></Field>
          <Field label="Company Name" required><Input required value={form.companyName || ""} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="POC Name" required><Input required value={form.pocName || ""} onChange={(e) => setForm({ ...form, pocName: e.target.value })} /></Field>
            <Field label="POC Mobile" required><Input required value={form.pocMobile || ""} onChange={(e) => setForm({ ...form, pocMobile: e.target.value })} /></Field>
          </div>
          <Field label="Location"><Input value={form.location || ""} onChange={(e) => setForm({ ...form, location: e.target.value })} /></Field>
          <Field label="Scope of Works" required><Textarea rows={3} required value={form.scopeOfWorks || ""} onChange={(e) => setForm({ ...form, scopeOfWorks: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">{editingId ? "Save Changes" : "Save Enquiry"}</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "client"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Client" : "Add Client"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submitForm("client", form); }}>
          <Field label="Client Name" required><Input required value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Phone" required><Input required value={form.phone || ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="Email"><Input type="email" value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          </div>
          <Field label="VAT / TRN Number"><Input value={form.trnNumber || ""} onChange={(e) => setForm({ ...form, trnNumber: e.target.value })} /></Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Credit Limit"><Input type="number" value={form.creditLimit ?? 0} onChange={(e) => setForm({ ...form, creditLimit: e.target.value })} /></Field>
            <Field label="Credit Days"><Input type="number" value={form.creditDays ?? 30} onChange={(e) => setForm({ ...form, creditDays: e.target.value })} /></Field>
            <Field label="Old Balance"><Input type="number" value={form.oldBalance ?? 0} onChange={(e) => setForm({ ...form, oldBalance: e.target.value })} /></Field>
          </div>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">{editingId ? "Save Changes" : "Save Client"}</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "inspection"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Site Inspection" : "Schedule Site Inspection"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submitForm("inspection", form); }}>
          {!editingId && (
            <Field label="Enquiry" required><Select required value={form.enquiryId || ""} onChange={(e) => setForm({ ...form, enquiryId: e.target.value })}><option value="">Select enquiry</option>{data.enquiries.map((e: any) => <option key={e.id} value={e.id}>{e.inquiryNo} — {e.companyName}</option>)}</Select></Field>
          )}
          <Field label="Inspector Name" required><Input required value={form.inspectorName || ""} onChange={(e) => setForm({ ...form, inspectorName: e.target.value })} /></Field>
          <Field label="Scheduled Date & Time" required><Input type="datetime-local" required value={form.scheduledAt || ""} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} /></Field>
          <Field label="Findings / Notes"><Textarea rows={3} value={form.findings || ""} onChange={(e) => setForm({ ...form, findings: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">{editingId ? "Save Changes" : "Schedule"}</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "estimation"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Estimation" : "New Estimation"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submitForm("estimation", form); }}>
          {!editingId && (
            <Field label="Enquiry" required><Select required value={form.enquiryId || ""} onChange={(e) => setForm({ ...form, enquiryId: e.target.value })}><option value="">Select enquiry</option>{data.enquiries.map((e: any) => <option key={e.id} value={e.id}>{e.inquiryNo} — {e.companyName}</option>)}</Select></Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Purchase Cost"><Input type="number" value={form.purchaseTotal ?? 0} onChange={(e) => setForm({ ...form, purchaseTotal: e.target.value })} /></Field>
            <Field label="Labour Cost"><Input type="number" value={form.labourTotal ?? 0} onChange={(e) => setForm({ ...form, labourTotal: e.target.value })} /></Field>
            <Field label="Overhead Cost"><Input type="number" value={form.overheadTotal ?? 0} onChange={(e) => setForm({ ...form, overheadTotal: e.target.value })} /></Field>
            <Field label="Misc Cost"><Input type="number" value={form.miscTotal ?? 0} onChange={(e) => setForm({ ...form, miscTotal: e.target.value })} /></Field>
          </div>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">{editingId ? "Save Changes" : "Submit Estimation"}</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "boq"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit BOQ / POQ" : "Create BOQ / POQ"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submitForm("boq", form); }}>
          <Field label="Document Type" required><Select value={form.docType || "BOQ"} onChange={(e) => setForm({ ...form, docType: e.target.value })}><option value="BOQ">BOQ (Bill of Quantities)</option><option value="POQ">POQ (Preserved separately)</option></Select></Field>
          <Field label="Company Name" required><Input required value={form.companyName || ""} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Purchase"><Input type="number" value={form.purchaseAmt ?? 0} onChange={(e) => setForm({ ...form, purchaseAmt: e.target.value })} /></Field>
            <Field label="Labour"><Input type="number" value={form.labourAmt ?? 0} onChange={(e) => setForm({ ...form, labourAmt: e.target.value })} /></Field>
            <Field label="Other"><Input type="number" value={form.otherAmt ?? 0} onChange={(e) => setForm({ ...form, otherAmt: e.target.value })} /></Field>
          </div>
          <Field label="Remarks"><Textarea rows={2} value={form.remarks || ""} onChange={(e) => setForm({ ...form, remarks: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "quotation"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Quotation" : "New Quotation"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submitForm("quotation", form); }}>
          <Field label="Company Name" required><Input required value={form.companyName || ""} onChange={(e) => setForm({ ...form, companyName: e.target.value })} /></Field>
          {!editingId && (
            <Field label="Link Enquiry (Optional)"><Select value={form.enquiryId || ""} onChange={(e) => setForm({ ...form, enquiryId: e.target.value })}><option value="">None</option>{data.enquiries.map((e: any) => <option key={e.id} value={e.id}>{e.inquiryNo} — {e.companyName}</option>)}</Select></Field>
          )}
          <Field label="Subtotal (Before Tax)" required><Input type="number" required value={form.subtotal ?? ""} onChange={(e) => setForm({ ...form, subtotal: e.target.value })} /></Field>
          <Field label="Client PO Number"><Input value={form.clientPoNumber || ""} onChange={(e) => setForm({ ...form, clientPoNumber: e.target.value })} /></Field>
          <Field label="Scope Includes"><Textarea rows={2} value={form.scopeIncludes || ""} onChange={(e) => setForm({ ...form, scopeIncludes: e.target.value })} /></Field>
          <Field label="Payment Terms"><Input value={form.paymentTerms || ""} onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })} placeholder="50% Advance / 50% Handover" /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">{editingId ? "Save Changes" : "Create Quotation"}</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "activity"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Follow-up" : "New Follow-up / Reminder"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submitForm("activity", form); }}>
          <Field label="Type"><Select value={form.kind || "FOLLOW_UP"} onChange={(e) => setForm({ ...form, kind: e.target.value })}><option value="FOLLOW_UP">Follow-up</option><option value="REMINDER">Reminder</option><option value="CALLBACK">Callback</option><option value="AMC">AMC Renewal</option></Select></Field>
          <Field label="Title" required><Input required value={form.title || ""} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          <Field label="Due Date" required><Input type="date" required value={form.dueDate || ""} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save</Button></div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.isArchive ? "Archive Record?" : "Delete Record?"}
        description={confirm ? `Are you sure you want to ${confirm.isArchive ? "archive" : "permanently delete"} "${confirm.label}"? This action is logged in the company audit trail.` : ""}
        confirmLabel={confirm?.isArchive ? "Archive" : "Delete"}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
