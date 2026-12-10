import Link from "next/link";
import { ArrowLeft, ArrowRight, ArrowUpRight, Building2, ClipboardList, MapPin } from "lucide-react";
import { Brand } from "./brand";
import { brand } from "@/lib/brand";
import type { Hospital, Job } from "@/lib/directory";

const links = [["Jobs","/jobs"],["Hospitals","/hospitals"],["Specializations","/specializations"],["Locations","/locations"]] as const;

export function PublicHeader() {
  return <header className="public-header"><div className="wrap header-inner">
    <Brand/>
    <nav aria-label="Main navigation">{links.map(([label,href]) => <Link key={href} href={href}>{label}</Link>)}</nav>
    <div className="header-actions">
      <Link className="button primary" href="/enroll">Self-enroll</Link>
      <Link className="button outline" href="/employer">Employer Login</Link>
      <Link className="button outline" href="/login">Admin sign-in <ArrowUpRight size={15}/></Link>
    </div>
  </div></header>;
}

export function PublicFooter() {
  return <footer className="public-footer"><div className="wrap footer-inner">
    <div><Brand/><p>{brand.tagline}</p></div>
    <nav aria-label="Footer">{links.map(([label,href]) => <Link key={href} href={href}>{label}</Link>)}</nav>
    <span>Built for medical careers in Telangana</span>
  </div></footer>;
}

export function Intro({ eyebrow, title, children }: {eyebrow?: string; title: string; children: React.ReactNode}) {
  return <header className="inner-intro">{eyebrow && <div className="eyebrow"><span className="eyebrow-dot"/>{eyebrow}</div>}
    <h1>{title}</h1><p>{children}</p></header>;
}

export function Empty({ title, text, href, action }: {title:string;text:string;href?:string;action?:string}) {
  return <div className="empty"><span className="tile-icon"><ClipboardList size={21}/></span><h2>{title}</h2><p>{text}</p>
    {href && action && <Link href={href} className="button outline">{action} <ArrowRight size={16}/></Link>}</div>;
}

export function Pager({ page, pages, href }: {page:number;pages:number;href:(page:number)=>string}) {
  if (pages <= 1) return null;
  return <nav className="pager" aria-label="Pagination">
    {page > 1 ? <Link className="button outline" href={href(page-1)}><ArrowLeft size={15}/> Previous</Link> : <span/>}
    <span>Page {page} of {pages}</span>
    {page < pages ? <Link className="button outline" href={href(page+1)}>Next <ArrowRight size={15}/></Link> : <span/>}
  </nav>;
}

export function JobCard({job}: {job:Job}) {
  return <article className="listing-card"><span className="tag">{job.employment}</span><h2><Link href={"/jobs/"+job.slug}>{job.title}</Link></h2>
    <p>{job.hospital} · {job.specialty}</p><span className="icon-line"><MapPin size={15}/>{job.locality ? job.locality + ", " : ""}{job.city}, {job.district}</span>
    <Link className="inline-link" href={"/jobs/"+job.slug}>View opportunity <ArrowRight size={16}/></Link>
  </article>;
}

export function HospitalCard({hospital}: {hospital:Hospital}) {
  return <article className="listing-card"><span className="tile-icon"><Building2 size={19}/></span><div className="listing-meta"><span className="tag">{hospital.type}</span>{hospital.verified_at && <span className="tag">Verified</span>}</div>
    <h2><Link href={"/hospitals/"+hospital.group_slug+"/"+hospital.slug}>{hospital.name}</Link></h2><p>{hospital.group_name}</p>
    <span className="icon-line"><MapPin size={15}/>{[hospital.locality,hospital.city,hospital.district].filter(Boolean).join(", ")}</span>
    <Link className="inline-link" href={"/hospitals/"+hospital.group_slug+"/"+hospital.slug}>View hospital <ArrowRight size={16}/></Link>
  </article>;
}
