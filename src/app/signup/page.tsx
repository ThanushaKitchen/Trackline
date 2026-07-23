"use client";

import { FormEvent, Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AuthShell } from "@/components/auth-shell";

export default function SignupPage() { return <Suspense fallback={<AuthShell eyebrow="Create your workspace" title="Start with Trackline" subtitle="Preparing account creation…"><div /></AuthShell>}><SignupForm /></Suspense>; }

function SignupForm() {
  const searchParams = useSearchParams();
  const [form, setForm] = useState(() => ({ name: "", email: searchParams.get("email") ?? "", password: "" }));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [verificationUrl, setVerificationUrl] = useState("");
  const [deliveryWarning, setDeliveryWarning] = useState("");
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState("");

  async function submit(event: FormEvent) {
    event.preventDefault(); setLoading(true); setError(""); setDeliveryWarning("");
    const returnTo = searchParams.get("returnTo") ?? "/";
    const response = await fetch("/api/auth/register", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, returnTo }) });
    const result = await response.json(); setLoading(false);
    if (!response.ok) { setError(result.error); return; }
    setVerificationUrl(result.verificationUrl || "sent");
    if (result.emailDelivery === "failed") setDeliveryWarning(result.message);
  }

  async function resendVerification() {
    setResending(true); setResendMessage("");
    const response = await fetch("/api/auth/resend-verification", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: form.email }) });
    const result = await response.json(); setResending(false);
    setResendMessage(response.ok ? result.message : result.error);
  }
  const loginHref = searchParams.get("returnTo") ? `/login?returnTo=${encodeURIComponent(searchParams.get("returnTo")!)}` : "/login";
  return <AuthShell eyebrow="Create your workspace" title="Start with Trackline" subtitle="Your first workspace and project will be created automatically.">{verificationUrl ? <div className="mt-7 rounded-xl border border-[#bfdbc9] bg-[#edf7f1] p-5"><h3 className="font-bold text-[#175f40]">Verify your email</h3><p className="mt-2 text-sm text-[#587064]">We created your account. Open the message sent to <b>{form.email}</b> and click “Verify my Trackline account.”</p>{deliveryWarning && <div role="alert" className="mt-4 rounded-lg border border-[#c9d7cf] bg-white p-3 text-xs font-semibold text-[#31463a]">{deliveryWarning}</div>}{verificationUrl !== "sent" && <a href={verificationUrl} className="mt-4 block rounded-lg bg-[#177a50] px-4 py-3 text-center text-sm font-bold text-white">Verify development account</a>}<button type="button" disabled={resending} onClick={resendVerification} className="mt-4 w-full rounded-lg border border-[#9fc4ae] bg-white px-4 py-3 text-sm font-bold text-[#176b48] disabled:opacity-60">{resending ? "Sending…" : "Resend verification email"}</button>{resendMessage && <p role="status" className="mt-3 text-xs leading-5 text-[#4f6759]">{resendMessage}</p>}</div> : <form onSubmit={submit}>{error && <div role="alert" className="mt-5 rounded-xl bg-[#f0f5f2] p-3 text-sm font-semibold">{error}</div>}<label className="mt-7 block text-xs font-bold">Full name</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-2 w-full rounded-xl border px-4 py-3" placeholder="Dheeraj K" /><label className="mt-5 block text-xs font-bold">Work email</label><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="mt-2 w-full rounded-xl border px-4 py-3" placeholder="you@company.com" /><label className="mt-5 block text-xs font-bold">Password</label><input required type="password" minLength={12} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className="mt-2 w-full rounded-xl border px-4 py-3" placeholder="12+ characters" /><p className="mt-2 text-[11px] text-slate-400">Use at least 12 characters with uppercase, lowercase, and a number.</p><button disabled={loading} className="mt-7 w-full rounded-xl bg-[#177a50] py-3.5 text-sm font-bold text-white">{loading ? "Creating…" : "Create account"}</button></form>}<p className="mt-6 text-center text-sm text-slate-500">Already have an account? <Link href={loginHref} className="font-bold text-[#177a50]">Sign in</Link></p></AuthShell>;
}
