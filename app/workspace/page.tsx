import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowUpRight, Building2, ClipboardList, UserRound } from "lucide-react";
import { getSession } from "@/lib/session";
import type { Workspace } from "@/lib/modules";
import { Feedback, WorkspaceHeader } from "@/components/workspace";
import { createOrganization } from "./actions";

export default async function Workspaces({ searchParams }: { searchParams: Promise<{ start?: string; error?: string }> }) {
  const [{ db, user, staff }, search] = await Promise.all([getSession(), searchParams]);
  const { data: personal, error: provisionError } = await db.rpc("create_workspace", { workspace_name: "", workspace_kind: "personal" });
  if (provisionError || !personal) throw Error("Could not initialize the personal workspace");
  if (search.start === "requests") redirect("/workspace/" + personal + "/requests#create");
  const { data, error } = await db.from("workspace_members").select("role, workspaces(id,name,kind)").eq("user_id", user.id).order("created_at");
  if (error) throw Error("Could not load workspaces");
  return <><WorkspaceHeader email={user.email} staff={staff} />
    <main className="directory stack">
      <div><p className="eyebrow">Customer portal</p><h1>My workspaces</h1><p>Open your personal workspace or manage technology for an organization.</p></div>
      <Feedback error={search.error} />
      <div className="workspace-card-grid">
        {staff && <Link className="panel stack operation-entry" href="/operations">
          <span className="icon-box"><ClipboardList size={20} /></span>
          <div><h2>Operations</h2><p>{staff === "admin" ? "Administrator" : "Operator"}</p></div>
          <span className="text-link split">Open delivery desk <ArrowUpRight size={15} /></span>
        </Link>}
        {data.map((entry) => {
          const space = entry.workspaces as unknown as Workspace;
          const Icon = space.kind === "organization" ? Building2 : UserRound;
          return <Link key={space.id} className="panel stack hover:border-teal-500" href={"/workspace/" + space.id}>
            <span className="icon-box"><Icon size={20} /></span><div><h2>{space.name}</h2><p className="capitalize">{entry.role}</p></div>
            <span className="text-link split">Open workspace <ArrowUpRight size={15} /></span>
          </Link>;
        })}
      </div>
      <section className="panel stack"><div><h2>Create an organization</h2><p className="mt-2">Keep your organization’s records and team access in one workspace.</p></div>
        <form className="form-grid" action={createOrganization}><label>Organization name<input name="name" minLength={2} maxLength={120} required /></label>
          <button className="button primary">Create organization</button></form>
      </section>
      <section className="panel stack"><h2>Your account ID</h2><p>Share this ID with an organization owner so they can add you to their workspace.</p><code className="break-all">{user.id}</code></section>
    </main></>;
}
