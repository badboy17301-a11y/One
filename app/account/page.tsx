import Link from "next/link";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { authenticate, changePassword } from "./actions";
import { Brand } from "@/components/brand";
import { PasswordField } from "@/components/password-field";

const errors: Record<string, string> = {
  email: "Enter a valid email address.",
  profile: "Enter your full name and choose how you’ll use Nexovanta.",
  strength: "Use at least 8 characters with a letter, a number and a special character.",
  confirm: "Confirm your email before signing in.",
  registration: "We couldn’t register this account. Check your details and try again.",
  credentials: "Sign-in failed. Check your email and password.",
  verification: "This verification link is unavailable. If you’ve already confirmed, sign in. You can also request a new link.",
  password: "We couldn’t update the password. Request a new recovery link.",
  rate: "Too many requests. Check your inbox for the latest link or try again later.",
};
const notices: Record<string, string> = {
  verify: "If your account needs confirmation, check your email. Open the newest link in this browser.",
  reset: "If an account exists for that email, you’ll receive a recovery link.",
};

export default async function Account({ searchParams }: { searchParams: Promise<{ mode?: string; error?: string; notice?: string }> }) {
  const { mode, error, notice } = await searchParams;
  const register = mode === "register";
  const reset = mode === "reset";
  const recover = mode === "recover";
  const resend = mode === "resend";
  const title = register ? "Create your account" : reset ? "Reset your password" : resend ? "Request a confirmation link" : recover ? "Set a new password" : "Welcome back";
  const action = recover ? changePassword : authenticate.bind(null, register ? "register" : reset ? "reset" : resend ? "resend" : "sign-in");
  const button = register ? "Create account" : reset ? "Send recovery link" : resend ? "Send confirmation link" : recover ? "Update password" : "Sign in";
  return (
    <main className="account-page">
      <Brand />
      <section className="panel auth-panel">
        <span className="icon-box"><LockKeyhole size={21} /></span>
        <h1>{title}</h1>
        <p>{register ? "Use one login for your personal workspace and any organizations you join." : "Access your secure Nexovanta workspace."}</p>
        {error && errors[error] && <p role="alert" className="notice error">{errors[error]}</p>}
        {notice && notices[notice] && <p role="status" className="notice">{notices[notice]}</p>}
        <form action={action} className="form-grid">
          {register && <>
            <label>Full name<input name="full_name" autoComplete="name" minLength={2} maxLength={100} required /></label>
            <label>How will you use Nexovanta?<select name="account_type" defaultValue="individual"><option value="individual">For myself</option><option value="organization">For an organization</option></select></label>
          </>}
          {!recover && <label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required />
            {register && <span className="dim">Use a business email if you have one.</span>}</label>}
          {!reset && !resend && <PasswordField fresh={register || recover} label={recover ? "New password" : "Password"} />}
          <button className="button primary">{button} <ArrowRight size={17} /></button>
        </form>
        {register || reset || recover || resend ? <Link href="/account" className="text-link">Back to sign in</Link> :
          <div className="flex flex-wrap justify-between gap-3">
            <Link href="/account?mode=register" className="text-link">Create an account</Link>
            <Link href="/account?mode=reset" className="text-link">Forgot password?</Link>
            {(error === "confirm" || error === "verification" || notice === "verify") && <Link href="/account?mode=resend" className="text-link">Request a new confirmation link</Link>}
          </div>}
      </section>
    </main>
  );
}
