import Link from "next/link";
import { AdminTitle, Status } from "@/components/admin";
import { ActionForm } from "@/components/action-form";
import { Empty, Pager } from "@/components/public";
import { requireViewer } from "@/lib/auth";
import { database, masterData } from "@/lib/db";
import { listHospitals, hospitalTypes, type Params } from "@/lib/directory";
import { changeBranch, createBranch, createGroup } from "../catalog-actions";

export default async function Hospitals({searchParams}: {searchParams:Promise<Params>}) {
  await requireViewer("catalog");
  const db=await database();
  const params=await searchParams;
  const [groups,masters,branches]=await Promise.all([
    db.query<{id:string;name:string}>("SELECT id,name FROM hospital_groups WHERE status<>'archived' ORDER BY name"),
    masterData(),listHospitals(params,true),
  ]);
  const districts=masters.filter(x=>x.kind==="district"&&x.active);
  return <><AdminTitle title="Hospitals" text="Create hospital groups and location-specific branches, then review and publish directory listings."/>
    <div className="stack">
      <ActionForm action={createGroup} label="Add hospital group" className="panel form-grid">
        <h2 className="full">Hospital group</h2>
        <label className="field">Group name<input name="name" required maxLength={150}/></label>
        <label className="field">Official website<input name="website" placeholder="https://" type="url" maxLength={500}/></label>
        <label className="field full">Overview<textarea name="overview" maxLength={2000}/></label>
      </ActionForm>
      {groups.rows.length>0&&<ActionForm action={createBranch} label="Save branch draft" className="panel form-grid">
        <h2 className="full">Hospital branch</h2>
        <label className="field">Hospital group<select name="group" required><option value="">Select a group</option>{groups.rows.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}</select></label>
        <label className="field">Branch name<input name="name" maxLength={150} required/></label>
        <label className="field">Facility type<select name="type" required>{hospitalTypes.map(x=><option key={x}>{x}</option>)}</select></label>
        <label className="field">District<select name="district" required><option value="">Select a district</option>{districts.map(x=><option value={x.id} key={x.id}>{x.name}</option>)}</select></label>
        <label className="field">City or town<input name="city" maxLength={120} required/></label>
        <label className="field">Locality<input name="locality" maxLength={120}/></label>
        <label className="field">Public address<input name="address" maxLength={400}/></label>
        <label className="field">Authorized source<input name="source" maxLength={250} required placeholder="Official hospital site or contact reference"/></label>
      </ActionForm>}
      <h2>Branches</h2>
      {branches.records.length ? <div className="table-scroll"><table><thead><tr><th>Branch</th><th>Group</th><th>Location</th><th>Listing</th><th>Review</th></tr></thead>
        <tbody>{branches.records.map(x=><tr key={x.id}><td>{x.status==="published"?<Link href={"/hospitals/"+x.group_slug+"/"+x.slug} className="text-link">{x.name}</Link>:x.name}</td>
          <td>{x.group_name}</td><td>{[x.locality,x.city,x.district].filter(Boolean).join(", ")}</td><td><Status value={x.status}/>{x.verified_at&&<small>Verified</small>}</td>
          <td><ActionForm action={changeBranch} label="Save" style="outline" className="action-group">
            <input name="id" value={x.id} type="hidden"/>
            <label className="field">Action<select name="change" defaultValue={x.status==="published"?"verify":"publish"}>{x.status!=="published"&&<option value="publish">Publish</option>}<option value="verify">Verify</option>{x.status!=="archived"&&<option value="archive">Archive</option>}</select></label>
            <label className="check"><input type="checkbox" name="authorized"/> Source reviewed</label>
          </ActionForm></td></tr>)}</tbody></table></div> : <Empty title="No branches recorded" text="Add a hospital group and create its first branch above."/>}
      <Pager page={branches.page} pages={branches.pages} href={p=>"/admin/hospitals?page="+p}/>
    </div></>;
}
