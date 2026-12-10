import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { ArrowLeft, Download } from "lucide-react";
import { AdminTitle, Stats, Status } from "@/components/admin";
import { Empty, Pager } from "@/components/public";
import { requireViewer } from "@/lib/auth";
import { isEmbedded, validId } from "@/lib/db";
import { displayDate, listHref, pageFrom, param, type Params } from "@/lib/directory";
import { allows } from "@/lib/identity";
import { getImport, workOneBatch } from "@/lib/imports";
import { ImportError } from "@/lib/workbook";
import { BatchAction, MappingForm } from "../forms";
import { Progress } from "../progress";

const tabs=[["all","All rows"],["ready","Eligible"],["issues","Issues"],["duplicates","Duplicates"],["imported","Imported"],["skipped","Skipped"]];

export default async function BatchPage({params,searchParams}: {params:Promise<{id:string}>;searchParams:Promise<Params>}) {
  const viewer=await requireViewer("import");
  const id=(await params).id;
  if(!validId(id)) notFound();
  const query=await searchParams;
  const view=tabs.some(([v])=>v===param(query,"view"))?param(query,"view"):"all";
  const {batch,sheets,activeSheet,summary,rows,page,pages}=await getImport(viewer,id,Number(param(query,"sheet")||0),pageFrom(param(query,"page")),view).catch((error:unknown)=>{
    if(error instanceof ImportError) notFound();throw error;
  });
  const sheet=sheets.find(x=>x.ordinal===activeSheet);
  const count=(status:string)=>summary.find(x=>x.status===status)?.count??0;
  const reviewed=batch.status!=="mapping"&&!!batch.mapping;
  const pending=batch.status==="processing"||batch.status==="queued";
  if(pending&&isEmbedded()) after(async()=>{
    try{while(await workOneBatch(id)) { /* Resume a local batch after process restart. */ }}
    catch{console.error("Medfolio local import is paused.");}
  });
  const approver=allows(viewer,"approveImport");
  const path="/admin/doctors/import/"+id;
  const displayed=sheet?.headers.slice(0,7)??[];
  return <div className="stack">
    <Link href="/admin/doctors/import-history" className="inline-link"><ArrowLeft size={16}/> Import history</Link>
    <AdminTitle title={batch.filename} text={batch.source+" · "+displayDate(batch.created_at)}><Status value={batch.status}/></AdminTitle>
    <Progress active={pending}/>
    {!reviewed && batch.status==="mapping" && sheet && <>
      <section className="stack"><h2>Choose a worksheet</h2><div className="picker">{sheets.map(s=><Link className="button outline" key={s.ordinal} aria-current={s.ordinal===activeSheet?"page":undefined} href={listHref(path,{sheet:s.ordinal})}>{s.name}</Link>)}</div>
      <MappingForm key={activeSheet} id={id} sheet={activeSheet} headers={sheet.headers}/></section>
      <section className="stack"><h2>Source preview</h2><div className="table-scroll"><table><thead><tr><th>Row</th>{displayed.map((h,i)=><th key={i}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(r=><tr key={r.row_number}><td>{r.row_number}</td>{displayed.map((_,i)=><td key={i}>{r.original?.[i]?.text||"—"}</td>)}</tr>)}</tbody></table></div>
      <Pager page={page} pages={pages} href={p=>listHref(path,{sheet:activeSheet,page:p})}/></section>
    </>}
    {reviewed && <>
      <Stats values={[["Rows",batch.total_rows],["Ready",count("ready")+count("warning")],["Duplicates",count("duplicate")+count("possible")],["Invalid",count("invalid")],["Imported",count("imported")],["Skipped",count("skipped")],["Failed",count("failed")]]}/>
      {batch.status==="review"&&<p className="notice">Eligible rows will be imported. Exact registration duplicates are skipped. Possible matches are skipped unless marked Keep separate.</p>}
      <div className="actions">
        {batch.status==="review"&&<BatchAction id={id} operation="remap" label="Edit mapping"/>}
        {batch.status==="review"&&approver&&<BatchAction id={id} operation="queue" label="Confirm import" confirmText="Import eligible records into the private doctor directory?"/>}
        {batch.status==="completed"&&count("failed")>0&&approver&&<BatchAction id={id} operation="retry" label="Retry failed"/>}
        {["completed","cancelled"].includes(batch.status)&&count("imported")>0&&approver&&<BatchAction id={id} operation="rollback" label="Roll back import" danger confirmText="Remove unchanged, unclaimed doctor records created by this batch? Reviewed or edited records will be preserved."/>}
        <a className="button outline" href={path+"/report"}><Download size={16}/> Download issue report</a>
      </div>
      <div className="picker" aria-label="Filter import rows">{tabs.map(([value,label])=><Link key={value} className="button outline" aria-current={view===value?"page":undefined} href={listHref(path,{view:value})}>{label}</Link>)}</div>
      {rows.length?<div className="table-scroll"><table><thead><tr><th>Row</th><th>Doctor</th><th>Status</th><th>Validation findings</th><th>Review</th></tr></thead>
        <tbody>{rows.map(r=><tr key={r.row_number}><td>{r.row_number}</td><td>{r.normalized?.fullName||"—"}<small>{r.normalized?.specialty}</small></td><td><Status value={r.status}/></td>
          <td>{r.issues.length?<ul className="issues">{r.issues.map((issue,i)=><li key={i}><strong>{issue.field.replaceAll("_"," ")}</strong> · {issue.message}{issue.value&&<small> ({issue.value})</small>}</li>)}</ul>:"—"}</td>
          <td><div className="action-group">{r.doctor_id&&<Link className="text-link" href={"/admin/doctors/"+r.doctor_id}>{r.status==="imported"?"View doctor":"View match"}</Link>}
            {r.decision&&<Status value={r.decision==="keep"?"keep separate":"skip"}/>}
            {batch.status==="review"&&r.status==="possible"&&<>
              <BatchAction id={id} operation="review" row={r.row_number} view={view} page={page} decision="keep" label="Keep separate"/>
              <BatchAction id={id} operation="review" row={r.row_number} view={view} page={page} decision="skip" label="Skip"/></>}</div></td></tr>)}</tbody></table></div>
        :<Empty title="No rows in this view" text="Choose another row status to see more results."/>}
      <Pager page={page} pages={pages} href={p=>listHref(path,{view,page:p})}/>
    </>}
    {approver&&["queued","processing","review","mapping"].includes(batch.status)&&<div><BatchAction id={id} operation="cancel" label="Cancel batch" danger confirmText="Cancel pending processing for this import batch?"/></div>}
  </div>;
}
