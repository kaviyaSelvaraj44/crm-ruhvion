import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RUVIAN CRM — Multi-Company Business Management SaaS",
  description:
    "Unified cloud CRM, sales pipeline, project operations, finance, procurement, inventory, workforce and analytics platform for modern companies.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="font-sans">{children}</body>
    </html>
  );
}
