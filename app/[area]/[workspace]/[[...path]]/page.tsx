import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, Download, FileText, Plus } from "lucide-react";
import { getScope } from "@/lib/session";
import { canAudit, isReference, serviceFields, type Service } from "@/lib/customer";
import { ServiceChoices } from "@/components/customer-services";
import { OrganizationProfile } from "@/components/organization-profile";
import { findModule, formatDate, isId, isInternal, money, type Module, type WorkItem } from "@/lib/modules";
import { Feedback, RecordList, WorkspaceHeader, WorkspaceNav } from "@/components/workspace";
import { addNote, changeMember, createItem, editItem, updateStatus, uploadFile } from "@/app/workspace/actions";

type Scope = Awaited<ReturnType<typeof getScope>>;
type Event = {
  id: number; item_id: string | null; event: string; from_status: string | null; to_status: string | null;
  created_at: string; actor_id?: string | null; work_items?: { kind: string; title: string; reference_no: string } | null;
};
type Query = { error?: string; saved?: string; page?: string; q?: string; service?: string; related?: string };

const eventFields = "id,item_id,event,from_status,to_status,created_at,work_items(kind,title,reference_no)";
const amountKinds = ["quotations", "payments", "orders"];
const fileKinds = ["documents", "contracts", "quotations", "payments"];

function Timeline({ events, base, audit = false }: { events: Event[]; base: string; audit?: boolean }) {
  return events.length ? <ol className="timeline">{events.map((event) => <li key={event.id}>
    <strong>{event.event}</strong>
    {event.work_items && event.item_id && <p><Link className="text-link" href={base + "/" + event.work_items.kind + "/" + event.item_id}>{event.work_items.reference_no} · {event.work_items.title}</Link></p>}
    {event.to_status && <p>{event.from_status && event.from_status !== event.to_status && event.from_status + " → "}{event.to_status}</p>}
    <p className="dim">{formatDate(event.created_at)}</p>
    {audit && <p className="dim break-all">Actor {event.actor_id || "system"}</p>}
  </li>)}</ol> : <p>No activity to show.</p>;
}

function Heading({ eyebrow, title, copy, children }: { eyebrow: string; title: string; copy?: string; children?: React.ReactNode }) {
  return <div className="page-heading"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{copy && <p>{copy}</p>}</div>{children}</div>;
}

const requiredActions: Record<string, [string, string][]> = {
  quotations: [["Issued","Review the quotation"]],
  contracts: [["Sent for review","Review the contract"]],
  payments: [["Awaiting payment","Submit payment proof"],["Correction required","Update your payment proof"]],
  projects: [["Ready for acceptance","Review project completion"]],
  milestones: [["Ready for review","Review the milestone"]],
  tickets: [["Waiting on customer","Reply to the support team"]],
};
const actionFilter = Object.entries(requiredActions).flatMap(([kind, states]) =>
  states.map(([status]) => 'and(kind.eq.' + kind + ',status.eq."' + status + '")')).join(",");

async function Overview({ scope, events }: { scope: Scope; events: Event[] }) {
  const { db, space, base, operations } = scope;
  const count = (kind: string, states: string[]) => db.from("work_items").select("id", { head: true, count: "exact" })
    .eq("workspace_id", space.id).eq("kind", kind).in("status", states);
  const recentQuery = db.from("work_items").select("*").eq("workspace_id", space.id).order("created_at", { ascending: false }).limit(8);
  const actionQuery = db.from("work_items").select("id,kind,title,status,reference_no",{count:"exact"})
    .eq("workspace_id",space.id).or(actionFilter).order("updated_at",{ascending:false}).limit(8);
  const meetingQuery = db.from("work_items").select("*").eq("workspace_id",space.id).eq("kind","meetings")
    .eq("status","Scheduled").gte("due_at",new Date().toISOString()).order("due_at").limit(4);
  const [requests, projects, tickets, recent, actions, meetings] = await Promise.all([
    count("requests", ["Submitted","Assessing","Scoped","In progress"]),
    count("projects", ["Active","On hold","Ready for acceptance"]),
    count("tickets", ["Open","Acknowledged","Investigating","Waiting on customer"]),
    operations ? recentQuery : recentQuery.not("kind", "in", "(orders,vendors,talent,partners,assignments)").neq("status", "Draft"),
    operations ? null : actionQuery,
    meetingQuery,
  ]);
  if ([requests,projects,tickets,recent,actions,meetings].some(result => result?.error)) throw Error("Could not load the workspace overview");
  return <>
    <Heading eyebrow={space.reference_no} title={space.name} copy="Track requests, support tickets and project progress.">
      {scope.canWrite && <Link href={base + (operations ? "/requests#create" : "/services")} className="button primary"><Plus size={17} /> New request</Link>}
    </Heading>
    <div className="summary-grid">
      {[[requests.count, "Open requests", "requests"], [projects.count, "Active projects", "projects"], [tickets.count, "Open tickets", "tickets"]].map(([total, label, path]) =>
        <Link key={path} className="panel hover:border-teal-500" href={base + "/" + path}><strong>{total ?? 0}</strong><p>{label}</p></Link>)}
    </div>
    <div className="stack">
      {!operations && <section className="panel stack action-panel">
        <div className="split justify-between"><h2>Action required</h2>{!!actions?.count && <span className="badge">{actions.count} pending</span>}</div>
        {actions?.data?.length ? <ul className="record-list">{actions.data.map(item => <li key={item.id}>
          <Link href={base + "/" + item.kind + "/" + item.id} className="record">
            <div><strong>{requiredActions[item.kind]?.find(([status])=>status===item.status)?.[1]}</strong><p>{item.reference_no} · {item.title}</p></div>
            <ArrowRight size={17} />
          </Link>
        </li>)}</ul> : <p>No action required right now. Your latest updates appear below.</p>}
        {!!actions?.count && actions.count > 8 && <p className="dim">Showing the 8 most recently updated items.</p>}
      </section>}
      {!operations && scope.canWrite && <section className="panel stack"><h2>What can we help with?</h2><ServiceChoices scope={scope} compact /></section>}
      <div className="departments">
        <section className="panel stack"><h2>Recent work</h2><RecordList records={(recent.data ?? []) as WorkItem[]} base={base} /></section>
        <div className="stack">
          <section className="panel stack"><h2>Latest activity</h2><Timeline events={events} base={base} /><Link className="text-link" href={base + "/activity"}>See all notifications <ArrowRight className="inline" size={15} /></Link></section>
          {!!meetings.data?.length && <section className="panel stack"><h2>Upcoming meetings and site visits</h2>
            <ul className="record-list">{meetings.data.map(item=><li key={item.id}><Link className="record" href={base+"/meetings/"+item.id}><div><strong>{item.title}</strong><p>{formatDate(item.due_at)}</p></div><ArrowRight size={16} /></Link></li>)}</ul>
          </section>}
        </div>
      </div>
      <a className="button secondary" href={"/exports/" + space.id + "?area=" + (operations ? "operations" : "workspace")}><Download size={16} /> Export workspace records</a>
    </div>
  </>;
}
async function Team({ scope, area }: { scope: Scope; area: string }) {
  const { db, space, role } = scope;
  if (space.kind !== "organization") notFound();
  const { data, error } = await db.from("workspace_members").select("user_id,role,created_at").eq("workspace_id", space.id).order("created_at");
  if (error) throw Error("Could not load the organization team");
  return <div className="stack">
    <Heading eyebrow={space.name} title="Organization team" copy="Manage who can access this organization’s technology records." />
    <section className="panel stack">
      <h2>Members</h2>
      <ul className="stack">{data.map((member) => <li className="record flex-wrap" key={member.user_id}>
        <div><p className="text-sm break-all">{member.user_id}{member.user_id === scope.user.id ? " (you)" : ""}</p><span className="badge capitalize">{member.role}</span></div>
        {role === "owner" && member.role !== "owner" && <div className="split">
          <form className="split" action={changeMember.bind(null, area, space.id, "change")}>
            <input type="hidden" name="user" value={member.user_id} />
            <select className="w-auto" name="role" aria-label={"Role for " + member.user_id} defaultValue={member.role}>
              <option value="manager">Manager</option><option value="member">Member</option><option value="viewer">Viewer</option>
            </select><button className="button secondary">Save role</button>
          </form>
          <form action={changeMember.bind(null, area, space.id, "remove")}>
            <input type="hidden" name="user" value={member.user_id} /><button className="button danger">Remove access</button>
          </form>
        </div>}
      </li>)}</ul>
    </section>
    {role === "owner" && <section className="panel stack">
      <h2>Add a member</h2><p>Ask the new member to copy their account reference from My workspaces. Viewers can view records. Members and managers can submit requests and act on shared records. Owners also manage team access.</p>
      <form className="form-grid" action={changeMember.bind(null, area, space.id, "add")}>
        <label>Account reference<input name="user" maxLength={38} placeholder="NX-USR-000123" required /></label>
        <label>Workspace role<select name="role" defaultValue="member"><option value="manager">Manager</option><option value="member">Member</option><option value="viewer">Viewer</option></select></label>
        <button className="button primary">Add member</button>
      </form>
    </section>}
  </div>;
}

async function Activity({ scope, audit }: { scope: Scope; audit: boolean }) {
  if (audit && (!scope.operations || !canAudit(scope.staff))) notFound();
  const query = scope.db.from("workspace_events").select(audit ? eventFields + ",actor_id" : eventFields)
    .eq("workspace_id", scope.space.id).order("id", { ascending: false }).limit(100);
  const { data, error } = await (audit ? query : query.eq("internal", false));
  if (error) throw Error("Could not load activity");
  return <>
    <Heading eyebrow={scope.space.name} title={audit ? "Audit log" : "Notifications"}
      copy={audit ? "Recent changes, actors and record history for this workspace." : "New messages, status changes and workspace activity."} />
    <section className="panel"><Timeline events={data as unknown as Event[]} base={scope.base} audit={audit} /></section>
  </>;
}

async function CreateForm({ scope, area, module, search }: { scope: Scope; area: string; module: Module; search: Query }) {
  const { db, space, operations } = scope;
  const relationKinds = module.kind === "milestones" ? ["projects"] : module.kind === "reviews" ? ["projects", "requests", "tickets"] :
    ["requests","tickets","projects","milestones","quotations","contracts","procurement","hiring","academy","sites"];
  const relatedRequired = ["milestones","reviews","assignments"].includes(module.kind);
  const intake = ["requests","tickets"].includes(module.kind);
  const [relations,catalog,locations] = await Promise.all([
    db.from("work_items").select("id,title,kind,status,reference_no").eq("workspace_id",space.id)
      .in("kind",relationKinds).neq("status","Draft").order("created_at",{ascending:false}).limit(100),
    intake ? db.from("service_catalog").select(serviceFields).eq("active",true).order("display_order") : null,
    intake && space.kind === "organization" ? db.from("work_items").select("id,title,reference_no").eq("workspace_id",space.id)
      .eq("kind","sites").eq("status","Active").order("title",{ascending:true}).limit(100) : null,
  ]);
  if (relations.error || catalog?.error || locations?.error) throw Error("Could not load the request form");
  const data = relations.data;
  const choices = (catalog?.data ?? []) as Service[];
  const related = module.kind === "reviews" ? data.filter(({ kind, status }) =>
    ((kind === "projects" || kind === "requests") && status === "Completed") ||
    (kind === "tickets" && ["Resolved","Closed"].includes(status))) : data;
  const placeholder = module.kind === "requests" ? "Describe the result you need, your location and any timeline constraints." :
    module.kind === "tickets" ? "Describe what happened, who is affected and when it started." :
    module.kind === "payments" ? "Enter the external payment instructions and reference." :
    module.kind === "meetings" ? "Enter an agenda, location or meeting link." :
    module.kind === "sites" ? "Add the site address, contact and any access instructions." :
    module.kind === "assignments" ? "Enter the department, assignee or partner, and their responsibilities." : undefined;
  const title = module.kind === "requests" ? "New service request" : module.kind === "tickets" ? "New support ticket" : "Create record";
  return <section className="panel stack" id="create"><h2>{title}</h2>
    {relatedRequired && !related.length ? <p>No eligible related records are available yet.</p> :
      <form className="form-grid" action={createItem.bind(null, area, space.id, module.kind)}>
        {!!choices.length && <label>Service<select name="service" defaultValue={choices.find(service=>service.slug===search.service)?.id ?? ""}>
          <option value="">Help me choose</option>
          {choices.map(service=><option key={service.id} value={service.id}>{service.name}</option>)}
        </select></label>}
        {!!locations?.data?.length && <label>Organization location<select name="site" defaultValue="">
          <option value="">No saved location</option>
          {locations.data.map(site=><option key={site.id} value={site.id}>{site.title} ({site.reference_no})</option>)}
        </select></label>}
        <label>Title<input name="title" minLength={3} maxLength={160} required /></label>
        <label>Details<textarea name="details" minLength={3} maxLength={8000} placeholder={placeholder} required /></label>
        {!!related.length && <label>{module.kind === "milestones" ? "Project" : "Related record"}
          <select name="parent" required={relatedRequired} defaultValue={related.some(item=>item.id===search.related) ? search.related : ""}>
            <option value="">{module.kind === "milestones" ? "Select a project" : "None"}</option>
            {related.map((item) => <option key={item.id} value={item.id}>{item.reference_no} · {item.title}</option>)}
          </select>
        </label>}
        {(operations || module.kind === "meetings") && <label>{module.kind === "meetings" ? "Meeting time (PKT)" : "Target date and time (PKT)"}<input type="datetime-local" name="due" /></label>}
        {operations && amountKinds.includes(module.kind) && <>
          <label>Amount<input name="amount" inputMode="decimal" placeholder="0.00" required={module.kind === "payments"} maxLength={15} /></label>
          <label>Currency<select name="currency"><option>PKR</option><option>USD</option><option>GBP</option><option>EUR</option></select></label>
        </>}
        <button className="button primary"><Plus size={17} /> Create record</button>
      </form>}
  </section>;
}

async function ModulePage({ scope, area, module, search }: { scope: Scope; area: string; module: Module; search: Query }) {
  const { db, space, base, operations } = scope;
  const page = Math.min(2000, Math.max(1, Number.parseInt(search.page ?? "1", 10) || 1));
  const q = (search.q ?? "").trim().slice(0, 80);
  const query = db.from("work_items").select("*", { count: "exact" }).eq("workspace_id", space.id).eq("kind", module.kind)
    .order("created_at", { ascending: false }).order("id").range((page - 1) * 25, page * 25 - 1);
  if (!operations) query.neq("status", "Draft");
  if (isReference(q)) query.eq("reference_no",q.toUpperCase());
  else if (q) query.ilike("title", "%" + q.replace(/[\\%_]/g, "\\$&") + "%");
  const { data, error, count } = await query;
  if (error) throw Error("Could not load records");
  const canCreate = scope.canWrite && (operations || module.customerCreate);
  return <>
    <Heading eyebrow={space.name} title={module.label} copy={module.description}>
      <div className="page-actions">
        {canCreate && <a className="button primary" href="#create"><Plus size={16} /> New record</a>}
        <a className="button secondary" href={"/exports/" + space.id + "?area=" + area + "&kind=" + module.kind}><Download size={16} /> Export CSV</a>
      </div>
    </Heading>
    <div className={canCreate ? "departments" : "stack"}>
      <section className="panel stack">
        <form className="search-form"><label>Search by title or reference<input name="q" defaultValue={q} maxLength={80} /></label><button className="button secondary self-end">Search</button></form>
        <RecordList records={data as WorkItem[]} base={base} />
        <nav className="split" aria-label="Record pages">
          {page > 1 && <Link className="button secondary" href={{ query: { q, page: page - 1 } }}>Previous</Link>}
          {(count ?? 0) > page * 25 && <Link className="button secondary" href={{ query: { q, page: page + 1 } }}>Next</Link>}
        </nav>
      </section>
      {canCreate && <CreateForm scope={scope} area={area} module={module} search={search} />}
    </div>
  </>;
}

function statusOptions(item: WorkItem, module: Module, operations: boolean) {
  if (!operations) return module.customerTransitions.filter(([from]) => from === item.status).map(([, to]) => to);
  if (module.kind === "payments") {
    if (item.status === "Proof submitted") return ["Verified","Correction required","Cancelled"];
    if (["Awaiting payment","Correction required"].includes(item.status)) return ["Cancelled"];
    return [];
  }
  return module.states.filter((state) => state !== item.status && state !== "Draft");
}

function localDate(value: string | null) {
  return value ? new Date(Date.parse(value) + 5 * 3600000).toISOString().slice(0, 16) : undefined;
}

async function Detail({ scope, area, module, id }: { scope: Scope; area: string; module: Module; id: string }) {
  if (!isId(id)) notFound();
  const { db, base, space, operations, canWrite } = scope;
  const actions = [area, space.id, module.kind, id] as const;
  const query = db.from("work_items").select("*").eq("id", id).eq("workspace_id", space.id).eq("kind", module.kind);
  if (!operations) query.neq("status", "Draft");
  const { data, error } = await query.maybeSingle();
  if (error) throw Error("Could not load this record");
  if (!data) notFound();
  const item = data as WorkItem & { updated_at: string };
  const parentQuery = item.parent_id ? db.from("work_items").select("id,title,kind,status").eq("id", item.parent_id).maybeSingle() : null;
  const [notes, history, children, parent, files, service, site] = await Promise.all([
    db.from("work_notes").select("id,body,internal,staff_author,created_at").eq("item_id", id).order("created_at", { ascending: false }).limit(100),
    db.from("workspace_events").select("id,item_id,event,from_status,to_status,created_at").eq("item_id", id).order("id", { ascending: false }).limit(50),
    db.from("work_items").select("*").eq("parent_id", id).order("created_at", { ascending: false }).limit(25),
    parentQuery,
    fileKinds.includes(item.kind) ? db.storage.from("workspace-files").list(id, { limit: 100, sortBy: { column: "created_at", order: "desc" } }) : null,
    item.service_id ? db.from("service_catalog").select("name,reference_no").eq("id",item.service_id).maybeSingle() : null,
    item.site_id ? db.from("work_items").select("title,reference_no").eq("id",item.site_id).maybeSingle() : null,
  ]);
  if (notes.error || history.error || children.error || parent?.error || files?.error || service?.error || site?.error) throw Error("Could not load the full record");
  const visible = (child: { kind: string; status: string }) => operations || (findModule(child.kind)?.group !== "internal" && child.status !== "Draft");
  const statuses = statusOptions(item, module, operations);
  const isProof = item.kind === "payments" && !operations && ["Awaiting payment","Correction required"].includes(item.status);
  const canUpload = isProof || (item.kind === "contracts" && ["Sent for review","Under review"].includes(item.status)) || (operations && ["documents","contracts","quotations"].includes(item.kind)) || (item.kind === "documents" && item.status === "Available");
  const attachments = (files?.data ?? []).filter((file) => item.kind !== "payments" || item.proof_path === id + "/" + file.name);
  return <>
    <Link className="text-link split mb-3" href={base + "/" + module.kind}><ArrowLeft size={16} /> {module.label}</Link>
    <Heading eyebrow={item.reference_no + " · " + module.label} title={item.title}><span className="badge">{item.status}</span></Heading>
    <div className="departments">
      <div className="stack">
        <section className="panel stack">
          <h2>Details</h2><p className="copy">{item.details}</p>
          <dl className="grid gap-2 sm:grid-cols-2">
            <div><dt className="dim">Created</dt><dd>{formatDate(item.created_at)}</dd></div>
            {item.due_at && <div><dt className="dim">Target or schedule (PKT)</dt><dd>{formatDate(item.due_at)}
              {["requests","tickets","projects","milestones"].includes(item.kind) &&
                !["Completed","Accepted","Resolved","Closed","Cancelled"].includes(item.status) &&
                Date.parse(item.due_at) < Date.now() && <span className="badge ml-2">Overdue</span>}
            </dd></div>}
            {service?.data && <div><dt className="dim">Service</dt><dd>{service.data.name} ({service.data.reference_no})</dd></div>}
            {site?.data && <div><dt className="dim">Organization location</dt><dd>{site.data.title} ({site.data.reference_no})</dd></div>}
            {money(item) && <div><dt className="dim">Amount</dt><dd>{money(item)}</dd></div>}
            {parent?.data && visible(parent.data) && <div><dt className="dim">Related record</dt><dd><Link className="text-link" href={base + "/" + parent.data.kind + "/" + parent.data.id}>{parent.data.title}</Link></dd></div>}
          </dl>
          {item.kind === "contracts" && canWrite && ["Signed","Active"].includes(item.status) && <Link className="button secondary" href={base + "/tickets?related=" + item.id + "#create"}>Open a ticket for this contract</Link>}
          {operations && (!["quotations","contracts"].includes(item.kind) || item.status === "Draft") && <details><summary className="cursor-pointer text-link">Edit record</summary>
            <form className="form-grid mt-3" action={editItem.bind(null, ...actions)}>
              <input type="hidden" name="version" value={item.updated_at} />
              <label>Title<input name="title" defaultValue={item.title} minLength={3} maxLength={160} required /></label>
              <label>Details<textarea name="details" defaultValue={item.details} minLength={3} maxLength={8000} required /></label>
              <label>Target date and time (PKT)<input name="due" type="datetime-local" defaultValue={localDate(item.due_at)} /></label>
              <button className="button secondary">Save changes</button>
            </form>
          </details>}
        </section>
        {fileKinds.includes(item.kind) && <section className="panel stack">
          <h2>{item.kind === "payments" ? "Payment proof" : "Attachments"}</h2>
          {attachments.length ? <ul className="stack">{attachments.map((file) => <li key={file.id}>
            <a className="text-link split" href={"/files/" + id + "/" + encodeURIComponent(file.name)}><FileText size={16} /> {file.name.replace(/^[a-f0-9-]{36}-/, "")}</a>
          </li>)}</ul> : <p>No files attached.</p>}
          {canWrite && canUpload && <form className="form-grid" action={uploadFile.bind(null, ...actions)}>
            <label>{isProof ? "Upload payment proof" : "Upload attachment"}<input name="file" type="file" accept=".pdf,.png,.jpg,.jpeg,.webp" required /></label>
            <p className="dim">PDF, JPEG, PNG or WebP up to 3 MB.</p><button className="button primary">{isProof ? "Submit proof" : "Upload file"}</button>
          </form>}
        </section>}
        <section className="panel stack" id="discussion"><h2>Discussion</h2>
          {notes.data.filter((note) => operations || !note.internal).length ? <ul className="stack">{notes.data.filter((note) => operations || !note.internal).map((note) => <li key={note.id} className="rounded-lg border border-slate-700 p-3">
            <p className="dim">{note.staff_author ? "Nexovanta" : "Workspace member"}{note.internal && " · Internal"} · {formatDate(note.created_at)}</p>
            <p className="copy mt-1">{note.body}</p>
          </li>)}</ul> : <p>No messages yet.</p>}
          {canWrite && <form className="form-grid" action={addNote.bind(null, ...actions)}>
            <label>Message<textarea name="body" maxLength={4000} required /></label>
            {operations && <label className="split"><input type="checkbox" name="internal" defaultChecked={isInternal(module)} /> Staff-only note</label>}
            <button className="button primary">Send message</button>
          </form>}
        </section>
      </div>
      <div className="stack">
        {canWrite && statuses.length > 0 && <section className="panel stack"><h2>{operations ? "Update status" : "Your decision"}</h2>
          <form className="form-grid" action={updateStatus.bind(null, ...actions)}>
            <label>Next status<select name="status" defaultValue="" required><option value="">Select a status</option>{statuses.map((status) => <option key={status}>{status}</option>)}</select></label>
            <button className="button primary">Save status</button>
          </form>
        </section>}
        <section className="panel stack"><h2>Record timeline</h2><Timeline events={(history.data as Event[]).filter((event) => operations || event.to_status !== "Draft")} base={base} /></section>
        {(item.kind === "projects" || children.data.some(visible)) && <section className="panel stack">
          <h2>{item.kind === "projects" ? "Milestones & linked work" : "Linked work"}</h2>
          <RecordList records={(children.data as WorkItem[]).filter(visible)} base={base} />
          {operations && item.kind === "projects" && <Link className="text-link" href={base + "/milestones#create"}>Create milestone <ArrowRight className="inline" size={15} /></Link>}
        </section>}
      </div>
    </div>
  </>;
}

export default async function WorkspaceRoute({ params, searchParams }: {
  params: Promise<{ area: string; workspace: string; path?: string[] }>;
  searchParams: Promise<Query>;
}) {
  const [{ area, workspace, path = [] }, search] = await Promise.all([params, searchParams]);
  if (path.length > 2) notFound();
  const scope = await getScope(area, workspace);
  const [kind = "", id] = path;
  const module = findModule(kind);
  if (id && !module) notFound();
  if (kind && !module && !["activity", "team", "audit", "services", "organization"].includes(kind)) notFound();
  if (module && !scope.operations && isInternal(module)) notFound();
  if (kind === "services" && (scope.operations || !scope.canWrite)) notFound();
  const { data,error } = await scope.db.from("workspace_events").select(eventFields).eq("workspace_id",workspace)
    .eq("internal",false).order("id",{ascending:false}).limit(6);
  if (error) throw Error("Could not load workspace notifications");
  const events = data as unknown as Event[];
  return <div className="workspace-shell"><WorkspaceHeader email={scope.user.email} staff={scope.staff} base={scope.base} updates={events} />
    <div className="workspace-frame">
      <WorkspaceNav base={scope.base} current={kind} name={scope.space.name} operations={scope.operations} organization={scope.space.kind === "organization"} staff={scope.staff} />
      <main className="workspace-main">
        <Feedback error={search.error} saved={search.saved} />
        {!kind && <Overview scope={scope} events={events} />}
        {kind === "organization" && <OrganizationProfile scope={scope} />}
        {kind === "services" && <><Heading eyebrow={scope.space.reference_no} title="How can we help?" copy="Choose a service to open a request or support ticket." /><ServiceChoices scope={scope} /></>}
        {kind === "team" && <Team scope={scope} area={area} />}
        {(kind === "activity" || kind === "audit") && <Activity scope={scope} audit={kind === "audit"} />}
        {module && (id ? <Detail scope={scope} area={area} module={module} id={id} /> : <ModulePage scope={scope} area={area} module={module} search={search} />)}
      </main>
    </div>
  </div>;
}
