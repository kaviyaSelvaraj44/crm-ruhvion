export type AppModule =
  | "dashboard"
  | "crm"
  | "projects"
  | "finance"
  | "procurement"
  | "workforce"
  | "reports"
  | "settings";

export type AppAction = "view" | "create" | "edit" | "approve" | "delete" | "export";

export type RoleTier = "ADMIN" | "MANAGER" | "STAFF" | "VIEWER";

export function getRoleTier(role: string): RoleTier {
  if (role === "ADMIN") return "ADMIN";
  if (role === "MANAGER") return "MANAGER";
  if (role === "VIEWER") return "VIEWER";
  // STAFF + specialized staff roles (SALES, ENGINEER, ESTIMATOR, PROJECT_MANAGER, ACCOUNTANT)
  return "STAFF";
}

export interface ModulePermissions {
  view: boolean;
  create: boolean;
  edit: boolean;
  approve: boolean;
  delete: boolean;
  export: boolean;
}

const FULL: ModulePermissions = { view: true, create: true, edit: true, approve: true, delete: true, export: true };
const MGR: ModulePermissions = { view: true, create: true, edit: true, approve: true, delete: false, export: true };
const MGR_SETTINGS: ModulePermissions = { view: true, create: true, edit: true, approve: false, delete: false, export: true };
const STAFF_OPS: ModulePermissions = { view: true, create: true, edit: true, approve: false, delete: false, export: true };
const STAFF_READ: ModulePermissions = { view: true, create: false, edit: false, approve: false, delete: false, export: false };
const READ_ONLY: ModulePermissions = { view: true, create: false, edit: false, approve: false, delete: false, export: true };

export function getPermissionsForRole(role: string, module: AppModule): ModulePermissions {
  const tier = getRoleTier(role);
  if (tier === "ADMIN") return FULL;
  if (tier === "MANAGER") {
    return module === "settings" ? MGR_SETTINGS : MGR;
  }
  if (tier === "VIEWER") return READ_ONLY;

  // STAFF tier (granular per-module rules)
  if (module === "dashboard") return READ_ONLY;
  if (module === "reports") return READ_ONLY;
  if (module === "settings") return STAFF_READ;

  return STAFF_OPS;
}

export function canPerform(role: string, module: AppModule, action: AppAction): boolean {
  return getPermissionsForRole(role, module)[action];
}

export function buildPermissionMap(role: string): Record<AppModule, ModulePermissions> {
  const modules: AppModule[] = ["dashboard", "crm", "projects", "finance", "procurement", "workforce", "reports", "settings"];
  return Object.fromEntries(modules.map((m) => [m, getPermissionsForRole(role, m)])) as Record<AppModule, ModulePermissions>;
}
