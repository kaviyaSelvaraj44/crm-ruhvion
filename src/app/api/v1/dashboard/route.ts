import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireTenant } from "@/lib/auth";
import { handleApiError, num } from "@/lib/api";

export async function GET(req: Request) {
  const auth = await requireTenant(req);
  if ("error" in auth) return auth.error;
  const { companyId } = auth.ctx;

  try {
    const [
      company,
      enquiries,
      estimations,
      quotations,
      projects,
      invoices,
      payments,
      expenses,
      purchaseBills,
      accounts,
      employees,
      attendances,
      leaveRequests,
      tasks,
      activities,
      auditLogs,
      notifications,
      cheques,
      bankCount,
      clientCount,
    ] = await Promise.all([
      prisma.company.findUnique({ where: { id: companyId }, select: { id: true, name: true, slug: true, currency: true, defaultTaxRate: true, trnNumber: true, logoUrl: true, onboardingDismissed: true, country: true, planTier: true } }),
      prisma.enquiry.findMany({ where: { companyId }, select: { id: true, status: true, enquiryDate: true } }),
      prisma.estimation.findMany({ where: { companyId }, select: { id: true, status: true, grandTotal: true } }),
      prisma.quotation.findMany({ where: { companyId }, select: { id: true, grandTotal: true, approvalStatus: true, clientStage: true, quoteDate: true } }),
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
      prisma.invoice.findMany({ where: { companyId, status: { not: "VOID" } }, select: { id: true, grandTotal: true, paidAmount: true, status: true, dueDate: true, invoiceDate: true } }),
      prisma.payment.findMany({ where: { companyId, status: "POSTED" }, select: { id: true, paymentType: true, amount: true, paymentDate: true } }),
      prisma.expense.findMany({ where: { companyId }, select: { id: true, totalAmount: true, expenseDate: true } }),
      prisma.purchaseBill.findMany({ where: { companyId, status: { not: "VOID" } }, select: { id: true, totalAmount: true, paidAmount: true, status: true } }),
      prisma.financialAccount.findMany({ where: { companyId, isActive: true }, select: { id: true, name: true, accountType: true, currentBalance: true, currency: true } }),
      prisma.employee.findMany({ where: { companyId, isActive: true }, select: { id: true, visaExpiry: true } }),
      prisma.attendance.findMany({ where: { companyId, workDate: { gte: new Date(new Date().setHours(0, 0, 0, 0)) } }, select: { id: true, status: true } }),
      prisma.leaveRequest.findMany({ where: { companyId, status: "PENDING" }, select: { id: true } }),
      prisma.task.findMany({ where: { companyId, status: { not: "DONE" } }, orderBy: { dueDate: "asc" }, take: 8, include: { project: { select: { projectCode: true } } } }),
      prisma.activity.findMany({ where: { companyId, status: "OPEN" }, orderBy: { dueDate: "asc" }, take: 8, include: { client: { select: { name: true } } } }),
      prisma.auditLog.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: 10, include: { user: { select: { fullName: true } } } }),
      prisma.notification.findMany({ where: { companyId }, orderBy: { createdAt: "desc" }, take: 10 }),
      prisma.cheque.findMany({ where: { companyId, status: "PENDING" }, select: { id: true, direction: true, amount: true, chequeDate: true, partyName: true, chequeNo: true } }),
      prisma.financialAccount.count({ where: { companyId, accountType: "BANK", isActive: true } }),
      prisma.client.count({ where: { companyId, isActive: true } }),
    ]);

    const openEnquiries = enquiries.filter((e) => !["CLOSED", "REJECTED", "CONVERTED"].includes(e.status));
    const pipelineValue = quotations
      .filter((q) => q.clientStage !== "DECLINED")
      .reduce((sum, q) => sum + num(q.grandTotal), 0);

    const pendingApprovals =
      estimations.filter((e) => e.status === "SUBMITTED").length +
      quotations.filter((q) => q.approvalStatus === "PENDING").length +
      leaveRequests.length;

    const activeProjects = projects.filter((p) => ["OPEN", "IN_PROGRESS", "ON_HOLD"].includes(p.status));
    const totalRevenueBilled = invoices.reduce((s, i) => s + num(i.grandTotal), 0);
    const pendingReceivables = invoices.reduce((s, i) => s + Math.max(0, num(i.grandTotal) - num(i.paidAmount)), 0);
    const overdueReceivables = invoices
      .filter((i) => i.dueDate && i.dueDate < new Date() && num(i.grandTotal) > num(i.paidAmount))
      .reduce((s, i) => s + (num(i.grandTotal) - num(i.paidAmount)), 0);
    const totalCollected = payments
      .filter((p) => ["RECEIPT", "ADVANCE", "CREDIT_SETTLEMENT"].includes(p.paymentType))
      .reduce((s, p) => s + num(p.amount), 0);
    const totalExpenses = expenses.reduce((s, e) => s + num(e.totalAmount), 0);
    const totalPayables = purchaseBills.reduce((s, b) => s + Math.max(0, num(b.totalAmount) - num(b.paidAmount)), 0);
    const cashAndBankBalance = accounts.reduce((s, a) => s + num(a.currentBalance), 0);

    const stages = ["RECEIVED", "INSPECTION_SCHEDULED", "ESTIMATED", "QUOTED", "APPROVED", "CONVERTED"];
    const pipelineStages = stages.map((stage) => ({
      stage,
      count: enquiries.filter((e) => e.status === stage).length,
    }));

    const projectSummaries = projects.slice(0, 6).map((p) => {
      const actualCost =
        p.expenses.reduce((s, x) => s + num(x.totalAmount), 0) +
        p.purchaseBills.reduce((s, x) => s + num(x.totalAmount), 0) +
        p.attendances.reduce((s, x) => s + num(x.labourCost), 0) +
        p.stockMovements.reduce((s, x) => s + num(x.qty) * num(x.unitCost), 0);
      return {
        id: p.id,
        projectCode: p.projectCode,
        name: p.name,
        jobType: p.jobType,
        clientName: p.clientName,
        status: p.status,
        progressPct: p.progressPct,
        quotedValue: num(p.quotedValue),
        boqBudget: num(p.boqBudget),
        actualCost,
      };
    });

    const expiringDocs30d = employees.filter((e) => {
      if (!e.visaExpiry) return false;
      const diff = (e.visaExpiry.getTime() - Date.now()) / (1000 * 60 * 60 * 24);
      return diff >= 0 && diff <= 30;
    }).length;

    const onboardingSteps = [
      { key: "trn", label: "Add TRN / Tax Number", done: Boolean(company?.trnNumber && company.trnNumber !== "0") },
      { key: "bank", label: "Add a Bank Account (optional for invoices)", done: bankCount > 0 },
      { key: "clients", label: "Add or import your first Client", done: clientCount > 0 },
      { key: "employees", label: "Add your Team / Employees", done: employees.length > 0 },
    ];

    return NextResponse.json({
      company: { ...company, defaultTaxRate: num(company?.defaultTaxRate) },
      kpis: {
        openEnquiries: openEnquiries.length,
        totalEnquiries: enquiries.length,
        pipelineValue,
        pendingApprovals,
        activeProjects: activeProjects.length,
        totalProjects: projects.length,
        totalRevenueBilled,
        pendingReceivables,
        overdueReceivables,
        totalCollected,
        totalExpenses,
        totalPayables,
        cashAndBankBalance,
      },
      pipelineStages,
      projectSummaries,
      accounts: accounts.map((a) => ({ ...a, currentBalance: num(a.currentBalance) })),
      workforce: {
        totalEmployees: employees.length,
        presentToday: attendances.filter((a) => a.status === "PRESENT").length,
        pendingLeaves: leaveRequests.length,
        expiringDocs30d,
      },
      pendingTasks: tasks,
      pendingActivities: activities,
      pendingCheques: cheques.map((c) => ({ ...c, amount: num(c.amount) })),
      recentActivity: auditLogs,
      notifications,
      onboardingSteps,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
