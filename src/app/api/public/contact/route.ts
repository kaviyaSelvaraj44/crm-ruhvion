import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/api";
import { checkRateLimit, verifySameOrigin } from "@/lib/security";

const schema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  companyName: z.string().optional(),
  phone: z.string().optional(),
  message: z.string().min(5),
});

export async function POST(req: Request) {
  const csrf = verifySameOrigin(req);
  if (csrf) return csrf;
  const limited = checkRateLimit(req, "public_contact", 5, 10 * 60 * 1000);
  if (limited) return limited;
  try {
    const body = schema.parse(await req.json());
    const inquiry = await prisma.contactInquiry.create({ data: body });
    return NextResponse.json({ ok: true, id: inquiry.id }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
