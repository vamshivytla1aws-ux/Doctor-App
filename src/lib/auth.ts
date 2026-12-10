import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { allows, lookupViewer, type Permission } from "./identity";

export const cookieName = "medfolio_session";
export const getViewer = cache(async () => lookupViewer((await cookies()).get(cookieName)?.value));

export async function requireViewer(permission: Permission) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (!allows(viewer, permission)) notFound();
  return viewer;
}
