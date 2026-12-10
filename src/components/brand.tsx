import Link from "next/link";
import Image from "next/image";
import { brand } from "@/lib/brand";

export function Brand() {
  return <Link className="brand" href="/" aria-label={brand.name + " homepage"}><Image src="/mark.svg" alt="" width={34} height={34} priority/><span>{brand.name}</span></Link>;
}
