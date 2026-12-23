"use client";

import { useCallback } from "react";

export function useTenantApi(companySlug: string) {
  const apiFetch = useCallback(
    async (url: string, init?: RequestInit) => {
      const res = await fetch(url, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          "x-company-slug": companySlug,
          ...(init?.headers || {}),
        },
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || `Request failed (${res.status})`);
      }
      return json;
    },
    [companySlug],
  );
  return { apiFetch };
}
