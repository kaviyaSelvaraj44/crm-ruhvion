import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getTenantContext } from "@/lib/auth";
import { buildPermissionMap, getRoleTier } from "@/lib/permissions";

export async function GET() {
  const ctx = await getTenantContext();
  if (!ctx) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }
  const memberships = await prisma.membership.findMany({
    where: { userId: ctx.userId, isActive: true, company: { isActive: true } },
    include: { company: { select: { id: true, name: true, slug: true, currency: true, country: true } } },
  });
  return NextResponse.json({
    user: { id: ctx.userId, email: ctx.userEmail, fullName: ctx.userName, role: ctx.role, roleTier: getRoleTier(ctx.role) },
    permissions: buildPermissionMap(ctx.role),
    company: {
      id: ctx.companyId,
      name: ctx.companyName,
      slug: ctx.companySlug,
      currency: ctx.currency,
      defaultTaxRate: ctx.defaultTaxRate,
      country: ctx.country,
    },
    companies: memberships.map((m) => ({ ...m.company, role: m.role })),
  });
}
