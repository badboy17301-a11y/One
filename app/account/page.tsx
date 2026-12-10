import Link from "next/link";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { authenticate, changePassword } from "./actions";
import { Brand } from "@/components/brand";

const errors: Record<string, string> = {
  invalid: "Enter a valid email and a password between 10 and 72 characters.",
  confirm: "Confirm your email before signing in.",
  registration: "We couldn’t register this account. Try again in a few minutes.",
  credentials: "Sign-in failed. Check your email and password.",
  verification: "This verification link has expired or was opened in another browser.",
  password: "We couldn’t update the password. Request a new recovery link.",
};
const notices: Record<string, string> = {
  verify: "Check your email to confirm your account. Open the link in this browser.",
  reset: "If an account exists for that email, you’ll receive a recovery link.",
};

export default async function Account({ searchParams }: { searchParams: Promise<{ mode?: string; error?: string; notice?: string }> }) {
  const { mode, error, notice } = await searchParams;
  const register = mode === "register";
  const reset = mode === "reset";
  const recover = mode === "recover";
  const title = register ? "Create your account" : reset ? "Reset your password" : recover ? "Set a new password" : "Welcome back";
  const action = recover ? changePassword : authenticate.bind(null, register ? "register" : reset ? "reset" : "sign-in");
  return (
    <main className="account-page">
      <Brand />
      <section className="panel auth-panel">
        <span className="icon-box"><LockKeyhole size={21} /></span>
        <h1>{title}</h1>
        <p>{register ? "Start with your personal workspace and add an organization when you’re ready." : "Access your secure Nexovanta workspace."}</p>
        {error && errors[error] && <p role="alert" className="notice error">{errors[error]}</p>}
        {notice && notices[notice] && <p role="status" className="notice">{notices[notice]}</p>}
        <form action={action} className="form-grid">
          {!recover && <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>}
          {!reset && <label>{recover ? "New password" : "Password"}<input name="password" type="password" autoComplete={register || recover ? "new-password" : "current-password"} minLength={10} maxLength={72} required /></label>}
          <button className="button primary">{register ? "Create account" : reset ? "Send recovery link" : recover ? "Update password" : "Sign in"} <ArrowRight size={17} /></button>
        </form>
        {register || reset || recover ? <Link href="/account" className="text-link">Back to sign in</Link> :
          <div className="flex flex-wrap justify-between gap-3"><Link href="/account?mode=register" className="text-link">Create an account</Link><Link href="/account?mode=reset" className="text-link">Forgot password?</Link></div>}
      </section>
    </main>
  );
}
