import Link from "next/link";
import { Brand } from "./brand";
import { signOut } from "@/app/account/actions";
import { modules, groups, isInternal, formatDate, type WorkItem } from "@/lib/modules";

export function WorkspaceHeader({ email, staff }: { email?: string; staff?: string }) {
  return <header className="workspace-top">
    <Brand />
    <nav className="split" aria-label="Account">
      <Link href="/workspace" className="text-link">My workspaces</Link>
      {staff && <Link href="/operations" className="text-link">Operations</Link>}
      {email && <span className="dim break-all">{email}</span>}
      <form action={signOut}><button className="button secondary">Sign out</button></form>
    </nav>
  </header>;
}

export function WorkspaceNav({ base, current, name, operations, organization, staff }: {
  base: string; current: string; name: string; operations: boolean; organization: boolean; staff?: string;
}) {
  const link = (path: string, label: string) =>
    <Link key={path} href={base + (path ? "/" + path : "")} aria-current={current === path ? "page" : undefined}>{label}</Link>;
  const links = <nav aria-label="Workspace navigation">
    <h2>{name}</h2>
    {link("", "Overview")}
    {link("activity", "Notifications")}
    {organization && link("team", "Team")}
    {operations && staff === "admin" && link("audit", "Audit log")}
    {Object.entries(groups).map(([group, label]) => (operations || group !== "internal") && <div key={group}>
      <h3>{label}</h3>
      {modules.filter((module) => module.group === group && (operations || !isInternal(module))).map((module) => link(module.kind, module.label))}
    </div>)}
  </nav>;
  return <div><aside className="sidebar desktop-nav">{links}</aside><details className="sidebar mobile-nav"><summary>Workspace menu</summary>{links}</details></div>;
}

const messages: Record<string, string> = {
  save: "We couldn’t save the change. Check the details and try again.",
  fields: "Check the required fields and use a valid amount or date.",
  status: "This status change is unavailable. Reload the record and check its current status.",
  member: "We couldn’t update this member. Check their account ID and role.",
  file: "Upload a PDF, JPEG, PNG or WebP file up to 3 MB.",
  name: "Enter an organization name between 2 and 120 characters.",
};
export function Feedback({ error, saved }: { error?: string; saved?: string }) {
  return error && messages[error] ? <p className="notice error" role="alert">{messages[error]}</p> :
    saved === "1" ? <p className="notice" role="status">Changes saved.</p> : null;
}

export function RecordList({ records, base, empty = "No records yet." }: { records: WorkItem[]; base: string; empty?: string }) {
  return records.length ? <ul className="record-list">
    {records.map((item) => <li key={item.id}><Link className="record" href={base + "/" + item.kind + "/" + item.id}>
      <div><strong>{item.title}</strong><p className="dim">{formatDate(item.created_at)}</p></div><span className="badge shrink-0">{item.status}</span>
    </Link></li>)}
  </ul> : <p>{empty}</p>;
}
