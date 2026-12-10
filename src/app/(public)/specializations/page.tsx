import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Intro } from "@/components/public";
import { SpecialtyIcon } from "@/components/specialty-icons";
import { masterData } from "@/lib/db";

export const dynamic="force-dynamic";

export default async function Specializations() {
  const records=(await masterData()).filter(x=>x.kind==="specialty"&&x.active);
  return <div className="wrap inner-page"><Intro eyebrow="Medical specializations" title="Find your field.">Explore job opportunities in your area of practice.</Intro>
    <div className="specialty-grid">{records.map(x=><Link key={x.id} href={"/specializations/"+x.slug} className="specialty-tile"><span className="tile-icon"><SpecialtyIcon name={x.name}/></span><span>{x.name}</span><ArrowUpRight className="tile-arrow" size={16}/></Link>)}</div>
  </div>;
}
