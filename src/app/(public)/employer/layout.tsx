import type { Metadata } from "next";

export const metadata: Metadata = { title:"Medfolio for employers",robots:{index:false,follow:false},referrer:"no-referrer" };

export default function EmployerLayout({children}:{children:React.ReactNode}) {
  return children;
}
