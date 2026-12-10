import { randomUUID } from "node:crypto";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { Intro, Pager } from "@/components/public";
import { districts, qualifications, specialties } from "@/lib/catalog";
import { listHref, pageFrom, param, type Params } from "@/lib/directory";
import { requireRecruiter } from "@/lib/employer-auth";
import { candidatePageSize, loadSourcing } from "@/lib/employer-sourcing";
import { search, shortlist, signOut, unlock } from "../actions";

export default async function EmployerDashboard({searchParams}:{searchParams:Promise<Params>}) {
  const recruiter = await requireRecruiter();
  const params = await searchParams;
  const searchId = param(params,"search");
  const page = pageFrom(param(params,"page"));
  const sort = param(params,"sort");
  const saved = param(params,"view")==="shortlist";
  const {plan,candidates,total,criteria,searchFound} = await loadSourcing(recruiter,searchId,page,saved,sort);
  const selected = criteria?.kind ?? (param(params,"kind")==="student" ? "student" : "doctor");
  const resultsHref = (options:{page?:number;sort?:string})=>listHref("/employer/dashboard",{
    search:saved ? "" : searchId,view:saved ? "shortlist" : "",sort:options.sort ?? sort,page:options.page,
  });
  const searches = Math.max(0,(plan?.search_limit ?? 0) - (plan?.searches ?? 0));
  const unlocks = Math.max(0,(plan?.unlock_limit ?? 0) - (plan?.unlocks ?? 0));
  const personal = recruiter.search_limit === null ? searches :
    Math.max(0,Math.min(searches,recruiter.search_limit-(plan?.recruiter_searches ?? 0)));
  return <div className="wrap inner-page stack">
    <Intro title={recruiter.company}>Employer workspace for {recruiter.name}.</Intro>
    <div className="actions">
      <Link className="button outline" href="/employer/dashboard">Candidate search</Link>
      <Link className="button outline" href="/employer/dashboard?view=shortlist">Shortlist</Link>
      <form action={signOut}><button suppressHydrationWarning className="button outline">Sign out</button></form>
    </div>
    {!plan?.active ? <p className="notice">{recruiter.status==="pending" ?
      "Your email is verified. Medfolio will review your organization before enabling search." :
      "Your plan is inactive. Contact Medfolio to activate or renew your candidate access."}</p> : <>
      <div className="panel stack">
        <h2>{plan.name}</h2>
        <p>Organization searches remaining <strong>{searches}</strong> · Profile unlocks remaining <strong>{unlocks}</strong> · Your available searches <strong>{personal}</strong></p>
        <p className="muted">Expires {new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeZone:"Asia/Kolkata"}).format(new Date(new Date(plan.expires_at).getTime()-1000))} (IST)</p>
      </div>
      {!saved && <nav className="actions" aria-label="Candidate type">
        <Link href="/employer/dashboard?kind=doctor" className={"button "+(selected==="doctor"?"primary":"outline")} aria-current={selected==="doctor"?"page":undefined}>Doctors</Link>
        <Link href="/employer/dashboard?kind=student" className={"button "+(selected==="student"?"primary":"outline")} aria-current={selected==="student"?"page":undefined}>Students &amp; Graduates</Link>
      </nav>}
      {!saved && <ActionForm key={searchId+":"+selected} action={search} label="Search (1 credit)" className="panel form-grid">
        <input type="hidden" name="requestId" value={randomUUID()}/>
        <input type="hidden" name="kind" value={selected}/>
        {selected==="student" ?
          <label className="field">Career stage<select suppressHydrationWarning name="stage" defaultValue={criteria?.stage}>
            <option value="">All students and graduates</option><option value="student">Final-year student or intern</option><option value="graduate">Recent graduate</option>
          </select></label> :
          <label className="field">Minimum experience (years)<input suppressHydrationWarning name="minExperience" type="number" min={0} max={80} defaultValue={criteria?.minExperience}/></label>}
        <label className="field">Preferred district<select suppressHydrationWarning name="district" defaultValue={criteria?.district}><option value="">All districts</option>{districts.map(value=><option key={value}>{value}</option>)}</select></label>
        <label className="field">Specialization<select suppressHydrationWarning name="specialty" defaultValue={criteria?.specialty}><option value="">All specializations</option>{specialties.map(value=><option key={value}>{value}</option>)}</select></label>
        <label className="field">Qualification<select suppressHydrationWarning name="qualification" defaultValue={criteria?.qualification}><option value="">All qualifications</option>{qualifications.map(value=><option key={value}>{value}</option>)}</select></label>
        <label className="field">Available by<input suppressHydrationWarning type="date" name="availableBy" defaultValue={criteria?.availableBy}/><small>Only profiles with a known available date match this filter.</small></label>
        <p className="small muted full">Submitting a search uses one search credit, including searches with no matches. Sorting, pagination and refreshes use no credits.</p>
      </ActionForm>}
      {(saved || searchFound) && <>
        <h2>{saved ? "Shortlist" : "Search results"} · {total} {total===1?"profile":"profiles"}</h2>
        {total===0 && <p className="muted">{saved ? "Your organization has no available shortlisted profiles." : "No eligible candidates match these filters."}</p>}
        {total>0 && <nav className="actions" aria-label="Sort profiles">
          <Link className="text-link" aria-current={!sort?"page":undefined} href={resultsHref({sort:""})}>Default order</Link>
          {(selected==="doctor" || saved) && <Link className="text-link" aria-current={sort==="experience"?"page":undefined} href={resultsHref({sort:"experience"})}>Most experience</Link>}
          <Link className="text-link" aria-current={sort==="availability"?"page":undefined} href={resultsHref({sort:"availability"})}>Earliest availability</Link>
        </nav>}
        <div className="listing-grid employer-candidates">{candidates.map(candidate=><article key={candidate.kind+candidate.id} className="listing-card stack">
          <h3>{candidate.qualification ?? "Medical candidate"} · {candidate.career_stage}</h3>
          <p>{[candidate.specialty,candidate.preferred_district,candidate.experience ? candidate.experience+" years" : null,
            candidate.available_from ? "Available from "+new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(candidate.available_from)) : null].filter(Boolean).join(" · ")}</p>
          <div className="actions">
            {candidate.unlocked ? <Link className="button primary" href={"/employer/profile/"+candidate.kind+"/"+candidate.id}>Open profile</Link> :
              <details className="stack">
                <summary className="button outline">Unlock profile</summary>
                <p className="small muted">Spend one organization unlock credit to see this candidate’s name and contact details.</p>
                <ActionForm action={unlock} label="Confirm unlock (1 credit)" style="outline">
                <input type="hidden" name="kind" value={candidate.kind}/><input type="hidden" name="id" value={candidate.id}/>
                </ActionForm>
              </details>}
            <ActionForm action={shortlist} label={candidate.saved ? "Remove from shortlist" : "Save to shortlist"} style="outline">
              <input type="hidden" name="kind" value={candidate.kind}/><input type="hidden" name="id" value={candidate.id}/>
              <input type="hidden" name="remove" value={candidate.saved?"yes":"no"}/>
            </ActionForm>
          </div>
        </article>)}</div>
        <Pager page={page} pages={Math.max(1,Math.ceil(total/candidatePageSize))}
          href={p=>resultsHref({page:p})}/>
      </>}
    </>}
  </div>;
}
