import { NextResponse } from "next/server";
import { z } from "zod";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { hashPassword, logAudit, requireTenant } from "@/lib/auth";
import { handleApiError, num } from "@/lib/api";

export async function GET(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "settings", action: "view" });
  if ("error" in auth) return auth.error;
  const { companyId } = auth.ctx;

  try {
    const [company, branches, memberships, taxCodes, sequences, services, expenseHeaders, gradeCategories, termsTemplates] =
      await Promise.all([
        prisma.company.findUnique({ where: { id: companyId } }),
        prisma.branch.findMany({ where: { companyId, isActive: true }, orderBy: { isDefault: "desc" } }),
        prisma.membership.findMany({ where: { companyId }, include: { user: { select: { id: true, email: true, fullName: true, username: true, lastLoginAt: true, isActive: true } } }, orderBy: { createdAt: "asc" } }),
        prisma.taxCode.findMany({ where: { companyId, isActive: true }, orderBy: { isDefault: "desc" } }),
        prisma.numberSequence.findMany({ where: { companyId }, orderBy: { docType: "asc" } }),
        prisma.serviceItem.findMany({ where: { companyId, isActive: true }, orderBy: { name: "asc" } }),
        prisma.expenseHeader.findMany({ where: { companyId, isActive: true }, orderBy: { name: "asc" } }),
        prisma.gradeCategory.findMany({ where: { companyId, isActive: true }, orderBy: { name: "asc" } }),
        prisma.termsTemplate.findMany({ where: { companyId }, orderBy: { docType: "asc" } }),
      ]);

    return NextResponse.json({
      company: company ? { ...company, defaultTaxRate: num(company.defaultTaxRate) } : null,
      branches,
      users: memberships.map((m) => ({ membershipId: m.id, role: m.role, ...m.user, isActive: m.isActive && m.user.isActive })),
      taxCodes: taxCodes.map((t) => ({ ...t, rate: num(t.rate) })),
      sequences,
      services: services.map((s) => ({ ...s, defaultRate: num(s.defaultRate) })),
      expenseHeaders,
      gradeCategories,
      termsTemplates,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "settings", action: "create" });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;
  const body = await req.json();
  const entity = String(body.entity || "");

  try {
    if (entity === "branch") {
      const data = z.object({ name: z.string().min(2), code: z.string().min(2).max(10), address: z.string().optional(), phone: z.string().optional() }).parse(body);
      const b = await prisma.branch.create({ data: { companyId: ctx.companyId, name: data.name, code: data.code.toUpperCase(), address: data.address || null, phone: data.phone || null } });
      return NextResponse.json(b, { status: 201 });
    }

    if (entity === "user") {
      if (ctx.role !== Role.ADMIN) {
        return NextResponse.json({ error: "Only ADMIN users can create or invite workspace users" }, { status: 403 });
      }
      const data = z.object({
        fullName: z.string().min(2),
        email: z.string().email(),
        username: z.string().optional(),
        password: z.string().min(8),
        role: z.nativeEnum(Role).default(Role.STAFF),
      }).parse(body);

      const email = data.email.toLowerCase().trim();
      let user = await prisma.user.findUnique({ where: { email } });
      if (!user) {
        const passwordHash = await hashPassword(data.password);
        user = await prisma.user.create({
          data: { email, username: data.username || null, fullName: data.fullName, passwordHash },
        });
      }
      const membership = await prisma.membership.upsert({
        where: { companyId_userId: { companyId: ctx.companyId, userId: user.id } },
        create: { companyId: ctx.companyId, userId: user.id, role: data.role },
        update: { role: data.role, isActive: true },
      });
      await logAudit(ctx.companyId, ctx.userId, "INVITE", "User", user.id, `Assigned ${user.email} as ${data.role}`);
      return NextResponse.json(membership, { status: 201 });
    }

    if (entity === "tax_code") {
      const data = z.object({ name: z.string().min(2), code: z.string().min(2).max(12), rate: z.coerce.number().min(0).max(50) }).parse(body);
      const tc = await prisma.taxCode.create({ data: { companyId: ctx.companyId, name: data.name, code: data.code.toUpperCase(), rate: data.rate } });
      return NextResponse.json(tc, { status: 201 });
    }

    if (entity === "service") {
      const data = z.object({ name: z.string().min(2), category: z.string().default("General"), unit: z.string().default("LOT"), defaultRate: z.coerce.number().min(0).default(0), smsTemplate: z.string().optional() }).parse(body);
      const svc = await prisma.serviceItem.create({ data: { companyId: ctx.companyId, ...data } });
      return NextResponse.json(svc, { status: 201 });
    }

    if (entity === "expense_header") {
      const data = z.object({ name: z.string().min(2) }).parse(body);
      const h = await prisma.expenseHeader.create({ data: { companyId: ctx.companyId, name: data.name.toUpperCase() } });
      return NextResponse.json(h, { status: 201 });
    }

    if (entity === "grade_category") {
      const data = z.object({ name: z.string().min(2) }).parse(body);
      const g = await prisma.gradeCategory.create({ data: { companyId: ctx.companyId, name: data.name } });
      return NextResponse.json(g, { status: 201 });
    }

    if (entity === "terms") {
      const data = z.object({ docType: z.string().min(2), title: z.string().min(2), content: z.string().min(5) }).parse(body);
      const t = await prisma.termsTemplate.create({ data: { companyId: ctx.companyId, ...data } });
      return NextResponse.json(t, { status: 201 });
    }

    return NextResponse.json({ error: "Unsupported entity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  const body = await req.json();
  const entity = String(body.entity || "");

  // Allow any authenticated user to dismiss their own onboarding banner; require settings:edit for everything else
  const auth = entity === "notifications_read" || (entity === "company" && Object.keys(body).length === 2 && "onboardingDismissed" in body)
    ? await requireTenant(req)
    : await requireTenant(req, undefined, { module: "settings", action: "edit" });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;

  try {
    if (entity === "company") {
      const data = z.object({
        name: z.string().min(2).optional(),
        legalName: z.string().optional(),
        trnNumber: z.string().optional(),
        docCode: z.string().optional(),
        country: z.string().optional(),
        currency: z.string().optional(),
        defaultTaxRate: z.coerce.number().min(0).max(50).optional(),
        email: z.string().optional(),
        phone: z.string().optional(),
        mobile: z.string().optional(),
        address: z.string().optional(),
        logoUrl: z.string().optional(),
        onboardingDismissed: z.boolean().optional(),
      }).parse(body);
      const updated = await prisma.company.update({ where: { id: ctx.companyId }, data });
      await logAudit(ctx.companyId, ctx.userId, "UPDATE", "Company", ctx.companyId, "Updated company settings");
      return NextResponse.json(updated);
    }

    if (entity === "branch") {
      const updated = await prisma.branch.updateMany({
        where: { id: String(body.id), companyId: ctx.companyId },
        data: {
          name: body.name ? String(body.name) : undefined,
          code: body.code ? String(body.code).toUpperCase() : undefined,
          address: body.address !== undefined ? String(body.address || "") : undefined,
        },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Branch not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "user_role") {
      if (ctx.role !== Role.ADMIN) return NextResponse.json({ error: "Only ADMIN can modify user roles" }, { status: 403 });
      const roleVal = z.nativeEnum(Role).parse(body.role);
      const updated = await prisma.membership.updateMany({
        where: { id: String(body.id), companyId: ctx.companyId },
        data: { role: roleVal, isActive: body.isActive !== undefined ? Boolean(body.isActive) : undefined },
      });
      if (updated.count === 0) return NextResponse.json({ error: "User membership not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "UPDATE", "Membership", String(body.id), `Changed role to ${roleVal}`);
      return NextResponse.json({ ok: true });
    }

    if (entity === "tax_code") {
      const updated = await prisma.taxCode.updateMany({
        where: { id: String(body.id), companyId: ctx.companyId },
        data: {
          name: body.name ? String(body.name) : undefined,
          code: body.code ? String(body.code).toUpperCase() : undefined,
          rate: body.rate !== undefined ? num(body.rate) : undefined,
        },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Tax code not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "service") {
      const updated = await prisma.serviceItem.updateMany({
        where: { id: String(body.id), companyId: ctx.companyId },
        data: {
          name: body.name ? String(body.name) : undefined,
          category: body.category ? String(body.category) : undefined,
          unit: body.unit ? String(body.unit) : undefined,
          defaultRate: body.defaultRate !== undefined ? num(body.defaultRate) : undefined,
        },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Service not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "expense_header") {
      const updated = await prisma.expenseHeader.updateMany({
        where: { id: String(body.id), companyId: ctx.companyId },
        data: { name: String(body.name).toUpperCase() },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Expense header not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "grade_category") {
      const updated = await prisma.gradeCategory.updateMany({
        where: { id: String(body.id), companyId: ctx.companyId },
        data: { name: String(body.name) },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Category not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "notifications_read") {
      await prisma.notification.updateMany({ where: { companyId: ctx.companyId }, data: { isRead: true } });
      return NextResponse.json({ ok: true });
    }

    if (entity === "sequence") {
      const updated = await prisma.numberSequence.updateMany({
        where: { id: String(body.id), companyId: ctx.companyId },
        data: { prefix: String(body.prefix) },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Sequence not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported patch entity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "settings", action: "delete" });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;
  const url = new URL(req.url);
  const entity = url.searchParams.get("entity") || "";
  const id = url.searchParams.get("id") || "";
  if (!entity || !id) return NextResponse.json({ error: "entity and id are required" }, { status: 400 });

  try {
    if (entity === "branch") {
      const b = await prisma.branch.findFirst({ where: { id, companyId: ctx.companyId } });
      if (!b || b.isDefault) return NextResponse.json({ error: "Default HQ branch cannot be archived" }, { status: 400 });
      await prisma.branch.update({ where: { id: b.id }, data: { isActive: false } });
      return NextResponse.json({ ok: true, mode: "archived" });
    }
    if (entity === "user") {
      const m = await prisma.membership.findFirst({ where: { id, companyId: ctx.companyId } });
      if (!m) return NextResponse.json({ error: "User not found" }, { status: 404 });
      if (m.userId === ctx.userId) return NextResponse.json({ error: "You cannot deactivate your own admin account" }, { status: 400 });
      await prisma.membership.update({ where: { id: m.id }, data: { isActive: false } });
      await logAudit(ctx.companyId, ctx.userId, "ARCHIVE", "Membership", m.id, `Deactivated user membership ${m.id}`);
      return NextResponse.json({ ok: true, mode: "archived" });
    }
    if (entity === "tax_code") {
      const t = await prisma.taxCode.findFirst({ where: { id, companyId: ctx.companyId } });
      if (!t || t.isDefault) return NextResponse.json({ error: "Default tax code cannot be archived" }, { status: 400 });
      await prisma.taxCode.update({ where: { id: t.id }, data: { isActive: false } });
      return NextResponse.json({ ok: true, mode: "archived" });
    }
    if (entity === "service") {
      const updated = await prisma.serviceItem.updateMany({ where: { id, companyId: ctx.companyId }, data: { isActive: false } });
      if (updated.count === 0) return NextResponse.json({ error: "Service not found" }, { status: 404 });
      return NextResponse.json({ ok: true, mode: "archived" });
    }
    if (entity === "expense_header") {
      const updated = await prisma.expenseHeader.updateMany({ where: { id, companyId: ctx.companyId }, data: { isActive: false } });
      if (updated.count === 0) return NextResponse.json({ error: "Header not found" }, { status: 404 });
      return NextResponse.json({ ok: true, mode: "archived" });
    }
    if (entity === "grade_category") {
      const updated = await prisma.gradeCategory.updateMany({ where: { id, companyId: ctx.companyId }, data: { isActive: false } });
      if (updated.count === 0) return NextResponse.json({ error: "Category not found" }, { status: 404 });
      return NextResponse.json({ ok: true, mode: "archived" });
    }
    return NextResponse.json({ error: "Unsupported delete entity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
