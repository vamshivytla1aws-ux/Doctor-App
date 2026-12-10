import Link from "next/link";
import { Download, Search, Upload } from "lucide-react";
import { AdminTitle, Status } from "@/components/admin";
import { Empty, Pager } from "@/components/public";
import { requireViewer } from "@/lib/auth";
import { masterData } from "@/lib/db";
import { displayDate, doctorList, listHref, type Params } from "@/lib/directory";
import { allows } from "@/lib/identity";

export default async function Doctors({searchParams}: {searchParams:Promise<Params>}) {
  const viewer=await requireViewer("viewDoctors");
  const params=await searchParams;
  const [result,masters]=await Promise.all([doctorList(params),masterData()]);
  const { records,total,page,pages,q,district,specialty,qualification,sortKey }=result;
  const filters={q,district:district??undefined,specialty:specialty??undefined,qualification:qualification??undefined,sort:sortKey};
  const dropdown=(kind:string,name:string,value:string|null)=><label className="field">{name}<select name={kind} defaultValue={value??""}>
    <option value="">Any</option>{masters.filter(x=>x.kind===kind&&x.active).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>;
  return <><AdminTitle title="Doctor directory" text="Search and filter professional records imported into Medfolio."><div className="actions">
    {allows(viewer,"export")&&<a href={listHref("/admin/doctors/export",filters)} className="button outline"><Download size={16}/> Export CSV</a>}
    {allows(viewer,"import")&&<Link href="/admin/doctors/import" className="button primary"><Upload size={16}/> Import doctors</Link>}</div></AdminTitle>
    <form className="searchbar" action="/admin/doctors"><label className="field">Search<input name="q" defaultValue={q} placeholder="Doctor or hospital name"/></label>
      {dropdown("qualification","Qualification",qualification)}{dropdown("specialty","Specialization",specialty)}{dropdown("district","District",district)}
      <label className="field">Sort<select name="sort" defaultValue={sortKey}><option value="">Newest first</option><option value="name">Name</option><option value="experience">Experience</option></select></label>
      <button className="button outline"><Search size={16}/> Filter</button></form>
    <p className="result-count">{total} {total===1?"doctor":"doctors"}</p>
    {records.length ? <div className="table-scroll"><table><thead><tr><th>Doctor</th><th>Qualification</th><th>Specialization</th><th>Experience</th><th>Current hospital</th><th>Location</th><th>Status</th><th>Updated</th></tr></thead>
      <tbody>{records.map(x=><tr key={x.id}><td><Link className="text-link" href={"/admin/doctors/"+x.id}>{x.full_name}</Link>{x.designation&&<small>{x.designation}</small>}</td>
        <td>{x.qualification||"—"}</td><td>{x.specialty||"—"}</td><td>{x.experience==null?"—":x.experience+" years"}</td><td>{x.hospital_name||"—"}</td><td>{[x.city,x.district].filter(Boolean).join(", ")||x.state}</td><td><Status value={x.profile_status}/></td><td>{displayDate(x.updated_at)}</td></tr>)}</tbody>
    </table></div> : <Empty title="No doctor records found" text="Clear the filters or import a workbook to add records." href="/admin/doctors" action="Clear filters"/>}
    <Pager page={page} pages={pages} href={p=>listHref("/admin/doctors",{...filters,page:p})}/>
  </>;
}
