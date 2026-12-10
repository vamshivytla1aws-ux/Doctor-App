import Link from "next/link";
import { ArrowUpRight, MapPin } from "lucide-react";
import { Intro } from "@/components/public";
import { masterData } from "@/lib/db";

export const dynamic = "force-dynamic";

export default async function Locations() {
  const records=(await masterData()).filter(x=>x.kind==="district"&&x.active);
  return <div className="wrap inner-page"><Intro eyebrow="Telangana" title="Explore by district.">Browse hospitals and professional opportunities in each Telangana district.</Intro>
    <div className="specialty-grid">{records.map(x=><Link key={x.id} href={"/locations/telangana/"+x.slug} className="specialty-tile"><span className="tile-icon"><MapPin size={20}/></span><span>{x.name}</span><ArrowUpRight className="tile-arrow" size={16}/></Link>)}</div>
  </div>;
}
