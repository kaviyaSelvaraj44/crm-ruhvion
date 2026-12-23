import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function seedCompanyDefaultsIfMissing(
  companyId: string,
  currency: string,
  taxRate: number,
  docCode: string,
) {
  const existingBranch = await prisma.branch.findFirst({ where: { companyId } });
  if (!existingBranch) {
    await prisma.branch.create({
      data: { companyId, name: "Main Branch", code: "HQ", isDefault: true },
    });
  }

  const existingTax = await prisma.taxCode.findFirst({ where: { companyId } });
  if (!existingTax) {
    await prisma.taxCode.createMany({
      data: [
        { companyId, name: `Standard VAT (${taxRate}%)`, code: "STD", rate: taxRate, isDefault: true },
        { companyId, name: "Zero-Rated (0%)", code: "ZERO", rate: 0 },
        { companyId, name: "Exempt", code: "EXEMPT", rate: 0 },
      ],
    });
  }

  const year = String(new Date().getFullYear()).slice(-2);
  const seqs = [
    ["ENQUIRY", `INQ-${year}-`, 10],
    ["ESTIMATION", `EST/${docCode}/`, 10],
    ["BOQ", `BOQ-${year}-`, 5],
    ["POQ", `POQ-${year}-`, 5],
    ["QUOTATION", `QTN-${year}-`, 10],
    ["PROJECT", `PRJ-${year}-`, 10],
    ["WORK_ORDER", `IWO-${year}-`, 5],
    ["INVOICE", `INV-${year}-`, 10],
    ["PAYMENT", `PV-${year}-`, 10],
    ["PO", `PO-${year}-`, 10],
    ["SUB_PO", `SPO-${year}-`, 5],
    ["BILL", `BILL-${year}-`, 10],
    ["EXPENSE", `EXP-${year}-`, 10],
    ["EMPLOYEE", "EMP-", 10],
  ] as const;

  for (const [docType, prefix, nextNo] of seqs) {
    await prisma.numberSequence.upsert({
      where: { companyId_docType: { companyId, docType } },
      create: { companyId, docType, prefix, nextNo, padding: 4 },
      update: {},
    });
  }
}

async function main() {
  console.log("Seeding RUVIAN CRM multi-tenant database...");

  // -------------------------------------------------------------------------
  // TENANT 1: STAR FAB TECHNICAL SERVICES LLC (UAE / AED / 5% VAT)
  // -------------------------------------------------------------------------
  const starFab = await prisma.company.upsert({
    where: { slug: "star-fab" },
    create: {
      name: "Star Fab Technical Services LLC",
      slug: "star-fab",
      legalName: "Star Fab Technical Services L.L.C.",
      trnNumber: "100458923100003",
      docCode: "IEC",
      country: "UAE",
      currency: "AED",
      defaultTaxRate: 5.0,
      email: "team@starfabtech.com",
      phone: "+971 43 249 359",
      mobile: "+971 509 107 076",
      address: "Po Box: 237662, Office No: 1606, Saheel - 2, Al Nahda 1, Dubai, UAE",
      planTier: "ENTERPRISE",
    },
    update: {},
  });

  await seedCompanyDefaultsIfMissing(starFab.id, "AED", 5.0, "IEC");

  const sfPass = await bcrypt.hash("StarFab@2026!", 10);
  const sfAdmin = await prisma.user.upsert({
    where: { email: "admin@starfabtech.com" },
    create: { email: "admin@starfabtech.com", username: "admin", fullName: "Star Fab Admin", passwordHash: sfPass, phone: "+971 509 107 076" },
    update: {},
  });
  const priya = await prisma.user.upsert({
    where: { email: "priya@starfabtech.com" },
    create: { email: "priya@starfabtech.com", username: "priyastarfab", fullName: "PRIYA SREELETHA", passwordHash: sfPass },
    update: {},
  });
  const shafi = await prisma.user.upsert({
    where: { email: "shafi@starfabtech.com" },
    create: { email: "shafi@starfabtech.com", username: "shafistarfab", fullName: "SHAFI NECHIKKAT", passwordHash: sfPass },
    update: {},
  });
  const sree = await prisma.user.upsert({
    where: { email: "sreelakshmi@starfabtech.com" },
    create: { email: "sreelakshmi@starfabtech.com", username: "sreestarfabtech", fullName: "SREELAKSHMI", passwordHash: sfPass },
    update: {},
  });

  for (const [u, role] of [
    [sfAdmin, Role.ADMIN],
    [priya, Role.SALES],
    [shafi, Role.MANAGER],
    [sree, Role.ENGINEER],
  ] as const) {
    await prisma.membership.upsert({
      where: { companyId_userId: { companyId: starFab.id, userId: u.id } },
      create: { companyId: starFab.id, userId: u.id, role },
      update: {},
    });
  }

  // Only seed transactional sample rows once
  const existingSfClients = await prisma.client.count({ where: { companyId: starFab.id } });
  if (existingSfClients === 0) {
    const gcMaint = await prisma.gradeCategory.create({ data: { companyId: starFab.id, name: "Property Maintenance" } });
    const gcComm = await prisma.gradeCategory.create({ data: { companyId: starFab.id, name: "Commercial Fit-Out" } });

    const expFuel = await prisma.expenseHeader.create({ data: { companyId: starFab.id, name: "FUEL" } });
    const expSite = await prisma.expenseHeader.create({ data: { companyId: starFab.id, name: "SITE CONSUMABLES" } });
    await prisma.expenseHeader.create({ data: { companyId: starFab.id, name: "UTILITIES" } });

    await prisma.termsTemplate.createMany({
      data: [
        { companyId: starFab.id, docType: "QUOTATION", title: "Standard Commercial Terms", content: "50% advance upon PO confirmation, 40% upon delivery/progress, 10% on handover. Validity: 30 days.", isDefault: true },
        { companyId: starFab.id, docType: "WORK_ORDER", title: "Internal Work Order T&C", content: "All site HSE guidelines must be followed strictly. Supervisor sign-off required upon completion.", isDefault: true },
      ],
    });

    await prisma.serviceItem.createMany({
      data: [
        { companyId: starFab.id, name: "Structural Steel Fabrication & Erection", category: "Steel Works", unit: "TON", defaultRate: 8500 },
        { companyId: starFab.id, name: "SS Handrail & Balustrade Supply/Install", category: "Metal Works", unit: "LM", defaultRate: 620 },
        { companyId: starFab.id, name: "HVAC Duct Fabrication & Cladding", category: "MEP", unit: "SQM", defaultRate: 145 },
        { companyId: starFab.id, name: "Warehouse Mezzanine Floor Structure", category: "Steel Works", unit: "SQM", defaultRate: 980 },
        { companyId: starFab.id, name: "Preventive Maintenance AMC Visit", category: "Maintenance", unit: "VISIT", defaultRate: 1200 },
        { companyId: starFab.id, name: "Aluminium Louvers & Pergola Works", category: "Fabrication", unit: "SQM", defaultRate: 540 },
      ],
    });

    // Accounts (Default Cash + Petty Cash + 1 Bank)
    const cashAcc = await prisma.financialAccount.create({
      data: { companyId: starFab.id, name: "Cash on Hand", accountType: "CASH", currency: "AED", openingBalance: 15000, currentBalance: 21500, isDefault: true },
    });
    await prisma.financialAccount.create({
      data: { companyId: starFab.id, name: "Petty Cash", accountType: "PETTY_CASH", currency: "AED", openingBalance: 5000, currentBalance: 4050, isDefault: true },
    });
    const bankAcc = await prisma.financialAccount.create({
      data: { companyId: starFab.id, name: "Emirates NBD — Corporate", accountType: "BANK", bankName: "Emirates NBD", accountNumber: "1015849201101", iban: "AE070260001015849201101", currency: "AED", openingBalance: 185000, currentBalance: 247500, criticalLimit: 25000, showOnInvoice: true },
    });

    await prisma.accountTransaction.createMany({
      data: [
        { companyId: starFab.id, accountId: bankAcc.id, txType: "OPENING_BALANCE", amount: 185000, direction: "IN", description: "Opening corporate balance" },
        { companyId: starFab.id, accountId: cashAcc.id, txType: "OPENING_BALANCE", amount: 15000, direction: "IN", description: "Opening cash balance" },
        { companyId: starFab.id, accountId: bankAcc.id, txType: "DEPOSIT", amount: 62500, direction: "IN", referenceNo: "PV-26-0001", description: "Mobilization advance — Universal Trading" },
      ],
    });

    // Clients
    const c1 = await prisma.client.create({
      data: { companyId: starFab.id, name: "Universal Trading & Contracting LLC", trnNumber: "100239841200003", phone: "+971 4 388 1245", email: "procurement@universal-uae.com", location: "Al Quoz, Dubai", address: "Plot 44, Al Quoz Industrial 3", gradeCategoryId: gcComm.id, creditLimit: 250000, creditDays: 45, oldBalance: 18500, createdByName: "PRIYA SREELETHA" },
    });
    const c2 = await prisma.client.create({
      data: { companyId: starFab.id, name: "Al Nahda Facilities Management", trnNumber: "100994128300003", phone: "+971 4 263 9981", email: "ops@alnahdafm.ae", location: "Al Nahda 1, Dubai", address: "Saheel Tower, Floor 4", gradeCategoryId: gcMaint.id, creditLimit: 120000, creditDays: 30, oldBalance: 0, createdByName: "SHAFI NECHIKKAT" },
    });
    const c3 = await prisma.client.create({
      data: { companyId: starFab.id, name: "Gulf Horizon Logistics FZCO", trnNumber: "100772341500003", phone: "+971 4 881 4400", email: "projects@gulfhorizon.ae", location: "JAFZA, Dubai", address: "Gate 7, Warehouse B12", gradeCategoryId: gcComm.id, creditLimit: 400000, creditDays: 60, oldBalance: 32000, createdByName: "PRIYA SREELETHA" },
    });

    // Employees (including Supervisor HAMZA NADAMMAL)
    const e1 = await prisma.employee.create({
      data: { companyId: starFab.id, empCode: "EMP-001", fullName: "ABHIJITH", emiratesId: "784-1994-1234567-1", designation: "SITE ENGINEER", department: "Projects", nationality: "India", gender: "Male", phone: "+971 50 112 3344", email: "abhijith@starfabtech.com", basicSalary: 5000, housingAllowance: 1500, transportAllowance: 500, hourlyRate: 35, contractStartDate: new Date("2024-03-01"), visaExpiry: new Date("2027-01-15") },
    });
    const e2 = await prisma.employee.create({
      data: { companyId: starFab.id, empCode: "EMP-002", fullName: "AMJAD ISMAYIL", emiratesId: "784-1992-7654321-2", designation: "MECHANICAL ENGINEER", department: "Engineering", nationality: "India", gender: "Male", phone: "+971 50 223 4455", email: "amjad@starfabtech.com", basicSalary: 6500, housingAllowance: 2000, transportAllowance: 600, hourlyRate: 45, contractStartDate: new Date("2023-08-10"), visaExpiry: new Date("2027-02-10") },
    });
    const e3 = await prisma.employee.create({
      data: { companyId: starFab.id, empCode: "EMP-003", fullName: "HAMZA NADAMMAL", emiratesId: "784-1988-9988776-3", designation: "SITE SUPERVISOR", department: "Operations", nationality: "India", gender: "Male", phone: "+971 52 319 2275", basicSalary: 4500, housingAllowance: 1200, transportAllowance: 500, hourlyRate: 30, isSupervisor: true, contractStartDate: new Date("2022-05-01"), visaExpiry: new Date("2027-05-20") },
    });
    await prisma.employee.createMany({
      data: [
        { companyId: starFab.id, empCode: "EMP-004", fullName: "PRIYA SREELETHA", designation: "SALES EXECUTIVE", department: "Sales", nationality: "India", gender: "Female", phone: "+971 55 445 6677", email: "priya@starfabtech.com", basicSalary: 5500, housingAllowance: 1500, transportAllowance: 500, hourlyRate: 38 },
        { companyId: starFab.id, empCode: "EMP-005", fullName: "SHAFI NECHIKKAT", designation: "OPERATIONS MANAGER", department: "Management", nationality: "India", gender: "Male", phone: "+971 55 889 9900", email: "shafi@starfabtech.com", basicSalary: 12000, housingAllowance: 3500, transportAllowance: 1000, hourlyRate: 80 },
      ],
    });

    // Enquiries
    const enq1 = await prisma.enquiry.create({
      data: { companyId: starFab.id, inquiryNo: "INQ-26-0818", enquiryDate: new Date("2026-12-10"), clientType: "EXISTING_CLIENT", clientId: c1.id, companyName: c1.name, pocName: "SATHEESH KUMAR", pocMobile: "+971 50 124 5678", pocEmail: "satheesh@universal-uae.com", location: "Al Quoz, Dubai", scopeOfWorks: "Fabrication and installation of SS 316 handrails, access platform & canopy structure.", leadSource: "Referral", loggedByName: "PRIYA SREELETHA", status: "CONVERTED" },
    });
    const enq2 = await prisma.enquiry.create({
      data: { companyId: starFab.id, inquiryNo: "INQ-26-0819", enquiryDate: new Date("2026-12-18"), clientType: "EXISTING_CLIENT", clientId: c3.id, companyName: c3.name, pocName: "RASHID AL MANSOORI", pocMobile: "+971 52 990 1122", location: "JAFZA, Dubai", scopeOfWorks: "Mezzanine steel floor 420 SQM with chequered plate decking & staircase.", leadSource: "Website", loggedByName: "PRIYA SREELETHA", status: "QUOTED" },
    });
    const enq3 = await prisma.enquiry.create({
      data: { companyId: starFab.id, inquiryNo: "INQ-26-0820", enquiryDate: new Date("2026-12-21"), clientType: "NEW_LEAD", companyName: "Crescent Cold Storage LLC", pocName: "VIKRAM NAIR", pocMobile: "+971 56 334 7788", location: "DIP 2, Dubai", scopeOfWorks: "Insulated dock shelter steel framing and crash bollards (12 bays).", leadSource: "Direct Call", loggedByName: "PRIYA SREELETHA", status: "INSPECTION_SCHEDULED", inspectionDate: new Date("2026-12-24") },
    });
    await prisma.enquiry.create({
      data: { companyId: starFab.id, inquiryNo: "INQ-26-0821", enquiryDate: new Date("2026-12-22"), clientType: "EXISTING_CLIENT", clientId: c2.id, companyName: c2.name, pocName: "MONA HASSAN", pocMobile: "+971 54 771 2233", location: "Al Nahda 1, Dubai", scopeOfWorks: "Annual Preventive Maintenance Contract for rooftop steel louvers & skylight seals.", leadSource: "Repeat Client", loggedByName: "SHAFI NECHIKKAT", status: "RECEIVED" },
    });

    // Site Inspections
    await prisma.siteInspection.createMany({
      data: [
        { companyId: starFab.id, enquiryId: enq1.id, inspectorName: "AMJAD ISMAYIL", scheduledAt: new Date("2026-12-11T09:00:00Z"), actualDate: new Date("2026-12-11"), findings: "Measured 68 LM handrail run and 2 canopy bays. Anchor bolting into existing RCC slab confirmed.", status: "VERIFIED", verifiedBy: "SHAFI NECHIKKAT", verifiedAt: new Date("2026-12-12") },
        { companyId: starFab.id, enquiryId: enq2.id, inspectorName: "ABHIJITH", scheduledAt: new Date("2026-12-19T10:30:00Z"), actualDate: new Date("2026-12-19"), findings: "Slab load test docs received. Clear height 6.4m supports 3.2m mezzanine level.", status: "REPORT_CREATED" },
        { companyId: starFab.id, enquiryId: enq3.id, inspectorName: "AMJAD ISMAYIL", scheduledAt: new Date("2026-12-24T09:00:00Z"), notes: "Carry laser measurer & PPE.", status: "SCHEDULED" },
      ],
    });

    // Estimations
    const est1 = await prisma.estimation.create({
      data: {
        companyId: starFab.id, estNo: "EST/IEC/202612/0029", enquiryId: enq1.id, companyName: c1.name, version: 1,
        purchaseTotal: 52000, labourTotal: 18500, overheadTotal: 6500, miscTotal: 3000, grandTotal: 80000,
        status: "APPROVED", approvedBy: "SHAFI NECHIKKAT", approvedAt: new Date("2026-12-13"),
        lines: {
          create: [
            { head: "PURCHASE", description: "SS 316 Pipes & Fittings", unit: "LOT", qty: 1, unitCost: 34000, totalCost: 34000 },
            { head: "PURCHASE", description: "Structural Hollow Sections & Paint", unit: "LOT", qty: 1, unitCost: 18000, totalCost: 18000 },
            { head: "LABOUR", description: "Workshop Fabrication & Site Erection", unit: "LOT", qty: 1, unitCost: 18500, totalCost: 18500 },
            { head: "OVERHEAD", description: "Transport & Equipment Hire", unit: "LOT", qty: 1, unitCost: 6500, totalCost: 6500 },
            { head: "MISC", description: "Safety & Third-Party Testing", unit: "LOT", qty: 1, unitCost: 3000, totalCost: 3000 },
          ],
        },
      },
    });
    const est2 = await prisma.estimation.create({
      data: { companyId: starFab.id, estNo: "EST/IEC/202612/0030", enquiryId: enq2.id, companyName: c3.name, version: 1, purchaseTotal: 215000, labourTotal: 68000, overheadTotal: 22000, miscTotal: 10000, grandTotal: 315000, status: "SUBMITTED" },
    });

    // Quotations
    const q1 = await prisma.quotation.create({
      data: {
        companyId: starFab.id, quoteNo: "QTN-12-26-1952", revision: 1, enquiryId: enq1.id, estimationId: est1.id, clientId: c1.id, companyName: c1.name,
        quoteDate: new Date("2026-12-14"), subtotal: 120000, taxRate: 5, taxAmount: 6000, grandTotal: 126000,
        approvalStatus: "APPROVED", clientStage: "CONFIRMED", clientPoNumber: "PO-UNI-2026-441", sentAt: new Date("2026-12-14"), confirmedAt: new Date("2026-12-16"),
        scopeIncludes: "Supply, fabrication, surface coating, transport and site erection of SS handrails and canopy.",
        scopeExcludes: "Civil excavation, municipality approvals, electrical lighting.",
        paymentTerms: "50% Advance on PO, 40% on delivery, 10% on handover.",
        lines: {
          create: [
            { description: "SS 316 Handrail & Balustrade", unit: "LM", qty: 68, unitPrice: 650, totalAmount: 44200 },
            { description: "Canopy Structural Steel & Cladding", unit: "LOT", qty: 1, unitPrice: 75800, totalAmount: 75800 },
          ],
        },
      },
    });
    await prisma.quotation.create({
      data: {
        companyId: starFab.id, quoteNo: "QTN-12-26-1953", revision: 1, enquiryId: enq2.id, estimationId: est2.id, clientId: c3.id, companyName: c3.name,
        quoteDate: new Date("2026-12-20"), subtotal: 410000, taxRate: 5, taxAmount: 20500, grandTotal: 430500,
        approvalStatus: "PENDING", clientStage: "SENT", sentAt: new Date("2026-12-20"),
        scopeIncludes: "420 SQM steel mezzanine structure, chequered plates, staircase & safety railings.",
      },
    });

    // Projects (unified with Jobcard/AMC types)
    const p1 = await prisma.project.create({
      data: {
        companyId: starFab.id, projectCode: "PRJ-26-0101", name: "Universal Al Quoz SS Handrail & Canopy", jobType: "PROJECT",
        clientId: c1.id, quotationId: q1.id, clientName: c1.name, siteLocation: "Al Quoz Industrial 3, Dubai",
        startDate: new Date("2026-12-17"), dueDate: new Date("2027-01-30"), quotedValue: 126000, boqBudget: 80000, progressPct: 55, status: "IN_PROGRESS",
      },
    });
    const p2 = await prisma.project.create({
      data: {
        companyId: starFab.id, projectCode: "PRJ-26-0102", name: "Al Nahda Roof Louver Repair Ticket", jobType: "JOBCARD",
        clientId: c2.id, clientName: c2.name, siteLocation: "Al Nahda 1, Dubai",
        startDate: new Date("2026-12-20"), dueDate: new Date("2026-12-26"), quotedValue: 18500, boqBudget: 11000, progressPct: 30, status: "OPEN",
      },
    });

    // BOQ & POQ (keeping distinct docType until confirmed!)
    await prisma.boq.create({
      data: {
        companyId: starFab.id, boqNo: "BOQ-26-0001", docType: "BOQ", enquiryId: enq1.id, estimationId: est1.id, quotationId: q1.id, projectId: p1.id,
        companyName: c1.name, purchaseAmt: 52000, labourAmt: 18500, otherAmt: 9500, grandTotal: 80000, status: "LOCKED",
        remarks: "Locked baseline budget copied from QTN-12-26-1952.",
        lines: {
          create: [
            { service: "SS 316 Pipes & Fittings", head: "MATERIAL", unit: "LOT", qty: 1, unitPrice: 34000, totalAmount: 34000, poNumber: "PO-26-0001" },
            { service: "Canopy Steel Sections", head: "MATERIAL", unit: "LOT", qty: 1, unitPrice: 18000, totalAmount: 18000 },
            { service: "Site Erection Labour", head: "LABOUR", unit: "LOT", qty: 1, unitPrice: 18500, totalAmount: 18500 },
          ],
        },
      },
    });
    await prisma.boq.create({
      data: {
        companyId: starFab.id, boqNo: "POQ-26-0001", docType: "POQ", enquiryId: enq2.id, estimationId: est2.id,
        companyName: c3.name, purchaseAmt: 215000, labourAmt: 68000, otherAmt: 32000, grandTotal: 315000, status: "DRAFT",
        remarks: "Draft POQ sheet preserved separately pending BOQ/POQ business rule confirmation.",
      },
    });

    // Schedule, Work Order, Drawings, Tasks, Assignments
    await prisma.projectScheduleItem.createMany({
      data: [
        { projectId: p1.id, phase: "Phase 1 — Engineering", activityCode: "ACT-01", activityName: "Shop Drawings & Material Submittal", durationDays: 5, startDate: new Date("2026-12-17"), finishDate: new Date("2026-12-22"), isInvoiceMilestone: true, status: "DONE" },
        { projectId: p1.id, phase: "Phase 2 — Fabrication", activityCode: "ACT-02", activityName: "Workshop Cutting, Welding & Finishing", durationDays: 14, startDate: new Date("2026-12-23"), finishDate: new Date("2027-01-06"), isInvoiceMilestone: true, status: "IN_PROGRESS" },
        { projectId: p1.id, phase: "Phase 3 — Installation", activityCode: "ACT-03", activityName: "Site Erection & Handover Snagging", durationDays: 10, startDate: new Date("2027-01-07"), finishDate: new Date("2027-01-17"), isInvoiceMilestone: true, status: "PENDING" },
      ],
    });

    await prisma.workOrder.create({
      data: { companyId: starFab.id, iwoNo: "IWO-26-0001", projectId: p1.id, assignedTo: "HAMZA NADAMMAL", clientPoNumber: "PO-UNI-2026-441", poDate: new Date("2026-12-16"), commenceDate: new Date("2026-12-17"), completionDate: new Date("2027-01-30"), siteLocation: "Al Quoz Industrial 3", paymentTerm: "50% Adv / 40% Del / 10% Handover", scopeOfWorks: "SS handrail & canopy fabrication/installation.", status: "IN_PROGRESS" },
    });

    await prisma.drawing.createMany({
      data: [
        { companyId: starFab.id, enquiryId: enq1.id, projectId: p1.id, label: "GA Layout — Canopy Rev 2", url: "https://example.com/drawings/canopy-ga-rev2.pdf", version: "v2", addedBy: "SREELAKSHMI" },
        { companyId: starFab.id, enquiryId: enq1.id, projectId: p1.id, label: "SS Handrail Detail Sheet", url: "https://example.com/drawings/handrail-detail.pdf", version: "v1", addedBy: "AMJAD ISMAYIL" },
      ],
    });

    await prisma.task.createMany({
      data: [
        { companyId: starFab.id, projectId: p1.id, title: "Confirm SS 316 elbow delivery schedule", assignedTo: "ABHIJITH", priority: "HIGH", status: "IN_PROGRESS", dueDate: new Date("2026-12-24") },
        { companyId: starFab.id, projectId: p1.id, title: "Upload shop drawing approval signed copy", assignedTo: "SREELAKSHMI", priority: "MEDIUM", status: "TODO", dueDate: new Date("2026-12-25") },
        { companyId: starFab.id, projectId: p2.id, title: "Schedule technician crew for Al Nahda roof", assignedTo: "HAMZA NADAMMAL", priority: "HIGH", status: "TODO", dueDate: new Date("2026-12-23") },
      ],
    });

    await prisma.projectAssignment.createMany({
      data: [
        { companyId: starFab.id, projectId: p1.id, employeeId: e1.id, roleOnJob: "Site Engineer" },
        { companyId: starFab.id, projectId: p1.id, employeeId: e3.id, roleOnJob: "Site Supervisor" },
      ],
    });

    // Activities & Follow-ups
    await prisma.activity.createMany({
      data: [
        { companyId: starFab.id, enquiryId: enq2.id, clientId: c3.id, kind: "FOLLOW_UP", title: "Follow up on Mezzanine Quotation QTN-12-26-1953", dueDate: new Date("2026-12-23"), assignedTo: "PRIYA SREELETHA", status: "OPEN" },
        { companyId: starFab.id, clientId: c1.id, kind: "REMINDER", title: "Collect balance of opening invoice", dueDate: new Date("2026-12-26"), assignedTo: "SHAFI NECHIKKAT", status: "OPEN" },
        { companyId: starFab.id, clientId: c2.id, kind: "AMC", title: "AMC renewal proposal reminder", dueDate: new Date("2027-01-05"), assignedTo: "PRIYA SREELETHA", status: "OPEN" },
      ],
    });

    // Vendors & Subcontractors
    const v1 = await prisma.vendor.create({
      data: { companyId: starFab.id, vendorType: "SUPPLIER", name: "Emirates Steel & Alloys LLC", phone: "+971 4 334 5566", email: "sales@emiratesalloys.ae", trnNumber: "100334455600003", address: "Sharjah Industrial Area 13", trade: "Steel & SS Supply", createdByName: "SHAFI NECHIKKAT" },
    });
    const sub1 = await prisma.vendor.create({
      data: { companyId: starFab.id, vendorType: "SUBCONTRACTOR", name: "Prime Powder Coating Services", phone: "+971 6 544 1122", email: "jobs@primecoat.ae", trnNumber: "100665544300003", address: "Al Sajaa, Sharjah", trade: "Surface Coating", createdByName: "SHAFI NECHIKKAT" },
    });

    // Inventory & Stock Movements
    const inv1 = await prisma.inventoryItem.create({
      data: { companyId: starFab.id, sku: "SS316-50MM", name: "SS 316 Pipe 50mm x 6m", category: "Steel", unit: "LEN", unitCost: 420, stockQty: 45, reorderLevel: 15, warehouse: "Main Store" },
    });
    const inv2 = await prisma.inventoryItem.create({
      data: { companyId: starFab.id, sku: "ANC-M12", name: "Hilti Anchor Bolt M12", category: "Fasteners", unit: "PCS", unitCost: 14, stockQty: 120, reorderLevel: 200, warehouse: "Main Store" },
    });
    await prisma.stockMovement.createMany({
      data: [
        { companyId: starFab.id, itemId: inv1.id, movementType: "GRN", qty: 65, unitCost: 420, referenceNo: "GRN-26-001", notes: "Received from Emirates Steel" },
        { companyId: starFab.id, itemId: inv1.id, projectId: p1.id, movementType: "ISSUE_TO_PROJECT", qty: 20, unitCost: 420, referenceNo: "MIS-26-001", notes: "Issued to Universal Al Quoz" },
      ],
    });

    // POs & Bills
    const po1 = await prisma.purchaseOrder.create({
      data: {
        companyId: starFab.id, poNo: "PO-26-0001", poType: "MATERIAL", vendorId: v1.id, projectId: p1.id,
        subtotal: 32000, taxRate: 5, taxAmount: 1600, grandTotal: 33600, status: "ISSUED",
        lines: { create: [{ description: "SS 316 Pipes, Baseplates & Flanges", unit: "LOT", qty: 1, unitPrice: 32000, totalAmount: 32000 }] },
      },
    });
    await prisma.purchaseOrder.create({
      data: {
        companyId: starFab.id, poNo: "SPO-26-0001", poType: "SUBCONTRACT", vendorId: sub1.id, projectId: p1.id,
        subtotal: 9500, taxRate: 5, taxAmount: 475, grandTotal: 9975, retentionPercent: 5, status: "APPROVED",
        lines: { create: [{ description: "Sandblasting & RAL 7016 Powder Coating", unit: "LOT", qty: 1, unitPrice: 9500, totalAmount: 9500 }] },
      },
    });

    await prisma.purchaseBill.create({
      data: {
        companyId: starFab.id, billNo: "BILL-26-0001", vendorBillNo: "ESA-9910", sourceType: "PROJECT", vendorId: v1.id, projectId: p1.id, purchaseOrderId: po1.id,
        baseAmount: 32000, taxAmount: 1600, totalAmount: 33600, paidAmount: 15000, particulars: "First batch SS 316 material delivery", status: "PARTIAL",
      },
    });

    // Invoices, Payments, Cheques, Expenses
    const invDoc = await prisma.invoice.create({
      data: {
        companyId: starFab.id, invoiceNo: "INV-26-0001", invoiceType: "ADVANCE", clientId: c1.id, projectId: p1.id, lpoNumber: "PO-UNI-2026-441",
        invoiceDate: new Date("2026-12-17"), dueDate: new Date("2027-01-31"), subtotal: 60000, taxRate: 5, taxAmount: 3000, grandTotal: 63000, paidAmount: 63000, status: "PAID",
        lines: { create: [{ description: "50% Mobilization Advance — QTN-12-26-1952", unit: "LOT", qty: 1, unitPrice: 60000, totalAmount: 60000 }] },
      },
    });
    await prisma.invoice.create({
      data: {
        companyId: starFab.id, invoiceNo: "INV-26-0002", invoiceType: "MILESTONE", clientId: c1.id, projectId: p1.id, lpoNumber: "PO-UNI-2026-441",
        invoiceDate: new Date("2026-12-21"), dueDate: new Date("2027-01-05"), subtotal: 35000, taxRate: 5, taxAmount: 1750, grandTotal: 36750, paidAmount: 0, status: "POSTED",
        lines: { create: [{ description: "Milestone 2 — Fabrication Progress Billing", unit: "LOT", qty: 1, unitPrice: 35000, totalAmount: 35000 }] },
      },
    });

    await prisma.payment.create({
      data: { companyId: starFab.id, voucherNo: "PV-26-0001", paymentType: "RECEIPT", method: "BANK", clientId: c1.id, invoiceId: invDoc.id, accountId: bankAcc.id, amount: 63000, reference: "ENBD-TXN-88412", remarks: "50% advance received" },
    });

    await prisma.cheque.createMany({
      data: [
        { companyId: starFab.id, direction: "RECEIVED", purpose: "CREDIT_SETTLEMENT", clientId: c1.id, partyName: c1.name, chequeNo: "CHQ-402911", bankName: "ADCB", chequeDate: new Date("2027-01-10"), amount: 36750, status: "PENDING" },
        { companyId: starFab.id, direction: "ISSUED", purpose: "VENDOR_PAYMENT", partyName: v1.name, chequeNo: "CHQ-009142", bankName: "Emirates NBD", chequeDate: new Date("2027-01-15"), amount: 18600, status: "PENDING" },
      ],
    });

    await prisma.expense.createMany({
      data: [
        { companyId: starFab.id, expenseNo: "EXP-26-0001", expenseHeaderId: expFuel.id, projectId: p1.id, accountId: cashAcc.id, paidTo: "ENOC Station", baseAmount: 420, hasVat: true, taxAmount: 21, totalAmount: 441, particulars: "Site pickup diesel", createdByName: "HAMZA NADAMMAL" },
        { companyId: starFab.id, expenseNo: "EXP-26-0002", expenseHeaderId: expSite.id, projectId: p1.id, accountId: cashAcc.id, paidTo: "Ace Hardware", baseAmount: 950, hasVat: true, taxAmount: 47.5, totalAmount: 997.5, particulars: "Grinding discs & welding rods", createdByName: "ABHIJITH" },
      ],
    });

    // Attendance, Leave, Payroll, Fleet
    await prisma.attendance.createMany({
      data: [
        { companyId: starFab.id, employeeId: e1.id, projectId: p1.id, workDate: new Date("2026-12-22"), status: "PRESENT", hoursWorked: 9, overtimeHours: 1, category: "Engineer", hourlyRate: 35, labourCost: 315, description: "Site fit-up inspection" },
        { companyId: starFab.id, employeeId: e3.id, projectId: p1.id, workDate: new Date("2026-12-22"), status: "PRESENT", hoursWorked: 8, overtimeHours: 0, category: "Supervisor", hourlyRate: 30, labourCost: 240, description: "Crew supervision" },
      ],
    });

    await prisma.leaveRequest.create({
      data: { companyId: starFab.id, employeeId: e2.id, leaveType: "ANNUAL", startDate: new Date("2027-01-05"), endDate: new Date("2027-01-12"), days: 8, reason: "Family visit", status: "PENDING" },
    });

    const pr = await prisma.payrollRun.create({
      data: { companyId: starFab.id, month: 12, year: 2026, totalNet: 40700, status: "DRAFT" },
    });
    await prisma.payrollLine.createMany({
      data: [
        { payrollRunId: pr.id, employeeId: e1.id, basicSalary: 5000, allowances: 2000, netPay: 7000 },
        { payrollRunId: pr.id, employeeId: e2.id, basicSalary: 6500, allowances: 2600, netPay: 9100 },
        { payrollRunId: pr.id, employeeId: e3.id, basicSalary: 4500, allowances: 1700, netPay: 6200 },
      ],
    });

    const veh = await prisma.vehicle.create({
      data: { companyId: starFab.id, brand: "Mitsubishi", model: "Canter 3T", plateNo: "DXB-M-48219", currentHandler: "HAMZA NADAMMAL", mulkiyaNo: "MK-88342", mulkiyaExpiry: new Date("2027-01-20"), insurancePolicy: "AXA-99210", insuranceExpiry: new Date("2027-03-10") },
    });
    await prisma.driverAssignment.create({
      data: { companyId: starFab.id, vehicleId: veh.id, employeeId: e3.id, dateOut: new Date("2026-12-17"), notes: "Assigned for Al Quoz material delivery" },
    });

    await prisma.notification.createMany({
      data: [
        { companyId: starFab.id, title: "Quotation awaiting approval", message: "QTN-12-26-1953 (AED 430,500) is pending internal approval.", category: "APPROVAL", linkUrl: "/app/star-fab/crm" },
        { companyId: starFab.id, title: "Low stock alert", message: "Hilti Anchor Bolt M12 is below reorder level (120 / 200).", category: "INVENTORY", linkUrl: "/app/star-fab/procurement" },
        { companyId: starFab.id, title: "Vehicle Mulkiya expiring", message: "Mitsubishi Canter DXB-M-48219 expires on 2027-01-20.", category: "HR", linkUrl: "/app/star-fab/workforce" },
      ],
    });

    await prisma.auditLog.createMany({
      data: [
        { companyId: starFab.id, userId: sfAdmin.id, action: "SEED", entity: "Company", entityId: starFab.id, summary: "Onboarded Star Fab Technical Services LLC as Tenant #1" },
        { companyId: starFab.id, userId: shafi.id, action: "APPROVE", entity: "Quotation", entityId: q1.id, summary: "Approved QTN-12-26-1952 (AED 126,000.00)" },
        { companyId: starFab.id, userId: priya.id, action: "CREATE", entity: "Project", entityId: p1.id, summary: "Converted approved quote to PRJ-26-0101" },
      ],
    });
  }

  // -------------------------------------------------------------------------
  // TENANT 2: APEX BUILD CONTRACTING LLC (KSA / SAR / 15% VAT) — ISOLATION TEST
  // -------------------------------------------------------------------------
  const apex = await prisma.company.upsert({
    where: { slug: "apex-build" },
    create: {
      name: "Apex Build Contracting LLC",
      slug: "apex-build",
      legalName: "Apex Build General Contracting Co.",
      trnNumber: "310998877600003",
      docCode: "APX",
      country: "Saudi Arabia",
      currency: "SAR",
      defaultTaxRate: 15.0,
      email: "admin@apexbuild.example",
      phone: "+966 11 450 2299",
      address: "King Fahd Road, Olaya, Riyadh, KSA",
      planTier: "GROWTH",
    },
    update: {},
  });

  await seedCompanyDefaultsIfMissing(apex.id, "SAR", 15.0, "APX");

  const apPass = await bcrypt.hash("ApexBuild@2026!", 10);
  const apAdmin = await prisma.user.upsert({
    where: { email: "admin@apexbuild.example" },
    create: { email: "admin@apexbuild.example", username: "apexadmin", fullName: "Apex Build Admin", passwordHash: apPass },
    update: {},
  });

  await prisma.membership.upsert({
    where: { companyId_userId: { companyId: apex.id, userId: apAdmin.id } },
    create: { companyId: apex.id, userId: apAdmin.id, role: Role.ADMIN },
    update: {},
  });

  // Also link Star Fab Admin as secondary member? NO — keep them strictly isolated to test 403 cross-tenant!
  const existingApexClients = await prisma.client.count({ where: { companyId: apex.id } });
  if (existingApexClients === 0) {
    await prisma.financialAccount.createMany({
      data: [
        { companyId: apex.id, name: "Cash on Hand", accountType: "CASH", currency: "SAR", openingBalance: 10000, currentBalance: 10000, isDefault: true },
        { companyId: apex.id, name: "Petty Cash", accountType: "PETTY_CASH", currency: "SAR", openingBalance: 4000, currentBalance: 4000, isDefault: true },
        { companyId: apex.id, name: "Al Rajhi Bank — Business", accountType: "BANK", bankName: "Al Rajhi Bank", accountNumber: "442000112299", currency: "SAR", openingBalance: 92000, currentBalance: 92000, showOnInvoice: true },
      ],
    });
    const apClient = await prisma.client.create({
      data: { companyId: apex.id, name: "Riyadh Metro Retail Group", trnNumber: "310445566700003", phone: "+966 11 900 3311", email: "pm@rmrg.example", location: "Riyadh", creditLimit: 500000, creditDays: 30 },
    });
    await prisma.enquiry.create({
      data: { companyId: apex.id, inquiryNo: "INQ-26-0001", clientType: "EXISTING_CLIENT", clientId: apClient.id, companyName: apClient.name, pocName: "FAHAD AL OTAIBI", pocMobile: "+966 50 777 8899", location: "Riyadh", scopeOfWorks: "Mall atrium glass balustrade & steel signage frame.", status: "ESTIMATED" },
    });
    await prisma.project.create({
      data: { companyId: apex.id, projectCode: "PRJ-26-0001", name: "Riyadh Metro Retail Kiosk Fit-Out", jobType: "PROJECT", clientId: apClient.id, clientName: apClient.name, siteLocation: "Olaya Station, Riyadh", quotedValue: 287500, boqBudget: 195000, progressPct: 40, status: "IN_PROGRESS" },
    });
    await prisma.invoice.create({
      data: { companyId: apex.id, invoiceNo: "INV-26-0001", invoiceType: "STANDARD", clientId: apClient.id, subtotal: 100000, taxRate: 15, taxAmount: 15000, grandTotal: 115000, paidAmount: 50000, status: "PARTIAL" },
    });
    await prisma.employee.create({
      data: { companyId: apex.id, empCode: "EMP-001", fullName: "OMAR AL SHARIF", designation: "PROJECT ENGINEER", department: "Projects", phone: "+966 55 123 4567", basicSalary: 9000, housingAllowance: 2500, transportAllowance: 800, hourlyRate: 55 },
    });
    await prisma.auditLog.create({
      data: { companyId: apex.id, userId: apAdmin.id, action: "SEED", entity: "Company", entityId: apex.id, summary: "Onboarded Apex Build Contracting LLC (Tenant #2)" },
    });
  }

  console.log("Seed completed successfully!");
  console.log("Tenant 1: star-fab  | admin@starfabtech.com / StarFab@2026!");
  console.log("Tenant 2: apex-build | admin@apexbuild.example / ApexBuild@2026!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
