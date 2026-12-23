import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, nextDocNumber, requireTenant } from "@/lib/auth";
import { handleApiError, num, round2 } from "@/lib/api";

export async function GET(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "projects", action: "view" });
  if ("error" in auth) return auth.error;
  const { companyId } = auth.ctx;

  try {
    const [projects, workOrders, drawings, tasks, clients, employees] = await Promise.all([
      prisma.project.findMany({
        where: { companyId },
        include: {
          scheduleItems: { orderBy: { startDate: "asc" } },
          expenses: { select: { totalAmount: true } },
          purchaseBills: { select: { totalAmount: true } },
          attendances: { select: { labourCost: true, hoursWorked: true } },
          stockMovements: { where: { movementType: "ISSUE_TO_PROJECT" }, select: { qty: true, unitCost: true } },
          invoices: { select: { grandTotal: true, paidAmount: true, status: true } },
          assignments: { include: { employee: { select: { fullName: true, designation: true } } } },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.workOrder.findMany({ where: { companyId }, include: { project: { select: { projectCode: true, name: true, clientName: true } } }, orderBy: { createdAt: "desc" } }),
      prisma.drawing.findMany({ where: { companyId }, include: { project: { select: { projectCode: true, name: true } }, enquiry: { select: { inquiryNo: true } } }, orderBy: { createdAt: "desc" } }),
      prisma.task.findMany({ where: { companyId }, include: { project: { select: { projectCode: true, name: true } } }, orderBy: { createdAt: "desc" } }),
      prisma.client.findMany({ where: { companyId, isActive: true }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
      prisma.employee.findMany({ where: { companyId, isActive: true }, select: { id: true, fullName: true, designation: true }, orderBy: { fullName: "asc" } }),
    ]);

    const enrichedProjects = projects.map((p) => {
      const materialCost = p.stockMovements.reduce((s, m) => s + num(m.qty) * num(m.unitCost), 0);
      const purchaseBillCost = p.purchaseBills.reduce((s, b) => s + num(b.totalAmount), 0);
      const expenseCost = p.expenses.reduce((s, e) => s + num(e.totalAmount), 0);
      const labourCost = p.attendances.reduce((s, a) => s + num(a.labourCost), 0);
      const actualSpent = round2(materialCost + purchaseBillCost + expenseCost + labourCost);
      const billed = round2(p.invoices.filter((i) => i.status !== "VOID").reduce((s, i) => s + num(i.grandTotal), 0));
      const collected = round2(p.invoices.filter((i) => i.status !== "VOID").reduce((s, i) => s + num(i.paidAmount), 0));
      return {
        ...p,
        quotedValue: num(p.quotedValue),
        boqBudget: num(p.boqBudget),
        actualSpent,
        variance: round2(num(p.boqBudget) - actualSpent),
        costBreakdown: { materialCost, purchaseBillCost, expenseCost, labourCost },
        billed,
        collected,
      };
    });

    return NextResponse.json({ projects: enrichedProjects, workOrders, drawings, tasks, clients, employees });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "projects", action: "create" });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;
  const body = await req.json();
  const entity = String(body.entity || "");

  try {
    if (entity === "project") {
      const data = z.object({
        name: z.string().min(2),
        jobType: z.enum(["PROJECT", "JOBCARD", "AMC"]).default("PROJECT"),
        clientId: z.string().optional().or(z.literal("")),
        clientName: z.string().min(2),
        siteLocation: z.string().optional(),
        quotedValue: z.coerce.number().min(0).default(0),
        boqBudget: z.coerce.number().min(0).default(0),
        startDate: z.string().optional(),
        dueDate: z.string().optional(),
      }).parse(body);

      const projectCode = await nextDocNumber(ctx.companyId, "PROJECT", "PRJ-");
      const project = await prisma.project.create({
        data: {
          companyId: ctx.companyId,
          projectCode,
          name: data.name,
          jobType: data.jobType,
          clientId: data.clientId || null,
          clientName: data.clientName,
          siteLocation: data.siteLocation || null,
          quotedValue: data.quotedValue,
          boqBudget: data.boqBudget,
          startDate: data.startDate ? new Date(data.startDate) : null,
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
        },
      });
      await logAudit(ctx.companyId, ctx.userId, "CREATE", "Project", project.id, `Created ${project.jobType} ${project.projectCode}`);
      return NextResponse.json(project, { status: 201 });
    }

    if (entity === "schedule") {
      const data = z.object({
        projectId: z.string().min(1),
        phase: z.string().min(2),
        activityName: z.string().min(2),
        durationDays: z.coerce.number().int().min(1).default(1),
        startDate: z.string().optional(),
        finishDate: z.string().optional(),
        isInvoiceMilestone: z.boolean().optional().default(false),
      }).parse(body);

      const proj = await prisma.project.findFirst({ where: { id: data.projectId, companyId: ctx.companyId } });
      if (!proj) return NextResponse.json({ error: "Project not found" }, { status: 404 });

      const item = await prisma.projectScheduleItem.create({
        data: {
          projectId: proj.id,
          phase: data.phase,
          activityName: data.activityName,
          durationDays: data.durationDays,
          startDate: data.startDate ? new Date(data.startDate) : null,
          finishDate: data.finishDate ? new Date(data.finishDate) : null,
          isInvoiceMilestone: data.isInvoiceMilestone,
        },
      });
      return NextResponse.json(item, { status: 201 });
    }

    if (entity === "work_order") {
      const data = z.object({
        projectId: z.string().min(1),
        assignedTo: z.string().optional(),
        clientPoNumber: z.string().optional(),
        commenceDate: z.string().optional(),
        completionDate: z.string().optional(),
        siteLocation: z.string().optional(),
        paymentTerm: z.string().optional(),
        scopeOfWorks: z.string().optional(),
        exclusions: z.string().optional(),
      }).parse(body);

      const proj = await prisma.project.findFirst({ where: { id: data.projectId, companyId: ctx.companyId } });
      if (!proj) return NextResponse.json({ error: "Project not found" }, { status: 404 });

      const iwoNo = await nextDocNumber(ctx.companyId, "WORK_ORDER", "IWO-");
      const wo = await prisma.workOrder.create({
        data: {
          companyId: ctx.companyId,
          iwoNo,
          projectId: proj.id,
          assignedTo: data.assignedTo || null,
          clientPoNumber: data.clientPoNumber || null,
          commenceDate: data.commenceDate ? new Date(data.commenceDate) : null,
          completionDate: data.completionDate ? new Date(data.completionDate) : null,
          siteLocation: data.siteLocation || proj.siteLocation || null,
          paymentTerm: data.paymentTerm || null,
          scopeOfWorks: data.scopeOfWorks || null,
          exclusions: data.exclusions || null,
        },
      });
      await logAudit(ctx.companyId, ctx.userId, "CREATE", "WorkOrder", wo.id, `Issued work order ${wo.iwoNo}`);
      return NextResponse.json(wo, { status: 201 });
    }

    if (entity === "drawing") {
      const data = z.object({
        projectId: z.string().optional().or(z.literal("")),
        enquiryId: z.string().optional().or(z.literal("")),
        label: z.string().min(2),
        url: z.string().min(4),
        version: z.string().default("v1"),
      }).parse(body);

      const drawing = await prisma.drawing.create({
        data: {
          companyId: ctx.companyId,
          projectId: data.projectId || null,
          enquiryId: data.enquiryId || null,
          label: data.label,
          url: data.url,
          version: data.version,
          addedBy: ctx.userName,
        },
      });
      return NextResponse.json(drawing, { status: 201 });
    }

    if (entity === "task") {
      const data = z.object({
        projectId: z.string().optional().or(z.literal("")),
        title: z.string().min(2),
        description: z.string().optional(),
        assignedTo: z.string().optional(),
        priority: z.enum(["LOW", "MEDIUM", "HIGH"]).default("MEDIUM"),
        dueDate: z.string().optional(),
      }).parse(body);

      const task = await prisma.task.create({
        data: {
          companyId: ctx.companyId,
          projectId: data.projectId || null,
          title: data.title,
          description: data.description || null,
          assignedTo: data.assignedTo || ctx.userName,
          priority: data.priority,
          dueDate: data.dueDate ? new Date(data.dueDate) : null,
        },
      });
      return NextResponse.json(task, { status: 201 });
    }

    if (entity === "assign") {
      const data = z.object({
        projectId: z.string().min(1),
        employeeId: z.string().min(1),
        roleOnJob: z.string().optional(),
      }).parse(body);

      const proj = await prisma.project.findFirst({ where: { id: data.projectId, companyId: ctx.companyId } });
      const emp = await prisma.employee.findFirst({ where: { id: data.employeeId, companyId: ctx.companyId } });
      if (!proj || !emp) return NextResponse.json({ error: "Project or Employee not found" }, { status: 404 });

      const assignment = await prisma.projectAssignment.upsert({
        where: { projectId_employeeId: { projectId: proj.id, employeeId: emp.id } },
        create: { companyId: ctx.companyId, projectId: proj.id, employeeId: emp.id, roleOnJob: data.roleOnJob || emp.designation },
        update: { roleOnJob: data.roleOnJob || emp.designation },
      });
      return NextResponse.json(assignment, { status: 201 });
    }

    return NextResponse.json({ error: "Unsupported entity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "projects", action: "edit" });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;
  const body = await req.json();
  const entity = String(body.entity || "");
  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  try {
    if (entity === "project" || entity === "project_update") {
      const data: Record<string, unknown> = {};
      if (body.name) data.name = String(body.name);
      if (body.jobType) data.jobType = String(body.jobType);
      if (body.clientName) data.clientName = String(body.clientName);
      if (body.siteLocation !== undefined) data.siteLocation = String(body.siteLocation || "");
      if (body.quotedValue !== undefined) data.quotedValue = num(body.quotedValue);
      if (body.boqBudget !== undefined) data.boqBudget = num(body.boqBudget);
      if (body.status) data.status = String(body.status);
      if (body.progressPct !== undefined) data.progressPct = Math.min(100, Math.max(0, Number(body.progressPct)));
      const updated = await prisma.project.updateMany({ where: { id, companyId: ctx.companyId }, data });
      if (updated.count === 0) return NextResponse.json({ error: "Project not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "UPDATE", "Project", id, `Updated project ${id}`);
      return NextResponse.json({ ok: true });
    }

    if (entity === "task" || entity === "task_status") {
      const data: Record<string, unknown> = {};
      if (body.title) data.title = String(body.title);
      if (body.assignedTo !== undefined) data.assignedTo = String(body.assignedTo || "");
      if (body.priority) data.priority = String(body.priority);
      if (body.dueDate !== undefined) data.dueDate = body.dueDate ? new Date(body.dueDate) : null;
      if (body.status) data.status = String(body.status);
      const updated = await prisma.task.updateMany({ where: { id, companyId: ctx.companyId }, data });
      if (updated.count === 0) return NextResponse.json({ error: "Task not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "work_order" || entity === "work_order_status") {
      const data: Record<string, unknown> = {};
      if (body.clientPoNumber !== undefined) data.clientPoNumber = String(body.clientPoNumber || "");
      if (body.assignedTo !== undefined) data.assignedTo = String(body.assignedTo || "");
      if (body.scopeOfWorks !== undefined) data.scopeOfWorks = String(body.scopeOfWorks || "");
      if (body.status) data.status = String(body.status);
      const updated = await prisma.workOrder.updateMany({ where: { id, companyId: ctx.companyId }, data });
      if (updated.count === 0) return NextResponse.json({ error: "Work order not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "drawing") {
      const updated = await prisma.drawing.updateMany({
        where: { id, companyId: ctx.companyId },
        data: {
          label: body.label ? String(body.label) : undefined,
          url: body.url ? String(body.url) : undefined,
          version: body.version ? String(body.version) : undefined,
        },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Drawing not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported patch entity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "projects", action: "delete" });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;
  const url = new URL(req.url);
  const entity = url.searchParams.get("entity") || "";
  const id = url.searchParams.get("id") || "";
  if (!entity || !id) return NextResponse.json({ error: "entity and id are required" }, { status: 400 });

  try {
    if (entity === "project") {
      const del = await prisma.project.deleteMany({ where: { id, companyId: ctx.companyId } });
      if (del.count === 0) return NextResponse.json({ error: "Project not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "DELETE", "Project", id, `Deleted project ${id}`);
      return NextResponse.json({ ok: true });
    }
    if (entity === "work_order") {
      const del = await prisma.workOrder.deleteMany({ where: { id, companyId: ctx.companyId } });
      if (del.count === 0) return NextResponse.json({ error: "Work order not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "DELETE", "WorkOrder", id, `Deleted work order ${id}`);
      return NextResponse.json({ ok: true });
    }
    if (entity === "drawing") {
      const del = await prisma.drawing.deleteMany({ where: { id, companyId: ctx.companyId } });
      if (del.count === 0) return NextResponse.json({ error: "Drawing not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }
    if (entity === "task") {
      const del = await prisma.task.deleteMany({ where: { id, companyId: ctx.companyId } });
      if (del.count === 0) return NextResponse.json({ error: "Task not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unsupported delete entity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
