import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, MapPin } from "lucide-react";
import { Intro } from "@/components/public";
import { displayDate, publicJobBySlug } from "@/lib/directory";

export const dynamic = "force-dynamic";

export default async function JobDetails({params}: {params:Promise<{slug:string}>}) {
  const job = await publicJobBySlug((await params).slug);
  if (!job) notFound();
  return <div className="wrap inner-page stack">
    <Link className="inline-link" href="/jobs"><ArrowLeft size={16}/> All jobs</Link>
    <Intro eyebrow={job.employment} title={job.title}>{job.hospital} · {job.branch} · {job.specialty}</Intro>
    <div className="panel stack"><span className="icon-line"><MapPin size={17}/>{[job.locality,job.city,job.district].filter(Boolean).join(", ")}</span>
      <dl className="kv"><div><dt>Qualification</dt><dd>{job.qualification ?? "See role description"}</dd></div><div><dt>Minimum experience</dt><dd>{job.minimum_experience == null ? "See role description" : job.minimum_experience+" years"}</dd></div><div><dt>Application deadline</dt><dd>{displayDate(job.deadline)}</dd></div></dl>
      <h2>About this role</h2><p className="detail-prose">{job.description}</p>
      {job.apply_url && <div><a className="button primary" href={job.apply_url} rel="noreferrer" target="_blank">Apply on the hospital website <ArrowUpRight size={16}/></a></div>}
    </div>
  </div>;
}
