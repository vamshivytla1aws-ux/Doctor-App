import Link from "next/link";
import { notFound } from "next/navigation";
import { Intro } from "@/components/public";
import { requireRecruiter } from "@/lib/employer-auth";
import { candidateKind, unlockedContact } from "@/lib/employer-sourcing";

export default async function EmployerProfile({params}:{params:Promise<{kind:string;id:string}>}) {
  const recruiter = await requireRecruiter();
  const {kind,id} = await params;
  const parsed = candidateKind.safeParse(kind);
  const candidate = parsed.success ? await unlockedContact(recruiter,parsed.data,id) : null;
  if (!candidate) notFound();
  return <div className="wrap inner-page employer-account stack">
    <Link className="text-link" href="/employer/dashboard?view=shortlist">Open shortlist</Link>
    <Intro title={candidate.full_name}>{candidate.career_stage}</Intro>
    <dl className="panel kv">
      {([["Qualification",candidate.qualification],["Specialization",candidate.specialty],["Preferred district",candidate.preferred_district],
        ["Designation",candidate.designation],["Institution",candidate.institution],["Graduation year",candidate.graduation_year],
        ["Available from",candidate.available_from ? new Intl.DateTimeFormat("en-IN",{dateStyle:"medium",timeZone:"UTC"}).format(new Date(candidate.available_from)) : null],
        ["Notice period",candidate.notice_period],
        ["Experience",candidate.experience ? candidate.experience+" years" : null],["Email",candidate.email],
        ["Phone",candidate.mobile]] as const).filter(([,value])=>value).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
    </dl>
  </div>;
}
