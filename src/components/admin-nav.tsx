"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Blocks, BriefcaseMedical, Building2, ClipboardList, Database, Hospital, LayoutDashboard, Upload } from "lucide-react";

const icons = {dashboard:LayoutDashboard,doctors:Database,imports:Upload,history:ClipboardList,hospitals:Building2,jobs:BriefcaseMedical,catalog:Blocks,audit:Hospital};
type IconKey=keyof typeof icons;
export type AdminNavItem={href:string;label:string;icon:IconKey};
export default function AdminNav({links}: {links:AdminNavItem[]}) {
  const current=usePathname();
  const active=links.filter(item=>current===item.href||current.startsWith(item.href+"/")).sort((a,b)=>b.href.length-a.href.length)[0]?.href;
  return <nav className="admin-nav" aria-label="Administration">
    {links.map(item=>{const Icon=icons[item.icon];return <Link key={item.href} href={item.href} aria-current={active===item.href?"page":undefined}><Icon size={17}/>{item.label}</Link>;})}
  </nav>;
}
