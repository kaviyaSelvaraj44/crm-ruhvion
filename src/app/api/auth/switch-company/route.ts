import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession, getTenantContext, setSessionCookie } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { verifySameOrigin } from "@/lib/security";

const schema = z.object({ companySlug: z.string().min(1) });

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  try {
    const ctx = await getTenantContext();
    if (!ctx) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

    const { companySlug } = schema.parse(await req.json());
    const membership = await prisma.membership.findFirst({
      where: {
        userId: ctx.userId,
        isActive: true,
        company: { slug: companySlug, isActive: true },
      },
      include: { company: true },
    });

    if (!membership) {
      return NextResponse.json({ error: "Access denied to requested company" }, { status: 403 });
    }

    await prisma.session.deleteMany({ where: { id: ctx.sessionId } }).catch(() => {});
    const { jwt, expiresAt } = await createSession(ctx.userId, membership.company.id, true);
    await setSessionCookie(jwt, expiresAt);

    return NextResponse.json({
      ok: true,
      company: {
        id: membership.company.id,
        name: membership.company.name,
        slug: membership.company.slug,
        currency: membership.company.currency,
      },
      role: membership.role,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
