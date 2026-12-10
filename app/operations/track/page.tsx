import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Search } from "lucide-react";
import { getSession } from "@/lib/session";
import { isReference } from "@/lib/customer";
import { findModule, formatDate, money } from "@/lib/modules";
import { WorkspaceHeader } from "@/components/workspace";

export default async function Track({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const [{ db, user, staff }, { q }] = await Promise.all([getSession(), searchParams]);
  if (!staff) notFound();
  const input = typeof q === "string" ? q.trim().slice(0, 38).toUpperCase() : "";
  let result: { title: string; type: string; details: string[]; href?: string } | undefined;
  if (isReference(input)) {
    const prefix = input.split("-")[1];
    if (prefix === "USR") {
      const { data, error } = await db.from("customer_profiles").select("full_name,email,phone,account_type,city,country").eq("reference_no", input).maybeSingle();
      if (error) throw Error("Could not search accounts");
      if (data) result = { title: data.full_name || data.email || "Account", type: data.account_type === "organization" ? "Organization contact" : "Individual account",
        details: [data.email,data.phone,[data.city,data.country].filter(Boolean).join(", ")].filter(Boolean) as string[], href: "/operations/customers?q=" + input };
    } else if (["ORG","IND"].includes(prefix)) {
      const { data, error } = await db.from("workspaces").select("id,name,kind,created_at").eq("reference_no",input).maybeSingle();
      if (error) throw Error("Could not search workspaces");
      if (data) result = { title: data.name, type: data.kind === "organization" ? "Organization" : "Personal workspace",
        details: ["Created " + formatDate(data.created_at)], href: "/operations/" + data.id };
    } else if (prefix === "SVC") {
      const { data, error } = await db.from("service_catalog").select("id,reference_no,slug,name,description,active").eq("reference_no",input).maybeSingle();
      if (error) throw Error("Could not search services");
      if (data) result = { title: String(data.name), type: "Service", details: [String(data.description), data.active ? "Available" : "Unavailable"] };
    } else {
      const { data, error } = await db.from("work_items").select("id,title,kind,status,workspace_id,created_at,amount,currency,workspaces(name,reference_no)").eq("reference_no",input).maybeSingle();
      if (error) throw Error("Could not search records");
      if (data) {
        const workspace = data.workspaces as unknown as { name: string; reference_no: string } | null;
        result = { title: data.title, type: findModule(data.kind)?.label ?? "Record",
          details: [data.status, workspace && workspace.name + " (" + workspace.reference_no + ")", money(data), "Created " + formatDate(data.created_at)].filter(Boolean) as string[],
          href: "/operations/" + data.workspace_id + "/" + data.kind + "/" + data.id };
      }
    }
  }
  return <><WorkspaceHeader email={user.email} staff={staff} />
    <main className="directory stack">
      <div><p className="eyebrow">Operations</p><h1>Track a reference</h1><p>Enter the number a customer gave you to open their account, workspace or record.</p></div>
      <section className="panel stack">
        <form className="search-form"><label>Reference number<input name="q" type="search" maxLength={38} placeholder="NX-TKT-000123" defaultValue={input} required /></label>
          <button className="button primary"><Search size={16} /> Find record</button>
        </form>
        {input && !result && <p role="status">{isReference(input) ? "No record matches that reference." : "Enter a complete reference such as NX-TKT-000123."}</p>}
      </section>
      {result && <section className="panel stack">
        <div><p className="eyebrow">{input}</p><h2 className="mt-2">{result.title}</h2><p>{result.type}</p></div>
        <ul className="timeline">{result.details.map((line) => <li key={line} className="copy">{line}</li>)}</ul>
        {result.href && <Link className="button secondary" href={result.href}>Open {result.type.toLowerCase()} <ArrowRight size={16} /></Link>}
      </section>}
    </main></>;
}
