import { database } from "@/lib/db";

export const dynamic="force-dynamic";
export async function GET() {
  try {
    const db=await database();
    await db.query("SELECT id FROM master_values LIMIT 1");
    return Response.json({status:"ok"},{headers:{"Cache-Control":"no-store"}});
  } catch {
    return Response.json({status:"unavailable"},{status:503,headers:{"Cache-Control":"no-store"}});
  }
}
