"use server";

import { revalidatePath } from "next/cache";
import { requireViewer } from "@/lib/auth";
import { reviewAndRouteEnrollment } from "@/lib/enrollment";

export async function routeEnrollment(_state: string, form: FormData) {
  const viewer = await requireViewer("reviewEnrollments");
  const error = await reviewAndRouteEnrollment(String(form.get("id") ?? ""), viewer.id);
  if (error) return error;
  revalidatePath("/admin/enrollments");
  revalidatePath("/admin/students");
  revalidatePath("/admin/doctors");
  return "";
}
