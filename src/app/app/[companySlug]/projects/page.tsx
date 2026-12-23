"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { Eye, Pencil, Plus, Trash2 } from "lucide-react";
import { useTenantApi } from "@/lib/useTenantApi";
import { usePermissions } from "@/components/app/PermissionsContext";
import { AlertBanner, Badge, Button, Card, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, Select, Tabs, Textarea } from "@/components/ui/primitives";
import { formatDate, formatMoney } from "@/lib/utils";

type TabId = "projects" | "work_orders" | "drawings" | "tasks";

export default function ProjectsPage() {
  const { companySlug } = useParams<{ companySlug: string }>();
  const { apiFetch } = useTenantApi(companySlug);
  const { can } = usePermissions();
  const [tab, setTab] = useState<TabId>("projects");
  const [data, setData] = useState<any>(null);
  const [modal, setModal] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<any>(null);
  const [form, setForm] = useState<Record<string, any>>({});
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [confirm, setConfirm] = useState<{ entity: string; id: string; label: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const canCreate = can("projects", "create");
  const canEdit = can("projects", "edit");
  const canDelete = can("projects", "delete");

  const load = useCallback(async () => {
    const json = await apiFetch("/api/v1/projects");
    setData(json);
  }, [apiFetch]);

  useEffect(() => {
    load().catch((e) => setFeedback({ type: "error", text: e.message }));
  }, [load]);

  async function submit(entity: string, payload: Record<string, any>) {
    setFeedback(null);
    try {
      if (editingId) {
        await apiFetch("/api/v1/projects", { method: "PATCH", body: JSON.stringify({ entity, id: editingId, ...payload }) });
        setFeedback({ type: "success", text: "Updated successfully." });
      } else {
        await apiFetch("/api/v1/projects", { method: "POST", body: JSON.stringify({ entity, ...payload }) });
        setFeedback({ type: "success", text: "Created successfully." });
      }
      setModal(null);
      setEditingId(null);
      setForm({});
      await load();
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof Error ? e.message : "Failed to save" });
    }
  }

  async function patch(payload: Record<string, any>, text?: string) {
    setFeedback(null);
    try {
      await apiFetch("/api/v1/projects", { method: "PATCH", body: JSON.stringify(payload) });
      await load();
      if (text) setFeedback({ type: "success", text });
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof Error ? e.message : "Update failed" });
    }
  }

  async function confirmDelete() {
    if (!confirm) return;
    setBusy(true);
    setFeedback(null);
    try {
      await apiFetch(`/api/v1/projects?entity=${encodeURIComponent(confirm.entity)}&id=${encodeURIComponent(confirm.id)}`, { method: "DELETE" });
      setConfirm(null);
      await load();
      setFeedback({ type: "success", text: "Record deleted successfully." });
    } catch (e) {
      setFeedback({ type: "error", text: e instanceof Error ? e.message : "Delete failed" });
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <div className="p-8 text-center text-sm text-slate-500">Loading Projects & Operations...</div>;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Projects & Operations"
        subtitle="Projects, jobcards, schedules, work orders, drawings, tasks & live cost analysis"
        actions={
          canCreate && (
            <Button size="sm" onClick={() => { setEditingId(null); setForm({ jobType: "PROJECT", priority: "MEDIUM" }); setModal(tab === "work_orders" ? "work_order" : tab === "drawings" ? "drawing" : tab === "tasks" ? "task" : "project"); }}>
              <Plus className="h-3.5 w-3.5" /> New {tab === "work_orders" ? "Work Order" : tab === "drawings" ? "Drawing" : tab === "tasks" ? "Task" : "Project / Jobcard"}
            </Button>
          )
        }
      />

      <AlertBanner feedback={feedback} onClose={() => setFeedback(null)} />

      <Tabs
        active={tab}
        onChange={(id) => setTab(id as TabId)}
        tabs={[
          { id: "projects", label: "Projects & Jobcards", count: data.projects.length },
          { id: "work_orders", label: "Work Orders (IWO)", count: data.workOrders.length },
          { id: "drawings", label: "Drawings", count: data.drawings.length },
          { id: "tasks", label: "Tasks", count: data.tasks.length },
        ]}
      />

      {tab === "projects" && (
        <Card className="p-4 overflow-x-auto">
          {data.projects.length === 0 ? <EmptyState title="No projects yet" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3 whitespace-nowrap">Code</th><th className="py-2 pr-3">Type</th><th className="py-2 pr-3">Name / Client</th><th className="py-2 pr-3 whitespace-nowrap">Quoted</th><th className="py-2 pr-3 whitespace-nowrap">Budget</th><th className="py-2 pr-3 whitespace-nowrap">Actual</th><th className="py-2 pr-3">Progress</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.projects.map((p: any) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono font-bold text-brand-700">{p.projectCode}</td>
                    <td className="py-2.5 pr-3"><Badge label={p.jobType} /></td>
                    <td className="py-2.5 pr-3"><p className="font-semibold text-slate-900">{p.name}</p><p className="text-[10px] text-slate-500">{p.clientName}</p></td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-semibold">{formatMoney(p.quotedValue, "")}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatMoney(p.boqBudget, "")}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatMoney(p.actualSpent, "")}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      {canEdit ? (
                        <select className="rounded border border-slate-200 px-1.5 py-1 text-[11px]" value={p.progressPct} onChange={(e) => patch({ entity: "project_update", id: p.id, progressPct: Number(e.target.value) }, "Progress updated")}>
                          {[0, 15, 30, 45, 55, 70, 85, 100].map((pct) => <option key={pct} value={pct}>{pct}%</option>)}
                        </select>
                      ) : `${p.progressPct}%`}
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      {canEdit ? (
                        <select className="rounded border border-slate-200 px-1.5 py-1 text-[11px]" value={p.status} onChange={(e) => patch({ entity: "project_update", id: p.id, status: e.target.value }, "Project status updated")}>
                          {["OPEN", "IN_PROGRESS", "ON_HOLD", "COMPLETED", "CANCELLED"].map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
                        </select>
                      ) : <Badge status={p.status} />}
                    </td>
                    <td className="py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <Button size="sm" variant="secondary" onClick={() => setSelected(p)}><Eye className="h-3 w-3" /> Costing</Button>
                        {canEdit && <Button size="sm" variant="ghost" aria-label="Edit project" onClick={() => { setEditingId(p.id); setForm(p); setModal("project"); }}><Pencil className="h-3.5 w-3.5" /></Button>}
                        {canDelete && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" aria-label="Delete project" onClick={() => setConfirm({ entity: "project", id: p.id, label: `${p.projectCode} (${p.name})` })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === "work_orders" && (
        <Card className="p-4 overflow-x-auto">
          {data.workOrders.length === 0 ? <EmptyState title="No internal work orders yet" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3 whitespace-nowrap">IWO No</th><th className="py-2 pr-3">Project</th><th className="py-2 pr-3">Client PO</th><th className="py-2 pr-3">Assigned</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.workOrders.map((w: any) => (
                  <tr key={w.id}>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono font-bold text-brand-700">{w.iwoNo}</td>
                    <td className="py-2.5 pr-3 font-semibold">{w.project?.projectCode} — {w.project?.clientName}</td>
                    <td className="py-2.5 pr-3">{w.clientPoNumber || "—"}</td>
                    <td className="py-2.5 pr-3">{w.assignedTo || "—"}</td>
                    <td className="py-2.5 pr-3"><Badge status={w.status} /></td>
                    <td className="py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {canEdit && w.status !== "COMPLETED" && <Button size="sm" variant="secondary" onClick={() => patch({ entity: "work_order_status", id: w.id, status: "COMPLETED" }, "Work order completed")}>Complete</Button>}
                        {canEdit && <Button size="sm" variant="ghost" aria-label="Edit work order" onClick={() => { setEditingId(w.id); setForm(w); setModal("work_order"); }}><Pencil className="h-3.5 w-3.5" /></Button>}
                        {canDelete && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" aria-label="Delete work order" onClick={() => setConfirm({ entity: "work_order", id: w.id, label: w.iwoNo })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === "drawings" && (
        <Card className="p-4 overflow-x-auto">
          {data.drawings.length === 0 ? <EmptyState title="No drawings attached yet" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Label</th><th className="py-2 pr-3">Version</th><th className="py-2 pr-3">Project / Enquiry</th><th className="py-2 pr-3">Link</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.drawings.map((d: any) => (
                  <tr key={d.id}>
                    <td className="py-2.5 pr-3 font-semibold">{d.label}</td>
                    <td className="py-2.5 pr-3"><Badge label={d.version} /></td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{d.project?.projectCode || d.enquiry?.inquiryNo || "—"}</td>
                    <td className="py-2.5 pr-3"><a href={d.url} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline">Open ↗</a></td>
                    <td className="py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {canEdit && <Button size="sm" variant="ghost" aria-label="Edit drawing" onClick={() => { setEditingId(d.id); setForm(d); setModal("drawing"); }}><Pencil className="h-3.5 w-3.5" /></Button>}
                        {canDelete && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" aria-label="Delete drawing" onClick={() => setConfirm({ entity: "drawing", id: d.id, label: d.label })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {tab === "tasks" && (
        <Card className="p-4 overflow-x-auto">
          {data.tasks.length === 0 ? <EmptyState title="No tasks created yet" /> : (
            <table className="w-full text-left text-xs">
              <thead><tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500"><th className="py-2 pr-3">Task</th><th className="py-2 pr-3 whitespace-nowrap">Project</th><th className="py-2 pr-3">Assigned</th><th className="py-2 pr-3">Priority</th><th className="py-2 pr-3 whitespace-nowrap">Due</th><th className="py-2 pr-3">Status</th><th className="py-2">Actions</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {data.tasks.map((t: any) => (
                  <tr key={t.id}>
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{t.title}</td>
                    <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-[11px]">{t.project?.projectCode || "General"}</td>
                    <td className="py-2.5 pr-3">{t.assignedTo || "—"}</td>
                    <td className="py-2.5 pr-3"><Badge status={t.priority} /></td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">{formatDate(t.dueDate)}</td>
                    <td className="py-2.5 pr-3">
                      {canEdit ? (
                        <select className="rounded border border-slate-200 px-2 py-1 text-[11px]" value={t.status} onChange={(e) => patch({ entity: "task_status", id: t.id, status: e.target.value }, "Task status updated")}>
                          {["TODO", "IN_PROGRESS", "REVIEW", "DONE"].map((s) => <option key={s} value={s}>{s.replace(/_/g, " ")}</option>)}
                        </select>
                      ) : <Badge status={t.status} />}
                    </td>
                    <td className="py-2.5 whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        {canEdit && <Button size="sm" variant="ghost" aria-label="Edit task" onClick={() => { setEditingId(t.id); setForm({ ...t, dueDate: t.dueDate ? formatDate(t.dueDate) : "" }); setModal("task"); }}><Pencil className="h-3.5 w-3.5" /></Button>}
                        {canDelete && <Button size="sm" variant="ghost" className="text-rose-600 hover:bg-rose-50" aria-label="Delete task" onClick={() => setConfirm({ entity: "task", id: t.id, label: t.title })}><Trash2 className="h-3.5 w-3.5" /></Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      )}

      {/* COSTING MODAL */}
      <Modal open={Boolean(selected)} onClose={() => setSelected(null)} title={selected ? `${selected.projectCode} — Costing & Schedule` : ""} maxWidth="max-w-2xl">
        {selected && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Quoted</p><p className="font-bold text-slate-900">{formatMoney(selected.quotedValue, "")}</p></div>
              <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">BOQ Budget</p><p className="font-bold text-slate-900">{formatMoney(selected.boqBudget, "")}</p></div>
              <div className="rounded-lg bg-slate-50 p-3"><p className="text-slate-500">Actual Cost</p><p className="font-bold text-slate-900">{formatMoney(selected.actualSpent, "")}</p></div>
              <div className={`rounded-lg p-3 ${selected.variance >= 0 ? "bg-emerald-50" : "bg-rose-50"}`}><p className="text-slate-500">Variance</p><p className={`font-bold ${selected.variance >= 0 ? "text-emerald-700" : "text-rose-700"}`}>{formatMoney(selected.variance, "")}</p></div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="mb-2 font-bold text-slate-800">Actual Cost Breakdown</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <span>Material Issued: <strong>{formatMoney(selected.costBreakdown.materialCost, "")}</strong></span>
                <span>Purchase Bills: <strong>{formatMoney(selected.costBreakdown.purchaseBillCost, "")}</strong></span>
                <span>Direct Expenses: <strong>{formatMoney(selected.costBreakdown.expenseCost, "")}</strong></span>
                <span>Labour Cost: <strong>{formatMoney(selected.costBreakdown.labourCost, "")}</strong></span>
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 p-3">
              <p className="mb-2 font-bold text-slate-800">Billing Summary</p>
              <div className="flex gap-6">
                <span>Billed: <strong>{formatMoney(selected.billed, "")}</strong></span>
                <span>Collected: <strong className="text-emerald-700">{formatMoney(selected.collected, "")}</strong></span>
                <span>Balance: <strong className="text-amber-700">{formatMoney(selected.billed - selected.collected, "")}</strong></span>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* CREATE / EDIT MODALS */}
      <Modal open={modal === "project"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Project / Jobcard" : "New Project / Jobcard"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("project", form); }}>
          <Field label="Type"><Select value={form.jobType || "PROJECT"} onChange={(e) => setForm({ ...form, jobType: e.target.value })}><option value="PROJECT">Project</option><option value="JOBCARD">Jobcard (Maintenance)</option><option value="AMC">AMC Contract</option></Select></Field>
          <Field label="Name" required><Input required value={form.name || ""} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Client Name" required><Input required value={form.clientName || ""} onChange={(e) => setForm({ ...form, clientName: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Quoted Value"><Input type="number" value={form.quotedValue ?? 0} onChange={(e) => setForm({ ...form, quotedValue: e.target.value })} /></Field>
            <Field label="BOQ Budget"><Input type="number" value={form.boqBudget ?? 0} onChange={(e) => setForm({ ...form, boqBudget: e.target.value })} /></Field>
          </div>
          <Field label="Site Location"><Input value={form.siteLocation || ""} onChange={(e) => setForm({ ...form, siteLocation: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">{editingId ? "Save Changes" : "Create"}</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "work_order"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Work Order" : "New Internal Work Order"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("work_order", form); }}>
          {!editingId && (
            <Field label="Project" required><Select required value={form.projectId || ""} onChange={(e) => setForm({ ...form, projectId: e.target.value })}><option value="">Select project</option>{data.projects.map((p: any) => <option key={p.id} value={p.id}>{p.projectCode} — {p.name}</option>)}</Select></Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Client PO Number"><Input value={form.clientPoNumber || ""} onChange={(e) => setForm({ ...form, clientPoNumber: e.target.value })} /></Field>
            <Field label="Assigned To"><Input value={form.assignedTo || ""} onChange={(e) => setForm({ ...form, assignedTo: e.target.value })} /></Field>
          </div>
          <Field label="Scope of Works"><Textarea rows={2} value={form.scopeOfWorks || ""} onChange={(e) => setForm({ ...form, scopeOfWorks: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">{editingId ? "Save Changes" : "Issue Work Order"}</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "drawing"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Drawing" : "Attach Drawing"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("drawing", form); }}>
          {!editingId && (
            <Field label="Project"><Select value={form.projectId || ""} onChange={(e) => setForm({ ...form, projectId: e.target.value })}><option value="">Optional</option>{data.projects.map((p: any) => <option key={p.id} value={p.id}>{p.projectCode} — {p.name}</option>)}</Select></Field>
          )}
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2"><Field label="Label" required><Input required value={form.label || ""} onChange={(e) => setForm({ ...form, label: e.target.value })} /></Field></div>
            <Field label="Version"><Input value={form.version || "v1"} onChange={(e) => setForm({ ...form, version: e.target.value })} /></Field>
          </div>
          <Field label="Drawing URL" required><Input required value={form.url || ""} onChange={(e) => setForm({ ...form, url: e.target.value })} placeholder="https://..." /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save</Button></div>
        </form>
      </Modal>

      <Modal open={modal === "task"} onClose={() => { setModal(null); setEditingId(null); }} title={editingId ? "Edit Task" : "New Task"}>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); submit("task", form); }}>
          <Field label="Title" required><Input required value={form.title || ""} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
          {!editingId && (
            <Field label="Project"><Select value={form.projectId || ""} onChange={(e) => setForm({ ...form, projectId: e.target.value })}><option value="">General</option>{data.projects.map((p: any) => <option key={p.id} value={p.id}>{p.projectCode} — {p.name}</option>)}</Select></Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Priority"><Select value={form.priority || "MEDIUM"} onChange={(e) => setForm({ ...form, priority: e.target.value })}><option value="LOW">Low</option><option value="MEDIUM">Medium</option><option value="HIGH">High</option></Select></Field>
            <Field label="Due Date"><Input type="date" value={form.dueDate || ""} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
          </div>
          <Field label="Assigned To"><Input value={form.assignedTo || ""} onChange={(e) => setForm({ ...form, assignedTo: e.target.value })} /></Field>
          <div className="flex justify-end gap-2"><Button variant="secondary" type="button" onClick={() => setModal(null)}>Cancel</Button><Button type="submit">Save Task</Button></div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title="Delete Record?"
        description={confirm ? `Are you sure you want to delete "${confirm.label}"? Related child records may also be removed.` : ""}
        confirmLabel="Delete"
        busy={busy}
        onCancel={() => setConfirm(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
