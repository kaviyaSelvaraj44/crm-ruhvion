import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenant } from "@/lib/auth";
import { handleApiError, num, round2 } from "@/lib/api";

export async function GET(req: Request) {
  const auth = await requireTenant(req);
  if ("error" in auth) return auth.error;
  const { companyId } = auth.ctx;

  try {
    const [enquiries, quotations, projects, invoices, purchaseBills, expenses, clients, vendors, payments, attendances, auditLogs] =
      await Promise.all([
        prisma.enquiry.findMany({ where: { companyId }, orderBy: { enquiryDate: "desc" } }),
        prisma.quotation.findMany({ where: { companyId }, orderBy: { quoteDate: "desc" } }),
        prisma.project.findMany({
          where: { companyId },
          include: {
            expenses: { select: { totalAmount: true } },
            purchaseBills: { select: { totalAmount: true } },
            attendances: { select: { labourCost: true } },
            stockMovements: { where: { movementType: "ISSUE_TO_PROJECT" }, select: { qty: true, unitCost: true } },
          },
          orderBy: { createdAt: "desc" },
        }),
        prisma.invoice.findMany({ where: { companyId, status: { not: "VOID" } }, include: { client: { select: { name: true } } }, orderBy: { invoiceDate: "desc" } }),
        prisma.purchaseBill.findMany({ where: { companyId, status: { not: "VOID" } }, include: { vendor: { select: { name: true } } }, orderBy: { billDate: "desc" } }),
        prisma.expense.findMany({ where: { companyId }, include: { header: { select: { name: true } } }, orderBy: { expenseDate: "desc" } }),
        prisma.client.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
        prisma.vendor.findMany({ where: { companyId }, orderBy: { name: "asc" } }),
        prisma.payment.findMany({ where: { companyId, status: "POSTED" }, include: { client: { select: { name: true } }, vendor: { select: { name: true } }, account: { select: { name: true } } }, orderBy: { paymentDate: "desc" } }),
        prisma.attendance.findMany({ where: { companyId }, include: { employee: { select: { fullName: true } }, project: { select: { projectCode: true } } }, orderBy: { workDate: "desc" } }),
        prisma.auditLog.findMany({ where: { companyId }, include: { user: { select: { fullName: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
      ]);

    const costVariance = projects.map((p) => {
      const mat = p.stockMovements.reduce((s, m) => s + num(m.qty) * num(m.unitCost), 0);
      const bills = p.purchaseBills.reduce((s, b) => s + num(b.totalAmount), 0);
      const exp = p.expenses.reduce((s, e) => s + num(e.totalAmount), 0);
      const lab = p.attendances.reduce((s, a) => s + num(a.labourCost), 0);
      const actual = round2(mat + bills + exp + lab);
      const quoted = num(p.quotedValue);
      const budget = num(p.boqBudget);
      return {
        projectCode: p.projectCode,
        name: p.name,
        clientName: p.clientName,
        status: p.status,
        quoted,
        budget,
        actual,
        variance: round2(budget - actual),
        marginPct: quoted > 0 ? round2(((quoted - actual) / quoted) * 100) : 0,
      };
    });

    const salesVatTotal = round2(invoices.reduce((s, i) => s + num(i.taxAmount), 0));
    const purchaseVatTotal = round2(purchaseBills.reduce((s, b) => s + num(b.taxAmount), 0));
    const expenseVatTotal = round2(expenses.reduce((s, e) => s + num(e.taxAmount), 0));

    const clientSoa = clients.map((c) => {
      const cInv = invoices.filter((i) => i.clientId === c.id);
      const billed = round2(cInv.reduce((s, i) => s + num(i.grandTotal), 0));
      const paid = round2(cInv.reduce((s, i) => s + num(i.paidAmount), 0));
      const oldBal = num(c.oldBalance);
      return { name: c.name, creditLimit: num(c.creditLimit), oldBalance: oldBal, billed, paid, balance: round2(oldBal + billed - paid) };
    });

    const vendorSoa = vendors.map((v) => {
      const vBills = purchaseBills.filter((b) => b.vendorId === v.id);
      const billed = round2(vBills.reduce((s, b) => s + num(b.totalAmount), 0));
      const paid = round2(vBills.reduce((s, b) => s + num(b.paidAmount), 0));
      const oldBal = num(v.oldBalance);
      return { name: v.name, type: v.vendorType, oldBalance: oldBal, billed, paid, balance: round2(oldBal + billed - paid) };
    });

    return NextResponse.json({
      summary: {
        enquiriesCount: enquiries.length,
        convertedCount: enquiries.filter((e) => e.status === "CONVERTED").length,
        quotedTotal: round2(quotations.reduce((s, q) => s + num(q.grandTotal), 0)),
        salesVatTotal,
        purchaseVatTotal: round2(purchaseVatTotal + expenseVatTotal),
        netVatPayable: round2(salesVatTotal - purchaseVatTotal - expenseVatTotal),
        labourCostTotal: round2(attendances.reduce((s, a) => s + num(a.labourCost), 0)),
      },
      costVariance,
      salesVatRows: invoices.map((i) => ({ invoiceNo: i.invoiceNo, date: i.invoiceDate, client: i.client.name, subtotal: num(i.subtotal), taxRate: num(i.taxRate), taxAmount: num(i.taxAmount), grandTotal: num(i.grandTotal), status: i.status })),
      purchaseVatRows: purchaseBills.map((b) => ({ billNo: b.billNo, date: b.billDate, vendor: b.vendor.name, sourceType: b.sourceType, baseAmount: num(b.baseAmount), taxAmount: num(b.taxAmount), totalAmount: num(b.totalAmount), status: b.status })),
      clientSoa,
      vendorSoa,
      daybookRows: payments.map((p) => ({ voucherNo: p.voucherNo, date: p.paymentDate, type: p.paymentType, method: p.method, party: p.client?.name || p.vendor?.name || "—", account: p.account?.name || "—", amount: num(p.amount) })),
      labourRows: attendances.map((a) => ({ date: a.workDate, employee: a.employee.fullName, project: a.project?.projectCode || "General", hours: num(a.hoursWorked), overtime: num(a.overtimeHours), rate: num(a.hourlyRate), cost: num(a.labourCost), status: a.status })),
      auditLogs,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
