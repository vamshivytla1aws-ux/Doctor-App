"use server";

import { notFound, redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/auth";
import { audit, database, validId } from "@/lib/db";
import { comparable } from "@/lib/doctor-import-fields";

const take=(form:FormData,key:string)=>String(form.get(key)??"").trim();

export async function updateProfessionalRecord(_state:string,form:FormData) {
  const viewer=await requireViewer("manageDoctors");
  const id=take(form,"id"), name=take(form,"name"), experience=take(form,"experience"), designation=take(form,"designation");
  const hospital=take(form,"hospital"), city=take(form,"city"), locality=take(form,"locality");
  if(!validId(id)) notFound();
  const nameKey=comparable(name.replace(/^dr\.?\s+/i,""));
  if(nameKey.length<2||!/[\p{L}]/u.test(nameKey)||name.length>180||designation.length>180||hospital.length>180||city.length>120||locality.length>120||
    (experience&&!/^(?:[0-7]?\d(?:\.\d)?|80(?:\.0)?)$/.test(experience))) return "Review the doctor name, professional details and experience (0–80 years).";
  let changed=false;
  try {
    const db=await database();
    changed=await db.transaction(async(sql)=>{
      const result=await sql.query(`UPDATE doctors SET full_name=$2,name_key=$3,experience=$4,designation=$5,hospital_name=$6,city=$7,locality=$8,
        updated_at=clock_timestamp() WHERE id=$1 AND profile_status='unclaimed' RETURNING id`,
        [id,name,nameKey,experience||null,designation||null,hospital||null,city||null,locality||null]);
      if(!result.rows.length) return false;
      await audit(sql,viewer.id,"doctor.professional_details_updated",id);
      return true;
    });
  } catch { return "Medfolio could not update the doctor record."; }
  if(!changed) return "Only unclaimed doctor records can be edited here.";
  revalidatePath("/admin/doctors");
  revalidatePath("/admin/doctors/"+id);
  redirect("/admin/doctors/"+id);
}
