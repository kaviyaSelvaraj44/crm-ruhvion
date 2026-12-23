import { redirect } from "next/navigation";
import { getTenantContext } from "@/lib/auth";

export default async function AppRootRedirect() {
  const ctx = await getTenantContext();
  if (!ctx) redirect("/signin");
  redirect(`/app/${ctx.companySlug}/dashboard`);
}
