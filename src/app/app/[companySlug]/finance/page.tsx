"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { ArrowLeftRight, Pencil, Plus, Trash2 } from "lucide-react";
import { useTenantApi } from "@/lib/useTenantApi";
import { usePermissions } from "@/components/app/PermissionsContext";
import { AlertBanner, Badge, Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, Select, Tabs } from "@/components/ui/primitives";
import { formatDate, formatMoney } from "@/lib/utils";

type TabId = "invoices" | "payments" | "receivables" | "expenses" | "cheques" | "accounts";

export default function FinancePage() {
  const { companySlug } = useParams<{ companySlug: string }>();
  const { apiFetch } = useTenantApi(companySlug);
  const { can } = usePermissions();
  const [tab, setTab] = useState<TabId>("invoices");
  const [data, setData] = useState<any>(null);
  const [modal, setModal] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "delete" | "patch"; title: string; desc: string; label: string; entity: string; id: string; status?: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const canCreate = can("finance", "create");
  const canEdit = can("finance", "edit");
  const canApprove = can("finance", "approve");
  const canDelete = can("finance", "delete");

  const load = useCallback(async () => {
    const json = await apiFetch("/api/v1/finance");
    setData(json);
  }, [apiFetch]);

  useEffect(() => {
    load().catch((e) => setFeedback({ type: "error", text: e.message }));
  }, [load]);

  async function submit(entity: string, payload: Record<string, any>) {
    setFeedback(null);
    try {
      if (editingId) {
        await apiFetch("/api/v1/finance", { method: "PATCH", body: JSON.stringify({ entity, id: editingId, ...payload }) });
        setFeedback({ type: "success", text: "Record updated successfully." });
      } else {
        await apiFetch("/api/v1/finance", { method: "POST", body: JSON.stringify({ entity, ...payload }) });
        setFeedback({ type: "success", text: "Record posted successfully." });
      }
      setModal(null);
      setEditingId(null);
      setForm({});
      await load();
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof Error ? e.message : "Failed" });
    }
  }

  async function runConfirmed() {
    if (!confirm) return;
    setBusy(true);
    setFeedback(null);
    try {
      if (confirm.kind === "delete") {
        await apiFetch(`/api/v1/finance?entity=${encodeURIComponent(confirm.entity)}&id=${encodeURIComponent(confirm.id)}`, { method: "DELETE" });
      } else {
        await apiFetch("/api/v1/finance", { method: "PATCH", body: JSON.stringify({ entity: confirm.entity, id: confirm.id, status: confirm.status }) });
      }
      setConfirm(null);
      await load();
      setFeedback({ type: "success", text: "Action completed and logged." });
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof Error ? e.message : "Action failed" });
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <div className="p-8 text-center text-sm text-slate-500">Loading Finance & Accounting...</div>;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Finance & Accounting"
        subtitle="Billing, receipts, credit settlements, old balances, PDC cheques, expenses & banking"
        actions={
          <>
            {tab === "accounts" && canCreate && (
              <Button variant="secondary" size="sm" onClick={() => { setEditingId(null); setForm({}); setModal("transfer"); }}>
                <ArrowLeftRight className="h-3.5 w-3.5" /> Transfer
              </Button>
            )}
            {canCreate && (
              <Button size="sm" onClick={() => { setEditingId(null); setForm({ invoiceType: "STANDARD", paymentType: "RECEIPT", method: "CASH", direction: "RECEIVED", accountType: "BANK", hasVat: true }); setModal(tab === "payments" ? "payment" : tab === "expenses" ? "expense" : tab === "cheques" ? "cheque" : tab === "accounts" ? "account" : "invoice"); }}>
                <Plus className="h-3.5 w-3.5" /> New {tab === "payments" ? "Receipt / Payment" : tab === "expenses" ? "Expense" : tab === "cheques" ? "PDC Cheque" : tab === "accounts" ? "Account" : "Invoice"}
              </Button>
            )}
          </>
        }
      />

      <AlertBanner feedback={feedback} onClose={() => setFeedback(null)} />

      <Tabs
        active={tab}
        onChange={(id) => setTab(id as TabId)}
        tabs={[
          { id: "invoices", label: "Invoices", count: data.invoices.length },
          { id: "payments", label: "Payments & Receipts", count: data.payments.length },
          { id: "receivables", label: "Receivables & Old Bal", count: data.receivables.length },
          { id: "expenses", label: "Expenses", count: data.expenses.length },
          { id: "cheques", label: "Cheques (PDC)", count: data.cheques.length },
          { id: "accounts", label: "Accounts & Banking", count: data.accounts.length },
        ]}
      />

      {tab === "invoices" && (
        <Card className="p-4 overflow-x-auto">
          {data.invoices.length === 0 ? <EmptyState title="No invoices yet" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3 whitespace-nowrap">Invoice No</th><th className="py-2 pr-3">Type</th><th className="py-2 pr-3">Client</th><th className="py-2 pr-3 whitespace-nowrap">Total</th><th className="py-2 pr-3 whitespace-nowrap">Paid</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.invoices.map((i: any) => (
                  <tr key={i.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono font-bold text-brand-700">{i.invoiceNo}</td>
                    <td className="py-2.5 pr-3"><Badge label={i.invoiceType} /></td>
                    <td className="py-2.5 pr-3 font-semibold">{i.client?.name}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-bold">{formatMoney(i.grandTotal, "")}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap text-emerald-700">{formatMoney(i.paidAmount, "")}</td>
                    <td className="py-2.5 pr-3"><Badge status={i.status} /></td>
                    <td className="py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {canEdit && i.status !== "VOID" && <Button size="sm" variant="ghost" aria-label="Edit invoice" onClick={() => { setEditingId(i.id); setForm({ lpoNumber: i.lpoNumber || "", notes: i.notes || "", dueDate: i.dueDate ? formatDate(i.dueDate) : "" }); setModal("invoice_edit"); }}><Pencil className="h-3.5 w-3.5" /></Button>}
                        {canApprove && i.status !== "VOID" && i.status !== "PAID" && (
                          <Button size="sm" variant="secondary" onClick={() => setConfirm({ kind: "patch", entity: "invoice_void", id: i.id, title: "Void Invoice?", desc: `Mark ${i.invoiceNo} as VOID? This preserves audit history.`, label: "Void Invoice" })}>Void</Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === "payments" && (
        <Card className="p-4 overflow-x-auto">
          {data.payments.length === 0 ? <EmptyState title="No payments posted yet" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3 whitespace-nowrap">Voucher</th><th className="py-2 pr-3 whitespace-nowrap">Date</th><th className="py-2 pr-3">Type</th><th className="py-2 pr-3">Method</th><th className="py-2 pr-3">Party</th><th className="py-2 pr-3 whitespace-nowrap">Amount</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.payments.map((p: any) => (
                  <tr key={p.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono font-bold text-brand-700">{p.voucherNo}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatDate(p.paymentDate)}</td>
                    <td className="py-2.5 pr-3"><Badge label={p.paymentType.replace(/_/g, " ")} /></td>
                    <td className="py-2.5 pr-3">{p.method}</td>
                    <td className="py-2.5 pr-3 font-semibold">{p.client?.name || p.vendor?.name || "—"}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-bold">{formatMoney(p.amount, "")}</td>
                    <td className="py-2.5 pr-3"><Badge status={p.status} /></td>
                    <td className="py-2.5 whitespace-nowrap">
                      {canApprove && p.status === "POSTED" && (
                        <Button size="sm" variant="secondary" onClick={() => setConfirm({ kind: "patch", entity: "payment_reverse", id: p.id, title: "Reverse Payment?", desc: `Reverse ${p.voucherNo} (${formatMoney(p.amount, "")}) and restore invoice/account balance?`, label: "Reverse" })}>Reverse</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === "receivables" && (
        <Card className="p-4 overflow-x-auto">
          {data.receivables.length === 0 ? <EmptyState title="No client receivables" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Client</th><th className="py-2 pr-3 whitespace-nowrap">Credit Limit</th><th className="py-2 pr-3 whitespace-nowrap">Old Balance</th><th className="py-2 pr-3 whitespace-nowrap">Open Invoices</th><th className="py-2 pr-3 whitespace-nowrap">Net Balance</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.receivables.map((r: any) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-3 font-semibold">{r.name}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatMoney(r.creditLimit, "")} ({r.creditDays}d)</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatMoney(r.oldBalance, "")}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatMoney(r.openInvoicesBalance, "")}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-bold text-slate-900">{formatMoney(r.netBalance, "")}</td>
                    <td className="py-2.5 whitespace-nowrap">
                      {canEdit && <Button size="sm" variant="ghost" aria-label="Edit balance" onClick={() => { setEditingId(r.id); setForm({ name: r.name, oldBalance: r.oldBalance, creditLimit: r.creditLimit }); setModal("old_balance"); }}><Pencil className="h-3.5 w-3.5" /></Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === "expenses" && (
        <Card className="p-4 overflow-x-auto">
          {data.expenses.length === 0 ? <EmptyState title="No expenses recorded yet" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3 whitespace-nowrap">No</th><th className="py-2 pr-3 whitespace-nowrap">Date</th><th className="py-2 pr-3">Header</th><th className="py-2 pr-3">Paid To</th><th className="py-2 pr-3">Project</th><th className="py-2 pr-3 whitespace-nowrap">Total</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.expenses.map((e: any) => (
                  <tr key={e.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono font-bold text-brand-700">{e.expenseNo}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatDate(e.expenseDate)}</td>
                    <td className="py-2.5 pr-3"><Badge label={e.header?.name} /></td>
                    <td className="py-2.5 pr-3 font-semibold">{e.paidTo}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-[11px]">{e.project?.projectCode || "Overhead"}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-bold">{formatMoney(e.totalAmount, "")}</td>
                    <td className="py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {canEdit && <Button size="sm" variant="ghost" aria-label="Edit expense" onClick={() => { setEditingId(e.id); setForm(e); setModal("expense"); }}><Pencil className="h-3.5 w-3.5" /></Button>}
                        {canDelete && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" aria-label="Delete expense" onClick={() => setConfirm({ kind: "delete", entity: "expense", id: e.id, title: "Delete Expense?", desc: `Delete ${e.expenseNo} and refund ${formatMoney(e.totalAmount, "")} back to the account?`, label: "Delete" })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === "cheques" && (
        <Card className="p-4 overflow-x-auto">
          {data.cheques.length === 0 ? <EmptyState title="No post-dated cheques yet" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Direction</th><th className="py-2 pr-3 whitespace-nowrap">Cheque No</th><th className="py-2 pr-3">Party</th><th className="py-2 pr-3">Bank</th><th className="py-2 pr-3 whitespace-nowrap">Due Date</th><th className="py-2 pr-3 whitespace-nowrap">Amount</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.cheques.map((c: any) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-3"><Badge label={c.direction} /></td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono font-bold">{c.chequeNo}</td>
                    <td className="py-2.5 pr-3 font-semibold">{c.partyName}</td>
                    <td className="py-2.5 pr-3">{c.bankName}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatDate(c.chequeDate)}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-bold">{formatMoney(c.amount, "")}</td>
                    <td className="py-2.5 pr-3"><Badge status={c.status} /></td>
                    <td className="py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {canApprove && c.status === "PENDING" && (
                          <>
                            <Button size="sm" variant="secondary" onClick={() => setConfirm({ kind: "patch", entity: "cheque_status", id: c.id, status: "CLEARED", title: "Clear Cheque?", desc: `Mark cheque ${c.chequeNo} as CLEARED?`, label: "Clear" })}>Clear</Button>
                            <Button size="sm" variant="danger" onClick={() => setConfirm({ kind: "patch", entity: "cheque_status", id: c.id, status: "BOUNCED", title: "Bounce Cheque?", desc: `Mark cheque ${c.chequeNo} as BOUNCED?`, label: "Bounce" })}>Bounce</Button>
                          </>
                        )}
                        {canEdit && <Button size="sm" variant="ghost" aria-label="Edit cheque" onClick={() => { setEditingId(c.id); setForm({ ...c, chequeDate: formatDate(c.chequeDate) }); setModal("cheque"); }}><Pencil className="h-3.5 w-3.5" /></Button>}
                        {canDelete && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" aria-label="Delete cheque" onClick={() => setConfirm({ kind: "delete", entity: "cheque", id: c.id, title: "Delete Cheque?", desc: `Delete cheque ${c.chequeNo}?`, label: "Delete" })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === "accounts" && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.accounts.map((a: any) => (
              <Card key={a.id} className="p-4">
                <div className="flex items-start justify-between">
                  <div>
                    <Badge label={a.accountType.replace("_", " ")} />
                    <h3 className="mt-2 text-sm font-bold text-slate-900">{a.name}</h3>
                    {a.bankName && <p className="text-xs text-slate-500">{a.bankName} {a.accountNumber ? `· ${a.accountNumber}` : ""}</p>}
                  </div>
                  <div className="flex items-center gap-1">
                    {a.isDefault && <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">Default</span>}
                    {canEdit && <Button size="sm" variant="ghost" aria-label="Edit account" onClick={() => { setEditingId(a.id); setForm(a); setModal("account"); }}><Pencil className="h-3.5 w-3.5" /></Button>}
                    {canDelete && !a.isDefault && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" aria-label="Archive account" onClick={() => setConfirm({ kind: "delete", entity: "account", id: a.id, title: "Archive Account?", desc: `Archive account "${a.name}"? Transaction history is preserved.`, label: "Archive" })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                  </div>
                </div>
                <p className="mt-4 text-2xl font-extrabold text-slate-900">{formatMoney(a.currentBalance, a.currency)}</p>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* MODALS */}
      <Modal open={modal === "invoice"} onClose={() => setModal(null)} title="New Invoice">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("invoice", form); }}>
          <Field label="Client" required><Select required value={form.clientId || ""} onChange={(e) => setForm({ ...form, clientId: e.target.value })}><option value="">Select client</option>{data.clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Invoice Type"><Select value={form.invoiceType || "STANDARD"} onChange={(e) => setForm({ ...form, invoiceType: e.target.value })}><option value="STANDARD">Standard</option><option value="ADVANCE">Advance</option><option value="MILESTONE">Milestone</option><option value="FINAL">Final</option><option value="CREDIT_NOTE">Credit Note</option></Select></Field>
            <Field label="Project"><Select value={form.projectId || ""} onChange={(e) => setForm({ ...form, projectId: e.target.value })}><option value="">None</option>{data.projects.map((p: any) => <option key={p.id} value={p.id}>{p.projectCode}</option>)}</Select></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Subtotal" required><Input type="number" required value={form.subtotal || ""} onChange={(e) => setForm({ ...form, subtotal: e.target.value })} /></Field>
            <Field label="LPO No"><Input value={form.lpoNumber || ""} onChange={(e) => setForm({ ...form, lpoNumber: e.target.value })} /></Field>
          </div>
          <Field label="Notes"><Input value={form.notes || ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Post Invoice</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "invoice_edit"} onClose={() => { setModal(null); setEditingId(null); }} title="Edit Invoice Details">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("invoice", form); }}>
          <Field label="LPO Number"><Input value={form.lpoNumber || ""} onChange={(e) => setForm({ ...form, lpoNumber: e.target.value })} /></Field>
          <Field label="Due Date"><Input type="date" value={form.dueDate || ""} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
          <Field label="Notes"><Input value={form.notes || ""} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save Changes</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "old_balance"} onClose={() => { setModal(null); setEditingId(null); }} title={`Edit Credit & Old Balance — ${form.name || ""}`}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("client_old_balance", form); }}>
          <Field label="Opening / Old Balance"><Input type="number" step="0.01" value={form.oldBalance ?? 0} onChange={(e) => setForm({ ...form, oldBalance: e.target.value })} /></Field>
          <Field label="Credit Limit"><Input type="number" step="0.01" value={form.creditLimit ?? 0} onChange={(e) => setForm({ ...form, creditLimit: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save Changes</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "payment"} onClose={() => setModal(null)} title="Record Payment / Receipt">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("payment", form); }}>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type"><Select value={form.paymentType || "RECEIPT"} onChange={(e) => setForm({ ...form, paymentType: e.target.value })}><option value="RECEIPT">Client Receipt</option><option value="ADVANCE">Client Advance</option><option value="CREDIT_SETTLEMENT">Credit Settlement</option><option value="REFUND">Refund</option><option value="VENDOR_PAYMENT">Vendor Payment</option></Select></Field>
            <Field label="Method"><Select value={form.method || "CASH"} onChange={(e) => setForm({ ...form, method: e.target.value })}><option value="CASH">Cash</option><option value="BANK">Bank Transfer</option><option value="CARD">Card</option><option value="CHEQUE">Cheque</option></Select></Field>
          </div>
          <Field label="Client"><Select value={form.clientId || ""} onChange={(e) => setForm({ ...form, clientId: e.target.value })}><option value="">None</option>{data.clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></Field>
          <Field label="Link Invoice"><Select value={form.invoiceId || ""} onChange={(e) => setForm({ ...form, invoiceId: e.target.value })}><option value="">None</option>{data.invoices.filter((i: any) => i.status !== "PAID" && i.status !== "VOID").map((i: any) => <option key={i.id} value={i.id}>{i.invoiceNo}</option>)}</Select></Field>
          <Field label="Account"><Select value={form.accountId || ""} onChange={(e) => setForm({ ...form, accountId: e.target.value })}><option value="">Default Cash</option>{data.accounts.map((a: any) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
          <Field label="Amount" required><Input type="number" required value={form.amount || ""} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
          <Field label="Remarks"><Input value={form.remarks || ""} onChange={(e) => setForm({ ...form, remarks: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Post Payment</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "expense"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Expense" : "Record Expense"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("expense", form); }}>
          {!editingId && (
            <Field label="Expense Header" required><Select required value={form.expenseHeaderId || ""} onChange={(e) => setForm({ ...form, expenseHeaderId: e.target.value })}><option value="">Select header</option>{data.expenseHeaders.map((h: any) => <option key={h.id} value={h.id}>{h.name}</option>)}</Select></Field>
          )}
          <Field label="Paid To" required><Input required value={form.paidTo || ""} onChange={(e) => setForm({ ...form, paidTo: e.target.value })} /></Field>
          <Field label="Base Amount" required><Input type="number" step="0.01" required value={form.baseAmount ?? ""} onChange={(e) => setForm({ ...form, baseAmount: e.target.value })} /></Field>
          <Field label="Particulars"><Input value={form.particulars || ""} onChange={(e) => setForm({ ...form, particulars: e.target.value })} /></Field>
          <label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={Boolean(form.hasVat)} onChange={(e) => setForm({ ...form, hasVat: e.target.checked })} /> Apply company tax / VAT</label>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save Expense</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "cheque"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Cheque" : "Add Post-Dated Cheque"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("cheque", form); }}>
          {!editingId && <Field label="Direction"><Select value={form.direction || "RECEIVED"} onChange={(e) => setForm({ ...form, direction: e.target.value })}><option value="RECEIVED">Received Cheque</option><option value="ISSUED">Issued Cheque</option></Select></Field>}
          <Field label="Party Name" required><Input required value={form.partyName || ""} onChange={(e) => setForm({ ...form, partyName: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cheque No" required><Input required value={form.chequeNo || ""} onChange={(e) => setForm({ ...form, chequeNo: e.target.value })} /></Field>
            <Field label="Bank Name" required><Input required value={form.bankName || ""} onChange={(e) => setForm({ ...form, bankName: e.target.value })} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Cheque Date" required><Input type="date" required value={form.chequeDate || ""} onChange={(e) => setForm({ ...form, chequeDate: e.target.value })} /></Field>
            <Field label="Amount" required><Input type="number" required value={form.amount ?? ""} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
          </div>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save Cheque</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "account"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Account" : "Add Bank or Cash Account"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("account", form); }}>
          <Field label="Account Name" required><Input required value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          {!editingId && <Field label="Type"><Select value={form.accountType || "BANK"} onChange={(e) => setForm({ ...form, accountType: e.target.value })}><option value="BANK">Bank Account</option><option value="CASH">Cash Account</option><option value="PETTY_CASH">Petty Cash</option></Select></Field>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Bank Name"><Input value={form.bankName || ""} onChange={(e) => setForm({ ...form, bankName: e.target.value })} /></Field>
            <Field label="Account Number"><Input value={form.accountNumber || ""} onChange={(e) => setForm({ ...form, accountNumber: e.target.value })} /></Field>
          </div>
          {!editingId && <Field label="Opening Balance"><Input type="number" value={form.openingBalance ?? 0} onChange={(e) => setForm({ ...form, openingBalance: e.target.value })} /></Field>}
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save Account</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "transfer"} onClose={() => setModal(null)} title="Account-to-Account Transfer">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("transfer", form); }}>
          <Field label="From Account" required><Select required value={form.fromAccountId || ""} onChange={(e) => setForm({ ...form, fromAccountId: e.target.value })}><option value="">Select</option>{data.accounts.map((a: any) => <option key={a.id} value={a.id}>{a.name} ({formatMoney(a.currentBalance, "")})</option>)}</Select></Field>
          <Field label="To Account" required><Select required value={form.toAccountId || ""} onChange={(e) => setForm({ ...form, toAccountId: e.target.value })}><option value="">Select</option>{data.accounts.map((a: any) => <option key={a.id} value={a.id}>{a.name}</option>)}</Select></Field>
          <Field label="Amount" required><Input type="number" required value={form.amount || ""} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
          <Field label="Description"><Input value={form.description || ""} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Transfer</Button></div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.title || "Confirm"}
        description={confirm?.desc || ""}
        confirmLabel={confirm?.label || "Confirm"}
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={runConfirmed}
      />
    </div>
  );
}
