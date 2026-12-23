import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, nextDocNumber, requireTenant } from "@/lib/auth";
import { handleApiError, num, round2 } from "@/lib/api";

export async function GET(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "finance", action: "view" });
  if ("error" in auth) return auth.error;
  const { companyId } = auth.ctx;

  try {
    const [invoices, payments, cheques, expenses, accounts, transactions, clients, projects, expenseHeaders, vendors, purchaseBills] =
      await Promise.all([
        prisma.invoice.findMany({ where: { companyId }, include: { client: { select: { name: true, creditLimit: true } }, project: { select: { projectCode: true } }, lines: true }, orderBy: { createdAt: "desc" } }),
        prisma.payment.findMany({ where: { companyId }, include: { client: { select: { name: true } }, vendor: { select: { name: true } }, invoice: { select: { invoiceNo: true } }, account: { select: { name: true } } }, orderBy: { paymentDate: "desc" } }),
        prisma.cheque.findMany({ where: { companyId }, orderBy: { chequeDate: "asc" } }),
        prisma.expense.findMany({ where: { companyId }, include: { header: { select: { name: true } }, project: { select: { projectCode: true } }, account: { select: { name: true } } }, orderBy: { expenseDate: "desc" } }),
        prisma.financialAccount.findMany({ where: { companyId, isActive: true }, orderBy: { createdAt: "asc" } }),
        prisma.accountTransaction.findMany({ where: { companyId }, include: { account: { select: { name: true } } }, orderBy: { txDate: "desc" }, take: 50 }),
        prisma.client.findMany({ where: { companyId, isActive: true }, select: { id: true, name: true, creditLimit: true, creditDays: true, oldBalance: true }, orderBy: { name: "asc" } }),
        prisma.project.findMany({ where: { companyId }, select: { id: true, projectCode: true, name: true }, orderBy: { createdAt: "desc" } }),
        prisma.expenseHeader.findMany({ where: { companyId, isActive: true }, orderBy: { name: "asc" } }),
        prisma.vendor.findMany({ where: { companyId, isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
        prisma.purchaseBill.findMany({ where: { companyId, status: { notIn: ["PAID", "VOID"] } }, select: { id: true, billNo: true, totalAmount: true, paidAmount: true, vendorId: true } }),
      ]);

    const receivables = clients.map((c) => {
      const billedOpen = invoices
        .filter((i) => i.clientId === c.id && i.status !== "VOID")
        .reduce((s, i) => s + Math.max(0, num(i.grandTotal) - num(i.paidAmount)), 0);
      const advances = payments
        .filter((p) => p.clientId === c.id && p.paymentType === "ADVANCE" && !p.invoiceId && p.status === "POSTED")
        .reduce((s, p) => s + num(p.amount), 0);
      return {
        ...c,
        creditLimit: num(c.creditLimit),
        oldBalance: num(c.oldBalance),
        openInvoicesBalance: round2(billedOpen),
        advances: round2(advances),
        netBalance: round2(num(c.oldBalance) + billedOpen - advances),
      };
    });

    return NextResponse.json({
      invoices: invoices.map((i) => ({ ...i, subtotal: num(i.subtotal), taxAmount: num(i.taxAmount), grandTotal: num(i.grandTotal), paidAmount: num(i.paidAmount), taxRate: num(i.taxRate) })),
      payments: payments.map((p) => ({ ...p, amount: num(p.amount) })),
      cheques: cheques.map((c) => ({ ...c, amount: num(c.amount), fineAmount: num(c.fineAmount) })),
      expenses: expenses.map((e) => ({ ...e, baseAmount: num(e.baseAmount), taxAmount: num(e.taxAmount), totalAmount: num(e.totalAmount) })),
      accounts: accounts.map((a) => ({ ...a, openingBalance: num(a.openingBalance), currentBalance: num(a.currentBalance), criticalLimit: num(a.criticalLimit) })),
      transactions: transactions.map((t) => ({ ...t, amount: num(t.amount) })),
      receivables,
      clients,
      projects,
      expenseHeaders,
      vendors,
      purchaseBills: purchaseBills.map((b) => ({ ...b, totalAmount: num(b.totalAmount), paidAmount: num(b.paidAmount) })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "finance", action: "create" });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;
  const body = await req.json();
  const entity = String(body.entity || "");

  try {
    if (entity === "invoice") {
      const data = z.object({
        clientId: z.string().min(1),
        projectId: z.string().optional().or(z.literal("")),
        invoiceType: z.enum(["STANDARD", "ADVANCE", "MILESTONE", "FINAL", "CREDIT_NOTE"]).default("STANDARD"),
        lpoNumber: z.string().optional(),
        subtotal: z.coerce.number().min(0.01),
        discount: z.coerce.number().min(0).default(0),
        taxRate: z.coerce.number().min(0).max(50).optional(),
        dueDate: z.string().optional(),
        notes: z.string().optional(),
      }).parse(body);

      const client = await prisma.client.findFirst({ where: { id: data.clientId, companyId: ctx.companyId } });
      if (!client) return NextResponse.json({ error: "Client not found" }, { status: 404 });

      const taxRate = data.taxRate ?? ctx.defaultTaxRate;
      const taxable = Math.max(0, data.subtotal - data.discount);
      const taxAmount = round2((taxable * taxRate) / 100);
      const grandTotal = round2(taxable + taxAmount);
      const invoiceNo = await nextDocNumber(ctx.companyId, "INVOICE", "INV-");

      const inv = await prisma.invoice.create({
        data: {
          companyId: ctx.companyId,
          invoiceNo,
          invoiceType: data.invoiceType,
          clientId: client.id,
          projectId: data.projectId || null,
          lpoNumber: data.lpoNumber || null,
          dueDate: data.dueDate ? new Date(data.dueDate) : new Date(Date.now() + client.creditDays * 86400000),
          subtotal: data.subtotal,
          discount: data.discount,
          taxRate,
          taxAmount,
          grandTotal,
          status: "POSTED",
          notes: data.notes || null,
          lines: { create: [{ description: data.notes || `${data.invoiceType} Billing`, unit: "LOT", qty: 1, unitPrice: data.subtotal, totalAmount: data.subtotal }] },
        },
      });
      await logAudit(ctx.companyId, ctx.userId, "CREATE", "Invoice", inv.id, `Created invoice ${inv.invoiceNo} (${ctx.currency} ${grandTotal})`);
      return NextResponse.json(inv, { status: 201 });
    }

    if (entity === "payment") {
      const data = z.object({
        paymentType: z.enum(["RECEIPT", "ADVANCE", "REFUND", "CREDIT_SETTLEMENT", "VENDOR_PAYMENT"]).default("RECEIPT"),
        method: z.enum(["CASH", "BANK", "CARD", "CHEQUE"]).default("CASH"),
        clientId: z.string().optional().or(z.literal("")),
        vendorId: z.string().optional().or(z.literal("")),
        invoiceId: z.string().optional().or(z.literal("")),
        purchaseBillId: z.string().optional().or(z.literal("")),
        accountId: z.string().optional().or(z.literal("")),
        amount: z.coerce.number().min(0.01),
        reference: z.string().optional(),
        remarks: z.string().optional(),
      }).parse(body);

      const voucherNo = await nextDocNumber(ctx.companyId, "PAYMENT", "PV-");
      const isOutflow = data.paymentType === "REFUND" || data.paymentType === "VENDOR_PAYMENT";

      const payment = await prisma.$transaction(async (tx) => {
        let accountId = data.accountId || null;
        if (!accountId && data.method === "CASH") {
          const defaultCash = await tx.financialAccount.findFirst({ where: { companyId: ctx.companyId, accountType: "CASH", isDefault: true } });
          accountId = defaultCash?.id ?? null;
        }
        const p = await tx.payment.create({
          data: {
            companyId: ctx.companyId,
            voucherNo,
            paymentType: data.paymentType,
            method: data.method,
            clientId: data.clientId || null,
            vendorId: data.vendorId || null,
            invoiceId: data.invoiceId || null,
            purchaseBillId: data.purchaseBillId || null,
            accountId,
            amount: data.amount,
            reference: data.reference || null,
            remarks: data.remarks || null,
          },
        });
        if (data.invoiceId) {
          const inv = await tx.invoice.findFirst({ where: { id: data.invoiceId, companyId: ctx.companyId } });
          if (inv) {
            const newPaid = round2(num(inv.paidAmount) + data.amount);
            const newStatus = newPaid >= num(inv.grandTotal) ? "PAID" : "PARTIAL";
            await tx.invoice.update({ where: { id: inv.id }, data: { paidAmount: newPaid, status: newStatus } });
          }
        }
        if (data.purchaseBillId) {
          const bill = await tx.purchaseBill.findFirst({ where: { id: data.purchaseBillId, companyId: ctx.companyId } });
          if (bill) {
            const newPaid = round2(num(bill.paidAmount) + data.amount);
            const newStatus = newPaid >= num(bill.totalAmount) ? "PAID" : "PARTIAL";
            await tx.purchaseBill.update({ where: { id: bill.id }, data: { paidAmount: newPaid, status: newStatus } });
          }
        }
        if (accountId) {
          await tx.financialAccount.updateMany({
            where: { id: accountId, companyId: ctx.companyId },
            data: { currentBalance: isOutflow ? { decrement: data.amount } : { increment: data.amount } },
          });
          await tx.accountTransaction.create({
            data: {
              companyId: ctx.companyId,
              accountId,
              txType: isOutflow ? "WITHDRAWAL" : "DEPOSIT",
              amount: data.amount,
              direction: isOutflow ? "OUT" : "IN",
              referenceNo: voucherNo,
              description: data.remarks || `${data.paymentType} (${data.method})`,
            },
          });
        }
        return p;
      });
      await logAudit(ctx.companyId, ctx.userId, "CREATE", "Payment", payment.id, `Posted ${payment.paymentType} ${payment.voucherNo} (${ctx.currency} ${data.amount})`);
      return NextResponse.json(payment, { status: 201 });
    }

    if (entity === "cheque") {
      const data = z.object({
        direction: z.enum(["RECEIVED", "ISSUED"]),
        purpose: z.string().default("CREDIT_SETTLEMENT"),
        clientId: z.string().optional().or(z.literal("")),
        partyName: z.string().min(2),
        chequeNo: z.string().min(2),
        bankName: z.string().min(2),
        chequeDate: z.string().min(4),
        amount: z.coerce.number().min(0.01),
        notes: z.string().optional(),
      }).parse(body);

      const chq = await prisma.cheque.create({
        data: {
          companyId: ctx.companyId,
          direction: data.direction,
          purpose: data.purpose,
          clientId: data.clientId || null,
          partyName: data.partyName,
          chequeNo: data.chequeNo,
          bankName: data.bankName,
          chequeDate: new Date(data.chequeDate),
          amount: data.amount,
          notes: data.notes || null,
        },
      });
      return NextResponse.json(chq, { status: 201 });
    }

    if (entity === "expense") {
      const data = z.object({
        expenseHeaderId: z.string().min(1),
        projectId: z.string().optional().or(z.literal("")),
        accountId: z.string().optional().or(z.literal("")),
        paidTo: z.string().min(2),
        baseAmount: z.coerce.number().min(0.01),
        hasVat: z.boolean().optional().default(false),
        particulars: z.string().optional(),
      }).parse(body);

      const taxAmount = data.hasVat ? round2((data.baseAmount * ctx.defaultTaxRate) / 100) : 0;
      const totalAmount = round2(data.baseAmount + taxAmount);
      const expenseNo = await nextDocNumber(ctx.companyId, "EXPENSE", "EXP-");

      const exp = await prisma.$transaction(async (tx) => {
        let accountId = data.accountId || null;
        if (!accountId) {
          const defaultCash = await tx.financialAccount.findFirst({ where: { companyId: ctx.companyId, accountType: "CASH", isDefault: true } });
          accountId = defaultCash?.id ?? null;
        }
        const created = await tx.expense.create({
          data: {
            companyId: ctx.companyId,
            expenseNo,
            expenseHeaderId: data.expenseHeaderId,
            projectId: data.projectId || null,
            accountId,
            paidTo: data.paidTo,
            baseAmount: data.baseAmount,
            hasVat: data.hasVat,
            taxAmount,
            totalAmount,
            particulars: data.particulars || null,
            createdByName: ctx.userName,
          },
        });
        if (accountId) {
          await tx.financialAccount.updateMany({ where: { id: accountId, companyId: ctx.companyId }, data: { currentBalance: { decrement: totalAmount } } });
        }
        return created;
      });
      await logAudit(ctx.companyId, ctx.userId, "CREATE", "Expense", exp.id, `Recorded expense ${exp.expenseNo} (${ctx.currency} ${totalAmount})`);
      return NextResponse.json(exp, { status: 201 });
    }

    if (entity === "account") {
      const data = z.object({
        name: z.string().min(2),
        accountType: z.enum(["BANK", "CASH", "PETTY_CASH"]).default("BANK"),
        bankName: z.string().optional(),
        accountNumber: z.string().optional(),
        iban: z.string().optional(),
        openingBalance: z.coerce.number().default(0),
        criticalLimit: z.coerce.number().min(0).default(0),
        showOnInvoice: z.boolean().optional().default(false),
      }).parse(body);

      const acc = await prisma.financialAccount.create({
        data: {
          companyId: ctx.companyId,
          name: data.name,
          accountType: data.accountType,
          bankName: data.bankName || null,
          accountNumber: data.accountNumber || null,
          iban: data.iban || null,
          currency: ctx.currency,
          openingBalance: data.openingBalance,
          currentBalance: data.openingBalance,
          criticalLimit: data.criticalLimit,
          showOnInvoice: data.showOnInvoice,
        },
      });
      if (data.openingBalance !== 0) {
        await prisma.accountTransaction.create({
          data: {
            companyId: ctx.companyId,
            accountId: acc.id,
            txType: "OPENING_BALANCE",
            amount: Math.abs(data.openingBalance),
            direction: data.openingBalance >= 0 ? "IN" : "OUT",
            description: "Opening balance",
          },
        });
      }
      await logAudit(ctx.companyId, ctx.userId, "CREATE", "FinancialAccount", acc.id, `Added ${acc.accountType} account ${acc.name}`);
      return NextResponse.json(acc, { status: 201 });
    }

    if (entity === "transfer") {
      const data = z.object({
        fromAccountId: z.string().min(1),
        toAccountId: z.string().min(1),
        amount: z.coerce.number().min(0.01),
        description: z.string().optional(),
      }).parse(body);

      if (data.fromAccountId === data.toAccountId) {
        return NextResponse.json({ error: "Source and destination accounts must differ" }, { status: 400 });
      }
      const from = await prisma.financialAccount.findFirst({ where: { id: data.fromAccountId, companyId: ctx.companyId } });
      const to = await prisma.financialAccount.findFirst({ where: { id: data.toAccountId, companyId: ctx.companyId } });
      if (!from || !to) return NextResponse.json({ error: "Account not found" }, { status: 404 });

      await prisma.$transaction([
        prisma.financialAccount.update({ where: { id: from.id }, data: { currentBalance: { decrement: data.amount } } }),
        prisma.financialAccount.update({ where: { id: to.id }, data: { currentBalance: { increment: data.amount } } }),
        prisma.accountTransaction.create({ data: { companyId: ctx.companyId, accountId: from.id, txType: "TRANSFER", amount: data.amount, direction: "OUT", description: data.description || `Transfer to ${to.name}` } }),
        prisma.accountTransaction.create({ data: { companyId: ctx.companyId, accountId: to.id, txType: "TRANSFER", amount: data.amount, direction: "IN", description: data.description || `Transfer from ${from.name}` } }),
      ]);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported entity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  const body = await req.json();
  const entity = String(body.entity || "");
  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const action = entity === "invoice_void" || entity === "payment_reverse" ? "approve" : "edit";
  const auth = await requireTenant(req, undefined, { module: "finance", action });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;

  try {
    if (entity === "invoice") {
      const updated = await prisma.invoice.updateMany({
        where: { id, companyId: ctx.companyId, status: { not: "VOID" } },
        data: {
          lpoNumber: body.lpoNumber !== undefined ? String(body.lpoNumber || "") : undefined,
          notes: body.notes !== undefined ? String(body.notes || "") : undefined,
          dueDate: body.dueDate ? new Date(body.dueDate) : undefined,
        },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Invoice not found or voided" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "UPDATE", "Invoice", id, `Updated invoice ${id}`);
      return NextResponse.json({ ok: true });
    }

    if (entity === "invoice_void") {
      const updated = await prisma.invoice.updateMany({ where: { id, companyId: ctx.companyId }, data: { status: "VOID" } });
      if (updated.count === 0) return NextResponse.json({ error: "Invoice not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "VOID", "Invoice", id, `Voided invoice ${id}`);
      return NextResponse.json({ ok: true });
    }

    if (entity === "payment_reverse") {
      const p = await prisma.payment.findFirst({ where: { id, companyId: ctx.companyId, status: "POSTED" } });
      if (!p) return NextResponse.json({ error: "Payment not found or already reversed" }, { status: 404 });
      const amt = num(p.amount);
      const isOutflow = p.paymentType === "REFUND" || p.paymentType === "VENDOR_PAYMENT";
      await prisma.$transaction(async (tx) => {
        await tx.payment.update({ where: { id: p.id }, data: { status: "REVERSED" } });
        if (p.invoiceId) {
          const inv = await tx.invoice.findFirst({ where: { id: p.invoiceId, companyId: ctx.companyId } });
          if (inv) {
            const newPaid = Math.max(0, round2(num(inv.paidAmount) - amt));
            await tx.invoice.update({ where: { id: inv.id }, data: { paidAmount: newPaid, status: newPaid === 0 ? "POSTED" : "PARTIAL" } });
          }
        }
        if (p.accountId) {
          await tx.financialAccount.updateMany({
            where: { id: p.accountId, companyId: ctx.companyId },
            data: { currentBalance: isOutflow ? { increment: amt } : { decrement: amt } },
          });
        }
      });
      await logAudit(ctx.companyId, ctx.userId, "REVERSE", "Payment", p.id, `Reversed payment ${p.voucherNo}`);
      return NextResponse.json({ ok: true });
    }

    if (entity === "cheque" || entity === "cheque_status") {
      const updated = await prisma.cheque.updateMany({
        where: { id, companyId: ctx.companyId },
        data: {
          status: body.status ? String(body.status) : undefined,
          partyName: body.partyName ? String(body.partyName) : undefined,
          bankName: body.bankName ? String(body.bankName) : undefined,
          chequeNo: body.chequeNo ? String(body.chequeNo) : undefined,
          chequeDate: body.chequeDate ? new Date(body.chequeDate) : undefined,
          amount: body.amount !== undefined ? num(body.amount) : undefined,
        },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Cheque not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "expense") {
      const existing = await prisma.expense.findFirst({ where: { id, companyId: ctx.companyId } });
      if (!existing) return NextResponse.json({ error: "Expense not found" }, { status: 404 });
      const base = body.baseAmount !== undefined ? num(body.baseAmount) : num(existing.baseAmount);
      const hasVat = body.hasVat !== undefined ? Boolean(body.hasVat) : existing.hasVat;
      const tax = hasVat ? round2((base * ctx.defaultTaxRate) / 100) : 0;
      const total = round2(base + tax);
      const diff = round2(total - num(existing.totalAmount));
      await prisma.$transaction(async (tx) => {
        await tx.expense.update({
          where: { id: existing.id },
          data: {
            paidTo: body.paidTo ? String(body.paidTo) : existing.paidTo,
            particulars: body.particulars !== undefined ? String(body.particulars) : existing.particulars,
            baseAmount: base,
            hasVat,
            taxAmount: tax,
            totalAmount: total,
          },
        });
        if (existing.accountId && diff !== 0) {
          await tx.financialAccount.updateMany({
            where: { id: existing.accountId, companyId: ctx.companyId },
            data: { currentBalance: { decrement: diff } },
          });
        }
      });
      await logAudit(ctx.companyId, ctx.userId, "UPDATE", "Expense", existing.id, `Updated expense ${existing.expenseNo}`);
      return NextResponse.json({ ok: true });
    }

    if (entity === "account") {
      const updated = await prisma.financialAccount.updateMany({
        where: { id, companyId: ctx.companyId },
        data: {
          name: body.name ? String(body.name) : undefined,
          bankName: body.bankName !== undefined ? String(body.bankName || "") : undefined,
          accountNumber: body.accountNumber !== undefined ? String(body.accountNumber || "") : undefined,
          criticalLimit: body.criticalLimit !== undefined ? num(body.criticalLimit) : undefined,
        },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Account not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "client_old_balance") {
      const updated = await prisma.client.updateMany({
        where: { id, companyId: ctx.companyId },
        data: {
          oldBalance: body.oldBalance !== undefined ? Number(body.oldBalance) : undefined,
          creditLimit: body.creditLimit !== undefined ? Number(body.creditLimit) : undefined,
        },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Client not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported patch entity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "finance", action: "delete" });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;
  const url = new URL(req.url);
  const entity = url.searchParams.get("entity") || "";
  const id = url.searchParams.get("id") || "";
  if (!entity || !id) return NextResponse.json({ error: "entity and id are required" }, { status: 400 });

  try {
    if (entity === "expense") {
      const existing = await prisma.expense.findFirst({ where: { id, companyId: ctx.companyId } });
      if (!existing) return NextResponse.json({ error: "Expense not found" }, { status: 404 });
      await prisma.$transaction(async (tx) => {
        await tx.expense.delete({ where: { id: existing.id } });
        if (existing.accountId) {
          await tx.financialAccount.updateMany({
            where: { id: existing.accountId, companyId: ctx.companyId },
            data: { currentBalance: { increment: num(existing.totalAmount) } },
          });
        }
      });
      await logAudit(ctx.companyId, ctx.userId, "DELETE", "Expense", id, `Deleted expense ${existing.expenseNo}`);
      return NextResponse.json({ ok: true });
    }
    if (entity === "cheque") {
      const del = await prisma.cheque.deleteMany({ where: { id, companyId: ctx.companyId } });
      if (del.count === 0) return NextResponse.json({ error: "Cheque not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "DELETE", "Cheque", id, `Deleted cheque ${id}`);
      return NextResponse.json({ ok: true });
    }
    if (entity === "account") {
      const acc = await prisma.financialAccount.findFirst({ where: { id, companyId: ctx.companyId } });
      if (!acc) return NextResponse.json({ error: "Account not found" }, { status: 404 });
      if (acc.isDefault) return NextResponse.json({ error: "Default Cash/Petty Cash accounts cannot be archived" }, { status: 400 });
      await prisma.financialAccount.update({ where: { id: acc.id }, data: { isActive: false } });
      await logAudit(ctx.companyId, ctx.userId, "ARCHIVE", "FinancialAccount", acc.id, `Archived account ${acc.name}`);
      return NextResponse.json({ ok: true, mode: "archived" });
    }
    return NextResponse.json({ error: "Use Void/Reverse for invoices and payments to preserve audit integrity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
