import { getViewer } from "@/lib/auth";
import { allows } from "@/lib/identity";
import { fieldLabels } from "@/lib/doctor-import-fields";
import { workbookTemplate } from "@/lib/workbook";

export async function GET() {
  const viewer=await getViewer();
  if (!viewer||!allows(viewer,"import")) return new Response("Restricted",{status:403});
  const bytes=await workbookTemplate(Object.values(fieldLabels));
  return new Response(bytes.buffer,{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","Content-Disposition":"attachment; filename=medfolio-doctor-template.xlsx","Cache-Control":"private, no-store"}});
}
