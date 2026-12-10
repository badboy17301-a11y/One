import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { getSession } from "@/lib/session";
import { WorkspaceHeader } from "@/components/workspace";
import { findModule, type Workspace } from "@/lib/modules";

export default async function Operations({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const [{ db, user, staff }, { q, page }] = await Promise.all([getSession(), searchParams]);
  if (!staff) notFound();
  const search = (q ?? "").trim().slice(0, 80);
  const offset = Math.min(50000, Math.max(0, (Number.parseInt(page || "1", 10) || 1) - 1) * 24);
  const query = db.from("workspaces").select("id,name,kind,reference_no", { count: "exact" }).order("created_at", { ascending: false }).range(offset, offset + 23);
  const type = search === "#organization" ? "organization" : search === "#individual" ? "personal" : null;
  const [spaces, queue] = await Promise.all([
    type ? query.eq("kind",type) : search ? query.ilike("name", "%" + search.replace(/[\\%_]/g, "\\$&") + "%") : query,
    db.from("work_items").select("id,title,workspace_id,kind,status,due_at,reference_no").in("status", ["Submitted","Open","Proof submitted","Ready for review"]).order("created_at", { ascending: true }).limit(20),
  ]);
  if (spaces.error || queue.error) throw Error("Could not load operations");
  const count = spaces.count ?? 0;
  return <><WorkspaceHeader email={user.email} staff={staff} />
    <main className="directory operations-directory stack">
      <div><p className="eyebrow">Nexovanta operations</p><h1>Delivery desk</h1><p>Review incoming work and manage customer delivery across workspaces.</p></div>
      <nav className="page-actions" aria-label="Operations tools">
        <Link className="button primary" href="/operations/track">Track a reference</Link>
        <Link className="button secondary" href="/operations/customers">Customer accounts</Link>
        {staff === "super_admin" && <Link className="button secondary" href="/operations/team">Staff access</Link>}
      </nav>
      <div className="operations-grid">
        <section className="panel stack">
          <h2>Needs attention</h2>
          {queue.data.length ? <ul className="record-list">{queue.data.map((item) => <li key={item.id}>
            <Link className="record" href={"/operations/" + item.workspace_id + "/" + item.kind + "/" + item.id}>
              <div><strong>{item.title}</strong><p>{item.reference_no} · {findModule(item.kind)?.label}</p></div><span className="badge">{item.status}</span>
            </Link>
          </li>)}</ul> : <p>No items in the attention queue.</p>}
        </section>
        <section className="panel stack">
          <h2>Customer workspaces</h2><nav className="split" aria-label="Filter workspace type"><Link className="text-link" href="/operations">All</Link><Link className="text-link" href="/operations?q=%23organization">Organizations</Link><Link className="text-link" href="/operations?q=%23individual">Individuals</Link></nav><form className="search-form"><label>Search by name<input name="q" defaultValue={type ? "" : search} maxLength={80} /></label><button className="button secondary self-end">Search</button></form>
          <ul className="record-list">{(spaces.data as Workspace[]).map((space) => <li key={space.id}>
            <Link className="record" href={"/operations/" + space.id}><div><strong>{space.name}</strong><p>{space.kind === "organization" ? "Organization" : "Individual"} · {space.reference_no}</p></div><ArrowUpRight size={17} /></Link>
          </li>)}</ul>
          {count === 0 && <p>No workspaces found.</p>}
          <nav className="split" aria-label="Workspace pages">
            {offset > 0 && <Link className="button secondary" href={{ query: { q: search, page: Math.floor(offset / 24) } }}>Previous</Link>}
            {offset + 24 < count && <Link className="button secondary" href={{ query: { q: search, page: Math.floor(offset / 24) + 2 } }}>Next</Link>}
          </nav>
        </section>
      </div>
    </main></>;
}
