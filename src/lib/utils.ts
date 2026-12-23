import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatMoney(value: number | string | null | undefined, currency = "AED"): string {
  const n = Number(value ?? 0);
  const safe = Number.isFinite(n) ? n : 0;
  return `${currency} ${safe.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toISOString().slice(0, 10);
}

export function statusTone(status: string): string {
  const s = (status || "").toUpperCase();
  if (["APPROVED", "CONFIRMED", "PAID", "COMPLETED", "CLEARED", "DONE", "VERIFIED", "CONVERTED", "POSTED", "ACTIVE"].includes(s)) {
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  }
  if (["PENDING", "OPEN", "SCHEDULED", "SENT", "IN_PROGRESS", "PARTIAL", "SUBMITTED", "ISSUED", "REPORT_CREATED", "REVIEW", "RECEIVED", "TODO"].includes(s)) {
    return "bg-blue-50 text-blue-700 border-blue-200";
  }
  if (["ON_HOLD", "REWORK_REQUIRED", "ESTIMATED", "QUOTED", "PARTIAL", "MEDIUM"].includes(s)) {
    return "bg-amber-50 text-amber-700 border-amber-200";
  }
  if (["REJECTED", "CANCELLED", "VOID", "BOUNCED", "DECLINED", "UNPAID", "OVERDUE", "HIGH", "REVERSED"].includes(s)) {
    return "bg-rose-50 text-rose-700 border-rose-200";
  }
  return "bg-slate-100 text-slate-700 border-slate-200";
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number | null | undefined)[][]) {
  const escape = (v: string | number | null | undefined) => {
    const s = String(v ?? "");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [headers.map(escape).join(","), ...rows.map((r) => r.map(escape).join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
