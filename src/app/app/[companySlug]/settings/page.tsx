"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useTenantApi } from "@/lib/useTenantApi";
import { usePermissions } from "@/components/app/PermissionsContext";
import { AlertBanner, Badge, Button, Card, ConfirmDialog, Field, Input, Modal, PageHeader, Select, Tabs } from "@/components/ui/primitives";
import { formatDate, formatMoney } from "@/lib/utils";

type TabId = "company" | "users" | "tax" | "masters";

export default function SettingsPage() {
  const { companySlug } = useParams<{ companySlug: string }>();
  const { apiFetch } = useTenantApi(companySlug);
  const { role, can } = usePermissions();
  const [tab, setTab] = useState<TabId>("company");
  const [data, setData] = useState<any>(null);
  const [companyForm, setCompanyForm] = useState<Record<string, any>>({});
  const [modal, setModal] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [confirm, setConfirm] = useState<{ entity: string; id: string; label: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const canEdit = can("settings", "edit");
  const canCreate = can("settings", "create");
  const canDelete = can("settings", "delete");
  const isAdmin = role === "ADMIN";

  const load = useCallback(async () => {
    const json = await apiFetch("/api/v1/settings");
    setData(json);
    if (json.company) setCompanyForm(json.company);
  }, [apiFetch]);

  useEffect(() => {
    load().catch((e) => setFeedback({ type: "error", text: e.message }));
  }, [load]);

  async function saveCompany(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    try {
      await apiFetch("/api/v1/settings", {
        method: "PATCH",
        body: JSON.stringify({
          entity: "company",
          name: companyForm.name,
          trnNumber: companyForm.trnNumber || "",
          docCode: companyForm.docCode || "",
          country: companyForm.country,
          currency: companyForm.currency,
          defaultTaxRate: companyForm.defaultTaxRate,
          email: companyForm.email || "",
          phone: companyForm.phone || "",
          address: companyForm.address || "",
        }),
      });
      await load();
      setFeedback({ type: "success", text: "Company settings updated successfully." });
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Failed to save" });
    }
  }

  async function submit(entity: string, payload: Record<string, any>) {
    setFeedback(null);
    try {
      if (editingId) {
        await apiFetch("/api/v1/settings", { method: "PATCH", body: JSON.stringify({ entity, id: editingId, ...payload }) });
        setFeedback({ type: "success", text: "Updated successfully." });
      } else {
        await apiFetch("/api/v1/settings", { method: "POST", body: JSON.stringify({ entity, ...payload }) });
        setFeedback({ type: "success", text: "Created successfully." });
      }
      setModal(null);
      setEditingId(null);
      setForm({});
      await load();
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Failed" });
    }
  }

  async function updateUserRole(membershipId: string, nextRole: string) {
    setFeedback(null);
    try {
      await apiFetch("/api/v1/settings", { method: "PATCH", body: JSON.stringify({ entity: "user_role", id: membershipId, role: nextRole }) });
      await load();
      setFeedback({ type: "success", text: `Updated user role to ${nextRole}.` });
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Failed" });
    }
  }

  async function confirmArchive() {
    if (!confirm) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/v1/settings?entity=${encodeURIComponent(confirm.entity)}&id=${encodeURIComponent(confirm.id)}`, { method: "DELETE" });
      setConfirm(null);
      await load();
      setFeedback({ type: "success", text: "Archived successfully." });
    } catch (err) {
      setFeedback({ type: "error", text: err instanceof Error ? err.message : "Archive failed" });
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <div className="p-8 text-center text-sm text-slate-500">Loading Settings...</div>;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Settings"
        subtitle="Company branding, branches, users & roles, tax codes, document numbering & master catalogs"
      />

      <AlertBanner feedback={feedback} onClose={() => setFeedback(null)} />

      <Tabs
        active={tab}
        onChange={(id) => setTab(id as TabId)}
        tabs={[
          { id: "company", label: "Company & Branches" },
          { id: "users", label: "Users & Roles", count: data.users.length },
          { id: "tax", label: "Tax & Numbering" },
          { id: "masters", label: "Services & Masters", count: data.services.length },
        ]}
      />

      {tab === "company" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card className="p-5 lg:col-span-2">
            <h3 className="mb-4 text-sm font-bold text-slate-900">Company Profile & Branding</h3>
            <form onSubmit={saveCompany} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Company Name" required><Input disabled={!canEdit} required value={companyForm.name || ""} onChange={(e) => setCompanyForm({ ...companyForm, name: e.target.value })} /></Field>
                <Field label="TRN / Tax ID"><Input disabled={!canEdit} value={companyForm.trnNumber || ""} onChange={(e) => setCompanyForm({ ...companyForm, trnNumber: e.target.value })} /></Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-4">
                <Field label="Country"><Input disabled={!canEdit} value={companyForm.country || ""} onChange={(e) => setCompanyForm({ ...companyForm, country: e.target.value })} /></Field>
                <Field label="Currency"><Input disabled={!canEdit} value={companyForm.currency || ""} onChange={(e) => setCompanyForm({ ...companyForm, currency: e.target.value })} /></Field>
                <Field label="Default Tax %"><Input disabled={!canEdit} type="number" step="0.01" value={companyForm.defaultTaxRate ?? 0} onChange={(e) => setCompanyForm({ ...companyForm, defaultTaxRate: e.target.value })} /></Field>
                <Field label="Doc Code"><Input disabled={!canEdit} value={companyForm.docCode || ""} onChange={(e) => setCompanyForm({ ...companyForm, docCode: e.target.value })} /></Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Email"><Input disabled={!canEdit} value={companyForm.email || ""} onChange={(e) => setCompanyForm({ ...companyForm, email: e.target.value })} /></Field>
                <Field label="Phone"><Input disabled={!canEdit} value={companyForm.phone || ""} onChange={(e) => setCompanyForm({ ...companyForm, phone: e.target.value })} /></Field>
              </div>
              <Field label="Address"><Input disabled={!canEdit} value={companyForm.address || ""} onChange={(e) => setCompanyForm({ ...companyForm, address: e.target.value })} /></Field>
              {canEdit && <Button type="submit">Save Company Profile</Button>}
            </form>
          </Card>

          <Card className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Branches ({data.branches.length})</h3>
              {canCreate && <Button size="sm" variant="secondary" onClick={() => { setEditingId(null); setForm({}); setModal("branch"); }}><Plus className="h-3 w-3" /> Add</Button>}
            </div>
            <div className="space-y-2 text-xs">
              {data.branches.map((b: any) => (
                <div key={b.id} className="flex items-start justify-between rounded-lg border border-slate-100 bg-slate-50 p-3">
                  <div>
                    <p className="font-bold text-slate-900">{b.name} ({b.code}) {b.isDefault && <Badge label="HQ" className="ml-1" />}</p>
                    {b.address && <p className="text-slate-500">{b.address}</p>}
                  </div>
                  <div className="flex gap-1">
                    {canEdit && <Button size="sm" variant="ghost" aria-label="Edit branch" onClick={() => { setEditingId(b.id); setForm(b); setModal("branch"); }}><Pencil className="h-3 w-3" /></Button>}
                    {canDelete && !b.isDefault && <Button size="sm" variant="ghost" className="text-rose-600" aria-label="Archive branch" onClick={() => setConfirm({ entity: "branch", id: b.id, label: b.name })}><Trash2 className="h-3 w-3" /></Button>}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {tab === "users" && (
        <Card className="p-4 overflow-x-auto">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">Workspace Users & Role Permissions</h3>
              <p className="text-[11px] text-slate-500">ADMIN: full access + delete · MANAGER: edit + approve (no delete) · STAFF: daily create/edit (no approve/delete/settings)</p>
            </div>
            {isAdmin && <Button size="sm" onClick={() => { setEditingId(null); setForm({ role: "STAFF" }); setModal("user"); }}><Plus className="h-3.5 w-3.5" /> Add User</Button>}
          </div>
          <table className="w-full text-left text-xs">
            <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Name</th><th className="py-2 pr-3">Email</th><th className="py-2 pr-3">Role</th><th className="py-2 pr-3 whitespace-nowrap">Last Login</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {data.users.map((u: any) => (
                <tr key={u.membershipId}>
                  <td className="py-2.5 pr-3 font-semibold text-slate-900">{u.fullName}</td>
                  <td className="py-2.5 pr-3 text-slate-600">{u.email}</td>
                  <td className="py-2.5 pr-3">
                    {isAdmin ? (
                      <select className="rounded border border-slate-200 px-2 py-1 text-[11px]" value={u.role} onChange={(e) => updateUserRole(u.membershipId, e.target.value)}>
                        {["ADMIN", "MANAGER", "STAFF", "SALES", "ENGINEER", "ESTIMATOR", "PROJECT_MANAGER", "ACCOUNTANT", "VIEWER"].map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    ) : <Badge label={u.role} />}
                  </td>
                  <td className="py-2.5 pr-3 whitespace-nowrap">{formatDate(u.lastLoginAt)}</td>
                  <td className="py-2.5 pr-3"><Badge status={u.isActive ? "ACTIVE" : "INACTIVE"} /></td>
                  <td className="py-2.5">
                    {canDelete && u.isActive && <Button size="sm" variant="ghost" className="text-rose-600" aria-label="Deactivate user" onClick={() => setConfirm({ entity: "user", id: u.membershipId, label: u.email })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {tab === "tax" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Tax Codes</h3>
              {canCreate && <Button size="sm" variant="secondary" onClick={() => { setEditingId(null); setForm({}); setModal("tax_code"); }}><Plus className="h-3 w-3" /> Add Tax</Button>}
            </div>
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Code</th><th className="py-2 pr-3">Name</th><th className="py-2 pr-3">Rate %</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.taxCodes.map((t: any) => (
                  <tr key={t.id}>
                    <td className="py-2 pr-3 font-mono font-bold">{t.code}</td>
                    <td className="py-2 pr-3">{t.name}</td>
                    <td className="py-2 pr-3 font-bold">{t.rate}%</td>
                    <td className="py-2 flex gap-1">
                      {canEdit && <Button size="sm" variant="ghost" aria-label="Edit tax" onClick={() => { setEditingId(t.id); setForm(t); setModal("tax_code"); }}><Pencil className="h-3 w-3" /></Button>}
                      {canDelete && !t.isDefault && <Button size="sm" variant="ghost" className="text-rose-600" aria-label="Archive tax" onClick={() => setConfirm({ entity: "tax_code", id: t.id, label: t.code })}><Trash2 className="h-3 w-3" /></Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <Card className="p-4">
            <h3 className="mb-3 text-sm font-bold text-slate-900">Document Numbering Series</h3>
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Document</th><th className="py-2 pr-3">Prefix</th><th className="py-2 pr-3">Next No</th><th className="py-2">Edit</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.sequences.map((s: any) => (
                  <tr key={s.id}>
                    <td className="py-1.5 pr-3 font-semibold">{s.docType}</td>
                    <td className="py-1.5 pr-3 font-mono text-brand-700">{s.prefix}</td>
                    <td className="py-1.5 pr-3">{s.nextNo}</td>
                    <td className="py-1.5">{canEdit && <Button size="sm" variant="ghost" aria-label="Edit sequence" onClick={() => { setEditingId(s.id); setForm(s); setModal("sequence"); }}><Pencil className="h-3 w-3" /></Button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </div>
      )}

      {tab === "masters" && (
        <div className="space-y-4">
          <Card className="p-4 overflow-x-auto">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Services Master ({data.services.length})</h3>
              {canCreate && <Button size="sm" variant="secondary" onClick={() => { setEditingId(null); setForm({}); setModal("service"); }}><Plus className="h-3 w-3" /> Add Service</Button>}
            </div>
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Service Name</th><th className="py-2 pr-3">Category</th><th className="py-2 pr-3">Unit</th><th className="py-2 pr-3">Default Rate</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.services.map((s: any) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-3 font-semibold">{s.name}</td>
                    <td className="py-2 pr-3">{s.category}</td>
                    <td className="py-2 pr-3">{s.unit}</td>
                    <td className="py-2 pr-3 font-bold">{formatMoney(s.defaultRate, "")}</td>
                    <td className="py-2 flex gap-1">
                      {canEdit && <Button size="sm" variant="ghost" aria-label="Edit service" onClick={() => { setEditingId(s.id); setForm(s); setModal("service"); }}><Pencil className="h-3 w-3" /></Button>}
                      {canDelete && <Button size="sm" variant="ghost" className="text-rose-600" aria-label="Archive service" onClick={() => setConfirm({ entity: "service", id: s.id, label: s.name })}><Trash2 className="h-3 w-3" /></Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
          <div className="grid gap-4 md:grid-cols-2">
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Expense Headers</h3>
                {canCreate && <Button size="sm" variant="secondary" onClick={() => { setEditingId(null); setForm({}); setModal("expense_header"); }}><Plus className="h-3 w-3" /> Add</Button>}
              </div>
              <div className="space-y-1.5">
                {data.expenseHeaders.map((h: any) => (
                  <div key={h.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs">
                    <span className="font-semibold">{h.name}</span>
                    <div className="flex gap-1">
                      {canEdit && <Button size="sm" variant="ghost" aria-label="Edit header" onClick={() => { setEditingId(h.id); setForm(h); setModal("expense_header"); }}><Pencil className="h-3 w-3" /></Button>}
                      {canDelete && <Button size="sm" variant="ghost" className="text-rose-600" aria-label="Archive header" onClick={() => setConfirm({ entity: "expense_header", id: h.id, label: h.name })}><Trash2 className="h-3 w-3" /></Button>}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
            <Card className="p-4">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Client Grade Categories</h3>
                {canCreate && <Button size="sm" variant="secondary" onClick={() => { setEditingId(null); setForm({}); setModal("grade_category"); }}><Plus className="h-3 w-3" /> Add</Button>}
              </div>
              <div className="space-y-1.5">
                {data.gradeCategories.map((g: any) => (
                  <div key={g.id} className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs">
                    <span className="font-semibold">{g.name}</span>
                    <div className="flex gap-1">
                      {canEdit && <Button size="sm" variant="ghost" aria-label="Edit category" onClick={() => { setEditingId(g.id); setForm(g); setModal("grade_category"); }}><Pencil className="h-3 w-3" /></Button>}
                      {canDelete && <Button size="sm" variant="ghost" className="text-rose-600" aria-label="Archive category" onClick={() => setConfirm({ entity: "grade_category", id: g.id, label: g.name })}><Trash2 className="h-3 w-3" /></Button>}
                    </div>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </div>
      )}

      {/* MODALS */}
      <Modal open={modal === "user"} onClose={() => setModal(null)} title="Add User to Workspace">
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("user", form); }}>
          <Field label="Full Name" required><Input required value={form.fullName || ""} onChange={(e) => setForm({ ...form, fullName: e.target.value })} /></Field>
          <Field label="Email" required><Input type="email" required value={form.email || ""} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Temporary Password (min 8 chars)" required><Input type="password" minLength={8} required value={form.password || ""} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
          <Field label="Role"><Select value={form.role || "STAFF"} onChange={(e) => setForm({ ...form, role: e.target.value })}>{["ADMIN", "MANAGER", "STAFF", "SALES", "ENGINEER", "ESTIMATOR", "PROJECT_MANAGER", "ACCOUNTANT", "VIEWER"].map((r) => <option key={r} value={r}>{r}</option>)}</Select></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Add User</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "branch"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Branch" : "Add Branch"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("branch", form); }}>
          <Field label="Branch Name" required><Input required value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Code" required><Input required value={form.code || ""} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
          <Field label="Address"><Input value={form.address || ""} onChange={(e) => setForm({ ...form, address: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "tax_code"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Tax Code" : "Add Tax Code"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("tax_code", form); }}>
          <Field label="Name" required><Input required value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Code" required><Input required value={form.code || ""} onChange={(e) => setForm({ ...form, code: e.target.value })} /></Field>
            <Field label="Rate %" required><Input type="number" step="0.01" required value={form.rate ?? 5} onChange={(e) => setForm({ ...form, rate: e.target.value })} /></Field>
          </div>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "sequence"} onClose={() => { setModal(null); setEditingId(null); }} title={`Edit Prefix — ${form.docType || ""}`}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("sequence", form); }}>
          <Field label="Prefix" required><Input required value={form.prefix || ""} onChange={(e) => setForm({ ...form, prefix: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save Prefix</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "service"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Service" : "Add Service"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("service", form); }}>
          <Field label="Service Name" required><Input required value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Category"><Input value={form.category || "General"} onChange={(e) => setForm({ ...form, category: e.target.value })} /></Field>
            <Field label="Unit"><Input value={form.unit || "LOT"} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></Field>
            <Field label="Default Rate"><Input type="number" value={form.defaultRate ?? 0} onChange={(e) => setForm({ ...form, defaultRate: e.target.value })} /></Field>
          </div>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save Service</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "expense_header"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Expense Header" : "Add Expense Header"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("expense_header", form); }}>
          <Field label="Header Name" required><Input required value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "grade_category"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Grade Category" : "Add Grade Category"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("grade_category", form); }}>
          <Field label="Category Name" required><Input required value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save</Button></div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title="Archive Item?"
        description={confirm ? `Are you sure you want to archive "${confirm.label}"? Historical records referencing it remain intact.` : ""}
        confirmLabel="Archive"
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={confirmArchive}
      />
    </div>
  );
}
