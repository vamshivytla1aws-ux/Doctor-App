"use client";
import { useActionState } from "react";

export function ActionForm({action,children,className="stack",label,style="primary"}:{
  action:(state:string,form:FormData)=>Promise<string>;children:React.ReactNode;className?:string;label:string;style?:string;
}) {
  const [error,submit,pending]=useActionState(action,"");
  return <form action={submit} className={className}>{children}
    {error&&<p className="error full" role="alert">{error}</p>}
    <div className="full"><button suppressHydrationWarning className={"button "+style} disabled={pending}>{pending?"Saving…":label}</button></div>
  </form>;
}
