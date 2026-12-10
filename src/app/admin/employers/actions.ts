"use server";

import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/auth";
import { addEmployerCredits, addRecruiter, setCandidateVisibility, updateEmployerPlan, updateOrganization, updateRecruiter } from "@/lib/employer-admin";

async function change(
  form:FormData,
  action:(id:string,form:FormData,admin:string)=>Promise<string>,
) {
  const viewer = await requireViewer("manageEmployers");
  const id = String(form.get("organizationId") ?? "");
  const error = await action(id,form,viewer.id);
  if (!error) {
    revalidatePath("/admin/employers");
    revalidatePath("/admin/employers/"+id);
  }
  return error;
}
export async function organizationStatus(_state:string,form:FormData) {
  return change(form,(id,data,admin)=>updateOrganization(id,String(data.get("status") ?? ""),admin));
}
export async function savePlan(_state:string,form:FormData) {
  return change(form,updateEmployerPlan);
}
export async function topUpCredits(_state:string,form:FormData) {
  return change(form,addEmployerCredits);
}
export async function inviteRecruiter(_state:string,form:FormData) {
  return change(form,addRecruiter);
}
export async function saveRecruiter(_state:string,form:FormData) {
  return change(form,updateRecruiter);
}
export async function shareCandidate(_state:string,form:FormData) {
  const viewer = await requireViewer("manageEmployers");
  const id = String(form.get("candidateId") ?? "");
  const kind = String(form.get("kind") ?? "");
  const visible = form.get("enable")==="yes";
  if (visible && form.get("permission")!=="on") return "Confirm that the candidate has agreed to share their profile and contact details with recruiters.";
  const error = await setCandidateVisibility(kind,id,visible,viewer.id);
  if (!error) {
    revalidatePath("/admin/students");
    revalidatePath("/admin/doctors/" + id);
  }
  return error;
}
