import Link from "next/link";
import { getSession } from "@/lib/session";
import { Feedback, WorkspaceHeader } from "@/components/workspace";
import type { CustomerProfile } from "@/lib/customer";
import { saveProfile } from "./actions";

export default async function Profile({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const [{ db, user, staff }, search] = await Promise.all([getSession(),searchParams]);
  const { data, error } = await db.from("customer_profiles").select("user_id,reference_no,email,full_name,phone,account_type,city,country").eq("user_id", user.id).single();
  if (error) throw Error("Could not load your profile");
  const profile = data as CustomerProfile;
  return <><WorkspaceHeader email={user.email} staff={staff} />
    <main className="directory stack">
      <div><p className="eyebrow">{profile.reference_no}</p><h1>Your profile</h1><p>Keep your contact details current for your Nexovanta team.</p></div>
      <Feedback error={search.error} saved={search.saved} />
      <section className="panel stack">
        <div><h2>Contact details</h2><p>{user.email}</p></div>
        <form className="form-grid" action={saveProfile}>
          <label>Full name<input name="name" autoComplete="name" defaultValue={profile.full_name ?? ""} minLength={2} maxLength={100} required /></label>
          <label>How you use Nexovanta<select name="account_type" defaultValue={profile.account_type}><option value="individual">For myself</option><option value="organization">For an organization</option></select></label>
          <label>Phone, optional<input name="phone" type="tel" autoComplete="tel" defaultValue={profile.phone ?? ""} maxLength={32} /></label>
          <div className="profile-location">
            <label>City, optional<input name="city" autoComplete="address-level2" defaultValue={profile.city ?? ""} maxLength={100} /></label>
            <label>Country, optional<input name="country" autoComplete="country-name" defaultValue={profile.country ?? ""} maxLength={100} /></label>
          </div>
          <button className="button primary">Save profile</button>
        </form>
      </section>
      <Link className="text-link" href="/account?mode=reset">Request a password reset</Link>
    </main></>;
}
