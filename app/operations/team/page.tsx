import { notFound } from "next/navigation";
import { getSession } from "@/lib/session";
import { staffLabels, type StaffRole } from "@/lib/customer";
import { formatDate } from "@/lib/modules";
import { Feedback, WorkspaceHeader } from "@/components/workspace";
import { changeStaffAccess } from "./actions";

export default async function OperationsTeam({ searchParams }: { searchParams: Promise<{error?:string;saved?:string}> }) {
  const [{ db, user, staff }, search] = await Promise.all([getSession(),searchParams]);
  if (staff !== "super_admin") notFound();
  const [roles,history] = await Promise.all([
    db.from("staff_roles").select("user_id,role").order("role").limit(100),
    db.from("staff_access_events").select("id,target_reference,previous_role,next_role,created_at").order("id",{ascending:false}).limit(15),
  ]);
  if (roles.error || history.error) throw Error("Could not load staff access");
  const {data,error} = await db.from("customer_profiles").select("user_id,full_name,email,reference_no").in("user_id",roles.data.map(r=>r.user_id));
  if(error) throw Error("Could not load staff profiles");
  const people = new Map(data.map(person=>[person.user_id,person]));
  return <><WorkspaceHeader email={user.email} staff={staff} />
    <main className="directory stack">
      <div><p className="eyebrow">Super Admin</p><h1>Staff access</h1><p>Grant a verified account access to Nexovanta’s internal operations.</p></div>
      <Feedback error={search.error} saved={search.saved} />
      <section className="panel stack">
        <h2>Current staff</h2>
        {roles.data.map(row=>{
          const person=people.get(row.user_id);
          return <div className="record" key={row.user_id}><div><strong>{person?.full_name || person?.email || "Staff account"}</strong><p>{person?.reference_no}</p></div><span className="badge">{staffLabels[row.role as StaffRole]}</span></div>;
        })}
      </section>
      <section className="panel stack">
        <h2>Change staff access</h2>
        <p>Ask the staff member for their verified account reference. Staff access includes customer workspaces across Nexovanta.</p>
        <form className="form-grid" action={changeStaffAccess}>
          <label>Account reference<input name="reference" placeholder="NX-USR-000123" maxLength={38} required /></label>
          <label>Role<select name="role" defaultValue="operator"><option value="operator">Operator</option><option value="admin">Administrator</option><option value="remove">Remove staff access</option></select></label>
          <button className="button primary">Save staff access</button>
        </form>
      </section>
      <section className="panel stack"><h2>Recent access changes</h2>
        {history.data.length ? <ol className="timeline">{history.data.map(event=><li key={event.id}><strong>{event.target_reference}</strong>
          <p>{event.previous_role ? staffLabels[event.previous_role as StaffRole] : "No staff role"} → {event.next_role ? staffLabels[event.next_role as StaffRole] : "No staff role"}</p><p className="dim">{formatDate(event.created_at)}</p></li>)}</ol> : <p>No staff changes recorded yet.</p>}
      </section>
    </main></>;
}
