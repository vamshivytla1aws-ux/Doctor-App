import type { Metadata } from "next";
import { brand } from "@/lib/brand";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: brand.name + " | Medical careers in Telangana", template: "%s | " + brand.name },
  description: brand.description,
  icons: { icon: "/mark.svg" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en-IN"><body><a className="skip" href="#main-content">Skip to content</a>{children}</body></html>;
}
