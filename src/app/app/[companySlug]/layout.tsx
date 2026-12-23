import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getTenantContext } from "@/lib/auth";
import { WorkspaceShell } from "@/components/app/WorkspaceShell";
import { ShieldAlert } from "lucide-react";

export default async function CompanyWorkspaceLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ companySlug: string }>;
}) {
  const { companySlug } = await params;
  const ctx = await getTenantContext();

  if (!ctx) {
    redirect("/signin");
  }

  // Strict server-side multi-tenant check!
  if (ctx.companySlug !== companySlug) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-lg">
          <ShieldAlert className="mx-auto h-12 w-12 text-rose-500" />
          <h1 className="mt-4 text-xl font-extrabold text-slate-900">Access Denied (403)</h1>
          <p className="mt-2 text-sm text-slate-600">
            Your session belongs to <strong>{ctx.companyName}</strong>. You are not authorized to view workspace <strong>{companySlug}</strong>.
          </p>
          <Link
            href={`/app/${ctx.companySlug}/dashboard`}
            className="mt-5 inline-flex rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"
          >
            Return to {ctx.companyName}
          </Link>
        </div>
      </div>
    );
  }

  const memberships = await prisma.membership.findMany({
    where: { userId: ctx.userId, isActive: true, company: { isActive: true } },
    include: { company: { select: { id: true, name: true, slug: true } } },
  });

  return (
    <WorkspaceShell
      company={{
        id: ctx.companyId,
        name: ctx.companyName,
        slug: ctx.companySlug,
        currency: ctx.currency,
        country: ctx.country,
        defaultTaxRate: ctx.defaultTaxRate,
      }}
      user={{
        id: ctx.userId,
        fullName: ctx.userName,
        email: ctx.userEmail,
        role: ctx.role,
      }}
      companies={memberships.map((m) => ({
        id: m.company.id,
        name: m.company.name,
        slug: m.company.slug,
        role: m.role,
      }))}
    >
      {children}
    </WorkspaceShell>
  );
}
