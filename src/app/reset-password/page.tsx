"use client";

import { FormEvent, Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { AuthShell } from "@/components/auth-shell";

export default function ResetPasswordPage() { return <Suspense><ResetPasswordForm /></Suspense>; }
function ResetPasswordForm() {
  const token = useSearchParams().get("token") ?? ""; const [password, setPassword] = useState(""); const [message, setMessage] = useState(""); const [success, setSuccess] = useState(false);
  async function submit(event: FormEvent) { event.preventDefault(); const response = await fetch("/api/auth/reset-password", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token, password }) }); const result = await response.json(); setSuccess(response.ok); setMessage(response.ok ? "Password updated. You can now sign in." : result.error); }
  return <AuthShell eyebrow="Secure recovery" title="Choose a new password" subtitle="Reset links expire after one hour and can be used only once."><form onSubmit={submit}><label className="mt-7 block text-xs font-bold">New password</label><input required type="password" minLength={12} value={password} onChange={(e) => setPassword(e.target.value)} className="mt-2 w-full rounded-xl border px-4 py-3" placeholder="12+ characters" />{message && <div className="mt-4 rounded-xl bg-[#edf5f0] p-3 text-sm">{message}</div>}<button disabled={!token || success} className="mt-6 w-full rounded-xl bg-[#177a50] py-3.5 text-sm font-bold text-white disabled:opacity-50">Update password</button></form>{success && <p className="mt-6 text-center"><Link href="/login" className="font-bold text-[#177a50]">Continue to sign in</Link></p>}</AuthShell>;
}
