"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase";
import { getSession } from "@/lib/session";

function strongPassword(value: string) {
  return value.length >= 8 && new TextEncoder().encode(value).length <= 72 &&
    /\p{L}/u.test(value) && /\d/.test(value) && /[^\p{L}\p{N}\s]/u.test(value);
}

export async function authenticate(mode: "sign-in" | "register" | "reset" | "resend", form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  const fullName = String(form.get("full_name") ?? "").trim();
  const accountType = String(form.get("account_type") ?? "");
  const authError = (key: string) => redirect("/account?error=" + key + "&mode=" + mode);
  if (!email || email.length > 254) authError("email");
  if (mode === "sign-in" && (!password || new TextEncoder().encode(password).length > 72)) authError("credentials");
  if (mode === "register") {
    if (!strongPassword(password)) authError("strength");
    if (fullName.length < 2 || fullName.length > 100 || !["individual","organization"].includes(accountType)) authError("profile");
  }
  const db = await createClient();
  const origin = (await headers()).get("origin");
  const callback = origin ? origin + "/auth/confirm" : undefined;
  if (mode === "reset") {
    const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: callback ? callback + "?recover=1" : undefined });
    if (error?.status === 429) authError("rate");
    redirect("/account?notice=reset");
  }
  if (mode === "resend") {
    const { error } = await db.auth.resend({ type: "signup", email, options: { emailRedirectTo: callback } });
    if (error?.status === 429) authError("rate");
    redirect("/account?notice=verify");
  }
  const result = mode === "register"
    ? await db.auth.signUp({ email, password, options: {
        emailRedirectTo: callback, data: { full_name: fullName, account_type: accountType },
      } })
    : await db.auth.signInWithPassword({ email, password });
  if (result.error) {
    if (result.error.status === 429) authError("rate");
    authError(result.error.code === "email_not_confirmed" ? "confirm" : mode === "register" ? "registration" : "credentials");
  }
  if (!result.data.session) redirect("/account?notice=verify");
  redirect("/workspace?open=dashboard");
}

export async function changePassword(form: FormData) {
  const { db } = await getSession();
  const password = String(form.get("password") ?? "");
  if (!strongPassword(password)) redirect("/account?mode=recover&error=strength");
  const { error } = await db.auth.updateUser({ password });
  if (error) redirect("/account?mode=recover&error=password");
  redirect("/workspace?open=dashboard");
}

export async function signOut() {
  const db = await createClient();
  await db.auth.signOut();
  redirect("/");
}
