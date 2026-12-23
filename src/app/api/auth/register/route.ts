import { NextResponse } from "next/server";
import { z } from "zod";
import { Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  createSession,
  hashPassword,
  logAudit,
  seedNewCompanyDefaults,
  setSessionCookie,
  slugifyCompanyName,
} from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";

const registerSchema = z.object({
  companyName: z.string().min(2, "Company name is required"),
  country: z.string().default("UAE"),
  currency: z.string().default("AED"),
  defaultTaxRate: z.coerce.number().min(0).max(50).default(5),
  trnNumber: z.string().optional(),
  fullName: z.string().min(2, "Admin name is required"),
  email: z.string().email("Valid email required"),
  phone: z.string().optional(),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const limited = checkRateLimit(req, "auth_register", 5, 15 * 60 * 1000);
  if (limited) return limited;
  try {
    const data = registerSchema.parse(await req.json());
    const email = data.email.toLowerCase().trim();

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please sign in." },
        { status: 409 },
      );
    }

    let baseSlug = slugifyCompanyName(data.companyName);
    let slug = baseSlug;
    let counter = 2;
    while (await prisma.company.findUnique({ where: { slug } })) {
      slug = `${baseSlug}-${counter++}`;
    }

    const docCode = baseSlug.replace(/-/g, "").slice(0, 3).toUpperCase() || "RUV";
    const passwordHash = await hashPassword(data.password);

    const { company, user } = await prisma.$transaction(async (tx) => {
      const createdCompany = await tx.company.create({
        data: {
          name: data.companyName.trim(),
          slug,
          country: data.country,
          currency: data.currency.toUpperCase(),
          defaultTaxRate: data.defaultTaxRate,
          trnNumber: data.trnNumber?.trim() || null,
          docCode,
          email,
          phone: data.phone?.trim() || null,
        },
      });

      const createdUser = await tx.user.create({
        data: {
          email,
          fullName: data.fullName.trim(),
          phone: data.phone?.trim() || null,
          passwordHash,
          lastLoginAt: new Date(),
        },
      });

      await tx.membership.create({
        data: {
          companyId: createdCompany.id,
          userId: createdUser.id,
          role: Role.ADMIN,
        },
      });

      return { company: createdCompany, user: createdUser };
    });

    await seedNewCompanyDefaults(company.id, company.currency, Number(company.defaultTaxRate), docCode);
    await logAudit(company.id, user.id, "REGISTER", "Company", company.id, `Registered company ${company.name} (${company.slug})`);

    const { jwt, expiresAt } = await createSession(user.id, company.id, true);
    await setSessionCookie(jwt, expiresAt);

    return NextResponse.json(
      {
        ok: true,
        company: { id: company.id, name: company.name, slug: company.slug, currency: company.currency },
        user: { id: user.id, fullName: user.fullName, email: user.email, role: Role.ADMIN },
      },
      { status: 201 },
    );
  } catch (err) {
    return handleApiError(err);
  }
}
