import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase";
import type { StaffRole } from "@/lib/customer";
import { isId, type Workspace } from "@/lib/modules";

export const getSession = cache(async () => {
  const db = await createClient();
  const { data: { user } } = await db.auth.getUser();
  if (!user || user.is_anonymous) redirect("/account");
  const { data: staff, error } = await db.from("staff_roles").select("role").eq("user_id", user.id).maybeSingle();
  if (error) throw Error("Unable to verify workspace permissions");
  return { db, user, staff: staff?.role as StaffRole | undefined };
});

export const getScope = cache(async (area: string, id: string) => {
  if (!isId(id) || !["workspace", "operations"].includes(area)) notFound();
  const session = await getSession();
  const { db, user, staff } = session;
  const operations = area === "operations";
  if (operations && !staff) notFound();
  const [space, member] = await Promise.all([
    db.from("workspaces").select("id, name, kind, reference_no").eq("id", id).maybeSingle(),
    db.from("workspace_members").select("role").eq("workspace_id", id).eq("user_id", user.id).maybeSingle(),
  ]);
  if (space.error || member.error) throw Error("Unable to load this workspace");
  if (!space.data || (!operations && !member.data)) notFound();
  return {
    ...session, space: space.data as Workspace, operations, role: member.data?.role,
    canWrite: operations || (member.data?.role != null && member.data.role !== "viewer"),
    base: "/" + area + "/" + id,
  };
});
