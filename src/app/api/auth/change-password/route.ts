import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hashPassword, logAudit, requireTenant, verifyPassword } from "@/lib/auth";
import { handleApiError } from "@/lib/api";

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8, "New password must be at least 8 characters"),
});

export async function POST(req: Request) {
  const auth = await requireTenant(req);
  if ("error" in auth) return auth.error;
  try {
    const data = schema.parse(await req.json());
    const user = await prisma.user.findUnique({ where: { id: auth.ctx.userId } });
    if (!user || !(await verifyPassword(data.currentPassword, user.passwordHash))) {
      return NextResponse.json({ error: "Current password is incorrect" }, { status: 400 });
    }
    const passwordHash = await hashPassword(data.newPassword);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    await logAudit(auth.ctx.companyId, user.id, "PASSWORD_CHANGE", "User", user.id, `${user.fullName} changed password`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
