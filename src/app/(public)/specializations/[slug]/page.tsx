import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Empty, Intro, JobCard } from "@/components/public";
import { masterData } from "@/lib/db";
import { jobList } from "@/lib/directory";

export const dynamic="force-dynamic";

export default async function Specialty({params}: {params:Promise<{slug:string}>}) {
  const {slug}=await params;
  const info=(await masterData()).find(x=>x.kind==="specialty"&&x.active&&x.slug===slug);
  if (!info) notFound();
  const jobs=await jobList({specialty:slug});
  return <div className="wrap inner-page"><Intro eyebrow="Medical specialization" title={info.name}>Explore published {info.name} opportunities across Telangana.</Intro>
    <Link className="button primary" href={"/jobs?specialty="+slug}>Search by location <ArrowRight size={16}/></Link>
    <section className="detail-section"><h2>Open roles</h2>{jobs.records.length?<div className="listing-grid">{jobs.records.map(job=><JobCard key={job.id} job={job}/>)}</div>:<Empty title="No published openings" text="New opportunities in this specialization will appear here."/>}</section>
  </div>;
}
