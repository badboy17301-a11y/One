"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";

export async function saveProfile(form: FormData) {
  const { db, user } = await getSession();
  const full_name = String(form.get("name") ?? "").trim();
  const account_type = String(form.get("account_type") ?? "");
  const phone = String(form.get("phone") ?? "").trim();
  const city = String(form.get("city") ?? "").trim();
  const country = String(form.get("country") ?? "").trim();
  if (full_name.length < 2 || full_name.length > 100 || !["individual","organization"].includes(account_type) ||
      (phone && !/^\+?[0-9 ()-]{7,32}$/.test(phone)) || [city,country].some(x => x && (x.length < 2 || x.length > 100))) {
    redirect("/workspace/profile?error=fields");
  }
  const { error } = await db.from("customer_profiles").update({
    full_name, account_type, phone: phone || null, city: city || null, country: country || null,
  }).eq("user_id", user.id).select("user_id").single();
  if (error) redirect("/workspace/profile?error=save");
  revalidatePath("/workspace/profile");
  redirect("/workspace/profile?saved=1");
}
