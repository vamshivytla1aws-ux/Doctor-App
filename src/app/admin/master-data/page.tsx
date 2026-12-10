import Link from "next/link";
import { AdminTitle, Status } from "@/components/admin";
import { ActionForm } from "@/components/action-form";
import { requireViewer } from "@/lib/auth";
import { masterData } from "@/lib/db";
import { param, type Params } from "@/lib/directory";
import { saveMaster } from "../catalog-actions";

const kinds=[["district","Districts"],["qualification","Qualifications"],["specialty","Specializations"]];

export default async function MasterData({searchParams}: {searchParams:Promise<Params>}) {
  await requireViewer("catalog");
  const params=await searchParams;
  const kind=kinds.find(([k])=>k===param(params,"kind"))?.[0]??"district";
  const entries=(await masterData()).filter(x=>x.kind===kind);
  const edit=entries.find(x=>x.id===param(params,"edit"));
  return <><AdminTitle title="Master data" text="Manage district, qualification and specialization values used by the import wizard."/>
    <div className="stack"><div className="picker">{kinds.map(([key,label])=><Link className="button outline" aria-current={key===kind?"page":undefined} key={key} href={"/admin/master-data?kind="+key}>{label}</Link>)}</div>
    <ActionForm key={edit?.id??kind} action={saveMaster} label={edit?"Save changes":"Add master value"} className="panel form-grid">
      <h2 className="full">{edit?"Edit "+edit.name:"Add "+kind}</h2>
      <input type="hidden" name="kind" value={kind}/>{edit&&<input type="hidden" name="id" value={edit.id}/>}
      <label className="field">Name<input name="name" required defaultValue={edit?.name} maxLength={100}/></label>
      <label className="field">Aliases <small>Comma-separated alternative spellings</small><input name="aliases" defaultValue={edit?.aliases.join(", ")} maxLength={1500}/></label>
      {edit&&<label className="check full"><input type="checkbox" name="active" defaultChecked={edit.active}/> Active</label>}
    </ActionForm>
    <div className="table-scroll"><table><thead><tr><th>Name</th><th>Aliases</th><th>Status</th><th>Action</th></tr></thead><tbody>{entries.map(x=>
      <tr key={x.id}><td>{x.name}</td><td>{x.aliases.join(", ")||"—"}</td><td><Status value={x.active?"active":"archived"}/></td>
      <td><Link className="text-link" href={"/admin/master-data?kind="+kind+"&edit="+x.id}>Edit</Link></td></tr>)}</tbody></table></div>
    </div></>;
}
