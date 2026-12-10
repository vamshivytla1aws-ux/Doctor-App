import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { HospitalCard, Intro } from "@/components/public";
import { hospitalGroup } from "@/lib/directory";

export const dynamic = "force-dynamic";
export default async function Group({params}: {params:Promise<{group:string}>}) {
  const branches = await hospitalGroup((await params).group);
  if (!branches.length) notFound();
  return <div className="wrap inner-page stack"><Link href="/hospitals" className="inline-link"><ArrowLeft size={16}/> All hospitals</Link>
    <Intro title={branches[0].group_name} eyebrow="Hospital group">{branches[0].overview || "Browse the published branches for this hospital group."}</Intro>
    <div className="listing-grid">{branches.map(hospital=><HospitalCard key={hospital.id} hospital={hospital}/>)}</div>
  </div>;
}
