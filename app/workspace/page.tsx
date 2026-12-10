import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Building2, ClipboardList, UserRound } from "lucide-react";
import { getSession } from "@/lib/session";
import type { Workspace } from "@/lib/modules";
import { staffLabels } from "@/lib/customer";
import { Feedback, WorkspaceHeader } from "@/components/workspace";
import { createOrganization } from "./actions";

export default async function Workspaces({ searchParams }: { searchParams: Promise<{ start?: string; error?: string; open?: string }> }) {
  const [{ db, user, staff }, search] = await Promise.all([getSession(), searchParams]);
  const { data: personal, error: provisionError } = await db.rpc("create_workspace", { workspace_name: "", workspace_kind: "personal" });
  if (provisionError || !personal) throw Error("Could not initialize the personal workspace");
  if (search.start === "requests") redirect("/workspace/" + personal + "/services");
  const [members, profile] = await Promise.all([
    db.from("workspace_members").select("role, workspaces(id,name,kind,reference_no)").eq("user_id",user.id).order("created_at"),
    db.from("customer_profiles").select("reference_no,account_type").eq("user_id",user.id).single(),
  ]);
  if (members.error || profile.error) throw Error("Could not load workspaces");
  const data = members.data;
  if (search.open === "dashboard") {
    if (profile.data.account_type === "organization") {
      const organization = data.map(entry=>entry.workspaces as unknown as Workspace).find(space=>space.kind==="organization");
      if (organization) redirect("/workspace/" + organization.id);
    } else {
      redirect("/workspace/" + personal);
    }
  }
  return <><WorkspaceHeader email={user.email} staff={staff} />
    <main className="directory stack">
      <div><p className="eyebrow">Customer portal</p><h1>My workspaces</h1><p>Open your personal workspace or manage technology for an organization.</p></div>
      <Feedback error={search.error} />
      <div className="workspace-card-grid">
        {staff && <Link className="panel stack operation-entry" href="/operations">
          <span className="icon-box"><ClipboardList size={20} /></span>
          <div><h2>Operations</h2><p>{staffLabels[staff]}</p></div>
          <span className="text-link split">Open delivery desk <ArrowUpRight size={15} /></span>
        </Link>}
        {data.map((entry) => {
          const space = entry.workspaces as unknown as Workspace;
          const Icon = space.kind === "organization" ? Building2 : UserRound;
          return <Link key={space.id} className="panel stack hover:border-teal-500" href={"/workspace/" + space.id}>
            <span className="icon-box"><Icon size={20} /></span><div><h2>{space.name}</h2><p className="capitalize">{entry.role} · {space.reference_no}</p></div>
            <span className="text-link split">Open workspace <ArrowUpRight size={15} /></span>
          </Link>;
        })}
      </div>
      <section className="panel stack"><div><h2>Create an organization</h2><p className="mt-2">Keep your organization’s records and team access in one workspace.</p></div>
        <form className="form-grid" action={createOrganization}><label>Organization name<input name="name" minLength={2} maxLength={120} required /></label>
          <button className="button primary">Create organization</button></form>
      </section>
      <section className="panel stack"><h2>Your account reference</h2><p>Share this number with an organization owner so they can add you to their workspace.</p><code className="break-all">{profile.data.reference_no}</code><Link className="text-link" href="/workspace/profile">Edit your profile</Link></section>
    </main></>;
}
