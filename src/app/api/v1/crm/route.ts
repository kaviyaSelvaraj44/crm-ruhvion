import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, nextDocNumber, requireTenant } from "@/lib/auth";
import { handleApiError, num, round2 } from "@/lib/api";

export async function GET(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "crm", action: "view" });
  if ("error" in auth) return auth.error;
  const { companyId } = auth.ctx;

  try {
    const [clients, enquiries, activities, inspections, estimations, boqs, quotations, services, gradeCategories, invoices] =
      await Promise.all([
        prisma.client.findMany({ where: { companyId, isActive: true }, include: { gradeCategory: true }, orderBy: { createdAt: "desc" } }),
        prisma.enquiry.findMany({ where: { companyId }, include: { client: { select: { name: true } } }, orderBy: { createdAt: "desc" } }),
        prisma.activity.findMany({ where: { companyId }, include: { client: { select: { name: true } }, enquiry: { select: { inquiryNo: true } } }, orderBy: { dueDate: "asc" } }),
        prisma.siteInspection.findMany({ where: { companyId }, include: { enquiry: { select: { inquiryNo: true, companyName: true, scopeOfWorks: true } } }, orderBy: { scheduledAt: "desc" } }),
        prisma.estimation.findMany({ where: { companyId }, include: { enquiry: { select: { inquiryNo: true } }, lines: true }, orderBy: { createdAt: "desc" } }),
        prisma.boq.findMany({ where: { companyId }, include: { lines: true, enquiry: { select: { inquiryNo: true } }, quotation: { select: { quoteNo: true } } }, orderBy: { createdAt: "desc" } }),
        prisma.quotation.findMany({ where: { companyId }, include: { lines: true, enquiry: { select: { inquiryNo: true } }, estimation: { select: { estNo: true } } }, orderBy: { createdAt: "desc" } }),
        prisma.serviceItem.findMany({ where: { companyId, isActive: true }, orderBy: { name: "asc" } }),
        prisma.gradeCategory.findMany({ where: { companyId, isActive: true }, orderBy: { name: "asc" } }),
        prisma.invoice.findMany({ where: { companyId, status: { not: "VOID" } }, select: { clientId: true, grandTotal: true, paidAmount: true } }),
      ]);

    const clientsWithExposure = clients.map((c) => {
      const unpaid = invoices
        .filter((i) => i.clientId === c.id)
        .reduce((s, i) => s + Math.max(0, num(i.grandTotal) - num(i.paidAmount)), 0);
      return {
        ...c,
        creditLimit: num(c.creditLimit),
        oldBalance: num(c.oldBalance),
        currentExposure: round2(num(c.oldBalance) + unpaid),
      };
    });

    return NextResponse.json({
      clients: clientsWithExposure,
      enquiries,
      activities,
      inspections,
      estimations,
      boqs,
      quotations,
      services,
      gradeCategories,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "crm", action: "create" });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;
  const body = await req.json();
  const entity = String(body.entity || "");

  try {
    if (entity === "client") {
      const data = z.object({
        name: z.string().min(2),
        trnNumber: z.string().optional(),
        phone: z.string().min(3),
        altPhone: z.string().optional(),
        email: z.string().email().optional().or(z.literal("")),
        address: z.string().optional(),
        location: z.string().optional(),
        gradeCategoryId: z.string().optional().or(z.literal("")),
        creditLimit: z.coerce.number().min(0).default(0),
        creditDays: z.coerce.number().int().min(0).default(30),
        oldBalance: z.coerce.number().min(0).default(0),
      }).parse(body);

      const client = await prisma.client.create({
        data: {
          companyId: ctx.companyId,
          name: data.name,
          trnNumber: data.trnNumber || null,
          phone: data.phone,
          altPhone: data.altPhone || null,
          email: data.email || null,
          address: data.address || null,
          location: data.location || null,
          gradeCategoryId: data.gradeCategoryId || null,
          creditLimit: data.creditLimit,
          creditDays: data.creditDays,
          oldBalance: data.oldBalance,
          createdByName: ctx.userName,
        },
      });
      await logAudit(ctx.companyId, ctx.userId, "CREATE", "Client", client.id, `Created client ${client.name}`);
      return NextResponse.json(client, { status: 201 });
    }

    if (entity === "enquiry") {
      const data = z.object({
        clientType: z.enum(["NEW_LEAD", "EXISTING_CLIENT"]).default("NEW_LEAD"),
        clientId: z.string().optional().or(z.literal("")),
        companyName: z.string().min(2),
        pocName: z.string().min(2),
        pocMobile: z.string().min(3),
        pocEmail: z.string().email().optional().or(z.literal("")),
        location: z.string().optional(),
        address: z.string().optional(),
        mapUrl: z.string().optional(),
        scopeOfWorks: z.string().min(3),
        leadSource: z.string().optional(),
        inspectionDate: z.string().optional(),
      }).parse(body);

      const inquiryNo = await nextDocNumber(ctx.companyId, "ENQUIRY", "INQ-");
      const enq = await prisma.enquiry.create({
        data: {
          companyId: ctx.companyId,
          inquiryNo,
          clientType: data.clientType,
          clientId: data.clientId || null,
          companyName: data.companyName,
          pocName: data.pocName,
          pocMobile: data.pocMobile,
          pocEmail: data.pocEmail || null,
          location: data.location || null,
          address: data.address || null,
          mapUrl: data.mapUrl || null,
          scopeOfWorks: data.scopeOfWorks,
          leadSource: data.leadSource || null,
          inspectionDate: data.inspectionDate ? new Date(data.inspectionDate) : null,
          loggedByName: ctx.userName,
        },
      });
      await logAudit(ctx.companyId, ctx.userId, "CREATE", "Enquiry", enq.id, `Created enquiry ${enq.inquiryNo} — ${enq.companyName}`);
      return NextResponse.json(enq, { status: 201 });
    }

    if (entity === "activity") {
      const data = z.object({
        kind: z.enum(["FOLLOW_UP", "REMINDER", "CALLBACK", "AMC"]).default("FOLLOW_UP"),
        title: z.string().min(2),
        notes: z.string().optional(),
        dueDate: z.string().min(4),
        assignedTo: z.string().optional(),
        clientId: z.string().optional().or(z.literal("")),
        enquiryId: z.string().optional().or(z.literal("")),
      }).parse(body);

      const activity = await prisma.activity.create({
        data: {
          companyId: ctx.companyId,
          kind: data.kind,
          title: data.title,
          notes: data.notes || null,
          dueDate: new Date(data.dueDate),
          assignedTo: data.assignedTo || ctx.userName,
          clientId: data.clientId || null,
          enquiryId: data.enquiryId || null,
        },
      });
      return NextResponse.json(activity, { status: 201 });
    }

    if (entity === "inspection") {
      const data = z.object({
        enquiryId: z.string().min(1),
        inspectorName: z.string().min(2),
        scheduledAt: z.string().min(4),
        notes: z.string().optional(),
        findings: z.string().optional(),
      }).parse(body);

      const enq = await prisma.enquiry.findFirst({ where: { id: data.enquiryId, companyId: ctx.companyId } });
      if (!enq) return NextResponse.json({ error: "Enquiry not found" }, { status: 404 });

      const insp = await prisma.siteInspection.create({
        data: {
          companyId: ctx.companyId,
          enquiryId: enq.id,
          inspectorName: data.inspectorName,
          scheduledAt: new Date(data.scheduledAt),
          notes: data.notes || null,
          findings: data.findings || null,
          status: data.findings ? "REPORT_CREATED" : "SCHEDULED",
        },
      });
      await prisma.enquiry.update({ where: { id: enq.id }, data: { status: "INSPECTION_SCHEDULED" } });
      await logAudit(ctx.companyId, ctx.userId, "CREATE", "SiteInspection", insp.id, `Scheduled site inspection for ${enq.inquiryNo}`);
      return NextResponse.json(insp, { status: 201 });
    }

    if (entity === "estimation") {
      const data = z.object({
        enquiryId: z.string().min(1),
        purchaseTotal: z.coerce.number().min(0).default(0),
        labourTotal: z.coerce.number().min(0).default(0),
        overheadTotal: z.coerce.number().min(0).default(0),
        miscTotal: z.coerce.number().min(0).default(0),
        notes: z.string().optional(),
      }).parse(body);

      const enq = await prisma.enquiry.findFirst({ where: { id: data.enquiryId, companyId: ctx.companyId } });
      if (!enq) return NextResponse.json({ error: "Enquiry not found" }, { status: 404 });

      const grandTotal = round2(data.purchaseTotal + data.labourTotal + data.overheadTotal + data.miscTotal);
      const estNo = await nextDocNumber(ctx.companyId, "ESTIMATION", "EST-");
      const est = await prisma.estimation.create({
        data: {
          companyId: ctx.companyId,
          estNo,
          enquiryId: enq.id,
          companyName: enq.companyName,
          purchaseTotal: data.purchaseTotal,
          labourTotal: data.labourTotal,
          overheadTotal: data.overheadTotal,
          miscTotal: data.miscTotal,
          grandTotal,
          status: "SUBMITTED",
          notes: data.notes || null,
        },
      });
      await prisma.enquiry.update({ where: { id: enq.id }, data: { status: "ESTIMATED" } });
      await logAudit(ctx.companyId, ctx.userId, "CREATE", "Estimation", est.id, `Created estimation ${est.estNo} (${ctx.currency} ${grandTotal})`);
      return NextResponse.json(est, { status: 201 });
    }

    if (entity === "boq") {
      const data = z.object({
        docType: z.enum(["BOQ", "POQ"]).default("BOQ"),
        companyName: z.string().min(2),
        enquiryId: z.string().optional().or(z.literal("")),
        estimationId: z.string().optional().or(z.literal("")),
        quotationId: z.string().optional().or(z.literal("")),
        purchaseAmt: z.coerce.number().min(0).default(0),
        labourAmt: z.coerce.number().min(0).default(0),
        otherAmt: z.coerce.number().min(0).default(0),
        remarks: z.string().optional(),
      }).parse(body);

      const grandTotal = round2(data.purchaseAmt + data.labourAmt + data.otherAmt);
      const boqNo = await nextDocNumber(ctx.companyId, data.docType, `${data.docType}-`);
      const boq = await prisma.boq.create({
        data: {
          companyId: ctx.companyId,
          boqNo,
          docType: data.docType,
          companyName: data.companyName,
          enquiryId: data.enquiryId || null,
          estimationId: data.estimationId || null,
          quotationId: data.quotationId || null,
          purchaseAmt: data.purchaseAmt,
          labourAmt: data.labourAmt,
          otherAmt: data.otherAmt,
          grandTotal,
          remarks: data.remarks || null,
          status: "OPEN",
        },
      });
      await logAudit(ctx.companyId, ctx.userId, "CREATE", data.docType, boq.id, `Created ${data.docType} ${boq.boqNo}`);
      return NextResponse.json(boq, { status: 201 });
    }

    if (entity === "quotation") {
      const data = z.object({
        companyName: z.string().min(2),
        clientId: z.string().optional().or(z.literal("")),
        enquiryId: z.string().optional().or(z.literal("")),
        estimationId: z.string().optional().or(z.literal("")),
        subtotal: z.coerce.number().min(0),
        taxRate: z.coerce.number().min(0).max(50).optional(),
        scopeIncludes: z.string().optional(),
        scopeExcludes: z.string().optional(),
        paymentTerms: z.string().optional(),
      }).parse(body);

      const taxRate = data.taxRate ?? ctx.defaultTaxRate;
      const taxAmount = round2((data.subtotal * taxRate) / 100);
      const grandTotal = round2(data.subtotal + taxAmount);
      const quoteNo = await nextDocNumber(ctx.companyId, "QUOTATION", "QTN-");

      const quote = await prisma.quotation.create({
        data: {
          companyId: ctx.companyId,
          quoteNo,
          companyName: data.companyName,
          clientId: data.clientId || null,
          enquiryId: data.enquiryId || null,
          estimationId: data.estimationId || null,
          subtotal: data.subtotal,
          taxRate,
          taxAmount,
          grandTotal,
          approvalStatus: "PENDING",
          clientStage: "OPEN",
          scopeIncludes: data.scopeIncludes || null,
          scopeExcludes: data.scopeExcludes || null,
          paymentTerms: data.paymentTerms || null,
        },
      });
      if (data.enquiryId) {
        await prisma.enquiry.updateMany({ where: { id: data.enquiryId, companyId: ctx.companyId }, data: { status: "QUOTED" } });
      }
      await logAudit(ctx.companyId, ctx.userId, "CREATE", "Quotation", quote.id, `Created quotation ${quote.quoteNo} (${ctx.currency} ${grandTotal})`);
      return NextResponse.json(quote, { status: 201 });
    }

    if (entity === "convert_quote_to_project") {
      const appCheck = await requireTenant(req, undefined, { module: "crm", action: "approve" });
      if ("error" in appCheck) return appCheck.error;

      const data = z.object({
        quotationId: z.string().min(1),
        clientPoNumber: z.string().optional(),
      }).parse(body);

      const quote = await prisma.quotation.findFirst({
        where: { id: data.quotationId, companyId: ctx.companyId },
        include: { enquiry: true, estimation: true },
      });
      if (!quote) return NextResponse.json({ error: "Quotation not found" }, { status: 404 });

      let clientId = quote.clientId;
      if (!clientId) {
        const existingClient = await prisma.client.findFirst({
          where: { companyId: ctx.companyId, name: quote.companyName },
        });
        if (existingClient) {
          clientId = existingClient.id;
        } else {
          const newClient = await prisma.client.create({
            data: {
              companyId: ctx.companyId,
              name: quote.companyName,
              phone: quote.enquiry?.pocMobile || "N/A",
              email: quote.enquiry?.pocEmail || null,
              location: quote.enquiry?.location || null,
              address: quote.enquiry?.address || null,
              createdByName: ctx.userName,
            },
          });
          clientId = newClient.id;
        }
      }

      const projectCode = await nextDocNumber(ctx.companyId, "PROJECT", "PRJ-");
      const iwoNo = await nextDocNumber(ctx.companyId, "WORK_ORDER", "IWO-");

      const project = await prisma.project.create({
        data: {
          companyId: ctx.companyId,
          projectCode,
          name: `${quote.companyName} — ${quote.quoteNo}`,
          jobType: "PROJECT",
          clientId,
          quotationId: quote.id,
          clientName: quote.companyName,
          siteLocation: quote.enquiry?.location || null,
          startDate: new Date(),
          quotedValue: quote.grandTotal,
          boqBudget: quote.estimation?.grandTotal ?? quote.subtotal,
          status: "OPEN",
        },
      });

      const workOrder = await prisma.workOrder.create({
        data: {
          companyId: ctx.companyId,
          iwoNo,
          projectId: project.id,
          clientPoNumber: data.clientPoNumber || quote.clientPoNumber || null,
          poDate: new Date(),
          commenceDate: new Date(),
          siteLocation: quote.enquiry?.location || null,
          paymentTerm: quote.paymentTerms || null,
          scopeOfWorks: quote.scopeIncludes || quote.enquiry?.scopeOfWorks || null,
          exclusions: quote.scopeExcludes || null,
          status: "OPEN",
        },
      });

      await prisma.quotation.update({
        where: { id: quote.id },
        data: {
          clientId,
          approvalStatus: "APPROVED",
          clientStage: "CONFIRMED",
          clientPoNumber: data.clientPoNumber || quote.clientPoNumber || null,
          confirmedAt: new Date(),
        },
      });
      if (quote.enquiryId) {
        await prisma.enquiry.updateMany({ where: { id: quote.enquiryId, companyId: ctx.companyId }, data: { status: "CONVERTED", clientId } });
      }
      await logAudit(ctx.companyId, ctx.userId, "CONVERT", "Project", project.id, `Converted ${quote.quoteNo} → ${project.projectCode} & ${workOrder.iwoNo}`);
      return NextResponse.json({ project, workOrder }, { status: 201 });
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

  const needsApprove = entity === "estimation_approve" || entity === "inspection_update" && body.status === "VERIFIED" || (entity === "quotation_status" && body.approvalStatus === "APPROVED");
  const auth = await requireTenant(req, undefined, { module: "crm", action: needsApprove ? "approve" : "edit" });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;

  try {
    if (entity === "client") {
      const data = z.object({
        name: z.string().min(2).optional(),
        trnNumber: z.string().optional().nullable(),
        phone: z.string().min(3).optional(),
        email: z.string().email().optional().or(z.literal("")).nullable(),
        location: z.string().optional().nullable(),
        address: z.string().optional().nullable(),
        creditLimit: z.coerce.number().min(0).optional(),
        creditDays: z.coerce.number().int().min(0).optional(),
        oldBalance: z.coerce.number().min(0).optional(),
      }).parse(body);
      const updated = await prisma.client.updateMany({
        where: { id, companyId: ctx.companyId },
        data: { ...data, email: data.email === "" ? null : data.email },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Client not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "UPDATE", "Client", id, `Updated client ${data.name || id}`);
      return NextResponse.json({ ok: true });
    }

    if (entity === "enquiry") {
      const data = z.object({
        clientType: z.enum(["NEW_LEAD", "EXISTING_CLIENT"]).optional(),
        companyName: z.string().min(2).optional(),
        pocName: z.string().min(2).optional(),
        pocMobile: z.string().min(3).optional(),
        location: z.string().optional().nullable(),
        scopeOfWorks: z.string().min(3).optional(),
        status: z.string().optional(),
      }).parse(body);
      const updated = await prisma.enquiry.updateMany({ where: { id, companyId: ctx.companyId }, data });
      if (updated.count === 0) return NextResponse.json({ error: "Enquiry not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "UPDATE", "Enquiry", id, `Updated enquiry ${data.companyName || id}`);
      return NextResponse.json({ ok: true });
    }

    if (entity === "enquiry_status") {
      const updated = await prisma.enquiry.updateMany({
        where: { id, companyId: ctx.companyId },
        data: { status: String(body.status) },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Enquiry not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "activity") {
      const data = z.object({
        kind: z.enum(["FOLLOW_UP", "REMINDER", "CALLBACK", "AMC"]).optional(),
        title: z.string().min(2).optional(),
        dueDate: z.string().optional(),
        assignedTo: z.string().optional().nullable(),
      }).parse(body);
      const updated = await prisma.activity.updateMany({
        where: { id, companyId: ctx.companyId },
        data: { ...data, dueDate: data.dueDate ? new Date(data.dueDate) : undefined },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Follow-up not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "activity_toggle") {
      const existing = await prisma.activity.findFirst({ where: { id, companyId: ctx.companyId } });
      if (!existing) return NextResponse.json({ error: "Activity not found" }, { status: 404 });
      const nextStatus = existing.status === "DONE" ? "OPEN" : "DONE";
      await prisma.activity.update({
        where: { id: existing.id },
        data: { status: nextStatus, completedAt: nextStatus === "DONE" ? new Date() : null },
      });
      return NextResponse.json({ ok: true, status: nextStatus });
    }

    if (entity === "inspection" || entity === "inspection_update") {
      const updated = await prisma.siteInspection.updateMany({
        where: { id, companyId: ctx.companyId },
        data: {
          inspectorName: body.inspectorName ? String(body.inspectorName) : undefined,
          scheduledAt: body.scheduledAt ? new Date(body.scheduledAt) : undefined,
          status: body.status ? String(body.status) : undefined,
          findings: body.findings !== undefined ? String(body.findings) : undefined,
          actualDate: body.status === "VERIFIED" || body.status === "COMPLETED" ? new Date() : undefined,
          verifiedBy: body.status === "VERIFIED" ? ctx.userName : undefined,
          verifiedAt: body.status === "VERIFIED" ? new Date() : undefined,
        },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Inspection not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "estimation") {
      const p = num(body.purchaseTotal);
      const l = num(body.labourTotal);
      const o = num(body.overheadTotal);
      const m = num(body.miscTotal);
      const updated = await prisma.estimation.updateMany({
        where: { id, companyId: ctx.companyId },
        data: {
          purchaseTotal: p,
          labourTotal: l,
          overheadTotal: o,
          miscTotal: m,
          grandTotal: round2(p + l + o + m),
          notes: body.notes !== undefined ? String(body.notes) : undefined,
        },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Estimation not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "UPDATE", "Estimation", id, `Updated estimation ${id}`);
      return NextResponse.json({ ok: true });
    }

    if (entity === "estimation_approve") {
      const updated = await prisma.estimation.updateMany({
        where: { id, companyId: ctx.companyId },
        data: { status: "APPROVED", approvedBy: ctx.userName, approvedAt: new Date() },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Estimation not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "APPROVE", "Estimation", id, `Approved estimation ${id}`);
      return NextResponse.json({ ok: true });
    }

    if (entity === "boq") {
      const p = num(body.purchaseAmt);
      const l = num(body.labourAmt);
      const o = num(body.otherAmt);
      const updated = await prisma.boq.updateMany({
        where: { id, companyId: ctx.companyId },
        data: {
          docType: body.docType === "POQ" ? "POQ" : body.docType === "BOQ" ? "BOQ" : undefined,
          companyName: body.companyName ? String(body.companyName) : undefined,
          purchaseAmt: p,
          labourAmt: l,
          otherAmt: o,
          grandTotal: round2(p + l + o),
          remarks: body.remarks !== undefined ? String(body.remarks) : undefined,
        },
      });
      if (updated.count === 0) return NextResponse.json({ error: "BOQ/POQ not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "boq_status") {
      const updated = await prisma.boq.updateMany({
        where: { id, companyId: ctx.companyId },
        data: { status: String(body.status) },
      });
      if (updated.count === 0) return NextResponse.json({ error: "BOQ/POQ not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "quotation") {
      const existing = await prisma.quotation.findFirst({ where: { id, companyId: ctx.companyId } });
      if (!existing) return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
      const subtotal = body.subtotal !== undefined ? num(body.subtotal) : num(existing.subtotal);
      const taxRate = body.taxRate !== undefined ? num(body.taxRate) : num(existing.taxRate);
      const taxAmount = round2((subtotal * taxRate) / 100);
      await prisma.quotation.update({
        where: { id: existing.id },
        data: {
          companyName: body.companyName ? String(body.companyName) : existing.companyName,
          subtotal,
          taxRate,
          taxAmount,
          grandTotal: round2(subtotal + taxAmount),
          scopeIncludes: body.scopeIncludes !== undefined ? String(body.scopeIncludes) : existing.scopeIncludes,
          paymentTerms: body.paymentTerms !== undefined ? String(body.paymentTerms) : existing.paymentTerms,
          clientPoNumber: body.clientPoNumber !== undefined ? String(body.clientPoNumber) : existing.clientPoNumber,
        },
      });
      await logAudit(ctx.companyId, ctx.userId, "UPDATE", "Quotation", existing.id, `Updated quotation ${existing.quoteNo}`);
      return NextResponse.json({ ok: true });
    }

    if (entity === "quotation_status") {
      const data: Record<string, unknown> = {};
      if (body.approvalStatus) data.approvalStatus = String(body.approvalStatus);
      if (body.clientStage) {
        data.clientStage = String(body.clientStage);
        if (body.clientStage === "SENT") data.sentAt = new Date();
        if (body.clientStage === "CONFIRMED") data.confirmedAt = new Date();
      }
      if (body.clientPoNumber !== undefined) data.clientPoNumber = String(body.clientPoNumber);
      const updated = await prisma.quotation.updateMany({ where: { id, companyId: ctx.companyId }, data });
      if (updated.count === 0) return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported patch entity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "crm", action: "delete" });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;
  const url = new URL(req.url);
  const entity = url.searchParams.get("entity") || "";
  const id = url.searchParams.get("id") || "";
  if (!entity || !id) return NextResponse.json({ error: "entity and id are required" }, { status: 400 });

  try {
    if (entity === "client") {
      // Soft-archive to preserve invoice/project history
      const updated = await prisma.client.updateMany({ where: { id, companyId: ctx.companyId }, data: { isActive: false } });
      if (updated.count === 0) return NextResponse.json({ error: "Client not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "ARCHIVE", "Client", id, `Archived client ${id}`);
      return NextResponse.json({ ok: true, mode: "archived" });
    }
    if (entity === "enquiry") {
      const del = await prisma.enquiry.deleteMany({ where: { id, companyId: ctx.companyId } });
      if (del.count === 0) return NextResponse.json({ error: "Enquiry not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "DELETE", "Enquiry", id, `Deleted enquiry ${id}`);
      return NextResponse.json({ ok: true, mode: "deleted" });
    }
    if (entity === "inspection") {
      const del = await prisma.siteInspection.deleteMany({ where: { id, companyId: ctx.companyId } });
      if (del.count === 0) return NextResponse.json({ error: "Inspection not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "DELETE", "SiteInspection", id, `Deleted inspection ${id}`);
      return NextResponse.json({ ok: true });
    }
    if (entity === "estimation") {
      const del = await prisma.estimation.deleteMany({ where: { id, companyId: ctx.companyId } });
      if (del.count === 0) return NextResponse.json({ error: "Estimation not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "DELETE", "Estimation", id, `Deleted estimation ${id}`);
      return NextResponse.json({ ok: true });
    }
    if (entity === "boq") {
      const del = await prisma.boq.deleteMany({ where: { id, companyId: ctx.companyId } });
      if (del.count === 0) return NextResponse.json({ error: "BOQ/POQ not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "DELETE", "BOQ", id, `Deleted BOQ/POQ ${id}`);
      return NextResponse.json({ ok: true });
    }
    if (entity === "quotation") {
      const del = await prisma.quotation.deleteMany({ where: { id, companyId: ctx.companyId } });
      if (del.count === 0) return NextResponse.json({ error: "Quotation not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "DELETE", "Quotation", id, `Deleted quotation ${id}`);
      return NextResponse.json({ ok: true });
    }
    if (entity === "activity") {
      const del = await prisma.activity.deleteMany({ where: { id, companyId: ctx.companyId } });
      if (del.count === 0) return NextResponse.json({ error: "Follow-up not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "DELETE", "Activity", id, `Deleted follow-up ${id}`);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unsupported delete entity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
