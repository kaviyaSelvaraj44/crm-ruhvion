"use client";

import React, { createContext, useContext } from "react";
import { AppAction, AppModule, canPerform } from "@/lib/permissions";

const RoleCtx = createContext<string>("VIEWER");

export function RoleProvider({ role, children }: { role: string; children: React.ReactNode }) {
  return <RoleCtx.Provider value={role}>{children}</RoleCtx.Provider>;
}

export function usePermissions() {
  const role = useContext(RoleCtx);
  return {
    role,
    can: (module: AppModule, action: AppAction) => canPerform(role, module, action),
  };
}
