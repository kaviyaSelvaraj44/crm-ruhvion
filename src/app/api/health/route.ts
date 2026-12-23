import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", db: "connected", timestamp: new Date().toISOString() });
  } catch (err) {
    return NextResponse.json(
      { status: "error", db: "disconnected", message: err instanceof Error ? err.message : "DB error" },
      { status: 503 },
    );
  }
}
