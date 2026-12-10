import Link from "next/link";
import { ClipboardList, Download } from "lucide-react";
import { AdminTitle } from "@/components/admin";
import { requireViewer } from "@/lib/auth";
import { UploadForm } from "./forms";

export default async function Workbook() {
  await requireViewer("import");
  return <><AdminTitle title="Import doctors" text="Upload an Excel workbook or CSV and review the results before records enter the directory.">
    <div className="actions"><Link className="button outline" href="/admin/doctors/import-history"><ClipboardList size={16}/> Import history</Link>
      <a className="button outline" href="/admin/doctors/import/template"><Download size={16}/> Excel template</a></div></AdminTitle>
    <div className="stack"><div className="notice">Imported profiles stay private in the administration workspace. Format mobile and registration numbers as text to preserve leading zeros.</div><UploadForm/></div></>;
}
