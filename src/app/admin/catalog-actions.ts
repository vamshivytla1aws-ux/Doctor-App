"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireViewer } from "@/lib/auth";
import { slug } from "@/lib/catalog";
import { audit, database, validId, type Sql } from "@/lib/db";
import { employmentTypes, hospitalTypes } from "@/lib/directory";

const https = z.string().max(500).refine((value) => {
  if(!value) return true;
  try { const url=new URL(value);return url.protocol==="https:"&&!url.username&&!url.password; }
  catch { return false; }
});
const value = (form:FormData,key:string)=>String(form.get(key)??"").trim();
class FormError extends Error {}
async function assertMaster(sql:Sql,id:string,kind:string) {
  if(!validId(id)) throw new FormError("Choose a valid "+kind+".");
  if(!(await sql.query("SELECT id FROM master_values WHERE id=$1 AND kind=$2 AND active",[id,kind])).rows.length) throw new FormError("Choose an active "+kind+".");
}
const outcome=(error:unknown)=>error instanceof FormError ? error.message : "Medfolio could not save the change. Check for an existing record with the same name.";

export async function saveMaster(_state:string,form:FormData) {
  const viewer=await requireViewer("catalog");
  const id=value(form,"id"),kind=value(form,"kind"),name=value(form,"name"), aliases=value(form,"aliases").split(",").map(s=>s.trim()).filter(Boolean);
  if(!["district","qualification","specialty"].includes(kind)||name.length<2||name.length>100||!slug(name)||aliases.length>15||aliases.some(x=>x.length>100)) return "Check the name and supply up to 15 comma-separated aliases.";
  try {
    const db=await database();
    await db.transaction(async (sql)=>{
      const result= id ? validId(id) ? await sql.query<{id:string}>("UPDATE master_values SET name=$3,aliases=$4,active=$5 WHERE id=$1 AND kind=$2 RETURNING id",[id,kind,name,aliases,form.get("active")==="on"]) : null
      : await sql.query<{id:string}>("INSERT INTO master_values(kind,name,slug,aliases) VALUES ($1,$2,$3,$4) RETURNING id",[kind,name,slug(name),aliases]);
      if(!result?.rows.length) throw new FormError("Master record not found.");
      await audit(sql,viewer.id,id?"master.updated":"master.created",result.rows[0].id,{kind});
    });
  } catch(error){return outcome(error);}
  revalidatePath("/admin/master-data");
  redirect("/admin/master-data?kind="+kind);
}

export async function createGroup(_state:string,form:FormData) {
  const viewer=await requireViewer("catalog");
  const name=value(form,"name"),website=value(form,"website"),overview=value(form,"overview");
  if(name.length<2||name.length>150||!slug(name)||!https.safeParse(website).success||overview.length>2000) return "Enter a group name, a valid HTTPS website and an overview of up to 2,000 characters.";
  try {
    const db=await database();
    await db.transaction(async(sql)=>{
      const {id}=(await sql.query<{id:string}>("INSERT INTO hospital_groups(name,slug,website,overview) VALUES ($1,$2,$3,$4) RETURNING id",[name,slug(name),website||null,overview||null])).rows[0];
      await audit(sql,viewer.id,"hospital.group_created",id);
    });
  } catch(error){return outcome(error);}
  revalidatePath("/admin/hospitals");
  redirect("/admin/hospitals");
}

export async function createBranch(_state:string,form:FormData) {
  const viewer=await requireViewer("catalog");
  const names=["group","name","type","district","city","locality","address","source"];
  const [group,name,type,district,city,locality,address,source]=names.map(key=>value(form,key));
  if(!validId(group)||name.length<2||name.length>150||!slug(name)||!(hospitalTypes as readonly string[]).includes(type)||!city||city.length>120||locality.length>120||address.length>400||!source||source.length>250)
    return "Supply the hospital group, branch name, type, city, district and an authorized source.";
  try {
    const db=await database();
    await db.transaction(async(sql)=>{
      await assertMaster(sql,district,"district");
      const {id}=(await sql.query<{id:string}>(`INSERT INTO hospital_branches(group_id,name,slug,type,district_id,city,locality,address,source)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,[group,name,slug(name),type,district,city,locality||null,address||null,source])).rows[0];
      await audit(sql,viewer.id,"hospital.branch_created",id);
    });
  } catch(error){return outcome(error);}
  revalidatePath("/admin/hospitals");
  redirect("/admin/hospitals");
}

export async function changeBranch(_state:string,form:FormData) {
  const viewer=await requireViewer("publish");
  const id=value(form,"id"), action=value(form,"change");
  if(!validId(id)||!["publish","archive","verify"].includes(action)) return "Choose a valid branch action.";
  if(action!=="archive"&&form.get("authorized")!=="on") return "Confirm the branch information was reviewed and is authorized.";
  try {
    const db=await database();
    await db.transaction(async(sql)=>{
      const result=await sql.query<{group_id:string}>(`UPDATE hospital_branches SET status=CASE WHEN $2='publish' THEN 'published' WHEN $2='archive' THEN 'archived' ELSE status END,
        verified_at=CASE WHEN $2='verify' THEN COALESCE(verified_at,now()) ELSE verified_at END WHERE id=$1 RETURNING group_id`,[id,action]);
      if(!result.rows.length) throw new FormError("Branch not found.");
      if(action==="publish") await sql.query("UPDATE hospital_groups SET status='published' WHERE id=$1",[result.rows[0].group_id]);
      await audit(sql,viewer.id,"hospital.branch."+action,id);
    });
  } catch(error){return outcome(error);}
  revalidatePath("/admin/hospitals");
  redirect("/admin/hospitals");
}

export async function createJob(_state:string,form:FormData) {
  const viewer=await requireViewer("catalog");
  const fields=["branch","title","specialty","qualification","employment","description","experience","deadline","source","url"];
  const [branch,title,specialty,qualification,employment,description,experience,deadline,source,url]=fields.map(key=>value(form,key));
  if(!validId(branch)||title.length<4||title.length>160||!slug(title)||!(employmentTypes as readonly string[]).includes(employment)||description.length<20||description.length>12000||source.length<2||source.length>250||
    !https.safeParse(url).success||(experience&&(!/^\d{1,2}$/.test(experience)||Number(experience)>80))||(deadline&&!/^\d{4}-\d{2}-\d{2}$/.test(deadline)))
    return "Check the title, description, experience, source and application link.";
  try {
    const db=await database();
    await db.transaction(async(sql)=>{
      await assertMaster(sql,specialty,"specialty");
      if(qualification) await assertMaster(sql,qualification,"qualification");
      const result=await sql.query<{id:string}>(`INSERT INTO jobs(slug,branch_id,title,specialty_id,qualification_id,employment,description,minimum_experience,deadline,source,apply_url)
        VALUES($1||'-'||left(gen_random_uuid()::text,8),$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        [slug(title),branch,title,specialty,qualification||null,employment,description,experience||null,deadline||null,source,url||null]);
      await audit(sql,viewer.id,"job.drafted",result.rows[0].id);
    });
  } catch(error){return outcome(error);}
  revalidatePath("/admin/jobs");
  redirect("/admin/jobs");
}

export async function changeJob(_state:string,form:FormData) {
  const viewer=await requireViewer("publish");
  const id=value(form,"id"),change=value(form,"change");
  if(!validId(id)||!["publish","close"].includes(change)) return "Choose a valid job action.";
  if(change==="publish"&&form.get("authorized")!=="on") return "Confirm you reviewed and are authorized to publish this vacancy.";
  try{
    const db=await database();
    await db.transaction(async(sql)=>{
      const changed=await sql.query(`UPDATE jobs j SET status=$2,published_at=CASE WHEN $2='published' THEN now() ELSE published_at END
        WHERE j.id=$1 AND ($2='closed' OR (j.status='draft' AND (j.deadline IS NULL OR j.deadline>=CURRENT_DATE) AND EXISTS
          (SELECT 1 FROM hospital_branches b JOIN hospital_groups g ON g.id=b.group_id WHERE b.id=j.branch_id AND b.status='published' AND g.status='published')))
        RETURNING j.id`,[id,change==="publish"?"published":"closed"]);
      if(!changed.rows.length) throw new FormError("Publish an active draft for a published branch with a current deadline.");
      await audit(sql,viewer.id,"job."+change,id);
    });
  }catch(error){return outcome(error);}
  revalidatePath("/admin/jobs");
  redirect("/admin/jobs");
}

