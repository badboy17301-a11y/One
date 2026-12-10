"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";

export function PasswordField({ fresh, label }: { fresh: boolean; label: string }) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return <div className="form-grid">
    <label htmlFor="account-password">{label}</label>
    <div className="password-row">
      <input id="account-password" name="password" type={visible ? "text" : "password"}
        autoComplete={fresh ? "new-password" : "current-password"} required minLength={fresh ? 8 : undefined}
        maxLength={72} aria-describedby={fresh ? "password-help" : undefined} />
      <button type="button" className="button secondary" aria-pressed={visible} aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}>
        <Icon size={18} aria-hidden="true" />
      </button>
    </div>
    {fresh && <p id="password-help" className="dim">Use at least 8 characters with a letter, a number and a special character.</p>}
  </div>;
}
