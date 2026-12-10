"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { isReference } from "@/lib/customer";

export async function changeStaffAccess(form: FormData) {
  const { db, staff } = await getSession();
  if (staff !== "super_admin") notFound();
  const account_reference = String(form.get("reference") ?? "").trim().toUpperCase();
  const new_role = String(form.get("role") ?? "");
  if (!isReference(account_reference) || !account_reference.startsWith("NX-USR-") || !["operator","admin","remove"].includes(new_role)) {
    redirect("/operations/team?error=member");
  }
  const { error } = await db.rpc("manage_staff",{account_reference,new_role});
  if (error) redirect("/operations/team?error=member");
  revalidatePath("/operations/team");
  redirect("/operations/team?saved=1");
}
