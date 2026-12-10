"use server";

import { after } from "next/server";
import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/auth";
import { isEmbedded, validId } from "@/lib/db";
import { fieldLabels, type Field, type Mapping } from "@/lib/doctor-import-fields";
import { createBatch, decideRow, prepareImport, resetMapping, setBatchState, workOneBatch } from "@/lib/imports";
import { ImportError, readWorkbook } from "@/lib/workbook";

const base="/admin/doctors/import";
const text=(form:FormData,name:string)=>String(form.get(name)??"").trim();
const safe=(error:unknown)=>error instanceof ImportError?error.message:"Medfolio could not complete the operation. Try again.";
const checkId=(form:FormData)=>{const id=text(form,"id");if(!validId(id)) notFound();return id;};

export async function uploadWorkbook(_state:string,form:FormData) {
  const viewer=await requireViewer("import");
  const file=form.get("file");
  const source=text(form,"source"), purpose=text(form,"purpose");
  if (!(file instanceof File)) return "Choose a workbook.";
  if (!source||source.length>180||!purpose||purpose.length>400||form.get("authorized")!=="on") return "Enter a source and purpose and confirm you’re authorized to use this data.";
  let id:string;
  try { id=await createBatch(viewer,Array.from(file.name).filter(character=>character.charCodeAt(0)>=32).join("").slice(0,180),source,purpose,await readWorkbook(file)); }
  catch(error){return safe(error);}
  redirect(base+"/"+id);
}

export async function mapWorkbook(_state:string,form:FormData) {
  const viewer=await requireViewer("import"), id=checkId(form);
  const sheet=Number(text(form,"sheet")), mapping: Mapping={};
  for (const [key,raw] of form.entries()) {
    if (!key.startsWith("col_")||typeof raw!=="string"||!raw) continue;
    if (!Object.hasOwn(fieldLabels,raw)) return "Choose a valid destination field.";
    const field=raw as Field;
    if (mapping[field]!==undefined) return "Each destination field may be mapped only once.";
    mapping[field]=Number(key.slice(4));
  }
  try { await prepareImport(viewer,id,sheet,mapping); }
  catch(error){return safe(error);}
  redirect(base+"/"+id);
}

export async function changeImport(_state:string,form:FormData) {
  const type=text(form,"operation"), id=checkId(form);
  const viewer=await requireViewer(type==="review"||type==="remap"?"import":"approveImport");
  const requestedView=text(form,"view");
  const target=base+"/"+id+(
    ["all","issues","duplicates","ready","imported","skipped"].includes(requestedView)
      ? "?view="+requestedView+"&page="+(Number(text(form,"page"))||1) : ""
  );
  try {
    if (type==="review") {
      const decision=text(form,"decision"), row=Number(text(form,"row"));
      if (!Number.isSafeInteger(row)||row<1||(decision!=="keep"&&decision!=="skip")) return "Choose a valid duplicate decision.";
      await decideRow(viewer,id,row,decision);
    } else if (type==="remap") {
      await resetMapping(viewer,id);
    } else if (type==="queue"||type==="retry"||type==="cancel"||type==="rollback") {
      await setBatchState(viewer,id,type);
      if ((type==="queue"||type==="retry")&&isEmbedded()) after(async()=>{
        try { while(await workOneBatch(id)) { /* Process bounded chunks in the local web process. */ } }
        catch { console.error("Medfolio local import paused. Reopen the import to resume."); }
      });
    } else return "Choose a valid operation.";
  } catch(error) { return safe(error); }
  revalidatePath(base+"/"+id);
  revalidatePath("/admin/doctors");
  redirect(target);
}
