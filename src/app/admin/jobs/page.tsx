import { AdminTitle, Status } from "@/components/admin";
import { ActionForm } from "@/components/action-form";
import { Empty, Pager } from "@/components/public";
import { requireViewer } from "@/lib/auth";
import { database, masterData } from "@/lib/db";
import { displayDate, employmentTypes, jobList, type Params } from "@/lib/directory";
import { changeJob, createJob } from "../catalog-actions";

export default async function Jobs({searchParams}: {searchParams:Promise<Params>}) {
  await requireViewer("catalog");
  const db=await database();
  const [branches,masters,jobs]=await Promise.all([
    db.query<{id:string;name:string;group_name:string}>("SELECT b.id,b.name,h.name group_name FROM hospital_branches b JOIN hospital_groups h ON h.id=b.group_id WHERE b.status<>'archived' ORDER BY h.name,b.name LIMIT 1000"),
    masterData(),jobList(await searchParams,true),
  ]);
  return <><AdminTitle title="Job listings" text="Draft verified medical openings and review them before publication."/>
    <div className="stack">
      {branches.rows.length>0 && <ActionForm action={createJob} label="Save job draft" className="panel form-grid">
        <h2 className="full">Create a vacancy</h2>
        <label className="field">Job title<input name="title" required maxLength={160}/></label>
        <label className="field">Hospital branch<select name="branch" required><option value="">Select a branch</option>{branches.rows.map(x=><option key={x.id} value={x.id}>{x.group_name} · {x.name}</option>)}</select></label>
        <label className="field">Specialization<select name="specialty" required><option value="">Select a specialization</option>{masters.filter(x=>x.kind==="specialty"&&x.active).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className="field">Qualification<select name="qualification"><option value="">Optional</option>{masters.filter(x=>x.kind==="qualification"&&x.active).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
        <label className="field">Employment type<select name="employment" required>{employmentTypes.map(x=><option key={x}>{x}</option>)}</select></label>
        <label className="field">Minimum experience (years)<input type="number" name="experience" min={0} max={80}/></label>
        <label className="field">Application deadline<input type="date" name="deadline"/></label>
        <label className="field">Official application link<input type="url" name="url" placeholder="https://" maxLength={500}/></label>
        <label className="field full">Description<textarea name="description" required minLength={20} maxLength={12000}/></label>
        <label className="field full">Authorized source<input name="source" required maxLength={250}/></label>
      </ActionForm>}
      {jobs.records.length ? <div className="table-scroll"><table><thead><tr><th>Vacancy</th><th>Hospital</th><th>District</th><th>Deadline</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>{jobs.records.map(x=><tr key={x.id}><td>{x.title}<small>{x.employment}</small></td><td>{x.hospital}<small>{x.branch}</small></td><td>{x.district}</td>
          <td>{displayDate(x.deadline)}</td><td><Status value={x.status}/></td>
          <td>{x.status!=="closed"&&<ActionForm action={changeJob} label={x.status==="draft"?"Publish":"Close listing"} style="outline" className="action-group">
            <input type="hidden" name="id" value={x.id}/><input type="hidden" name="change" value={x.status==="draft"?"publish":"close"}/>
            {x.status==="draft"&&<label className="check"><input type="checkbox" name="authorized" required/> Approved by hospital</label>}
          </ActionForm>}</td></tr>)}</tbody></table></div> : <Empty title="No job listings" text="Use a hospital branch to create the first vacancy draft." href={branches.rows.length===0?"/admin/hospitals":undefined} action="Manage hospital branches"/>}
      <Pager page={jobs.page} pages={jobs.pages} href={p=>"/admin/jobs?page="+p}/>
    </div></>;
}
