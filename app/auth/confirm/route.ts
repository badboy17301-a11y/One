import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase";

export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  const db = await createClient();
  const validTypes = ["email", "signup", "recovery"];
  const exchange = code ? await db.auth.exchangeCodeForSession(code) :
    tokenHash && type && validTypes.includes(type) ? await db.auth.verifyOtp({ token_hash: tokenHash, type: type as EmailOtpType }) : null;
  const path = !exchange || exchange.error ? "/account?error=verification" :
    type === "recovery" || url.searchParams.get("recover") === "1" ? "/account?mode=recover" : "/workspace?open=dashboard";
  return NextResponse.redirect(new URL(path, url.origin));
}
