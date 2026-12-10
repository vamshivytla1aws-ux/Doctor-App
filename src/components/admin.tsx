import { type ReactNode } from "react";

const tones: Record<string,string> = { warning:"warning", possible:"warning", processing:"warning", invalid:"error", failed:"error", duplicate:"error", unclaimed:"neutral", draft:"neutral", mapping:"neutral", cancelled:"neutral", archived:"neutral", skipped:"neutral", rolled_back:"neutral" };

export function Status({ value }: {value:string}) {
  const tone=Object.hasOwn(tones,value)?tones[value]:null;
  return <span className={"tag"+(tone?" tag-"+tone:"")}>{value.replaceAll("_"," ").replace(/^./,c=>c.toUpperCase())}</span>;
}
export function AdminTitle({title,text,children}: {title:string;text:string;children?:ReactNode}) {
  return <header className="admin-heading"><div><h1>{title}</h1><p>{text}</p></div>{children}</header>;
}
export function Stats({values}: {values:[string,number][]}) {
  return <div className="stats">{values.map(([label,value])=><div className="stat" key={label}><strong>{new Intl.NumberFormat("en-IN").format(value)}</strong>{label}</div>)}</div>;
}
