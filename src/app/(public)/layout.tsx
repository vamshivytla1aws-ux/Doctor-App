import { PublicFooter, PublicHeader } from "@/components/public";

export default function SiteLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <><PublicHeader/><main id="main-content">{children}</main><PublicFooter/></>;
}
