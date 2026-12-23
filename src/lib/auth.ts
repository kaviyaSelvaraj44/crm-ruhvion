import crypto from "crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { Role } from "@prisma/client";
import { prisma } from "./prisma";
import { AppAction, AppModule, canPerform } from "./permissions";
import { verifySameOrigin } from "./security";

export const SESSION_COOKIE_NAME = "ruvian_session";

function getJwtSecret(): Uint8Array {
  const secret = process.env.JWT_SECRET || "ruvian-dev-secret-change-in-production-min-32-chars";
  return new TextEncoder().encode(secret);
}

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export function slugifyCompanyName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "company";
}

export interface SessionPayload {
  sid: string;
  uid: string;
  cid: string;
}

export interface TenantContext {
  userId: string;
  userEmail: string;
  userName: string;
  companyId: string;
  companyName: string;
  companySlug: string;
  currency: string;
  defaultTaxRate: number;
  country: string;
  role: Role;
  sessionId: string;
}

export async function createSession(userId: string, companyId: string, remember = true) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const days = remember ? 30 : 1;
  const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

  const session = await prisma.session.create({
    data: {
      tokenHash,
      userId,
      companyId,
      expiresAt,
    },
  });

  const jwt = await new SignJWT({
    sid: session.id,
    uid: userId,
    cid: companyId,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(expiresAt)
    .sign(getJwtSecret());

  return { jwt, rawToken, expiresAt, session };
}

export async function setSessionCookie(jwt: string, expiresAt: Date) {
  const cookieStore = await cookies();
  const isHttps = (process.env.APP_URL || "").startsWith("https://");
  cookieStore.set(SESSION_COOKIE_NAME, jwt, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && isHttps,
    path: "/",
    expires: expiresAt,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function getTenantContext(expectedSlug?: string): Promise<TenantContext | null> {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!token) return null;

    const { payload } = await jwtVerify(token, getJwtSecret());
    const sid = typeof payload.sid === "string" ? payload.sid : "";
    const uid = typeof payload.uid === "string" ? payload.uid : "";
    const cid = typeof payload.cid === "string" ? payload.cid : "";
    if (!sid || !uid || !cid) return null;

    const session = await prisma.session.findUnique({
      where: { id: sid },
      include: {
        user: true,
        company: true,
      },
    });

    if (!session || session.expiresAt < new Date()) return null;
    if (session.userId !== uid || session.companyId !== cid) return null;
    if (!session.user.isActive || !session.company.isActive) return null;

    const membership = await prisma.membership.findUnique({
      where: {
        companyId_userId: {
          companyId: session.companyId,
          userId: session.userId,
        },
      },
    });

    if (!membership || !membership.isActive) return null;

    if (expectedSlug && session.company.slug !== expectedSlug) {
      return null;
    }

    return {
      userId: session.user.id,
      userEmail: session.user.email,
      userName: session.user.fullName,
      companyId: session.company.id,
      companyName: session.company.name,
      companySlug: session.company.slug,
      currency: session.company.currency,
      defaultTaxRate: Number(session.company.defaultTaxRate),
      country: session.company.country,
      role: membership.role,
      sessionId: session.id,
    };
  } catch {
    return null;
  }
}

export async function requireTenant(
  req: Request,
  allowedRoles?: Role[],
  perm?: { module: AppModule; action: AppAction },
): Promise<{ ctx: TenantContext } | { error: NextResponse }> {
  // Enforce CSRF / same-origin protection on every mutating request
  const csrfErr = verifySameOrigin(req);
  if (csrfErr) return { error: csrfErr };

  const headerSlug = req.headers.get("x-company-slug") || undefined;
  const ctx = await getTenantContext();

  if (!ctx) {
    return {
      error: NextResponse.json({ error: "Authentication required" }, { status: 401 }),
    };
  }

  // Strictly block cross-tenant header tampering
  if (headerSlug && headerSlug !== ctx.companySlug) {
    return {
      error: NextResponse.json(
        { error: "Cross-tenant access denied" },
        { status: 403 },
      ),
    };
  }

  if (allowedRoles && !allowedRoles.includes(ctx.role) && ctx.role !== Role.ADMIN) {
    return {
      error: NextResponse.json(
        { error: "Insufficient role permissions" },
        { status: 403 },
      ),
    };
  }

  if (perm && !canPerform(ctx.role, perm.module, perm.action)) {
    return {
      error: NextResponse.json(
        { error: `Permission denied: your role (${ctx.role}) cannot ${perm.action} in ${perm.module}` },
        { status: 403 },
      ),
    };
  }

  return { ctx };
}

export async function nextDocNumber(companyId: string, docType: string, fallbackPrefix: string): Promise<string> {
  const seq = await prisma.numberSequence.upsert({
    where: { companyId_docType: { companyId, docType } },
    create: { companyId, docType, prefix: fallbackPrefix, nextNo: 2, padding: 4 },
    update: { nextNo: { increment: 1 } },
  });
  const issued = seq.nextNo - 1;
  const padded = String(issued).padStart(seq.padding, "0");
  return `${seq.prefix}${padded}`;
}

export async function logAudit(
  companyId: string,
  userId: string | null,
  action: string,
  entity: string,
  entityId: string | null,
  summary: string,
) {
  await prisma.auditLog.create({
    data: { companyId, userId, action, entity, entityId, summary },
  });
}

export async function seedNewCompanyDefaults(companyId: string, currency: string, taxRate: number, docCode: string) {
  await prisma.branch.create({
    data: {
      companyId,
      name: "Main Branch",
      code: "HQ",
      isDefault: true,
    },
  });

  // Auto-seed default Cash & Petty Cash accounts so ZERO blanket bank redirects ever occur
  await prisma.financialAccount.createMany({
    data: [
      {
        companyId,
        name: "Cash on Hand",
        accountType: "CASH",
        currency,
        openingBalance: 0,
        currentBalance: 0,
        isDefault: true,
        showOnInvoice: false,
      },
      {
        companyId,
        name: "Petty Cash",
        accountType: "PETTY_CASH",
        currency,
        openingBalance: 0,
        currentBalance: 0,
        isDefault: true,
        showOnInvoice: false,
      },
    ],
  });

  await prisma.taxCode.createMany({
    data: [
      { companyId, name: `Standard Tax (${taxRate}%)`, code: "STD", rate: taxRate, isDefault: true },
      { companyId, name: "Zero-Rated (0%)", code: "ZERO", rate: 0 },
      { companyId, name: "Exempt", code: "EXEMPT", rate: 0 },
    ],
  });

  await prisma.expenseHeader.createMany({
    data: [
      { companyId, name: "FUEL" },
      { companyId, name: "UTILITIES" },
      { companyId, name: "SITE CONSUMABLES" },
      { companyId, name: "OFFICE SUPPLIES" },
    ],
  });

  await prisma.gradeCategory.createMany({
    data: [
      { companyId, name: "Property Maintenance" },
      { companyId, name: "Commercial Contracting" },
    ],
  });

  const year = String(new Date().getFullYear()).slice(-2);
  await prisma.numberSequence.createMany({
    data: [
      { companyId, docType: "ENQUIRY", prefix: `INQ-${year}-`, nextNo: 1, padding: 4 },
      { companyId, docType: "ESTIMATION", prefix: `EST/${docCode}/`, nextNo: 1, padding: 4 },
      { companyId, docType: "BOQ", prefix: `BOQ-${year}-`, nextNo: 1, padding: 4 },
      { companyId, docType: "POQ", prefix: `POQ-${year}-`, nextNo: 1, padding: 4 },
      { companyId, docType: "QUOTATION", prefix: `QTN-${year}-`, nextNo: 1, padding: 4 },
      { companyId, docType: "PROJECT", prefix: `PRJ-${year}-`, nextNo: 1, padding: 4 },
      { companyId, docType: "WORK_ORDER", prefix: `IWO-${year}-`, nextNo: 1, padding: 4 },
      { companyId, docType: "INVOICE", prefix: `INV-${year}-`, nextNo: 1, padding: 4 },
      { companyId, docType: "PAYMENT", prefix: `PV-${year}-`, nextNo: 1, padding: 4 },
      { companyId, docType: "PO", prefix: `PO-${year}-`, nextNo: 1, padding: 4 },
      { companyId, docType: "SUB_PO", prefix: `SPO-${year}-`, nextNo: 1, padding: 4 },
      { companyId, docType: "BILL", prefix: `BILL-${year}-`, nextNo: 1, padding: 4 },
      { companyId, docType: "EXPENSE", prefix: `EXP-${year}-`, nextNo: 1, padding: 4 },
      { companyId, docType: "EMPLOYEE", prefix: `EMP-`, nextNo: 1, padding: 3 },
    ],
  });
}
