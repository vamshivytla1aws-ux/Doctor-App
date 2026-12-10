import { randomUUID } from "node:crypto";
import { listHref, pageFrom, param, type Params } from "@/lib/directory";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdminTitle } from "@/components/admin";
import { ActionForm } from "@/components/action-form";
import { requireViewer } from "@/lib/auth";
import { organizationDetails } from "@/lib/employer-admin";
import { inviteRecruiter, organizationStatus, savePlan, saveRecruiter, topUpCredits } from "../actions";

const dateTime = new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Kolkata"});

export default async function EmployerAdmin({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<Params>}) {
  await requireViewer("manageEmployers");
  const historyPage = pageFrom(param(await searchParams,"historyPage"));
  const data = await organizationDetails((await params).id,historyPage);
  if (!data) notFound();
  const {organization:org,plan,team,history,moreHistory} = data;
  const orgPath = "/admin/employers/" + org.id;
  const orgField = <input type="hidden" name="organizationId" value={org.id}/>;
  return <div className="stack">
    <Link className="text-link" href="/admin/employers">Back to employers</Link>
    <AdminTitle title={org.name} text={[org.kind,org.location,org.phone,org.status].join(" · ")}/>
    <ActionForm action={organizationStatus} label={org.status==="approved"?"Suspend organization":"Approve organization"} style="outline">
      {orgField}<input type="hidden" name="status" value={org.status==="approved"?"suspended":"approved"}/>
    </ActionForm>
    <section className="panel stack">
      <h2>Plan and credits</h2>
      {plan && <>
        <p>{plan.active ? "Expires" : "Expired"} {plan.expiry_date} (IST)</p>
        <div className="table-scroll"><table><thead><tr><th>Allowance</th><th>Allocated</th><th>Used</th><th>Remaining</th></tr></thead>
          <tbody>
            <tr><th scope="row">Search credits</th><td>{plan.search_limit}</td><td>{plan.searches}</td><td>{plan.search_limit-plan.searches}</td></tr>
            <tr><th scope="row">Profile unlock credits</th><td>{plan.unlock_limit}</td><td>{plan.unlocks}</td><td>{plan.unlock_limit-plan.unlocks}</td></tr>
          </tbody>
        </table></div>
      </>}
      <ActionForm key={plan ? plan.id+":"+plan.revision : "new"} action={savePlan} label={plan?"Save plan settings":"Assign plan"} className="form-grid">
        {orgField}<input type="hidden" name="planId" value={plan?.id ?? ""}/><input type="hidden" name="revision" value={plan?.revision ?? ""}/>
        <label className="field">Plan name<input suppressHydrationWarning name="name" minLength={2} maxLength={100} defaultValue={plan?.name} required/></label>
        <label className="field">Expiry date (IST)<input suppressHydrationWarning name="expiry" type="date" defaultValue={plan?.expiry_date} required/></label>
        <label className="field">Organization search credits<input suppressHydrationWarning name="searches" type="number" min={0} max={9999999} defaultValue={plan?.search_limit} required/></label>
        <label className="field">Profile unlock credits<input suppressHydrationWarning name="unlocks" type="number" min={0} max={9999999} defaultValue={plan?.unlock_limit} required/></label>
        {plan && <label className="check full"><input suppressHydrationWarning type="checkbox" name="newPlan"/>Start a new plan with fresh credits. This ends access under the previous plan.</label>}
      </ActionForm>
    </section>
    {plan?.active && <section className="panel stack">
      <h2>Top up credits</h2>
      <ActionForm key={plan.id+":"+plan.revision} action={topUpCredits} label="Add credits" className="form-grid">
        {orgField}<input type="hidden" name="planId" value={plan.id}/><input type="hidden" name="requestId" value={randomUUID()}/>
        <label className="field">Search credits to add<input suppressHydrationWarning name="addSearches" type="number" min={0} max={9999999} defaultValue={0} required/></label>
        <label className="field">Profile unlock credits to add<input suppressHydrationWarning name="addUnlocks" type="number" min={0} max={9999999} defaultValue={0} required/></label>
        <label className="field full">Reason for top-up<input suppressHydrationWarning name="reason" minLength={2} maxLength={240} required/></label>
      </ActionForm>
    </section>}
    <section className="panel stack">
      <h2>Recruiters</h2>
      <ActionForm action={inviteRecruiter} label="Invite recruiter" className="form-grid">
        {orgField}
        <label className="field">Recruiter name<input suppressHydrationWarning name="name" minLength={2} maxLength={120} required/></label>
        <label className="field">Recruiter work email<input suppressHydrationWarning name="email" type="email" maxLength={254} required/></label>
      </ActionForm>
      {team.map(member=><article className="listing-card stack" key={member.id}>
        <h3>{member.name}</h3>
        <p>{member.email} · {member.verified?"Verified":"Awaiting verification"} · {member.active?"Active":"Suspended"}</p>
        <p className="muted">Current plan usage · {member.searches} searches · {member.unlocks} unlocks</p>
        {plan && <p className="muted">Recruiter search cap {member.search_limit ?? "Uses organization balance"} · Searches available {plan.active && member.active && member.verified && org.status==="approved" ? Math.max(0,Math.min(plan.search_limit-plan.searches, (member.search_limit ?? plan.search_limit)-member.searches)) : 0}</p>}
        <ActionForm action={saveRecruiter} label="Save recruiter access" className="form-grid">
          {orgField}<input type="hidden" name="recruiterId" value={member.id}/>
          <label className="field">Individual search limit<input suppressHydrationWarning name="cap" type="number" min={0} max={9999999} defaultValue={member.search_limit ?? ""}/><small>Blank uses the organization’s available credits. Zero blocks new searches.</small></label>
          <label className="check"><input suppressHydrationWarning type="checkbox" name="active" defaultChecked={member.active}/>Recruiter access enabled</label>
        </ActionForm>
      </article>)}
    </section>
    <section className="panel stack">
      <h2 id="credit-history">Credit and limit history</h2>
      {history.length ? <div className="table-scroll"><table>
        <thead><tr><th>Date (IST)</th><th>Changed by</th><th>Adjustment</th></tr></thead>
        <tbody>{history.map(entry=><tr key={entry.id}>
          <td>{dateTime.format(new Date(entry.created_at))}</td><td>{entry.actor ?? "System"}</td>
          <td>{entry.event==="employer.credits_added" ?
            <>Added {entry.detail.addedSearches} searches and {entry.detail.addedUnlocks} unlocks. {entry.detail.reason}</> :
            entry.event==="employer.plan_updated" ?
            <>{entry.detail.newPlan ? "Plan started" : "Plan updated"} · {entry.detail.searches} searches, {entry.detail.unlocks} unlocks{entry.detail.expiry && " · Expires "+entry.detail.expiry}</> :
            <>{entry.recruiter ?? "Recruiter"} · Search cap {entry.detail.previousSearchLimit === undefined ? "" : (entry.detail.previousSearchLimit ?? "Shared")+" → "}{entry.detail.searchLimit ?? "Shared"}</>}
          </td>
        </tr>)}</tbody>
      </table></div> : <p className="muted">No adjustments on this page.</p>}
      {(historyPage>1 || moreHistory) && <nav className="actions" aria-label="Credit history pages">
        {historyPage>1 && <Link className="button outline" href={listHref(orgPath,{historyPage:historyPage-1})+"#credit-history"}>Previous adjustments</Link>}
        {moreHistory && <Link className="button outline" href={listHref(orgPath,{historyPage:historyPage+1})+"#credit-history"}>Next adjustments</Link>}
      </nav>}
    </section>
  </div>;
}
