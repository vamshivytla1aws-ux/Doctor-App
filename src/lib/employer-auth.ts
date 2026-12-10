import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { employerCookie, recruiterForSession } from "./employer-identity";

export async function requireRecruiter() {
  const recruiter = await recruiterForSession((await cookies()).get(employerCookie)?.value);
  if (!recruiter) redirect("/employer");
  return recruiter;
}
