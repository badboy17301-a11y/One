import Link from "next/link";
import { notFound } from "next/navigation";
import { saveOrganization } from "@/app/workspace/actions";
import type { getScope } from "@/lib/session";

export async function OrganizationProfile({ scope }: { scope: Awaited<ReturnType<typeof getScope>> }) {
  if (scope.space.kind !== "organization") notFound();
  const {data,error} = await scope.db.from("workspaces").select("industry,contact_email,contact_phone,city,country").eq("id",scope.space.id).single();
  if(error) throw Error("Could not load the organization profile");
  const editable = !scope.operations && scope.role === "owner";
  const fields = [
    {name:"industry",label:"Industry",max:120,value:data.industry,type:"text"},
    {name:"contact_email",label:"Business email",max:254,value:data.contact_email,type:"email"},
    {name:"contact_phone",label:"Business phone",max:32,value:data.contact_phone,type:"tel"},
    {name:"city",label:"City",max:100,value:data.city,type:"text"},
    {name:"country",label:"Country",max:100,value:data.country,type:"text"},
  ];
  return <div className="stack">
    <div className="page-heading"><div><p className="eyebrow">{scope.space.reference_no}</p><h1>{scope.space.name}</h1><p>Organization profile</p></div></div>
    <section className="panel stack">
      <h2>Business details</h2>
      {editable ? <form className="form-grid" action={saveOrganization.bind(null,scope.space.id)}>
        {fields.map(field=><label key={field.name}>{field.label}<input name={field.name} type={field.type} maxLength={field.max} defaultValue={field.value ?? ""} /></label>)}
        <button className="button primary">Save business details</button>
      </form> : <dl className="profile-location">{fields.map(field=><div key={field.name}><dt className="dim">{field.label}</dt><dd className="copy">{field.value || "—"}</dd></div>)}</dl>}
    </section>
    <div className="split"><Link className="button secondary" href={scope.base+"/sites"}>Organization locations</Link>
      <Link className="button secondary" href={scope.base+"/team"}>Organization team</Link></div>
  </div>;
}
