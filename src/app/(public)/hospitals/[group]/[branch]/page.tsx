import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { Empty, Intro, JobCard } from "@/components/public";
import { hospitalBranch, jobList } from "@/lib/directory";

export const dynamic = "force-dynamic";

export default async function Branch({params}: {params:Promise<{group:string;branch:string}>}) {
  const { group,branch }=await params;
  const hospital=await hospitalBranch(group,branch);
  if (!hospital) notFound();
  const jobs=await jobList({branch:hospital.id});
  return <div className="wrap inner-page stack"><Link href={"/hospitals/"+group} className="inline-link"><ArrowLeft size={16}/> {hospital.group_name}</Link>
    <Intro title={hospital.name} eyebrow={hospital.type}>{[hospital.locality,hospital.city,hospital.district].filter(Boolean).join(", ")}</Intro>
    <div className="panel stack">{hospital.verified_at && <span className="tag">Verified branch</span>}{hospital.overview && <p className="detail-prose">{hospital.overview}</p>}
      {hospital.address && <p>{hospital.address}</p>}{hospital.website && <div><a rel="noreferrer" target="_blank" href={hospital.website} className="inline-link">Hospital website <ArrowUpRight size={16}/></a></div>}</div>
    <h2>Current opportunities</h2>{jobs.records.length ? <div className="listing-grid">{jobs.records.map(job=><JobCard job={job} key={job.id}/>)}</div> : <Empty title="No current openings" text="New published vacancies will appear here."/>}
  </div>;
}
