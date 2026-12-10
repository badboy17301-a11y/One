"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase";
import { getSession } from "@/lib/session";

export async function authenticate(mode: "sign-in" | "register" | "reset", form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || email.length > 254 || (mode !== "reset" && (password.length < 10 || password.length > 72))) {
    redirect("/account?error=invalid&mode=" + mode);
  }
  const db = await createClient();
  const origin = (await headers()).get("origin");
  const callback = origin ? origin + "/auth/confirm" : undefined;
  if (mode === "reset") {
    await db.auth.resetPasswordForEmail(email, { redirectTo: callback ? callback + "?recover=1" : undefined });
    redirect("/account?notice=reset");
  }
  const result = mode === "register"
    ? await db.auth.signUp({ email, password, options: { emailRedirectTo: callback } })
    : await db.auth.signInWithPassword({ email, password });
  if (result.error) {
    const message = result.error.code === "email_not_confirmed" ? "confirm" : mode === "register" ? "registration" : "credentials";
    redirect("/account?error=" + message + "&mode=" + mode);
  }
  if (!result.data.session) redirect("/account?notice=verify");
  redirect("/workspace");
}

export async function changePassword(form: FormData) {
  const { db } = await getSession();
  const password = String(form.get("password") ?? "");
  if (password.length < 10 || password.length > 72) redirect("/account?mode=recover&error=invalid");
  const { error } = await db.auth.updateUser({ password });
  if (error) redirect("/account?mode=recover&error=password");
  redirect("/workspace");
}

export async function signOut() {
  const db = await createClient();
  await db.auth.signOut();
  redirect("/");
}
