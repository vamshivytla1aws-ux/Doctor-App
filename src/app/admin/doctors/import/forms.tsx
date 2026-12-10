"use client";

import { useActionState } from "react";
import { ArrowRight, Upload } from "lucide-react";
import { fieldLabels, suggestMapping, type Field } from "@/lib/doctor-import-fields";
import { changeImport, mapWorkbook, uploadWorkbook } from "./actions";

function Feedback({error}: {error:string}) { return error ? <p className="error" role="alert">{error}</p> : null; }

export function UploadForm() {
  const [error,action,pending]=useActionState(uploadWorkbook,"");
  return <form action={action} className="panel form-grid">
    <label className="field full">Doctor workbook <small>XLSX or UTF-8 CSV · up to 8 MB and 10,000 records</small>
      <input type="file" name="file" accept=".xlsx,.csv" required/></label>
    <label className="field">Data source<input name="source" maxLength={180} placeholder="Internal recruitment database" required/></label>
    <label className="field">Processing purpose<input name="purpose" maxLength={400} placeholder="Maintain the doctor recruitment directory" required/></label>
    <label className="check full"><input name="authorized" type="checkbox" required/> I am authorized to process these records for the purpose above.</label>
    <div className="full"><Feedback error={error}/></div>
    <div className="full"><button className="button primary" disabled={pending}><Upload size={17}/>{pending?"Reading workbook…":"Upload and map columns"}</button></div>
  </form>;
}

export function MappingForm({id,sheet,headers}: {id:string;sheet:number;headers:string[]}) {
  const [error,action,pending]=useActionState(mapWorkbook,"");
  const suggestions=suggestMapping(headers);
  const fields=Object.entries(fieldLabels) as [Field,string][];
  return <form className="panel stack" action={action}>
    <input type="hidden" name="id" value={id}/><input type="hidden" name="sheet" value={sheet}/>
    <div><h2>Map workbook columns</h2><p className="muted small">Match each column to a Medfolio field or ignore it. Doctor Name is required.</p></div>
    <div className="map-grid">{headers.map((header,i)=><label className="field" key={i}>{i+1}. {header}
      <select name={"col_"+i} defaultValue={fields.find(([f])=>suggestions[f]===i)?.[0]??""}>
        <option value="">Ignore column</option>{fields.map(([field,label])=><option key={field} value={field}>{label.replaceAll("_"," ")}</option>)}
      </select></label>)}</div>
    <Feedback error={error}/>
    <div><button className="button primary" disabled={pending}>{pending?"Validating records…":"Validate records"} <ArrowRight size={16}/></button></div>
  </form>;
}

export function BatchAction({id,operation,label,decision,row,view,page,danger=false,confirmText}: {
  id:string;operation:string;label:string;decision?:string;row?:number;view?:string;page?:number;danger?:boolean;confirmText?:string;
}) {
  const [error,action,pending]=useActionState(changeImport,"");
  return <form action={action} className="flow" onSubmit={event=>{ if(confirmText&&!window.confirm(confirmText))event.preventDefault(); }}>
    <input type="hidden" name="id" value={id}/><input type="hidden" name="operation" value={operation}/>
    {decision&&<input type="hidden" name="decision" value={decision}/>}
    {row&&<input type="hidden" name="row" value={row}/>}
    {view&&<input type="hidden" name="view" value={view}/>}
    {page&&<input type="hidden" name="page" value={page}/>}
    <button className={"button "+(danger?"danger":operation==="queue"?"primary":"outline")} disabled={pending}>{pending?"Working…":label}</button><Feedback error={error}/>
  </form>;
}
