import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Brand } from "@/components/brand";
import { getViewer } from "@/lib/auth";
import LoginForm from "./form";

export const metadata: Metadata={title:"Admin sign-in",robots:{index:false,follow:false}};

export default async function LoginPage() {
  if (await getViewer()) redirect("/admin/dashboard");
  return <main id="main-content" className="login-shell">
    <div className="login-panel"><Brand/><LoginForm/><Link className="inline-link" href="/">Back to Medfolio</Link></div>
    <aside className="login-art"><h1>Medical careers.<br/>A clearer view.</h1><p>Medfolio administration</p></aside>
  </main>;
}
