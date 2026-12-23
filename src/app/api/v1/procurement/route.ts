import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { logAudit, nextDocNumber, requireTenant } from "@/lib/auth";
import { handleApiError, num, round2 } from "@/lib/api";

export async function GET(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "procurement", action: "view" });
  if ("error" in auth) return auth.error;
  const { companyId } = auth.ctx;

  try {
    const [vendors, items, movements, purchaseOrders, purchaseBills, projects, boqs] = await Promise.all([
      prisma.vendor.findMany({ where: { companyId, isActive: true }, orderBy: { createdAt: "desc" } }),
      prisma.inventoryItem.findMany({ where: { companyId, isActive: true }, orderBy: { name: "asc" } }),
      prisma.stockMovement.findMany({ where: { companyId }, include: { item: { select: { sku: true, name: true, unit: true } }, project: { select: { projectCode: true } } }, orderBy: { movedAt: "desc" }, take: 100 }),
      prisma.purchaseOrder.findMany({ where: { companyId }, include: { vendor: { select: { name: true, vendorType: true } }, project: { select: { projectCode: true } }, lines: true }, orderBy: { createdAt: "desc" } }),
      prisma.purchaseBill.findMany({ where: { companyId }, include: { vendor: { select: { name: true } }, project: { select: { projectCode: true } }, purchaseOrder: { select: { poNo: true } } }, orderBy: { createdAt: "desc" } }),
      prisma.project.findMany({ where: { companyId }, select: { id: true, projectCode: true, name: true }, orderBy: { createdAt: "desc" } }),
      prisma.boq.findMany({ where: { companyId }, select: { id: true, boqNo: true, docType: true, companyName: true, grandTotal: true, status: true }, orderBy: { createdAt: "desc" } }),
    ]);

    return NextResponse.json({
      vendors: vendors.map((v) => ({ ...v, oldBalance: num(v.oldBalance) })),
      items: items.map((i) => ({ ...i, unitCost: num(i.unitCost), stockQty: num(i.stockQty), reorderLevel: num(i.reorderLevel) })),
      movements: movements.map((m) => ({ ...m, qty: num(m.qty), unitCost: num(m.unitCost) })),
      purchaseOrders: purchaseOrders.map((p) => ({ ...p, subtotal: num(p.subtotal), taxAmount: num(p.taxAmount), grandTotal: num(p.grandTotal), taxRate: num(p.taxRate), retentionPercent: num(p.retentionPercent) })),
      purchaseBills: purchaseBills.map((b) => ({ ...b, baseAmount: num(b.baseAmount), taxAmount: num(b.taxAmount), totalAmount: num(b.totalAmount), paidAmount: num(b.paidAmount) })),
      projects,
      boqs: boqs.map((b) => ({ ...b, grandTotal: num(b.grandTotal) })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "procurement", action: "create" });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;
  const body = await req.json();
  const entity = String(body.entity || "");

  try {
    if (entity === "vendor") {
      const data = z.object({
        vendorType: z.enum(["SUPPLIER", "SUBCONTRACTOR"]).default("SUPPLIER"),
        name: z.string().min(2),
        phone: z.string().min(3),
        email: z.string().email().optional().or(z.literal("")),
        trnNumber: z.string().optional(),
        address: z.string().optional(),
        trade: z.string().optional(),
        oldBalance: z.coerce.number().min(0).default(0),
      }).parse(body);

      const vendor = await prisma.vendor.create({
        data: {
          companyId: ctx.companyId,
          vendorType: data.vendorType,
          name: data.name,
          phone: data.phone,
          email: data.email || null,
          trnNumber: data.trnNumber || null,
          address: data.address || null,
          trade: data.trade || null,
          oldBalance: data.oldBalance,
          createdByName: ctx.userName,
        },
      });
      await logAudit(ctx.companyId, ctx.userId, "CREATE", "Vendor", vendor.id, `Added ${vendor.vendorType} ${vendor.name}`);
      return NextResponse.json(vendor, { status: 201 });
    }

    if (entity === "item") {
      const data = z.object({
        sku: z.string().min(1),
        name: z.string().min(2),
        category: z.string().default("Material"),
        unit: z.string().default("PCS"),
        unitCost: z.coerce.number().min(0).default(0),
        stockQty: z.coerce.number().min(0).default(0),
        reorderLevel: z.coerce.number().min(0).default(0),
        warehouse: z.string().default("Main Store"),
      }).parse(body);

      const item = await prisma.inventoryItem.create({
        data: { companyId: ctx.companyId, ...data },
      });
      if (data.stockQty > 0) {
        await prisma.stockMovement.create({
          data: {
            companyId: ctx.companyId,
            itemId: item.id,
            movementType: "GRN",
            qty: data.stockQty,
            unitCost: data.unitCost,
            referenceNo: "OPENING",
            notes: "Initial stock",
          },
        });
      }
      return NextResponse.json(item, { status: 201 });
    }

    if (entity === "stock_movement") {
      const data = z.object({
        itemId: z.string().min(1),
        projectId: z.string().optional().or(z.literal("")),
        movementType: z.enum(["GRN", "ISSUE_TO_PROJECT", "RETURN", "ADJUSTMENT"]),
        qty: z.coerce.number().min(0.01),
        unitCost: z.coerce.number().min(0).optional(),
        referenceNo: z.string().optional(),
        notes: z.string().optional(),
      }).parse(body);

      const item = await prisma.inventoryItem.findFirst({ where: { id: data.itemId, companyId: ctx.companyId } });
      if (!item) return NextResponse.json({ error: "Inventory item not found" }, { status: 404 });

      const isOut = data.movementType === "ISSUE_TO_PROJECT";
      const result = await prisma.$transaction(async (tx) => {
        const mv = await tx.stockMovement.create({
          data: {
            companyId: ctx.companyId,
            itemId: item.id,
            projectId: data.projectId || null,
            movementType: data.movementType,
            qty: data.qty,
            unitCost: data.unitCost ?? num(item.unitCost),
            referenceNo: data.referenceNo || null,
            notes: data.notes || null,
          },
        });
        await tx.inventoryItem.update({
          where: { id: item.id },
          data: { stockQty: isOut ? { decrement: data.qty } : { increment: data.qty } },
        });
        return mv;
      });
      await logAudit(ctx.companyId, ctx.userId, "STOCK_MOVE", "InventoryItem", item.id, `${data.movementType} ${data.qty} ${item.unit} of ${item.sku}`);
      return NextResponse.json(result, { status: 201 });
    }

    if (entity === "purchase_order") {
      const data = z.object({
        poType: z.enum(["MATERIAL", "SUBCONTRACT"]).default("MATERIAL"),
        vendorId: z.string().min(1),
        projectId: z.string().optional().or(z.literal("")),
        subtotal: z.coerce.number().min(0.01),
        retentionPercent: z.coerce.number().min(0).max(50).default(0),
        description: z.string().optional(),
        notes: z.string().optional(),
      }).parse(body);

      const vendor = await prisma.vendor.findFirst({ where: { id: data.vendorId, companyId: ctx.companyId } });
      if (!vendor) return NextResponse.json({ error: "Vendor not found" }, { status: 404 });

      const taxRate = ctx.defaultTaxRate;
      const taxAmount = round2((data.subtotal * taxRate) / 100);
      const grandTotal = round2(data.subtotal + taxAmount);
      const poNo = await nextDocNumber(
        ctx.companyId,
        data.poType === "SUBCONTRACT" ? "SUB_PO" : "PO",
        data.poType === "SUBCONTRACT" ? "SPO-" : "PO-",
      );

      const po = await prisma.purchaseOrder.create({
        data: {
          companyId: ctx.companyId,
          poNo,
          poType: data.poType,
          vendorId: vendor.id,
          projectId: data.projectId || null,
          subtotal: data.subtotal,
          taxRate,
          taxAmount,
          grandTotal,
          retentionPercent: data.retentionPercent,
          status: "APPROVED",
          notes: data.notes || null,
          lines: { create: [{ description: data.description || `${data.poType} Order`, unit: "LOT", qty: 1, unitPrice: data.subtotal, totalAmount: data.subtotal }] },
        },
      });
      await logAudit(ctx.companyId, ctx.userId, "CREATE", "PurchaseOrder", po.id, `Created ${po.poNo} (${ctx.currency} ${grandTotal})`);
      return NextResponse.json(po, { status: 201 });
    }

    if (entity === "purchase_bill") {
      const data = z.object({
        vendorId: z.string().min(1),
        projectId: z.string().optional().or(z.literal("")),
        purchaseOrderId: z.string().optional().or(z.literal("")),
        sourceType: z.enum(["PROJECT", "JOBCARD", "OVERHEAD"]).default("PROJECT"),
        vendorBillNo: z.string().optional(),
        baseAmount: z.coerce.number().min(0.01),
        hasVat: z.boolean().optional().default(true),
        particulars: z.string().optional(),
      }).parse(body);

      const vendor = await prisma.vendor.findFirst({ where: { id: data.vendorId, companyId: ctx.companyId } });
      if (!vendor) return NextResponse.json({ error: "Vendor not found" }, { status: 404 });

      const taxAmount = data.hasVat ? round2((data.baseAmount * ctx.defaultTaxRate) / 100) : 0;
      const totalAmount = round2(data.baseAmount + taxAmount);
      const billNo = await nextDocNumber(ctx.companyId, "BILL", "BILL-");

      const bill = await prisma.purchaseBill.create({
        data: {
          companyId: ctx.companyId,
          billNo,
          vendorBillNo: data.vendorBillNo || null,
          sourceType: data.sourceType,
          vendorId: vendor.id,
          projectId: data.projectId || null,
          purchaseOrderId: data.purchaseOrderId || null,
          baseAmount: data.baseAmount,
          taxAmount,
          totalAmount,
          particulars: data.particulars || null,
        },
      });
      await logAudit(ctx.companyId, ctx.userId, "CREATE", "PurchaseBill", bill.id, `Recorded bill ${bill.billNo} (${ctx.currency} ${totalAmount})`);
      return NextResponse.json(bill, { status: 201 });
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

  const action = entity === "bill_void" || (entity === "po_status" && body.status === "APPROVED") ? "approve" : "edit";
  const auth = await requireTenant(req, undefined, { module: "procurement", action });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;

  try {
    if (entity === "vendor") {
      const updated = await prisma.vendor.updateMany({
        where: { id, companyId: ctx.companyId },
        data: {
          name: body.name ? String(body.name) : undefined,
          vendorType: body.vendorType === "SUBCONTRACTOR" ? "SUBCONTRACTOR" : body.vendorType === "SUPPLIER" ? "SUPPLIER" : undefined,
          phone: body.phone ? String(body.phone) : undefined,
          trade: body.trade !== undefined ? String(body.trade || "") : undefined,
          trnNumber: body.trnNumber !== undefined ? String(body.trnNumber || "") : undefined,
          oldBalance: body.oldBalance !== undefined ? num(body.oldBalance) : undefined,
        },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "UPDATE", "Vendor", id, `Updated vendor ${body.name || id}`);
      return NextResponse.json({ ok: true });
    }

    if (entity === "item") {
      const updated = await prisma.inventoryItem.updateMany({
        where: { id, companyId: ctx.companyId },
        data: {
          name: body.name ? String(body.name) : undefined,
          category: body.category ? String(body.category) : undefined,
          unit: body.unit ? String(body.unit) : undefined,
          unitCost: body.unitCost !== undefined ? num(body.unitCost) : undefined,
          reorderLevel: body.reorderLevel !== undefined ? num(body.reorderLevel) : undefined,
          warehouse: body.warehouse ? String(body.warehouse) : undefined,
        },
      });
      if (updated.count === 0) return NextResponse.json({ error: "Item not found" }, { status: 404 });
      return NextResponse.json({ ok: true });
    }

    if (entity === "po_status" || entity === "purchase_order") {
      const existing = await prisma.purchaseOrder.findFirst({ where: { id, companyId: ctx.companyId } });
      if (!existing) return NextResponse.json({ error: "PO not found" }, { status: 404 });
      const subtotal = body.subtotal !== undefined ? num(body.subtotal) : num(existing.subtotal);
      const taxRate = num(existing.taxRate);
      const taxAmount = round2((subtotal * taxRate) / 100);
      await prisma.purchaseOrder.update({
        where: { id: existing.id },
        data: {
          status: body.status ? String(body.status) : existing.status,
          subtotal,
          taxAmount,
          grandTotal: round2(subtotal + taxAmount),
          retentionPercent: body.retentionPercent !== undefined ? num(body.retentionPercent) : existing.retentionPercent,
          notes: body.notes !== undefined ? String(body.notes) : existing.notes,
        },
      });
      return NextResponse.json({ ok: true });
    }

    if (entity === "purchase_bill") {
      const existing = await prisma.purchaseBill.findFirst({ where: { id, companyId: ctx.companyId } });
      if (!existing) return NextResponse.json({ error: "Bill not found" }, { status: 404 });
      const base = body.baseAmount !== undefined ? num(body.baseAmount) : num(existing.baseAmount);
      const tax = existing.taxAmount && num(existing.taxAmount) > 0 ? round2((base * ctx.defaultTaxRate) / 100) : 0;
      await prisma.purchaseBill.update({
        where: { id: existing.id },
        data: {
          vendorBillNo: body.vendorBillNo !== undefined ? String(body.vendorBillNo || "") : existing.vendorBillNo,
          particulars: body.particulars !== undefined ? String(body.particulars || "") : existing.particulars,
          baseAmount: base,
          taxAmount: tax,
          totalAmount: round2(base + tax),
        },
      });
      return NextResponse.json({ ok: true });
    }

    if (entity === "bill_void") {
      const updated = await prisma.purchaseBill.updateMany({ where: { id, companyId: ctx.companyId }, data: { status: "VOID" } });
      if (updated.count === 0) return NextResponse.json({ error: "Bill not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "VOID", "PurchaseBill", id, `Voided purchase bill ${id}`);
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: "Unsupported patch entity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  const auth = await requireTenant(req, undefined, { module: "procurement", action: "delete" });
  if ("error" in auth) return auth.error;
  const { ctx } = auth;
  const url = new URL(req.url);
  const entity = url.searchParams.get("entity") || "";
  const id = url.searchParams.get("id") || "";
  if (!entity || !id) return NextResponse.json({ error: "entity and id are required" }, { status: 400 });

  try {
    if (entity === "vendor") {
      const updated = await prisma.vendor.updateMany({ where: { id, companyId: ctx.companyId }, data: { isActive: false } });
      if (updated.count === 0) return NextResponse.json({ error: "Vendor not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "ARCHIVE", "Vendor", id, `Archived vendor ${id}`);
      return NextResponse.json({ ok: true, mode: "archived" });
    }
    if (entity === "item") {
      const updated = await prisma.inventoryItem.updateMany({ where: { id, companyId: ctx.companyId }, data: { isActive: false } });
      if (updated.count === 0) return NextResponse.json({ error: "Item not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "ARCHIVE", "InventoryItem", id, `Archived item ${id}`);
      return NextResponse.json({ ok: true, mode: "archived" });
    }
    if (entity === "stock_movement") {
      const mv = await prisma.stockMovement.findFirst({ where: { id, companyId: ctx.companyId } });
      if (!mv) return NextResponse.json({ error: "Movement not found" }, { status: 404 });
      const wasOut = mv.movementType === "ISSUE_TO_PROJECT";
      await prisma.$transaction(async (tx) => {
        await tx.stockMovement.delete({ where: { id: mv.id } });
        await tx.inventoryItem.updateMany({
          where: { id: mv.itemId, companyId: ctx.companyId },
          data: { stockQty: wasOut ? { increment: num(mv.qty) } : { decrement: num(mv.qty) } },
        });
      });
      await logAudit(ctx.companyId, ctx.userId, "DELETE", "StockMovement", id, `Deleted movement ${id} & rolled back stock`);
      return NextResponse.json({ ok: true });
    }
    if (entity === "purchase_order") {
      const del = await prisma.purchaseOrder.deleteMany({ where: { id, companyId: ctx.companyId } });
      if (del.count === 0) return NextResponse.json({ error: "PO not found" }, { status: 404 });
      await logAudit(ctx.companyId, ctx.userId, "DELETE", "PurchaseOrder", id, `Deleted PO ${id}`);
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Unsupported delete entity" }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
