import type { Metadata } from "next";
import { Search } from "lucide-react";
import { Empty, HospitalCard, Intro, Pager } from "@/components/public";
import { hospitalTypes, listHospitals, listHref, type Params } from "@/lib/directory";
import { masterData } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Hospital directory" };

export default async function Hospitals({searchParams}: {searchParams:Promise<Params>}) {
  const params=await searchParams;
  const [results,masters]=await Promise.all([listHospitals(params),masterData()]);
  const { records,q,district,type,verified,total,page,pages }=results;
  return <div className="wrap inner-page"><Intro eyebrow="Hospital directory" title="Explore hospitals in Telangana.">Find hospital branches by district, city or locality.</Intro>
    <form className="searchbar" action="/hospitals">
      <label className="field">Hospital or locality<input name="q" defaultValue={q} placeholder="Name, city or locality"/></label>
      <label className="field">District<select name="district" defaultValue={district}><option value="">All districts</option>{masters.filter(x=>x.kind==="district"&&x.active).map(x=><option value={x.slug} key={x.id}>{x.name}</option>)}</select></label>
      <label className="field">Facility type<select name="type" defaultValue={type}><option value="">All facility types</option>{hospitalTypes.map(x=><option key={x}>{x}</option>)}</select></label>
      <label className="check"><input type="checkbox" name="verified" value="yes" defaultChecked={verified}/>Verified only</label>
      <button className="button primary"><Search size={17}/> Find hospitals</button>
    </form>
    <p className="result-count">{total} {total===1?"branch":"branches"}</p>
    {records.length?<div className="listing-grid">{records.map(hospital=><HospitalCard key={hospital.id} hospital={hospital}/>)}</div>:
      <Empty title="No branches found" text="Published branches matching your search will appear here." href="/locations" action="Explore locations"/>}
    <Pager page={page} pages={pages} href={p=>listHref("/hospitals",{q,district,type,verified:verified?"yes":undefined,page:p})}/>
  </div>;
}
