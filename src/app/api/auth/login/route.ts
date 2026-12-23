import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { createSession, logAudit, setSessionCookie, verifyPassword } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  companySlug: z.string().optional(),
  remember: z.boolean().optional().default(true),
});

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const limited = checkRateLimit(req, "auth_login", 10, 15 * 60 * 1000);
  if (limited) return limited;
  try {
    const data = loginSchema.parse(await req.json());
    const email = data.email.toLowerCase().trim();

    const user = await prisma.user.findUnique({
      where: { email },
      include: {
        memberships: {
          where: { isActive: true, company: { isActive: true } },
          include: { company: true },
        },
      },
    });

    if (!user || !user.isActive) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const valid = await verifyPassword(data.password, user.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    if (user.memberships.length === 0) {
      return NextResponse.json({ error: "No active company workspace assigned to this account" }, { status: 403 });
    }

    const selected = data.companySlug
      ? user.memberships.find((m) => m.company.slug === data.companySlug)
      : user.memberships[0];

    if (!selected) {
      return NextResponse.json({ error: "You do not have access to the selected company workspace" }, { status: 403 });
    }

    await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    const { jwt, expiresAt } = await createSession(user.id, selected.company.id, data.remember);
    await setSessionCookie(jwt, expiresAt);
    await logAudit(selected.company.id, user.id, "LOGIN", "User", user.id, `${user.fullName} signed in`);

    return NextResponse.json({
      ok: true,
      company: {
        id: selected.company.id,
        name: selected.company.name,
        slug: selected.company.slug,
        currency: selected.company.currency,
      },
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: selected.role,
      },
      companies: user.memberships.map((m) => ({
        id: m.company.id,
        name: m.company.name,
        slug: m.company.slug,
        role: m.role,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
