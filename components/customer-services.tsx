import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { serviceFields, type Service } from "@/lib/customer";
import type { getScope } from "@/lib/session";

type Scope = Awaited<ReturnType<typeof getScope>>;

export async function ServiceChoices({ scope, compact = false }: { scope: Scope; compact?: boolean }) {
  const query = scope.db.from("service_catalog").select(serviceFields).eq("active",true).order("display_order");
  const { data,error } = await (compact ? query.in("slug",["it-support","networks","software"]) : query);
  if (error) throw Error("Could not load services");
  return <div className={compact ? "dashboard-shortcuts" : "service-grid"}>
    {(data as Service[]).map(service => {
      const kind = service.slug === "it-support" ? "tickets" : "requests";
      const href = scope.base + "/" + kind + "?service=" + service.slug + "#create";
      return compact
        ? <Link key={service.id} className="button secondary" href={href}>{service.name}</Link>
        : <Link key={service.id} href={href} className="panel stack service-card">
            <p className="eyebrow">{service.reference_no}</p>
            <div><h2>{service.name}</h2><p className="mt-2">{service.description}</p></div>
            <span className="text-link split">{kind === "tickets" ? "Start a ticket" : "Start a request"} <ArrowUpRight size={16} /></span>
          </Link>;
    })}
  </div>;
}
