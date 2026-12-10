import Link from "next/link";
import Image from "next/image";
import { ArrowRight, ArrowUpRight, BriefcaseMedical, Building2, ChevronDown, MapPin, Search, Stethoscope } from "lucide-react";
import { slug } from "@/lib/catalog";
import { masterData } from "@/lib/db";
import { SpecialtyIcon } from "@/components/specialty-icons";

const featured = ["General Medicine","Cardiology","Orthopaedics","Paediatrics","Radiology","Dentistry"];

export const dynamic = "force-dynamic";

export default async function Home() {
  const masters = (await masterData()).filter(entry=>entry.active);
  const specialties = masters.filter(entry=>entry.kind==="specialty");
  const districts = masters.filter(entry=>entry.kind==="district");
  const featuredSpecialties = featured.flatMap(name=>specialties.filter(entry=>entry.slug===slug(name)));
  const featuredDistricts = ["Hyderabad","Sangareddy","Hanumakonda","Karimnagar","Nizamabad","Khammam"].flatMap(name=>districts.filter(entry=>entry.slug===slug(name)));
  return <>
    <section className="hero"><div className="wrap hero-inner">
      <div className="hero-copy">
        <div className="eyebrow"><span className="eyebrow-dot"/> MEDICAL CAREERS IN TELANGANA</div>
        <h1>Your next chapter<br className="desktop-break"/> in medicine <em>starts here.</em></h1>
        <p>Find your next medical role, discover hospitals across Telangana, and take the next step in your career.</p>
        <div className="hero-links"><Link href="/jobs" className="button primary">Explore opportunities <ArrowUpRight size={17}/></Link>
          <Link href="/hospitals" className="inline-link">Explore hospitals <ArrowRight size={17}/></Link></div>
      </div>
      <div className="hero-art">
        <Image src="/images/doctor-editorial.webp" alt="Editorial illustration of an Indian doctor in a hospital corridor" width={1200} height={1000} priority sizes="(max-width: 700px) 95vw, 46vw" unoptimized/>
        <span className="photo-label"><MapPin size={15}/> Telangana, India</span>
      </div>
      <form action="/jobs" className="hero-search" aria-label="Search medical opportunities">
        <label><Stethoscope size={22}/><span><strong>Specialization</strong><select name="specialty"><option value="">All specialties</option>{specialties.map(s=><option key={s.id} value={s.slug}>{s.name}</option>)}</select></span><ChevronDown size={14} className="chevron"/></label>
        <label><MapPin size={22}/><span><strong>Location</strong><select name="district"><option value="">All Telangana</option>{districts.map(d=><option key={d.id} value={d.slug}>{d.name}</option>)}</select></span><ChevronDown size={14} className="chevron"/></label>
        <label><BriefcaseMedical size={22}/><span><strong>Employment type</strong><select name="employment"><option value="">All types</option>{["Full-time","Part-time","Contract","Locum","Visiting consultant"].map(s=><option key={s}>{s}</option>)}</select></span><ChevronDown size={14} className="chevron"/></label>
        <button className="button primary" type="submit"><Search size={18}/> Search jobs</button>
      </form>
    </div></section>
    <section className="wrap section specialties">
      <div className="section-head"><div><div className="eyebrow"><span className="eyebrow-dot"/> BY SPECIALIZATION</div>
        <h2>Find your field.</h2><p>Explore opportunities in your area of expertise.</p></div>
        <Link href="/specializations" className="inline-link">All specializations <ArrowRight size={16}/></Link>
      </div>
      <div className="specialty-grid">{featuredSpecialties.map(entry=><Link className="specialty-tile" key={entry.id} href={"/specializations/"+entry.slug}>
        <span className="tile-icon"><SpecialtyIcon name={entry.name}/></span><span>{entry.name}</span><ArrowUpRight className="tile-arrow" size={15}/></Link>)}</div>
    </section>
    <section className="location-section"><div className="wrap location-inner">
      <div><div className="eyebrow"><span className="eyebrow-dot"/> ACROSS TELANGANA</div><h2>Find opportunities closer to home.</h2>
      <p>Explore hospital branches and open roles district by district.</p><Link className="button cream" href="/locations">See all districts <ArrowRight size={17}/></Link></div>
      <div className="location-links">{featuredDistricts.map(entry=><Link key={entry.id} href={"/locations/telangana/"+entry.slug}><MapPin size={18}/>{entry.name}<ArrowUpRight size={16}/></Link>)}</div>
    </div></section>
    <section className="wrap hospital-call"><span className="tile-icon"><Building2 size={24}/></span><div><h2>Explore the hospital directory.</h2><p>Compare hospital branches by location and facility type.</p></div><Link href="/hospitals" className="button outline">Browse hospitals <ArrowRight size={16}/></Link></section>
  </>;
}
