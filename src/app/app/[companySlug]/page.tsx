import { redirect } from "next/navigation";

export default async function CompanyRootRedirect({ params }: { params: Promise<{ companySlug: string }> }) {
  const { companySlug } = await params;
  redirect(`/app/${companySlug}/dashboard`);
}
