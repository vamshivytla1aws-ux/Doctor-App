import type { Metadata } from "next";
import { Search } from "lucide-react";
import { Empty, Intro, JobCard, Pager } from "@/components/public";
import { employmentTypes, jobList, listHref, type Params } from "@/lib/directory";
import { masterData } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Find medical jobs" };

export default async function Jobs({ searchParams }: {searchParams:Promise<Params>}) {
  const params=await searchParams;
  const [results,masters] = await Promise.all([jobList(params),masterData()]);
  const { q,district,specialty,employment,records,total,page,pages } = results;
  return <div className="wrap inner-page">
    <Intro eyebrow="Medical jobs" title="Find your next opportunity.">Search published roles by specialization, district and type of work.</Intro>
    <form className="searchbar" action="/jobs">
      {/* Browser extensions may add attributes to these controls before hydration. */}
      <label className="field">Keyword<input suppressHydrationWarning name="q" defaultValue={q} placeholder="Role or hospital"/></label>
      <label className="field">Specialization<select suppressHydrationWarning name="specialty" defaultValue={specialty}><option value="">All specializations</option>{masters.filter(x=>x.kind==="specialty"&&x.active).map(x=><option value={x.slug} key={x.id}>{x.name}</option>)}</select></label>
      <label className="field">District<select suppressHydrationWarning name="district" defaultValue={district}><option value="">All Telangana</option>{masters.filter(x=>x.kind==="district"&&x.active).map(x=><option value={x.slug} key={x.id}>{x.name}</option>)}</select></label>
      <label className="field">Employment<select suppressHydrationWarning name="employment" defaultValue={employment}><option value="">All types</option>{employmentTypes.map(x=><option key={x}>{x}</option>)}</select></label>
      <button suppressHydrationWarning className="button primary"><Search size={17}/> Search jobs</button>
    </form>
    <p className="result-count">{total} {total===1?"opportunity":"opportunities"}</p>
    {records.length ? <div className="listing-grid">{records.map(job=><JobCard key={job.id} job={job}/>)}</div> : <Empty title="No opportunities found" text={q||district||specialty||employment?"Try a broader search or clear the filters.":"Published openings will appear here when hospitals have roles to share."}
      href={q||district||specialty||employment?"/jobs":"/hospitals"} action={q||district||specialty||employment?"Clear filters":"Explore hospitals"}/>}
    <Pager page={page} pages={pages} href={p=>listHref("/jobs",{q,district,specialty,employment,page:p})}/>
  </div>;
}
