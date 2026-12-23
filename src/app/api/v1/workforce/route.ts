import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, nextDocNumber, requireTenant } from "@/lib/auth";
import { handleApiError, num, round2 } from "@/lib/api";

export async function GET(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "workforce", action: "view" });
  if ("error" in auth) return auth.error;
  const { companyId } = auth.ctx;

  try {
    const [employees, attendances, leaveRequests, payrollRuns, vehicles, driverAssignments, projects] = await Promise.all([
      prisma.employee.findMany({ where: { companyId, isActive: true }, orderBy: { empCode: "asc" } }),
      prisma.attendance.findMany({ where: { companyId }, include: { employee: { select: { fullName: true, empCode: true } }, project: { select: { projectCode: true } } }, orderBy: { workDate: "desc" }, take: 100 }),
      prisma.leaveRequest.findMany({ where: { companyId }, include: { employee: { select: { fullName: true, empCode: true, designation: true } } }, orderBy: { createdAt: "desc" } }),
      prisma.payrollRun.findMany({ where: { companyId }, include: { lines: { include: { employee: { select: { fullName: true, empCode: true, designation: true } } } } }, orderBy: [{ year: "desc" }, { month: "desc" }] }),
      prisma.vehicle.findMany({ where: { companyId, isActive: true }, orderBy: { createdAt: "desc" } }),
      prisma.driverAssignment.findMany({ where: { companyId }, include: { vehicle: { select: { plateNo: true, brand: true } }, employee: { select: { fullName: true } } }, orderBy: { dateOut: "desc" } }),
      prisma.project.findMany({ where: { companyId }, select: { id: true, projectCode: true, name: true }, orderBy: { createdAt: "desc" } }),
    ]);

    return NextResponse.json({
      employees: employees.map((e) => ({
        ...e,
        basicSalary: num(e.basicSalary),
        housingAllowance: num(e.housingAllowance),
        transportAllowance: num(e.transportAllowance),
        foodAllowance: num(e.foodAllowance),
        commAllowance: num(e.commAllowance),
        otherAllowance: num(e.otherAllowance),
        hourlyRate: num(e.hourlyRate),
      })),
      attendances: attendances.map((a) => ({ ...a, hoursWorked: num(a.hoursWorked), overtimeHours: num(a.overtimeHours), hourlyRate: num(a.hourlyRate), labourCost: num(a.labourCost) })),
      leaveRequests,
      payrollRuns: payrollRuns.map((pr) => ({
        ...pr,
        totalNet: num(pr.totalNet),
        lines: pr.lines.map((l) => ({ ...l, basicSalary: num(l.basicSalary), allowances: num(l.allowances), overtimePay: num(l.overtimePay), deductions: num(l.deductions), netPay: num(l.netPay) })),
      })),
      vehicles,
      driverAssignments,
      projects,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "workforce", action: "create" });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;
  const body = await req.json();
  const entity = String(body.entity || "");

  try {
    if (entity === "employee") {
      const data = z.object({
        fullName: z.string().min(2),
        emiratesId: z.string().optional(),
        designation: z.string().min(2),
        department: z.string().optional(),
        nationality: z.string().optional(),
        phone: z.string().min(3),
        email: z.string().email().optional().or(z.literal("")),
        basicSalary: z.coerce.number().min(0).default(0),
        housingAllowance: z.coerce.number().min(0).default(0),
        transportAllowance: z.coerce.number().min(0).default(0),
        foodAllowance: z.coerce.number().min(0).default(0),
        commAllowance: z.coerce.number().min(0).default(0),
        otherAllowance: z.coerce.number().min(0).default(0),
        hourlyRate: z.coerce.number().min(0).default(0),
        isSupervisor: z.boolean().optional().default(false),
        visaExpiry: z.string().optional(),
      }).parse(body);

      const empCode = await nextDocNumber(ctx.companyId, "EMPLOYEE", "EMP-");
      const emp = await prisma.employee.create({
        data: {
          companyId: ctx.companyId,
          empCode,
          fullName: data.fullName,
          emiratesId: data.emiratesId || null,
          designation: data.designation,
          department: data.department || null,
          nationality: data.nationality || null,
          phone: data.phone,
          email: data.email || null,
          basicSalary: data.basicSalary,
          housingAllowance: data.housingAllowance,
          transportAllowance: data.transportAllowance,
          foodAllowance: data.foodAllowance,
          commAllowance: data.commAllowance,
          otherAllowance: data.otherAllowance,
          hourlyRate: data.hourlyRate,
          isSupervisor: data.isSupervisor,
          visaExpiry: data.visaExpiry ? new Date(data.visaExpiry) : null,
        },
      });
      await logAudit(ctx.companyId, ctx.userId, "CREATE", "Employee", emp.id, `Added employee ${emp.fullName} (${emp.empCode})`);
      return NextResponse.json(emp, { status: 201 });
    }

    if (entity === "attendance") {
      const data = z.object({
        employeeId: z.string().min(1),
        projectId: z.string().optional().or(z.literal("")),
        workDate: z.string().min(4),
        status: z.enum(["PRESENT", "ABSENT", "LEAVE", "HALF_DAY"]).default("PRESENT"),
        hoursWorked: z.coerce.number().min(0).max(24).default(8),
        overtimeHours: z.coerce.number().min(0).max(16).default(0),
        category: z.string().default("Skilled"),
        hourlyRate: z.coerce.number().min(0).optional(),
        description: z.string().optional(),
      }).parse(body);

      const emp = await prisma.employee.findFirst({ where: { id: data.employeeId, companyId: ctx.companyId } });
      if (!emp) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

      const rate = data.hourlyRate ?? num(emp.hourlyRate);
      const labourCost = data.status === "PRESENT" || data.status === "HALF_DAY"
        ? round2((data.hoursWorked + data.overtimeHours * 1.25) * rate)
        : 0;

      const att = await prisma.attendance.create({
        data: {
          companyId: ctx.companyId,
          employeeId: emp.id,
          projectId: data.projectId || null,
          workDate: new Date(data.workDate),
          status: data.status,
          hoursWorked: data.hoursWorked,
          overtimeHours: data.overtimeHours,
          category: data.category,
          hourlyRate: rate,
          labourCost,
          description: data.description || null,
        },
      });
      return NextResponse.json(att, { status: 201 });
    }

    if (entity === "leave") {
      const data = z.object({
        employeeId: z.string().min(1),
        leaveType: z.enum(["ANNUAL", "SICK", "EMERGENCY", "UNPAID"]).default("ANNUAL"),
        startDate: z.string().min(4),
        endDate: z.string().min(4),
        days: z.coerce.number().int().min(1).default(1),
        reason: z.string().optional(),
      }).parse(body);

      const emp = await prisma.employee.findFirst({ where: { id: data.employeeId, companyId: ctx.companyId } });
      if (!emp) return NextResponse.json({ error: "Employee not found" }, { status: 404 });

      const reqDoc = await prisma.leaveRequest.create({
        data: {
          companyId: ctx.companyId,
          employeeId: emp.id,
          leaveType: data.leaveType,
          startDate: new Date(data.startDate),
          endDate: new Date(data.endDate),
          days: data.days,
          reason: data.reason || null,
        },
      });
      return NextResponse.json(reqDoc, { status: 201 });
    }

    if (entity === "payroll_generate") {
      const approveCheck = await requireTenant(req, undefined, { module: "workforce", action: "approve" });
      if ("error" in approveCheck) return approveCheck.error;

      const data = z.object({
        month: z.coerce.number().int().min(1).max(12),
        year: z.coerce.number().int().min(2020).max(2050),
      }).parse(body);

      const emps = await prisma.employee.findMany({ where: { companyId: ctx.companyId, isActive: true } });
      if (emps.length === 0) return NextResponse.json({ error: "No active employees to generate payroll for" }, { status: 400 });

      const existing = await prisma.payrollRun.findUnique({
        where: { companyId_month_year: { companyId: ctx.companyId, month: data.month, year: data.year } },
      });
      if (existing) return NextResponse.json({ error: `Payroll for ${data.month}/${data.year} already exists` }, { status: 409 });

      const linesData = emps.map((e) => {
        const basic = num(e.basicSalary);
        const allowances =
          num(e.housingAllowance) + num(e.transportAllowance) + num(e.foodAllowance) + num(e.commAllowance) + num(e.otherAllowance);
        return { employeeId: e.id, basicSalary: basic, allowances, overtimePay: 0, deductions: 0, netPay: round2(basic + allowances), status: "PENDING" };
      });
      const totalNet = round2(linesData.reduce((s, l) => s + l.netPay, 0));

      const run = await prisma.payrollRun.create({
        data: { companyId: ctx.companyId, month: data.month, year: data.year, totalNet, status: "DRAFT", lines: { create: linesData } },
        include: { lines: true },
      });
      await logAudit(ctx.companyId, ctx.userId, "GENERATE", "PayrollRun", run.id, `Generated payroll for ${data.month}/${data.year} (${ctx.currency} ${totalNet})`);
      return NextResponse.json(run, { status: 201 });
    }

    if (entity === "vehicle") {
      const data = z.object({
        brand: z.string().min(2),
        model: z.string().optional(),
        plateNo: z.string().min(2),
        currentHandler: z.string().optional(),
        mulkiyaNo: z.string().optional(),
        mulkiyaExpiry: z.string().optional(),
        insurancePolicy: z.string().optional(),
        insuranceExpiry: z.string().optional(),
      }).parse(body);

      const v = await prisma.vehicle.create({
        data: {
          companyId: ctx.companyId,
          brand: data.brand,
          model: data.model || null,
          plateNo: data.plateNo,
          currentHandler: data.currentHandler || null,
          mulkiyaNo: data.mulkiyaNo || null,
          mulkiyaExpiry: data.mulkiyaExpiry ? new Date(data.mulkiyaExpiry) : null,
          insurancePolicy: data.insurancePolicy || null,
          insuranceExpiry: data.insuranceExpiry ? new Date(data.insuranceExpiry) : null,
        },
      });
      return NextResponse.json(v, { status: 201 });
    }

    if (entity === "driver_assignment") {
      const data = z.object({
        vehicleId: z.string().min(1),
        employeeId: z.string().optional().or(z.literal("")),
        externalDriverName: z.string().optional(),
        dateOut: z.string().min(4),
        notes: z.string().optional(),
      }).parse(body);

      const veh = await prisma.vehicle.findFirst({ where: { id: data.vehicleId, companyId: ctx.companyId } });
      if (!veh) return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });

      const da = await prisma.driverAssignment.create({
        data: {
          companyId: ctx.companyId,
          vehicleId: veh.id,
          employeeId: data.employeeId || null,
          externalDriverName: data.externalDriverName || null,
          dateOut: new Date(data.dateOut),
          notes: data.notes || null,
        },
      });
      return NextResponse.json(da, { status: 201 });
    }

    return NextResponse.json({ error: "Unsupported entity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  const body = await req.json();
  const entity = String(body.entity || "");
  const id = String(body.id || "");
  if (!id) return NextResponse.json({ error: "id is required" }, { status: 400 });

  const action = entity === "leave_status" || entity === "payroll_status" ? "approve" : "edit";
  const auth = await requireTenant(req, undefined, { module: "workforce", action });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;

  try {
    if (entity === "employee") {
      const updated = await prisma.employee.updateMany({
        where: { id, companyId: ctx.companyId },
        data: {
          fullName: body.fullName ? String(body.fullName) : undefined,
          designation: body.designation ? String(body.designation) : undefined,
          phone: body.phone ? String(body.phone) : undefined,
          basicSalary: body.basicSalary !== undefined ? num(body.basicSalary) : undefined,
          housingAllowance: body.housingAllowance !== undefined ? num(body.housingAllowance) : undefined,
          hourlyRate: body.hourlyRate !== undefined ? num(body.hourlyRate) : undefined,
          isSupervisor: body.isSupervisor !== undefined ? Boolean(body.isSupervisor) : undefined,
        },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Employee not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "attendance") {
      const existing = await prisma.attendance.findFirst({ where: { id, companyId: ctx.companyId } });
      if (!existing) return NextResponse.json({ error: "Attendance not found" }, { status: 404 });
      const hrs = body.hoursWorked !== undefined ? num(body.hoursWorked) : num(existing.hoursWorked);
      const ot = body.overtimeHours !== undefined ? num(body.overtimeHours) : num(existing.overtimeHours);
      const rate = num(existing.hourlyRate);
      await prisma.attendance.update({
        where: { id: existing.id },
        data: { hoursWorked: hrs, overtimeHours: ot, status: body.status ? String(body.status) : existing.status, labourCost: round2((hrs + ot * 1.25) * rate) },
      });
      return NextResponse.json({ ok: true });
    }

    if (entity === "vehicle") {
      const updated = await prisma.vehicle.updateMany({
        where: { id, companyId: ctx.companyId },
        data: {
          brand: body.brand ? String(body.brand) : undefined,
          model: body.model !== undefined ? String(body.model || "") : undefined,
          plateNo: body.plateNo ? String(body.plateNo) : undefined,
          currentHandler: body.currentHandler !== undefined ? String(body.currentHandler || "") : undefined,
          mulkiyaExpiry: body.mulkiyaExpiry ? new Date(body.mulkiyaExpiry) : undefined,
          insuranceExpiry: body.insuranceExpiry ? new Date(body.insuranceExpiry) : undefined,
        },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "leave_status") {
      const updated = await prisma.leaveRequest.updateMany({
        where: { id, companyId: ctx.companyId },
        data: { status: String(body.status), approvedBy: ctx.userName, approvedAt: new Date() },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Leave request not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "payroll_status") {
      const updated = await prisma.payrollRun.updateMany({
        where: { id, companyId: ctx.companyId },
        data: { status: String(body.status) },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Payroll run not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported patch entity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "workforce", action: "delete" });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;
  const url = new URL(req.url);
  const entity = url.searchParams.get("entity") || "";
  const id = url.searchParams.get("id") || "";
  if (!entity || !id) return NextResponse.json({ error: "entity and id are required" }, { status: 400 });

  try {
    if (entity === "employee") {
      const updated = await prisma.employee.updateMany({ where: { id, companyId: ctx.companyId }, data: { isActive: false } });
      if (updated.count === 0) return NextResponse.json({ error: "Employee not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "ARCHIVE", "Employee", id, `Archived employee ${id}`);
      return NextResponse.json({ ok: true, mode: "archived" });
    }
    if (entity === "attendance") {
      const del = await prisma.attendance.deleteMany({ where: { id, companyId: ctx.companyId } });
      if (del.count === 0) return NextResponse.json({ error: "Attendance not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }
    if (entity === "leave") {
      const del = await prisma.leaveRequest.deleteMany({ where: { id, companyId: ctx.companyId } });
      if (del.count === 0) return NextResponse.json({ error: "Leave request not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }
    if (entity === "payroll") {
      const del = await prisma.payrollRun.deleteMany({ where: { id, companyId: ctx.companyId, status: "DRAFT" } });
      if (del.count === 0) return NextResponse.json({ error: "Only DRAFT payroll runs can be deleted" }, { status: 400 });
      return NextResponse.json({ ok: true });
    }
    if (entity === "vehicle") {
      const updated = await prisma.vehicle.updateMany({ where: { id, companyId: ctx.companyId }, data: { isActive: false } });
      if (updated.count === 0) return NextResponse.json({ error: "Vehicle not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "ARCHIVE", "Vehicle", id, `Archived vehicle ${id}`);
      return NextResponse.json({ ok: true, mode: "archived" });
    }
    return NextResponse.json({ error: "Unsupported delete entity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
