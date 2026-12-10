import Link from "next/link";
import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { isReference, type CustomerProfile } from "@/lib/customer";
import { WorkspaceHeader } from "@/components/workspace";

export default async function Customers({ searchParams }: { searchParams: Promise<{q?: string; page?: string}> }) {
  const [{ db, user, staff }, search] = await Promise.all([getSession(),searchParams]);
  if (!staff) notFound();
  const q = typeof search.q === "string" ? search.q.trim().slice(0,100) : "";
  const page = Math.min(2000,Math.max(1,Number.parseInt(search.page || "1",10) || 1));
  const profiles = db.from("customer_profiles").select("user_id,reference_no,full_name,email,phone,account_type,city,country",{count:"exact"})
    .not("verified_at","is",null).order("created_at",{ascending:false}).order("user_id").range((page-1)*24,page*24-1);
  if (isReference(q)) profiles.eq("reference_no",q.toUpperCase());
  else if (q) profiles.ilike(q.includes("@") ? "email" : "full_name","%" + q.replace(/[\\%_]/g,"\\$&") + "%");
  const { data,count,error } = await profiles;
  if (error) throw Error("Could not load customers");
  const people = data as CustomerProfile[];
  const memberQuery = people.length ? db.from("workspace_members").select("user_id,role,workspaces(id,name,kind,reference_no)")
    .in("user_id",people.map(x=>x.user_id)) : Promise.resolve({data:[],error:null});
  const memberships = await memberQuery;
  if (memberships.error) throw Error("Could not load customer workspaces");
  return <><WorkspaceHeader email={user.email} staff={staff} />
    <main className="directory stack">
      <div><p className="eyebrow">Operations</p><h1>Customer accounts</h1><p>Find verified people and see the personal and organization workspaces they belong to.</p></div>
      <div className="split"><Link className="button secondary" href="/operations">Organization and personal workspaces</Link><Link className="button secondary" href="/operations/track">Track a reference</Link></div>
      <form className="panel search-form"><label>Name, email or account number<input name="q" type="search" defaultValue={q} maxLength={100} /></label><button className="button primary">Search</button></form>
      <div className="stack">
        {people.map(person=><section className="panel stack" key={person.user_id}>
          <div><p className="eyebrow">{person.reference_no}</p><h2 className="mt-2">{person.full_name || person.email || "Customer account"}</h2>
            <p>{person.account_type === "organization" ? "Organization contact" : "Individual customer"}</p></div>
          <p className="copy">{[person.email,person.phone,person.city,person.country].filter(Boolean).join(" · ")}</p>
          <div className="split">{(memberships.data ?? []).filter(m=>m.user_id===person.user_id).map(m=>{
            const space=m.workspaces as unknown as {id:string;name:string;reference_no:string} | null;
            return space && <Link className="button secondary" href={"/operations/" + space.id} key={space.id}>{space.name} ({space.reference_no})</Link>;
          })}</div>
        </section>)}
        {!people.length && <p>No matching verified accounts.</p>}
      </div>
      <nav className="split" aria-label="Account pages">
        {page>1 && <Link className="button secondary" href={{query:{q,page:page-1}}}>Previous</Link>}
        {(count ?? 0)>page*24 && <Link className="button secondary" href={{query:{q,page:page+1}}}>Next</Link>}
      </nav>
    </main></>;
}
