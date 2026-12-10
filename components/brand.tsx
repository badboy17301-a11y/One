import Link from "next/link";
import { Layers3 } from "lucide-react";

export function Brand() {
  return <Link className="brand" href="/" aria-label="Nexovanta home"><span className="brand-mark"><Layers3 size={20} strokeWidth={2.3} /></span> Nexovanta<span className="brand-dot">.</span></Link>;
}
