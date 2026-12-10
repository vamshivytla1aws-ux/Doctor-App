import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Empty, HospitalCard, Intro } from "@/components/public";
import { masterData } from "@/lib/db";
import { listHospitals } from "@/lib/directory";

export const dynamic="force-dynamic";

export default async function District({params}: {params:Promise<{district:string}>}) {
  const {district}=await params;
  const info=(await masterData()).find(x=>x.kind==="district"&&x.active&&x.slug===district);
  if (!info) notFound();
  const hospitals=await listHospitals({district});
  return <div className="wrap inner-page"><Intro eyebrow="Telangana district" title={info.name}>Explore hospitals and medical jobs in {info.name}.</Intro>
    <div className="actions"><Link href={"/jobs?district="+district} className="button primary">See medical jobs <ArrowRight size={16}/></Link><Link href={"/hospitals?district="+district} className="button outline">Browse all branches</Link></div>
    <section className="detail-section"><h2>Hospital branches</h2>{hospitals.records.length ? <div className="listing-grid">{hospitals.records.map(hospital=><HospitalCard key={hospital.id} hospital={hospital}/>)}</div> : <Empty title="No published branches" text="Published branches in this district will appear here."/>}</section>
  </div>;
}
