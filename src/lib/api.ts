import { NextResponse } from "next/server";
import { ZodError } from "zod";

export function handleApiError(err: unknown) {
  if (err instanceof ZodError) {
    return NextResponse.json(
      { error: "Validation failed", details: err.flatten().fieldErrors },
      { status: 400 },
    );
  }
  const msg = err instanceof Error ? err.message : "Internal server error";
  // Handle Prisma unique/foreign-key errors cleanly
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: string }).code;
    if (code === "P2002") {
      return NextResponse.json({ error: "A record with this unique value already exists" }, { status: 409 });
    }
    if (code === "P2025") {
      return NextResponse.json({ error: "Record not found" }, { status: 404 });
    }
  }
  console.error("[API ERROR]", msg);
  return NextResponse.json({ error: msg }, { status: 500 });
}

export function num(val: unknown): number {
  const n = Number(val);
  return Number.isFinite(n) ? n : 0;
}

export function round2(val: number): number {
  return Math.round(val * 100) / 100;
}
