import type { Metadata } from "next";
import { LogOut } from "lucide-react";
import { Brand } from "@/components/brand";
import AdminNav, { type AdminNavItem } from "@/components/admin-nav";
import { requireViewer } from "@/lib/auth";
import { allows, type Permission } from "@/lib/identity";
import { signOut } from "@/app/login/actions";

export const metadata: Metadata={robots:{index:false,follow:false}};
export const dynamic="force-dynamic";

const items: (AdminNavItem & {permission:Permission})[] = [
  {href:"/admin/dashboard",label:"Overview",icon:"dashboard",permission:"dashboard"},
  {href:"/admin/doctors",label:"Doctor directory",icon:"doctors",permission:"viewDoctors"},
  {href:"/admin/students",label:"Student directory",icon:"doctors",permission:"reviewEnrollments"},
  {href:"/admin/enrollments",label:"Self-enrollments",icon:"history",permission:"reviewEnrollments"},
  {href:"/admin/doctors/import",label:"Import workbook",icon:"imports",permission:"import"},
  {href:"/admin/doctors/import-history",label:"Import history",icon:"history",permission:"import"},
  {href:"/admin/employers",label:"Employers",icon:"hospitals",permission:"manageEmployers"},
  {href:"/admin/hospitals",label:"Hospitals",icon:"hospitals",permission:"catalog"},
  {href:"/admin/jobs",label:"Job listings",icon:"jobs",permission:"catalog"},
  {href:"/admin/master-data",label:"Master data",icon:"catalog",permission:"catalog"},
  {href:"/admin/audit-logs",label:"Audit log",icon:"audit",permission:"audit"},
];

export default async function AdminLayout({children}: {children:React.ReactNode}) {
  const viewer=await requireViewer("dashboard");
  return <div className="admin-shell">
    <aside className="admin-side"><Brand/><AdminNav links={items.filter(x=>allows(viewer,x.permission))}/></aside>
    <div><header className="admin-top"><span>Administration · {viewer.email}</span><form action={signOut}><button className="button outline"><LogOut size={15}/> Sign out</button></form></header>
      <main id="main-content" className="admin-content">{children}</main></div>
  </div>;
}
